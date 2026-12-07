# Spec F — Lấy số tiền từ ảnh hoá đơn

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Phụ thuộc:** Spec E (nhiều ảnh hoá đơn, `receipts[]`, `ImageUpload` nhiều ảnh)

## 1. Mục tiêu

Từ các ảnh hoá đơn đã upload của một giao dịch, đọc **số tiền, ngày giờ, tên cửa hàng** và điền sẵn vào form để người dùng xem lại rồi lưu. Hỗ trợ giao dịch có nhiều hoá đơn và hoá đơn chụp thành nhiều ảnh.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Công cụ đọc | **Claude API**, model `claude-haiku-5-5`, gọi từ server |
| Dữ liệu điền | Số tiền + ngày giờ + ghi chú (tên cửa hàng). Danh mục vẫn dùng gợi ý theo số tiền (spec B) |
| Kích hoạt | Một nút **"Đọc hoá đơn"**, đọc **mọi ảnh** của giao dịch trong 1 request |
| Nhiều ảnh | Claude trả kết quả theo **từng hoá đơn**, tự gộp các ảnh của cùng một hoá đơn; người dùng tick hoá đơn để cộng |
| Phạm vi | Form 1 giao dịch và form bảng (nút trong Popover ảnh của dòng) |
| Giới hạn chi phí | **30 lượt / user / ngày** (giờ VN); 1 lần bấm = 1 lượt |
| Gửi ảnh | URL Cloudinary đã thu nhỏ (`c_limit,w_1600,q_auto`), server tự dựng từ `publicId` |

## 3. Thiết kế

### 3.1 Cấu hình

- Dependency `@anthropic-ai/sdk` (chỉ dùng phía server).
- Biến môi trường `ANTHROPIC_API_KEY` trong `.env.local` (tạo key trong Claude Console). Thiếu biến → action trả `"Chưa cấu hình đọc hoá đơn"`.
- Cập nhật CLAUDE.md (biến môi trường, bảng công nghệ).

### 3.2 Logic thuần — `lib/receipt-ocr.ts`

```ts
export const OCR_MODEL = "claude-haiku-5-5";
export const OCR_DAILY_LIMIT = 30;
export const OCR_MAX_IMAGES = 5; // = RECEIPT_MAX_COUNT

export interface ExtractedReceipt {
  imageIndexes: number[];     // 1-based, theo thứ tự ảnh của giao dịch
  total: number | null;       // VND, số nguyên dương
  occurredAt: string | null;  // ISO (UTC) quy đổi từ giờ VN
  merchant: string | null;
}
export interface ExtractionResult {
  receipts: ExtractedReceipt[];
  unmatchedImages: number[];  // ảnh không thuộc hoá đơn nào
}
```

- `OCR_OUTPUT_SCHEMA` — JSON schema cho structured output:
  `{ receipts: [{ imageIndexes: integer[], total: number | null, date: string | null ("YYYY-MM-DD HH:mm"), merchant: string | null }] }`, `additionalProperties: false`.
- `buildOcrPrompt(imageCount)` — prompt tiếng Việt/Anh nêu: ảnh đánh số 1..n theo thứ tự gửi; hoá đơn Việt Nam, đơn vị VND, dấu `.` là phân cách hàng nghìn; `total` = **số tiền khách phải trả cuối cùng** (sau giảm giá, gồm VAT/phí); gộp các ảnh chụp **cùng một hoá đơn** vào một mục; ảnh không phải hoá đơn thì không đưa vào mục nào; không đoán — thiếu thì `null`.
- `normalizeExtraction(raw, imageCount): ExtractionResult`:
  - Bỏ chỉ số ảnh ngoài `1..imageCount` hoặc không nguyên; mỗi ảnh chỉ thuộc **mục đầu tiên** chứa nó; bỏ mục không còn ảnh.
  - `total`: làm tròn; ≤ 0 hoặc không phải số hữu hạn → `null`.
  - `date`: đúng dạng `YYYY-MM-DD HH:mm` (hoặc `YYYY-MM-DD` → `00:00`) và là ngày hợp lệ → ISO theo UTC+7; sai → `null`.
  - `merchant`: trim, rỗng → `null`, cắt tối đa 100 ký tự.
  - `unmatchedImages` = các ảnh `1..imageCount` không thuộc mục nào.
- `combineSelected(receipts, selected: number[] /* chỉ số mục */): { amount: number; occurredAt: string | null; note: string }`:
  - `amount` = tổng `total` (bỏ `null`) của các mục được chọn.
  - `occurredAt` = ngày của mục được chọn **đầu tiên theo thứ tự ảnh nhỏ nhất** có ngày.
  - `note` = tên cửa hàng các mục được chọn, bỏ trùng, nối `", "`.

### 3.3 Đếm lượt — `models/receipt-ocr-usage.ts`

- `{ userId: ObjectId, day: string /* YYYY-MM-DD giờ VN */, count: number }`, timestamps, **unique index `{ userId, day }`**.
- Giữ lượt **nguyên tử** trước khi gọi API:
  `findOneAndUpdate({ userId, day, count: { $lt: 30 } }, { $inc: { count: 1 } }, { upsert: true, new: true })`; lỗi duplicate key (E11000) ⇒ đã đủ 30 → `"Đã hết lượt đọc hoá đơn hôm nay"`.
- Lỗi phía API/mạng (không phải kết quả rỗng/refusal) ⇒ **hoàn lượt** (`$inc: -1`).

### 3.4 Server action — `actions/receipt-ocr.ts`

