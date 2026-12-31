import { AuthForm } from "@/components/auth/auth-form";
import { safeCallbackUrl } from "@/lib/callback-url";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { callbackUrl } = await searchParams;
  return <AuthForm mode="login" callbackUrl={safeCallbackUrl(callbackUrl)} />;
}
