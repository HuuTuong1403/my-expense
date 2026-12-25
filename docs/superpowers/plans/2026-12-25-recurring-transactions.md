# Giao dịch định kỳ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng khai báo khoản lặp lại một lần; app tự ghi hoặc nhắc xác nhận đúng ngày, không bao giờ ghi trùng.

**Architecture:** Tính ngày bằng hàm thuần trên chuỗi `YYYY-MM-DD` giờ VN (`lib/recurrence.ts`). Một bộ máy ghi duy nhất (`lib/recurring-runner.ts`) dịch `nextDate` có điều kiện, tạo giao dịch và cập nhật số dư trong cùng một Mongo transaction. Mở app, cron và nút bấm đều gọi bộ máy này.

**Tech Stack:** Next.js 16 (Server Actions, Route Handler), Mongoose 8, Zod 4, TanStack Query 5, shadcn/ui, Vitest, `mongodb-memory-server-core` (chỉ khi test).

**Spec:** `docs/superpowers/specs/2026-12-25-recurring-transactions-design.md`

## Global Constraints

- Chỉ `income` và `expense`; chu kỳ `week` | `month` | `year`; cách xử lý `auto` | `confirm`.
- Ngày của kỳ luôn là chuỗi `YYYY-MM-DD` theo giờ VN; `occurredAt` = 08:00 giờ VN (`+07:00`) của kỳ.
- Tối đa 100 khoản mỗi người dùng; tối đa 60 kỳ mỗi khoản trong một lần chạy.
- Cron: `"0 17 * * *"`, `maxDuration = 60`, deadline 50 giây, `Authorization: Bearer <CRON_SECRET>`, thiếu biến cũng trả 401.
- Mọi truy vấn lọc theo `userId`, trừ lần chạy của cron. Action trả `ok()` / `fail()`; text và lỗi bằng tiếng Việt.
- Model dùng `defineModel` + `applyIdTransform`. Ghi số dư chỉ qua `applyBalanceDelta` trong `withMongoTransaction`.
- Đọc tài liệu liên quan trong `node_modules/next/dist/docs/` trước khi viết code Next.
- Không test nào được dùng `MONGODB_URI` trong `.env.local`: đó có thể là dữ liệu thật.
- Lint đang có 12 lỗi cũ (`set-state-in-effect`, `purity`). Không thêm lỗi mới; form mới khởi tạo state từ props và gắn `key`, không dùng `useEffect` để nạp lại.

## Review Focus

- Bật lại một khoản đúng ngày hôm nay sau khi kỳ hôm nay đã ghi → không ghi lần hai, chạy từ kỳ sau. (Task 5)
- Sửa ngày kế tiếp về hôm nay khi kỳ hôm nay đã ghi → báo lỗi ngay, không lưu một khoản sẽ hỏng ở mọi lần chạy. (Task 5)
- Form sửa mở sẵn trong lúc bộ máy đã dịch kỳ → báo mở lại, không kéo `nextDate` lùi về ngày cũ. (Task 5)
- Một khoản lỗi giữa danh sách → các khoản sau vẫn được ghi. (Task 3)
- Điện thoại đặt múi giờ khác VN → ngày chọn trong form vẫn lưu đúng ngày hiển thị. (Task 6)

## File Structure

| File | Trách nhiệm |
|---|---|
| `lib/recurrence.ts` | Tính kỳ, quy đổi mỗi tháng, câu mô tả lịch |
| `lib/validations/recurring.ts` | Schema đầu vào |
| `models/recurring-rule.ts` | Model khoản định kỳ |
| `lib/recurring-runner.ts` | Ghi một kỳ, bỏ qua, ghi bù |
| `actions/recurring.ts` | Server Actions |
| `app/api/cron/recurring/route.ts`, `vercel.json` | Cron |
| `components/recurring/*` | `recurring-manager`, `recurring-dialog`, `recurring-confirm-dialog`, `recurring-pending-card`, `recurring-runner` |
| `tests/integration/*` | Test cần database thật (tạm) |

---

### Task 1: Tính ngày và schema

