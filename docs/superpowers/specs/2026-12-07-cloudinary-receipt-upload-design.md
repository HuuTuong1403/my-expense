# Spec A — Upload ảnh hoá đơn lên Cloudinary

- **Ngày:** 2026-12-07
- **Trạng thái:** Đã duyệt thiết kế, chờ review spec
- **Thứ tự triển khai:** 2/4 (D → A → B → C)

## 1. Mục tiêu

Thay chức năng đính kèm hoá đơn hiện không hoạt động bằng upload lên **Cloudinary**, với ô upload hỗ trợ **chọn file, kéo thả và dán ảnh (Ctrl+V)**.

## 2. Bối cảnh hiện tại

- `uploadReceiptAction` (`actions/transactions.ts`) nhận `FormData` qua Server Action và ghi file vào `uploads/{userId}/` trên đĩa. Server Action mặc định giới hạn body 1MB nên ảnh chụp điện thoại thường bị lỗi; đĩa local cũng không bền trên môi trường deploy.
- `app/api/receipts/[...path]/route.ts` phục vụ file từ đĩa, nhưng UI không hiển thị ảnh ở đâu.
- `Transaction.receiptPath: string | null` lưu đường dẫn tương đối. Thư mục `uploads/` hiện trống → không cần migrate dữ liệu ảnh.

## 3. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Số ảnh / giao dịch | **1 ảnh** như hiện tại |
| Cách upload | **Browser upload trực tiếp lên Cloudinary, có chữ ký** do Server Action tạo |
| Lưu file local | **Bỏ hẳn** |
| Ảnh mồ côi khi bấm Huỷ | **Chấp nhận**, không dọn trong phạm vi này |

## 4. Thiết kế

### 4.1 Cấu hình

- Thêm dependency `cloudinary` (chỉ dùng phía server).
- Biến môi trường (`.env.local`): `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Thiếu biến → hàm ký ném lỗi rõ ràng; action trả `fail("Chưa cấu hình Cloudinary")`.
- `lib/cloudinary.ts` (server-only):
  - `receiptFolder(userId)` → `my-expense/receipts/{userId}`.
  - `signReceiptUpload(userId)` → `{ cloudName, apiKey, timestamp, folder, signature }` (ký `folder` + `timestamp` bằng `cloudinary.utils.api_sign_request`).
  - `isOwnedReceipt(userId, { url, publicId })` → `publicId` bắt đầu bằng `receiptFolder(userId) + "/"` **và** `url` bắt đầu bằng `https://res.cloudinary.com/{cloudName}/`.
  - `destroyReceipt(publicId)` → `cloudinary.uploader.destroy`, bắt lỗi và chỉ `console.error`.
- Thumbnail dùng thẻ `<img>` thường (Cloudinary đã resize qua URL transform) — **không** dùng `next/image`, nên không cần sửa `images.remotePatterns`. Thêm `// eslint-disable-next-line @next/next/no-img-element` tại chỗ dùng.

### 4.2 Data model

- `models/transaction.ts`: bỏ `receiptPath`, thêm `receiptUrl: string | null` và `receiptPublicId: string | null` (default `null`).
- `types/index.ts` → `TransactionClient`: đổi tương ứng.
- `lib/validations/transaction.ts`: thay `receiptPath` bằng `receiptUrl` / `receiptPublicId` (`z.string().optional().nullable()`), với ràng buộc: có cái này thì phải có cái kia.
- Cập nhật mọi nơi đang set `receiptPath: null` (`actions/savings.ts`, `actions/wallets.ts`, `app/api/import/transactions/route.ts`).

### 4.3 Server actions — `actions/transactions.ts`

- **Xoá** `uploadReceiptAction` và các import `fs`/`path` liên quan.
- **Thêm** `getReceiptUploadSignatureAction()` → `requireUserId()` → `ok(signReceiptUpload(userId))`.
- `createTransactionAction` / `updateTransactionAction`: nếu payload có ảnh mà `!isOwnedReceipt(...)` → `fail("Ảnh hoá đơn không hợp lệ")`.
- `updateTransactionAction`: sau khi lưu thành công, nếu `receiptPublicId` cũ khác mới (thay hoặc gỡ ảnh) → `destroyReceipt(old)`.
- `deleteTransactionsAction`: gom `receiptPublicId` của các giao dịch bị xoá; sau khi transaction DB commit → `destroyReceipt` cho từng cái.
- Việc gọi `destroyReceipt` luôn diễn ra **sau** commit; lỗi không ảnh hưởng kết quả trả về.

