# Trả góp và thông báo đẩy

- **Ngày:** 2026-12-28
- **Trạng thái:** Đã duyệt

## 1. Mục tiêu

Người dùng theo dõi các khoản đang trả góp và được nhắc đúng ngày, để không quên trả và không quên ghi sổ. App chỉ ghi giao dịch khi người dùng xác nhận, và **không bao giờ ghi trùng một kỳ**.

Thông báo đẩy cũng dùng cho giao dịch định kỳ ở chế độ "Nhắc để xác nhận".

Hoàn thành khi: tạo được khoản trả góp, đến ngày thì điện thoại nhận thông báo, chạm vào mở đúng hộp xác nhận, bấm ghi thì có giao dịch, ví bị trừ và tiến độ tăng một kỳ.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Số tiền nhập | **Tổng tiền**, app chia đều; ô phí/lãi mỗi tháng không bắt buộc |
| Số tháng | Chọn 3, 6, 12, 24, 36 hoặc tự nhập (2–120) |
| Kỳ 1 | Đúng ngày bắt đầu. Ngày kết thúc là ngày trả kỳ cuối |
| Khoản đang trả dở | Nhập được. Kỳ đã qua tính là đã trả, không tạo giao dịch, sửa được số kỳ |
| Tất toán sớm | Có, điền sẵn tiền gốc còn lại và sửa được |
| Giờ nhắc | 8h sáng ngày đến hạn, thêm một lần vào hôm sau nếu chưa xác nhận |
| Cách làm | Model và trang riêng, không sửa cách ghi của giao dịch định kỳ |

## 3. Dữ liệu

### 3.1 Model mới `models/installment.ts`

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `userId` | ObjectId | |
| `name` | string, 1–80 ký tự | "iPhone 17" |
| `totalAmount` | số nguyên, không nhỏ hơn `months` | Tiền gốc, chưa gồm phí |
| `months` | số nguyên 2–120 | |
| `monthlyFee` | số nguyên ≥ 0, mặc định 0 | |
| `startDate` | `YYYY-MM-DD`, ngày VN | Ngày trả kỳ 1 |
| `paidCount` | số nguyên 0–`months` | Kỳ kế tiếp luôn là `paidCount + 1` |
| `walletId`, `categoryId` | ObjectId | Danh mục phải là loại chi |
| `status` | `active` \| `completed` | |
| `settledDate` | `YYYY-MM-DD` \| `null` | Có giá trị khi tất toán sớm |

Index `{ userId, status }`. Tối đa 100 khoản mỗi người dùng. Ngày kết thúc, tiền mỗi kỳ và tiền còn lại được tính ra, không lưu.

### 3.2 Thêm vào `Transaction`

- `installmentId: ObjectId | null` và `installmentPeriod: number | null`, mặc định `null`.
- Index unique `{ installmentId, installmentPeriod }`, chỉ áp dụng khi `installmentId` là ObjectId.

Giao dịch cũ không cần chuyển đổi. Danh sách giao dịch hiện biểu tượng trả góp ở các dòng có `installmentId`, giống biểu tượng định kỳ.

### 3.3 Model mới `models/push-subscription.ts`

`userId`, `endpoint` (unique), `keys.p256dh`, `keys.auth`, timestamps. Mỗi thiết bị là một dòng. Đăng ký lại cùng `endpoint` thì chuyển sang người dùng hiện tại. Tối đa 10 thiết bị mỗi người dùng; vượt quá thì bỏ thiết bị cũ nhất.

### 3.4 Model mới `models/reminder-log.ts`

`sourceId`, `period` (ngày của kỳ), `kind` (`due` \| `late`), `createdAt`. Index unique `{ sourceId, period, kind }` để không gửi trùng; tự xoá sau 7 ngày bằng TTL index trên `createdAt`.

### 3.5 Danh mục "Trả góp"

