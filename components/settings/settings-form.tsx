"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { startRegistration } from "@simplewebauthn/browser";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { changePasswordAction, logoutAction } from "@/actions/auth";
import { disableBiometricAction, updateThemeAction } from "@/actions/settings";
import type { ThemeMode } from "@/types";

interface SettingsFormProps {
  theme: ThemeMode;
  biometricEnabled: boolean;
  email: string;
  name: string;
}

export function SettingsForm({ theme, biometricEnabled, email, name }: SettingsFormProps) {
  const { setTheme } = useTheme();
  const { update } = useSession();
  const router = useRouter();
  const [currentTheme, setCurrentTheme] = useState<ThemeMode>(theme);
  const [bioOn, setBioOn] = useState(biometricEnabled);
  const [confirmOff, setConfirmOff] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function changeTheme(next: ThemeMode) {
    setCurrentTheme(next);
    setTheme(next);
    await updateThemeAction(next);
    await update({ theme: next });
  }

  async function enableBiometric() {
    try {
      const optionsRes = await fetch("/api/webauthn/register");
      const options = await optionsRes.json();
      if (!optionsRes.ok) {
        toast.error(options.error ?? "Không tạo được yêu cầu vân tay");
        return;
      }
      const attResp = await startRegistration({ optionsJSON: options });
      const verifyRes = await fetch("/api/webauthn/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attResp),
      });
      const verify = await verifyRes.json();
      if (!verifyRes.ok) {
        toast.error(verify.error ?? "Đăng ký vân tay thất bại");
        return;
      }
      setBioOn(true);
      await update({ biometricEnabled: true });
      toast.success("Đã bật đăng nhập bằng vân tay / Passkey");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Thiết bị không hỗ trợ WebAuthn");
    }
  }

  async function turnOffBiometric() {
    const result = await disableBiometricAction();
    if (!result.success) {
      toast.error("Không tắt được vân tay");
      return;
    }
    setBioOn(false);
    await update({ biometricEnabled: false });
    toast.success("Đã tắt đăng nhập vân tay");
  }

  async function onChangePassword() {
    const result = await changePasswordAction({ currentPassword, newPassword });
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã đổi mật khẩu");
    setCurrentPassword("");
    setNewPassword("");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Tài khoản</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="font-medium">{name}</p>
          <p className="text-muted-foreground">{email}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Giao diện</CardTitle>
        </CardHeader>
        <CardContent>
          <Select value={currentTheme} onValueChange={(value) => void changeTheme(value as ThemeMode)}>
            <SelectTrigger className="w-full md:w-60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Sáng</SelectItem>
              <SelectItem value="dark">Tối</SelectItem>
              <SelectItem value="system">Theo hệ thống</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Đăng nhập bằng vân tay</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Dùng Face ID, Touch ID hoặc Windows Hello để đăng nhập.
          </p>
          <Switch
            checked={bioOn}
            onCheckedChange={(checked) => {
              if (checked) {
                void enableBiometric();
              } else {
                setConfirmOff(true);
              }
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Đổi mật khẩu</CardTitle>
        </CardHeader>
        <CardContent className="grid max-w-md gap-3">
          <div className="grid gap-1.5">
            <Label>Mật khẩu hiện tại</Label>
            <Input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Mật khẩu mới</Label>
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>
          <Button className="w-fit" onClick={onChangePassword}>
            Cập nhật mật khẩu
          </Button>
        </CardContent>
      </Card>

      <Button
        variant="outline"
        onClick={async () => {
          await logoutAction();
          router.push("/login");
          router.refresh();
        }}
      >
        Đăng xuất
      </Button>

      <ConfirmDialog
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title="Tắt đăng nhập vân tay?"
        description="Thiết bị đã đăng ký sẽ bị gỡ khỏi tài khoản."
        confirmLabel="Tắt"
        destructive
        onConfirm={() => void turnOffBiometric()}
      />
    </div>
  );
}
