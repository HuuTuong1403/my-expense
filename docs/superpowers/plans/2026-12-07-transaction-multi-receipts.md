# Nhiều ảnh hoá đơn & trình xem ảnh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi giao dịch đính kèm tối đa 5 ảnh hoá đơn; xem ảnh bằng Carousel shadcn có tải ảnh, phóng to, thu nhỏ.

**Architecture:** Hàm thuần ở `lib/receipt-image.ts` và `resolveReceipts` ở `lib/cloudinary.ts`. Model đổi `receiptUrl`/`receiptPublicId` → mảng `receipts[]`; action sửa/xoá dọn ảnh Cloudinary theo diff sau khi commit. `ImageUpload` nhận mảng, upload song song; `ReceiptViewer` (Dialog + Carousel + `react-zoom-pan-pinch`, nạp `next/dynamic`) mở từ danh sách và thumbnail trong form.

**Tech Stack:** Next.js 16, React 19, Mongoose 8, Zod 4, shadcn (Dialog, Popover, Carousel/Embla), `react-zoom-pan-pinch`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-transaction-multi-receipts-design.md`

## Global Constraints

- `RECEIPT_MAX_COUNT = 5`; zoom trong `[ZOOM_MIN = 1, ZOOM_MAX = 5]`.
- Transformation Cloudinary: hiển thị `c_limit,w_1600,q_auto,f_auto`; tải về `fl_attachment`; chèn ngay sau `/image/upload/`; URL không phải `https://res.cloudinary.com/` hoặc không có `/image/upload/` → trả nguyên (như `receiptThumbUrl`).
- Server luôn dựng `url` từ `publicId`; một ảnh không hợp lệ → từ chối cả request.
- Xoá ảnh trên Cloudinary chỉ **sau khi** transaction Mongo commit; lỗi xoá chỉ `console.error`.
- Chuỗi: "Tối đa 5 ảnh mỗi giao dịch", "Ảnh hoá đơn bị trùng", "Ảnh hoá đơn không hợp lệ", "Chỉ thêm được {N} ảnh nữa", "Đã đủ 5 ảnh", "{n}/5 ảnh", "Tải ảnh thất bại, thử lại", "Tải ảnh", "Không tải được ảnh", "Thử lại", "Kéo thả, dán (Ctrl+V) hoặc bấm để chọn ảnh".
- Test chạy bằng `npm test` (không gọi `npx vitest`); lint chỉ trên file đã sửa (`npm run lint` có lỗi sẵn từ trước).

## Review Focus

- Hai upload song song xong sau khi người dùng vừa bỏ một ảnh → không ảnh nào bị mất / ảnh đã bỏ không quay lại (append dựa trên danh sách **mới nhất**, không phải closure cũ). (Test `appendReceipt` Task 1 + Task 3 Step 2.)
- Đang có 2 ảnh + 2 file đang upload, chọn thêm 3 file → chỉ nhận 1 (đếm cả file đang upload). (Test `takeAvailable` Task 1 + Task 3 Step 2.)
- Sửa giao dịch không đổi ảnh → không ảnh nào bị xoá trên Cloudinary. (Test `removedReceiptIds` Task 1.)
- Client gửi 6 ảnh hoặc 2 ảnh trùng `publicId` → lỗi tiếng Việt, không lưu. (Test schema Task 2.)
- Đang zoom > 1× mà vuốt / bấm ← → → không chuyển ảnh. (Thử tay Task 4.)

---

### Task 1: Hàm thuần

**Files:**
- Modify: `lib/receipt-image.ts`, `lib/receipt-image.test.ts`, `lib/cloudinary.ts`, `lib/cloudinary.test.ts`

**Interfaces:**
- Produces (`lib/receipt-image.ts`):
  - `RECEIPT_MAX_COUNT = 5`, `ZOOM_MIN = 1`, `ZOOM_MAX = 5`
  - `takeAvailable<T>(files: T[], currentCount: number, max = RECEIPT_MAX_COUNT): { accepted: T[]; overflow: number; room: number }` — `room = max(0, max - currentCount)`
  - `appendReceipt(list: ReceiptImage[], image: ReceiptImage, max = RECEIPT_MAX_COUNT): ReceiptImage[]` — bỏ qua nếu trùng `publicId` hoặc đã đủ `max`
  - `removeReceipt(list: ReceiptImage[], publicId: string): ReceiptImage[]`
  - `removedReceiptIds(old: { publicId: string }[], next: { publicId: string }[]): string[]`
  - `receiptDisplayUrl(url: string): string`, `receiptDownloadUrl(url: string): string`
  - `clampZoom(scale: number): number`
  - `pickImagesFromClipboard(data: { files: ArrayLike<File> } | null): File[]` (giữ `pickImageFromClipboard` đến Task 3)
  - `overflowMessage(room: number): string` — `room === 0` → `"Đã đủ 5 ảnh"`, khác → `"Chỉ thêm được {room} ảnh nữa"`
