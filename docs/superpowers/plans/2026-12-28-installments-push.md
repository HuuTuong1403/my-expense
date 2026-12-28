# Trả góp và thông báo đẩy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng theo dõi khoản trả góp, nhận thông báo đẩy khi tới ngày và xác nhận để ghi giao dịch, không bao giờ ghi trùng một kỳ.

**Architecture:** Model `Installment` riêng với bộ đếm `paidCount`; mỗi lần ghi là một cập nhật có điều kiện trong MongoDB transaction. Hàm tính tiền/ngày là hàm thuần dùng chung cho server và form. Cron 8h sáng gom kỳ đến hạn của trả góp và định kỳ, giữ chỗ bằng `ReminderLog` rồi gửi qua `web-push`.

**Tech Stack:** Next.js 16.3, React 19.2, Mongoose 8, Zod 4, TanStack Query 5, Vitest, `web-push` 4.0.0 (+ `@types/web-push`).

**Spec:** `docs/superpowers/specs/2026-12-28-installments-push-design.md`

## Global Constraints

- Nhánh `feat/installments`. Text trên UI và thông báo lỗi bằng tiếng Việt; code bằng tiếng Anh.
- Mọi query lọc theo `userId`. Action trả `ok`/`fail`, validate bằng Zod `safeParse`.
- Ngày là chuỗi `YYYY-MM-DD` giờ VN; "hôm nay" là `toVnDateKey(new Date())`. Tiền là số nguyên VND.
- `months` 2–120; tối đa 100 khoản và 10 thiết bị mỗi người dùng.
- Thông báo **không ghi số tiền**. Mở trang từ thông báo không tự ghi giao dịch.
- Không sửa cách ghi trong `lib/recurring-runner.ts`.
- Test tích hợp chỉ dùng MongoDB tạm, không gọi mạng. Không dùng `MONGODB_URI` trong `.env.local`.
- Đọc `node_modules/next/dist/docs/` trước khi dùng API của Next (`searchParams` của page là Promise).
- Chạy test qua `npm test` / `npm run test:integration`, không gọi `npx vitest`. Các lệnh kiểm tra độc lập (`npx tsc --noEmit`, `npm run lint`, `npm test`, test tích hợp) chạy song song.
- Commit message kết thúc bằng `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Khoản bắt đầu ngày 31, qua tháng 2 và qua năm: ngày trả lùi về cuối tháng rồi trở lại ngày 31 (Task 1).
2. Hai tab cùng mở, tab cũ xác nhận kỳ đã ghi: báo "Kỳ này đã được xử lý", không ghi nhầm sang kỳ sau (Task 3).
3. Người khác đăng nhập và bật thông báo trên cùng thiết bị: chủ cũ không còn gửi tới máy đó (Task 5).
4. Một thiết bị lỗi hoặc dịch vụ push treo: các thiết bị và người dùng khác vẫn nhận (Task 5).
5. `callbackUrl` trỏ ra ngoài (`//evil.com`, `/\evil.com`): đăng nhập xong về `/` (Task 6).

## File Structure

| File | Trách nhiệm |
|---|---|
| `lib/installment.ts` | Tính tiền, ngày, kỳ; hằng số danh mục (hàm thuần) |
| `models/installment.ts` | Schema khoản trả góp |
| `lib/installment-records.ts` | Ghi kỳ và tất toán trong transaction |
| `lib/validations/installment.ts`, `actions/installments.ts` | Validate và Server Action |
| `components/installments/*` | Trang, form, hộp xác nhận, tất toán, thẻ Tổng quan |
| `lib/reminders.ts` | Chọn kỳ cần nhắc, soạn thông báo (hàm thuần) |
| `lib/push.ts` | Cấu hình VAPID, kiểm tra endpoint, gọi `web-push` |
| `lib/reminder-runner.ts` | Gom, giữ chỗ, gửi |
| `models/push-subscription.ts`, `models/reminder-log.ts` | Thiết bị đăng ký; nhật ký chống gửi trùng |
| `actions/push.ts`, `app/api/cron/reminders/route.ts` | Đăng ký thiết bị; cron |
| `public/sw.js`, `lib/push-state.ts`, `components/push/*` | Nhận thông báo và bật/tắt trên thiết bị |
| `lib/callback-url.ts` | Đường dẫn an toàn sau đăng nhập |

---

### Task 1: Hàm tính trả góp

**Files:**
- Create: `lib/installment.ts`
- Test: `lib/installment.test.ts`

**Interfaces:**
- Consumes: `occurrence(startDate, frequency, n)` từ `lib/recurrence.ts`.
- Produces:
  - `interface InstallmentPlan { totalAmount: number; months: number; monthlyFee: number; startDate: string }`
  - `INSTALLMENT_CATEGORY: CategoryDefinition` = `{ name: "Trả góp", kind: "expense", icon: "MdCreditCard", color: "#0891b2" }` (dùng `import type` từ `lib/receipt-ocr`)
  - `MONTH_PRESETS = [3, 6, 12, 24, 36]`, `MIN_MONTHS = 2`, `MAX_MONTHS = 120`
  - `principalOf(plan, period): number`, `paymentOf(plan, period): number`
  - `periodDate(startDate: string, period: number): string`, `endDateOf(startDate: string, months: number): string`
  - `remainingPrincipal(plan, paidCount): number`, `remainingTotal(plan, paidCount): number`
  - `elapsedPeriods(startDate: string, months: number, today: string): number`
  - `pendingPeriods(plan, paidCount: number, today: string): number` (số kỳ chưa trả đã đến hạn)

`period` luôn đếm từ 1.

