# Spec D — Xoá sổ tiết kiệm

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Thứ tự triển khai:** 1/4 (D → A → B → C)

## 1. Mục tiêu

Cho phép người dùng xoá một sổ tiết kiệm (đang hoạt động hoặc đã tất toán), ví dụ khi tạo nhầm. Sau khi xoá, dữ liệu phải ở trạng thái **như thể sổ chưa từng tồn tại**.

## 2. Bối cảnh hiện tại

- Mỗi `SavingsAccount` gắn 1–1 với một `Wallet` loại `savings` (`walletId`, unique).
- Tạo sổ / gửi thêm → giao dịch `transfer` từ ví nguồn → ví tiết kiệm.
- Rút tiền → `transfer` từ ví tiết kiệm → ví đích.
- Tất toán → giao dịch `income` (lãi) vào ví tiết kiệm + `transfer` từ ví tiết kiệm → ví đích; sổ chuyển `status: "closed"`.
- Số dư ví được duy trì bằng `applyBalanceDelta` trong `withMongoTransaction` (`lib/balance.ts`).

## 3. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Phạm vi xoá | Xoá sổ + ví tiết kiệm + **mọi** giao dịch liên quan, hoàn tác số dư các ví khác |
| Áp dụng cho | Cả sổ `active` và `closed` |
| Số dư âm sau hoàn tác | **Cho phép**, không chặn (nhất quán với xoá giao dịch hiện tại) |
| Xác nhận | Hiển thị số giao dịch sẽ bị xoá trước khi xác nhận |

## 4. Thiết kế

### 4.1 Server — `actions/savings.ts`

**`previewDeleteSavingsAction(id: string)`**
1. `requireUserId()`; tìm `SavingsAccount` theo `{ _id: id, userId }` → không có: `fail("Không tìm thấy sổ tiết kiệm")`.
2. Đếm `Transaction` của user có `walletId | fromWalletId | toWalletId` = `account.walletId`.
3. Trả `ok({ transactionCount })`.

**`deleteSavingsAccountAction(id: string)`**
1. Validate `id` (chuỗi ObjectId hợp lệ) → sai: `fail("Dữ liệu không hợp lệ")`.
2. `requireUserId()`; tìm sổ theo `{ _id, userId }` → không có: `fail("Không tìm thấy sổ tiết kiệm")`.
3. Trong `withMongoTransaction(session)`:
   - Tìm mọi giao dịch liên quan (điều kiện như preview), có `session`.
   - Với từng giao dịch: `applyBalanceDelta(session, userId, tx, -1)` rồi `deleteOne({ session })`.
   - `Wallet.deleteOne({ _id: account.walletId, userId }, { session })`.
   - `SavingsAccount.deleteOne({ _id, userId }, { session })`.
4. Lỗi trong transaction → rollback, `console.error`, `fail("Không xoá được sổ tiết kiệm")`.
5. Thành công → `revalidateSavings()` + `revalidatePath` cho `/`, `/transactions`, `/wallets`, `/reports`, `/budgets`; trả `ok({ deletedTransactions })`.

Ghi chú: hoàn tác ví tiết kiệm trước khi xoá là thừa nhưng vô hại; giữ cách gọi `applyBalanceDelta` thống nhất cho mọi giao dịch để không phải xử lý riêng từng loại.

### 4.2 Client — `components/savings/savings-manager.tsx`

- Mỗi thẻ sổ thêm nút **Xoá** (icon `Trash2`, variant destructive/ghost), có cho cả sổ đang hoạt động và đã tất toán.
- Bấm Xoá → gọi `previewDeleteSavingsAction(id)` → mở `ConfirmDialog` với nội dung:
  > Xoá sổ "**{name}**" sẽ xoá **{N}** giao dịch liên quan và hoàn lại số dư cho các ví. Không thể hoàn tác.
- Xác nhận → `deleteSavingsAccountAction(id)`; trong lúc chờ nút ở trạng thái loading.
- Thành công: `toast.success("Đã xoá sổ tiết kiệm")`, `queryClient.invalidateQueries()`, `router.refresh()` (để tổng số dư trên `AppShell` — được nạp ở server layout — cập nhật).
- Thất bại: `toast.error(result.error)`.

## 5. Ngoài phạm vi

- Xoá mềm / thùng rác / khôi phục.
- Cảnh báo khi số dư ví về âm.

## 6. Kiểm tra

Repo chưa có test runner → `npx tsc --noEmit`, `npm run lint`, và thử tay:

1. Tạo sổ với tiền gửi ban đầu 10.000.000 từ ví A → xoá → số dư ví A trở về như trước khi tạo; ví tiết kiệm biến mất khỏi danh sách ví.
2. Tạo → gửi thêm → rút một phần về ví B → tất toán về ví C → xoá → số dư A, B, C khớp với trước khi tạo sổ.
3. Sau khi xoá: danh sách giao dịch, dashboard, báo cáo không còn giao dịch nào của sổ.
4. Số giao dịch trong hộp xác nhận khớp với số giao dịch thực tế bị xoá.
