"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getReceiptUploadSignatureAction } from "@/actions/transactions";
import {
  RECEIPT_TYPES,
  pickImageFromClipboard,
  receiptThumbUrl,
  validateReceiptFile,
  type ReceiptImage,
} from "@/lib/receipt-image";
import { cn } from "@/lib/utils";

export interface ImageUploadProps {
  value: ReceiptImage | null;
  onChange: (value: ReceiptImage | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  pasteScope?: "document" | "container";
  size?: "default" | "compact";
}

interface CloudinaryUploadResponse {
  secure_url: string;
  public_id: string;
}

function postToCloudinary(
  file: File,
  signed: {
    cloudName: string;
    apiKey: string;
    timestamp: number;
    publicId: string;
    signature: string;
  },
  onProgress: (percent: number) => void,
  onStart: (xhr: XMLHttpRequest) => void,
): Promise<CloudinaryUploadResponse> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", signed.apiKey);
    form.append("timestamp", String(signed.timestamp));
    form.append("public_id", signed.publicId);
    form.append("signature", signed.signature);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
    );
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as CloudinaryUploadResponse);
        } catch (error) {
          reject(error);
        }
      } else {
        reject(new Error(`Cloudinary ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onabort = () => reject(new Error("Aborted"));
    onStart(xhr);
    xhr.send(form);
  });
}

export function ImageUpload({
  value,
  onChange,
  onUploadingChange,
  pasteScope = "document",
  size = "default",
}: ImageUploadProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const uploadRef = useRef<(file: File) => void>(() => {});
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const uploading = progress !== null;
  const compact = size === "compact";

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      xhrRef.current?.abort();
    };
  }, []);

  async function upload(file: File) {
    if (busyRef.current) {
      return;
    }
    const error = validateReceiptFile(file);
    if (error) {
      toast.error(error);
      return;
    }
    busyRef.current = true;
    setProgress(0);
    onUploadingChange?.(true);
    try {
      const signed = await getReceiptUploadSignatureAction();
      if (!signed.success) {
        throw new Error(signed.error);
      }
      const result = await postToCloudinary(
        file,
        signed.data,
        (percent) => {
          if (mountedRef.current) {
            setProgress(percent);
          }
        },
        (xhr) => {
          xhrRef.current = xhr;
        },
      );
      if (mountedRef.current) {
        onChange({ url: result.secure_url, publicId: result.public_id });
      }
    } catch (error) {
      console.error(error);
      if (mountedRef.current) {
        toast.error("Tải ảnh thất bại, thử lại");
      }
    } finally {
      busyRef.current = false;
      xhrRef.current = null;
      if (mountedRef.current) {
        setProgress(null);
        onUploadingChange?.(false);
      }
    }
  }

  useEffect(() => {
    uploadRef.current = (file) => void upload(file);
  });

  useEffect(() => {
    const target: Document | Element | null =
      pasteScope === "document"
        ? document
        : (rootRef.current?.closest("[data-paste-scope]") ?? null);
    if (!target) {
      return;
    }
    const onPaste = (event: Event) => {
      const clipboard = (event as ClipboardEvent).clipboardData;
      const file = pickImageFromClipboard(clipboard);
      if (!file) {
        return;
      }
      event.preventDefault();
      uploadRef.current(file);
    };
    target.addEventListener("paste", onPaste);
    return () => target.removeEventListener("paste", onPaste);
  }, [pasteScope]);

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept={RECEIPT_TYPES.join(",")}
      className="hidden"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) {
          void upload(file);
        }
      }}
    />
  );

  if (value && !uploading) {
    return (
      <div ref={rootRef} className="flex items-center gap-2">
        {fileInput}
        <a
          href={value.url}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 overflow-hidden rounded-md border"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={receiptThumbUrl(value.url)}
            alt="Ảnh hoá đơn"
            className={compact ? "size-9 object-cover" : "size-20 object-cover"}
          />
        </a>
        <Button
          type="button"
          size={compact ? "icon-sm" : "sm"}
          variant="outline"
          onClick={() => inputRef.current?.click()}
          aria-label="Thay ảnh"
        >
          <RefreshCw className="size-4" />
          {compact ? null : "Thay ảnh"}
        </Button>
        <Button
          type="button"
          size={compact ? "icon-sm" : "sm"}
          variant="ghost"
          onClick={() => onChange(null)}
          aria-label="Xoá ảnh"
        >
          <X className="size-4" />
          {compact ? null : "Xoá"}
        </Button>
      </div>
    );
  }

  return (
    <div ref={rootRef}>
      {fileInput}
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files?.[0];
          if (file) {
            void upload(file);
          }
        }}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-md border border-dashed text-muted-foreground transition-colors hover:bg-muted/50",
          compact ? "h-9 px-2 text-xs" : "min-h-20 flex-col p-4 text-sm",
          dragging && "border-primary bg-primary/5 text-foreground",
        )}
        aria-label="Tải ảnh hoá đơn"
      >
        {uploading ? (
          <span className="flex w-full flex-col gap-1.5">
            <span className="text-xs">Đang tải ảnh... {progress}%</span>
            <Progress value={progress} />
          </span>
        ) : (
          <>
            <ImagePlus className="size-4" />
            {compact ? null : (
              <span>Kéo thả, dán (Ctrl+V) hoặc bấm để chọn ảnh</span>
            )}
          </>
        )}
      </button>
    </div>
  );
}