- [ ] **Step 1: Viết test**

```ts
const plan = (extra = {}) => ({
  totalAmount: 12_000_000, months: 12, monthlyFee: 0, startDate: "2026-09-15", ...extra,
});

it("puts the rounding remainder in the last period", () => {
  const p = plan({ totalAmount: 10_000_000, months: 3 });
  expect([1, 2, 3].map((n) => principalOf(p, n))).toEqual([3_333_333, 3_333_333, 3_333_334]);
});
it("adds the monthly fee to each payment", () => {
  expect(paymentOf(plan({ monthlyFee: 50_000 }), 1)).toBe(1_050_000);
});
it("keeps day 31 after a short month and across years", () => {
  expect([1, 2, 3, 4].map((n) => periodDate("2026-12-31", n)))
    .toEqual(["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]);
});
it("ends on the date of the last payment", () => {
  expect(endDateOf("2027-01-15", 12)).toBe("2027-12-15");
});
it("computes what is left", () => {
  const p = plan({ monthlyFee: 50_000 });
  expect(remainingPrincipal(p, 3)).toBe(9_000_000);
  expect(remainingTotal(p, 3)).toBe(9_450_000);
  expect(remainingPrincipal(plan({ totalAmount: 10_000_000, months: 3 }), 2)).toBe(3_333_334);
  expect(remainingTotal(p, 12)).toBe(0);
});
it("counts only periods before today as elapsed", () => {
  expect(elapsedPeriods("2026-09-15", 12, "2026-12-15")).toBe(3);
  expect(elapsedPeriods("2026-09-15", 12, "2026-12-28")).toBe(4);
  expect(elapsedPeriods("2027-01-01", 12, "2026-12-28")).toBe(0);
  expect(elapsedPeriods("2020-01-01", 12, "2026-12-28")).toBe(12);
});
it("counts due periods that are not paid, today included", () => {
  expect(pendingPeriods(plan(), 3, "2026-12-15")).toBe(1);
  expect(pendingPeriods(plan(), 2, "2026-12-15")).toBe(2);
  expect(pendingPeriods(plan(), 4, "2026-12-15")).toBe(0);
  expect(pendingPeriods(plan(), 12, "2030-01-01")).toBe(0);
});
```