Danh mục chi, icon `MdCreditCard`, màu `#0891b2`. Thêm vào `DEFAULT_CATEGORIES` cho tài khoản mới. Tài khoản cũ được tạo bằng `ensureCategory` khi mở trang Trả góp, nếu chưa có danh mục chi trùng tên. Nếu người dùng xoá danh mục này, nó được tạo lại ở lần mở trang tiếp theo.

## 4. Tính toán — `lib/installment.ts` (hàm thuần)

- **Tiền gốc mỗi kỳ:** `floor(totalAmount / months)`. Kỳ cuối nhận thêm phần dư. Ví dụ 10.000.000đ trong 3 tháng: 3.333.333, 3.333.333, 3.333.334.
- **Tiền phải trả một kỳ:** tiền gốc của kỳ + `monthlyFee`.
- **Ngày trả kỳ n:** `occurrence(startDate, "month", n - 1)` trong `lib/recurrence.ts`. Tháng thiếu ngày thì lấy ngày cuối tháng.
- **Ngày kết thúc:** ngày trả kỳ `months`. Bắt đầu 15/01/2027, 12 tháng thì kết thúc 15/12/2027.
- **Gốc còn lại:** tổng tiền gốc của các kỳ chưa trả.
- **Còn phải trả:** gốc còn lại + `monthlyFee` × số kỳ chưa trả.
- **Số kỳ đã qua:** số kỳ có ngày trả **trước** hôm nay. Kỳ đúng hôm nay vẫn cần xác nhận.
- **Kỳ đến hạn:** các kỳ chưa trả có ngày trả ≤ hôm nay, theo giờ VN.

Sửa số tiền lúc xác nhận chỉ đổi số tiền của giao dịch đó. Kỳ vẫn tính là đã trả đủ và các kỳ sau không đổi.

## 5. Thao tác — `actions/installments.ts`

Mọi action validate bằng `lib/validations/installment.ts`, lọc theo `userId`. Phần ghi nằm ở `lib/installment-records.ts` để test được.

| Thao tác | Quy tắc |
|---|---|
| **Tạo** | Ngày bắt đầu có thể ở quá khứ hoặc tương lai. `paidCount` từ 0 đến `months - 1`. Không ghi giao dịch |
| **Xác nhận kỳ** | Chỉ nhận kỳ `paidCount + 1` và đã đến hạn. Sửa được số tiền (> 0) và ngày (không sau hôm nay; mặc định là ngày của kỳ) |
| **Tất toán** | Lúc nào cũng được khi đang trả, kể cả trước kỳ kế tiếp. Số tiền mặc định là gốc còn lại, ngày mặc định hôm nay. Ghi một giao dịch với kỳ `paidCount + 1`, đặt `completed` và `settledDate`, giữ nguyên `paidCount` |
| **Sửa** | Tên, ví, danh mục, phí và `paidCount` luôn sửa được. Tổng tiền, số tháng, ngày bắt đầu bị khoá khi còn giao dịch gắn với khoản này |
| **Mở lại** | Cho khoản đã tất toán sớm, sau khi đã xoá giao dịch tất toán |
| **Xoá** | Xoá khoản, giữ lại các giao dịch đã ghi |

**Chống ghi trùng:** xác nhận và tất toán chạy trong `withMongoTransaction`. Bước đầu tiên là cập nhật có điều kiện `{ _id, userId, status: "active", paidCount: period - 1 }`; không khớp thì trả "Kỳ này đã được xử lý". Sau đó tạo giao dịch và gọi `applyBalanceDelta`. Index unique là lớp chặn cuối: lỗi trùng khoá nghĩa là kỳ `n` đã có giao dịch (vd xoá giao dịch, sửa giảm số kỳ rồi bấm "Hoàn tác"), khi đó số dư và `paidCount` không đổi, và báo "Kỳ {n} đã có giao dịch. Hãy sửa số kỳ đã trả của khoản này thành {n}." Nếu giao dịch còn lại là giao dịch tất toán (ghi chú kết thúc bằng "(tất toán)", được khôi phục sau khi mở lại) thì báo "Khoản này còn giao dịch tất toán. Hãy xoá giao dịch đó trước."

