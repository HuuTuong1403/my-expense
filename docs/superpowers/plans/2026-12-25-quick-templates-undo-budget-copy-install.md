# Hoàn tác, mẫu ghi nhanh, dùng lại ngân sách, cài app — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lấy lại được giao dịch lỡ xóa, ghi khoản hay lặp bằng một lần chạm, chép ngân sách sang tháng mới bằng một nút, và cài app lên màn hình chính.

**Architecture:** Giao dịch bị xóa chuyển sang collection riêng trong cùng Mongo transaction với việc hoàn số dư; hoàn tác chuyển ngược lại, ảnh dọn sau 24 giờ. Mẫu ghi nhanh là model riêng, server tự lấy số tiền/ví/danh mục từ mẫu khi ghi. Chọn tháng nguồn của ngân sách là hàm thuần dùng chung cho cả đọc lẫn chép. Cài app dùng manifest của Next, không có service worker.

**Tech Stack:** Next.js 16 (Server Actions, metadata files), Mongoose 8, Zod 4, TanStack Query 5, shadcn/ui, sonner, Vitest, `mongodb-memory-server-core` (chỉ khi test), `sharp` (chỉ để sinh icon).

**Spec:** `docs/superpowers/specs/2026-12-25-quick-templates-undo-budget-copy-install-design.md`

## Global Constraints

- Nút "Hoàn tác" hiện 8 giây. Ảnh của giao dịch đã xóa giữ 24 giờ.
- Mẫu: tên 1–40 ký tự; tối đa 30 mẫu mỗi người; tối đa 3 mẫu ở Tổng quan; chỉ `income` | `expense`.
- Ngân sách: tìm nguồn trong 12 tháng trước; không ghi đè số lớn hơn 0; chỉ chép cho tháng hiện tại (giờ VN) trở đi.
- Mọi truy vấn lọc theo `userId`, trừ lần dọn của cron. Action trả `ok()` / `fail()`; text và lỗi bằng tiếng Việt.
- Số dư chỉ đổi qua `applyBalanceDelta` trong `withMongoTransaction`. Model dùng `defineModel` + `applyIdTransform`.
- Đọc tài liệu trong `node_modules/next/dist/docs/` trước khi viết code Next.
- Không test nào được dùng `MONGODB_URI` trong `.env.local`. Chạy test bằng `npm test` / `npm run test:integration`, không gọi `npx vitest`.
- Lint đang có 12 lỗi và 8 cảnh báo cũ; không thêm mới.
- Lưới một cột ghi rõ `grid-cols-1`. Vùng chạm trên mobile tối thiểu 44 px.

## Review Focus

- Dọn dẹp chạy đúng lúc người dùng bấm hoàn tác → không bao giờ khôi phục giao dịch mà mất ảnh. (Task 1)
- Hai yêu cầu xóa cùng một giao dịch → tiền chỉ hoàn một lần. (Task 1)
- Kỳ định kỳ đã xóa, sau đó được ghi lại, rồi bấm hoàn tác → báo lỗi, số dư không đổi. (Task 1)
- "Ghi với số khác" khi lần trước đang ở chế độ "Nhập nhiều" → vẫn mở form một giao dịch, đã điền sẵn. (Task 4)
- Người dùng tự đặt ngân sách ở tab khác ngay trước khi bấm chép → số vừa đặt không bị ghi đè. (Task 5)

## File Structure

| File | Trách nhiệm |
|---|---|
| `models/deleted-transaction.ts` | Bản lưu giao dịch đã xóa |
| `lib/deleted-transactions.ts` | Xóa, khôi phục, dọn |
| `components/undo-toast.ts` | Thông báo có nút "Hoàn tác" dùng chung |
| `components/transactions/use-undoable-delete.ts` | Xóa/khôi phục từ giao diện |
| `models/quick-template.ts`, `lib/validations/template.ts`, `actions/templates.ts` | Dữ liệu và action của mẫu |
| `components/templates/*` | `templates-manager`, `template-dialog`, `quick-record-section`, `use-templates` |
| `lib/budget-copy.ts` | Chọn tháng nguồn và danh mục cần chép |
| `app/manifest.ts`, `app/apple-icon.png`, `public/icons/*`, `scripts/generate-icons.mjs` | Manifest và icon |
| `lib/install-target.ts`, `components/layout/install-prompt.ts`, `components/layout/install-card.tsx` | Nhận diện thiết bị, nút cài, hướng dẫn |