- [ ] **Step 2:** `npm test -- lib/installment.test.ts` → FAIL vì chưa có module.
- [ ] **Step 3:** Viết `lib/installment.ts` theo Interfaces. Không import gì cần server, vì form dùng chung.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat(installments): payment and date maths`.

---

### Task 2: Model và ghi kỳ

**Files:**
- Create: `models/installment.ts`, `lib/installment-records.ts`
- Modify: `models/transaction.ts`, `lib/transaction-query.ts:89` (trả `installmentId`, `installmentPeriod`, mặc định `null`), `types/index.ts`, `tests/integration/setup.ts`
- Test: `tests/integration/installment-records.test.ts`

**Interfaces:**
- Consumes: Task 1; `withMongoTransaction`, `applyBalanceDelta`; `occurredAtOf`; `isDuplicateKeyError`.
- Produces:
  - `types/index.ts`: `type InstallmentStatus = "active" | "completed"`; `TransactionClient` thêm `installmentId: string | null`, `installmentPeriod: number | null`.
  - `Installment`, `IInstallment` (các trường ở spec 3.1); `type InstallmentDoc = IInstallment & { _id: ObjectId }` export từ `lib/installment-records.ts`.
  - `recordPeriod(ref: { userId: string; id: string }, period: number, options?: { amount?: number; date?: string }): Promise<"created" | "already-done">`
  - `settle(ref, input: { paidCount: number; amount: number; date: string }): Promise<"created" | "already-done">`
  - `setup.ts`: `createInstallment(owner, extra?): Promise<InstallmentDoc>` tạo khoản "iPhone 17", 12.000.000đ, 12 tháng, phí 0, bắt đầu `2026-09-15`, `paidCount: 3`, danh mục `owner.expenseId`.

- [ ] **Step 1:** Thêm model và trường. `Transaction` có index `{ installmentId: 1, installmentPeriod: 1 }`, unique, `partialFilterExpression: { installmentId: { $type: "objectId" } }`. `Installment` có index `{ userId: 1, status: 1 }`. Thêm model vào `startDb` và hàm `createInstallment` vào `setup.ts`.
- [ ] **Step 2: Viết test** (`owner` từ `seed()`, số dư đầu 10.000.000; `ref = { userId: owner.userId, id: String(doc._id) }`)

```ts
it("records the period once when confirmed twice at the same time", async () => {
  const results = await Promise.all([recordPeriod(ref, 4), recordPeriod(ref, 4)]);
  expect(results.sort()).toEqual(["already-done", "created"]);
  const rows = await Transaction.find({ installmentId: doc._id }).lean();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    type: "expense", amount: 1_000_000, installmentPeriod: 4,
    note: "iPhone 17 (kỳ 4/12)", occurredAt: new Date("2026-12-15T08:00:00+07:00"),
  });
  expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  expect((await Installment.findById(doc._id).lean())?.paidCount).toBe(4);
});
it("uses the edited amount and date", async () => {
  await recordPeriod(ref, 4, { amount: 1_200_000, date: "2026-12-20" });
  expect(await Transaction.findOne({ installmentId: doc._id }).lean()).toMatchObject({
    amount: 1_200_000, occurredAt: new Date("2026-12-20T08:00:00+07:00"),
  });
});
it("refuses a period that is not the next one", async () => {
  expect(await recordPeriod(ref, 3)).toBe("already-done");
  expect(await recordPeriod(ref, 5)).toBe("already-done");
  expect(await balanceOf(owner.walletId)).toBe(10_000_000);
});
it("completes on the last period", async () => {
  // createInstallment(owner, { paidCount: 11 })
  await recordPeriod(ref, 12);
  expect(await Installment.findById(doc._id).lean())
    .toMatchObject({ paidCount: 12, status: "completed", settledDate: null });
});
it("settles early with one transaction", async () => {
  expect(await settle(ref, { paidCount: 3, amount: 9_100_000, date: "2026-12-20" })).toBe("created");
  expect(await Installment.findById(doc._id).lean())
    .toMatchObject({ paidCount: 3, status: "completed", settledDate: "2026-12-20" });
  expect(await Transaction.findOne({ installmentId: doc._id }).lean())
    .toMatchObject({ amount: 9_100_000, installmentPeriod: 4, note: "iPhone 17 (tất toán)" });
  expect(await balanceOf(owner.walletId)).toBe(900_000);
  expect(await recordPeriod(ref, 4)).toBe("already-done");
});
it("treats a transaction left from the same period as already done", async () => {
  await recordPeriod(ref, 4);
  await Installment.updateOne({ _id: doc._id }, { paidCount: 3 });
  expect(await recordPeriod(ref, 4)).toBe("already-done");
  expect((await Installment.findById(doc._id).lean())?.paidCount).toBe(3);
  expect(await balanceOf(owner.walletId)).toBe(9_000_000);
});
it("does nothing for another user's installment", async () => {
  const other = await seed();
  expect(await recordPeriod({ ...ref, userId: other.userId }, 4)).toBe("already-done");
});
```

- [ ] **Step 3:** `npm run test:integration -- tests/integration/installment-records.test.ts` → FAIL.
- [ ] **Step 4:** Viết `recordPeriod` và `settle`. Trong transaction: đọc khoản bằng `{ _id, userId, status: "active", paidCount: period - 1 }`, `updateOne` với cùng điều kiện, tạo giao dịch từ bản vừa đọc, rồi `applyBalanceDelta`. Bắt lỗi trùng khoá **ngoài** `withMongoTransaction` để cả transaction được huỷ.
- [ ] **Step 5:** Chạy lại → PASS. Chạy thêm `recurring-model` và `deleted-transactions` → PASS.
- [ ] **Step 6:** Commit `feat(installments): model and exactly-once recording`.

---

### Task 3: Server Action, danh mục và chặn xoá

**Files:**
- Create: `lib/validations/installment.ts`, `actions/installments.ts`
- Modify: `lib/validations/fields.ts` và `lib/validations/recurring.ts` (chuyển `dateKey` sang `fields.ts`, export), `lib/seed-defaults.ts` (thêm `INSTALLMENT_CATEGORY` ngay sau "Hóa đơn"), `actions/wallets.ts` (`archiveWalletAction`), `actions/categories.ts` (`deleteCategoryAction`), `types/index.ts`
- Test: `tests/integration/installment-actions.test.ts`

**Interfaces:**
- Consumes: Task 1, 2; `checkReferences`, `findInvalidReference`; `ensureCategory`.
- Produces:

```ts
export interface InstallmentClient {
  id: string; name: string; totalAmount: number; months: number; monthlyFee: number;
  startDate: string; endDate: string; paidCount: number;
  walletId: string; categoryId: string;
  status: InstallmentStatus; settledDate: string | null;
  /** null when completed. */
  nextDate: string | null;
  nextAmount: number;
  remainingPrincipal: number; remainingTotal: number;
  /** Due periods waiting for confirmation. */
  pendingCount: number;
  /** Has transactions, so amount, months and start date cannot change. */
  locked: boolean;
  walletName?: string; categoryName?: string; categoryIcon?: string; categoryColor?: string;
}
export interface InstallmentOverview {
  today: string; items: InstallmentClient[]; remainingTotal: number; nextTotal: number;
}
```

  - `listInstallmentsAction()` → `ok(InstallmentOverview)`; đang trả xếp trước theo `nextDate`, sau đó là khoản hoàn thành. Khoản hoàn thành có `nextAmount`, `remainingPrincipal`, `remainingTotal`, `pendingCount` bằng 0.
  - `createInstallmentAction({ name, totalAmount, months, monthlyFee, startDate, paidCount, walletId, categoryId })`
  - `updateInstallmentAction({ ...các trường trên, id, previousPaidCount })`
  - `confirmInstallmentAction({ id, period, amount?, date? })`
  - `settleInstallmentAction({ id, paidCount, amount, date })`
  - `reopenInstallmentAction({ id })`, `deleteInstallmentAction({ id })`
  - `ensureInstallmentCategoryAction()`: gọi `ensureCategory(userId, INSTALLMENT_CATEGORY)`.

Thông báo lỗi cố định:

| Hằng | Nội dung |
|---|---|
| `NOT_FOUND` | Không tìm thấy khoản trả góp |
| `ALREADY_DONE` | Kỳ này đã được xử lý |
| `NOT_DUE` | Kỳ này chưa đến hạn |
| `CHANGED` | Khoản này vừa thay đổi, hãy mở lại để sửa |
| `LOCKED` | Khoản đã có giao dịch nên không đổi được số tiền, số tháng và ngày bắt đầu |
| `SETTLED` | Khoản đã tất toán, hãy mở lại trước khi sửa số tiền hoặc số kỳ |
| `FUTURE_DATE` | Ngày ghi không được sau hôm nay |
| giảm `paidCount` | Hãy xoá giao dịch của kỳ {n} trước *(n là kỳ lớn nhất còn giao dịch)* |
| mở lại | Hãy xoá giao dịch tất toán trước |
| ví / danh mục | Ví không còn dùng được, hãy sửa khoản trả góp / Danh mục không còn dùng được, hãy sửa khoản trả góp |
| chặn xoá | Ví (Danh mục) đang dùng cho {n} khoản trả góp. Hãy đổi ví (danh mục) hoặc xóa các khoản đó trước. |

- [ ] **Step 1: Viết test.** Mock `@/auth`, `next/cache` và giờ giống `recurring-actions.test.ts`, giờ giả `2026-12-28T03:00:00Z`.

```ts
const input = (extra = {}) => ({
  name: "iPhone 17", totalAmount: 12_000_000, months: 12, monthlyFee: 0,
  startDate: "2026-09-15", paidCount: 3,
  walletId: owner.walletId, categoryId: owner.expenseId, ...extra,
});
```

| Test | Khẳng định |
|---|---|
| tạo khoản trả dở | `success`, không có `Transaction`, số dư vẫn 10.000.000; danh sách có `paidCount 3`, `nextDate "2026-12-15"`, `nextAmount 1_000_000`, `endDate "2027-08-15"`, `remainingTotal 9_000_000`, `pendingCount 1`, `locked false` |
| dữ liệu sai | `months: 1`, `months: 121`, `paidCount: 12`, `totalAmount: 5` với 12 tháng, `monthlyFee: -1`, danh mục thu (`incomeId`): đều `success: false`, không tạo khoản |
| khoản thứ 101 | "Tối đa 100 khoản trả góp" |
| xác nhận | kỳ 4 thành công; gọi lại **cùng kỳ 4** → `ALREADY_DONE`, vẫn chỉ một giao dịch |
| kỳ chưa đến hạn | `paidCount: 4`, xác nhận kỳ 5 → `NOT_DUE` |
| ngày tương lai | xác nhận hoặc tất toán với `date: "2026-12-29"` → `FUTURE_DATE` |
| ví đã lưu trữ | `Wallet.updateOne(... isArchived: true)`, xác nhận kỳ 4 → lỗi ví, không ghi |
| tất toán rồi mở lại | sau tất toán `status "completed"`; mở lại → "Hãy xoá giao dịch tất toán trước"; xoá bằng `deleteTransactions`, mở lại → `active`, `settledDate null`, số dư 10.000.000 |
| sửa khi đã khoá | sau xác nhận kỳ 4: đổi `months` → `LOCKED`; chỉ đổi tên và `monthlyFee` → thành công |
| sửa khi vừa thay đổi | `previousPaidCount: 2` → `CHANGED` |
| giảm số kỳ | sau xác nhận kỳ 4, `paidCount: 3` → "Hãy xoá giao dịch của kỳ 4 trước"; xoá giao dịch rồi sửa lại → thành công, xác nhận kỳ 4 lần nữa được |
| tăng tới đủ kỳ và giảm lại | `paidCount: 12` → `completed`; `paidCount: 11` → `active` |
| sửa khoản đã tất toán | đổi `paidCount` → `SETTLED`; chỉ đổi tên → thành công, vẫn `completed` |
| xoá khoản | giao dịch đã ghi vẫn còn, số dư không đổi |
| chặn ví, danh mục | `archiveWalletAction`, `deleteCategoryAction` trả lỗi có "1 khoản trả góp" khi `active`; không bị chặn bởi trả góp khi `completed` |
| người khác | sửa, xác nhận, tất toán, mở lại, xoá khoản của người khác → `NOT_FOUND`; danh sách của họ rỗng |
| danh mục | gọi `ensureInstallmentCategoryAction` hai lần → đúng một danh mục "Trả góp", icon `MdCreditCard` |

- [ ] **Step 2:** `npm run test:integration -- tests/integration/installment-actions.test.ts` → FAIL.
- [ ] **Step 3:** Viết schema. `totalAmount` và `amount` dùng `positiveAmount` + `.int()`; `monthlyFee` là `z.coerce.number().int().min(0)`; thêm `refine` cho `totalAmount >= months`; `paidCount < months` khi tạo, `<= months` khi sửa.
- [ ] **Step 4:** Viết action. `updateInstallmentAction` ghi bằng `updateOne({ _id, userId, paidCount: previousPaidCount, status: <giá trị vừa đọc> })`; không khớp → `CHANGED`. Sau khi ghi tiền, `revalidatePath` cho `/`, `/transactions`, `/wallets`, `/budgets`, `/reports`, `/installments`.
- [ ] **Step 5:** Thêm danh mục vào seed và kiểm tra ở `archiveWalletAction`, `deleteCategoryAction` với `status: "active"`.
- [ ] **Step 6:** Chạy lại cùng `recurring-actions` → PASS; `npx tsc --noEmit` sạch.
- [ ] **Step 7:** Commit `feat(installments): actions, default category and guards`.

---

### Task 4: Giao diện trả góp

**Files:**
- Create: `app/(app)/installments/page.tsx`; trong `components/installments/`: `use-installments.ts`, `installments-manager.tsx`, `installment-dialog.tsx`, `installment-confirm-dialog.tsx`, `installment-settle-dialog.tsx`, `installment-pending-card.tsx`
- Modify: `components/layout/nav-links.tsx`, `components/layout/more-view.tsx`, `components/dashboard/dashboard-view.tsx:85`, `components/transactions/transaction-row.tsx:66`

**Interfaces:**
- Consumes: action và kiểu ở Task 3; hàm ở Task 1.
- Produces: `INSTALLMENTS_QUERY_KEY = ["installments"]`, `useInstallments()` (`throw` khi `!result.success`); `<InstallmentsManager confirmId?: string />`.

- [ ] **Step 1: Trang và hook.** `page.tsx` gọi `ensureInstallmentCategoryAction()`, đọc `(await searchParams).confirm` và truyền `confirmId` khi nó là chuỗi. Manager làm mới query `["categories"]` một lần khi mount để form thấy danh mục vừa tạo.
- [ ] **Step 2: `installments-manager.tsx`**, theo bố cục `recurring-manager.tsx` (trạng thái tải, lỗi, rỗng, menu, `ConfirmDialog` khi xoá).
  - `SummaryStrip`: "Còn phải trả" (`remainingTotal`), "Kỳ tới" (`nextTotal`, tone `expense`).
  - Nhóm "Đến hạn" (`pendingCount > 0`), "Đang trả", "Đã hoàn thành".
  - Mỗi khoản: icon danh mục, tên, "{paidCount}/{months} kỳ", `Progress`, tiền kỳ tới, ngày trả tới, "Kết thúc {endDate}". Nhóm đến hạn có nút "Xác nhận" mở hộp xác nhận và "Còn {n} kỳ" khi `n > 1`. Khoản hoàn thành ghi "Đã trả xong" hoặc "Đã tất toán {settledDate}".
  - Menu: Sửa, Tất toán (khi `active`), Mở lại (khi có `settledDate`), Xóa.
  - Rỗng: "Chưa có khoản trả góp" / "Thêm khoản đang trả góp để được nhắc đúng ngày." / nút "Thêm khoản đầu tiên".
  - `confirmId`: khi có dữ liệu, mở hộp xác nhận nếu khoản đó có `pendingCount > 0`; ngược lại chỉ hiện trang. Đóng hộp rồi thì không mở lại. **Không** gọi action khi mở trang.
- [ ] **Step 3: `installment-dialog.tsx`**, theo `recurring-dialog.tsx`. Thứ tự ô: Tên, Số tiền ("Tổng tiền trả góp"), Số tháng (nút 3/6/12/24/36/Khác; "Khác" hiện ô số), Ngày bắt đầu, "Kết thúc {ngày}" (chỉ xem), "Phí/lãi mỗi tháng (không bắt buộc)", "Đã trả … kỳ", Danh mục (mặc định là danh mục chi tên `INSTALLMENT_CATEGORY.name`), Ví.
  - Ô "Đã trả … kỳ" hiện khi sửa, hoặc khi `startDate < today`. Khi tạo, giá trị là `min(elapsedPeriods(...), months - 1)` và tính lại khi đổi ngày hoặc số tháng, cho tới khi người dùng tự sửa.
  - Xem trước: `{paymentOf(1)} × {months} kỳ`; nếu kỳ cuối khác thì thêm `, kỳ cuối {paymentOf(months)}`.
  - `locked` hoặc đã tất toán: khoá tổng tiền, số tháng, ngày bắt đầu, kèm dòng giải thích. Đã tất toán thì khoá cả số kỳ.
- [ ] **Step 4: Hộp xác nhận và tất toán**, theo `recurring-confirm-dialog.tsx`.
  - Xác nhận: tiêu đề "Ghi {name}", mô tả "Kỳ {n}/{months} · {ngày} · {ví}", số tiền điền sẵn `nextAmount`, ngày điền sẵn `nextDate`. `key` gồm `id` và `paidCount`. Toast "Đã ghi {name}, kỳ {n}/{months}".
  - Tất toán: số tiền điền sẵn `remainingPrincipal`, ngày hôm nay, ghi chú "Sửa số tiền nếu có phí phạt trả trước hạn." Toast "Đã tất toán {name}".
- [ ] **Step 5: Lối vào.** `NAV_ITEMS`: `{ href: "/installments", label: "Trả góp", icon: CreditCard }` sau "Định kỳ". `more-view.tsx`: dòng "Trả góp" sau "Giao dịch định kỳ", chi tiết "{n} khoản đến hạn". Tổng quan: `InstallmentPendingCard` ngay sau `RecurringPendingCard`, cùng kiểu dáng, chỉ hiện khi có khoản đến hạn. `transaction-row.tsx`: icon `CreditCard`, `aria-label="Giao dịch trả góp"` khi có `installmentId`.
- [ ] **Step 6: Kiểm tra.** Song song `npx tsc --noEmit`, `npm run lint`, `npm test`. Sau đó chạy app và thử ở 390px và 1280px: tạo khoản, tạo khoản trả dở, xác nhận, sửa, tất toán, mở lại, xoá; mở `/installments?confirm=<id>` với khoản đến hạn, khoản không đến hạn và id không tồn tại. Không tràn ngang, console không lỗi.
- [ ] **Step 7:** Commit `feat(installments): page, forms and overview card`.

App chạy local dùng database trong `.env.local`. Trước khi thử, hỏi người dùng có được tạo dữ liệu thử ở đó không; nếu không, chạy app với `MONGODB_URI` trỏ tới một replica set tạm.

---

### Task 5: Gửi thông báo từ server

**Files:**
- Create: `lib/reminders.ts`, `lib/push.ts`, `lib/reminder-runner.ts`, `lib/cron-auth.ts`, `models/push-subscription.ts`, `models/reminder-log.ts`, `lib/validations/push.ts`, `actions/push.ts`, `app/api/cron/reminders/route.ts`
- Modify: `app/api/cron/recurring/route.ts` (dùng `isCronAuthorized`), `vercel.json`, `package.json`, `types/index.ts`, `tests/integration/setup.ts` (thêm hai model)
- Test: `lib/reminders.test.ts`, `lib/push.test.ts`, `tests/integration/reminders.test.ts`

**Interfaces:**
- Consumes: `firstOnOrAfter` từ `lib/recurrence.ts`; `periodDate`, `endDateOf` (Task 1); `Installment` (Task 2); `appOrigin`.
- Produces:

```ts
// lib/reminders.ts
type ReminderKind = "due" | "late";
interface ReminderItem {
  source: "installment" | "recurring"; id: string; name: string;
  period: string; kind: ReminderKind; label?: string; // "kỳ 4/12"
}
interface PushMessage { title: string; body: string; url: string }
reminderFor(schedule: {
  startDate: string; frequency: RecurringFrequency; firstPending: string; lastDate?: string;
}, today: string): { period: string; kind: ReminderKind } | null
buildMessage(items: ReminderItem[]): PushMessage   // items khác rỗng

