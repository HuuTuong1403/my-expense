# Spec E — Nhiều ảnh hoá đơn và trình xem ảnh

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Thứ tự triển khai:** E trước, F (lấy số tiền từ hoá đơn) sau — F có spec riêng

## 1. Mục tiêu

- Mỗi giao dịch đính kèm **tối đa 5 ảnh** hoá đơn (hiện chỉ 1).
- Xem ảnh bằng **Carousel của shadcn/ui**, có **tải ảnh, phóng to, thu nhỏ**.

## 2. Bối cảnh hiện tại

- `Transaction` lưu 1 ảnh: `receiptUrl`, `receiptPublicId` (spec A). Upload browser → Cloudinary có chữ ký; server dựng lại `url` từ `publicId` (`resolveReceipt`, `lib/cloudinary.ts`).
- `components/image-upload.tsx` (`value: ReceiptImage | null`) dùng ở form 1 giao dịch (`size="default"`) và từng dòng form bảng (`size="compact"`, `pasteScope="container"`).
- Danh sách mở ảnh bằng `window.open` từ icon kẹp giấy.
- `components/ui` chưa có `carousel`.
- DB hiện **không có giao dịch nào có ảnh** → đổi model không cần migrate dữ liệu.

## 3. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Lưu trữ | Mảng `receipts: [{ url, publicId }]`, bỏ `receiptUrl` / `receiptPublicId` |
| Số ảnh tối đa | `RECEIPT_MAX_COUNT = 5` / giao dịch, áp dụng cả form 1 giao dịch và từng dòng form bảng |
| Ô ảnh trong form bảng | Gọn: thumbnail đầu + badge số lượng; bấm mở Popover chứa lưới đầy đủ |
| Zoom | Thư viện `react-zoom-pan-pinch`: nút +/−/100%, cuộn chuột, pinch, double-click/tap, kéo để di chuyển |
| Tải ảnh | Link Cloudinary có `fl_attachment` (file gốc) |
| Nơi mở viewer | Icon kẹp giấy trong danh sách; thumbnail trong form (cả Popover của dòng bảng). **Không** thêm vào chi tiết lịch |
| Sắp xếp lại ảnh | Không hỗ trợ; thứ tự = thứ tự upload xong |
| Ảnh mồ côi khi bấm Huỷ form | Chấp nhận (như spec A) |

## 4. Thiết kế

### 4.1 Dữ liệu

- `models/transaction.ts`: bỏ `receiptUrl`, `receiptPublicId`; thêm
  `receipts: { type: [{ url: String, publicId: String }], default: [] }` (subdocument `_id: false`).
- `types/index.ts`: `TransactionClient.receipts: ReceiptImage[]`.
- `lib/receipt-image.ts`: thêm `RECEIPT_MAX_COUNT = 5`.
- Mọi nơi đang ghi `receiptUrl: null, receiptPublicId: null` (`actions/savings.ts`, `actions/wallets.ts`, `app/api/import/transactions/route.ts`) đổi thành `receipts: []`.

### 4.2 Validate (`lib/validations/transaction.ts`)

- `receipts: z.array(z.object({ url: z.string(), publicId: z.string() })).max(5, "Tối đa 5 ảnh mỗi giao dịch").optional().default([])`.
- Trùng `publicId` → lỗi `"Ảnh hoá đơn bị trùng"`.
- Áp dụng cho schema tạo/sửa 1 giao dịch và từng dòng `bulkCreateSchema`.

### 4.3 Server (`lib/cloudinary.ts`, `actions/transactions.ts`)