**Files:**
- Create: `lib/recurrence.ts`, `lib/recurrence.test.ts`, `lib/validations/recurring.ts`, `lib/validations/recurring.test.ts`
- Modify: `types/index.ts`

**Interfaces — Produces:**

```ts
// types/index.ts
export type RecurringFrequency = "week" | "month" | "year";
export type RecurringMode = "auto" | "confirm";
export type RecurringStatus = "active" | "paused";
export type RecurringIssue = "wallet" | "category" | null;

// lib/recurrence.ts — DateKey là string "YYYY-MM-DD"
export const MAX_OCCURRENCES_PER_RUN = 60;
export function occurrence(startDate: string, frequency: RecurringFrequency, n: number): string;
export function nextAfter(startDate: string, frequency: RecurringFrequency, date: string): string;
export function firstOnOrAfter(startDate: string, frequency: RecurringFrequency, date: string): string;
export function dueDates(rule: { startDate: string; nextDate: string; frequency: RecurringFrequency }, today: string, limit?: number): string[];
export function monthlyEquivalent(amount: number, frequency: RecurringFrequency): number;
export function describeSchedule(frequency: RecurringFrequency, date: string): string;
export function occurredAtOf(date: string): Date;

// lib/validations/recurring.ts
export const RECURRING_MAX_RULES = 100;
export const recurringCreateSchema;  // name, type, amount, walletId, categoryId, frequency, startDate, mode
export const recurringUpdateSchema;  // như trên, thay startDate bằng id, nextDate, previousNextDate
export const recurringConfirmSchema; // id, date, amount?, occurredDate?
export const recurringSkipSchema;    // id, date
export const recurringStatusSchema;  // id, status
```

- [ ] **Step 1: Viết test `lib/recurrence.test.ts`** với các khẳng định:

```ts
// occurrence: luôn tính từ mốc, lùi về cuối tháng khi thiếu ngày
expect([1, 2, 3].map((n) => occurrence("2027-01-31", "month", n))).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
expect(occurrence("2026-12-15", "month", 1)).toBe("2027-01-15");
expect([1, 4].map((n) => occurrence("2028-02-29", "year", n))).toEqual(["2029-02-28", "2032-02-29"]);
expect(occurrence("2026-12-28", "week", 1)).toBe("2027-01-04");
// nextAfter / firstOnOrAfter
expect(nextAfter("2027-01-31", "month", "2027-02-28")).toBe("2027-03-31");
expect(firstOnOrAfter("2027-01-31", "month", "2027-02-28")).toBe("2027-02-28");
expect(firstOnOrAfter("2027-01-31", "month", "2026-12-25")).toBe("2027-01-31");
// dueDates
const rent = { startDate: "2026-10-01", nextDate: "2026-10-01", frequency: "month" as const };
expect(dueDates(rent, "2026-12-01")).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
expect(dueDates(rent, "2026-09-30")).toEqual([]);
expect(dueDates({ startDate: "2020-01-01", nextDate: "2020-01-01", frequency: "week" }, "2026-12-25")).toHaveLength(60);
expect(dueDates(rent, "2026-12-01", 2)).toEqual(["2026-10-01", "2026-11-01"]);
// quy đổi và mô tả
expect(monthlyEquivalent(120_000, "week")).toBe(520_000);
expect(monthlyEquivalent(1_000_000, "year")).toBe(83_333);
expect(describeSchedule("month", "2027-01-01")).toBe("Ghi vào ngày 1 hằng tháng");
expect(describeSchedule("month", "2027-01-31")).toBe("Ghi vào ngày 31 hằng tháng, tháng thiếu ngày sẽ ghi vào ngày cuối tháng");
expect(describeSchedule("week", "2026-12-25")).toBe("Ghi vào thứ Sáu hằng tuần");
expect(describeSchedule("week", "2026-12-27")).toBe("Ghi vào Chủ nhật hằng tuần");
expect(describeSchedule("year", "2026-12-25")).toBe("Ghi vào ngày 25/12 hằng năm");
expect(occurredAtOf("2027-01-01").toISOString()).toBe("2027-01-01T01:00:00.000Z");
```