// lib/push.ts
interface PushTarget { endpoint: string; keys: { p256dh: string; auth: string } }
type SendResult = "sent" | "gone" | "failed"
vapidConfig(env?): { subject: string; publicKey: string; privateKey: string } | null
isPushEndpoint(value: string): boolean
sendPush(target: PushTarget, message: PushMessage): Promise<SendResult>  // không throw

// lib/reminder-runner.ts
sendReminders(options: {
  today: string; deadline: number;
  send: (target: PushTarget, message: PushMessage) => Promise<SendResult>;
}): Promise<{ sent: number; removed: number; failed: number }>

// lib/cron-auth.ts
isCronAuthorized(request: Request): boolean

// actions/push.ts
getPushStatusAction(endpoint?: string)  // ok({ publicKey: string | null, registered: boolean })
savePushSubscriptionAction(input: PushTarget)
removePushSubscriptionAction(input: { endpoint: string })
```

- [ ] **Step 1:** `npm install web-push@4.0.0` và `npm install -D @types/web-push`. Gói này là ESM; nếu build lỗi thì thêm vào `serverExternalPackages`.
- [ ] **Step 2: Unit test**

```ts
const monthly = { startDate: "2026-09-15", frequency: "month" as const };
it.each([
  ["due today", "2026-12-15", "2026-12-15", { period: "2026-12-15", kind: "due" }],
  ["due yesterday", "2026-12-15", "2026-12-16", { period: "2026-12-15", kind: "late" }],
  ["two days late", "2026-12-15", "2026-12-17", null],
  ["already handled", "2027-01-15", "2026-12-15", null],
  ["older periods waiting", "2026-10-15", "2026-12-15", { period: "2026-12-15", kind: "due" }],
])("%s", (_name, firstPending, today, expected) => {
  expect(reminderFor({ ...monthly, firstPending }, today)).toEqual(expected);
});
it("stops after the last period", () => {
  expect(reminderFor({ ...monthly, firstPending: "2026-12-15", lastDate: "2026-12-15" }, "2027-01-15")).toBeNull();
});

