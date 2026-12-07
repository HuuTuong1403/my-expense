# Spec B — Nhập giao dịch nhanh

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Thứ tự triển khai:** 3/4 (D → A → B → C)
- **Phụ thuộc:** Spec A (`ImageUpload` với `pasteScope="container"` và `size="compact"`)

## 1. Mục tiêu

Giảm thời gian ghi chép thu chi hằng ngày:

1. **Thêm nhiều giao dịch cùng lúc** trong một bảng.
2. **Chọn sẵn ví** theo ví hiện tại.
3. **Tự chọn danh mục theo số tiền** dựa trên lịch sử (vd: 25.000 → Cafe).
4. **Nhập phép tính** trong ô số tiền (vd: `45k+15k`).

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Kiểu thêm nhiều | **Bảng nhiều dòng** trong dialog, lưu một lần |
| Cột của bảng | Loại (Chi/Thu) **theo từng dòng**, **ảnh mỗi dòng**; không hỗ trợ Chuyển khoản |
| Nguồn gợi ý danh mục | **Tự học từ lịch sử** 90 ngày, ≥ 2 lần |
| Cú pháp ô số tiền | `+ - * / ( )` và hậu tố `k`, `m` |
| Bàn phím mobile ô số tiền | Chấp nhận `inputMode="text"` |
| Test | Thêm **Vitest** cho các hàm thuần trong `lib/` |

## 3. Thiết kế

### 3.1 Ô số tiền hiểu phép tính

**`lib/amount-expression.ts`** — `evaluateAmount(text: string): number | null`

- Parser recursive descent, **không dùng `eval`/`Function`**.
- Ngữ pháp:
  ```
  expr   := term (("+" | "-") term)*
  term   := factor (("*" | "/" | "x" | "×" | "÷") factor)*
  factor := ("-")? (number suffix? | "(" expr ")")
  suffix := "k" | "K" | "m" | "M"
  ```
- Số: dấu `.` hoặc `,` theo sau **đúng 3 chữ số** (và không còn chữ số liền sau) là phân cách hàng nghìn (`25.000`, `1,200,000`); trường hợp khác là dấu thập phân (`1.5m`, `2,5k`).
- Khoảng trắng được bỏ qua.
- Kết quả: làm tròn `Math.round`; trả `null` khi biểu thức sai cú pháp, chia cho 0, không hữu hạn, hoặc ≤ 0.
- `isPlainNumber(text)` — `true` nếu chuỗi chỉ gồm chữ số và dấu phân cách (dùng để quyết định hiển thị).

**`components/amount-input.tsx`** (giữ interface `value: number | ""`, `onChange`, `onBlur`, `placeholder`, `className`)

- State nội bộ `text`. Đồng bộ `text` từ `value` khi `value` đổi từ bên ngoài và ô không focus.
- Khi gõ:
  - Chuỗi là số thuần → định dạng nhóm nghìn như hiện tại, `onChange(number)` ngay.
  - Chuỗi là biểu thức → giữ nguyên text; hiển thị xem trước `= 60.000` (chữ nhỏ, màu muted, căn phải trong ô); `onChange(kết quả)` nếu hợp lệ, `onChange("")` nếu không. Biểu thức không hợp lệ → `aria-invalid` (viền đỏ).
- Enter hoặc blur → nếu hợp lệ thì thay `text` bằng số đã định dạng.
- `inputMode="text"`, `autoComplete="off"`.
- Tất cả nơi đang dùng `AmountInput` (ví, tiết kiệm, ngân sách, giao dịch) tự có tính năng.

### 3.2 Chọn sẵn ví

**`components/transactions/use-default-wallet.ts`** — `useDefaultWallet(wallets): string`

Thứ tự ưu tiên khi **tạo mới**:
1. `selectedWalletId` từ `SelectedWalletContext` nếu khác `""` và có trong `wallets`.
2. `localStorage["last-transaction-wallet-id"]` nếu còn trong `wallets`.
3. `wallets[0]?.id ?? ""`.

- Áp dụng cho: ví ở form đơn (thu/chi), **ví nguồn** của chuyển khoản, ví mặc định của bảng.
- Sau khi lưu thành công (đơn hoặc bảng): ghi ví vừa dùng (ví của dòng cuối / ví nguồn) vào `last-transaction-wallet-id`.
- Khi **sửa** giao dịch: giữ ví của giao dịch.

