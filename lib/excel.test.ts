import { describe, expect, it } from "vitest";
import { buildCsv, parseType, TEMPLATE_HEADERS } from "@/lib/excel";
import type { TransactionClient } from "@/types";

const debtRow = (extra: Partial<TransactionClient>) =>
  ({
    type: "debt",
    amount: 500_000,
    note: "Cho Lan vay",
    occurredAt: "2026-12-28T03:00:00.000Z",
    ...extra,
  }) as TransactionClient;

/** The exported cells of one row, by header. */
function cells(row: TransactionClient) {
  const values = buildCsv([row]).split("\n")[1].slice(1, -1).split('","');
  return Object.fromEntries(TEMPLATE_HEADERS.map((header, index) => [header, values[index]]));
}

describe("debts in the export", () => {
  it("puts money going out in the wallet column", () => {
    expect(cells(debtRow({ fromWalletName: "Tiền mặt" }))).toMatchObject({
      Loại: "Vay nợ",
      Ví: "Tiền mặt",
      "Ví đích": "",
    });
  });

  it("puts money coming in in the destination column", () => {
    expect(cells(debtRow({ toWalletName: "Ngân hàng" }))).toMatchObject({
      Loại: "Vay nợ",
      Ví: "",
      "Ví đích": "Ngân hàng",
    });
  });

  it("does not import the type back", () => {
    expect(parseType("Vay nợ")).toBeNull();
  });
});
