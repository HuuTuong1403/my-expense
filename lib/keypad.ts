import { evaluateAmount, formatAmountText } from "@/lib/amount-expression";

/** Calculator keypad of the "Thêm giao dịch" screen: "35.000 + 20.000". */
export type KeypadOperator = "+" | "−" | "×" | "÷";
export type KeypadKey =
  | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
  | "000"
  | "back"
  | KeypadOperator;

const OPERATORS = new Set<string>(["+", "−", "×", "÷"]);
const MAX_DIGITS = 12;

function isOperator(value: string | undefined): value is KeypadOperator {
  return value !== undefined && OPERATORS.has(value);
}

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function pressKey(text: string, key: KeypadKey): string {
  const parts = text.split(" ").filter(Boolean);
  const last = parts.at(-1);

  if (key === "back") {
    if (last === undefined) {
      return "";
    }
    const digits = isOperator(last) ? "" : last.replace(/\D/g, "").slice(0, -1);
    return [...parts.slice(0, -1), ...(digits ? [group(digits)] : [])].join(" ");
  }

  if (isOperator(key)) {
    if (last === undefined) {
      return "";
    }
    return [...(isOperator(last) ? parts.slice(0, -1) : parts), key].join(" ");
  }

  const continuing = last !== undefined && !isOperator(last);
  const current = continuing ? last.replace(/\D/g, "") : "";
  const digits = (current + key).replace(/^0+/, "");
  if (digits === "" || digits.length > MAX_DIGITS) {
    return text;
  }
  return [...(continuing ? parts.slice(0, -1) : parts), group(digits)].join(" ");
}

/** Amount of the expression; an operator without its second number is ignored. */
export function keypadValue(text: string): number | "" {
  const expression = text.replace(/\s*[+−×÷]\s*$/, "").replaceAll("−", "-");
  return evaluateAmount(expression) ?? "";
}

/** The typed expression, unless the amount was changed elsewhere (OCR, hoàn tác). */
export function keypadText(draft: string, amount: number | ""): string {
  return keypadValue(draft) === amount ? draft : formatAmountText(amount);
}
