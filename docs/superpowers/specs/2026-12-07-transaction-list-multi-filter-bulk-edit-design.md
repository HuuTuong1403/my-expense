# Spec C — Danh sách giao dịch: lọc nhiều danh mục & sửa hàng loạt

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Thứ tự triển khai:** 4/4 (D → A → B → C)

## 1. Mục tiêu

1. Lọc danh sách giao dịch theo **nhiều danh mục** cùng lúc.
2. **Sửa hàng loạt** các giao dịch đã tick chọn.

## 2. Bối cảnh hiện tại

- `TransactionFilters` dùng `CategoryTreeSelect` chọn **một** danh mục (`categoryId: string`).
- `buildListFilter` (`lib/transaction-query.ts`) mở rộng danh mục đã chọn thêm các danh mục con trực tiếp rồi lọc `$in`.
- `categoryId` xuất hiện trong `transactionListSchema`, `transactionIdsByDaySchema`, `calendarStatsSchema`, và route export `app/api/export/transactions/route.ts`.
- `TransactionList` đã có tick chọn (`selected: string[]`) và chỉ hỗ trợ **xoá** hàng loạt.

## 3. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Trường sửa hàng loạt | **Danh mục, Ngày, Ghi chú** (không sửa Ví, Số tiền, Loại) |
| Danh mục khi chọn trộn loại | Khoá trường danh mục |
| Ngày | Đặt cùng ngày, **giữ giờ** từng giao dịch |
| Ghi chú | *Thay thế* hoặc *Nối thêm* (ngăn cách `" · "`) |
| Chọn danh mục cha trong bộ lọc | Bao gồm danh mục con (giữ hành vi cũ) |

## 4. Thiết kế

### 4.1 Lọc nhiều danh mục

**Component — `components/category-multi-select.tsx`**

```ts
interface CategoryMultiSelectProps {
  categories: CategoryClient[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string; // mặc định "Tất cả danh mục"
}
```

- Giao diện như `CategoryTreeSelect`: `Popover` + `Command` có ô tìm kiếm; nhóm **Chi tiêu** / **Thu nhập**; danh mục con thụt lề dưới cha.
- Mỗi mục có `Checkbox`. Popover **không đóng** khi tick.
- Tick cha → thêm cha + mọi con; bỏ tick cha → bỏ cha + mọi con. Tick/bỏ con → cha hiển thị trạng thái `indeterminate` khi chỉ một phần con được chọn; cha tự được tick khi đủ mọi con.
- Giá trị lưu trong `value` là danh sách id đã tick (cả cha lẫn con).
- Nút trigger: rỗng → placeholder; 1 → tên; 2 → "A, B"; > 2 → "A, B +N".
- Cuối danh sách: nút **Bỏ chọn tất cả** (khi `value.length > 0`).
- Logic tính trạng thái cây (toggle, indeterminate, nhãn trigger) tách vào `lib/category-selection.ts` để unit test.

**Filter state & schema**

- `TransactionFilterState.categoryId: string` → `categoryIds: string[]` (mặc định `[]`).
- `lib/validations/transaction.ts`: trong `transactionListSchema`, `transactionIdsByDaySchema`, `calendarStatsSchema` thay `categoryId` bằng `categoryIds: z.array(z.string().min(1)).max(100).optional()`.
- `buildListFilter`: nhận `categoryIds?: string[]`; nếu không rỗng → truy vấn con của các id đó (`parentId: { $in }`), hợp nhất, bỏ trùng, lọc `categoryId: { $in }`. Nơi khác đang gọi `buildListFilter` (list, totals, calendar stats, ids-by-day trong `actions/transactions.ts`, và export) cập nhật theo. Đoạn chuyển `filter.categoryId.$in` sang ObjectId cho aggregate (`getCalendarStatsAction`/totals) giữ nguyên vì vẫn nhận dạng `{ $in }`.
- `TransactionFilters` thay `CategoryTreeSelect` bằng `CategoryMultiSelect`.

**Export Excel**

- `transaction-list.tsx` tạo URL export với `categoryIds=a,b,c`.
- `app/api/export/transactions/route.ts` đọc `categoryIds` (tách dấu phẩy, bỏ phần tử rỗng).

### 4.2 Sửa hàng loạt

**UI**