---

### Task 1: Xóa có thể khôi phục (server)

**Files:**
- Create: `models/deleted-transaction.ts`, `lib/deleted-transactions.ts`, `tests/integration/deleted-transactions.test.ts`
- Modify: `actions/transactions.ts`, `actions/recurring.ts` (`runRecurringAction`), `app/api/cron/recurring/route.ts`, `lib/validations/transaction.ts`, `tests/integration/setup.ts`

**Interfaces — Produces:**

```ts
// models/deleted-transaction.ts
export interface IDeletedTransaction {
  userId: mongoose.Types.ObjectId;
  batchId: string;
  deletedAt: Date;
  data: ITransaction & { _id: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date };
}
// data: Schema.Types.Mixed; index { userId: 1, batchId: 1 } và { deletedAt: 1 }

// lib/deleted-transactions.ts
export const KEEP_DELETED_MS = 24 * 60 * 60 * 1000;
export async function deleteTransactions(userId: string, ids: string[]): Promise<{ deleted: number; batchId: string }>;
export async function restoreTransactions(userId: string, batchId: string):
  Promise<{ restored: number } | { error: "gone" | "reference" | "duplicate" }>;
export async function purgeDeletedTransactions(options: { userId?: string; now: Date; deadline?: number }): Promise<number>;

// actions/transactions.ts
deleteTransactionsAction(input: { ids: string[] })      // ok({ deleted, batchId })
restoreTransactionsAction(input: { batchId: string })   // ok({ restored })
```

Thông báo lỗi: `gone` → "Không còn hoàn tác được"; `reference` → "Ví hoặc danh mục của giao dịch đã bị xóa"; `duplicate` → "Kỳ định kỳ này đã được ghi lại".

- [ ] **Step 1: Thêm `DeletedTransaction` vào danh sách model trong `startDb()`** của `tests/integration/setup.ts`, và viết test. Mock `@/lib/cloudinary` để `destroyReceipt` là `vi.fn()`, giữ nguyên các hàm khác.

| Test | Khẳng định |
|---|---|
| `restores every field` | Tạo chi 65.000 có ghi chú, 1 ảnh, `recurringId`/`recurringDate`; xóa rồi khôi phục; `Transaction.findById(id).lean()` bằng bản trước khi xóa, gồm `_id`, `createdAt` |
| `keeps balances right for income, expense and transfer` | Sau xóa: số dư như chưa có giao dịch. Sau khôi phục: số dư như trước khi xóa, cả hai ví của giao dịch chuyển |
| `refunds once when two deletes overlap` | `Promise.all` hai lần `deleteTransactions` cùng id → tổng `deleted` = 1, số dư 10.000.000, đúng 1 bản lưu |
| `restores once when pressed twice` | `Promise.all` hai lần khôi phục → một `{ restored: 1 }`, một `{ error: "gone" }`; số dư chỉ trừ một lần |
| `ignores another user's rows` | Người khác xóa → `deleted` 0; người khác khôi phục batch → `gone` |
| `refuses when a wallet or category is gone` | Xóa cứng ví (và riêng: danh mục) → `reference`; không giao dịch nào được tạo; bản lưu vẫn còn |
| `restores into an archived wallet` | `isArchived: true` → khôi phục được |
| `refuses a recurring period recorded again` | Xóa giao dịch của kỳ, tạo giao dịch khác cùng `recurringId`+`recurringDate` → `duplicate`; số dư không đổi |
| `keeps receipts when deleting` | `destroyReceipt` không được gọi |
| `purges only expired rows` | Hai bản: 25 giờ và 23 giờ → trả 1, `destroyReceipt` gọi đúng `publicId` của bản cũ; bản 23 giờ còn |
| `keeps an image still used elsewhere` | Giao dịch khác dùng cùng `publicId` → `destroyReceipt` không được gọi |
| `purges one user when asked` | `userId` truyền vào → bản quá hạn của người khác còn nguyên |
| `leaves nothing to restore after purge` | Dọn xong khôi phục → `gone` |