const phone = { source: "installment", id: "a1", name: "iPhone 17", period: "2026-12-15", kind: "due", label: "kỳ 4/12" } as const;
const rent = { source: "recurring", id: "b2", name: "Tiền nhà", period: "2026-12-15", kind: "due" } as const;
it("names a single item and links to its confirmation", () => {
  expect(buildMessage([phone])).toEqual({
    title: "Đến hạn trả góp", body: "iPhone 17 · kỳ 4/12", url: "/installments?confirm=a1" });
  expect(buildMessage([{ ...phone, kind: "late" }]).title).toBe("Chưa xác nhận trả góp");
  expect(buildMessage([rent])).toEqual({
    title: "Khoản định kỳ đến hạn", body: "Tiền nhà", url: "/recurring?confirm=b2" });
  expect(buildMessage([{ ...rent, kind: "late" }]).title).toBe("Chưa xác nhận khoản định kỳ");
});
it("groups several items", () => {
  expect(buildMessage([phone, rent])).toEqual({
    title: "Có 2 khoản chờ xác nhận", body: "iPhone 17, Tiền nhà", url: "/" });
  const long = Array.from({ length: 10 }, () => ({ ...rent, name: "x".repeat(80) }));
  expect(buildMessage(long).body.length).toBeLessThanOrEqual(120);
  expect(buildMessage(long).body.endsWith("…")).toBe(true);
});

