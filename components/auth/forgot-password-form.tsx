"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "@/actions/auth";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [resetUrl, setResetUrl] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const result = await forgotPasswordAction({ email });
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setResetUrl(result.data.resetUrl ?? null);
    toast.success(result.data.message ?? "Đã tạo liên kết đặt lại mật khẩu");
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Quên mật khẩu</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3" onSubmit={onSubmit}>
          <div className="grid gap-1.5">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <Button type="submit">Tạo liên kết</Button>
        </form>
        {resetUrl ? (
          <p className="mt-4 break-all text-sm">
            Ứng dụng không gửi email. Dùng liên kết này:
            <br />
            <Link className="underline" href={resetUrl}>
              {resetUrl}
            </Link>
          </p>
        ) : null}
        <Link className="mt-4 inline-block text-sm underline" href="/login">
          Quay lại đăng nhập
        </Link>
      </CardContent>
    </Card>
  );
}
