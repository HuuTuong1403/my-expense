# Lọc nhiều danh mục & sửa hàng loạt — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bộ lọc giao dịch chọn được nhiều danh mục (kèm con), và sửa hàng loạt Danh mục / Ngày / Ghi chú cho các dòng đã tick.

**Architecture:** Logic cây chọn thuần ở `lib/category-selection.ts` + component `CategoryMultiSelect`. Filter `categoryId` → `categoryIds[]` xuyên suốt schema, `buildListFilter`, calendar, export. Sửa hàng loạt: `bulkUpdateTransactionsAction` + dialog có công tắc từng trường; ngày đặt theo giờ VN qua helper mới `setVnDatePart`.

**Tech Stack:** Next.js 16, TanStack Query 5, shadcn (Popover, Command, Checkbox, Switch, Tabs), Zod 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-transaction-list-multi-filter-bulk-edit-design.md`

**Phụ thuộc:** Vitest (plan Cloudinary).

## Global Constraints

- `categoryIds` tối đa **100** phần tử; `ids` sửa hàng loạt tối đa **500**.
- Ghi chú nối thêm dùng `" · "`, cắt tối đa **1000** ký tự.
- Múi giờ VN = UTC+7; giữ giờ/phút/giây theo giờ VN khi đổi ngày.
- Chuỗi: "Tất cả danh mục", "Bỏ chọn tất cả", "Sửa ({N})", "Chỉ đổi danh mục khi các giao dịch cùng là Chi hoặc cùng là Thu", "Giữ nguyên giờ của từng giao dịch", "Đã cập nhật N giao dịch", "Có giao dịch không tồn tại", "Danh mục không hợp lệ", "Chưa chọn trường cần sửa".
- Chọn danh mục cha trong lọc ⇒ bao gồm con.

## Review Focus

- Giao dịch lúc 23:30 hoặc 00:15 giờ VN đổi ngày → không lệch sang ngày kề. (Test `setVnDatePart` Task 3.)
- Danh mục cha không có con nào → tick cha chỉ thêm cha, không ở trạng thái indeterminate. (Test Task 1.)
- URL export có `categoryIds` rỗng (`categoryIds=`) → coi như không lọc, không trả 0 kết quả. (Task 2, Step 3.)
- Chọn dòng rồi cuộn tải thêm trang / đổi bộ lọc → dialog sửa chỉ nhận các dòng đã chọn còn trong `items`; server vẫn kiểm tra `ids` thuộc user. (Task 4, Step 1.)
- Ghi chú *Nối thêm* trên giao dịch chưa có ghi chú → chỉ là text mới, không có `" · "` đầu. (Test `applyNoteEdit` Task 3.)

---

### Task 1: Logic chọn cây + `CategoryMultiSelect`

**Files:**
- Create: `lib/category-selection.ts`, `lib/category-selection.test.ts`, `components/category-multi-select.tsx`

**Interfaces:**
- Produces:
  - `type CategoryNode = { id: string; name: string; parentId: string | null }`
  - `toggleCategory(categories: CategoryNode[], selected: string[], id: string): string[]` — toggle cha kéo theo mọi con; toggle con, nếu đủ con thì thêm cha, thiếu thì bỏ cha.
  - `checkState(categories: CategoryNode[], selected: string[], id: string): boolean | "indeterminate"`
  - `triggerLabel(categories: CategoryNode[], selected: string[], placeholder: string): string` — đếm theo id được chọn, nhưng nếu cha được chọn thì không đếm các con của nó.
  - `CategoryMultiSelect({ categories: CategoryClient[]; value: string[]; onChange: (v: string[]) => void; placeholder?: string })`

- [ ] **Step 1: Test** (cây: `food`{`cafe`,`lunch`}, `salary`{}, `fun`{}; trong fixture `name === id`)
  ```ts
  toggleCategory(c, [], "food") → ["food","cafe","lunch"] (thứ tự bất kỳ)
  toggleCategory(c, ["food","cafe","lunch"], "cafe") → ["lunch"]
  checkState(c, ["lunch"], "food") === "indeterminate"
  toggleCategory(c, ["lunch"], "cafe") → chứa "food","cafe","lunch"
  toggleCategory(c, [], "salary") → ["salary"]; checkState(c, ["salary"], "salary") === true
  triggerLabel(c, [], "Tất cả danh mục") === "Tất cả danh mục"
  triggerLabel(c, ["cafe"], …) === "cafe"
  triggerLabel(c, ["food","cafe","lunch"], …) === "food"
  triggerLabel(c, ["cafe","salary"], …) === "cafe, salary"
  triggerLabel(c, ["cafe","salary","fun","lunch"], …) === "cafe, salary +2"
  ```
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Component: dựa trên `components/category-tree-select.tsx` (Popover + Command + `CommandInput`), nhóm "Chi tiêu"/"Thu nhập", con thụt lề, `Checkbox checked={checkState(...)}`; `CommandItem onSelect` → `onChange(toggleCategory(...))` (không đóng popover); `CommandItem` "Bỏ chọn tất cả" khi `value.length > 0`.
- [ ] **Step 4:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 5: Commit** — `feat(categories): multi-select tree component`

### Task 2: Filter `categoryIds[]` xuyên suốt

**Files:**
- Modify: `lib/validations/transaction.ts`, `lib/transaction-query.ts`, `actions/transactions.ts`, `components/transactions/transaction-filters.tsx`, `components/transactions/transaction-list.tsx`, `components/transactions/transaction-calendar.tsx`, `components/transactions/transaction-calendar-inner.tsx`, `app/api/export/transactions/route.ts`

**Interfaces:**
- Consumes: `CategoryMultiSelect` (Task 1).
- Produces: `TransactionFilterState.categoryIds: string[]`; `buildListFilter(userId, { ...; categoryIds?: string[] })`; prop `categoryIds: string[]` cho `TransactionCalendar`.

- [ ] **Step 1:** Zod: thay `categoryId` bằng `categoryIds: z.array(z.string().min(1)).max(100).optional()` trong `transactionListSchema`, `calendarStatsSchema` (và `transactionIdsByDaySchema` kế thừa).
- [ ] **Step 2:** `buildListFilter`: nếu `categoryIds?.length` → `Category.find({ userId, parentId: { $in: categoryIds } }).select("_id")` → `filter.categoryId = { $in: unique([...categoryIds, ...childIds]) }`. Sửa `getCalendarStatsAction` truyền `categoryIds`. Đoạn chuyển `$in` sang ObjectId (khoảng dòng 102 `actions/transactions.ts`) giữ nguyên.
- [ ] **Step 3:** Export route: `categoryIds = (searchParams.get("categoryIds") ?? "").split(",").filter(Boolean)`; rỗng → `undefined`.
- [ ] **Step 4:** UI: `DEFAULT_FILTER.categoryIds = []`; `TransactionFilters` dùng `CategoryMultiSelect`; `exportUrl` set `categoryIds` = `join(",")` chỉ khi không rỗng; calendar nhận `categoryIds` (queryKey dùng mảng).
- [ ] **Step 5:** `npx tsc --noEmit && npm run lint` → không lỗi (grep `categoryId:` trong các file filter để chắc không còn sót).
- [ ] **Step 6: Thử tay** kịch bản 1–2 spec §6 + Review Focus #3.
- [ ] **Step 7: Commit** — `feat(transactions): filter by multiple categories`

### Task 3: Helper thuần cho sửa hàng loạt + server action

**Files:**
- Modify: `lib/date-range.ts`, `lib/validations/transaction.ts`, `actions/transactions.ts`
- Create: `lib/date-range.test.ts`, `lib/bulk-edit.ts`, `lib/bulk-edit.test.ts`

**Interfaces:**
- Produces:
  - `setVnDatePart(value: Date, dateKey: string): Date` (`lib/date-range.ts`)
  - `applyNoteEdit(existing: string, edit: { mode: "replace" | "append"; text: string }): string` (`lib/bulk-edit.ts`)
  - `bulkUpdateSchema` (đúng như spec §4.2)
  - `bulkUpdateTransactionsAction(input: unknown): Promise<ActionResult<{ updated: number }>>`

- [ ] **Step 1: Test**
  ```ts
  // 2026-03-10 23:30 VN = 2026-03-10T16:30:00Z
  setVnDatePart(new Date("2026-03-10T16:30:00Z"), "2026-04-01").toISOString() === "2026-04-01T16:30:00.000Z"
  // 2026-03-10 00:15 VN = 2026-03-09T17:15:00Z
  setVnDatePart(new Date("2026-03-09T17:15:00Z"), "2026-04-01").toISOString() === "2026-03-31T17:15:00.000Z"
  applyNoteEdit("ăn trưa", { mode: "append", text: "công tác" }) === "ăn trưa · công tác"
  applyNoteEdit("", { mode: "append", text: "công tác" }) === "công tác"
  applyNoteEdit("cũ", { mode: "replace", text: "" }) === ""
  applyNoteEdit("a".repeat(999), { mode: "append", text: "xyz" }).length === 1000
  ```
- [ ] **Step 2:** FAIL → implement (`setVnDatePart`: lấy giờ/phút/giây/ms theo VN bằng offset +7h, ghép với `dateKey`, trừ 7h) → PASS.
- [ ] **Step 3: Action** theo spec §4.2 bước 1–5; mỗi giao dịch `save({ session })` trong `withMongoTransaction`; `revalidatePath` `/`, `/transactions`, `/budgets`, `/reports`.
- [ ] **Step 4:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 5: Commit** — `feat(transactions): bulk update action`

### Task 4: Dialog sửa hàng loạt

**Files:**
- Create: `components/transactions/transaction-bulk-edit-dialog.tsx`
- Modify: `components/transactions/transaction-list.tsx`

**Interfaces:**
- Consumes: `bulkUpdateTransactionsAction` (Task 3).
- Produces: `TransactionBulkEditDialog({ open: boolean; onOpenChange: (o: boolean) => void; transactions: TransactionClient[]; onDone: () => void })`

- [ ] **Step 1:** `transaction-list.tsx`: nút `Pencil` "Sửa ({N})" cạnh nút Xoá khi `selected.length > 0`; `transactions = items.filter(i => selected.includes(i.id))`; `onDone` → `setSelected([])`.
- [ ] **Step 2:** Dialog: tóm tắt loại; 3 khối có `Switch`:
  - Danh mục: `sameKind = mọi tx cùng expense hoặc cùng income`; `!sameKind` → switch disabled + câu giải thích; `CategoryTreeSelect` lọc `kind`.
  - Ngày: `DatePicker` + dòng phụ "Giữ nguyên giờ của từng giao dịch"; gửi `format(date, "yyyy-MM-dd")`.
  - Ghi chú: `Tabs` *Thay thế* / *Nối thêm* + `Textarea`.
  - "Áp dụng" disabled theo spec §4.2; thành công → toast "Đã cập nhật N giao dịch", `invalidateQueries()`, `onDone()`, đóng.
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 4: Thử tay** kịch bản 3–6 spec §6 + Review Focus #4.
- [ ] **Step 5: Commit** — `feat(transactions): bulk edit dialog`