it.each([
  ["https://fcm.googleapis.com/fcm/send/x", true],
  ["https://web.push.apple.com/x", true],
  ["https://updates.push.services.mozilla.com/wpush/v2/x", true],
  ["https://wns2-sg2p.notify.windows.com/w/?token=x", true],
  ["http://fcm.googleapis.com/x", false],
  ["https://fcm.googleapis.com.evil.com/x", false],
  ["https://evilpush.apple.com/x", false],
  ["https://user@fcm.googleapis.com/x", false],
  ["https://fcm.googleapis.com:8443/x", false],
  ["https://127.0.0.1/x", false],
  ["nope", false],
])("isPushEndpoint(%s)", (url, expected) => expect(isPushEndpoint(url)).toBe(expected));
it("has no config without both keys", () => {
  expect(vapidConfig({ VAPID_PUBLIC_KEY: "a" })).toBeNull();
  expect(vapidConfig({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b", VAPID_SUBJECT: "https://app.example" }))
    .toEqual({ publicKey: "a", privateKey: "b", subject: "https://app.example" });
});
```

- [ ] **Step 3:** `npm test -- lib/reminders.test.ts lib/push.test.ts` → FAIL.
- [ ] **Step 4:** Viết hai file. `reminderFor`: kỳ = `firstOnOrAfter(startDate, frequency, <hôm qua>)`, bỏ nếu sau hôm nay, trước `firstPending` hoặc sau `lastDate`. Host được nhận: đúng `fcm.googleapis.com`, hoặc kết thúc bằng `.push.apple.com`, `.push.services.mozilla.com`, `.notify.windows.com`. `sendPush` dùng `TTL: 86400`, `timeout: 10_000`, truyền `vapidDetails` theo từng lần gọi; mã 404/410 → `gone`, lỗi khác → `failed` và log mã lỗi, **không** log endpoint.
- [ ] **Step 5:** Chạy lại → PASS.
- [ ] **Step 6: Test tích hợp**, `send` là `vi.fn` trả `"sent"`; mock `@/auth` cho phần action. Endpoint mẫu `https://fcm.googleapis.com/fcm/send/<tên>`.

| Test | Khẳng định |
|---|---|
| gửi một lần | khoản mẫu, `today: "2026-12-15"`: `send` gọi 1 lần; chạy lại, và chạy 2 lần đồng thời ở kỳ khác: mỗi kỳ vẫn chỉ 1 lần |
| hôm sau | `"2026-12-16"`: gửi thêm 1 lần với tiêu đề "Chưa xác nhận trả góp"; `"2026-12-17"`: không gửi |
| đã xác nhận | `paidCount: 4` ở `"2026-12-16"`: không gửi |
| gộp | thêm quy tắc `mode: "confirm"` cùng ngày 15: một thông báo "Có 2 khoản chờ xác nhận" |
| không nhắc | quy tắc `auto`, quy tắc `paused`, khoản `completed`: không gửi |
| chưa có thiết bị | không gửi và **không** tạo `ReminderLog`; đăng ký thiết bị rồi chạy lại cùng ngày thì gửi |
| hết hạn | `send` trả `"gone"`: xoá đúng đăng ký đó, `removed: 1` |
| một thiết bị lỗi | thiết bị A `send` throw, B thuộc người khác: B vẫn nhận, `failed: 1`, `sent: 1` |
| hết giờ | `deadline: 0`: không gửi, không tạo `ReminderLog` |
| đổi chủ thiết bị | A lưu endpoint, B lưu cùng endpoint: còn 1 dòng thuộc B; A có kỳ đến hạn thì không gửi |
| endpoint lạ | `https://evil.com/x` → `success: false`, không lưu |
| thiết bị thứ 11 | còn 10 dòng, dòng cũ nhất bị bỏ |
| huỷ của người khác | B gọi huỷ endpoint của A: dòng của A vẫn còn |
| cron | sai hoặc thiếu `CRON_SECRET` → 401; đúng nhưng thiếu khoá VAPID → 200 với `{ sent: 0, removed: 0, failed: 0 }`, không tạo `ReminderLog` |

- [ ] **Step 7:** Chạy → FAIL, rồi viết model, runner, action và route.
  - `ReminderLog`: index unique `{ sourceId, period, kind }`; TTL 7 ngày trên `createdAt`.
  - Runner: lấy các `userId` có đăng ký, xử lý theo lô 10 người. Mỗi người: kiểm tra `deadline`, tìm khoản, tạo `ReminderLog` từng khoản (trùng khoá thì bỏ khoản đó), rồi gửi mọi thiết bị bằng `Promise.allSettled`. Lỗi của một người chỉ log.
  - Route: `maxDuration = 60`, ngân sách 50 giây như `/api/cron/recurring`. `vercel.json` thêm `{ "path": "/api/cron/reminders", "schedule": "0 1 * * *" }`.
- [ ] **Step 8:** Song song: `reminders` và `recurring-cron` (tích hợp), `npm test`, `npx tsc --noEmit`, `npm run lint` → PASS.
- [ ] **Step 9:** Commit `feat(push): daily reminders for installments and recurring rules`.

---

### Task 6: Bật thông báo trên thiết bị và mở đúng khoản

**Files:**
- Create: `public/sw.js`, `lib/push-state.ts`, `lib/callback-url.ts`, `components/push/use-push.ts`, `components/push/push-card.tsx`, `components/push/push-invite.tsx`
- Modify: `proxy.ts`, `components/auth/auth-form.tsx:37,73`, `components/settings/settings-form.tsx`, `components/installments/installments-manager.tsx`, `components/recurring/recurring-manager.tsx`, `app/(app)/recurring/page.tsx`
- Test: `lib/push-state.test.ts`, `lib/callback-url.test.ts`

**Interfaces:**
- Consumes: `actions/push.ts` (Task 5); `installTarget`, `useInstallPrompt`; `confirmId` (Task 4).
- Produces:
  - `type PushState = "hidden" | "needs-install" | "unsupported" | "denied" | "off" | "on"`
  - `pushState(input: { configured: boolean; supported: boolean; ios: boolean; installed: boolean; permission: NotificationPermission; registered: boolean }): PushState`
  - `safeCallbackUrl(value: string | null): string`
  - `usePush(): { state: PushState | "loading"; pending: boolean; enable(): Promise<void>; disable(): Promise<void> }`
  - `disablePushOnThisDevice(): Promise<void>` (không throw)

- [ ] **Step 1: Viết test**

```ts
const base = { configured: true, supported: true, ios: false, installed: false, permission: "default", registered: false } as const;
it.each([
  [{ configured: false }, "hidden"],
  [{ ios: true, supported: false }, "needs-install"],
  [{ ios: true, installed: true, supported: false }, "unsupported"],
  [{ supported: false }, "unsupported"],
  [{ permission: "denied" }, "denied"],
  [{}, "off"],
  [{ permission: "granted" }, "off"],
  [{ permission: "granted", registered: true }, "on"],
] as const)("%o → %s", (extra, expected) => {
  expect(pushState({ ...base, ...extra })).toBe(expected);
});

it.each([
  ["/installments?confirm=a1", "/installments?confirm=a1"],
  [null, "/"], ["", "/"], ["https://evil.com", "/"], ["//evil.com", "/"],
  ["/\\evil.com", "/"], ["/\t/evil.com", "/"], ["javascript:alert(1)", "/"],
])("safeCallbackUrl(%s)", (value, expected) => expect(safeCallbackUrl(value)).toBe(expected));
```

- [ ] **Step 2:** `npm test -- lib/push-state.test.ts lib/callback-url.test.ts` → FAIL.
- [ ] **Step 3:** Viết hai hàm. `safeCallbackUrl` phân giải bằng `new URL(value, "http://app.invalid")`, chỉ nhận khi `value` bắt đầu bằng `/` và origin không đổi, trả `pathname + search`. Chạy lại → PASS.
- [ ] **Step 4: `public/sw.js`**

```js
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Sổ thu chi", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      tag: "reminders",
      renotify: true,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      for (const client of windows) {
        try {
          await client.focus();
          await client.navigate(url);
          return;
        } catch {
          // Not controlled by this worker: open a new window instead.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
```

- [ ] **Step 5: `use-push.ts`.** Khi mount: lấy đăng ký hiện có bằng `getRegistration("/")` (**không** dùng `.ready`, vì nó treo khi chưa có worker), gọi `getPushStatusAction(endpoint)`, rồi tính `pushState`.
  - `enable`: gọi `Notification.requestPermission()` **trước mọi `await` khác** (Safari yêu cầu thao tác trực tiếp của người dùng), `register("/sw.js", { scope: "/", updateViaCache: "none" })`, chờ `.ready`, huỷ đăng ký cũ nếu có (khoá VAPID có thể đã đổi), `subscribe({ userVisibleOnly: true, applicationServerKey })`, rồi `savePushSubscriptionAction`. Lưu lỗi thì `unsubscribe()` và toast lỗi.
  - `disable`: xoá trên server rồi `unsubscribe()`.
- [ ] **Step 6: Giao diện.** `PushCard` trong Cài đặt, trước "Đổi mật khẩu", tiêu đề "Thông báo nhắc trả".

| Trạng thái | Hiển thị |
|---|---|
| `loading`, `hidden` | Không hiện |
| `off`, `on` | Công tắc, "Nhắc lúc khoảng 8h sáng khi có khoản trả góp hoặc định kỳ cần xác nhận. Chỉ áp dụng cho thiết bị này." |
| `denied` | "Bạn đã chặn thông báo. Hãy cho phép lại trong cài đặt của trình duyệt hoặc điện thoại." |
| `needs-install` | "Trên iPhone và iPad, hãy cài app lên màn hình chính rồi mở từ đó để bật thông báo (cần iOS 16.4 trở lên)." và link tới `/more` |
| `unsupported` | "Trình duyệt này không hỗ trợ thông báo." |

`PushInvite` ở trang Trả góp, chỉ hiện khi có khoản đang trả và trạng thái là `off` hoặc `needs-install`; nút "Bật thông báo".
- [ ] **Step 7: Đăng xuất.** `settings-form.tsx` gọi `await disablePushOnThisDevice()` trước `logoutAction()`; hàm tự bỏ qua lỗi và dừng chờ sau 3 giây.
- [ ] **Step 8: Mở đúng khoản.** `proxy.ts`: thêm `sw.js` vào danh sách loại trừ của `matcher` và đặt `callbackUrl` là `pathname + nextUrl.search`. `auth-form.tsx`: cả hai chỗ `router.push("/")` đổi thành `router.push(safeCallbackUrl(new URLSearchParams(window.location.search).get("callbackUrl")))`. Trang Định kỳ nhận `confirmId` với hành vi giống Task 4 Step 2.
- [ ] **Step 9: Kiểm tra.** Song song `npm test`, `npx tsc --noEmit`, `npm run lint`. Chạy app với khoá VAPID tạo riêng để thử (không commit), dùng Chrome: bật, gọi cron bằng `CRON_SECRET`, nhận thông báo, chạm vào thấy đúng hộp xác nhận; tắt; đăng xuất thì dòng đăng ký bị xoá. Khi chưa đăng nhập: `/sw.js` trả 200, và `/installments?confirm=<id>` đăng nhập xong về đúng địa chỉ. Bước này gửi request thật tới dịch vụ push của trình duyệt.
- [ ] **Step 10:** Commit `feat(push): enable reminders per device and open the right item`.

---

### Task 7: Tài liệu và kiểm tra toàn bộ

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1:** Cập nhật `CLAUDE.md`: biến `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; thư viện `web-push`; mục "Trả góp" và "Thông báo đẩy" ở phần 2 (chống ghi trùng bằng `paidCount` + index unique, `ReminderLog` giữ chỗ trước khi gửi, `public/sw.js` không cache, `proxy.ts` phải cho qua `sw.js`); các thư mục, model, lib mới ở phần 4.
- [ ] **Step 2:** Chạy song song `npm test`, `npm run test:integration`, `npx tsc --noEmit`, `npm run lint`; sau đó `npm run build`. Tất cả phải qua.
- [ ] **Step 3:** Commit `docs: installments and push reminders in CLAUDE.md`.
- [ ] **Step 4:** Báo người dùng việc phải tự làm: tạo khoá bằng `npx web-push generate-vapid-keys`, thêm vào `.env.local` và Vercel, deploy, rồi bật thông báo và thử trên điện thoại thật.
