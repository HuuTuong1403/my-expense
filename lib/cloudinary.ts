// Server-only: reads CLOUDINARY_API_SECRET. Import only from actions/.
import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import type { ReceiptImage } from "@/lib/receipt-image";

interface CloudinaryEnv {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function readEnv(): CloudinaryEnv {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("CLOUDINARY_NOT_CONFIGURED");
  }
  return { cloudName, apiKey, apiSecret };
}

export function receiptFolder(userId: string): string {
  return `my-expense/receipts/${userId}`;
}

const RECEIPT_NAME = /^[A-Za-z0-9_-]+$/;

/**
 * The server picks the full public_id (folder + random name) and signs it, so
 * the result is the same in fixed- and dynamic-folder Cloudinary accounts
 * (dynamic mode does not prefix public_id with the `folder` param).
 */
export function signReceiptUpload(userId: string): {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  publicId: string;
  signature: string;
} {
  const env = readEnv();
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `${receiptFolder(userId)}/${randomUUID().replace(/-/g, "")}`;
  const signature = cloudinary.utils.api_sign_request(
    { public_id: publicId, timestamp },
    env.apiSecret,
  );
  return {
    cloudName: env.cloudName,
    apiKey: env.apiKey,
    timestamp,
    publicId,
    signature,
  };
}

/** Canonical delivery URL; the server never stores a client-supplied URL. */
export function receiptUrlFor(publicId: string): string {
  const { cloudName } = readEnv();
  return `https://res.cloudinary.com/${cloudName}/image/upload/${publicId}`;
}

export function isOwnedReceipt(
  userId: string,
  receipt: { url?: string | null; publicId?: string | null },
): boolean {
  const { url, publicId } = receipt;
  if (!url && !publicId) {
    return true;
  }
  if (!url || !publicId) {
    return false;
  }
  const prefix = `${receiptFolder(userId)}/`;
  return (
    publicId.startsWith(prefix) &&
    RECEIPT_NAME.test(publicId.slice(prefix.length))
  );
}

export async function destroyReceipt(publicId: string): Promise<void> {
  try {
    const env = readEnv();
    cloudinary.config({
      cloud_name: env.cloudName,
      api_key: env.apiKey,
      api_secret: env.apiSecret,
      secure: true,
    });
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error("destroyReceipt failed", publicId, error);
  }
}

/**
 * Validates a client-supplied receipt and returns the fields to store, with
 * the URL rebuilt from the public id. Returns null when the receipt is not the
 * user's. Throws CLOUDINARY_NOT_CONFIGURED when env is missing.
 */
export function resolveReceipt(
  userId: string,
  receipt: { url?: string | null; publicId?: string | null },
): { receiptUrl: string | null; receiptPublicId: string | null } | null {
  if (!isOwnedReceipt(userId, receipt)) {
    return null;
  }
  if (!receipt.publicId) {
    return { receiptUrl: null, receiptPublicId: null };
  }
  return {
    receiptUrl: receiptUrlFor(receipt.publicId),
    receiptPublicId: receipt.publicId,
  };
}

/**
 * Validates every client-supplied receipt; one invalid entry rejects the
 * whole list (returns null). URLs are rebuilt from the public ids.
 */
export function resolveReceipts(
  userId: string,
  list: { url: string; publicId: string }[],
): ReceiptImage[] | null {
  const resolved: ReceiptImage[] = [];
  for (const item of list) {
    if (!item.url || !item.publicId) {
      return null;
    }
    const receipt = resolveReceipt(userId, item);
    if (!receipt?.receiptUrl || !receipt.receiptPublicId) {
      return null;
    }
    resolved.push({ url: receipt.receiptUrl, publicId: receipt.receiptPublicId });
  }
  return resolved;
}
