import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { safeCallbackUrl } from "@/lib/callback-url";

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const { callbackUrl } = await searchParams;
  return <ForgotPasswordForm callbackUrl={safeCallbackUrl(callbackUrl)} />;
}