- [ ] **Step 2: Chạy để thấy hỏng**

Run: `npm run test:integration -- deleted-transactions`
Expected: FAIL, không tìm thấy `@/lib/deleted-transactions`.

- [ ] **Step 3: Viết model và `lib/deleted-transactions.ts`.**
  - `deleteTransactions`: `batchId = randomUUID()` tạo **ngoài** transaction. Trong `withMongoTransaction`: `Transaction.find({ _id: { $in }, userId }).session(session).lean()`, chép sang `DeletedTransaction`, `applyBalanceDelta(..., -1)` từng dòng, rồi `Transaction.deleteMany`. Bản ghi bị giao dịch khác xóa trước gây write conflict và `withTransaction` tự chạy lại.
  - `restoreTransactions`: trong một transaction, đọc batch; kiểm tra ví (`walletId`, `fromWalletId`, `toWalletId`, kể cả đã lưu trữ) và danh mục; `DeletedTransaction.deleteMany`; `Transaction.insertMany(data, { session, timestamps: false })`; `applyBalanceDelta(..., 1)`. Mã lỗi 11000 → `duplicate`.
  - `purgeDeletedTransactions`: với từng bản quá hạn, **xóa bản lưu trước** bằng `findOneAndDelete`, sau đó mới xóa ảnh không còn giao dịch nào dùng. Thứ tự này bảo đảm đang dọn thì không thể khôi phục ra giao dịch mất ảnh; nếu máy dừng giữa chừng chỉ thừa một tệp ảnh. Dừng khi quá `deadline`.

- [ ] **Step 4: Nối vào action.** `deleteTransactionsAction` gọi `deleteTransactions`, bỏ `destroyReceipt`. Thêm `restoreSchema = z.object({ batchId: z.string().uuid() })`. Id không phải ObjectId → `fail("Danh sách xóa không hợp lệ")`. Cả hai action gọi `revalidatePath` như hiện nay.

- [ ] **Step 5: Nối dọn dẹp.** `runRecurringAction` dọn của người đang đăng nhập; cron dọn cho mọi người sau `runDueRules` với cùng `deadline`. Bọc `try/catch` và `console.error("[deleted-transactions]", error)`; kết quả ghi định kỳ không đổi. Thêm test: `runRecurringAction still answers when the purge fails`.

- [ ] **Step 6: Chạy toàn bộ**

Run: `npm run test:integration` và `npx tsc --noEmit`
Expected: tất cả PASS, tsc sạch.

- [ ] **Step 7: Commit** `feat(transactions): keep deleted transactions restorable for a day`

---

### Task 2: Nút "Hoàn tác" trên giao diện

**Files:**
- Create: `components/undo-toast.ts`, `components/transactions/use-undoable-delete.ts`
- Modify: `components/transactions/transaction-list.tsx`

**Interfaces — Produces:**

```ts
// components/undo-toast.ts
export const UNDO_MS = 8000;
/** Bấm một lần là khóa; ném lỗi thì hiện toast lỗi. onUndo trả câu báo thành công. */
export function undoToast(message: string, onUndo: () => Promise<string>): void;

// components/transactions/use-undoable-delete.ts
export function useUndoableDelete(): { pending: boolean; remove: (ids: string[]) => Promise<boolean> };
```

- [ ] **Step 1: Viết `undoToast`** bằng `toast.success(message, { duration: UNDO_MS, action: { label: "Hoàn tác", onClick } })`, cờ `used` trong closure để chặn bấm lần hai.
- [ ] **Step 2: Viết `useUndoableDelete`:** xóa → `queryClient.invalidateQueries()` → `undoToast("Đã xóa N giao dịch", …)`; hoàn tác → `restoreTransactionsAction` → `invalidateQueries()` → "Đã khôi phục N giao dịch". `deleted` = 0 → báo "Giao dịch đã được xóa trước đó", không có nút.
- [ ] **Step 3: Thay `deleteMutation` trong `transaction-list.tsx`.** Xóa xong bỏ chọn; hộp xác nhận giữ nguyên, bỏ câu gây hiểu nhầm "(kể cả cả ngày đã chọn)".
- [ ] **Step 4: Kiểm tra** `npx tsc --noEmit` sạch, `npm run lint` không thêm lỗi.
- [ ] **Step 5: Commit** `feat(transactions): undo a delete from the toast`

