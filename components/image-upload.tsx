"use client";

import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ReceiptViewer } from "@/components/receipt-viewer";
import { getReceiptUploadSignatureAction } from "@/actions/transactions";
import {
  RECEIPT_MAX_COUNT,
  RECEIPT_TYPES,
  appendReceipt,
  overflowMessage,
  pickImagesFromClipboard,
  receiptThumbUrl,
  removeReceipt,
  takeAvailable,
  validateReceiptFile,
  type ReceiptImage,
} from "@/lib/receipt-image";
import { cn } from "@/lib/utils";

export interface ImageUploadProps {
  value: ReceiptImage[];
  onChange: (next: ReceiptImage[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
  pasteScope?: "document" | "container";
  size?: "default" | "compact";
  max?: number;
  /** Rendered under the gallery (also inside the compact popover). */
  footer?: ReactNode;
}

// Only the receipt-reading result dialog (opened from the footer) keeps the
// popover open; other dialogs, like the transaction dialog around the bulk
// table, must still dismiss it.
function isInsideReceiptDialog(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(target.closest("[data-receipt-ocr-dialog]"))
  );
}

interface PendingUpload {
  key: string;
  progress: number;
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
  max = RECEIPT_MAX_COUNT,
  footer,
}: ImageUploadProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const xhrsRef = useRef(new Set<XMLHttpRequest>());
  // Uploads finish asynchronously: they must append to the list as it is at
  // that moment, not to the list captured when they started.
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onUploadingChangeRef = useRef(onUploadingChange);
  const pendingCountRef = useRef(0);
  const addFilesRef = useRef<(files: File[]) => void>(() => {});
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [preview, setPreview] = useState<{ index: number; open: boolean }>({
    index: 0,
    open: false,
  });
  const compact = size === "compact";
  const uploading = pending.length > 0;
  const total = value.length + pending.length;
  const canAdd = total < max;

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
    onUploadingChangeRef.current = onUploadingChange;
  });

  useEffect(() => {
    mountedRef.current = true;
    const xhrs = xhrsRef.current;
    return () => {
      mountedRef.current = false;
      xhrs.forEach((xhr) => xhr.abort());
      xhrs.clear();
    };
  }, []);

  async function uploadOne(file: File, key: string) {
    let current: XMLHttpRequest | null = null;
    try {
      const signed = await getReceiptUploadSignatureAction();
      if (!signed.success) {
        throw new Error(signed.error);
      }
      if (!mountedRef.current) {
        return;
      }
      const result = await postToCloudinary(
        file,
        signed.data,
        (percent) => {
          if (mountedRef.current) {
            setPending((list) =>
              list.map((item) =>
                item.key === key ? { ...item, progress: percent } : item,
              ),
            );
          }
        },
        (xhr) => {
          current = xhr;
          xhrsRef.current.add(xhr);
        },
      );
      if (mountedRef.current) {
        const next = appendReceipt(
          valueRef.current,
          { url: result.secure_url, publicId: result.public_id },
          max,
        );
        valueRef.current = next;
        onChangeRef.current(next);
      }
    } catch (error) {
      console.error(error);
      if (mountedRef.current) {
        toast.error("Tải ảnh thất bại, thử lại");
      }
    } finally {
      if (current) {
        xhrsRef.current.delete(current);
      }
      pendingCountRef.current -= 1;
      if (mountedRef.current) {
        setPending((list) => list.filter((item) => item.key !== key));
        if (pendingCountRef.current === 0) {
          onUploadingChangeRef.current?.(false);
        }
      }
    }
  }

  function addFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }
    const valid = files.filter((file) => {
      const error = validateReceiptFile(file);
      if (error) {
        toast.error(error);
      }
      return !error;
    });
    const { accepted, overflow, room } = takeAvailable(
      valid,
      valueRef.current.length + pendingCountRef.current,
      max,
    );
    if (overflow > 0) {
      toast.warning(overflowMessage(room));
    }
    for (const file of accepted) {
      const key = crypto.randomUUID();
      pendingCountRef.current += 1;
      if (pendingCountRef.current === 1) {
        onUploadingChangeRef.current?.(true);
      }
      setPending((list) => [...list, { key, progress: 0 }]);
      void uploadOne(file, key);
    }
  }

  useEffect(() => {
    addFilesRef.current = addFiles;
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
      const files = pickImagesFromClipboard(
        (event as ClipboardEvent).clipboardData,
      );
      if (files.length === 0) {
        return;
      }
      event.preventDefault();
      addFilesRef.current(files);
    };
    target.addEventListener("paste", onPaste);
    return () => target.removeEventListener("paste", onPaste);
  }, [pasteScope]);

  const dropHandlers = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      addFiles(Array.from(event.dataTransfer.files ?? []));
    },
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      multiple
      accept={RECEIPT_TYPES.join(",")}
      className="hidden"
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        addFiles(files);
      }}
    />
  );

  const gallery = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {value.map((image, index) => (
          <div
            key={image.publicId}
            className="relative size-20 shrink-0 overflow-hidden rounded-md border"
          >
            <button
              type="button"
              onClick={() => setPreview({ index, open: true })}
              className="block size-full"
              aria-label={`Xem ảnh ${index + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={receiptThumbUrl(image.url)}
                alt={`Ảnh hoá đơn ${index + 1}`}
                className="size-full object-cover"
              />
            </button>
            <button
              type="button"
              onClick={() => onChange(removeReceipt(value, image.publicId))}
              className="absolute top-1 right-1 rounded-full bg-background/90 p-0.5 text-foreground shadow-sm hover:bg-background"
              aria-label={`Bỏ ảnh ${index + 1}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {pending.map((item) => (
          <div
            key={item.key}
            className="flex size-20 shrink-0 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed p-2 text-xs text-muted-foreground"
          >
            <span>{item.progress}%</span>
            <Progress value={item.progress} />
          </div>
        ))}
        {canAdd ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            {...dropHandlers}
            className={cn(
              "flex min-h-20 shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed p-2 text-center text-xs text-muted-foreground transition-colors hover:bg-muted/50",
              total === 0 ? "w-full" : "w-20",
              dragging && "border-primary bg-primary/5 text-foreground",
            )}
            aria-label="Thêm ảnh hoá đơn"
          >
            <ImagePlus className="size-4" />
            {total === 0 ? (
              <span>Kéo thả, dán (Ctrl+V) hoặc bấm để chọn ảnh</span>
            ) : null}
          </button>
        ) : null}
      </div>
      <span className="text-xs text-muted-foreground">
        {value.length}/{max} ảnh
      </span>
      {footer}
    </div>
  );

  const viewer = (
    <ReceiptViewer
      images={value}
      open={preview.open && value.length > 0}
      initialIndex={preview.index}
      onOpenChange={(open) => setPreview((current) => ({ ...current, open }))}
    />
  );

  if (!compact) {
    return (
      <div ref={rootRef}>
        {fileInput}
        {gallery}
        {viewer}
      </div>
    );
  }

  const first = value[0];
  return (
    <div ref={rootRef}>
      {fileInput}
      {viewer}
      {first || uploading ? (
        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              {...dropHandlers}
              className={cn(
                "relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border",
                dragging && "border-primary",
              )}
              aria-label={`Ảnh hoá đơn (${value.length})`}
            >
              {first ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={receiptThumbUrl(first.url)}
                  alt="Ảnh hoá đơn"
                  className="size-full object-cover"
                />
              ) : null}
              {uploading ? (
                <span className="absolute inset-0 flex items-center justify-center bg-background/60">
                  <Loader2 className="size-4 animate-spin" />
                </span>
              ) : null}
              {value.length > 1 ? (
                <span className="absolute right-0 bottom-0 rounded-tl-md bg-primary px-1 text-[10px] leading-4 text-primary-foreground">
                  {value.length}
                </span>
              ) : null}
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-80"
            align="end"
            // A dialog opened from the footer (e.g. receipt reading) must not
            // close the popover, which would unmount that dialog.
            onFocusOutside={(event) => {
              if (isInsideReceiptDialog(event.target)) {
                event.preventDefault();
              }
            }}
            onInteractOutside={(event) => {
              if (isInsideReceiptDialog(event.target)) {
                event.preventDefault();
              }
            }}
            onPaste={(event) => {
              // The popover is portaled outside the row's paste scope.
              const files = pickImagesFromClipboard(event.clipboardData);
              if (files.length > 0) {
                event.preventDefault();
                addFiles(files);
              }
            }}
          >
            {gallery}
          </PopoverContent>
        </Popover>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          {...dropHandlers}
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md border border-dashed text-muted-foreground transition-colors hover:bg-muted/50",
            dragging && "border-primary bg-primary/5 text-foreground",
          )}
          aria-label="Thêm ảnh hoá đơn"
        >
          <ImagePlus className="size-4" />
        </button>
      )}
    </div>
  );
}
