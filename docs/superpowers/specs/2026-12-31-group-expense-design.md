# Chi tiêu nhóm

- **Ngày:** 2026-12-31
- **Trạng thái:** Đã duyệt
- **Giao diện:** đã duyệt, màn 31–44 ([người tạo](../../design/figma-plugin/preview-4.png), [điện thoại](../../design/figma-plugin/preview-5.png), [máy tính](../../design/figma-plugin/preview-6.png)); nguồn vẽ: `docs/design/figma-plugin/src/group.js`

## 1. Mục tiêu

Một nhóm cùng ghi chi tiêu vào một bảng giống Excel qua một link, thấy thay đổi của nhau ngay, và biết cuối cùng ai phải trả ai bao nhiêu.

Hoàn thành khi: người tạo gửi link, ba người khác mở không cần tài khoản, chọn tên, cùng nhập; mọi máy hiện cùng số liệu; tổng từng người và bảng "Ai trả tiền cho ai" khớp tới từng đồng.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Realtime | Dịch vụ ngoài. Dữ liệu vẫn lưu ở MongoDB |
| Link | Một link mỗi nhóm. Người tạo chọn chế độ **Người đọc** hoặc **Người chỉnh sửa**, máy đang mở đổi theo ngay |
| Đăng nhập | Không bắt buộc. Mọi trang mở từ link có nút "Đăng nhập" |
| Đếm người | Chọn tên khi vào. Hết tên thì báo "Đã đủ người" |
| Người đọc | Mở là xem, không chọn tên, không chiếm chỗ |
| Nhập liệu | Thẳng trên ô, cả máy tính và điện thoại. Không có form riêng |
| Chia tiền | Chia đều; ô nhập tay giữ nguyên, phần dư chia cho các ô còn lại; nhập 0 là không chia |
| Có quỹ | Ai dương trả vào quỹ, ai âm được quỹ hoàn |
| Không có quỹ | Trả trực tiếp cho nhau |

Yêu cầu ban đầu là người chưa đăng nhập hiện "Anonymous". Vì ai sửa cũng phải chọn tên, ô đang sửa luôn hiện tên đã chọn.

**Giả định:** bảng nhóm tách riêng, không tạo giao dịch, không đổi số dư ví hay thu/chi cá nhân của ai.

## 3. Cách tính (`lib/group-split.ts`, hàm thuần)

Mọi số là số nguyên VND.

**Chia một dòng.** Tổng các ô nhập tay là `T`, số tiền dòng là `A`, còn `n` ô tự chia:

- `n > 0` và `T ≤ A`: mỗi ô tự chia nhận `floor((A − T) / n)`; phần lẻ cộng 1 ₫ lần lượt cho các ô tự chia theo thứ tự cột. Tổng dòng luôn đúng bằng `A`.
- `n = 0` và `T = A`: hợp lệ.
- Còn lại là **dòng lỗi**: "Tổng phần chia lớn hơn số tiền" hoặc "Tổng phần chia chưa bằng số tiền".

Dòng lỗi và dòng chưa chọn người chi vẫn được lưu, tô nền cảnh báo, và **không tính** vào dòng tổng lẫn bảng thanh toán. Khi có dòng như vậy, trên dòng tổng hiện "N dòng chưa hợp lệ, chưa tính vào tổng". Dòng chưa nhập số tiền coi như 0 ₫, không báo lỗi.

**Các dòng tổng:**

| Dòng | Mỗi người | Cột Số tiền |
|---|---|---|
| Tổng cộng | Tổng phần chia | Tổng số tiền |
| Đã góp quỹ (chỉ khi bật quỹ) | Mức góp mỗi người | Mức góp × số người |
| Đã trả | Tổng các dòng người đó chi, không tính dòng chi từ quỹ | Tổng cột |
| Cần bù thêm | Tổng cộng − Đã góp − Đã trả | Để trống |

Số âm ở "Cần bù thêm" là được nhận lại.

**Ai trả tiền cho ai:**