- `resolveReceipts(userId, list): ReceiptImage[] | null` — chạy `resolveReceipt` cho từng ảnh; **một ảnh không hợp lệ → `null`** (action trả `"Ảnh hoá đơn không hợp lệ"`). `url` luôn dựng lại từ `publicId`.
- **Tạo** (1 giao dịch, form bảng): lưu `receipts` đã resolve.
- **Sửa**: sau commit, `destroyReceipt` các ảnh trong `removedReceiptIds(old, next)`; ảnh giữ lại không bị động tới.
- **Xoá** (1 giao dịch và hàng loạt): sau commit, xoá toàn bộ ảnh của các giao dịch bị xoá.
- Lỗi khi xoá ảnh trên Cloudinary chỉ `console.error`, không làm fail action (như hiện tại).

### 4.4 Upload nhiều ảnh — `components/image-upload.tsx`

Đổi props:

```ts
interface ImageUploadProps {
  value: ReceiptImage[];
  onChange: (next: ReceiptImage[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
  pasteScope?: "document" | "container";
  size?: "default" | "compact";
  max?: number; // mặc định RECEIPT_MAX_COUNT
}
```

**`size="default"`** (form 1 giao dịch):
- Lưới thumbnail các ảnh đã có; mỗi ảnh có nút ✕ (bỏ ảnh), bấm ảnh → mở viewer đúng ảnh đó.
- Ô cuối là vùng **thêm ảnh** (bấm chọn file `multiple`, kéo thả, dán) — chỉ hiện khi còn < `max`.
- Đếm `"3/5 ảnh"`.

**Thêm nhiều file** (chọn / thả / dán):
- Chỉ nhận đủ số chỗ còn trống (tính cả ảnh đang upload); thừa → toast `"Chỉ thêm được N ảnh nữa"` (N = 0 → `"Đã đủ 5 ảnh"`).
- Validate từng file (`validateReceiptFile`); file lỗi → toast riêng, file khác vẫn upload.
- Upload **song song**, mỗi file một ô tạm có thanh tiến độ; xong thì thành thumbnail (append vào `value` theo thứ tự xong).
- `onUploadingChange(true)` khi còn ≥ 1 file đang upload.
- Huỷ toàn bộ XHR khi unmount.
- Dán: lấy **mọi** ảnh trong clipboard (`pickImagesFromClipboard`), áp quy tắc trên.

**`size="compact"`** (dòng form bảng):
- Chưa có ảnh: icon thêm ảnh (bấm mở chọn file trực tiếp). Có ảnh: thumbnail đầu + badge số lượng.
- Bấm ô có ảnh → **Popover** chứa lưới như `default`.
- Đang upload: vòng tiến độ trên ô.
- Dán khi focus trong dòng (`pasteScope="container"`) thêm vào đúng dòng.

`lib/bulk-rows.ts`: `BulkRow.receipt` → `receipts: ReceiptImage[]`; `isBlankRow` coi dòng có ảnh là không trống; `toPayloads` gửi `receipts`.

### 4.5 Trình xem ảnh — `components/receipt-viewer.tsx`

```ts
interface ReceiptViewerProps {
  images: ReceiptImage[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialIndex?: number;
}
```

- Phần nặng (Carousel + `react-zoom-pan-pinch`) ở `receipt-viewer-inner.tsx`, import qua `next/dynamic` `ssr: false`.
- `Dialog` gần toàn màn hình (mobile: full màn hình), nền tối.
- **Thanh trên:** bộ đếm `"2 / 5"`, nút **−**, **+**, **100%**, **Tải ảnh** (`<a href={receiptDownloadUrl(url)} download>`), **Đóng**.
- **Carousel** shadcn (`npx shadcn@latest add carousel`), mỗi slide bọc `TransformWrapper`; nút trước/sau khi ≥ 2 ảnh.
- **Dải thumbnail** dưới cùng khi ≥ 2 ảnh; bấm để nhảy tới; ảnh hiện tại viền nổi bật.
- **Zoom:** 1×–5× (`ZOOM_MIN = 1`, `ZOOM_MAX = 5`); khi > 1× **tắt vuốt Carousel** (`watchDrag: false`), về 1× bật lại; chuyển ảnh → ảnh cũ reset về 1×.
- **Bàn phím:** ←/→ chuyển ảnh (chỉ khi 1×), `+` / `-` / `0` zoom, `Esc` đóng.
- Ảnh hiển thị: `receiptDisplayUrl` (`c_limit,w_1600,q_auto,f_auto`). Ảnh lỗi → `"Không tải được ảnh"` + nút **Thử lại**.

