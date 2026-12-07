"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ReceiptImage } from "@/lib/receipt-image";

const ReceiptViewerInner = dynamic(
  () =>
    import("@/components/receipt-viewer-inner").then(
      (module) => module.ReceiptViewerInner,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 items-center justify-center text-white/70">
        <Loader2 className="size-6 animate-spin" />
      </div>
    ),
  },
);

export interface ReceiptViewerProps {
  images: ReceiptImage[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialIndex?: number;
}

export function ReceiptViewer({
  images,
  open,
  onOpenChange,
  initialIndex = 0,
}: ReceiptViewerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-w-none flex-col gap-0 rounded-none border-0 bg-black/95 p-0 text-white sm:h-[92vh] sm:max-w-[calc(100vw-2rem)] sm:rounded-lg"
      >
        <DialogTitle className="sr-only">Ảnh hoá đơn</DialogTitle>
        <DialogDescription className="sr-only">
          Xem, phóng to và tải ảnh hoá đơn
        </DialogDescription>
        {open && images.length > 0 ? (
          <ReceiptViewerInner
            images={images}
            initialIndex={Math.min(Math.max(initialIndex, 0), images.length - 1)}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
