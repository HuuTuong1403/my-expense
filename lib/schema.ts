import mongoose, { type Model, type Schema } from "mongoose";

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

/**
 * Registers a model, replacing a previously registered one whose schema differs.
 * `models.X || model(...)` keeps the first schema for the life of the dev server,
 * so after a schema change hot reload Mongoose (strict mode) silently drops new fields.
 */
export function defineModel<T>(name: string, schema: Schema): Model<T> {
  // Untyped registration + one cast: letting TS infer through mongoose.model's
  // overloads from a generic helper exhausts tsc's memory.
  const existing = mongoose.models[name];
  if (existing && existing.schema !== schema) {
    mongoose.deleteModel(name);
  }
  const registered =
    existing && existing.schema === schema ? existing : mongoose.model(name, schema);
  return registered as unknown as Model<T>;
}
