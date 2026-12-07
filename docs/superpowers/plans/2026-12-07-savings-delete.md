# Xoá sổ tiết kiệm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép xoá sổ tiết kiệm (active hoặc closed), xoá ví tiết kiệm + mọi giao dịch liên quan và hoàn tác số dư các ví khác.

**Architecture:** Hai Server Action mới trong `actions/savings.ts` (preview đếm giao dịch, delete trong `withMongoTransaction` dùng `applyBalanceDelta(-1)`), và nút Xoá + `ConfirmDialog` trong `savings-manager.tsx`.

**Tech Stack:** Next.js 16 Server Actions, Mongoose 8 transactions, TanStack Query 5, shadcn `AlertDialog` (qua `components/confirm-dialog.tsx`).

**Spec:** `docs/superpowers/specs/2026-12-07-savings-delete-design.md`

## Global Constraints

- Mọi text UI / lỗi bằng tiếng Việt, đúng chuỗi trong spec.
- Mọi query lọc theo `userId`; lấy user bằng `requireUserId()`.
- Trả kết quả qua `ok(...)` / `fail(...)` (`lib/session.ts`).
- Không chặn khi số dư ví về âm sau hoàn tác.
- Chưa có test runner trong plan này (Vitest được thêm ở plan Cloudinary); xác minh bằng `npx tsc --noEmit`, `npm run lint`, thử tay.

## Review Focus

- `id` không phải ObjectId hợp lệ (vd `"abc"`) → phải trả `fail("Dữ liệu không hợp lệ")`, không ném `CastError` làm vỡ action. (Task 1, Step 1 có guard.)
- Sổ của user khác → `fail("Không tìm thấy sổ tiết kiệm")`, không xoá gì.
- Bấm Xoá hai lần liên tiếp → lần 2 nhận "Không tìm thấy", không hoàn tác số dư hai lần. (Nút bị disable trong lúc chờ — Task 2.)
- Giao dịch `income` (lãi tất toán) có `walletId` = ví tiết kiệm cũng phải bị xoá — điều kiện `$or` phải gồm cả `walletId`.
- Tổng số dư trên header (`AppShell`, nạp từ server layout) phải cập nhật sau khi xoá → cần `router.refresh()`.

---

### Task 1: Server actions xoá sổ

**Files:**
- Modify: `actions/savings.ts` (thêm 2 action cuối file, thêm helper)

**Interfaces:**
- Produces:
  - `previewDeleteSavingsAction(id: string): Promise<{ success: true; data: { transactionCount: number } } | { success: false; error: string }>`
  - `deleteSavingsAccountAction(id: string): Promise<{ success: true; data: { deletedTransactions: number } } | { success: false; error: string }>`

- [ ] **Step 1: Thêm helper `findOwnedAccount(userId, id)` và `relatedTxFilter(userId, walletId)`**
  - `findOwnedAccount`: nếu `!mongoose.isValidObjectId(id)` → trả `null`; ngược lại `SavingsAccount.findOne({ _id: id, userId })`.
  - `relatedTxFilter` trả `{ userId, $or: [{ walletId }, { fromWalletId: walletId }, { toWalletId: walletId }] }`.

- [ ] **Step 2: Implement `previewDeleteSavingsAction(id)`**
  - `!mongoose.isValidObjectId(id)` → `fail("Dữ liệu không hợp lệ")`.
  - Không tìm thấy sổ → `fail("Không tìm thấy sổ tiết kiệm")`.
  - `Transaction.countDocuments(relatedTxFilter(...))` → `ok({ transactionCount })`.

- [ ] **Step 3: Implement `deleteSavingsAccountAction(id)`**
  - Validate + tìm sổ như Step 2.
  - Trong `try { await withMongoTransaction(async (session) => { ... }) }`:
    - `Transaction.find(relatedTxFilter(...)).session(session)`.
    - Với từng tx: `applyBalanceDelta(session, userId, { type, amount, walletId, fromWalletId, toWalletId (String hoá hoặc null) }, -1)` rồi `tx.deleteOne({ session })` — cùng cách `deleteTransactionsAction` trong `actions/transactions.ts`.
    - `Wallet.deleteOne({ _id: account.walletId, userId }, { session })`.
    - `SavingsAccount.deleteOne({ _id: account._id, userId }, { session })`.
  - `catch` → `console.error(error)`; `fail("Không xoá được sổ tiết kiệm")`.
  - Thành công → `revalidateSavings()` + `revalidatePath("/reports")` + `revalidatePath("/budgets")`; `ok({ deletedTransactions })`.

- [ ] **Step 4: Kiểm tra type & lint**

  Run: `npx tsc --noEmit && npm run lint`
  Expected: không lỗi.

- [ ] **Step 5: Commit**

  ```bash
  git add actions/savings.ts
  git commit -m "feat(savings): add delete savings account actions"
  ```

### Task 2: Nút Xoá + xác nhận trong danh sách sổ

**Files:**
- Modify: `components/savings/savings-manager.tsx`

**Interfaces:**
- Consumes: `previewDeleteSavingsAction`, `deleteSavingsAccountAction` (Task 1); `ConfirmDialog` props `{ open, title, description, confirmLabel?, destructive?, onConfirm, onOpenChange }`.

- [ ] **Step 1: State & handlers**
  - State: `deleteTarget: { account: SavingsAccountClient; count: number } | null`, `deletingId: string | null`.
  - `requestDelete(account)`: set `deletingId`; gọi preview; lỗi → `toast.error`; OK → set `deleteTarget`; finally clear `deletingId`.
  - `confirmDelete()`: set `deletingId`; gọi delete; lỗi → `toast.error(result.error)`; OK → `toast.success("Đã xoá sổ tiết kiệm")`, `await queryClient.invalidateQueries()`, `router.refresh()`; luôn đóng dialog, clear `deletingId`.

- [ ] **Step 2: Nút Xoá trên mỗi thẻ**
  - Trong `CardContent`, hàng nút hiển thị cho **mọi** trạng thái: giữ 3 nút cũ khi `active`, thêm `<Button size="sm" variant="ghost" className="text-destructive ml-auto">` icon `Trash2` + "Xoá"; `disabled={deletingId === account.id}`.

- [ ] **Step 3: `ConfirmDialog`**
  - `title="Xoá sổ tiết kiệm"`, `confirmLabel="Xoá"`, `destructive`.
  - `description`: `` `Xoá sổ "${name}" sẽ xoá ${count} giao dịch liên quan và hoàn lại số dư cho các ví. Không thể hoàn tác.` ``

- [ ] **Step 4: Kiểm tra type & lint**

  Run: `npx tsc --noEmit && npm run lint` → không lỗi.

- [ ] **Step 5: Thử tay (`npm run dev`)** — 4 kịch bản trong spec §6:
  1. Tạo sổ gửi 10.000.000 từ ví A → xoá → ví A về số dư cũ, ví tiết kiệm biến mất.
  2. Tạo → gửi thêm → rút về B → tất toán về C → xoá → A, B, C khớp trước khi tạo.
  3. Danh sách giao dịch / dashboard / báo cáo không còn giao dịch của sổ; tổng trên header cập nhật.
  4. Số giao dịch trong hộp xác nhận = số thực tế bị xoá.

- [ ] **Step 6: Commit**

  ```bash
  git add components/savings/savings-manager.tsx
  git commit -m "feat(savings): delete button with confirmation"
  ```