- Produces (`lib/cloudinary.ts`): `resolveReceipts(userId: string, list: { url: string; publicId: string }[]): ReceiptImage[] | null`

- [ ] **Step 1: Test** (thêm vào hai file test)
  ```ts
  takeAvailable(["a","b","c"], 3) → { accepted: ["a","b"], overflow: 1, room: 2 }
  takeAvailable(["a"], 5) → { accepted: [], overflow: 1, room: 0 }
  takeAvailable(["a"], 7) → room 0 (không âm)
  appendReceipt([x], y) → [x, y]; appendReceipt([x], x) → [x]; appendReceipt(5 ảnh, y) → 5 ảnh
  removeReceipt([x, y], x.publicId) → [y]
  removedReceiptIds([x, y], [y]) → [x.publicId]; removedReceiptIds([x, y], [y, x]) → []
  receiptDisplayUrl("https://res.cloudinary.com/demo/image/upload/v1/a/b.jpg")
    === "https://res.cloudinary.com/demo/image/upload/c_limit,w_1600,q_auto,f_auto/v1/a/b.jpg"
  receiptDownloadUrl(cùng URL) === ".../image/upload/fl_attachment/v1/a/b.jpg"
  receiptDisplayUrl("https://example.com/x.jpg") === nguyên URL
  clampZoom(0.5) === 1; clampZoom(9) === 5; clampZoom(2.5) === 2.5
  pickImagesFromClipboard({ files: [png, txt, jpg] }) → [png, jpg]; null → []
  overflowMessage(0) === "Đã đủ 5 ảnh"; overflowMessage(3) === "Chỉ thêm được 3 ảnh nữa"
  resolveReceipts(user, []) → []
  resolveReceipts(user, [own1, own2]) → url dựng lại từ publicId, đúng thứ tự
  resolveReceipts(user, [own1, otherUser]) → null
  resolveReceipts(user, [{ url: "", publicId: "" }]) → null
  ```
- [ ] **Step 2:** `npm test` → FAIL (chưa có hàm).
- [ ] **Step 3:** Implement. `receiptDisplayUrl`/`receiptDownloadUrl`/`receiptThumbUrl` dùng chung một helper nội bộ `withTransform(url, transform)`. `resolveReceipts`: mỗi phần tử phải có cả `url` và `publicId` không rỗng rồi qua `resolveReceipt`.
- [ ] **Step 4:** `npm test` → PASS toàn bộ.
- [ ] **Step 5: Commit** — `feat(receipts): helpers for multiple receipts and viewer`

### Task 2: Data model + server sang `receipts[]`

**Files:**
- Modify: `models/transaction.ts`, `types/index.ts`, `lib/validations/transaction.ts`, `actions/transactions.ts`, `actions/savings.ts`, `actions/wallets.ts`, `app/api/import/transactions/route.ts`, `lib/bulk-rows.ts`, `lib/bulk-rows.test.ts`, `components/transactions/transaction-single-form.tsx`, `components/transactions/transaction-bulk-row.tsx`, `components/transactions/transaction-list.tsx`
- Create: `lib/validations/transaction.test.ts`

**Interfaces:**
- Consumes: `resolveReceipts`, `removedReceiptIds`, `RECEIPT_MAX_COUNT` (Task 1).
- Produces: `ITransaction.receipts: { url: string; publicId: string }[]`; `TransactionClient.receipts: ReceiptImage[]`; payload create/update có `receipts: ReceiptImage[]`; `BulkRow.receipts: ReceiptImage[]`.

- [ ] **Step 1: Test** `lib/validations/transaction.test.ts` (payload expense hợp lệ tối thiểu + `receipts`):
  - 6 ảnh → `issues[0].message === "Tối đa 5 ảnh mỗi giao dịch"`
  - 2 ảnh cùng `publicId` → `"Ảnh hoá đơn bị trùng"`
  - không gửi `receipts` → `data.receipts` là `[]`
  - `lib/bulk-rows.test.ts`: đổi `receipt` → `receipts`; dòng chỉ có `receipts: [x]` không blank; `toPayloads` gửi `receipts: [x]`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Schema: bỏ `receiptUrl`/`receiptPublicId` và refine ghép cặp; thêm `receipts: z.array(z.object({ url: z.string(), publicId: z.string() })).max(RECEIPT_MAX_COUNT, "Tối đa 5 ảnh mỗi giao dịch").optional().default([])`; refine trùng `publicId` (path `["receipts"]`). Model: `receipts: { type: [new Schema({ url: String, publicId: String }, { _id: false })], default: [] }`. Types + `bulk-rows` theo Interfaces.