- [ ] **Step 2: Viết test `lib/validations/recurring.test.ts`.** Từ một input hợp lệ, đổi từng trường và kiểm tra `error.issues[0].message`:

| Đổi | Thông báo |
|---|---|
| `name: "  "` | `Tên bắt buộc` |
| `name` dài 81 ký tự | `Tên tối đa 80 ký tự` |
| `amount: 0` | `Số tiền phải lớn hơn 0` |
| `type: "transfer"` | bị từ chối |
| `walletId: "abc"` | `Cần chọn ví` |
| `categoryId: "abc"` | `Cần chọn danh mục` |
| `startDate: "2027-02-30"` | `Ngày không hợp lệ` |

  `recurringConfirmSchema` chấp nhận input chỉ có `id` và `date`.

- [ ] **Step 3: Chạy, xác nhận thất bại.** `npm test -- lib/recurrence.test.ts lib/validations/recurring.test.ts` → không tìm thấy module.
- [ ] **Step 4: Viết hai file.** Tính bằng `Date.UTC`, không dùng giờ địa phương. `nextAfter` ước lượng `n` từ chênh lệch ngày/tháng/năm rồi dịch tới kỳ đầu tiên `> date`, không lặp từ kỳ 0. ID kiểm tra bằng regex 24 ký tự hex để schema không kéo Mongoose vào client.
- [ ] **Step 5: Chạy lại** lệnh Step 3 → PASS; `npx tsc --noEmit` → không lỗi.
- [ ] **Step 6: Commit** `feat(recurring): date math and input schemas`

---

### Task 2: Model, trường mới của giao dịch và khung test tích hợp

**Files:**
- Create: `models/recurring-rule.ts`, `vitest.integration.config.mts`, `tests/integration/setup.ts`, `tests/integration/recurring-model.test.ts`
- Modify: `models/transaction.ts`, `types/index.ts`, `lib/transaction-query.ts` (`hydrateTransactions`), `package.json`

**Interfaces:**
- Consumes: các kiểu ở Task 1.
- Produces:

```ts
// models/recurring-rule.ts
export interface IRecurringRule {
  userId: ObjectId; name: string; type: "income" | "expense"; amount: number;
  walletId: ObjectId; categoryId: ObjectId; frequency: RecurringFrequency;
  startDate: string; nextDate: string; mode: RecurringMode;
  status: RecurringStatus; issue: RecurringIssue;
}
export const RecurringRule: Model<IRecurringRule>;
// ITransaction và TransactionClient thêm: recurringId (ObjectId | null / string | null), recurringDate: string | null

// tests/integration/setup.ts
export async function startDb(): Promise<void>;  // replica set tạm + connectDB + syncIndexes
export async function stopDb(): Promise<void>;
export async function seed(): Promise<{ userId: string; walletId: string; expenseId: string; incomeId: string }>; // ví số dư 10.000.000
```

- [ ] **Step 1: Cài và cấu hình.** `npm i -D mongodb-memory-server-core`. Thêm script `"test:integration": "node scripts/vitest.mjs run --config vitest.integration.config.mts"`. Config mới giống `vitest.config.mts` nhưng `include: ["tests/integration/**/*.test.ts"]`, `testTimeout: 30_000`, `hookTimeout: 300_000`, `fileParallelism: false`.
- [ ] **Step 2: Viết `setup.ts`.** Dùng `MongoMemoryReplSet` (1 node, MongoDB `7.0.24`), rồi gán `process.env.MONGODB_URI` bằng URI của nó **trước** khi gọi `connectDB()`. Mongo transaction cần replica set. Lần chạy đầu tải khoảng 600 MB và lưu lại ở cache của máy.
- [ ] **Step 3: Viết test `recurring-model.test.ts`:**
  - `two transactions for the same occurrence are rejected`: tạo hai `Transaction` cùng `recurringId` + `recurringDate` → lần hai ném lỗi mã `11000`.
  - `ordinary transactions are not affected by the unique index`: tạo hai giao dịch thường (`recurringId: null`) → đều thành công.
  - `old rows without the fields hydrate to null`: chèn qua `Transaction.collection.insertOne` không có hai trường, rồi `hydrateTransactions` → `recurringId` và `recurringDate` là `null`.