- **Có quỹ:** mỗi người dương một dòng "X trả quỹ", mỗi người âm một dòng "Quỹ hoàn X". Các dòng trả vào xếp trước. Xong hết thì quỹ về 0 ₫. Chi từ quỹ vượt số đã góp thì cảnh báo "Quỹ đang âm …".
- **Không có quỹ:** lặp lại việc cho người thiếu nhiều nhất trả người được nhận nhiều nhất. Tối đa `số người − 1` lượt.
- Ai bằng 0 không hiện. Không còn ai thì hiện "Không ai phải trả ai".

## 4. Dữ liệu

### 4.1 `models/expense-group.ts`

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `ownerId` | ObjectId | Người tạo |
| `name` | string, 1–60 | |
| `linkToken` | string, unique | 128 bit ngẫu nhiên, base64url |
| `channelKey` | string | Ngẫu nhiên, đổi cùng lúc với link |
| `mode` | `read` \| `edit` | Mặc định `edit` |
| `members` | 2–20 phần tử | `{ _id, name (1–30), userId \| null, deviceHash \| null, joinedAt \| null }` |
| `fundEnabled`, `fundPerPerson` | boolean, số nguyên | Bật quỹ thì mức góp > 0 |
| `version` | số nguyên | Tăng 1 sau mỗi lần nhóm hoặc bảng thay đổi |

Thành viên đầu tiên là người tạo, luôn gắn `userId` của họ. Tên không trùng nhau trong nhóm (so như phần gom tên của Ghi nợ). Tối đa 50 nhóm mỗi người dùng.

`linkToken` lưu nguyên văn vì người tạo cần xem lại link. Không ghi link vào log.

### 4.2 `models/group-expense.ts`

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `groupId` | ObjectId | Index `{ groupId, _id }` |
| `date` | `YYYY-MM-DD`, ngày VN | Cho phép ngày sau hôm nay (đặt trước) |
| `payer` | id thành viên \| `"fund"` \| `null` | |
| `what` | string, tối đa 200 | |
| `amount` | số nguyên ≥ 0 | |
| `shares` | map id thành viên → số nguyên ≥ 0 | Chỉ chứa ô **nhập tay**. Ô tự chia không lưu, luôn được tính lại |

Tối đa 500 dòng mỗi nhóm. Thứ tự dòng là thứ tự tạo; STT tính khi hiển thị. `_id` do máy người dùng sinh, nên gửi lại do mạng chập chờn không tạo dòng trùng.

## 5. Quyền

Mọi thao tác đi qua một hàm `resolveGroupAccess` (`lib/group-access.ts`), trả về vai trò:

| Vai trò | Khi nào | Được làm |
|---|---|---|
| Người tạo | Đăng nhập và là `ownerId` | Tất cả, ở cả hai chế độ |
| Người sửa | Có link, chế độ `edit`, đã nhận một tên | Thêm, sửa, xoá dòng |
| Chưa có tên | Có link, chế độ `edit`, còn tên trống | Chỉ thấy tên nhóm và danh sách tên để chọn |
| Đủ người | Có link, chế độ `edit`, hết tên trống | Chỉ thấy trang "Đã đủ người" |
| Người đọc | Có link, chế độ `read` | Xem bảng và bảng thanh toán |

Server kiểm tra lại ở **mỗi** lần ghi; giao diện chỉ phản ánh.

**Nhận diện người vào link:**

- Mở link mà chưa giữ tên nào, server đặt cookie `group_device` (256 bit ngẫu nhiên, `httpOnly`, `secure`, `sameSite=lax`, 400 ngày) khi trang xin giấy phép realtime, kể cả khi chưa cấu hình Ably. Nhờ vậy máy có cookie trước khi chọn tên: mất câu trả lời thì chọn lại vẫn được nhận ra. Chọn tên thì lưu mã băm SHA-256 của cookie vào thành viên (chưa có cookie thì đặt lúc này). Một cookie dùng cho mọi nhóm.
- Nếu đang đăng nhập, thành viên còn được gắn `userId`, nên đổi máy vẫn vào được.
- Chọn tên trước rồi mới đăng nhập: lần mở lại nhóm sẽ gắn tài khoản vào tên đó, trừ khi tài khoản đã có tên khác trong nhóm; khi ấy dùng tên của tài khoản.
- Hai người chọn cùng một tên cùng lúc: cập nhật có điều kiện "tên còn trống", người sau nhận "Tên này vừa có người chọn".

