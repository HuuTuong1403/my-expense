"use server";

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/user";
import { seedUserDefaults } from "@/lib/seed-defaults";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";
import { fail, ok, requireUserId } from "@/lib/session";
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

export async function logoutAction() {
  await signOut({ redirect: false });
  return ok();
}

export async function forgotPasswordAction(input: unknown) {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Email không hợp lệ");
  }

  await connectDB();
  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (!user) {
    return ok({
      message: "Nếu email tồn tại, liên kết đặt lại mật khẩu đã được tạo.",
      resetUrl: undefined as string | undefined,
    });
  }

  const token = crypto.randomBytes(32).toString("hex");
  user.passwordResetToken = crypto.createHash("sha256").update(token).digest("hex");
  user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();

  const base = process.env.AUTH_URL ?? "http://localhost:3000";
  return ok({
    message: "Liên kết đặt lại mật khẩu (ứng dụng không gửi email):",
    resetUrl: `${base}/reset-password?token=${token}` as string | undefined,
  });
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
