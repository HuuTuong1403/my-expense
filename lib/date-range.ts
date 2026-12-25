import type { PeriodFilter } from "@/types";

const TIME_ZONE = "Asia/Ho_Chi_Minh";

function vnDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function vnBoundary(year: number, month: number, day: number, end = false): Date {
  const suffix = end ? "T23:59:59.999+07:00" : "T00:00:00.000+07:00";
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return new Date(`${year}-${mm}-${dd}${suffix}`);
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getPeriodRange(
  period: PeriodFilter,
  customFrom?: string,
  customTo?: string
): { from?: Date; to?: Date } {
  if (period === "all") {
    return {};
  }

  if (period === "custom") {
    return {
      from: customFrom ? vnBoundary(...splitIso(customFrom), false) : undefined,
      to: customTo ? vnBoundary(...splitIso(customTo), true) : undefined,
    };
  }

  const { year, month } = vnDateParts();

  if (period === "this-month") {
    return {
      from: vnBoundary(year, month, 1),
      to: vnBoundary(year, month, daysInMonth(year, month), true),
    };
  }

  if (period === "last-month") {
    const lastMonth = month === 1 ? 12 : month - 1;
    const lastYear = month === 1 ? year - 1 : year;
    return {
      from: vnBoundary(lastYear, lastMonth, 1),
      to: vnBoundary(lastYear, lastMonth, daysInMonth(lastYear, lastMonth), true),
    };
  }

  if (period === "this-quarter" || period === "last-quarter") {
    const currentQuarter = Math.ceil(month / 3);
    const quarter =
      period === "this-quarter"
        ? currentQuarter
        : currentQuarter === 1
          ? 4
          : currentQuarter - 1;
    const quarterYear =
      period === "last-quarter" && currentQuarter === 1 ? year - 1 : year;
    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    return {
      from: vnBoundary(quarterYear, startMonth, 1),
      to: vnBoundary(
        quarterYear,
        endMonth,
        daysInMonth(quarterYear, endMonth),
        true,
      ),
    };
  }

  if (period === "this-year") {
    return { from: vnBoundary(year, 1, 1), to: vnBoundary(year, 12, 31, true) };
  }

  if (period === "last-year") {
    return { from: vnBoundary(year - 1, 1, 1), to: vnBoundary(year - 1, 12, 31, true) };
  }

  return {};
}

/** A calendar month in Vietnam time, wherever the server runs. */
export function getMonthRange(year: number, month: number): { from: Date; to: Date } {
  return {
    from: vnBoundary(year, month, 1),
    to: vnBoundary(year, month, daysInMonth(year, month), true),
  };
}

export function currentYearMonth(): { year: number; month: number } {
  const { year, month } = vnDateParts();
  return { year, month };
}

export function toVnDateKey(value: string | Date): string {
  const { year, month, day } = vnDateParts(
    typeof value === "string" ? new Date(value) : value,
  );
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getDayRange(dateKey: string): { from: Date; to: Date } {
  const [year, month, day] = splitIso(dateKey);
  return {
    from: vnBoundary(year, month, day, false),
    to: vnBoundary(year, month, day, true),
  };
}

function splitIso(value: string): [number, number, number] {
  const date = value.slice(0, 10);
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Moves `value` to the VN calendar day `dateKey` (YYYY-MM-DD), keeping its VN time of day. */
export function setVnDatePart(value: Date, dateKey: string): Date {
  const vn = new Date(value.getTime() + VN_OFFSET_MS);
  const [year, month, day] = splitIso(dateKey);
  const shifted = Date.UTC(
    year,
    month - 1,
    day,
    vn.getUTCHours(),
    vn.getUTCMinutes(),
    vn.getUTCSeconds(),
    vn.getUTCMilliseconds(),
  );
  return new Date(shifted - VN_OFFSET_MS);
}

/** The day a date picker shows, whatever zone the device is in. */
export function localDateToKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function keyToLocalDate(key: string): Date {
  const [year, month, day] = splitIso(key);
  return new Date(year, month - 1, day);
}
