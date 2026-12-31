import ExcelJS from "exceljs";
import type { TransactionClient } from "@/types";
import { TRANSACTION_TYPE_LABEL } from "@/lib/format";

export const TEMPLATE_HEADERS = [
  "Ngày",
  "Giờ",
  "Loại",
  "Số tiền",
  "Ghi chú",
  "Danh mục",
  "Ví",
  "Ví đích",
];

export async function buildTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Giao dịch");
  sheet.addRow(TEMPLATE_HEADERS);
  sheet.addRow([
    "10/09/2026",
    "07:30",
    "Chi tiêu",
    50000,
    "Cafe sáng",
    "Ăn uống",
    "Tiền mặt",
    "",
  ]);
  sheet.addRow([
    "11/09/2026",
    "09:00",
    "Thu nhập",
    15000000,
    "",
    "Lương",
    "Tiền mặt",
    "",
  ]);
  sheet.columns = TEMPLATE_HEADERS.map(() => ({ width: 18 }));
  return workbook.xlsx.writeBuffer();
}

export async function buildExportBuffer(rows: TransactionClient[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Giao dịch");
  sheet.addRow(TEMPLATE_HEADERS);
  for (const row of rows) {
    const occurredAt = new Date(row.occurredAt);
    sheet.addRow([
      formatExcelDate(occurredAt),
      formatExcelTime(occurredAt),
      TRANSACTION_TYPE_LABEL[row.type],
      row.amount,
      row.note ?? "",
      row.categoryName ?? "",
      ...walletColumns(row),
    ]);
  }
  sheet.columns = TEMPLATE_HEADERS.map(() => ({ width: 18 }));
  return workbook.xlsx.writeBuffer();
}

export function buildCsv(rows: TransactionClient[]) {
  const lines = [TEMPLATE_HEADERS.join(",")];
  for (const row of rows) {
    const occurredAt = new Date(row.occurredAt);
    const values = [
      formatExcelDate(occurredAt),
      formatExcelTime(occurredAt),
      TRANSACTION_TYPE_LABEL[row.type],
      String(row.amount),
      row.note ?? "",
      row.categoryName ?? "",
      ...walletColumns(row),
    ].map((value) => `"${String(value).replaceAll('"', '""')}"`);
    lines.push(values.join(","));
  }
  return lines.join("\n");
}

/** "Ví" and "Ví đích": money leaves the first one and arrives in the second. */
function walletColumns(row: TransactionClient): [string, string] {
  return row.type === "transfer" || row.type === "debt"
    ? [row.fromWalletName ?? "", row.toWalletName ?? ""]
    : [row.walletName ?? "", ""];
}

export function parseType(value: unknown): "income" | "expense" | "transfer" | null {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (["thu nhập", "thu", "income"].includes(raw)) {
    return "income";
  }
  if (["chi tiêu", "chi", "expense"].includes(raw)) {
    return "expense";
  }
  if (["chuyển khoản", "chuyen khoan", "ck", "transfer"].includes(raw)) {
    return "transfer";
  }
  return null;
}

export function parseExcelDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === "number") {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + value * 86400000);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === "string" && value.trim()) {
    const trimmed = value.trim();
    const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      return new Date(`${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}T00:00:00`);
    }
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function parseExcelTime(value: unknown): { hours: number; minutes: number } | null {
  if (value == null || value === "") {
    return null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return { hours: value.getHours(), minutes: value.getMinutes() };
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value >= 0 && value < 1) {
      const totalMinutes = Math.round(value * 24 * 60) % (24 * 60);
      return {
        hours: Math.floor(totalMinutes / 60),
        minutes: totalMinutes % 60,
      };
    }
    if (Number.isInteger(value) && value >= 0 && value <= 2359) {
      const padded = String(value).padStart(4, "0");
      const hours = Number(padded.slice(0, 2));
      const minutes = Number(padded.slice(2));
      if (hours <= 23 && minutes <= 59) {
        return { hours, minutes };
      }
    }
    return null;
  }
  if (typeof value === "string" && value.trim()) {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (match) {
      const hours = Number(match[1]);
      const minutes = Number(match[2]);
      if (hours <= 23 && minutes <= 59) {
        return { hours, minutes };
      }
      return null;
    }
    const digits = trimmed.replace(/\D/g, "");
    if (digits.length === 3 || digits.length === 4) {
      const padded = digits.padStart(4, "0");
      const hours = Number(padded.slice(0, 2));
      const minutes = Number(padded.slice(2));
      if (hours <= 23 && minutes <= 59) {
        return { hours, minutes };
      }
    }
  }
  return null;
}

export function applyExcelTime(date: Date, time: { hours: number; minutes: number } | null) {
  const next = new Date(date);
  if (!time) {
    return next;
  }
  next.setHours(time.hours, time.minutes, 0, 0);
  return next;
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function formatExcelDate(date: Date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function formatExcelTime(date: Date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function parseAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.abs(value);
  }
  if (typeof value === "string") {
    const normalized = value.replaceAll(".", "").replaceAll(",", ".").replace(/[^\d.-]/g, "");
    const amount = Number(normalized);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  }
  return null;
}
