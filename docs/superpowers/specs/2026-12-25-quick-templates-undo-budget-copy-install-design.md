# Mẫu ghi nhanh, dùng lại ngân sách, cài lên màn hình chính, hoàn tác khi xóa

- **Ngày:** 2026-12-25
- **Trạng thái:** Đã duyệt
- **Thiết kế giao diện:** màn 01, 03, 07, 12, 13 trong `docs/design/figma-plugin/`

## 1. Mục tiêu

| Tính năng | Kết quả mong muốn |
|---|---|
| Hoàn tác khi xóa | Lỡ xóa một hay nhiều giao dịch thì lấy lại được ngay, đủ ảnh hoá đơn, số dư ví đúng |
| Mẫu ghi nhanh | Khoản hay lặp ghi xong bằng một lần chạm |
| Dùng lại ngân sách | Sang tháng mới, chép ngân sách cũ bằng một nút |
| Cài lên màn hình chính | Mở app từ icon riêng, toàn màn hình |

Bốn phần độc lập, trừ một chỗ: mẫu ghi nhanh dùng chung nút "Hoàn tác". Vì vậy làm **hoàn tác trước**.

## 2. Quyết định chính

| Vấn đề | Quyết định | Lý do |
|---|---|---|
| Cách hoàn tác | Chuyển giao dịch sang bảng `deletedtransactions`, hoàn tác thì chuyển về | Thêm cờ "đã xóa" vào `transactions` buộc sửa mọi truy vấn; sót một chỗ là sai số tiền |
| Thời gian hoàn tác | Nút hiện 8 giây trên thông báo | Đủ để nhận ra lỡ tay. Không có trang "Thùng rác" |
| Ảnh hoá đơn | Giữ trên Cloudinary 24 giờ sau khi xóa rồi mới xóa hẳn | Hiện ảnh bị xóa ngay, hoàn tác sẽ mất ảnh |
| Chạm vào mẫu | Ghi ngay với giờ hiện tại, thông báo có "Hoàn tác" | Theo thiết kế; không hỏi lại |
| Ví/danh mục của mẫu bị xóa | Không chặn việc xóa; mẫu báo "Cần sửa" và không ghi được | Mẫu chỉ là lối tắt, không đáng để cản. Khác khoản định kỳ vì khoản đó tự chạy |
| Nút dùng lại ngân sách | Nằm ở tháng **cần đặt**, chép từ tháng gần nhất có ngân sách | Người dùng nhận ra thiếu ngân sách khi mở tháng mới. Bản vẽ đặt nút ở tháng cũ: "Dùng lại cho tháng 1" |
| Hoạt động không có mạng | Không làm | Ghi tiền khi mất mạng cần đồng bộ, là tính năng riêng |

## 3. Hoàn tác khi xóa

### 3.1 Dữ liệu
Model mới `models/deleted-transaction.ts`:

| Trường | Ghi chú |
|---|---|
| `userId` | |
| `batchId` | Chuỗi ngẫu nhiên, chung cho một lần xóa |
| `deletedAt` | Mốc để dọn |
| `data` | Nguyên bản giao dịch, gồm `_id`, `createdAt`, `receipts`, `recurringId`, `recurringDate` |

Index: `{userId, batchId}` và `{deletedAt}`. Mỗi giao dịch một document để không vượt giới hạn 16 MB khi xóa nhiều.

### 3.2 Xóa
`deleteTransactionsAction` làm trong một transaction MongoDB: đọc giao dịch, hoàn số dư ví, chép sang bảng đã xóa, xóa bản gốc. Trả về `{ deleted, batchId }`.

- Đọc giao dịch **bên trong** transaction. Hiện đọc bên ngoài, nên hai lần xóa cùng lúc có thể hoàn tiền hai lần.
- Không gọi xóa ảnh nữa.

### 3.3 Hoàn tác
`restoreTransactionsAction({ batchId })`, cũng trong một transaction:

1. Đọc các bản ghi của `batchId` thuộc `userId`. Không có → "Không còn hoàn tác được".
2. Kiểm tra mọi ví và danh mục còn tồn tại. Thiếu → "Ví hoặc danh mục của giao dịch đã bị xóa", không khôi phục phần nào.
3. Ghi lại giao dịch với `_id` cũ, tính lại số dư ví, xóa bản ghi trong bảng đã xóa.

Bấm hai lần chỉ khôi phục một lần, vì bước 3 xóa bản ghi trong cùng transaction. Ví đã lưu trữ vẫn khôi phục được, giống cách xóa đang hoàn tiền vào ví đó.

### 3.4 Dọn dẹp
`purgeDeletedTransactions` xóa bản ghi có `deletedAt` quá 24 giờ, sau đó mới xóa ảnh, để không thể khôi phục một giao dịch đã mất ảnh. Gọi khi:
- người dùng mở app (cùng lúc với ghi bù định kỳ), chỉ dữ liệu của người đó;
- cron hằng ngày, cho mọi người, trong thời gian còn lại của lượt chạy.

Trước khi xóa ảnh, kiểm tra không giao dịch nào còn dùng `publicId` đó. Lỗi dọn dẹp chỉ ghi log, không ảnh hưởng người dùng.

### 3.5 Giao diện
- Thông báo: "Đã xóa 3 giao dịch" kèm nút "Hoàn tác", hiện 8 giây. Nút khóa lại sau khi bấm.
- Hoàn tác xong: "Đã khôi phục 3 giao dịch".
- Hộp xác nhận trước khi xóa vẫn giữ.
- Chỉ áp dụng cho xóa giao dịch, không áp dụng cho xóa sổ tiết kiệm, ví, danh mục, khoản định kỳ.

## 4. Mẫu ghi nhanh

### 4.1 Dữ liệu
Model mới `models/quick-template.ts`:

| Trường | Ràng buộc |
|---|---|
| `userId` | |
| `name` | 1–40 ký tự; dùng làm ghi chú của giao dịch |
| `type` | `income` \| `expense` |
| `amount` | > 0 |
| `walletId`, `categoryId` | Của người dùng; ví chưa lưu trữ; danh mục đúng loại |
| `onHome` | Hiện ở Tổng quan, tối đa 3 mẫu |

Tối đa 30 mẫu mỗi người. Sắp xếp theo ngày tạo, mẫu ở Tổng quan lên trước.

### 4.2 Server Actions (`actions/templates.ts`)

| Hàm | Việc làm |
|---|---|
| `listTemplatesAction` | Trả mẫu kèm tên ví, tên/icon/màu danh mục và cờ `broken` |
| `createTemplateAction`, `updateTemplateAction` | Bật `onHome` cho mẫu thứ 4 → "Tổng quan chỉ hiện tối đa 3 mẫu" |
| `deleteTemplateAction` | Không ảnh hưởng giao dịch đã ghi |
| `recordTemplateAction({ id })` | Kiểm tra lại ví/danh mục, tạo giao dịch và trừ số dư trong một transaction, trả `transactionId` |

Số tiền, ví, danh mục luôn lấy từ mẫu trên server, không nhận từ trình duyệt.

### 4.3 Giao diện
- **Tổng quan:** mục "Ghi nhanh" dưới thẻ định kỳ, một hàng tối đa 3 ô, liên kết "Sửa mẫu". Chưa có mẫu ở Tổng quan thì không hiện mục này.
- **Trang `/templates`** (từ tab "Thêm" và thanh bên trên máy tính): danh sách theo màn 03. Chạm vào dòng là ghi ngay. Menu ⋯: "Ghi với số khác", "Sửa", "Xóa".
- **"Ghi với số khác":** mở form thêm giao dịch đã điền sẵn từ mẫu, con trỏ ở số tiền.
- **Form mẫu:** Chi/Thu, tên, số tiền (nhận phép tính), danh mục, ví, công tắc "Hiện ở Tổng quan".
- **Sau khi ghi:** "Đã ghi Cà phê 35.000 ₫" kèm "Hoàn tác" 8 giây; bấm thì xóa giao dịch vừa ghi, không hỏi lại.
- **Chống chạm đúp:** ô bị khóa trong lúc đang ghi. Chạm lại sau đó là ghi lần nữa (uống hai ly cà phê là hợp lệ).
- **Mẫu hỏng:** hiện "Cần sửa" thay cho tên ví; chạm vào mở form sửa.

