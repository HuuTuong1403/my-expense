"use client";

import { useState } from "react";
import {
  Check,
  ChevronRight,
  EllipsisVertical,
  Share,
  Smartphone,
  SquarePlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useInstallPrompt } from "@/components/layout/install-prompt";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { installTarget } from "@/lib/install-target";

const STEPS: Record<"ios" | "manual", { icon: LucideIcon; text: string }[]> = {
  ios: [
    { icon: Share, text: "Chạm Chia sẻ trong Safari" },
    { icon: SquarePlus, text: "Chọn Thêm vào MH chính" },
    { icon: Check, text: "Chạm Thêm để hoàn tất" },
  ],
  manual: [
    { icon: EllipsisVertical, text: "Mở menu của trình duyệt" },
    { icon: SquarePlus, text: "Chọn Cài đặt ứng dụng hoặc Thêm vào màn hình chính" },
    { icon: Check, text: "Xác nhận để hoàn tất" },
  ],
};

/** Offers to install the app; gone once it runs as an installed app. */
export function InstallCard() {
  const { installed, hasPrompt, prompt } = useInstallPrompt();
  const [guide, setGuide] = useState<"ios" | "manual" | null>(null);
  const [open, setOpen] = useState(false);

  if (installed) {
    return null;
  }

  function onInstall() {
    const target = installTarget({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      hasPrompt,
    });
    if (target === "prompt") {
      void prompt();
      return;
    }
    setGuide(target);
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={onInstall}
        className="flex w-full items-center gap-3 rounded-xl bg-primary-soft p-4 text-left text-primary-soft-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Smartphone className="size-[1.375rem] shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] leading-[1.375rem] font-semibold">
            Cài lên màn hình chính
          </span>
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium">
            Mở nhanh, toàn màn hình
          </span>
        </span>
        <ChevronRight className="size-[1.125rem] shrink-0" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <div className="flex items-center gap-3.5 pr-10">
            <span className="flex size-15 shrink-0 items-center justify-center rounded-2xl bg-hero text-hero-foreground">
              <Wallet className="size-7" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="pr-0">Cài Sổ thu chi</DialogTitle>
              <DialogDescription>Mở như một ứng dụng riêng</DialogDescription>
            </div>
          </div>
          <Card className="gap-4 p-4">
            {guide
              ? STEPS[guide].map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-center gap-3">
                    <Icon className="size-[1.375rem] shrink-0 text-primary" />
                    <p className="min-w-0 flex-1">{text}</p>
                  </div>
                ))
              : null}
          </Card>
          <p className="text-[0.8125rem] text-muted-foreground">
            App đã cài cần đăng nhập lại một lần.
          </p>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>Đã hiểu</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