---

### Task 3: Mẫu ghi nhanh (server)

**Files:**
- Create: `models/quick-template.ts`, `lib/validations/template.ts`, `lib/validations/template.test.ts`, `actions/templates.ts`, `tests/integration/templates.test.ts`
- Modify: `types/index.ts`, `lib/validations/recurring.ts`, `tests/integration/setup.ts`

**Interfaces — Produces:**

```ts
// types/index.ts
export interface QuickTemplateClient {
  id: string;
  name: string;
  type: CategoryKind;
  amount: number;
  walletId: string;
  categoryId: string;
  onHome: boolean;
  walletName: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  /** Ví đã xóa/lưu trữ, hoặc danh mục đã xóa/đổi loại. */
  broken: boolean;
}

// lib/validations/template.ts
export const TEMPLATE_MAX = 30;
export const TEMPLATE_HOME_MAX = 3;
export const templateSchema; // name, type, amount, walletId, categoryId, onHome
export const templateUpdateSchema; // + id
export const templateIdSchema; // { id }

// actions/templates.ts
listTemplatesAction()          // ok(QuickTemplateClient[])
createTemplateAction(input)    // ok({ id })
updateTemplateAction(input)    // ok()
deleteTemplateAction({ id })   // ok()
recordTemplateAction({ id })   // ok({ transactionId })
```

- [ ] **Step 1: Test schema** (`npm test -- template`): tên rỗng/toàn khoảng trắng và 41 ký tự bị từ chối, 40 ký tự được; số tiền 0, âm, không phải số bị từ chối; `transfer` bị từ chối; `onHome` mặc định `false`.
- [ ] **Step 2: Chạy** → FAIL vì thiếu module. **Step 3:** viết schema, cùng quy tắc số tiền và id như `lib/validations/recurring.ts`; đưa `objectId` và `amount` ra tệp dùng chung `lib/validations/fields.ts`. **Step 4:** chạy lại → PASS.
- [ ] **Step 5: Test tích hợp**

| Test | Khẳng định |
|---|---|
| `records with the saved values` | Ghi mẫu 35.000 → 1 giao dịch đúng loại, số tiền, ví, danh mục, `note` = tên mẫu, `occurredAt` = hiện tại; số dư 9.965.000 |
| `adds money for an income template` | Số dư tăng |
| `records again on a second tap` | Hai lần ghi tuần tự → 2 giao dịch |
| `refuses a broken template` | Ví lưu trữ / ví đã xóa / danh mục đã xóa / danh mục đổi loại → `fail("Mẫu cần sửa: ví hoặc danh mục không còn dùng được")`, không ghi gì |
| `lists broken templates` | Cùng 4 trường hợp → `broken: true` |
| `sorts home templates first` | Rồi theo `createdAt` tăng dần |
| `limits home templates to 3` | Tạo và sửa cái thứ 4 → "Tổng quan chỉ hiện tối đa 3 mẫu"; sửa một mẫu đang ở Tổng quan vẫn được |
| `limits to 30 templates` | Cái thứ 31 → "Tối đa 30 mẫu ghi nhanh" |
| `validates references` | Ví lưu trữ, ví người khác, danh mục khác loại → bị từ chối khi tạo và sửa |
| `ignores another user's template` | Sửa, xóa, ghi → "Không tìm thấy mẫu" |
| `keeps recorded transactions after deleting the template` | Giao dịch còn nguyên |
| `does not block deleting the wallet or category` | `archiveWalletAction`, `deleteCategoryAction` thành công khi chỉ có mẫu dùng |