- [ ] **Step 4: Chạy, xác nhận thất bại.** `npm run test:integration`
- [ ] **Step 5: Viết model và sửa file liên quan.** Index của khoản: `{ userId, status, nextDate }`, `{ status, mode, nextDate }`. Index của giao dịch: `{ recurringId: 1, recurringDate: 1 }` với `unique: true` và `partialFilterExpression: { recurringId: { $type: "objectId" } }`.
- [ ] **Step 6: Chạy** `npm run test:integration`, `npm test`, `npx tsc --noEmit` → đều đạt.
- [ ] **Step 7: Commit** `feat(recurring): rule model and per-occurrence unique index`

---

### Task 3: Bộ máy ghi

**Files:**
- Create: `lib/recurring-runner.ts`, `tests/integration/recurring-runner.test.ts`

**Interfaces:**
- Consumes: `nextAfter`, `dueDates`, `occurredAtOf` (Task 1); `RecurringRule` (Task 2); `applyBalanceDelta`, `withMongoTransaction`.
- Produces:

```ts
export type RuleDoc = IRecurringRule & { _id: ObjectId };
export type RecordResult = "created" | "already-done";
export async function findRuleIssue(rule: RuleDoc): Promise<RecurringIssue>;
export async function recordOccurrence(rule: RuleDoc, date: string, overrides?: { amount?: number; occurredAt?: Date }): Promise<RecordResult>;
export async function skipOccurrence(rule: RuleDoc, date: string): Promise<"skipped" | "already-done">;
export interface RunSummary { created: number; paused: number; failed: number }
export async function runDueRules(options: { userId?: string; today: string; deadline: number }): Promise<RunSummary>; // deadline: epoch ms
```

- [ ] **Step 1: Viết test.** Khoản mẫu: chi 100.000, mỗi tháng, mốc `2026-10-01`, `auto`; `today = "2026-12-25"`.
  - `records every missed period on its own date`: `created: 3`; ngày `10-01`, `11-01`, `12-01`; `occurredAt` đúng 08:00 VN; `note` là tên khoản; ví còn 9.700.000; `nextDate = "2027-01-01"`.
  - `income adds to the wallet`: khoản thu 100.000 → ví 10.300.000.
  - `five parallel runs record each period once`: `Promise.all` 5 lần → đúng 3 giao dịch, ví 9.700.000, tổng `created` là 3, tổng `failed` là 0.
  - `running again creates nothing`: lần hai trả `created: 0`.
  - `leaves confirm and paused rules alone`: hai khoản đến hạn, `confirm` và `paused` → không có giao dịch nào.
  - `pauses a rule whose wallet is archived` / `whose category is gone` / `whose category changed kind`: `status: "paused"`, `issue` là `wallet` / `category` / `category`; không có giao dịch; `nextDate` giữ nguyên.
  - `a failing rule does not stop the others`: khoản đầu có sẵn một giao dịch trùng `recurringId` + `recurringDate` chèn tay → `failed: 1`, khoản sau vẫn được ghi, `nextDate` của khoản đầu giữ nguyên.
  - `rolls back when the balance update fails`: mock `applyBalanceDelta` ném lỗi một lần → không có giao dịch, `nextDate` giữ nguyên.
  - `stops at the deadline`: `deadline` trong quá khứ → `created: 0`, không lỗi.
  - `limits to one user when userId is given`: khoản của người dùng khác không bị đụng tới.
  - `overrides amount and date`: `recordOccurrence(rule, "2026-10-01", { amount: 150_000, occurredAt })` → giao dịch theo giá trị sửa, `recurringDate` vẫn là `2026-10-01`.
  - `skipping moves to the next period without a transaction`, và bỏ qua lần hai cùng ngày trả `already-done`.
