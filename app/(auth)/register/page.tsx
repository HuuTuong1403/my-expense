import { AuthForm } from "@/components/auth/auth-form";
import { safeCallbackUrl } from "@/lib/callback-url";

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { callbackUrl } = await searchParams;
  return <AuthForm mode="register" callbackUrl={safeCallbackUrl(callbackUrl)} />;
}
