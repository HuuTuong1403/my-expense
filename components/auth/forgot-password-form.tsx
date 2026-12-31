"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "@/actions/auth";
import { withCallbackUrl } from "@/lib/callback-url";

interface ForgotPasswordFormProps {
  /** The page to go on to after login, already checked by safeCallbackUrl. */
  callbackUrl: string;
}

export function ForgotPasswordForm({ callbackUrl }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await forgotPasswordAction({ email });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setMessage(result.data.message);
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Quên mật khẩu</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid grid-cols-1 gap-3" onSubmit={onSubmit}>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Đang gửi..." : "Gửi liên kết"}
          </Button>
        </form>
        {message ? (
          <p role="status" className="mt-4 text-sm">
            {message} Liên kết có hiệu lực trong 1 giờ. Nếu chưa thấy, hãy kiểm tra thư mục Spam.
          </p>
        ) : null}
        <Link className="mt-3 inline-block py-1.5 text-sm font-medium text-primary hover:underline" href={withCallbackUrl("/login", callbackUrl)}>
          Quay lại đăng nhập
        </Link>
      </CardContent>
    </Card>
  );
}