- [ ] **Step 4:** Actions:
  - `resolveReceiptOrFail` → dùng `resolveReceipts(userId, input.receipts)`, trả `{ receipts } | { error: "Ảnh hoá đơn không hợp lệ" }`.
  - Tạo 1 / form bảng: ghi `receipts`.
  - Sửa: `const removed = removedReceiptIds(existing.receipts, receipts)`; gán `existing.receipts = receipts`; sau transaction `await Promise.all(removed.map(destroyReceipt))`.
  - Xoá: `txs.flatMap((tx) => tx.receipts.map((r) => r.publicId))` → `destroyReceipt`.
  - `actions/savings.ts`, `actions/wallets.ts`, import route: `receipts: []`.
- [ ] **Step 5:** Client tạm (Task 3 thay hẳn): form 1 giao dịch giữ state `receipts: ReceiptImage[]` khởi tạo từ `transaction?.receipts ?? []`, truyền `value={receipts[0] ?? null}` / `onChange={(r) => setReceipts(r ? [r] : [])}` cho `ImageUpload` cũ, payload gửi `receipts`; dòng bảng tương tự với `row.receipts`. Danh sách: kẹp giấy dùng `item.receipts[0]?.url` (giữ `window.open` đến Task 4).
- [ ] **Step 5b:** `grep -rn "receiptUrl\|receiptPublicId" --include=*.ts --include=*.tsx actions app components lib models types` → không còn (trừ `lib/cloudinary.ts` nội bộ `resolveReceipt` nếu vẫn trả tên cũ — đổi nó trả `ReceiptImage | null` cho thống nhất và cập nhật test).
- [ ] **Step 6:** `npm test && npx tsc --noEmit` → PASS / chỉ lỗi `.next/types` có sẵn; eslint các file đã sửa sạch.
- [ ] **Step 7: Commit** — `feat(receipts): store up to 5 receipts per transaction`

### Task 3: `ImageUpload` nhiều ảnh

**Files:**
- Modify: `components/image-upload.tsx`, `components/transactions/transaction-single-form.tsx`, `components/transactions/transaction-bulk-row.tsx`, `lib/receipt-image.ts` (xoá `pickImageFromClipboard` + test của nó)

**Interfaces:**
- Consumes: `takeAvailable`, `appendReceipt`, `removeReceipt`, `pickImagesFromClipboard`, `overflowMessage`, `receiptThumbUrl` (Task 1).
- Produces:
  ```ts
  interface ImageUploadProps {
    value: ReceiptImage[];
    onChange: (next: ReceiptImage[]) => void;
    onUploadingChange?: (uploading: boolean) => void;
    pasteScope?: "document" | "container";
    size?: "default" | "compact";
    max?: number;
  }
  ```

- [ ] **Step 1:** State: `pending: { key: string; progress: number }[]`; `valueRef` cập nhật mỗi render với `value`; `xhrsRef: Set<XMLHttpRequest>` (abort hết khi unmount). Bỏ `busyRef`.
- [ ] **Step 2:** `addFiles(files: File[])`: lọc `validateReceiptFile` (toast lỗi từng file) → `takeAvailable(valid, value.length + pending.length, max)`; `overflow > 0` → `toast(overflowMessage(room))`; mỗi file accepted upload song song (ký riêng `getReceiptUploadSignatureAction()` mỗi file); xong → `onChange(appendReceipt(valueRef.current, image, max))` nếu còn mounted; lỗi → `"Tải ảnh thất bại, thử lại"`. `onUploadingChange(pending.length > 0)` qua effect khi số pending đổi giữa 0 và > 0.
- [ ] **Step 3:** Input `multiple`; drop lấy mọi file; paste dùng `pickImagesFromClipboard`.
- [ ] **Step 4:** `size="default"`: lưới `size-20` các thumbnail (bấm → mở viewer từ Task 4; trong Task 3 tạm mở `url` tab mới, nút ✕ → `onChange(removeReceipt(value, publicId))`), ô tạm có `Progress` cho mỗi pending, ô thêm (dashed, text "Kéo thả, dán (Ctrl+V) hoặc bấm để chọn ảnh") khi `value.length + pending.length < max`; dòng đếm `"{n}/5 ảnh"`.
- [ ] **Step 5:** `size="compact"`: không ảnh & không pending → nút icon `ImagePlus` mở chọn file; có ảnh → nút thumbnail đầu `size-9` + badge số lượng mở `Popover` chứa lưới `default` (cùng instance state — render lưới từ cùng component, không mount `ImageUpload` thứ hai); pending → vòng `Loader2` quay trên ô.
- [ ] **Step 6:** Forms: bỏ adapter tạm của Task 2, truyền thẳng `value={receipts}` / `onChange={setReceipts}` và `value={row.receipts}` / `onChange={(receipts) => onChange({ receipts })}`.
- [ ] **Step 7:** `npm test && npx tsc --noEmit` + eslint file đã sửa → sạch.
- [ ] **Step 8: Commit** — `feat(receipts): upload up to 5 images with parallel progress`