## 5. Dùng lại ngân sách

### 5.1 Quy tắc
- **Tháng nguồn:** tháng gần nhất trước tháng đang xem, trong vòng 12 tháng, có ít nhất một ngân sách lớn hơn 0.
- Chỉ chép vào danh mục **chưa đặt** (không có, hoặc bằng 0) ở tháng đang xem. Không bao giờ ghi đè số đã đặt.
- Bỏ qua danh mục đã xóa.
- Chỉ dùng được cho tháng hiện tại và các tháng sau.

### 5.2 Server
- `listBudgetsAction` trả thêm `copySource: { year, month, count } | null`; `count` là số danh mục sẽ được chép. Bằng 0 thì là `null`.
- `copyBudgetsAction({ year, month })` tự tìm lại tháng nguồn trên server, chép, trả `{ copied }`. Bấm hai lần cho cùng kết quả.

### 5.3 Giao diện
- **Tháng chưa có ngân sách nào:** nút chính "Dùng lại ngân sách tháng 12", nút phụ "Đặt ngân sách".
- **Tháng đã đặt một phần:** thanh "Dùng lại tháng 12 cho 3 danh mục còn thiếu" dưới thẻ chi tiêu mỗi ngày.
- Xong: "Đã đặt ngân sách cho 5 danh mục".

## 6. Cài lên màn hình chính

### 6.1 Tệp
- `app/manifest.ts`: tên "Sổ thu chi", `display: standalone`, `start_url: /`, màu theo giao diện.
- Icon ví trên nền xanh đậm: 192, 512, 512 maskable và `app/apple-icon.png` 180.
- `proxy.ts`: cho `/manifest.webmanifest` đi qua. Hiện đường dẫn này bị chuyển về trang đăng nhập nên trình duyệt sẽ không đọc được.

### 6.2 Giao diện
Thẻ "Cài lên màn hình chính" ở cuối trang "Thêm", ẩn khi app đang chạy ở dạng đã cài.

| Thiết bị | Khi chạm |
|---|---|
| Android/máy tính dùng Chrome, Edge | Mở hộp thoại cài của trình duyệt |
| iPhone, iPad | Hướng dẫn 3 bước theo màn 13 |
| Trình duyệt khác | Hướng dẫn chung: mở menu trình duyệt, chọn "Thêm vào màn hình chính" |

Trên iPhone, app đã cài có phiên đăng nhập riêng nên cần đăng nhập lại một lần; hướng dẫn có ghi điều này.

## 7. Kiểm thử

| Loại | Nội dung |
|---|---|
| Đơn vị | Chọn tháng nguồn và danh mục cần chép; nhận diện thiết bị; giới hạn mẫu |
| Tích hợp | Xóa rồi hoàn tác: đủ trường, đúng số dư cho thu, chi, chuyển ví; hai lần xóa/hoàn tác cùng lúc; ví hoặc danh mục đã mất; không động dữ liệu của người khác; dọn đúng bản quá hạn và giữ ảnh còn dùng |
| Tích hợp | Ghi từ mẫu đúng số dư; mẫu hỏng bị từ chối; giới hạn 3 và 30; chép ngân sách không ghi đè, chạy hai lần như một |
| Trình duyệt | Cả bốn luồng ở 390 px và máy tính, nền sáng và tối; manifest đọc được khi chưa đăng nhập |

Cần bạn thử trên điện thoại thật: cài lên iPhone/Android và đăng nhập vân tay trong app đã cài.

## 8. Ngoài phạm vi
Thùng rác xem lại giao dịch đã xóa; hoàn tác khi sửa; mẫu chuyển ví; kéo thả sắp xếp mẫu; tạo mẫu từ giao dịch có sẵn; dùng khi mất mạng; thông báo đẩy.

## 9. Thứ tự làm
1. Hoàn tác khi xóa
2. Mẫu ghi nhanh
3. Dùng lại ngân sách
4. Cài lên màn hình chính
