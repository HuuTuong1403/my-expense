# Upload ảnh hoá đơn lên Cloudinary — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay lưu file local bằng upload ký số trực tiếp từ browser lên Cloudinary, với component `ImageUpload` hỗ trợ chọn file, kéo thả và dán ảnh.

**Architecture:** `lib/cloudinary.ts` (server-only: ký, kiểm tra sở hữu, xoá ảnh) + `lib/receipt-image.ts` (thuần, test được) + `components/image-upload.tsx`. Model `Transaction` đổi `receiptPath` → `receiptUrl` + `receiptPublicId`. Ảnh cũ bị `destroy` sau khi DB commit.

**Tech Stack:** `cloudinary` Node SDK (v2), `XMLHttpRequest` (progress), Vitest (cài mới ở plan này), Next.js 16 Server Actions.

**Spec:** `docs/superpowers/specs/2026-12-07-cloudinary-receipt-upload-design.md`

## Global Constraints

- Biến môi trường: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; secret không bao giờ tới client.
- Folder: `my-expense/receipts/{userId}`.
- Định dạng nhận: `image/jpeg`, `image/png`, `image/webp`; tối đa **5MB** (`5 * 1024 * 1024`).
- Thumbnail transform: `c_fill,w_200,h_200`; dùng `<img>` (không `next/image`).
- Chuỗi lỗi: "Chỉ chấp nhận JPEG, PNG hoặc WebP", "Ảnh tối đa 5MB", "Tải ảnh thất bại, thử lại", "Ảnh hoá đơn không hợp lệ", "Chưa cấu hình Cloudinary".
- `destroyReceipt` chỉ gọi **sau** commit DB, lỗi chỉ `console.error`.
- **Lệch so với spec:** Vitest được cài ở plan này (spec để ở Spec B) để `lib/receipt-image.ts` có test ngay.

## Review Focus

- Dán chữ (không có file) vào ô Ghi chú khi dialog mở → không `preventDefault`, chữ vào bình thường. (Test `pickImageFromClipboard` Task 2.)
- Clipboard chứa cả ảnh + text (copy từ trình duyệt) → lấy ảnh. (Test Task 2.)
- `receiptPublicId` thuộc folder user khác hoặc `receiptUrl` host lạ → bị từ chối. (Test `isOwnedReceipt` Task 3.)
- `publicId` có tiền tố giống nhưng không phải folder (`.../receipts/{userId}evil/x`) → bị từ chối (so sánh kèm dấu `/`). (Test Task 3.)
- Bấm Lưu khi ảnh đang upload → nút bị khoá; huỷ dialog giữa chừng không làm crash (bỏ qua kết quả khi component unmount). (Task 5.)

---

### Task 1: Cài Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (script `"test": "vitest run"`, devDependency `vitest`), `CLAUDE.md` (mục Lệnh thường dùng: thêm `npm test`, bỏ câu "Chưa có test runner")

- [ ] **Step 1:** `npm i -D vitest`
- [ ] **Step 2:** `vitest.config.ts`: `environment: "node"`, `include: ["lib/**/*.test.ts"]`, alias `@` → `path.resolve(__dirname, ".")`.
- [ ] **Step 3:** Run `npm test` → Expected: "No test files found" (exit code khác 0 là chấp nhận được ở bước này) hoặc thêm `passWithNoTests: true` để exit 0.
- [ ] **Step 4: Commit** — `git add package.json package-lock.json vitest.config.ts CLAUDE.md && git commit -m "chore: add vitest"`

### Task 2: `lib/receipt-image.ts` (thuần)

**Files:**
- Create: `lib/receipt-image.ts`, `lib/receipt-image.test.ts`

**Interfaces:**
- Produces:
  - `RECEIPT_MAX_BYTES = 5 * 1024 * 1024`, `RECEIPT_TYPES = ["image/jpeg","image/png","image/webp"] as const`
  - `validateReceiptFile(file: { type: string; size: number }): string | null` — trả chuỗi lỗi tiếng Việt hoặc `null`.
  - `receiptThumbUrl(url: string): string` — chèn `c_fill,w_200,h_200/` ngay sau `/image/upload/`; URL không khớp → trả nguyên.
  - `pickImageFromClipboard(data: { files: ArrayLike<File> } | null): File | null` — file đầu tiên có `type` bắt đầu bằng `image/`.
  - `export interface ReceiptImage { url: string; publicId: string }`

