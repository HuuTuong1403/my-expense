import { describe, expect, it } from "vitest";
import {
  appendReceipt,
  clampZoom,
  overflowMessage,
  pickImageFromClipboard,
  pickImagesFromClipboard,
  receiptDisplayUrl,
  receiptDownloadUrl,
  receiptThumbUrl,
  removeReceipt,
  removedReceiptIds,
  takeAvailable,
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

const img = (id: string) => ({ url: `https://x/${id}`, publicId: id });
const CLOUD = "https://res.cloudinary.com/demo/image/upload/v1/a/b.jpg";

describe("takeAvailable", () => {
  it("accepts only as many files as there is room for", () => {
    expect(takeAvailable(["a", "b", "c"], 3)).toEqual({
      accepted: ["a", "b"],
      overflow: 1,
      room: 2,
    });
  });

  it("accepts nothing when full", () => {
    expect(takeAvailable(["a"], 5)).toEqual({ accepted: [], overflow: 1, room: 0 });
  });

  it("never reports negative room", () => {
    expect(takeAvailable(["a"], 7).room).toBe(0);
  });
});

describe("appendReceipt", () => {
  it("appends a new image", () => {
    expect(appendReceipt([img("x")], img("y"))).toEqual([img("x"), img("y")]);
  });

  it("ignores a duplicate public id", () => {
    expect(appendReceipt([img("x")], img("x"))).toEqual([img("x")]);
  });

  it("ignores the image when already at the limit", () => {
    const full = ["a", "b", "c", "d", "e"].map(img);
    expect(appendReceipt(full, img("y"))).toEqual(full);
  });
});

describe("removeReceipt / removedReceiptIds", () => {
  it("removes by public id", () => {
    expect(removeReceipt([img("x"), img("y")], "x")).toEqual([img("y")]);
  });

  it("lists ids dropped from the old list", () => {
    expect(removedReceiptIds([img("x"), img("y")], [img("y")])).toEqual(["x"]);
  });

  it("reports nothing when only the order changed", () => {
    expect(removedReceiptIds([img("x"), img("y")], [img("y"), img("x")])).toEqual([]);
  });
});

describe("receiptDisplayUrl / receiptDownloadUrl", () => {
  it("inserts the display transform", () => {
    expect(receiptDisplayUrl(CLOUD)).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_limit,w_1600,q_auto,f_auto/v1/a/b.jpg",
    );
  });

  it("inserts fl_attachment for downloads", () => {
    expect(receiptDownloadUrl(CLOUD)).toBe(
      "https://res.cloudinary.com/demo/image/upload/fl_attachment/v1/a/b.jpg",
    );
  });

  it("returns non-Cloudinary URLs unchanged", () => {
    expect(receiptDisplayUrl("https://example.com/x.jpg")).toBe(
      "https://example.com/x.jpg",
    );
    expect(receiptDownloadUrl("https://example.com/x.jpg")).toBe(
      "https://example.com/x.jpg",
    );
  });
});

describe("clampZoom", () => {
  it("keeps the scale within 1..5", () => {
    expect(clampZoom(0.5)).toBe(1);
    expect(clampZoom(9)).toBe(5);
    expect(clampZoom(2.5)).toBe(2.5);
  });
});

describe("pickImagesFromClipboard", () => {
  const file = (name: string, type: string) => new File(["x"], name, { type });

  it("returns every image file, skipping non-images", () => {
    const png = file("a.png", "image/png");
    const jpg = file("b.jpg", "image/jpeg");
    expect(
      pickImagesFromClipboard({ files: [png, file("t.txt", "text/plain"), jpg] }),
    ).toEqual([png, jpg]);
  });

  it("returns an empty list for null clipboard data", () => {
    expect(pickImagesFromClipboard(null)).toEqual([]);
  });
});

describe("overflowMessage", () => {
  it("says the gallery is full when there is no room", () => {
    expect(overflowMessage(0)).toBe("Đã đủ 5 ảnh");
  });

  it("says how many more images fit", () => {
    expect(overflowMessage(3)).toBe("Chỉ thêm được 3 ảnh nữa");
  });
});