**Nơi mở:**
- `transaction-list.tsx`: icon kẹp giấy (+ số ảnh nếu > 1) → viewer ảnh đầu; `stopPropagation` để không tick dòng. Bỏ `window.open`.
- `image-upload.tsx`: bấm thumbnail (cả trong Popover) → viewer tại ảnh đó.

### 4.6 Hàm thuần (`lib/receipt-image.ts`, `lib/cloudinary.ts`)

| Hàm | Hành vi |
|---|---|
| `takeAvailable(files, currentCount, max)` | `{ accepted, overflow }` — `accepted` = `max - currentCount` file đầu (không âm) |
| `removeReceipt(list, publicId)` | Bỏ ảnh theo `publicId` |
| `removedReceiptIds(old, next)` | `publicId` có trong `old` mà không có trong `next` |
| `receiptDisplayUrl(url)` | Chèn `c_limit,w_1600,q_auto,f_auto` sau `/upload/` |
| `receiptDownloadUrl(url)` | Chèn `fl_attachment` sau `/upload/` |
| `clampZoom(scale)` | Giới hạn trong `[1, 5]` |
| `pickImagesFromClipboard(data)` | Mọi file ảnh trong clipboard (thay `pickImageFromClipboard`) |
| `resolveReceipts(userId, list)` | Như 4.3 |

URL không phải Cloudinary (`/upload/` không có) → trả nguyên URL.

## 5. Edge case

- Chọn 8 file khi đã có 2 ảnh → upload 3, toast `"Chỉ thêm được 3 ảnh nữa"`.
- Đủ 5 ảnh → ẩn ô thêm; dán ảnh → toast `"Đã đủ 5 ảnh"`.
- Bỏ ảnh khi ảnh khác đang upload → ảnh đang upload vẫn được thêm khi xong.
- Đóng dialog/form khi đang upload → XHR bị huỷ, không gọi `onChange` sau unmount.
- Client gửi `publicId` của user khác hoặc > 5 ảnh → server từ chối cả request.
- Sửa giao dịch bỏ 2/3 ảnh → chỉ 2 ảnh đó bị xoá trên Cloudinary, sau khi commit thành công.
- Ảnh trong viewer đang zoom → vuốt/← → không chuyển slide.

## 6. Kiểm thử

- **Unit (Vitest):** mọi hàm ở 4.6, cập nhật test `bulk-rows`, `cloudinary`, `receipt-image` theo `receipts[]`.
- **tsc + lint** trên file đã sửa.
- **Thử tay:**
  1. Form 1 giao dịch: thêm 5 ảnh bằng chọn file / kéo thả / dán; ô thêm biến mất ở 5/5.
  2. Chọn quá số chỗ → toast đúng số.
  3. Sửa giao dịch, bỏ 1 ảnh, lưu → ảnh đó biến mất trên Cloudinary, ảnh khác còn.
  4. Form bảng: thêm ảnh vào 2 dòng, badge đúng số, Popover thêm/bỏ được.
  5. Danh sách: bấm kẹp giấy → viewer; chuyển ảnh, zoom bằng nút/cuộn/pinch, kéo khi zoom, tải ảnh ra file gốc.
  6. Xoá giao dịch có ảnh → ảnh bị xoá trên Cloudinary.

## 7. Ngoài phạm vi

- Lấy số tiền từ ảnh hoá đơn (spec F).
- Sắp xếp lại thứ tự ảnh, xoay ảnh.
- Dọn ảnh mồ côi trên Cloudinary.
- Hiển thị ảnh trong chế độ lịch.