- [ ] **Step 2: Chạy, xác nhận thất bại.** `npm run test:integration`
- [ ] **Step 3: Viết bộ máy.** Trong `recordOccurrence`, bước đầu của transaction phải là cập nhật có điều kiện:

```ts
const claimed = await RecurringRule.updateOne(
  { _id: rule._id, userId: rule.userId, status: "active", nextDate: date },
  { $set: { nextDate: nextAfter(rule.startDate, rule.frequency, date) } },
  { session },
);
if (claimed.matchedCount === 0) return "already-done";
```

  `runDueRules` lấy khoản theo `nextDate` tăng dần, kiểm tra `deadline` trước **mỗi** kỳ, bọc `try/catch` theo từng khoản và log `[recurring]` kèm `_id`. Gặp `already-done` thì dừng khoản đó. Việc chuyển sang `paused` cũng kèm điều kiện `nextDate` không đổi.
- [ ] **Step 4: Chạy** `npm run test:integration` → PASS.
- [ ] **Step 5: Commit** `feat(recurring): exactly-once recorder and catch-up runner`

---

### Task 4: Cron

**Files:**
- Create: `app/api/cron/recurring/route.ts`, `vercel.json`, `tests/integration/recurring-cron.test.ts`

**Interfaces — Consumes:** `runDueRules` (Task 3), `toVnDateKey` (`lib/date-range.ts`), `connectDB`.

- [ ] **Step 1: Viết test** gọi thẳng `GET(new Request(...))`:
  - `401 without CRON_SECRET configured`, kể cả khi header là `Bearer undefined`.
  - `401 with a wrong secret`, và không có giao dịch nào được tạo.
  - `runs for every user with the right secret`: hai người dùng có khoản đến hạn → 200, body là `{ created, paused, failed }` và không có trường khác; gọi lần hai `created: 0`.
- [ ] **Step 2: Chạy, xác nhận thất bại.** `npm run test:integration`
- [ ] **Step 3: Viết route và `vercel.json`** với `{ "crons": [{ "path": "/api/cron/recurring", "schedule": "0 17 * * *" }] }`. Export `maxDuration = 60`; `deadline = Date.now() + 50_000`.
- [ ] **Step 4: Chạy** `npm run test:integration` → PASS.
- [ ] **Step 5: Commit** `feat(recurring): daily cron endpoint`

---

### Task 5: Server Actions và chặn xóa ví, danh mục

**Files:**
- Create: `actions/recurring.ts`, `tests/integration/recurring-actions.test.ts`
- Modify: `types/index.ts`, `actions/wallets.ts` (`archiveWalletAction`), `actions/categories.ts` (`deleteCategoryAction`), `components/wallets/wallet-manager.tsx`

**Interfaces:**
- Consumes: schema (Task 1), `RecurringRule` (Task 2), bộ máy ghi (Task 3).
- Produces:

```ts
// types/index.ts
export interface RecurringRuleClient {
  id: string; name: string; type: "income" | "expense"; amount: number;
  walletId: string; categoryId: string; frequency: RecurringFrequency;
  startDate: string; nextDate: string; mode: RecurringMode;
  status: RecurringStatus; issue: RecurringIssue;
  walletName?: string; categoryName?: string; categoryIcon?: string; categoryColor?: string;
  pendingCount: number; // số kỳ đến hạn, chỉ > 0 với khoản confirm đang chạy
}
export interface RecurringOverview {
  today: string; rules: RecurringRuleClient[]; monthlyIncome: number; monthlyExpense: number;
}

// actions/recurring.ts — mọi action nhận input: unknown, trừ list và run
listRecurringAction()            // ok(RecurringOverview), rules xếp theo nextDate
createRecurringAction(input)     // ok({ created: number })
updateRecurringAction(input)     // ok({ created: number })
setRecurringStatusAction(input)  // ok({ created: number })
deleteRecurringAction(input)     // { id }
confirmRecurringAction(input)
skipRecurringAction(input)
runRecurringAction()             // ok(RunSummary)
```

- [ ] **Step 1: Viết test.** Mock `requireUserId` của `@/lib/session` (giữ `ok`, `fail` thật), `revalidatePath` của `next/cache`, và đồng hồ tại `2026-12-25T03:00:00Z` (chỉ giả `Date`).