- Thanh hành động khi có dòng được tick: thêm nút **Sửa ({N})** (icon `Pencil`) cạnh nút Xoá.
- `components/transactions/transaction-bulk-edit-dialog.tsx`, props: `open`, `onOpenChange`, `transactions: TransactionClient[]` (các dòng đã chọn, lấy từ `items` đang hiển thị), `onDone()`.
- Đầu dialog: "Sửa {N} giao dịch ({a} chi, {b} thu, {c} chuyển khoản)" — chỉ liệt kê loại có mặt.
- Ba trường, mỗi trường có `Switch` bật/tắt; trường tắt bị mờ và không gửi lên:
  - **Danh mục** — `CategoryTreeSelect` lọc theo loại. Chỉ bật được khi mọi giao dịch cùng là `expense` hoặc cùng là `income`; ngược lại switch disabled kèm dòng chữ "Chỉ đổi danh mục khi các giao dịch cùng là Chi hoặc cùng là Thu".
  - **Ngày** — `DatePicker`; dòng phụ "Giữ nguyên giờ của từng giao dịch".
  - **Ghi chú** — `RadioGroup`/`Tabs` nhỏ *Thay thế* | *Nối thêm* + `Textarea`.
- Nút **Áp dụng** disabled khi không bật trường nào, hoặc trường đã bật còn trống (danh mục chưa chọn, ngày chưa chọn; ghi chú *Nối thêm* rỗng). Ghi chú *Thay thế* rỗng được phép (xoá ghi chú).
- Thành công: `toast.success("Đã cập nhật N giao dịch")`, `invalidateQueries()`, bỏ chọn tất cả, đóng dialog.

**Server — `bulkUpdateTransactionsAction(input)`** (`actions/transactions.ts`)

```ts
const bulkUpdateSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
  categoryId: z.string().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.object({
    mode: z.enum(["replace", "append"]),
    text: z.string().max(1000),
  }).optional(),
}).refine(v => v.categoryId || v.date || v.note, "Chưa chọn trường cần sửa");
```

1. `requireUserId()`; tải giao dịch `{ _id: { $in: ids }, userId }`. Số lượng khác `ids.length` → `fail("Có giao dịch không tồn tại")`.
2. Nếu có `categoryId`:
   - Mọi giao dịch phải cùng `type` ∈ {`expense`, `income`} → sai: `fail("Chỉ đổi danh mục khi các giao dịch cùng là Chi hoặc cùng là Thu")`.
   - Danh mục thuộc user và `kind` khớp loại → sai: `fail("Danh mục không hợp lệ")`.
3. Trong `withMongoTransaction`, với từng giao dịch:
   - `categoryId` → gán.
   - `date` → đặt phần ngày theo **múi giờ Việt Nam (UTC+7)**, giữ giờ/phút/giây theo giờ VN. Thêm helper thuần `setVnDatePart(value: Date, dateKey: string): Date` vào `lib/date-range.ts` (cùng quy ước với `toVnDateKey`) và unit test nó (giao dịch 23:30 và 00:15 giờ VN không bị lệch ngày).
   - `note` → `replace`: gán `text`; `append`: `existing ? existing + " · " + text : text`; cắt tối đa 1000 ký tự.
   - `save({ session })`.
4. Không trường nào ảnh hưởng số dư → không gọi `applyBalanceDelta`.
5. `revalidatePath` cho `/`, `/transactions`, `/budgets`, `/reports`; trả `ok({ updated: n })`.

## 5. Ngoài phạm vi

- Sửa hàng loạt Ví, Số tiền, Loại.
- Lưu bộ lọc yêu thích.
- Lọc theo nhiều ví.

## 6. Kiểm tra

`npx tsc --noEmit`, `npm run lint`, `npm test` (Vitest — có từ Spec B) cho `lib/category-selection.ts`:
- Tick cha → cha + mọi con; bỏ một con → cha `indeterminate`; tick lại con đó → cha đủ.
- Nhãn trigger cho 0 / 1 / 2 / 5 mục.

Thử tay:
1. Lọc 2 danh mục cha → giao dịch của các danh mục con cũng hiện; tổng thu/chi và lịch khớp.
2. Lọc nhiều danh mục → Xuất Excel → file chỉ chứa giao dịch của các danh mục đó.
3. Tick 5 giao dịch chi → Sửa → đổi danh mục → cả 5 đổi; ngân sách/báo cáo cập nhật.
4. Tick trộn chi + thu → switch Danh mục bị khoá.
5. Đổi ngày cho 3 giao dịch có giờ khác nhau → ngày đổi, giờ giữ nguyên; giao dịch gần nửa đêm không bị lệch ngày.
6. Nối thêm ghi chú "công tác" → ghi chú cũ giữ nguyên, thêm " · công tác"; giao dịch chưa có ghi chú chỉ nhận "công tác".
