# Lấy số tiền từ ảnh hoá đơn — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nút "Đọc hoá đơn" gửi mọi ảnh của giao dịch cho Claude Haiku 5.5, hiện kết quả theo từng hoá đơn để tick, rồi điền số tiền / ngày / ghi chú vào form (có Hoàn tác).

**Architecture:** Logic thuần ở `lib/receipt-ocr.ts` (schema, prompt, chuẩn hoá, cộng kết quả). Server action `extractReceiptsAction` giữ lượt nguyên tử trong `ReceiptOcrUsage` (30/ngày giờ VN), gọi `client.messages.parse` với `zodOutputFormat`, hoàn lượt khi lỗi API. UI: `ReceiptExtractButton` (nút + dialog kết quả) đặt vào prop `footer` mới của `ImageUpload`; hai form tự áp dụng kết quả.

**Tech Stack:** Next.js 16 Server Actions, `@anthropic-ai/sdk` (TypeScript), Mongoose 8, Zod 4, shadcn (Dialog, Checkbox), sonner, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-receipt-amount-extraction-design.md`

## Global Constraints

- Model **`claude-haiku-5-5`** (đúng chuỗi này, không thêm hậu tố ngày); không gửi `thinking` (mặc định adaptive), không `temperature`, không prefill, không `fallbacks`.
- `OCR_DAILY_LIMIT = 30` lượt/user/ngày theo **giờ VN** (`toVnDateKey`); 1 lần bấm = 1 lượt; tối đa 5 ảnh/lần.
- Ảnh gửi bằng URL `receiptDisplayUrl(receiptUrlFor(publicId))`; server không bao giờ dùng URL do client gửi.
- Lỗi API/mạng → hoàn lượt; `stop_reason === "refusal"` → giữ lượt.
- Chuỗi: "Đọc hoá đơn", "Đang đọc...", "Kết quả đọc hoá đơn", "Không đọc được số tiền", "Không rõ cửa hàng", "Ảnh {list} không phải hoá đơn", "Tổng: {vnd}", "Huỷ", "Điền vào giao dịch", "Đã điền {vnd} từ {n} hoá đơn", "Hoàn tác", "Không tìm thấy hoá đơn trong ảnh", "Chưa cấu hình đọc hoá đơn", "Không đọc được hoá đơn", "Không đọc được hoá đơn, thử lại", "Đã hết lượt đọc hoá đơn hôm nay", "Ảnh hoá đơn không hợp lệ".
- Test chạy bằng `npm test`; lint chỉ trên file đã sửa (không sửa tay `components/ui/*`).

## Review Focus

- Hai lần bấm đồng thời (hoặc 2 tab) khi đã dùng 29 lượt → chỉ một request gọi API; lần kia nhận "Đã hết lượt…". (Upsert có điều kiện + unique index, Task 2; test `isDuplicateKeyError` + xem code.)
- Claude trả chỉ số ảnh ngoài khoảng / một ảnh ở hai mục / `total` âm hoặc chuỗi → chuẩn hoá, không crash, không cộng trùng. (Test `normalizeExtraction` Task 1.)
- Hoá đơn lúc 23:30 giờ VN → `occurredAt` là 16:30Z cùng ngày, form hiện đúng ngày VN. (Test `vnLocalToIso` Task 1.)
- API lỗi mạng / 401 → lượt được hoàn; refusal → không điền gì, lượt bị tính. (Task 2, xem code.)
- Ô ghi chú đã có chữ không bị ghi đè; Hoàn tác trả lại cả số tiền, ngày, ghi chú **và danh mục** (danh mục có thể đã đổi theo gợi ý số tiền). (Task 3, thử tay.)

---

### Task 1: Logic thuần `lib/receipt-ocr.ts`

**Files:**
- Create: `lib/receipt-ocr.ts`, `lib/receipt-ocr.test.ts`

**Interfaces:**
- Produces:
  - `OCR_MODEL = "claude-haiku-5-5"`, `OCR_DAILY_LIMIT = 30`
  - `OcrOutputSchema` (Zod): `z.object({ receipts: z.array(z.object({ imageIndexes: z.array(z.number().int()), total: z.number().nullable(), date: z.string().nullable(), merchant: z.string().nullable() })) })`; `type OcrOutput = z.infer<typeof OcrOutputSchema>`
  - `extractReceiptsInputSchema`: `z.object({ publicIds: z.array(z.string().min(1)).min(1).max(RECEIPT_MAX_COUNT) })` + refine không trùng → `"Ảnh hoá đơn không hợp lệ"`
  - `interface ExtractedReceipt { imageIndexes: number[]; total: number | null; occurredAt: string | null; merchant: string | null }`
  - `interface ExtractionResult { receipts: ExtractedReceipt[]; unmatchedImages: number[] }`
  - `vnLocalToIso(value: string): string | null` — `"YYYY-MM-DD HH:mm"` hoặc `"YYYY-MM-DD"` (giờ VN) → ISO UTC; ngày/giờ không hợp lệ → `null`
  - `buildOcrPrompt(imageCount: number): string`
  - `normalizeExtraction(raw: OcrOutput, imageCount: number): ExtractionResult`
  - `combineSelected(receipts: ExtractedReceipt[], selected: number[]): { amount: number; occurredAt: string | null; note: string }`
  - `formatImageList(indexes: number[]): string` — `[3]` → `"3"`, `[3, 4]` → `"3, 4"`

- [ ] **Step 1: Test**
  ```ts
  vnLocalToIso("2026-12-07 23:30") === "2026-12-07T16:30:00.000Z"
  vnLocalToIso("2026-12-07") === "2026-12-06T17:00:00.000Z"
  vnLocalToIso("2026-02-30 10:00") === null; vnLocalToIso("07/12/2026") === null; vnLocalToIso("2026-12-07 25:00") === null
  buildOcrPrompt(3) chứa "3" và "cùng một hoá đơn" (quy tắc gộp) và "VND"
  normalizeExtraction({ receipts: [{ imageIndexes: [1, 2], total: 125000, date: "2026-12-07 08:15", merchant: " Highlands " }] }, 3)
    → { receipts: [{ imageIndexes: [1, 2], total: 125000, occurredAt: "2026-12-07T01:15:00.000Z", merchant: "Highlands" }], unmatchedImages: [3] }
  ảnh 7 khi có 3 ảnh / chỉ số 0 / 1.5 → bị bỏ; mục chỉ còn ảnh bị bỏ → mục bị bỏ
  ảnh 1 ở hai mục → chỉ giữ ở mục đầu
  total -5 / 0 / NaN → null; total 99999.6 → 100000
  merchant "" → null; merchant 150 ký tự → cắt còn 100
  combineSelected([a(total 100000, ảnh [2], ngày X, "A"), b(total 50000, ảnh [1], ngày Y, "B"), c(total null, ảnh [3], "A")], [0, 1, 2])
    → { amount: 150000, occurredAt: Y /* mục có ảnh nhỏ nhất */, note: "B, A" }
  combineSelected(..., []) → { amount: 0, occurredAt: null, note: "" }
  extractReceiptsInputSchema: [] → lỗi; 6 id → lỗi; ["a","a"] → "Ảnh hoá đơn không hợp lệ"
  formatImageList([3, 4]) === "3, 4"
  ```
- [ ] **Step 2:** `npm test` → FAIL (module chưa có).
- [ ] **Step 3:** Implement. Prompt (tiếng Việt, ngắn gọn): ảnh được đánh số 1..n theo thứ tự (`"Ảnh i"` đứng trước mỗi ảnh); hoá đơn Việt Nam, VND, `.` là phân cách hàng nghìn; `total` = số khách phải trả cuối cùng (sau giảm giá, gồm VAT/phí), số nguyên VND; `date` dạng `YYYY-MM-DD HH:mm` theo giờ in trên hoá đơn; nhiều ảnh chụp **cùng một hoá đơn** → một mục; ảnh không phải hoá đơn → không đưa vào mục nào; không đoán, thiếu thì `null`. `combineSelected` sắp mục được chọn theo `min(imageIndexes)` trước khi lấy ngày và nối tên.
- [ ] **Step 4:** `npm test` → PASS toàn bộ.
- [ ] **Step 5: Commit** — `feat(receipt-ocr): extraction schema, prompt and normalization`

### Task 2: Đếm lượt + server action

**Files:**
- Create: `models/receipt-ocr-usage.ts`, `actions/receipt-ocr.ts`, `lib/mongo-errors.ts`, `lib/mongo-errors.test.ts`
- Modify: `package.json` (`@anthropic-ai/sdk`), `CLAUDE.md`

**Interfaces:**
- Consumes: Task 1 (`OCR_MODEL`, `OCR_DAILY_LIMIT`, `OcrOutputSchema`, `extractReceiptsInputSchema`, `buildOcrPrompt`, `normalizeExtraction`, `ExtractionResult`); `isOwnedReceipt`, `receiptUrlFor` (`lib/cloudinary.ts`); `receiptDisplayUrl`; `toVnDateKey`.
- Produces:
  - `isDuplicateKeyError(error: unknown): boolean` — `true` khi `error.code === 11000`
  - `ReceiptOcrUsage` model `{ userId, day, count }`, unique `{ userId: 1, day: 1 }`, dùng `defineModel`
  - `extractReceiptsAction(input: unknown): Promise<ActionResult<ExtractionResult>>`

- [ ] **Step 1: Test** `isDuplicateKeyError({ code: 11000 }) === true`; `({ code: 11001 })`, `new Error("x")`, `null` → `false`. `npm test` → FAIL → implement → PASS.
- [ ] **Step 2:** `npm i @anthropic-ai/sdk` → có trong `dependencies`.
- [ ] **Step 3:** Model `models/receipt-ocr-usage.ts` theo quy ước models (interface `IReceiptOcrUsage`, timestamps, `applyIdTransform`, `defineModel`).
- [ ] **Step 4:** Action (`"use server"`), thứ tự:
  1. `extractReceiptsInputSchema.safeParse` → lỗi trả message đầu.
  2. `requireUserId()`; mọi id `isOwnedReceipt(userId, { url: "x", publicId })` → sai: `"Ảnh hoá đơn không hợp lệ"` (trước khi giữ lượt). Thiếu `ANTHROPIC_API_KEY` → `"Chưa cấu hình đọc hoá đơn"` (trước khi giữ lượt).
  3. Giữ lượt: `ReceiptOcrUsage.findOneAndUpdate({ userId, day: toVnDateKey(new Date()), count: { $lt: OCR_DAILY_LIMIT } }, { $inc: { count: 1 } }, { upsert: true, new: true })`; `isDuplicateKeyError` → `"Đã hết lượt đọc hoá đơn hôm nay"`.
  4. `new Anthropic()` (tạo trong action, không ở module scope) → `client.messages.parse({ model: OCR_MODEL, max_tokens: 4096, messages: [{ role: "user", content: [ ...mỗi ảnh: { type: "text", text: "Ảnh i" }, { type: "image", source: { type: "url", url } }, { type: "text", text: buildOcrPrompt(n) } ] }], output_config: { format: zodOutputFormat(OcrOutputSchema) } })` (`zodOutputFormat` từ `@anthropic-ai/sdk/helpers/zod`).
  5. `response.stop_reason === "refusal"` hoặc `parsed_output` null → `fail("Không đọc được hoá đơn")` (không hoàn lượt).
  6. `ok(normalizeExtraction(response.parsed_output, n))`.
  7. `catch`: hoàn lượt (`$inc: { count: -1 }`, lỗi hoàn lượt chỉ log); `Anthropic.AuthenticationError` → `"Chưa cấu hình đọc hoá đơn"`; còn lại (`RateLimitError`, `APIConnectionError`, `APIError`, khác) → `"Không đọc được hoá đơn, thử lại"`; `console.error`.
- [ ] **Step 5:** Nếu `zodOutputFormat` không nhận schema Zod 4 (lỗi tsc), Ruling: dùng `client.messages.create` với `output_config: { format: { type: "json_schema", schema: z.toJSONSchema(OcrOutputSchema) } }`, lấy block `text` rồi `OcrOutputSchema.safeParse(JSON.parse(text))` — ghi ledger.
- [ ] **Step 6:** CLAUDE.md: thêm `ANTHROPIC_API_KEY` (đọc hoá đơn) vào dòng biến môi trường; bảng công nghệ thêm dòng "AI | `@anthropic-ai/sdk` — Claude Haiku 5.5 đọc ảnh hoá đơn (`actions/receipt-ocr.ts`)"; mục Giao dịch thêm "đọc số tiền/ngày/cửa hàng từ ảnh hoá đơn (30 lượt/ngày)".
- [ ] **Step 7:** `npm test && npx tsc --noEmit` + eslint file đã sửa → sạch.
- [ ] **Step 8: Commit** — `feat(receipt-ocr): server action with daily quota`

### Task 3: Nút đọc, dialog kết quả, áp dụng vào form

**Files:**
- Create: `components/transactions/receipt-extract-button.tsx`
- Modify: `components/image-upload.tsx`, `components/transactions/transaction-single-form.tsx`, `components/transactions/transaction-bulk-row.tsx`

**Interfaces:**
- Consumes: `extractReceiptsAction`, `combineSelected`, `formatImageList`, `ExtractionResult` (Task 1–2); `receiptThumbUrl`, `formatVnd`, `formatWeekdayDate`, `formatTime`.
- Produces:
  - `ImageUploadProps.footer?: React.ReactNode` (render cuối `gallery`)
  - `ReceiptExtractButton({ receipts: ReceiptImage[]; disabled?: boolean; onApply: (fill: { amount: number; occurredAt: string | null; note: string; count: number }) => void })`

- [ ] **Step 1:** `ImageUpload`: thêm `footer`, render dưới dòng `"{n}/5 ảnh"` trong `gallery`.
- [ ] **Step 2:** `ReceiptExtractButton`: state `loading`, `result: ExtractionResult | null`, `selected: number[]`; nút `size="sm" variant="outline"` `Sparkles` "Đọc hoá đơn" / `Loader2` "Đang đọc..."; gọi action với `receipts.map((r) => r.publicId)`; lỗi → `toast.error`; 0 mục → `toast("Không tìm thấy hoá đơn trong ảnh")`; có mục → `selected` = chỉ số các mục có `total !== null`, mở Dialog theo spec §3.5 (thumbnail lấy `receipts[i - 1]`). "Điền vào giao dịch" → `onApply({ ...combineSelected(result.receipts, selected), count: selected.length })`, đóng dialog.
- [ ] **Step 3:** Form 1 giao dịch: `footer={type === "transfer" || receipts.length === 0 ? null : <ReceiptExtractButton receipts={receipts} disabled={uploading} onApply={applyExtraction} />}`. `applyExtraction`: chụp `{ amount, occurredAt, note, categoryId, categorySource }`; `setAmount(fill.amount)` + `applyHint(type, fill.amount)`; `fill.occurredAt` → `setOccurredAt(new Date(fill.occurredAt))`; `note.trim() === ""` → `setNote(fill.note)`; `toast.success("Đã điền {formatVnd} từ {count} hoá đơn", { action: { label: "Hoàn tác", onClick: khôi phục cả 5 giá trị } })`.
- [ ] **Step 4:** Dòng bảng: `footer` tương tự (dòng chỉ có expense/income); `onApply` → `onChange({ amount, ...hintPatch(row.type, amount), ...(occurredAt ? { occurredAt: new Date(occurredAt), dateTouched: true } : {}), ...(row.note.trim() ? {} : { note }) })`; Hoàn tác → `onChange` với snapshot `{ amount, categoryId, categorySource, occurredAt, dateTouched, note }` trước đó. Ghi chú: form bảng vẫn áp giờ chung lên dòng `dateTouched` (hành vi có sẵn) — chỉ ngày được giữ.
- [ ] **Step 5:** `npm test && npx tsc --noEmit` + eslint file đã sửa → sạch.
- [ ] **Step 6: Thử tay** spec §5 (cần `ANTHROPIC_API_KEY`).
- [ ] **Step 7: Commit** — `feat(receipt-ocr): read receipts into transaction forms`
