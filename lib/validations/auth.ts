import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .min(1, "Email bắt buộc")
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Email không hợp lệ");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Tên tối thiểu 2 ký tự").max(80),
  email: emailSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(100),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mật khẩu bắt buộc"),
  webauthnToken: z.string().optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(100),
});
