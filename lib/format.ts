export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts a Vietnam date key ("YYYY-MM-DD"), an ISO timestamp or a Date. */
export function formatWeekdayDate(value: string | Date): string {
  const date =
    typeof value !== "string"
      ? value
      : DATE_KEY.test(value)
        ? new Date(`${value}T00:00:00+07:00`)
        : new Date(value);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function formatVndCompact(amount: number): string {
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `${millions.toLocaleString("vi-VN", { maximumFractionDigits: millions >= 10 ? 0 : 1 })}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000).toLocaleString("vi-VN")}k`;
  }
  return amount.toLocaleString("vi-VN");
}

export const WALLET_TYPE_LABEL: Record<string, string> = {
  cash: "Tiền mặt",
  bank: "Ngân hàng",
  ewallet: "Ví điện tử",
  credit: "Thẻ tín dụng",
  savings: "Tiết kiệm",
};

/** User-facing wallet types (exclude internal savings wallets). */
export const SPENDING_WALLET_TYPE_LABEL: Record<string, string> = {
  cash: "Tiền mặt",
  bank: "Ngân hàng",
  ewallet: "Ví điện tử",
  credit: "Thẻ tín dụng",
};

export const TRANSACTION_TYPE_LABEL: Record<string, string> = {
  income: "Thu nhập",
  expense: "Chi tiêu",
  transfer: "Chuyển khoản",
  debt: "Vay nợ",
};

export const PERIOD_LABEL: Record<string, string> = {
  "this-month": "Tháng này",
  "last-month": "Tháng trước",
  "this-quarter": "Quý này",
  "last-quarter": "Quý trước",
  "this-year": "Năm nay",
  "last-year": "Năm ngoái",
  custom: "Khoảng ngày tự chọn",
  all: "Toàn bộ thời gian",
};

/** "Hôm nay, 25/12", "Thứ Năm, 24/12", "Thứ Hai, 05/01/2025" when not this year. */
export function formatDayLabel(dateKey: string, today?: string): string {
  const [year, month, day] = dateKey.split("-");
  const sameYear = today === undefined || today.startsWith(year);
  const date = `${day}/${month}${sameYear ? "" : `/${year}`}`;
  if (dateKey === today) {
    return `Hôm nay, ${date}`;
  }
  const weekday = WEEKDAYS[new Date(`${dateKey}T00:00:00Z`).getUTCDay()];
  return `${weekday}, ${date}`;
}

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