### 3.3 Gợi ý danh mục theo số tiền

**Server — `getAmountCategoryHintsAction()`** (`actions/transactions.ts`)

- Aggregate trên `Transaction` của user: `type ∈ {income, expense}`, `categoryId != null`, `occurredAt ≥ now − 90 ngày`.
- `$group` theo `(type, amount, categoryId)` đếm số lần → giữ nhóm có `count ≥ 2` → với mỗi `(type, amount)` lấy `categoryId` có `count` lớn nhất (hoà → lần dùng gần nhất).
- Chỉ trả danh mục còn tồn tại của user.
- Kết quả: `ok({ expense: Record<string, string>, income: Record<string, string> })` (key là amount dạng chuỗi).

**Client — `components/transactions/use-category-hint.ts`**

- `useQuery({ queryKey: ["amount-category-hints"], queryFn, staleTime: 5 phút })`.
- `useCategoryHint({ type, amount, categoryId, categorySource, setCategory })`:
  - `categorySource: "user" | "auto" | null`.
  - Khi `amount` hoặc `type` đổi: tra map; nếu có gợi ý **và** `categorySource !== "user"` → `setCategory(hint, "auto")`; nếu không có gợi ý và `categorySource === "auto"` → xoá danh mục.
  - Người dùng tự chọn danh mục → `categorySource = "user"`.
- UI: danh mục có nguồn `auto` hiển thị icon `Sparkles` nhỏ cạnh tên, tooltip "Tự chọn theo số tiền".
- Invalidate `["amount-category-hints"]` sau khi tạo / sửa / xoá giao dịch (đã nằm trong `queryClient.invalidateQueries()` hiện có).

### 3.4 Thêm nhiều giao dịch (chế độ bảng)

**Cấu trúc file**

| File | Vai trò |
|---|---|
| `transaction-dialog.tsx` | Khung `Dialog`, công tắc chế độ, chuyển giữa 2 form |
| `transaction-single-form.tsx` | Form một giao dịch (tách từ dialog hiện tại) |
| `transaction-bulk-form.tsx` | Bảng nhiều dòng, header chung, footer tổng, lưu |
| `transaction-bulk-row.tsx` | Một dòng (bảng trên desktop, thẻ trên mobile) |
| `use-default-wallet.ts`, `use-category-hint.ts` | Hook dùng chung |

**Công tắc chế độ**
- `Tabs` nhỏ "Một giao dịch | Nhiều giao dịch" ở đầu dialog, chỉ hiện khi **tạo mới**. Chế độ lần trước lưu ở `localStorage["transaction-dialog-mode"]`.
- Chế độ bảng mở dialog rộng hơn (`sm:max-w-5xl`).

**Header bảng**
- **Ngày giờ chung** (`DatePicker` + `TimeInput`) — mặc định bây giờ.
- **Ví mặc định** — mặc định từ `useDefaultWallet`.
- Đổi header → cập nhật các dòng **chưa bị người dùng sửa riêng** trường đó.

**Một dòng (`BulkRow`)**

```ts
interface BulkRow {
  key: string;               // id tạm phía client
  type: "expense" | "income";
  amount: number | "";
  categoryId: string;
  categorySource: "user" | "auto" | null;
  walletId: string;
  walletTouched: boolean;
  occurredAt: Date;
  dateTouched: boolean;
  note: string;
  receipt: { url: string; publicId: string } | null;
  uploading: boolean;
}
```

Cột: Loại (toggle Chi/Thu) · Số tiền (`AmountInput`) · Danh mục (`CategoryTreeSelect` lọc theo loại + ✨) · Ví (`Select`) · Ghi chú (`Input`) · Ngày (nút nhỏ mở `DatePicker`, hiện "Hôm nay"/`dd/MM` khi khác ngày chung) · Ảnh (`ImageUpload size="compact" pasteScope="container"`) · Xoá dòng (✕).

