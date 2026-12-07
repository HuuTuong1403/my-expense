// Server-only: reads CLOUDINARY_API_SECRET. Import only from actions/.
import { v2 as cloudinary } from "cloudinary";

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

export function signReceiptUpload(userId: string): {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
} {
  const env = readEnv();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = receiptFolder(userId);
  const signature = cloudinary.utils.api_sign_request(
    { folder, timestamp },
    env.apiSecret,
  );
  return {
    cloudName: env.cloudName,
    apiKey: env.apiKey,
    timestamp,
    folder,
    signature,
  };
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
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) {
    return false;
  }
  return (
    publicId.startsWith(`${receiptFolder(userId)}/`) &&
    url.startsWith(`https://res.cloudinary.com/${cloudName}/`)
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