- [ ] **Step 1: Viết test**
  ```ts
  validateReceiptFile({ type: "image/png", size: 1000 }) === null
  validateReceiptFile({ type: "application/pdf", size: 1000 }) === "Chỉ chấp nhận JPEG, PNG hoặc WebP"
  validateReceiptFile({ type: "image/jpeg", size: 6 * 1024 * 1024 }) === "Ảnh tối đa 5MB"
  receiptThumbUrl("https://res.cloudinary.com/demo/image/upload/v1/a/b.jpg")
    === "https://res.cloudinary.com/demo/image/upload/c_fill,w_200,h_200/v1/a/b.jpg"
  receiptThumbUrl("https://example.com/x.jpg") === "https://example.com/x.jpg"
  pickImageFromClipboard({ files: [] }) === null
  pickImageFromClipboard({ files: [new File([""], "a.txt", { type: "text/plain" }), img] }) === img
  pickImageFromClipboard(null) === null
  ```
- [ ] **Step 2:** `npm test` → FAIL (module chưa tồn tại).
- [ ] **Step 3:** Implement các export trên.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(receipts): pure helpers for receipt images`

### Task 3: `lib/cloudinary.ts` (server)

**Files:**
- Create: `lib/cloudinary.ts`, `lib/cloudinary.test.ts`
- Modify: `package.json` (dependency `cloudinary`)

**Interfaces:**
- Produces:
  - `receiptFolder(userId: string): string` → `` `my-expense/receipts/${userId}` ``
  - `signReceiptUpload(userId: string): { cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string }` — ký `{ folder, timestamp }` bằng `cloudinary.utils.api_sign_request(params, secret)`; thiếu env → `throw new Error("CLOUDINARY_NOT_CONFIGURED")`.
  - `isOwnedReceipt(userId: string, r: { url?: string | null; publicId?: string | null }): boolean` — cả hai null/undefined → `true`; chỉ một → `false`; ngược lại `publicId.startsWith(receiptFolder(userId) + "/")` && `url.startsWith(`https://res.cloudinary.com/${cloudName}/`)`.
  - `destroyReceipt(publicId: string): Promise<void>` — `cloudinary.uploader.destroy`, bắt lỗi → `console.error`.
  - Không dùng `import "server-only"` (package chưa cài, và sẽ làm Vitest lỗi); ghi comment đầu file "server-only" và chỉ import file này từ `actions/`.

- [ ] **Step 1:** `npm i cloudinary`
- [ ] **Step 2: Test** (set `process.env.CLOUDINARY_*` trong `beforeEach`, cloud `demo`, user `u1`):
  ```ts
  isOwnedReceipt("u1", { url: null, publicId: null }) === true
  isOwnedReceipt("u1", { url: "https://res.cloudinary.com/demo/image/upload/v1/my-expense/receipts/u1/a.jpg", publicId: "my-expense/receipts/u1/a" }) === true
  isOwnedReceipt("u1", { url: "…/receipts/u2/a.jpg", publicId: "my-expense/receipts/u2/a" }) === false
  isOwnedReceipt("u1", { url: "…", publicId: "my-expense/receipts/u1evil/a" }) === false
  isOwnedReceipt("u1", { url: "https://evil.com/a.jpg", publicId: "my-expense/receipts/u1/a" }) === false
  isOwnedReceipt("u1", { url: "https://res.cloudinary.com/demo/…", publicId: null }) === false
  signReceiptUpload("u1").folder === "my-expense/receipts/u1"; signature là chuỗi hex 40 ký tự
  thiếu CLOUDINARY_API_SECRET → signReceiptUpload ném "CLOUDINARY_NOT_CONFIGURED"
  ```
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Commit** — `feat(receipts): cloudinary signing and ownership check`

### Task 4: Model, schema, actions — đổi sang Cloudinary

**Files:**
- Modify: `models/transaction.ts`, `types/index.ts` (`TransactionClient`), `lib/validations/transaction.ts`, `actions/transactions.ts`, `actions/savings.ts`, `actions/wallets.ts`, `app/api/import/transactions/route.ts`, `.gitignore`
- Delete: `app/api/receipts/[...path]/route.ts`, thư mục `uploads/`

**Interfaces:**
- Consumes: `signReceiptUpload`, `isOwnedReceipt`, `destroyReceipt` (Task 3).
- Produces:
  - Field `receiptUrl: string | null`, `receiptPublicId: string | null` trên `ITransaction`, `TransactionClient`, `transactionSchema`.
  - `getReceiptUploadSignatureAction(): Promise<ActionResult<{ cloudName; apiKey; timestamp; folder; signature }>>`

- [ ] **Step 1:** Model + type + Zod: thay `receiptPath` bằng 2 field (`default: null`; Zod `z.string().optional().nullable()`); `superRefine` thêm: có một mà thiếu cái kia → issue "Ảnh hoá đơn không hợp lệ".
- [ ] **Step 2:** Thay mọi `receiptPath: null` bằng `receiptUrl: null, receiptPublicId: null` (savings, wallets, import route). Run `npx tsc --noEmit` để chắc không còn `receiptPath`.
- [ ] **Step 3:** `actions/transactions.ts`:
  - Xoá `uploadReceiptAction` và import `fs/promises`, `path`, `crypto`.
  - Thêm `getReceiptUploadSignatureAction` (try/catch → `fail("Chưa cấu hình Cloudinary")`).
  - `createTransactionAction`, `updateTransactionAction`: sau `safeParse`, `!isOwnedReceipt(userId, { url, publicId })` → `fail("Ảnh hoá đơn không hợp lệ")`.
  - `updateTransactionAction`: lưu `oldPublicId` trước khi gán; sau `withMongoTransaction` nếu `oldPublicId && oldPublicId !== new` → `await destroyReceipt(oldPublicId)`.
  - `deleteTransactionsAction`: gom `receiptPublicId` khác null; sau commit → `Promise.all(destroyReceipt)`.
- [ ] **Step 4:** Xoá route `app/api/receipts/[...path]/route.ts`, thư mục `uploads/`, dòng `# local uploads` + `/uploads` trong `.gitignore`.
- [ ] **Step 5:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi (UI `transaction-dialog.tsx` sẽ lỗi type ở `uploadReceiptAction` — sửa tạm bằng cách xoá phần upload cũ, Task 5 thêm lại).
- [ ] **Step 6: Commit** — `feat(receipts): store receipts on cloudinary, drop local uploads`