- [ ] **Step 6: Chạy** `npm run test:integration -- templates` → FAIL. **Step 7:** viết model (index `{ userId: 1, createdAt: 1 }`) và action; `recordTemplateAction` đọc lại ví và danh mục **trong** transaction trước khi tạo giao dịch. **Step 8:** chạy lại → PASS, `npx tsc --noEmit` sạch.
- [ ] **Step 9: Commit** `feat(templates): quick templates and one-tap recording`

---

### Task 4: Mẫu ghi nhanh (giao diện)

**Files:**
- Create: `components/templates/use-templates.ts`, `templates-manager.tsx`, `template-dialog.tsx`, `quick-record-section.tsx`, `app/(app)/templates/page.tsx`
- Modify: `components/layout/add-transaction-context.tsx`, `app-shell.tsx`, `nav-links.tsx`, `more-view.tsx`, `components/transactions/transaction-dialog.tsx`, `transaction-single-form.tsx`, `components/dashboard/dashboard-view.tsx`

**Interfaces:**
- Consumes: `undoToast`, `deleteTransactionsAction`, các action ở Task 3.
- Produces:

```ts
// components/layout/add-transaction-context.tsx
export interface TransactionPrefill { type: CategoryKind; amount: number; walletId: string; categoryId: string; note: string }
export function useAddTransaction(): () => void;                        // giữ nguyên
export function useAddTransactionFrom(): (prefill: TransactionPrefill) => void;

// components/templates/use-templates.ts
export const TEMPLATES_QUERY_KEY = ["templates"];
export function useTemplates(): UseQueryResult<QuickTemplateClient[]>;
export function useRecordTemplate(): { recordingId: string | null; record: (template: QuickTemplateClient) => Promise<void> };
```

- [ ] **Step 1: Điền sẵn form.** `TransactionDialog` và `TransactionSingleForm` nhận `prefill?: TransactionPrefill`. Có `prefill` thì luôn dùng form một giao dịch, không đổi lựa chọn "Nhập nhiều" đã lưu; danh mục coi như người dùng chọn (`categorySource: "user"`); trên mobile mở ở bàn phím số. Bấm "+" sau đó mở form trống. Hai hàm mở tách riêng để `onClick={add}` không truyền nhầm event thành `prefill`.
- [ ] **Step 2: `useRecordTemplate`.** Khóa theo `recordingId`; ghi xong → `invalidateQueries()` → `undoToast("Đã ghi Cà phê 35.000 ₫")`; hoàn tác gọi `deleteTransactionsAction({ ids: [transactionId] })` → "Đã bỏ khoản vừa ghi".
- [ ] **Step 3: Trang `/templates`** theo màn 03: `PageHeader` có nút quay lại và "+", câu hướng dẫn, danh sách; phụ đề "MoMo · Ở Tổng quan"; menu "Tùy chọn cho <tên>" gồm "Ghi với số khác", "Sửa", "Xóa" (có hộp xác nhận). Mẫu hỏng: phụ đề "Cần sửa", chạm mở form sửa, ẩn "Ghi với số khác". Trống: "Chưa có mẫu ghi nhanh" và nút "Thêm mẫu".
- [ ] **Step 4: `template-dialog.tsx`** theo khuôn `recurring-dialog.tsx`: Chi/Thu, tên (gợi ý "Cà phê"), `AmountInput`, danh mục, ví, công tắc "Hiện ở Tổng quan". Đổi Chi/Thu thì bỏ danh mục đã chọn.
- [ ] **Step 5: `quick-record-section.tsx`** ở Tổng quan, dưới thẻ định kỳ: tiêu đề "Ghi nhanh", liên kết "Sửa mẫu", lưới 3 cột `minmax(0,1fr)`, tên dài rút gọn. Không có mẫu `onHome` thì không hiện. Trên máy tính nằm ở cột phải.
- [ ] **Step 6: Lối vào.** `NAV_ITEMS`: "Mẫu ghi nhanh" sau "Định kỳ" (icon `Zap`). `more-view`: mục đầu của "Thiết lập", phụ đề "5 mẫu".
- [ ] **Step 7: Kiểm tra** tsc sạch, lint không thêm lỗi. **Step 8: Commit** `feat(templates): templates page, home shortcuts and prefilled form`

