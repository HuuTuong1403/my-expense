# Ghi nợ

- **Ngày:** 2026-12-31
- **Trạng thái:** Chờ duyệt spec (giao diện đã chốt)
- **Giao diện:** [Figma, màn 17–24](https://www.figma.com/design/F1qZPLliGOB1YdFHujpKIY/My-Expense?node-id=243-1069)

## 1. Mục tiêu

Người dùng ghi lại ai đang nợ mình và mình đang nợ ai, trả dần hoặc tất toán được, và số dư ví luôn khớp với tiền thật đã đưa hoặc nhận.

Hoàn thành khi: ghi được khoản cho vay lấy tiền từ ví, ví bị trừ; ghi trả một phần rồi tất toán, ví được cộng lại đủ; và Thu, Chi, Báo cáo, Ngân sách không đổi trong suốt quá trình đó.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Trả nhiều lần | Có. "Trả một phần" và "Đã tất toán" (trả hết phần còn lại) |
| Tính vào thu/chi | Không. Vẫn đổi số dư ví và hiện trong Giao dịch |
| Ví khi trả | Chọn sẵn ví ban đầu, đổi được, hoặc "Không dùng ví" |
| Danh sách | Gom theo người, chạm để xem từng khoản |
| Ngày hẹn trả | Không bắt buộc. Có thì nhắc 8h sáng hôm đó và thêm một lần hôm sau |
| Tên tab | "Cho vay", "Đi vay", "Đã xong" |
| Lãi | Không tính |
| Số tiền trả | Không vượt quá số còn nợ |

## 3. Cách lưu tiền ra vào ví

Thêm loại giao dịch thứ tư: `type: "debt"`. Tiền ra ghi ở `fromWalletId`, tiền vào ghi ở `toWalletId`; mỗi giao dịch có **đúng một** trong hai, `walletId` và `categoryId` là `null`.

Các cách khác đã cân nhắc:

- **Dùng `income`/`expense` kèm cờ loại trừ:** phải thêm điều kiện vào mọi chỗ tính tổng; sót một chỗ là sai báo cáo.
- **Dùng `transfer` một đầu:** mọi chỗ đang coi chuyển ví là có đủ hai ví sẽ hiển thị sai.

Tổng quan, Báo cáo, Ngân sách, lịch và gợi ý danh mục chỉ cộng `income`/`expense` nên tự bỏ qua `debt`. Lọc theo ví đã tìm cả `fromWalletId` và `toWalletId` nên vẫn thấy giao dịch nợ.

Khoản "Không dùng ví" không tạo giao dịch nào.

## 4. Dữ liệu

### 4.1 Model mới `models/debt.ts`

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `userId` | ObjectId | |
| `direction` | `lend` \| `borrow` | Cho vay / đi vay. Không đổi được sau khi tạo |
| `person` | string, 1–60 ký tự | Bỏ khoảng trắng thừa |
| `amount` | số nguyên > 0 | |
| `date` | `YYYY-MM-DD`, ngày VN | Không sau hôm nay |
| `dueDate` | `YYYY-MM-DD` \| `null` | Không trước `date` |
| `walletId` | ObjectId \| `null` | `null` là không dùng ví |
| `note` | string, tối đa 200 ký tự | |
| `payments` | mảng `{ _id, amount, date, walletId }` | Tối đa 100 lần. `walletId` có thể `null` |
| `paidAmount` | số nguyên ≥ 0 | Luôn bằng tổng `payments` |
| `status` | `active` \| `settled` | `settled` khi `paidAmount` bằng `amount` |

Index `{ userId, status }` và `{ status, dueDate }`. Tối đa 500 khoản mỗi người dùng.

### 4.2 Thêm vào `Transaction`

- `debtId: ObjectId | null` và `debtPaymentId: ObjectId | null`, mặc định `null`. Giao dịch lúc vay có `debtPaymentId` là `null`.
- Index unique `{ debtId, debtPaymentId }`, chỉ áp dụng khi `debtId` là ObjectId.

Giao dịch cũ không cần chuyển đổi.

### 4.3 Nội dung giao dịch

| Trường hợp | Tiền | `note` |
|---|---|---|
| Cho vay | Ra | Cho Lan vay |
| Được trả nợ | Vào | Lan trả nợ |
| Đi vay | Vào | Vay của chị Hà |
| Trả nợ | Ra | Trả nợ chị Hà |

Nếu khoản nợ có ghi chú thì nối thêm " · Mua xe máy". Nhờ vậy ô tìm kiếm và file Excel dùng được mà không cần sửa thêm. Đổi tên người hoặc ghi chú thì cập nhật `note` của mọi giao dịch thuộc khoản đó.

Giờ của giao dịch: ngày là hôm nay thì lấy giờ hiện tại, ngày khác thì dùng `occurredAtOf` như khoản định kỳ.

## 5. Thao tác

`actions/debts.ts` validate bằng `lib/validations/debt.ts` và lọc theo `userId`. Phần ghi nằm ở `lib/debt-records.ts`; phần tính toán thuần ở `lib/debt.ts`.

| Thao tác | Quy tắc |
|---|---|
| **Tạo** | Có ví thì tạo giao dịch và đổi số dư |
| **Trả một phần** | Số tiền từ 1 đến số còn nợ. Ngày từ `date` đến hôm nay. Trả đúng bằng số còn nợ thì khoản tự tất toán |
| **Đã tất toán** | Là một lần trả bằng toàn bộ số còn nợ, ngày hôm nay |
| **Xoá một lần trả** | Bỏ lần trả, xoá giao dịch của nó và hoàn lại số dư. Khoản đã tất toán trở lại đang nợ |
| **Sửa** | Sửa được người, số tiền, ngày vay, hẹn trả, ví, ghi chú. Số tiền không nhỏ hơn số đã trả. Ngày vay không sau lần trả sớm nhất |
| **Xoá khoản** | Xoá khoản cùng mọi giao dịch của nó và hoàn lại số dư các ví. Hộp xác nhận nói rõ điều này |

Khi sửa số tiền, ngày vay hoặc ví, app hoàn lại giao dịch lúc vay rồi ghi lại theo giá trị mới. Sửa số tiền xuống bằng số đã trả thì khoản chuyển sang `settled`; tăng số tiền của khoản đã tất toán thì trở lại `active`.

**Chống ghi trùng:** mọi thao tác ghi chạy trong `withMongoTransaction`. Trả, tất toán và sửa gửi kèm `paidAmount` mà người dùng đang thấy; server cập nhật có điều kiện theo giá trị đó. Bấm hai lần, hoặc mở trên hai thiết bị, thì lần sau nhận thông báo "Khoản này vừa thay đổi, hãy kiểm tra lại" và không ghi gì. Xoá một lần trả thì điều kiện là lần trả đó còn tồn tại.

**Ví:** chỉ nhận ví chưa lưu trữ và không phải ví tiết kiệm. Khoản nợ **không** chặn việc lưu trữ ví. Nếu ví ban đầu đã lưu trữ thì khi trả, form chọn sẵn "Không dùng ví" và nhắc người dùng chọn ví khác nếu cần. Sửa khoản mà không đổi ví thì vẫn lưu được. Khi xoá, tiền được hoàn vào ví cũ kể cả khi ví đã lưu trữ.

**Gom theo người:** hai khoản là cùng một người khi tên giống nhau, không phân biệt hoa thường. "Ha" và "Hà" là hai người. Một người có thể vừa ở tab "Cho vay" vừa ở "Đi vay"; app không tự trừ hai chiều cho nhau.

## 6. Giao dịch nợ ở các trang khác

- **Danh sách giao dịch:** tiêu đề là `note`, dòng phụ là giờ và tên ví, số tiền màu chữ thường với dấu + hoặc −. Không cộng vào tổng của ngày. Chỗ này hiện coi mọi loại khác `transfer` là thu hoặc chi nên phải sửa.
- **Chạm vào dòng:** mở khoản nợ tương ứng ở trang Ghi nợ thay vì form sửa giao dịch.
- **Sửa/xoá hàng loạt:** dòng nợ không có ô tick, và "chọn cả ngày" bỏ qua dòng nợ. Server cũng từ chối sửa hoặc xoá giao dịch nợ từ trang Giao dịch, với thông báo "Hãy sửa hoặc xoá ở trang Ghi nợ".
- **Xuất Excel/CSV:** cột Loại là "Vay nợ"; tiền ra ghi ở cột Ví, tiền vào ghi ở cột Ví đích. Nhập lại file này thì dòng "Vay nợ" bị báo lỗi và bỏ qua như loại không hợp lệ hiện nay.

Lý do khoá: nếu xoá được giao dịch từ hai nơi, số đã trả của khoản nợ và số dư ví sẽ lệch nhau.

## 7. Giao diện

**Trang `/debts`**, thêm vào `NAV_ITEMS` (sau Trả góp) và mục "Quản lý tiền" ở trang Thêm:

- **Đầu trang:** "Người khác nợ mình" và "Mình nợ", tính theo số còn lại của các khoản đang nợ.
- **Tab:** Cho vay, Đi vay, Đã xong. Tab "Đã xong" gồm cả hai chiều, mỗi khoản ghi rõ "Cho vay" hoặc "Đi vay".
- **Mỗi người:** chữ cái đầu, tên, số khoản, tổng còn lại, và nhãn của khoản gấp nhất: "Quá hạn" (đỏ), "Hôm nay" hoặc "Hẹn 05/01" (vàng). Người quá hạn đứng đầu, rồi đến ngày hẹn gần nhất, cuối cùng là người không hẹn ngày.
- **Chi tiết một người:** tổng còn lại và từng khoản với số còn nợ, thanh tiến độ, lịch sử trả, hai nút "Trả một phần" và "Đã tất toán". Menu ••• có Sửa và Xoá; mỗi lần trả trong lịch sử có nút xoá.
- **Điện thoại:** chi tiết thay chỗ danh sách, nút Back của trình duyệt quay lại danh sách. **Máy tính:** danh sách và chi tiết nằm cạnh nhau.
- **Form thêm/sửa:** gợi ý tên những người đã có. Mặc định bật dùng ví, với ví đang chọn hoặc ví dùng lần cuối.
- **Chưa có khoản nào:** lời giới thiệu và nút thêm.

Khi code, sửa ba lỗi còn trong hình Figma: vòng tròn danh mục che icon, ngày bị cắt chữ, và mũi tên thừa ở ô Ghi chú.

**Tổng quan:** thẻ "Nợ đến hẹn" cùng kiểu với thẻ trả góp, hiện khi có khoản đến hẹn hoặc quá hạn; chạm để mở người đó. Thẻ này chưa có trong Figma.

## 8. Nhắc nợ

Dùng lại `lib/reminder-runner.ts` và cron `/api/cron/reminders`. Khoản `active` có `dueDate` là hôm nay thì gửi loại `due`, là hôm qua thì gửi loại `late`. Quy tắc gộp thông báo, ghi `ReminderLog` trước khi gửi và giới hạn thời gian giữ nguyên.

| Trường hợp | Tiêu đề | Nội dung |
|---|---|---|
| Cho vay, đúng ngày | Đến hẹn trả nợ | Minh hẹn trả bạn hôm nay |
| Cho vay, hôm sau | Quá hẹn trả nợ | Minh hẹn trả bạn hôm qua |
| Đi vay, đúng ngày | Đến hẹn trả nợ | Bạn hẹn trả chị Hà hôm nay |
| Đi vay, hôm sau | Quá hẹn trả nợ | Bạn hẹn trả chị Hà hôm qua |

Thông báo không ghi số tiền. Chạm vào mở `/debts?confirm=<id>`, tới đúng người và khoản đó, **không** tự mở hộp tất toán. Khi gộp nhiều khoản, tiêu đề giữ "Có 3 khoản chờ xác nhận" và nội dung dùng tên người. Trang Ghi nợ hiện lời mời bật thông báo khi có khoản đang nợ có ngày hẹn.

## 9. Kiểm thử

- **Unit:** số còn lại, gom theo tên, thứ tự và nhãn quá hạn, `note` của bốn trường hợp, chọn `due`/`late`, nội dung thông báo, nhãn Excel, validate.
- **Integration:** cho vay và đi vay có ví, không ví; trả một phần rồi tất toán đưa ví về đúng số; trả vào ví khác; trả quá số còn nợ bị từ chối; hai lần tất toán đồng thời chỉ ghi một; xoá lần trả, xoá khoản và sửa số tiền/ví giữ đúng số dư; tổng Thu/Chi và ngân sách không đổi; từ chối sửa, xoá giao dịch nợ từ trang Giao dịch; ví đã lưu trữ; dữ liệu của người khác; nhắc nợ không gửi trùng.
- **Thử tay:** các màn 17–24 trên điện thoại và máy tính, sáng và tối.

## 10. Ngoài phạm vi

- Tính lãi.
- Tự trừ nợ hai chiều của cùng một người.
- Tất toán mọi khoản của một người trong một lần.
- Cộng hoặc trừ nợ vào tổng số dư ở Tổng quan.
- Đính kèm ảnh vào khoản nợ.
- Chi tiêu nhóm (có spec riêng).
