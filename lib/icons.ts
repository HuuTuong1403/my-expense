import * as Md from "react-icons/md";
import * as Fa from "react-icons/fa";
import * as Hi from "react-icons/hi";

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

export const ICON_OPTIONS = [
  "MdWork",
  "MdEmojiEvents",
  "MdTrendingUp",
  "FaGift",
  "MdMoreHoriz",
  "MdRestaurant",
  "MdDinnerDining",
  "MdLocalCafe",
  "MdDirectionsCar",
  "MdHome",
  "FaShoppingBag",
  "MdLocalHospital",
  "MdSchool",
  "MdSportsEsports",
  "MdReceipt",
  "MdFamilyRestroom",
  "MdPayments",
  "MdAccountBalance",
  "MdAccountBalanceWallet",
  "MdCreditCard",
  "FaWallet",
  "FaUniversity",
  "FaMoneyBillWave",
  "HiCreditCard",
  "MdPhoneIphone",
  "MdFlight",
  "MdPets",
  "MdFitnessCenter",
  "MdMovie",
  "MdLocalGroceryStore",
  "MdElectricalServices",
  "MdWaterDrop",
  "MdWifi",
  "MdChildCare",
  "FaHeart",
  "FaCar",
  "FaHome",
  "HiCash",
  "MdCheckroom",
  "FaShoePrints",
  "MdCake",
] as const;

const ICON_NAME_PATTERN = /^(Md|Fa|Hi)[A-Z]/;

function collectPackNames(pack: object) {
  return Object.keys(pack).filter((key) => ICON_NAME_PATTERN.test(key));
}

const ALL_ICON_NAMES: string[] = Array.from(
  new Set([...ICON_OPTIONS, ...collectPackNames(Md), ...collectPackNames(Fa), ...collectPackNames(Hi)]),
);

export function searchIcons(query: string, limit = 80): string[] {
  const term = query.trim().toLowerCase().replaceAll(" ", "");
  if (!term) {
    return ICON_OPTIONS.slice();
  }
  const matches: string[] = [];
  for (const name of ALL_ICON_NAMES) {
    if (name.toLowerCase().includes(term)) {
      matches.push(name);
      if (matches.length >= limit) {
        break;
      }
    }
  }
  return matches;
}
