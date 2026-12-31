import type { ReceiptImage } from "@/lib/receipt-image";

export type ThemeMode = "light" | "dark" | "system";
export type WalletType = "cash" | "bank" | "ewallet" | "credit" | "savings";
export type SavingsAccountStatus = "active" | "closed";
export type CategoryKind = "income" | "expense";
export type TransactionType = "income" | "expense" | "transfer" | "debt";
export type RecurringFrequency = "week" | "month" | "year";
export type RecurringMode = "auto" | "confirm";
export type RecurringStatus = "active" | "paused";
export type RecurringIssue = "wallet" | "category" | null;
export type InstallmentStatus = "active" | "completed";
export type PeriodFilter =
  | "this-month"
  | "last-month"
  | "this-quarter"
  | "last-quarter"
  | "this-year"
  | "last-year"
  | "custom"
  | "all";

export interface ActionResult<T = void> {
  success: boolean;
  error?: string;
  data?: T;
  rowErrors?: Record<number, string>;
}

export interface UserClient {
  id: string;
  email: string;
  name: string;
  theme: ThemeMode;
  biometricEnabled: boolean;
}

export interface WalletClient {
  id: string;
  userId: string;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  initialBalance: number;
  currentBalance: number;
  includeInTotal: boolean;
  sortOrder: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryClient {
  id: string;
  userId: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  parentId: string | null;
  sortOrder: number;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionClient {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  walletId: string | null;
  fromWalletId: string | null;
  toWalletId: string | null;
  categoryId: string | null;
  occurredAt: string;
  note: string;
  receipts: ReceiptImage[];
  recurringId: string | null;
  recurringDate: string | null;
  installmentId: string | null;
  installmentPeriod: number | null;
  debtId: string | null;
  debtPaymentId: string | null;
  walletName?: string;
  fromWalletName?: string;
  toWalletName?: string;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstallmentClient {
  id: string;
  name: string;
  totalAmount: number;
  months: number;
  monthlyFee: number;
  startDate: string;
  endDate: string;
  paidCount: number;
  walletId: string;
  categoryId: string;
  status: InstallmentStatus;
  settledDate: string | null;
  /** null when completed. */
  nextDate: string | null;
  nextAmount: number;
  remainingPrincipal: number;
  remainingTotal: number;
  /** Due periods waiting for confirmation. */
  pendingCount: number;
  /** Has transactions, so amount, months and start date cannot change. */
  locked: boolean;
  walletName?: string;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
}

export interface InstallmentOverview {
  today: string;
  items: InstallmentClient[];
  remainingTotal: number;
  nextTotal: number;
}

export interface RecurringRuleClient {
  id: string;
  name: string;
  type: CategoryKind;
  amount: number;
  walletId: string;
  categoryId: string;
  frequency: RecurringFrequency;
  startDate: string;
  nextDate: string;
  mode: RecurringMode;
  status: RecurringStatus;
  issue: RecurringIssue;
  walletName?: string;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
  /** Due periods waiting for confirmation. */
  pendingCount: number;
}

export interface RecurringOverview {
  /** Vietnam calendar day on the server, YYYY-MM-DD. */
  today: string;
  rules: RecurringRuleClient[];
  monthlyIncome: number;
  monthlyExpense: number;
}

export interface QuickTemplateClient {
  id: string;
  name: string;
  type: CategoryKind;
  amount: number;
  walletId: string;
  categoryId: string;
  /** Shown as a shortcut on the overview. */
  onHome: boolean;
  walletName: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  /** The wallet or category can no longer be used, so it cannot be recorded. */
  broken: boolean;
}

export interface BudgetClient {
  id: string;
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  amount: number;
  spent: number;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
}

export interface SavingsAccountClient {
  id: string;
  userId: string;
  walletId: string;
  name: string;
  bankName: string;
  interestRate: number;
  termMonths: number;
  startDate: string;
  maturityDate: string;
  status: SavingsAccountStatus;
  note: string;
  currentBalance: number;
  expectedInterest: number;
  daysRemaining: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionFilters {
  period: PeriodFilter;
  from?: string;
  to?: string;
  keyword?: string;
  walletId?: string;
  categoryId?: string;
}

export interface TransactionPage {
  items: TransactionClient[];
  nextCursor: string | null;
}

export interface CalendarDayStat {
  date: string;
  income: number;
  expense: number;
  remaining: number;
}

export interface TransactionTotals {
  income: number;
  expense: number;
}

export interface DashboardSummary {
  totalAvailable: number;
  creditDebt: number;
  monthIncome: number;
  monthExpense: number;
  netCashFlow: number;
  wallets: WalletClient[];
  recentTransactions: TransactionClient[];
  budgets: BudgetClient[];
  expenseByCategory: { name: string; value: number; color: string }[];
  incomeByCategory: { name: string; value: number; color: string }[];
  monthlyTrend: { label: string; income: number; expense: number }[];
}

export interface PushStatusClient {
  /** Null when push is not configured on the server. */
  publicKey: string | null;
  registered: boolean;
}

export type DebtDirection = "lend" | "borrow";
export type DebtStatus = "active" | "settled";

export interface DebtPaymentClient {
  id: string;
  amount: number;
  date: string;
  walletId: string | null;
  walletName?: string;
}

export interface DebtClient {
  id: string;
  direction: DebtDirection;
  person: string;
  amount: number;
  date: string;
  dueDate: string | null;
  walletId: string | null;
  walletName?: string;
  /** The first wallet can still take money. */
  walletUsable: boolean;
  note: string;
  payments: DebtPaymentClient[];
  paidAmount: number;
  remaining: number;
  status: DebtStatus;
}

export interface DebtOverview {
  today: string;
  items: DebtClient[];
}

export type GroupMode = "read" | "edit";

export interface GroupMemberClient {
  id: string;
  name: string;
  /** Only told to the owner. */
  joinedAt: string | null;
  claimed: boolean;
}

export interface GroupRowClient {
  id: string;
  date: string;
  /** Member id, "fund", or null when not chosen. */
  payer: string | null;
  what: string;
  amount: number;
  /** Only the cells typed by hand, by member id. */
  shares: Record<string, number>;
}

export interface GroupSummary {
  id: string;
  name: string;
  memberNames: string[];
  rowCount: number;
  total: number;
}

export interface GroupSheet {
  id: string;
  name: string;
  mode: GroupMode;
  version: number;
  settingsVersion: number;
  role: "owner" | "editor" | "reader";
  memberId: string | null;
  members: GroupMemberClient[];
  fundEnabled: boolean;
  fundPerPerson: number;
  rows: GroupRowClient[];
  today: string;
  /** Only for the owner. */
  linkPath?: string;
}

export type GroupView =
  | { state: "sheet"; sheet: GroupSheet }
  | { state: "pick"; name: string; members: { id: string; name: string; claimed: boolean }[] }
  | { state: "full"; name: string; memberCount: number }
  /** Asked for by id without a session; says nothing about whether the group exists. */
  | { state: "signedOut" }
  | { state: "gone" };

export interface RealtimeGrant {
  token: string;
  channel: string;
  clientId: string;
}