| Test | Kết quả |
|---|---|
| Tạo khoản `auto` bắt đầu hôm nay | ghi ngay 1 giao dịch, `created: 1` |
| Tạo với `startDate` hôm qua | `Ngày bắt đầu phải từ hôm nay trở đi` |
| Ví của người khác / đã lưu trữ / loại `savings` | `Ví không hợp lệ` |
| Danh mục của người khác / sai loại thu chi | `Danh mục không hợp lệ` |
| Tạo khoản thứ 101 | `Tối đa 100 khoản định kỳ` |
| Sửa mỗi số tiền | `startDate`, `nextDate` giữ nguyên, kể cả kỳ đang quá hạn |
| Sửa chu kỳ hoặc `nextDate` | `startDate = nextDate =` ngày mới; ngày trước hôm nay bị từ chối |
| Sửa `nextDate` về hôm nay khi kỳ hôm nay đã ghi | `Kỳ ngày này đã được ghi` |
| `previousNextDate` khác giá trị đang lưu | `Khoản này vừa thay đổi, hãy mở lại để sửa` |
| Bật lại sau 3 tháng dừng | nhảy tới kỳ từ hôm nay trở đi, `issue: null`, không ghi kỳ cũ |
| Dừng rồi bật lại trong hôm nay, sau khi đã ghi | `nextDate` giữ kỳ sau, `created: 0` |
| Bật lại khi ví vẫn lưu trữ | `Ví không còn dùng được, hãy sửa khoản định kỳ` |
| Xóa khoản | giao dịch đã ghi và số dư còn nguyên |
| Xác nhận hai lần cùng kỳ | lần hai `Kỳ này đã được xử lý`, chỉ 1 giao dịch |
| Xác nhận với số tiền và ngày đã sửa | giao dịch theo giá trị sửa; `occurredDate` sau hôm nay bị từ chối: `Ngày ghi không được sau hôm nay` |
| Xác nhận kỳ chưa đến hạn | `Kỳ này chưa đến hạn` |
| Xác nhận khi ví đã lưu trữ / danh mục đã mất | `Ví không còn dùng được, hãy sửa khoản định kỳ` / `Danh mục không còn dùng được, hãy sửa khoản định kỳ`; không có giao dịch, `nextDate` giữ nguyên |
| Thao tác trên khoản của người khác | `Không tìm thấy khoản định kỳ` |
| Lưu trữ ví đang dùng cho 2 khoản | `Ví đang dùng cho 2 khoản định kỳ. Hãy đổi ví hoặc xóa các khoản đó trước.` và ví giữ nguyên |
| Xóa danh mục cha khi khoản dùng danh mục con | `Danh mục đang dùng cho 1 khoản định kỳ. Hãy đổi danh mục hoặc xóa các khoản đó trước.` |
| `listRecurringAction` | `pendingCount` đúng; tổng mỗi tháng chỉ tính khoản đang chạy |

- [ ] **Step 2: Chạy, xác nhận thất bại.** `npm run test:integration`
- [ ] **Step 3: Viết actions.** Tạo, sửa, bật lại xong thì gọi `runDueRules` cho người dùng đó. Khi bật lại, `nextDate` là ngày **lớn hơn** giữa giá trị đang lưu và `firstOnOrAfter(startDate, frequency, today)`. Sửa khoản dùng cập nhật có điều kiện `nextDate: previousNextDate`; sửa xong xóa `issue` nhưng giữ `status`. `runRecurringAction` chỉ gọi `revalidatePath` khi `created` hoặc `paused` lớn hơn 0.
- [ ] **Step 4: Sửa hai action chặn xóa.** Kiểm tra khoản định kỳ trước mọi thay đổi, tính cả khoản đang dừng. `WalletManager` đổi `"Không cập nhật được ví"` thành `result.error`.
- [ ] **Step 5: Chạy** `npm run test:integration`, `npm test`, `npx tsc --noEmit` → đều đạt.
- [ ] **Step 6: Commit** `feat(recurring): server actions, protect wallets and categories in use`