---

### Task 5: Dùng lại ngân sách

**Files:**
- Create: `lib/budget-copy.ts`, `lib/budget-copy.test.ts`, `tests/integration/budget-copy.test.ts`
- Modify: `actions/budgets.ts`, `components/budgets/budget-manager.tsx`, `tests/integration/setup.ts`

**Interfaces — Produces:**

```ts
// lib/budget-copy.ts
export const COPY_LOOKBACK_MONTHS = 12;
export interface BudgetRow extends YearMonth { categoryId: string; amount: number }
export interface BudgetCopyPlan { source: YearMonth; items: { categoryId: string; amount: number }[] }
/** null: tháng đã qua, không có nguồn, hoặc không còn gì để chép. */
export function planBudgetCopy(input: {
  target: YearMonth; current: YearMonth; rows: BudgetRow[]; categoryIds: string[];
}): BudgetCopyPlan | null;

// actions/budgets.ts
listBudgetsAction(...)              // data thêm copySource: { year, month, count } | null
copyBudgetsAction({ year, month })  // ok({ copied })
```

- [ ] **Step 1: Test hàm thuần:** chọn tháng gần nhất có số > 0 (bỏ qua tháng chỉ có 0); vượt qua năm (T1/2027 lấy T12/2026); đúng 12 tháng trước được, 13 tháng thì `null`; không lấy tháng sau tháng đích; bỏ danh mục đã đặt, chép danh mục đang bằng 0; bỏ danh mục không còn; tháng đích trước `current` → `null`; nguồn không còn gì để thêm → `null`, không lùi tiếp về tháng cũ hơn.
- [ ] **Step 2: Chạy** `npm test -- budget-copy` → FAIL. **Step 3:** viết hàm, dùng `shiftMonth`. **Step 4:** chạy lại → PASS.
- [ ] **Step 5: Test tích hợp:** chép đủ và trả `copied`; không ghi đè số đã đặt; chạy hai lần → lần hai "Không còn ngân sách nào để dùng lại", dữ liệu không đổi; hai lần cùng lúc không tạo bản trùng; số người dùng đặt giữa lúc đọc và ghi được giữ nguyên; không lấy ngân sách của người khác; `copySource.count` khớp `copied`.
- [ ] **Step 6: Chạy** → FAIL. **Step 7:** viết action. Ghi bằng `Budget.bulkWrite(..., { ordered: false })`, mỗi danh mục một `updateOne` với bộ lọc `{ userId, categoryId, year, month, amount: { $not: { $gt: 0 } } }`, `$set: { amount }`, `upsert: true`. Nếu người dùng vừa đặt số khác thì bộ lọc không khớp, upsert đụng index unique (11000) và bỏ qua lỗi đó. `copied` = số upsert + số sửa. **Step 8:** chạy lại → PASS.
- [ ] **Step 9: Giao diện.** Tháng trống: nút chính "Dùng lại ngân sách tháng 12", nút phụ "Đặt ngân sách". Tháng đặt một phần: thanh `primary-soft` icon `Copy`, "Dùng lại tháng 12 cho 3 danh mục còn thiếu", dưới `DailyBudgetCard`. Khác năm thì ghi "tháng 12/2026". Nút khóa khi đang chép; xong báo "Đã đặt ngân sách cho 5 danh mục".
- [ ] **Step 10: Kiểm tra** tsc, lint. **Step 11: Commit** `feat(budgets): reuse the last budget for a new month`

---

### Task 6: Cài lên màn hình chính

**Files:**
- Create: `scripts/generate-icons.mjs`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `app/apple-icon.png`, `app/manifest.ts`, `lib/install-target.ts`, `lib/install-target.test.ts`, `components/layout/install-prompt.ts`, `components/layout/install-card.tsx`
- Modify: `proxy.ts`, `app/layout.tsx`, `components/layout/app-shell.tsx`, `more-view.tsx`

**Interfaces — Produces:**

```ts
// lib/install-target.ts
export type InstallTarget = "prompt" | "ios" | "manual";
export function installTarget(input: { userAgent: string; maxTouchPoints: number; hasPrompt: boolean }): InstallTarget;

// components/layout/install-prompt.ts
export function useInstallPrompt(): { installed: boolean; hasPrompt: boolean; prompt: () => Promise<void> };
```

