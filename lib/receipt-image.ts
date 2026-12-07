export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export const RECEIPT_MAX_COUNT = 5;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 5;

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export interface ReceiptImage {
  url: string;
  publicId: string;
}

const THUMB_TRANSFORM = "c_fill,w_200,h_200";
const DISPLAY_TRANSFORM = "c_limit,w_1600,q_auto,f_auto";
const DOWNLOAD_TRANSFORM = "fl_attachment";
const UPLOAD_SEGMENT = "/image/upload/";

export function validateReceiptFile(file: {
  type: string;
  size: number;
}): string | null {
  if (!(RECEIPT_TYPES as readonly string[]).includes(file.type)) {
    return "Chỉ chấp nhận JPEG, PNG hoặc WebP";
  }
  if (file.size > RECEIPT_MAX_BYTES) {
    return "Ảnh tối đa 5MB";
  }
  return null;
}

function withTransform(url: string, transform: string): string {
  if (!url.startsWith("https://res.cloudinary.com/")) {
    return url;
  }
  const index = url.indexOf(UPLOAD_SEGMENT);
  if (index === -1) {
    return url;
  }
  const head = url.slice(0, index + UPLOAD_SEGMENT.length);
  return `${head}${transform}/${url.slice(head.length)}`;
}

export function receiptThumbUrl(url: string): string {
  return withTransform(url, THUMB_TRANSFORM);
}

export function receiptDisplayUrl(url: string): string {
  return withTransform(url, DISPLAY_TRANSFORM);
}

export function receiptDownloadUrl(url: string): string {
  return withTransform(url, DOWNLOAD_TRANSFORM);
}

export function pickImageFromClipboard(
  data: { files: ArrayLike<File> } | null,
): File | null {
  if (!data) {
    return null;
  }
  for (const file of Array.from(data.files)) {
    if (file.type.startsWith("image/")) {
      return file;
    }
  }
  return null;
}

export function pickImagesFromClipboard(
  data: { files: ArrayLike<File> } | null,
): File[] {
  if (!data) {
    return [];
  }
  return Array.from(data.files).filter((file) => file.type.startsWith("image/"));
}

/** Splits incoming files into those that fit and the number left over. */
export function takeAvailable<T>(
  files: T[],
  currentCount: number,
  max: number = RECEIPT_MAX_COUNT,
): { accepted: T[]; overflow: number; room: number } {
  const room = Math.max(0, max - currentCount);
  const accepted = files.slice(0, room);
  return { accepted, overflow: files.length - accepted.length, room };
}

export function overflowMessage(room: number): string {
  return room === 0
    ? `Đã đủ ${RECEIPT_MAX_COUNT} ảnh`
    : `Chỉ thêm được ${room} ảnh nữa`;
}

/** Appends to the latest list; ignores duplicates and images past the limit. */
export function appendReceipt(
  list: ReceiptImage[],
  image: ReceiptImage,
  max: number = RECEIPT_MAX_COUNT,
): ReceiptImage[] {
  if (list.length >= max || list.some((item) => item.publicId === image.publicId)) {
    return list;
  }
  return [...list, image];
}

export function removeReceipt(list: ReceiptImage[], publicId: string): ReceiptImage[] {
  return list.filter((item) => item.publicId !== publicId);
}

/** Public ids present in `old` but not in `next` — the images to delete. */
export function removedReceiptIds(
  old: { publicId: string }[],
  next: { publicId: string }[],
): string[] {
  const kept = new Set(next.map((item) => item.publicId));
  return old.map((item) => item.publicId).filter((id) => !kept.has(id));
}

export function clampZoom(scale: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale));
}
