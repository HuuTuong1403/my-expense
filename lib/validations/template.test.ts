import { describe, expect, it } from "vitest";
import { templateSchema, templateUpdateSchema } from "@/lib/validations/template";

const id = "a".repeat(24);
const valid = {
  name: "Cà phê",
  type: "expense",
  amount: 35_000,
  walletId: id,
  categoryId: id,
  onHome: true,
};

function firstError(input: unknown) {
  const parsed = templateSchema.safeParse(input);
  return parsed.success ? null : parsed.error.issues[0]?.message;
}

describe("templateSchema", () => {
  it("accepts a full template and trims the name", () => {
    expect(templateSchema.parse({ ...valid, name: "  Cà phê " })).toEqual(valid);
  });

  it("requires a name of at most 40 characters", () => {
    expect(firstError({ ...valid, name: "" })).toBe("Tên bắt buộc");
    expect(firstError({ ...valid, name: "   " })).toBe("Tên bắt buộc");
    expect(firstError({ ...valid, name: "a".repeat(41) })).toBe("Tên tối đa 40 ký tự");
    expect(firstError({ ...valid, name: "a".repeat(40) })).toBeNull();
  });

  it("requires a positive amount", () => {
    expect(firstError({ ...valid, amount: 0 })).toBe("Số tiền phải lớn hơn 0");
    expect(firstError({ ...valid, amount: -1 })).toBe("Số tiền phải lớn hơn 0");
    expect(firstError({ ...valid, amount: "abc" })).toBe("Số tiền không hợp lệ");
  });

  it("does not allow transfers", () => {
    expect(templateSchema.safeParse({ ...valid, type: "transfer" }).success).toBe(false);
  });

  it("requires a wallet and a category", () => {
    expect(firstError({ ...valid, walletId: "" })).toBe("Cần chọn ví");
    expect(firstError({ ...valid, categoryId: "" })).toBe("Cần chọn danh mục");
  });

  it("stays off the home screen by default", () => {
    expect(templateSchema.parse({ ...valid, onHome: undefined }).onHome).toBe(false);
  });
});

describe("templateUpdateSchema", () => {
  it("requires a valid id", () => {
    expect(templateUpdateSchema.safeParse({ ...valid, id: "x" }).success).toBe(false);
    expect(templateUpdateSchema.safeParse({ ...valid, id }).success).toBe(true);
  });
});