### Task 4: `ReceiptViewer`

**Files:**
- Create: `components/ui/carousel.tsx` (`npx shadcn@latest add carousel`), `components/receipt-viewer.tsx`, `components/receipt-viewer-inner.tsx`
- Modify: `package.json` (`react-zoom-pan-pinch`, `embla-carousel-react` do shadcn thêm), `components/image-upload.tsx`, `components/transactions/transaction-list.tsx`

**Interfaces:**
- Consumes: `receiptDisplayUrl`, `receiptDownloadUrl`, `receiptThumbUrl`, `clampZoom`, `ZOOM_MIN`, `ZOOM_MAX` (Task 1); `ImageUpload` (Task 3).
- Produces: `ReceiptViewer({ images: ReceiptImage[]; open: boolean; onOpenChange: (open: boolean) => void; initialIndex?: number })`.

- [ ] **Step 1:** `npx shadcn@latest add carousel` và `npm i react-zoom-pan-pinch` → kiểm tra `package.json` có `embla-carousel-react`, `react-zoom-pan-pinch`.
- [ ] **Step 2:** `receipt-viewer.tsx`: `Dialog` (content gần full màn hình, mobile full), render `ReceiptViewerInner` qua `next/dynamic` `ssr: false` chỉ khi `open`.
- [ ] **Step 3:** `receipt-viewer-inner.tsx`:
  - `Carousel` với `opts={{ startIndex: initialIndex, watchDrag: scale <= 1 }}` và `setApi`; theo dõi `selectedScrollSnap()` cho bộ đếm `"{i+1} / {n}"`; `api.reInit({ watchDrag })` khi `scale` vượt/về 1.
  - Mỗi slide `TransformWrapper` (`minScale={ZOOM_MIN}`, `maxScale={ZOOM_MAX}`, `doubleClick` bật, `onTransformed` → `setScale(clampZoom(state.scale))`); giữ ref các wrapper để nút −/+/100% gọi `zoomOut`/`zoomIn`/`resetTransform` trên slide hiện tại; đổi slide → `resetTransform` slide trước.
  - `<img src={receiptDisplayUrl(url)}>`; `onError` → "Không tải được ảnh" + nút "Thử lại" (đổi `key` để tải lại).
  - Thanh trên: bộ đếm, −, +, 100%, `<a href={receiptDownloadUrl(url)} download>` "Tải ảnh", Đóng. Nút trước/sau và dải thumbnail (`receiptThumbUrl`, viền `ring-2` ảnh hiện tại) chỉ khi ≥ 2 ảnh.
  - Bàn phím (`onKeyDown` trên content): ←/→ → `scrollPrev/Next` chỉ khi `scale <= 1`; `+`/`=`, `-`, `0` → zoom.
- [ ] **Step 4:** Nối: `ImageUpload` giữ state `previewIndex: number | null`; bấm thumbnail (cả trong Popover) → `setPreviewIndex(i)`, render `ReceiptViewer images={value} initialIndex={previewIndex}`; bỏ mở tab mới tạm của Task 3. `transaction-list.tsx`: kẹp giấy + số ảnh khi `receipts.length > 1`, `onClick` `stopPropagation` → mở `ReceiptViewer` ảnh đầu; bỏ `window.open`.
- [ ] **Step 5:** `npm test && npx tsc --noEmit` + eslint file đã sửa → sạch.
- [ ] **Step 6: Thử tay** spec §6 kịch bản 1–6 và Review Focus #5.
- [ ] **Step 7: Commit** — `feat(receipts): carousel viewer with zoom and download`
