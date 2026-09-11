"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { User } from "@/models/user";
import type { ThemeMode } from "@/types";

export async function updateThemeAction(theme: ThemeMode) {
  if (theme !== "light" && theme !== "dark" && theme !== "system") {
    return fail("Giao diện không hợp lệ");
  }
  const userId = await requireUserId();
  await User.updateOne({ _id: userId }, { theme });
  revalidatePath("/settings");
  return ok({ theme });
}

export async function disableBiometricAction() {
  const userId = await requireUserId();
  await User.updateOne(
    { _id: userId },
    {
      biometricEnabled: false,
      webauthnCredentials: [],
      webauthnChallenge: undefined,
      webauthnChallengeExpires: undefined,
    }
  );
  revalidatePath("/settings");
  return ok();
}

export async function getSettingsState() {
  const userId = await requireUserId();
  const user = await User.findById(userId).lean();
  if (!user) {
    return fail("Không tìm thấy tài khoản");
  }
  return ok({
    theme: user.theme,
    biometricEnabled: user.biometricEnabled,
    email: user.email,
    name: user.name,
    credentialCount: user.webauthnCredentials?.length ?? 0,
  });
}
