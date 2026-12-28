"use server";

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { after } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/user";
import { seedUserDefaults } from "@/lib/seed-defaults";
import { appOrigin } from "@/lib/app-url";
import { buildResetEmail, mailConfig, sendMail } from "@/lib/mail";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";
import { pushEndpointSchema } from "@/lib/validations/push";
import { removePushDevice } from "@/lib/push-devices";
import { fail, ok, requireUserId } from "@/lib/session";
import { withTimeLimit } from "@/lib/time-limit";
import { signIn, signOut } from "@/auth";
import { AuthError } from "next-auth";

export async function registerAction(input: unknown) {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  await connectDB();
  const email = parsed.data.email.toLowerCase();
  const exists = await User.findOne({ email });
  if (exists) {
    return fail("Email đã được sử dụng");
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const user = await User.create({
    email,
    name: parsed.data.name,
    passwordHash,
    theme: "system",
    biometricEnabled: false,
  });

  await seedUserDefaults(String(user._id));

  try {
    await signIn("credentials", {
      email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch {
    return ok({ registered: true });
  }

  return ok({ registered: true });
}

export async function loginAction(input: { email: string; password: string }) {
  try {
    await signIn("credentials", {
      email: input.email,
      password: input.password,
      redirect: false,
    });
    return ok();
  } catch (error) {
    if (error instanceof AuthError) {
      return fail("Email hoặc mật khẩu không đúng");
    }
    return fail("Không thể đăng nhập");
  }
}

export async function loginWithPasskeyAction(input: { email: string; webauthnToken: string }) {
  try {
    await signIn("credentials", {
      email: input.email,
      password: "webauthn",
      webauthnToken: input.webauthnToken,
      redirect: false,
    });
    return ok();
  } catch {
    return fail("Không xác thực được vân tay / passkey");
  }
}

const DEVICE_REMOVAL_LIMIT_MS = 3_000;

/** Best effort: a slow or unreachable database must not keep anyone logged in. */
async function forgetDevice(pushEndpoint: string): Promise<void> {
  const parsed = pushEndpointSchema.safeParse({ endpoint: pushEndpoint });
  if (!parsed.success) {
    return;
  }
  // requireUserId() also connects to the database, so it counts towards the limit.
  const removal = async () => removePushDevice(await requireUserId(), parsed.data.endpoint);
  try {
    await withTimeLimit(removal(), DEVICE_REMOVAL_LIMIT_MS);
  } catch (error) {
    // The message is left out: it could contain the endpoint, a secret address.
    const { code, name } = error as { code?: string | number; name?: string };
    console.error("[push] device not removed at logout", code ?? name);
  }
}

/**
 * Takes the push endpoint of this device because the client runs Server Actions
 * one at a time: a separate removal that hangs would hold up the logout too.
 */
export async function logoutAction(pushEndpoint?: string) {
  if (pushEndpoint !== undefined) {
    await forgetDevice(pushEndpoint);
  }
  await signOut({ redirect: false });
  return ok();
}

const RESET_TTL_MS = 60 * 60 * 1000;
const RESET_COOLDOWN_MS = 60 * 1000;

export async function forgotPasswordAction(input: unknown) {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Email không hợp lệ");
  }
  if (!mailConfig()) {
    return fail("Chưa cấu hình gửi email, không thể đặt lại mật khẩu");
  }

  await connectDB();
  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  // The answer never reveals whether the account exists, nor the link itself:
  // anyone can type someone else's email here.
  const answer = ok({
    message: "Nếu email đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu.",
  });
  if (!user) {
    return answer;
  }
  const sentAt = (user.passwordResetExpires?.getTime() ?? 0) - RESET_TTL_MS;
  if (Date.now() - sentAt < RESET_COOLDOWN_MS) {
    return answer;
  }

  const token = crypto.randomBytes(32).toString("hex");
  user.passwordResetToken = crypto.createHash("sha256").update(token).digest("hex");
  user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MS);
  await user.save();

  const { email, name } = user;
  const url = `${appOrigin()}/reset-password?token=${token}`;
  // After the response, so a slow mail server does not reveal existing accounts.
  after(async () => {
    try {
      await sendMail(email, buildResetEmail(name, url));
    } catch (error) {
      console.error("[mail] password reset", error);
    }
  });
  return answer;
}

export async function resetPasswordAction(input: unknown) {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  await connectDB();
  const hash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const user = await User.findOne({
    passwordResetToken: hash,
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) {
    return fail("Liên kết không hợp lệ hoặc đã hết hạn");
  }

  user.passwordHash = await bcrypt.hash(parsed.data.password, 12);
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();
  return ok();
}

export async function changePasswordAction(input: unknown) {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const user = await User.findById(userId);
  if (!user) {
    return fail("Không tìm thấy tài khoản");
  }

  const match = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!match) {
    return fail("Mật khẩu hiện tại không đúng");
  }

  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await user.save();
  return ok();
}
