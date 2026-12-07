export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export interface ReceiptImage {
  url: string;
  publicId: string;
}

const THUMB_TRANSFORM = "c_fill,w_200,h_200";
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

export function receiptThumbUrl(url: string): string {
  if (!url.startsWith("https://res.cloudinary.com/")) {
    return url;
  }
  const index = url.indexOf(UPLOAD_SEGMENT);
  if (index === -1) {
    return url;
  }
  const head = url.slice(0, index + UPLOAD_SEGMENT.length);
  return `${head}${THUMB_TRANSFORM}/${url.slice(head.length)}`;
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
