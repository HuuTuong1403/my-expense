# Nhập giao dịch nhanh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ô số tiền hiểu phép tính, chọn sẵn ví, tự gợi ý danh mục theo số tiền, và chế độ bảng thêm nhiều giao dịch.

**Architecture:** Hàm thuần `evaluateAmount` (lib, có test) cắm vào `AmountInput`. Hai hook `useDefaultWallet` / `useCategoryHint` dùng chung cho form đơn và bảng. `transaction-dialog.tsx` tách thành khung + `transaction-single-form.tsx` + `transaction-bulk-form.tsx` + `transaction-bulk-row.tsx`. Server thêm `getAmountCategoryHintsAction` và `createTransactionsBulkAction`.

**Tech Stack:** Next.js 16, React 19, TanStack Query 5, Mongoose aggregate, Zod 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-quick-transaction-entry-design.md`

**Phụ thuộc:** Plan Cloudinary đã xong (Vitest; `ImageUpload` với `pasteScope`, `size`; `isOwnedReceipt`; field `receiptUrl`/`receiptPublicId`).

## Global Constraints

- Không dùng `eval` / `new Function`.
- Gợi ý danh mục: 90 ngày, `count ≥ 2`, hoà → lần dùng gần nhất.
- Bảng: tối đa **50** dòng, bắt đầu **3** dòng trống; không Chuyển khoản.
- localStorage keys: `last-transaction-wallet-id`, `transaction-dialog-mode`.
- Dialog bảng: `sm:max-w-5xl`; breakpoint thẻ dọc: `< md`.
- Chuỗi: "Tự chọn theo số tiền", "Có N dòng không hợp lệ", "Đã thêm N giao dịch", "Lưu N giao dịch".

## Review Focus

- Người dùng sửa số tiền đang có giá trị từ ngoài (mở dialog sửa) → `AmountInput` phải hiển thị đúng `value` ban đầu, không bị text cũ của lần mở trước. (Test hàm `formatAmountText` Task 1 + thử tay Task 4.)
- Gõ `25.000` rồi thêm `+5k` → phân cách nghìn không bị hiểu là thập phân. (Test `25.000+5k` = 30000, Task 1.)
- Ví đã lưu trong localStorage đã bị lưu trữ/xoá → fallback ví đầu tiên, không chọn id ma. (Test `resolveDefaultWallet` Task 2.)
- Đổi loại dòng Chi → Thu khi danh mục do người dùng tự chọn → danh mục bị xoá (khác loại) và `categorySource` reset để gợi ý chạy lại. (Test `nextCategoryState` Task 3.)
- Bảng có dòng hoàn toàn trống ở giữa → bị bỏ qua, chỉ số lỗi `rowErrors` phải ánh xạ về đúng dòng hiển thị chứ không phải chỉ số sau khi lọc. (Task 5, Step 3.)

---

### Task 1: `evaluateAmount` + `AmountInput` hiểu phép tính

**Files:**
- Create: `lib/amount-expression.ts`, `lib/amount-expression.test.ts`
- Modify: `components/amount-input.tsx`

**Interfaces:**
- Produces:
  - `evaluateAmount(text: string): number | null`
  - `isPlainNumber(text: string): boolean` — chỉ chữ số, `.`, `,`, khoảng trắng.
  - `formatAmountText(value: number | ""): string` — `25000` → `"25.000"`, `""` → `""`.
  - `AmountInput` giữ nguyên props `{ value, onChange, onBlur?, placeholder?, className? }`.

- [ ] **Step 1: Test** — toàn bộ bảng trong spec §5, cộng thêm:
  ```ts
  evaluateAmount("25.000+5k") === 30000
  evaluateAmount(" 10 k ") === 10000
  evaluateAmount("10k ÷ 4") === 2500
  evaluateAmount("-5k+10k") === 5000
  evaluateAmount("") === null
  isPlainNumber("1.200.000") === true; isPlainNumber("5k") === false
  formatAmountText(1200000) === "1.200.000"; formatAmountText("") === ""
  ```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement parser recursive descent theo ngữ pháp spec §3.1. Tokenizer cho số:
  ```
  đọc chuỗi [0-9.,]+ ; với mỗi dấu . hoặc , : nếu theo sau đúng 3 chữ số và
  sau đó không phải chữ số → bỏ (phân cách nghìn); ngược lại → dấu thập phân "."
  (chỉ cho phép một dấu thập phân; thêm nữa → lỗi)
  ```
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `AmountInput`: state `text`, `focused`; `useEffect` đồng bộ `text = formatAmountText(value)` khi `!focused`. `onChange` input: `isPlainNumber` → format nhóm nghìn như cũ + `onChange(number|"")`; ngược lại giữ text, `onChange(evaluateAmount(text) ?? "")`. Preview `= {formatVnd-không-đ}` tuyệt đối bên phải khi là biểu thức hợp lệ; `aria-invalid` khi biểu thức và kết quả `null`. Enter/blur → `setText(formatAmountText(result))`. `inputMode="text"`, `autoComplete="off"`.
- [ ] **Step 6:** `npx tsc --noEmit && npm run lint` → không lỗi; thử tay ở form ví và form giao dịch.
- [ ] **Step 7: Commit** — `feat(amount): math expressions in amount input`

### Task 2: `useDefaultWallet`

**Files:**
- Create: `lib/default-wallet.ts`, `lib/default-wallet.test.ts`, `components/transactions/use-default-wallet.ts`

**Interfaces:**
- Produces:
  - `resolveDefaultWallet(walletIds: string[], selected: string, lastUsed: string | null): string` (thuần)
  - `useDefaultWallet(wallets: { id: string }[]): string`
  - `rememberLastWallet(walletId: string): void` (ghi `last-transaction-wallet-id`)

- [ ] **Step 1: Test**
  ```ts
  resolveDefaultWallet(["a","b"], "b", "a") === "b"
  resolveDefaultWallet(["a","b"], "", "b") === "b"
  resolveDefaultWallet(["a","b"], "", "zzz") === "a"
  resolveDefaultWallet(["a","b"], "zzz", null) === "a"
  resolveDefaultWallet([], "", null) === ""
  ```
- [ ] **Step 2:** `npm test` FAIL → implement → `npm test` PASS.
- [ ] **Step 3:** Hook đọc `useSelectedWallet().selectedWalletId` + `localStorage` (trong `useMemo` sau khi mount, tránh lỗi SSR).
- [ ] **Step 4: Commit** — `feat(transactions): default wallet resolution`

### Task 3: Gợi ý danh mục theo số tiền

**Files:**
- Create: `lib/category-hint.ts`, `lib/category-hint.test.ts`, `components/transactions/use-category-hint.ts`
- Modify: `actions/transactions.ts`

**Interfaces:**
- Produces:
  - `type CategoryHints = { expense: Record<string, string>; income: Record<string, string> }`
  - `getAmountCategoryHintsAction(): Promise<ActionResult<CategoryHints>>`
  - `pickHints(rows: { type: "income"|"expense"; amount: number; categoryId: string; count: number; lastAt: Date }[]): CategoryHints` (thuần — chọn count lớn nhất, hoà → `lastAt` mới hơn, loại `count < 2`)
  - `type CategorySource = "user" | "auto" | null`
  - `nextCategoryState(input: { hint: string | undefined; categoryId: string; source: CategorySource; categoryKindMatches: boolean }): { categoryId: string; source: CategorySource }` (thuần)
  - `useCategoryHints(): CategoryHints | undefined` (query key `["amount-category-hints"]`, `staleTime: 5 * 60_000`)

- [ ] **Step 1: Test `pickHints`** — 3 lần Cafe 25000 + 2 lần Ăn sáng 25000 → Cafe; 1 lần duy nhất → không có key; hoà 2–2 → danh mục có `lastAt` mới hơn; income/expense tách riêng.
- [ ] **Step 2: Test `nextCategoryState`**
  ```ts
  ({ hint: "cafe", categoryId: "", source: null, categoryKindMatches: true }) → { "cafe", "auto" }
  ({ hint: "cafe", categoryId: "x", source: "user", categoryKindMatches: true }) → { "x", "user" }
  ({ hint: undefined, categoryId: "cafe", source: "auto", categoryKindMatches: true }) → { "", null }
  ({ hint: "luong", categoryId: "x", source: "user", categoryKindMatches: false }) → { "luong", "auto" }
  ```
- [ ] **Step 3:** FAIL → implement → PASS.
- [ ] **Step 4:** Server action: `Transaction.aggregate([{ $match: { userId: ObjectId, type: {$in:["income","expense"]}, categoryId: {$ne:null}, occurredAt: {$gte: now-90d} } }, { $group: { _id: { type:"$type", amount:"$amount", categoryId:"$categoryId" }, count: {$sum:1}, lastAt: {$max:"$occurredAt"} } }])` → lọc categoryId còn tồn tại (`Category.find({ userId }).select("_id")`) → `pickHints`.
- [ ] **Step 5:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 6: Commit** — `feat(transactions): category hints by amount`

### Task 4: Tách dialog + form đơn dùng ví mặc định & gợi ý

**Files:**
- Create: `components/transactions/transaction-single-form.tsx`
- Modify: `components/transactions/transaction-dialog.tsx`

**Interfaces:**
- Consumes: Task 1–3, `ImageUpload` (plan Cloudinary).
- Produces:
  - `TransactionSingleForm({ transaction?: TransactionClient | null; onDone: () => void; onCancel: () => void })`
  - `TransactionDialog` giữ nguyên props `{ open, onOpenChange, transaction? }`.

- [ ] **Step 1:** Chuyển toàn bộ form hiện có sang `TransactionSingleForm` (giữ `Field`, `WalletSelect`, `isNestedOverlay` export từ file này để bảng dùng lại).
- [ ] **Step 2:** Tạo mới: `walletId`/`fromWalletId` khởi tạo bằng `useDefaultWallet`. Sửa: giữ giá trị giao dịch.
- [ ] **Step 3:** State `categorySource`; `useEffect([amount, type, hints])` áp `nextCategoryState`; `CategoryTreeSelect onChange` → source `"user"`. Hiện `Sparkles` (lucide) + `Tooltip` "Tự chọn theo số tiền" cạnh label Danh mục khi source `"auto"`.
- [ ] **Step 4:** Lưu thành công → `rememberLastWallet(type === "transfer" ? fromWalletId : walletId)`.
- [ ] **Step 5:** `TransactionDialog` chỉ còn khung `Dialog` + render `TransactionSingleForm` (công tắc chế độ thêm ở Task 5).
- [ ] **Step 6:** Kiểm tra type/lint; thử tay kịch bản 1–3 spec §5 và Review Focus #1.
- [ ] **Step 7: Commit** — `refactor(transactions): split single form; default wallet & category hint`

### Task 5: Chế độ bảng + `createTransactionsBulkAction`

**Files:**
- Create: `components/transactions/transaction-bulk-form.tsx`, `components/transactions/transaction-bulk-row.tsx`, `lib/bulk-rows.ts`, `lib/bulk-rows.test.ts`
- Modify: `components/transactions/transaction-dialog.tsx`, `actions/transactions.ts`, `lib/validations/transaction.ts`, `types/index.ts`

**Interfaces:**
- Consumes: Task 1–4, `ImageUpload` (`pasteScope="container"`, `size="compact"`), `isOwnedReceipt`.
- Produces:
  - `BulkRow` (đúng interface trong spec §3.4, `receipt: ReceiptImage | null`).
  - `isBlankRow(row: BulkRow): boolean`; `toPayloads(rows: BulkRow[]): { payloads: TransactionInput[]; indexMap: number[] }` (`indexMap[i]` = chỉ số dòng hiển thị của payload i). `TransactionInput = z.input<typeof transactionSchema>`, export từ `lib/validations/transaction.ts`.
  - `BulkRow` và `toPayloads` sống trong `lib/bulk-rows.ts` (thuần, không import React).
  - `ActionResult<T>` thêm `rowErrors?: Record<number, string>`.
  - `createTransactionsBulkAction(input: { rows: unknown[] }): Promise<ActionResult<{ created: number }>>`

- [ ] **Step 1: Test `lib/bulk-rows.ts`** — dòng trống bị bỏ; `indexMap` cho `[filled, blank, filled]` = `[0, 2]`; payload có `occurredAt` ISO, `receiptUrl/receiptPublicId` từ `receipt`, `walletId` của dòng.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3: Server action**
  - Zod `bulkCreateSchema = z.object({ rows: z.array(z.unknown()).min(1).max(50) })`.
  - Với từng phần tử: `transactionSchema.safeParse`; ép `type !== "transfer"`; gom `rowErrors[i]`.
  - Kiểm tra ví (`Wallet.find({ _id: {$in}, userId, isArchived: false })`), danh mục (`Category.find`, `kind === type`), `isOwnedReceipt` → lỗi vào `rowErrors[i]`.
  - Có lỗi → `{ success: false, error: \`Có ${n} dòng không hợp lệ\`, rowErrors }`.
  - `withMongoTransaction`: `Transaction.create` + `applyBalanceDelta(+1)` từng dòng. `revalidatePath` như `createTransactionAction`. `ok({ created })`.
  - Client ánh xạ `rowErrors` qua `indexMap` về dòng hiển thị.
- [ ] **Step 4: `TransactionBulkRow`** — props `{ row: BulkRow; error?: string; categories: CategoryClient[]; wallets: WalletClient[]; defaultDate: Date; onChange: (patch: Partial<BulkRow>) => void; onRemove: () => void; onEnterLast?: () => void; amountRef?: Ref<HTMLInputElement> }`. Bọc `div[data-paste-scope]`; `grid` trên `md+`, thẻ dọc dưới `md`. Dùng `nextCategoryState` + `useCategoryHints` cho từng dòng. Đổi loại → chạy `nextCategoryState` với `categoryKindMatches=false`.
  - `AmountInput` cần nhận `ref` (React 19: thêm prop `ref` vào props và chuyển xuống `Input`) — sửa `components/amount-input.tsx`.
- [ ] **Step 5: `TransactionBulkForm`** — header (ngày giờ chung, ví mặc định → cập nhật dòng có `!dateTouched` / `!walletTouched`), 3 dòng khởi tạo, "+ Thêm dòng", Enter ở Ghi chú dòng cuối → thêm dòng + focus số tiền, footer tổng (`formatVnd`), nút "Lưu N giao dịch" disabled khi `N === 0 || saving || rows.some(r => r.uploading)` hoặc đã đủ 50 dòng thì ẩn "+ Thêm dòng". Thành công → toast, `invalidateQueries()`, `rememberLastWallet(lastRow.walletId)`, `onDone()`.
- [ ] **Step 6: `TransactionDialog`** — khi `!transaction`: `Tabs` "Một giao dịch | Nhiều giao dịch" lưu `transaction-dialog-mode`; mode bulk → `DialogContent` `sm:max-w-5xl`.
- [ ] **Step 7:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 8: Thử tay** kịch bản 4–7 spec §5 và Review Focus #5.
- [ ] **Step 9: Commit** — `feat(transactions): bulk add table`
