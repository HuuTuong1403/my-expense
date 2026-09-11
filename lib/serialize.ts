import { Types } from "mongoose";

function isObjectId(value: unknown): value is Types.ObjectId {
  return value instanceof Types.ObjectId;
}

export function serializeDoc<T>(doc: unknown): T {
  if (doc == null) {
    return doc as T;
  }

  if (Array.isArray(doc)) {
    return doc.map((item) => serializeDoc(item)) as T;
  }

  if (doc instanceof Date) {
    return doc.toISOString() as T;
  }

  if (isObjectId(doc)) {
    return String(doc) as T;
  }

  if (Buffer.isBuffer(doc)) {
    return doc.toString("base64") as T;
  }

  if (typeof doc === "object") {
    const maybeToObject = doc as { toObject?: () => Record<string, unknown> };
    const raw =
      typeof maybeToObject.toObject === "function"
        ? maybeToObject.toObject()
        : (doc as Record<string, unknown>);
    const out: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(raw)) {
      if (key === "__v") {
        continue;
      }
      if (key === "_id") {
        out.id = String(value);
        continue;
      }
      out[key] = serializeDoc(value);
    }

    return out as T;
  }

  return doc as T;
}

export function serializeMany<T>(docs: unknown[]): T[] {
  return docs.map((doc) => serializeDoc<T>(doc));
}