**Người tạo quản lý:**

- **Gỡ** xoá `deviceHash` và `userId` của thành viên. Số liệu giữ nguyên, tên trống trở lại. Người bị gỡ còn link vẫn chọn lại tên được; muốn chặn hẳn thì đổi link.
- **Đổi link mới** thay `linkToken` và `channelKey`. Link cũ hiện "Link này không còn dùng được". Tên đã nhận giữ nguyên, nên mọi người mở link mới là vào thẳng.
- Người tạo mở link của chính mình thì chuyển tới trang nhóm trong app.

**Đổi chế độ:** lưu xong là báo cho mọi máy. Sang Người đọc: ô khoá ngay, hiện dòng báo; ô đang gõ dở không được lưu và có thông báo. Sang Người chỉnh sửa: ai có tên thì sửa được, ai chưa thì chuyển sang chọn tên.

## 6. Realtime

Dùng **Ably**, gói miễn phí: 500 kết nối cùng lúc, 500 người dùng/tháng, 6 triệu tin/tháng, không cần thẻ (theo trang giá của Ably, xem ngày viết spec). Phương án còn lại là Pusher: theo trang giá là 100 kết nối và 200 nghìn tin/ngày. Ably cho nhiều kết nối hơn.

- **Kênh:** `group:<channelKey>`. Đổi link là đổi kênh, nên giấy phép cũ vô dụng ngay.
- **Báo thay đổi:** chỉ **server** được gửi, sau khi ghi xong, nội dung chỉ có `{ version }`. Máy nhận được thì tải lại bảng từ server. Tên, số tiền, ghi chú không đi qua Ably.
- **Ai đang ở ô nào:** dùng presence của Ably, nội dung là `{ rowId, column }`. `clientId` do server cấp theo id thành viên, máy khác tra tên từ danh sách thành viên, nên không giả tên người khác được.
- **Giấy phép:** server cấp token 1 giờ cho đúng một kênh. Ai cũng được nghe và có presence. Không máy nào được tự gửi tin.
- **Ai đang xem (bổ sung 2027-01-02):** đếm mọi người đang mở link, cả hai trang và cả trên điện thoại; chạm vào thì hiện danh sách tên, ai "đang sửa". Người đọc và người chưa chọn tên là "Khách", đếm theo thiết bị, không mang vị trí ô. Tên ở ô nằm ngoài mép trên của ô như Google Sheets, riêng dòng đầu nằm dưới ô.
- **Thư viện:** trình duyệt dùng `@ably/pubsub-device`; tài khoản tính theo người dùng/tháng từ chối gói `ably` cũ (lỗi 40168).
- **`clientId` ổn định theo thành viên hoặc theo máy** để không tốn hạn mức người dùng/tháng.
- **Khi Ably lỗi, hết hạn mức hoặc chưa cấu hình:** bảng vẫn dùng được, tự tải lại mỗi 10 giây khi tab đang mở, và không hiện tên ở ô. Gửi báo thay đổi thất bại không làm hỏng lần ghi.
- Nối lại mạng hoặc quay lại tab thì tải lại một lần.

Biến môi trường mới: `ABLY_API_KEY`, chỉ dùng ở server.

## 7. Sửa cùng lúc

- Mỗi lần rời ô chỉ gửi và chỉ ghi **ô đó**, nên hai người sửa hai ô khác nhau của một dòng không đè nhau.
- Cùng một ô: không khoá, tên hiện sẵn để tránh nhau, người lưu sau thắng.
- Dữ liệu mới về không thay chữ trong ô đang gõ.
- Dòng đã bị người khác xoá: "Dòng này vừa bị xoá", ô đang gõ đóng lại.
- Lưu thất bại do mạng: ô giữ chữ đã gõ, đánh dấu "Chưa lưu", chạm để thử lại.
- Ghi dòng và tăng `version` nằm trong một transaction có điều kiện kiểm tra quyền, để người vừa bị chuyển sang Người đọc không ghi lọt.

## 8. Giao diện

**Trong app (cần đăng nhập):**