**Trạng thái:** `paidCount` bằng `months` thì khoản tự chuyển sang `completed`. Sửa `paidCount` xuống thấp hơn thì khoản trở lại `active`. Khoản tất toán sớm không sửa được `paidCount` cho đến khi mở lại.

**Giảm `paidCount`:** bị từ chối nếu còn giao dịch của kỳ lớn hơn số mới, với thông báo yêu cầu xoá giao dịch đó trước. Form gửi kèm `paidCount` lúc mở; nếu đã thay đổi thì trả "Khoản này vừa thay đổi, hãy mở lại để sửa".

**Xoá giao dịch trả góp** hoàn tiền vào ví như giao dịch thường nhưng không giảm `paidCount`. Muốn ghi lại thì sửa `paidCount`.

**Ghi chú của giao dịch:** "iPhone 17 (kỳ 4/12)" hoặc "iPhone 17 (tất toán)".

**Ví và danh mục:** không lưu trữ hay xoá được khi đang dùng cho khoản `active`, giống giao dịch định kỳ. Nếu vẫn không dùng được (vd danh mục bị đổi sang loại thu), xác nhận báo lỗi và yêu cầu sửa khoản.

## 6. Giao diện

**Trang `/installments`**, thêm vào `NAV_ITEMS` và `more-view.tsx`:
- **Đầu trang:** tổng còn phải trả và tổng tiền kỳ tới của các khoản đang trả.
- **Mỗi khoản:** tên, thanh tiến độ "3/12 kỳ", tiền kỳ tới, ngày trả tới, ngày kết thúc. Kỳ đến hạn có nút "Xác nhận"; trễ nhiều kỳ thì ghi "Còn 2 kỳ".
- Khoản hoàn thành nằm ở nhóm riêng bên dưới, ghi "Đã trả xong" hoặc "Đã tất toán".
- Chưa có khoản nào thì hiện lời giới thiệu và nút thêm.

**Form tạo/sửa:** tên, số tiền (`AmountInput`), các nút 3/6/12/24/36 và "Khác", ngày bắt đầu, ngày kết thúc (chỉ xem), phí, ví, danh mục chọn sẵn "Trả góp". Khi ngày bắt đầu ở quá khứ thì hiện ô "Đã trả … kỳ" điền sẵn số kỳ đã qua. Nếu mọi kỳ đều đã qua, ô này điền sẵn `months - 1`. Dòng xem trước: "1.000.000đ × 12 kỳ", kèm tiền kỳ cuối nếu khác.

**Tổng quan:** thẻ "Trả góp đến hạn" cùng kiểu với `RecurringPendingCard`. Thẻ này hiện kể cả khi không bật thông báo.

## 7. Thông báo đẩy

### 7.1 Đăng ký

- `public/sw.js` chỉ xử lý `push` và `notificationclick`, **không** cache trang hay request. `proxy.ts` phải cho qua `sw.js` khi chưa đăng nhập.
- Công tắc "Thông báo nhắc trả" ở Cài đặt, áp dụng cho **thiết bị đang dùng**. Trang Trả góp có lời mời bật khi có khoản đang trả mà thiết bị chưa bật.
- Chỉ xin quyền khi người dùng bấm bật. Đã chặn quyền thì hướng dẫn mở lại trong cài đặt trình duyệt.
- iPhone/iPad chưa mở app từ màn hình chính thì hiện hướng dẫn cài thay cho công tắc (cần iOS 16.4 trở lên).
- Đăng xuất thì huỷ đăng ký của thiết bị đó trước khi kết thúc phiên. Huỷ lỗi vẫn cho đăng xuất.
- Server chỉ nhận `endpoint` dạng `https` thuộc dịch vụ push của Google, Apple, Mozilla và Microsoft, để không bị lợi dụng gửi request tới địa chỉ khác.

### 7.2 Gửi