### 4.4 Xoá code cũ

- Xoá `app/api/receipts/[...path]/route.ts`.
- Bỏ mục `/uploads` trong `.gitignore` và thư mục `uploads/`.

### 4.5 Component — `components/image-upload.tsx`

```ts
interface ImageValue { url: string; publicId: string }
interface ImageUploadProps {
  value: ImageValue | null;
  onChange: (value: ImageValue | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  pasteScope?: "document" | "container"; // mặc định "document"
  size?: "default" | "compact";          // "compact" dùng cho dòng trong bảng (Spec B)
}
```

Hành vi:
- **Trống:** vùng viền nét đứt — "Kéo thả, dán (Ctrl+V) hoặc bấm để chọn ảnh". Bấm → mở `<input type="file" accept="image/jpeg,image/png,image/webp">` ẩn. Đang kéo file qua → đổi màu viền/nền.
- **Dán ảnh:**
  - `pasteScope="document"`: lắng nghe `paste` trên `document` khi component mount.
  - `pasteScope="container"`: lắng nghe `paste` trên phần tử cha gần nhất được đánh dấu `data-paste-scope` (Spec B dùng cho từng dòng) — chỉ nhận khi focus nằm trong phần tử đó.
  - Chỉ xử lý khi `clipboardData.files` có file ảnh; khi đó `preventDefault()`. Dán chữ không bị ảnh hưởng.
- **Kiểm tra phía client:** MIME `image/jpeg | image/png | image/webp`, ≤ 5MB. Sai → `toast.error("Chỉ chấp nhận JPEG, PNG hoặc WebP")` / `toast.error("Ảnh tối đa 5MB")`.
- **Upload:** gọi `getReceiptUploadSignatureAction()` → `XMLHttpRequest` `POST https://api.cloudinary.com/v1_1/{cloudName}/image/upload` với `file, api_key, timestamp, folder, signature` → đọc `secure_url`, `public_id` → `onChange(...)`. Theo dõi `upload.onprogress` để hiện thanh tiến trình. `onUploadingChange(true/false)` quanh quá trình này.
- **Đã có ảnh:** thumbnail (chèn transform `c_fill,w_200,h_200` vào URL), nút **Thay ảnh** và **Xoá** (`onChange(null)`). Bấm thumbnail → mở `url` ở tab mới.
- **Lỗi upload:** `toast.error("Tải ảnh thất bại, thử lại")`, giữ nguyên giá trị cũ.
- Logic thuần (kiểm tra file, chèn transform vào URL) tách vào `lib/receipt-image.ts`.

### 4.6 Tích hợp

- `transaction-dialog.tsx`: thay `<Input type="file">` bằng `<ImageUpload>`; state `receipt: ImageValue | null`; nút **Lưu** disabled khi đang upload.
- `transaction-list.tsx`: dòng có `receiptUrl` hiển thị icon `Paperclip` nhỏ; bấm → mở ảnh ở tab mới (dừng propagation để không mở dialog sửa).

## 5. Ngoài phạm vi

- Nhiều ảnh mỗi giao dịch.
- Job dọn ảnh mồ côi trên Cloudinary.
- Nén/resize ảnh phía client.

## 6. Kiểm tra

`npx tsc --noEmit`, `npm run lint`. Các hàm trong `lib/receipt-image.ts` được unit test khi Vitest có mặt (Spec B). Thử tay:

1. Chọn file JPEG 3MB → upload thành công, thấy thumbnail, lưu giao dịch, mở lại thấy ảnh.
2. Kéo thả PNG vào vùng upload.
3. Chụp màn hình → Ctrl+V khi dialog mở → ảnh được upload.
4. Dán chữ vào ô Ghi chú → chữ vào bình thường, không kích hoạt upload.
5. File 6MB / file PDF → bị từ chối với thông báo tiếng Việt.
6. Sửa giao dịch, thay ảnh → ảnh cũ biến mất trên Cloudinary (Media Library).
7. Xoá giao dịch có ảnh → ảnh bị xoá trên Cloudinary.
8. Gửi payload giả `receiptPublicId` thuộc folder user khác → bị từ chối.