- `/groups`: danh sách nhóm mình tạo. Lối vào ở thanh bên và tab "Thêm".
- `/groups/[id]`: bảng chi. Có "Sửa nhóm", "Chia sẻ", "Xoá nhóm" (hỏi lại; xoá cả các dòng).
- Tạo, sửa và chia sẻ theo màn 32–35. Tạo xong mở luôn trang chia sẻ.

**Từ link:** `/nhom/<token>`, ngoài `AppShell`, `proxy.ts` cho qua. Trang có `noindex` và không gửi địa chỉ trang sang nơi khác. "Đăng nhập" dẫn tới `/login?callbackUrl=/nhom/<token>`.

**Bảng trên máy tính:** cột STT, Ngày chi, Người chi, Mục, Số tiền, từng người, nút xoá. Dòng tổng dính dưới bảng khi cuộn; nhiều người thì cuộn ngang, cột tới Mục đứng yên.

- Bấm ô là gõ. `Tab`/`Shift+Tab` sang ô bên, `Enter` xuống ô dưới, `Esc` bỏ thay đổi. `Enter` ở dòng cuối thêm dòng mới.
- Ô tiền nhận phép tính như các ô tiền khác của app.

**Bảng trên điện thoại:** STT và Mục đứng yên; thứ tự cột cuộn ngang là Số tiền, Người chi, Ngày, từng người. Ô tiền dùng bàn phím số của app, có "Ô tiếp" và "Xong"; các dòng tổng ẩn khi đang gõ. Chạm STT để xoá dòng.

**Chung:**

- "Thêm dòng" điền sẵn ngày hôm nay và tên mình ở Người chi.
- Ô nhập tay có chấm cam. Xoá trống ô thì trở lại tự chia. Trình đọc màn hình đọc "nhập tay".
- Xoá dòng có "Hoàn tác" trên máy người xoá.
- Người chi chỉ có "Quỹ" khi bật quỹ.

## 9. Sửa nhóm

- Đổi tên nhóm, tên người, mức góp: bất kỳ lúc nào, bảng tính lại.
- Thêm người: các ô tự chia của **mọi** dòng được chia lại.
- Bớt người: không được nếu người đó là Người chi hoặc có ô nhập tay (kể cả 0) ở dòng nào; báo rõ số dòng. Không bớt được người tạo.
- Tắt quỹ: không được khi còn dòng chi từ quỹ, báo "Còn N dòng chi từ quỹ, hãy đổi người chi trước".

Các kiểm tra này nằm trong cùng transaction với lần ghi, vì người khác có thể đang nhập.

## 10. Kiểm thử

- **Unit:** chia lẻ đồng, nhập tay, nhập 0, dòng lỗi, dòng tổng, thanh toán có và không có quỹ, quỹ âm. Kiểm tra với dữ liệu ngẫu nhiên: tổng phần chia bằng số tiền, sau thanh toán ai cũng về 0.
- **Database tạm:** từng vai trò ở từng chế độ; hai người nhận một tên cùng lúc; ghi khi vừa đổi chế độ; sửa hai ô cùng dòng cùng lúc; bớt người và tắt quỹ khi có dòng mới chen vào; link cũ sau khi đổi; không đọc hoặc ghi được nhóm khác.
- **Trình duyệt:** hai đến ba trình duyệt cùng mở một nhóm; điện thoại 390px và máy tính 1440px; sáng và tối; chế độ dự phòng khi không có Ably.
- **Ably thật:** cần `ABLY_API_KEY`. Chưa có khoá thì phần này chỉ kiểm tra được với bản giả lập, và kết quả sẽ ghi rõ như vậy.

## 11. Ngoài phạm vi

Ghi khoản nhóm vào ví cá nhân, đánh dấu đã chuyển tiền, mức góp quỹ khác nhau từng người, nhiều loại tiền, ảnh hoá đơn, xuất Excel, lịch sử ai sửa gì, thông báo đẩy, chuyển quyền người tạo.

## 12. Việc của người dùng

Tạo tài khoản Ably, tạo khoá API, đặt `ABLY_API_KEY` vào `.env.local` và Vercel. Chưa có khoá vẫn code và chạy được ở chế độ tải lại 10 giây.