### Task 5: Component `ImageUpload` + tích hợp

**Files:**
- Create: `components/image-upload.tsx`
- Modify: `components/transactions/transaction-dialog.tsx`, `components/transactions/transaction-list.tsx`

**Interfaces:**
- Consumes: `getReceiptUploadSignatureAction` (Task 4); `validateReceiptFile`, `receiptThumbUrl`, `pickImageFromClipboard`, `ReceiptImage` (Task 2).
- Produces (Spec B dùng):
  ```ts
  export interface ImageUploadProps {
    value: ReceiptImage | null;
    onChange: (value: ReceiptImage | null) => void;
    onUploadingChange?: (uploading: boolean) => void;
    pasteScope?: "document" | "container"; // default "document"
    size?: "default" | "compact";          // default "default"
  }
  export function ImageUpload(props: ImageUploadProps): JSX.Element
  ```
  Với `pasteScope="container"`: listener `paste` gắn vào `ref.current.closest("[data-paste-scope]")`.

- [ ] **Step 1:** Implement `ImageUpload`:
  - Input file ẩn (`accept` = `RECEIPT_TYPES.join(",")`), vùng drop (`onDragOver` preventDefault + state `dragging`, `onDrop` lấy `dataTransfer.files[0]`).
  - Paste: `useEffect` gắn listener theo `pasteScope`; `pickImageFromClipboard(e.clipboardData)` → có file thì `e.preventDefault()` và upload.
  - `upload(file)`: `validateReceiptFile` → lỗi thì `toast.error`; gọi signature action; XHR `POST https://api.cloudinary.com/v1_1/${cloudName}/image/upload` với `FormData` (`file, api_key, timestamp, folder, signature`); `xhr.upload.onprogress` → `progress` (dùng `components/ui/progress.tsx`); 2xx → `onChange({ url: secure_url, publicId: public_id })`; khác → `toast.error("Tải ảnh thất bại, thử lại")`. Bọc `onUploadingChange(true/false)`. Dùng ref `mounted` để bỏ qua kết quả nếu đã unmount.
  - Đã có ảnh: `<img src={receiptThumbUrl(url)}>` bọc `<a target="_blank">`, nút "Thay ảnh" (mở input) và "Xoá" (`onChange(null)`). `size="compact"`: thumbnail 40px, chỉ icon.
- [ ] **Step 2:** `transaction-dialog.tsx`: state `receipt: ReceiptImage | null` (khởi tạo từ `transaction.receiptUrl/receiptPublicId`), `uploading: boolean`; payload gửi `receiptUrl`, `receiptPublicId`; nút Lưu `disabled={pending || uploading}`.
- [ ] **Step 3:** `transaction-list.tsx`: dòng có `receiptUrl` → `<a href target="_blank" onClick={(e) => e.stopPropagation()}>` với icon `Paperclip` size-3.5.
- [ ] **Step 4:** `npx tsc --noEmit && npm run lint && npm test` → không lỗi.
- [ ] **Step 5: Thử tay** — 8 kịch bản spec §6 (cần `.env.local` có 3 biến Cloudinary).
- [ ] **Step 6: Commit** — `feat(receipts): drag-drop & paste image upload`
