import * as Md from "react-icons/md";
import * as Fa from "react-icons/fa";
import * as Hi from "react-icons/hi";
import { ICON_GROUPS } from "@/lib/icon-groups";

export const COLOR_OPTIONS = [
  "#16a34a",
  "#22c55e",
  "#0d9488",
  "#059669",
  "#f97316",
  "#fb923c",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#6366f1",
  "#14b8a6",
  "#a855f7",
  "#f43f5e",
  "#0ea5e9",
  "#64748b",
  "#eab308",
  "#84cc16",
];

const ICON_NAME_PATTERN = /^(Md|Fa|Hi)[A-Z]/;

function collectPackNames(pack: object) {
  return Object.keys(pack).filter((key) => ICON_NAME_PATTERN.test(key));
}

const ALL_ICON_NAMES: string[] = [Md, Fa, Hi].flatMap(collectPackNames);

/** Lowercase words without diacritics, so "ca phe" finds "cà phê". */
function toWords(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

const KEYWORDS: { name: string; words: string[] }[] = ICON_GROUPS.flatMap((group) =>
  Object.entries(group.icons).map(([name, keywords]) => ({ name, words: toWords(keywords) })),
);

/**
 * Vietnamese keywords first (whole words; the last one may be half-typed),
 * then any react-icons name containing the English term.
 */
export function searchIcons(query: string, limit = 120): string[] {
  const words = toWords(query);
  if (words.length === 0) {
    return [];
  }
  const last = words.length - 1;
  const matches = KEYWORDS.filter((item) =>
    words.every((word, index) =>
      item.words.some((known) => (index === last ? known.startsWith(word) : known === word)),
    ),
  ).map((item) => item.name);

  const term = words.join("");
  // Two letters match almost every English name; wait for a real word.
  const byName =
    term.length < 3 ? [] : ALL_ICON_NAMES.filter((name) => name.toLowerCase().includes(term));
  return [...new Set([...matches, ...byName])].slice(0, limit);
}
