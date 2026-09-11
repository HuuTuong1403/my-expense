import type { Schema } from "mongoose";

export function applyIdTransform(schema: Schema): void {
  const transform = (_doc: unknown, ret: Record<string, unknown>) => {
    if (ret._id) {
      ret.id = String(ret._id);
      delete ret._id;
    }
    delete ret.__v;
    return ret;
  };

  schema.set("toJSON", { virtuals: true, versionKey: false, transform });
  schema.set("toObject", { virtuals: true, versionKey: false, transform });
}