---

### Task 6: Trang Định kỳ

**Files:**
- Create: `app/(app)/recurring/page.tsx`, `components/recurring/recurring-manager.tsx`, `recurring-dialog.tsx`, `recurring-confirm-dialog.tsx`
- Modify: `components/layout/nav-links.tsx`, `lib/date-range.ts`, `lib/date-range.test.ts`

**Interfaces:**
- Consumes: actions và kiểu ở Task 5; `describeSchedule` (Task 1).
- Produces:

```ts
// lib/date-range.ts — DatePicker làm việc với Date giờ địa phương
export function localDateToKey(date: Date): string;  // theo năm/tháng/ngày địa phương
export function keyToLocalDate(key: string): Date;   // 00:00 địa phương
// components
<RecurringDialog open onOpenChange rule={RecurringRuleClient | null} today={string} />
<RecurringConfirmDialog rule={RecurringRuleClient | null} today={string} onOpenChange />
```

- Query key chung: `["recurring"]`. Sau mỗi lần ghi gọi `queryClient.invalidateQueries()`.

- [ ] **Step 1: Test hai hàm ngày.** `localDateToKey(keyToLocalDate(k)) === k` với `2027-01-01`, `2026-12-31`, `2028-02-29`; `localDateToKey(new Date(2027, 0, 1, 0, 30))` là `2027-01-01`. Chạy với `TZ=America/New_York` và `TZ=Asia/Ho_Chi_Minh`. Viết hàm cho tới khi PASS.
- [ ] **Step 2: Trang và điều hướng.** Trang mỏng theo mẫu `savings/page.tsx`, tiêu đề "Giao dịch định kỳ". Thêm `{ href: "/recurring", label: "Định kỳ", icon: Repeat }` sau "Ngân sách" trong `NAV_ITEMS`.
- [ ] **Step 3: `RecurringManager`** theo màn 08. Thứ tự: thẻ tổng "Chi cố định mỗi tháng" / "Thu cố định mỗi tháng"; "Chờ xác nhận" (kỳ cũ nhất, "Còn N kỳ" khi N > 1, nút **Bỏ qua** và **Ghi**); "Sắp tới"; "Tạm dừng". Mỗi khoản có menu Sửa, Tạm dừng / Bật lại, Xóa; Xóa qua `ConfirmDialog` với nội dung "Các giao dịch đã ghi vẫn được giữ lại." Khoản có `issue` hiện "Ví không còn dùng được" hoặc "Danh mục không còn dùng được" và nút **Sửa**. Danh sách trống: "Chưa có khoản định kỳ" và nút **Thêm khoản định kỳ**. Nút cao tối thiểu 44px trên mobile (`h-11 md:h-8`).
- [ ] **Step 4: `RecurringDialog`** theo màn 09. Dùng `AmountInput`, `CategoryTreeSelect` lọc theo loại, `DatePicker`; ví lấy từ `listWallets()`. Đổi loại thì xóa danh mục đã chọn. Dưới ô ngày hiện `describeSchedule`. Khi sửa, nhãn ô ngày là "Kỳ tiếp theo" và gửi kèm `previousNextDate`. Đổi Nhắc sang Tự ghi khi `pendingCount > 0` thì hiện "N kỳ đang chờ sẽ được ghi ngay khi lưu." Dialog có `max-h-[90dvh] overflow-y-auto`.
- [ ] **Step 5: `RecurringConfirmDialog`**: sửa số tiền và ngày ghi (mặc định là ngày của kỳ), rồi gọi `confirmRecurringAction`.
- [ ] **Step 6: Kiểm tra.** `npx tsc --noEmit`; `npx eslint components/recurring "app/(app)/recurring" lib/date-range.ts` → không lỗi; `npm test` → PASS.
- [ ] **Step 7: Commit** `feat(recurring): management page`

---

### Task 7: Ghi bù khi mở app, thẻ Tổng quan và biểu tượng