- Mỗi dòng bọc trong phần tử có `data-paste-scope` → dán ảnh vào dòng đang focus.
- Đổi loại → xoá danh mục nếu không cùng loại, chạy lại gợi ý.
- Bắt đầu với **3 dòng trống**. Nút "+ Thêm dòng". Enter ở ô Ghi chú của dòng cuối → thêm dòng mới, focus ô Số tiền của dòng đó.
- Trên màn hình `< md`: mỗi dòng hiển thị thành thẻ xếp dọc.

**Footer**
- "N dòng hợp lệ · Chi: X · Thu: Y" và nút **Lưu N giao dịch**.
- Dòng "trống" (không có số tiền, danh mục, ghi chú, ảnh) bị bỏ qua.
- Disabled khi N = 0, đang lưu, hoặc còn dòng đang upload ảnh.

**Server — `createTransactionsBulkAction(input)`** (`actions/transactions.ts`)

- Zod: `z.object({ rows: z.array(transactionSchema).min(1).max(50) })`; với mỗi dòng ép `type ∈ {income, expense}`.
- Validate từng dòng riêng để gom lỗi theo chỉ số: trả `{ success: false, error: "Có N dòng không hợp lệ", rowErrors: Record<number, string> }`.
- Kiểm tra ví và danh mục thuộc user; danh mục cùng loại với dòng; ảnh `isOwnedReceipt` (Spec A).
- Ghi **tất cả hoặc không gì** trong một `withMongoTransaction`: `Transaction.create` + `applyBalanceDelta(+1)` cho từng dòng.
- `revalidatePath` giống `createTransactionAction`; trả `ok({ created: n })`.
- Mở rộng kiểu `ActionResult` (`types/index.ts`) thêm `rowErrors?: Record<number, string>`.

**Client khi lưu**
- Lỗi có `rowErrors` → tô đỏ các dòng tương ứng, hiện thông báo lỗi dưới dòng; `toast.error(error)`.
- Thành công → `toast.success("Đã thêm N giao dịch")`, `invalidateQueries()`, ghi `last-transaction-wallet-id`, đóng dialog.

### 3.5 Vitest

- Thêm devDependency `vitest`; script `"test": "vitest run"`; `vitest.config.ts` với alias `@` → gốc repo, môi trường `node`.
- Phạm vi test: `lib/amount-expression.ts`, `lib/receipt-image.ts` (Spec A).
- Cập nhật mục "Lệnh thường dùng" trong `CLAUDE.md`.

## 4. Ngoài phạm vi

- Chuyển khoản trong bảng.
- Quy tắc danh mục do người dùng tự đặt.
- Gợi ý theo ghi chú / khoảng số tiền gần đúng.
- Dán dữ liệu từ Excel vào bảng.

## 5. Kiểm tra

**Unit test (Vitest) — `evaluateAmount`:**

| Input | Kết quả |
|---|---|
| `25000` | 25000 |
| `25.000` | 25000 |
| `1,200,000` | 1200000 |
| `45k+15k` | 60000 |
| `120k/3` | 40000 |
| `1.5m` | 1500000 |
| `2,5k` | 2500 |
| `(10+5)*2k` | 30000 |
| `10k x 3` | 30000 |
| `100k-100k` | null (≤ 0) |
| `1/0` | null |
| `abc`, `5++`, `(1` | null |

**Thử tay:**
1. Chọn ví "Momo" trên header → mở Thêm giao dịch → ví đã chọn sẵn Momo; để "Tất cả ví" → chọn ví dùng lần trước.
2. Có ≥ 2 giao dịch Cafe 25.000 trong 90 ngày → nhập 25.000 → tự chọn Cafe kèm ✨; tự chọn lại "Ăn sáng" rồi sửa số tiền → không bị ghi đè.
3. Nhập `45k+15k` → thấy `= 60.000`, blur → ô hiển thị `60.000`.
4. Bảng: 5 dòng trộn Chi/Thu, khác ví, 1 dòng khác ngày → lưu → đủ 5 giao dịch, số dư các ví đúng.
5. Một dòng thiếu danh mục → không dòng nào được lưu, dòng đó bị tô đỏ.
6. Focus dòng 2 → Ctrl+V ảnh → ảnh vào dòng 2, không vào dòng khác.
7. Mobile: bảng hiển thị dạng thẻ, thao tác được.