- [ ] **Step 1: Đọc** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/manifest.md` và `app-icons.md`.
- [ ] **Step 2: Test `installTarget`:** có `hasPrompt` → `prompt`; iPhone Safari, iPhone Chrome (`CriOS`) → `ios`; iPad tự nhận là `Macintosh` với `maxTouchPoints` 5 → `ios`; Mac thật (0) → `manual`; Firefox Android → `manual`. Chạy → FAIL, viết hàm, chạy lại → PASS.
- [ ] **Step 3: Sinh icon** bằng `sharp` từ một SVG trong script: nền `hero`, icon ví trắng; bản maskable giữ hình trong 80% ở giữa; `apple-icon` không trong suốt.
- [ ] **Step 4: `app/manifest.ts`:** `name` "Sổ thu chi cá nhân", `short_name` "Sổ thu chi", `lang` "vi", `start_url` "/", `display` "standalone", `background_color` và `theme_color` `#f4f7f6`, 3 icon. `app/layout.tsx` thêm `appleWebApp: { capable: true, title: "Sổ thu chi" }`.
- [ ] **Step 5: `proxy.ts`:** thêm `manifest.webmanifest` vào phần loại trừ của `matcher`.
- [ ] **Step 6: `install-prompt.ts`:** kho nhỏ mức module, `AppShell` gắn sự kiện `beforeinstallprompt` và `appinstalled` ngay khi mở app, vì trình duyệt chỉ phát một lần trước khi người dùng vào trang "Thêm". Đọc bằng `useSyncExternalStore`. `installed` = `display-mode: standalone` hoặc `navigator.standalone`.
- [ ] **Step 7: `install-card.tsx`** cuối trang "Thêm", ẩn khi `installed`. `prompt` mở hộp thoại trình duyệt; `ios` mở hướng dẫn 3 bước theo màn 13 kèm câu "App đã cài cần đăng nhập lại một lần"; `manual` mở hướng dẫn chung.
- [ ] **Step 8: Kiểm tra bản build** (`npm run build`, chạy trên cổng riêng với database tạm): `GET /manifest.webmanifest` khi chưa đăng nhập → 200, đúng JSON; ba icon và `/apple-icon.png` → 200, đúng kích thước.
- [ ] **Step 9: Commit** `feat(pwa): install the app to the home screen`

---

### Task 7: Kiểm tra tổng thể và tài liệu

**Files:** Modify: `CLAUDE.md`

- [ ] **Step 1: Chạy song song** `npm test`, `npm run test:integration`, `npm run lint`; sau đó `npm run build`.
- [ ] **Step 2: Chạy trên trình duyệt** với database tạm, ở 390×844, 360×560, 1440×900, nền sáng và tối; không tràn ngang, không lỗi console:
  - Xóa 3 dòng → "Hoàn tác" → đủ 3 dòng, số dư như cũ; bấm hoàn tác hai lần chỉ khôi phục một lần.
  - Tạo mẫu, hiện ở Tổng quan, chạm để ghi, hoàn tác; chạm đúp nhanh chỉ ghi một lần; "Ghi với số khác" khi đang nhớ chế độ "Nhập nhiều"; mẫu hỏng.
  - Ngân sách: tháng sau trống → chép; đặt một phần → chép phần thiếu.
  - Trang "Thêm": thẻ cài, hướng dẫn iPhone (giả lập user agent).
  - Chạy lại hai kịch bản cũ (giao diện, giao dịch định kỳ).
- [ ] **Step 3: Cập nhật `CLAUDE.md`:** bốn tính năng, model/lib/component mới, quy tắc "xóa giao dịch phải qua `deleteTransactions`, không gọi `destroyReceipt` trực tiếp".
- [ ] **Step 4: Commit** `docs: undo, templates, budget copy and install in CLAUDE.md`
- [ ] **Step 5: Review cả nhánh**, sửa lỗi Critical/Important theo TDD, chạy lại toàn bộ.