Cron riêng `/api/cron/reminders`, lịch `0 1 * * *` (8h sáng giờ VN), bảo vệ bằng `CRON_SECRET`. Trên gói Hobby, giờ chạy thực tế có thể lệch trong vòng một giờ.

1. Tìm các kỳ chưa xử lý của người dùng có đăng ký push: khoản trả góp `active` và khoản định kỳ `active` + `confirm`.
2. Kỳ rơi vào hôm nay là `due`, rơi vào hôm qua là `late`. Các kỳ khác không gửi, chỉ hiện trong app.
3. Ghi `reminder-log` trước khi gửi. Trùng khoá nghĩa là đã gửi, bỏ qua.
4. Gộp theo người dùng thành **một** thông báo cho mỗi thiết bị.
5. Dịch vụ push trả 404 hoặc 410 thì xoá đăng ký. Lỗi khác chỉ ghi log, không làm dừng các người dùng khác.

Vì ghi log trước khi gửi, lỗi tạm thời có thể làm mất một lần nhắc nhưng không gửi trùng. Lần nhắc hôm sau và thẻ ở Tổng quan bù cho trường hợp này. Cron dừng trước giới hạn thời gian như `/api/cron/recurring`.

### 7.3 Nội dung

| Trường hợp | Tiêu đề | Nội dung | Mở trang |
|---|---|---|---|
| Một khoản trả góp | Đến hạn trả góp | iPhone 17 · kỳ 4/12 | `/installments?confirm=<id>` |
| Một khoản định kỳ | Khoản định kỳ đến hạn | Tiền nhà | `/recurring?confirm=<id>` |
| Nhiều khoản | Có 3 khoản chờ xác nhận | Tên các khoản, cắt bớt nếu dài | `/` |

Thông báo **không ghi số tiền**, vì nội dung có thể hiện trên màn hình khoá.

Khi chỉ có một khoản và là lần nhắc hôm sau, tiêu đề là "Chưa xác nhận trả góp" hoặc "Chưa xác nhận khoản định kỳ". Tham số `confirm` mở hộp xác nhận của kỳ cũ nhất đang chờ; khoản không còn kỳ chờ thì chỉ mở trang. Mở trang **không** tự ghi giao dịch. `proxy.ts` phải giữ cả query trong `callbackUrl` để đăng nhập xong vẫn tới đúng khoản.

### 7.4 Cấu hình

- Thư viện mới: `web-push`.
- Biến môi trường: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, tuỳ chọn `VAPID_SUBJECT` (mặc định là `appOrigin()`; chạy local cần đặt vì địa chỉ phải là `https:` hoặc `mailto:`).
- Tạo khoá bằng `npx web-push generate-vapid-keys`, dùng cố định: đổi khoá thì mọi thiết bị phải bật lại.
- Thiếu khoá thì giao diện thông báo ẩn đi và cron không gửi. Phần trả góp vẫn hoạt động.

## 8. Kiểm thử

- **Unit (`npm test`):** chia tiền và phần dư, ngày 31, ngày kết thúc, số kỳ đã qua, gốc còn lại, chọn kỳ `due`/`late`, nội dung thông báo, kiểm tra `endpoint`.
- **Integration (`npm run test:integration`):** hai lần xác nhận đồng thời chỉ ghi một giao dịch và trừ ví một lần; kỳ cuối chuyển sang hoàn thành; tất toán và mở lại; khoá trường khi sửa; giảm `paidCount`; chặn xoá ví/danh mục; dữ liệu của người khác; cron chạy hai lần không gửi trùng; xoá đăng ký khi nhận 410. Phần gửi push được thay bằng hàm giả, không gọi mạng.
- **Thử tay:** giao diện trên desktop và mobile. Nhận thông báo thật trên điện thoại cần thử sau khi deploy.

## 9. Ngoài phạm vi

- Lãi tính trên dư nợ giảm dần.
- Trừ nợ trả góp vào tổng số dư.
- Bỏ qua hoặc hoãn một kỳ trả góp.
- Chọn giờ nhắc riêng.
- Dùng app khi không có mạng.
