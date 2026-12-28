"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loginAction, loginWithPasskeyAction, registerAction } from "@/actions/auth";
import { safeCallbackUrl } from "@/lib/callback-url";

interface AuthFormProps {
  mode: "login" | "register";
}

/** The page that sent the user to login, such as an item opened from a notification. */
function callbackUrl(): string {
  return safeCallbackUrl(new URLSearchParams(window.location.search).get("callbackUrl"));
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result =
      mode === "register"
        ? await registerAction({ name, email, password })
        : await loginAction({ email, password });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    router.push(callbackUrl());
    router.refresh();
  }

  async function onPasskey() {
    if (!email) {
      toast.error("Nhập email trước khi dùng vân tay");
      return;
    }
    try {
      const optionsRes = await fetch("/api/webauthn/authenticate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) {
        toast.error(options.error ?? "Không dùng được vân tay");
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: options });
      const verifyRes = await fetch("/api/webauthn/authenticate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, response: assertion }),
      });
      const verify = await verifyRes.json();
      if (!verifyRes.ok) {
        toast.error(verify.error ?? "Xác thực thất bại");
        return;
      }
      const result = await loginWithPasskeyAction(verify);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      router.push(callbackUrl());
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không xác thực được thiết bị");
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid grid-cols-1 gap-3" onSubmit={onSubmit}>
          {mode === "register" ? (
            <div className="grid grid-cols-1 gap-1.5">
              <Label>Họ tên</Label>
              <Input value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Mật khẩu</Label>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={pending}>
            {mode === "login" ? "Đăng nhập" : "Đăng ký"}
          </Button>
          {mode === "login" ? (
            <Button type="button" variant="outline" onClick={onPasskey}>
              Đăng nhập bằng vân tay / Passkey
            </Button>
          ) : null}
        </form>
        <p className="mt-4 text-sm text-muted-foreground">
          {mode === "login" ? (
            <>
              Chưa có tài khoản?{" "}
              <Link className="inline-block py-1.5 font-medium text-primary hover:underline" href="/register">
                Đăng ký
              </Link>
              <br />
              <Link className="inline-block py-1.5 font-medium text-primary hover:underline" href="/forgot-password">
                Quên mật khẩu
              </Link>
            </>
          ) : (
            <>
              Đã có tài khoản?{" "}
              <Link className="inline-block py-1.5 font-medium text-primary hover:underline" href="/login">
                Đăng nhập
              </Link>
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
