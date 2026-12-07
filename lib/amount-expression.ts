/**
 * Evaluates quick-entry amount expressions such as "45k+15k", "120k/3",
 * "1.5m" or "25.000". No eval: a small recursive-descent parser.
 *
 * expr   := term (("+" | "-") term)*
 * term   := factor (("*" | "/" | "x" | "×" | "÷") factor)*
 * factor := "-"? (number suffix? | "(" expr ")")
 * suffix := k | K (×1.000) | m | M (×1.000.000)
 *
 * "." or "," followed by exactly three digits (and no further digit) is a
 * thousands separator; otherwise it is the decimal point.
 */

type Token =
  | { kind: "num"; value: number }
  | { kind: "op"; value: "+" | "-" | "*" | "/" }
  | { kind: "paren"; value: "(" | ")" };

const SUFFIX: Record<string, number> = { k: 1_000, K: 1_000, m: 1_000_000, M: 1_000_000 };
const MUL = new Set(["*", "x", "X", "×"]);
const DIV = new Set(["/", "÷"]);

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= "0" && char <= "9";
}

function readNumber(text: string, start: number): { value: number; end: number } | null {
  let digits = "";
  let hasDecimal = false;
  let i = start;
  while (i < text.length) {
    const char = text[i];
    if (isDigit(char)) {
      digits += char;
      i += 1;
      continue;
    }
    if (char === "." || char === ",") {
      const next3 = text.slice(i + 1, i + 4);
      const isGroup = /^\d{3}$/.test(next3) && !isDigit(text[i + 4]);
      if (isGroup && !hasDecimal) {
        i += 1;
        continue;
      }
      if (hasDecimal || !isDigit(text[i + 1])) {
        return null;
      }
      hasDecimal = true;
      digits += ".";
      i += 1;
      continue;
    }
    break;
  }
  if (!digits) {
    return null;
  }
  let value = Number(digits);
  const suffix = text[i];
  if (suffix !== undefined && SUFFIX[suffix]) {
    value *= SUFFIX[suffix];
    i += 1;
  }
  return { value, end: i };
}

function tokenize(text: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === " " || char === "\t") {
      i += 1;
      continue;
    }
    if (isDigit(char) || ((char === "." || char === ",") && isDigit(text[i + 1]))) {
      const read = readNumber(text, i);
      if (!read) {
        return null;
      }
      tokens.push({ kind: "num", value: read.value });
      i = read.end;
      // A suffix may be separated from its number by spaces: "10 k".
      let j = i;
      while (text[j] === " ") j += 1;
      const spaced = text[j];
      if (j > i && spaced !== undefined && SUFFIX[spaced] && !isDigit(text[j + 1])) {
        const last = tokens[tokens.length - 1] as { kind: "num"; value: number };
        last.value *= SUFFIX[spaced];
        i = j + 1;
      }
      continue;
    }
    if (char === "+" || char === "-") {
      tokens.push({ kind: "op", value: char });
    } else if (MUL.has(char)) {
      tokens.push({ kind: "op", value: "*" });
    } else if (DIV.has(char)) {
      tokens.push({ kind: "op", value: "/" });
    } else if (char === "(" || char === ")") {
      tokens.push({ kind: "paren", value: char });
    } else {
      return null;
    }
    i += 1;
  }
  return tokens;
}

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): number | null {
    const value = this.expr();
    if (value === null || this.pos !== this.tokens.length) {
      return null;
    }
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private expr(): number | null {
    let left = this.term();
    while (left !== null) {
      const token = this.peek();
      if (token?.kind !== "op" || (token.value !== "+" && token.value !== "-")) {
        break;
      }
      this.pos += 1;
      const right = this.term();
      if (right === null) {
        return null;
      }
      left = token.value === "+" ? left + right : left - right;
    }
    return left;
  }

  private term(): number | null {
    let left = this.factor();
    while (left !== null) {
      const token = this.peek();
      if (token?.kind !== "op" || (token.value !== "*" && token.value !== "/")) {
        break;
      }
      this.pos += 1;
      const right = this.factor();
      if (right === null) {
        return null;
      }
      if (token.value === "/" && right === 0) {
        return null;
      }
      left = token.value === "*" ? left * right : left / right;
    }
    return left;
  }

  private factor(): number | null {
    const token = this.peek();
    if (token?.kind === "op" && token.value === "-") {
      this.pos += 1;
      const value = this.factor();
      return value === null ? null : -value;
    }
    if (token?.kind === "num") {
      this.pos += 1;
      return token.value;
    }
    if (token?.kind === "paren" && token.value === "(") {
      this.pos += 1;
      const value = this.expr();
      const close = this.peek();
      if (value === null || close?.kind !== "paren" || close.value !== ")") {
        return null;
      }
      this.pos += 1;
      return value;
    }
    return null;
  }
}

export function evaluateAmount(text: string): number | null {
  const tokens = tokenize(text.trim());
  if (!tokens || tokens.length === 0) {
    return null;
  }
  const value = new Parser(tokens).parse();
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

export function isPlainNumber(text: string): boolean {
  return /^[\d.,\s]+$/.test(text) && /\d/.test(text);
}

export function formatAmountText(value: number | ""): string {
  if (value === "" || Number.isNaN(value)) {
    return "";
  }
  return String(Math.trunc(Math.abs(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Digits as this input formats them ("1.234.567"), possibly with digits just
 * typed at the end ("1.2345"). Anything else ("2.", "1.5", "2,5") is kept as
 * typed and evaluated, so decimals survive key-by-key typing.
 */
const FORMATTED_NUMBER = /^\d{1,3}(\.\d{3})*\d*$/;

export function isFormattedNumber(text: string): boolean {
  return FORMATTED_NUMBER.test(text);
}

/** What the amount field shows and emits after the user types `raw`. */
export function nextAmountText(raw: string): { text: string; value: number | "" } {
  if (raw.trim() === "") {
    return { text: "", value: "" };
  }
  if (isFormattedNumber(raw)) {
    const value = Number(raw.replace(/\D/g, ""));
    return { text: formatAmountText(value), value };
  }
  return { text: raw, value: evaluateAmount(raw) ?? "" };
}
