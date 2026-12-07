import { describe, expect, it } from "vitest";
import {
  pickImageFromClipboard,
  receiptThumbUrl,
  validateReceiptFile,
} from "@/lib/receipt-image";

describe("validateReceiptFile", () => {
  it("accepts a small PNG", () => {
    expect(validateReceiptFile({ type: "image/png", size: 1000 })).toBeNull();
  });

  it("rejects non-image types", () => {
    expect(validateReceiptFile({ type: "application/pdf", size: 1000 })).toBe(
      "Chỉ chấp nhận JPEG, PNG hoặc WebP",
    );
  });

  it("rejects files over 5MB", () => {
    expect(
      validateReceiptFile({ type: "image/jpeg", size: 6 * 1024 * 1024 }),
    ).toBe("Ảnh tối đa 5MB");
  });

  it("accepts exactly 5MB", () => {
    expect(
      validateReceiptFile({ type: "image/webp", size: 5 * 1024 * 1024 }),
    ).toBeNull();
  });
});

describe("receiptThumbUrl", () => {
  it("inserts the thumbnail transform after /image/upload/", () => {
    expect(
      receiptThumbUrl("https://res.cloudinary.com/demo/image/upload/v1/a/b.jpg"),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_200,h_200/v1/a/b.jpg",
    );
  });

  it("returns non-Cloudinary URLs unchanged", () => {
    expect(receiptThumbUrl("https://example.com/x.jpg")).toBe(
      "https://example.com/x.jpg",
    );
  });
});

describe("pickImageFromClipboard", () => {
  it("returns null for null clipboard data", () => {
    expect(pickImageFromClipboard(null)).toBeNull();
  });

  it("returns null when there are no files (plain text paste)", () => {
    expect(pickImageFromClipboard({ files: [] })).toBeNull();
  });

  it("picks the first image file, skipping non-images", () => {
    const text = new File([""], "a.txt", { type: "text/plain" });
    const img = new File([""], "shot.png", { type: "image/png" });
    expect(pickImageFromClipboard({ files: [text, img] })).toBe(img);
  });
});