`extractReceiptsAction(input: { publicIds: string[] }): ActionResult<ExtractionResult>`

1. Zod: `publicIds` 1..5 phần tử, không trùng. `requireUserId()`; mọi `publicId` qua `isOwnedReceipt` → sai thì `"Ảnh hoá đơn không hợp lệ"`.
2. Giữ lượt (3.3).
3. `client.messages.create` với `model: OCR_MODEL`, `max_tokens` đủ lớn cho JSON (vd 4096), nội dung user = các block `image` (`source: { type: "url", url: receiptDisplayUrl(receiptUrlFor(publicId)) }`) kèm text `"Ảnh {i}"` trước mỗi ảnh, rồi prompt; `output_config.format` = JSON schema `OCR_OUTPUT_SCHEMA`.
4. `stop_reason === "refusal"` → `"Không đọc được hoá đơn"` (giữ lượt). Không dùng `fallbacks` (Haiku 5.5 không có fallback phía server).
5. Parse JSON → `normalizeExtraction` → `ok(result)`.
6. Lỗi SDK bắt theo lớp: `AuthenticationError` → `"Chưa cấu hình đọc hoá đơn"`; `RateLimitError` / `APIConnectionError` / `APIError` khác → `"Không đọc được hoá đơn, thử lại"`; các trường hợp này hoàn lượt. Log `console.error`.

### 3.5 Giao diện

**`components/image-upload.tsx`:** thêm prop `footer?: ReactNode`, render dưới lưới ảnh (trong `gallery`, nên có cả trong Popover ở `size="compact"`).

**`components/transactions/receipt-extract-button.tsx`:**

```ts
interface ReceiptExtractButtonProps {
  receipts: ReceiptImage[];
  disabled?: boolean;               // vd đang upload
  onApply: (fill: { amount: number; occurredAt: string | null; note: string }) => void;
}
```

- Nút `Sparkles` "Đọc hoá đơn"; đang gọi → `Loader2` "Đang đọc..." + disabled.
- Lỗi → `toast.error(message)`. Kết quả `receipts.length === 0` → `toast("Không tìm thấy hoá đơn trong ảnh")`.
- Có kết quả → **Dialog "Kết quả đọc hoá đơn"**:
  - Mỗi mục: `Checkbox` (mặc định tick nếu `total !== null`), thumbnail các ảnh của mục, tên cửa hàng (hoặc "Không rõ cửa hàng"), ngày giờ (`formatWeekdayDate`/`formatTime`), số tiền `formatVnd`. `total === null` → "Không đọc được số tiền", checkbox disabled.
  - `unmatchedImages` không rỗng → dòng chú thích `"Ảnh 3, 4 không phải hoá đơn"`.
  - Chân: **"Tổng: {formatVnd(amount)}"**, nút **Huỷ** và **Điền vào giao dịch** (disabled khi không tick mục nào).

**Áp dụng vào form** (callback `onApply` của từng form):
- **Số tiền:** luôn ghi đè (gợi ý danh mục theo số tiền tự chạy lại như khi gõ).
- **Ngày giờ:** ghi đè nếu `occurredAt` có giá trị. Form bảng: đánh dấu dòng đã sửa ngày (để ngày chung không ghi đè).
- **Ghi chú:** chỉ điền khi ô ghi chú đang trống.
- `toast.success("Đã điền {amount} từ {n} hoá đơn", { action: { label: "Hoàn tác", onClick: khôi phục số tiền / ngày / ghi chú trước đó } })`.
- Ẩn nút khi loại giao dịch là `transfer`.

## 4. Edge case

- 1 ảnh, 1 hoá đơn → 1 mục, tick sẵn, Điền → số tiền = total.
- 2 ảnh của cùng 1 hoá đơn dài → 1 mục `imageIndexes: [1, 2]`, không cộng trùng.
- 3 ảnh: 2 hoá đơn + 1 ảnh món ăn → 2 mục + "Ảnh 3 không phải hoá đơn".
- Claude trả chỉ số ảnh 7 khi có 3 ảnh, hoặc ảnh 1 ở 2 mục → được chuẩn hoá (3.2).
- `total` âm / 0 / chuỗi → `null`, không tick được.
- Ngày `2026-02-30 10:00` → `null`.
- Lượt thứ 31 trong ngày → lỗi hết lượt, **không** gọi API. Sang ngày mới (giờ VN) → đếm lại.
- Gọi API lỗi mạng → lượt được hoàn.
- Client gửi `publicId` của user khác → từ chối trước khi giữ lượt.
- Ô ghi chú đã có chữ → giữ nguyên; Hoàn tác trả đúng giá trị cũ.

## 5. Kiểm thử

- **Unit (Vitest):** `normalizeExtraction`, `combineSelected`, `buildOcrPrompt` (chứa số ảnh và quy tắc gộp), quy đổi ngày giờ VN → ISO; schema Zod của input action.
- **tsc + lint** file đã sửa.
- **Thử tay** (cần `ANTHROPIC_API_KEY`): 1 hoá đơn; 2 hoá đơn khác nhau; 1 hoá đơn chụp 2 ảnh; ảnh không phải hoá đơn; ô ghi chú đã có chữ; Hoàn tác; form bảng (ngày chung không ghi đè dòng đã điền); lượt thứ 31.

## 6. Ngoài phạm vi

- Gợi ý danh mục bằng AI.
- Đọc từng dòng món hàng trên hoá đơn.
- Tự đọc ngay khi upload.
- Lưu kết quả đọc vào DB / cache theo ảnh.
- Hiển thị số lượt còn lại trong ngày.