**Files:**
- Create: `components/recurring/recurring-runner.tsx`, `components/recurring/recurring-pending-card.tsx`
- Modify: `components/layout/app-shell.tsx`, `components/dashboard/dashboard-view.tsx`, `components/transactions/transaction-list.tsx`

**Interfaces — Consumes:** `runRecurringAction`, `listRecurringAction`, `confirmRecurringAction` (Task 5); `RecurringConfirmDialog`, query key `["recurring"]` (Task 6); `toVnDateKey`.

- [ ] **Step 1: `RecurringRunner`** không render gì, đặt trong `AppShell`. Chạy khi mount và khi `visibilitychange` về `visible` nếu ngày VN khác lần chạy **thành công** gần nhất (`useRef`); không chạy hai lần song song.
  - `created > 0`: `invalidateQueries()`, `router.refresh()`, toast "Đã ghi N khoản định kỳ" với nút **Xem** tới `/transactions`.
  - `paused > 0`: toast "N khoản định kỳ đã tạm dừng, cần kiểm tra" với nút **Xem** tới `/recurring`.
  - Lỗi: `console.error`, không hiện toast, không ghi nhận ngày đã chạy.
- [ ] **Step 2: `RecurringPendingCard`** ở đầu `DashboardView`: kỳ chờ cũ nhất, "Tên đến hạn", số tiền · ví, nút **Ghi** ghi ngay. Chạm phần còn lại của thẻ mở `RecurringConfirmDialog`. Có thêm khoản khác đang chờ thì hiện liên kết "và N khoản khác" tới `/recurring`. Không có gì chờ thì không render.
- [ ] **Step 3: Danh sách giao dịch.** `recurringId` có giá trị thì hiện icon `Repeat` cỡ `size-3.5` cạnh tên, `aria-label="Giao dịch định kỳ"`.
- [ ] **Step 4: Kiểm tra** `npx tsc --noEmit`, eslint trên các file đã đổi (không thêm lỗi mới), `npm test`.
- [ ] **Step 5: Commit** `feat(recurring): catch up on open, dashboard card, list icon`

---

### Task 8: Chạy thử toàn bộ và tài liệu

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Chạy thử bằng trình duyệt** trên bản build với database tạm (đặt `MONGODB_URI` khi chạy lệnh, không sửa `.env.local`), khung 390×844 và 1440×900:
  1. Thêm "Tiền nhà" mỗi tháng, tự ghi, từ hôm nay → có ngay một giao dịch và số dư giảm.
  2. Lùi `startDate` và `nextDate` của khoản đó 2 tháng trong database, xóa giao dịch vừa ghi, mở lại app → toast ghi bù, header đổi số dư, tải lại trang không ghi thêm.
  3. Khoản "Nhắc" đến hạn → thẻ ở Tổng quan; sửa số tiền rồi ghi; thẻ biến mất.
  4. Bỏ qua, tạm dừng, bật lại, xóa.
  5. Lưu trữ ví đang dùng → hiện đúng thông báo chặn.
  6. Không có nội dung tràn ngang hoặc chữ bị cắt ở 390px.
- [ ] **Step 2: Cập nhật `CLAUDE.md`:** `CRON_SECRET`; lệnh `npm run test:integration` và lưu ý tải MongoDB lần đầu; mục "Giao dịch định kỳ" trong chức năng chính; model, action, thư mục component, `lib/recurrence`, `lib/recurring-runner`, `vercel.json`.
- [ ] **Step 3: Kiểm tra cuối, chạy song song:** `npm test`, `npm run test:integration`, `npx tsc --noEmit`, `npm run lint` (vẫn đúng 12 lỗi cũ). Sau đó `npm run build`.
- [ ] **Step 4: Commit** `docs: recurring transactions in CLAUDE.md`

## Sau khi merge (người dùng làm)

1. Vercel → Settings → Environment Variables: thêm `CRON_SECRET`, chuỗi ngẫu nhiên ít nhất 16 ký tự, chỉ gồm chữ và số.
2. Deploy production, rồi vào mục Cron Jobs của dự án và bấm **Run** để kiểm tra trả về 200.
