import { beforeEach, describe, expect, it } from "vitest";
import {
  isOwnedReceipt,
  receiptFolder,
  receiptUrlFor,
  resolveReceipt,
  resolveReceipts,
  signReceiptUpload,
} from "@/lib/cloudinary";

const BASE = "https://res.cloudinary.com/demo/image/upload/v1";

beforeEach(() => {
  process.env.CLOUDINARY_CLOUD_NAME = "demo";
  process.env.CLOUDINARY_API_KEY = "key123";
  process.env.CLOUDINARY_API_SECRET = "secret456";
});

describe("receiptFolder", () => {
  it("scopes receipts per user", () => {
    expect(receiptFolder("u1")).toBe("my-expense/receipts/u1");
  });
});

describe("isOwnedReceipt", () => {
  it("accepts no receipt at all", () => {
    expect(isOwnedReceipt("u1", { url: null, publicId: null })).toBe(true);
    expect(isOwnedReceipt("u1", {})).toBe(true);
  });

  it("accepts the user's own receipt", () => {
    expect(
      isOwnedReceipt("u1", {
        url: `${BASE}/my-expense/receipts/u1/a.jpg`,
        publicId: "my-expense/receipts/u1/a",
      }),
    ).toBe(true);
  });

  it("rejects another user's folder", () => {
    expect(
      isOwnedReceipt("u1", {
        url: `${BASE}/my-expense/receipts/u2/a.jpg`,
        publicId: "my-expense/receipts/u2/a",
      }),
    ).toBe(false);
  });

  it("rejects a folder that only shares the prefix", () => {
    expect(
      isOwnedReceipt("u1", {
        url: `${BASE}/my-expense/receipts/u1evil/a.jpg`,
        publicId: "my-expense/receipts/u1evil/a",
      }),
    ).toBe(false);
  });

  it("rejects a bare folder or nested / odd public ids", () => {
    const url = `${BASE}/x.jpg`;
    expect(
      isOwnedReceipt("u1", { url, publicId: "my-expense/receipts/u1/" }),
    ).toBe(false);
    expect(
      isOwnedReceipt("u1", { url, publicId: "my-expense/receipts/u1/a/../u2/b" }),
    ).toBe(false);
    expect(
      isOwnedReceipt("u1", { url, publicId: "my-expense/receipts/u1/a.jpg" }),
    ).toBe(false);
  });

  it("rejects when only one of url / publicId is set", () => {
    expect(
      isOwnedReceipt("u1", {
        url: `${BASE}/my-expense/receipts/u1/a.jpg`,
        publicId: null,
      }),
    ).toBe(false);
    expect(
      isOwnedReceipt("u1", { url: null, publicId: "my-expense/receipts/u1/a" }),
    ).toBe(false);
  });
});

describe("receiptUrlFor", () => {
  it("builds the canonical delivery URL from the public id", () => {
    expect(receiptUrlFor("my-expense/receipts/u1/abc")).toBe(
      "https://res.cloudinary.com/demo/image/upload/my-expense/receipts/u1/abc",
    );
  });
});

describe("signReceiptUpload", () => {
  it("signs a server-chosen public id inside the user's folder", () => {
    const signed = signReceiptUpload("u1");
    expect(signed.publicId).toMatch(/^my-expense\/receipts\/u1\/[A-Za-z0-9_-]+$/);
    expect(isOwnedReceipt("u1", { url: "x", publicId: signed.publicId })).toBe(
      true,
    );
    expect(signReceiptUpload("u1").publicId).not.toBe(signed.publicId);
    expect(signed.cloudName).toBe("demo");
    expect(signed.apiKey).toBe("key123");
    expect(typeof signed.timestamp).toBe("number");
    expect(signed.signature).toMatch(/^[0-9a-f]{40}$/);
  });

  it("throws when Cloudinary is not configured", () => {
    delete process.env.CLOUDINARY_API_SECRET;
    expect(() => signReceiptUpload("u1")).toThrow("CLOUDINARY_NOT_CONFIGURED");
  });
});

describe("resolveReceipt", () => {
  it("returns empty fields when there is no receipt", () => {
    expect(resolveReceipt("u1", { url: null, publicId: null })).toEqual({
      receiptUrl: null,
      receiptPublicId: null,
    });
  });

  it("replaces the client URL with the canonical one", () => {
    expect(
      resolveReceipt("u1", {
        url: "https://res.cloudinary.com/demo/image/fetch/https://evil.com/x.png",
        publicId: "my-expense/receipts/u1/abc",
      }),
    ).toEqual({
      receiptUrl:
        "https://res.cloudinary.com/demo/image/upload/my-expense/receipts/u1/abc",
      receiptPublicId: "my-expense/receipts/u1/abc",
    });
  });

  it("returns null for a receipt the user does not own", () => {
    expect(
      resolveReceipt("u1", { url: "x", publicId: "my-expense/receipts/u2/abc" }),
    ).toBeNull();
  });
});

describe("resolveReceipts", () => {
  const own = (id: string) => ({
    url: "https://evil.com/x.png",
    publicId: `my-expense/receipts/u1/${id}`,
  });

  it("returns an empty list for no receipts", () => {
    expect(resolveReceipts("u1", [])).toEqual([]);
  });

  it("rebuilds every URL from its public id, keeping order", () => {
    expect(resolveReceipts("u1", [own("b"), own("a")])).toEqual([
      {
        url: "https://res.cloudinary.com/demo/image/upload/my-expense/receipts/u1/b",
        publicId: "my-expense/receipts/u1/b",
      },
      {
        url: "https://res.cloudinary.com/demo/image/upload/my-expense/receipts/u1/a",
        publicId: "my-expense/receipts/u1/a",
      },
    ]);
  });

  it("rejects the whole list when one receipt is not the user's", () => {
    expect(
      resolveReceipts("u1", [own("a"), { url: "x", publicId: "my-expense/receipts/u2/a" }]),
    ).toBeNull();
  });

  it("rejects an empty receipt entry", () => {
    expect(resolveReceipts("u1", [{ url: "", publicId: "" }])).toBeNull();
  });
});
