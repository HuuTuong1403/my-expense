# Giao dịch định kỳ

- **Ngày:** 2026-12-25
- **Trạng thái:** Đã duyệt
- **Thiết kế giao diện:** màn hình 01, 08, 09 trong `docs/design/figma-plugin/`

## 1. Mục tiêu

Người dùng khai báo một lần các khoản lặp lại (tiền nhà, internet, lương). App ghi đúng ngày, đúng ví, đúng danh mục, kể cả khi người dùng nhiều ngày không mở app, và **không bao giờ ghi trùng**.

Ràng buộc: app chạy trên Vercel gói miễn phí. Cron ở gói này chạy tối đa 1 lần mỗi ngày, lệch trong vòng 1 giờ, không thử lại khi lỗi và đôi khi chạy lặp. Vì vậy cron chỉ là lớp bổ sung.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Cách kích hoạt | **Ghi bù khi mở app** là chính, **cron mỗi ngày** là phụ; cả hai gọi chung một hàm |
| Loại giao dịch | Chi và thu. Chưa hỗ trợ chuyển ví |
| Chu kỳ | Mỗi tuần, mỗi tháng, mỗi năm |
| Khi đến hạn | Chọn cho từng khoản: **Tự ghi** hoặc **Nhắc để xác nhận** |
| Kỳ bị lỡ | Tự ghi: ghi đủ mọi kỳ với đúng ngày của kỳ. Nhắc: xác nhận lần lượt từ kỳ cũ nhất |
| Kỳ đầu tiên | Từ hôm nay trở đi, nên tạo khoản mới không ghi lùi về quá khứ |
| Tạm dừng | Bật lại thì chạy từ kỳ kế tiếp, không ghi bù thời gian dừng |
| Cách nhắc | Thẻ "Chờ xác nhận" ở Tổng quan và trang Định kỳ. Chưa gửi email hay thông báo đẩy |

## 3. Dữ liệu

### 3.1 Model mới `models/recurring-rule.ts`

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `userId` | ObjectId | |
| `name` | string, 1–80 ký tự | "Tiền nhà"; dùng làm ghi chú của giao dịch |
| `type` | `income` \| `expense` | |
| `amount` | number > 0 | |
| `walletId`, `categoryId` | ObjectId | |
| `frequency` | `week` \| `month` \| `year` | |
| `startDate` | `YYYY-MM-DD`, ngày VN | Mốc tính mọi kỳ |
| `nextDate` | `YYYY-MM-DD`, ngày VN | Kỳ cũ nhất chưa xử lý |
| `mode` | `auto` \| `confirm` | |
| `status` | `active` \| `paused` | |
| `issue` | `wallet` \| `category` \| `null` | Lý do hệ thống tự dừng |

Index: `{ userId, status, nextDate }` cho lúc mở app và `{ status, mode, nextDate }` cho cron. Tối đa 100 khoản mỗi người dùng.

Ngày lưu dạng chuỗi `YYYY-MM-DD` nên so sánh trực tiếp được và không lệch múi giờ khi máy chủ chạy UTC.

### 3.2 Thêm vào `Transaction`

- `recurringId: ObjectId | null` và `recurringDate: string | null`, mặc định `null`.
- Index unique `{ recurringId, recurringDate }`, chỉ áp dụng khi `recurringId` là ObjectId.

Giao dịch cũ không cần chuyển đổi. Sửa hoặc xóa giao dịch do định kỳ tạo ra vẫn như giao dịch thường. Xóa rồi thì app không ghi lại, vì `nextDate` đã đi qua kỳ đó.

## 4. Tính ngày — `lib/recurrence.ts` (hàm thuần)

- `occurrence(startDate, frequency, n)`: ngày của kỳ thứ `n`, luôn tính từ `startDate`.
- `nextAfter(startDate, frequency, date)`: kỳ đầu tiên sau `date`.
- `firstOnOrAfter(startDate, frequency, date)`: dùng khi bật lại.
- `dueDates(rule, today, limit)`: các kỳ từ `nextDate` đến hết hôm nay.
- `monthlyEquivalent(amount, frequency)`: tuần × 52 / 12, năm / 12, làm tròn đến đồng.

Ngày không tồn tại thì lùi về ngày cuối tháng. Mốc 31/01 cho ra 28/02 rồi **31/03**, không bị kẹt ở ngày 28. Mốc 29/02 hằng năm cho ra 28/02 ở năm thường.

## 5. Ghi giao dịch — `lib/recurring-runner.ts`

### 5.1 Ghi một kỳ

`recordOccurrence(rule, date, overrides?)` chạy trong **một** `withMongoTransaction`:

1. Cập nhật có điều kiện: tìm khoản có `_id`, `status: active` và `nextDate === date`, rồi đổi `nextDate` sang kỳ sau. Không khớp nghĩa là nơi khác đã xử lý, dừng và trả `"already-done"`.
2. Tạo `Transaction` với `occurredAt` là 08:00 giờ VN của kỳ, `note` là tên khoản, kèm `recurringId` và `recurringDate`.
3. Cập nhật số dư ví bằng `applyBalanceDelta`.

Một bước lỗi thì cả ba cùng hoàn tác. Mở app trên hai máy cùng lúc cron chạy vẫn chỉ tạo một giao dịch: bước 1 chặn trước, index unique là lớp chặn cuối.

### 5.2 Ghi bù

`runDueRules({ userId?, today, deadline })`:

- Lấy các khoản `active`, `auto`, có `nextDate <= today`. Có `userId` khi mở app, không có khi cron chạy.
- Trước khi ghi, kiểm tra ví còn tồn tại và chưa lưu trữ, danh mục còn tồn tại và đúng loại thu/chi. Không đạt thì đổi khoản sang `paused` kèm `issue`, không ghi gì.
- Ghi lần lượt từng kỳ, tối đa 60 kỳ mỗi khoản trong một lần chạy. Phần còn lại để lần sau.
- Một khoản lỗi thì ghi log và chuyển sang khoản tiếp theo.
- Quá `deadline` thì dừng; phần chưa làm vẫn đến hạn nên lần sau chạy tiếp.
- Trả `{ created, paused, failed }`.

### 5.3 Khi mở app

`components/recurring/recurring-runner.tsx` đặt trong `AppShell`, gọi `runRecurringAction()`:

- một lần khi app mở;
- khi quay lại tab mà ngày VN đã khác lần chạy trước.

Có giao dịch mới thì làm mới dữ liệu và báo "Đã ghi 2 khoản định kỳ" kèm nút **Xem**. Có khoản bị dừng thì báo cần kiểm tra. Lỗi mạng thì im lặng và thử lại ở lần mở sau. Chạy từ phía client để không làm chậm trang và để hiện được thông báo.

### 5.4 Cron

- `vercel.json`: `{ "path": "/api/cron/recurring", "schedule": "0 17 * * *" }`, tức khoảng 00:00–00:59 giờ VN, khi ngày mới đã bắt đầu.
- `app/api/cron/recurring/route.ts` (`GET`, `maxDuration = 60`, `deadline` 50 giây).
- Kiểm tra `Authorization: Bearer <CRON_SECRET>`. Sai hoặc **chưa đặt biến** đều trả 401.
- Chỉ trả về số lượng, không trả dữ liệu người dùng.

## 6. Server Actions — `actions/recurring.ts`

| Action | Việc làm |
|---|---|
| `listRecurringAction` | Danh sách khoản kèm tên ví, danh mục, số kỳ đang chờ và tổng thu/chi mỗi tháng |
| `createRecurringAction` | Tạo; `startDate` từ hôm nay trở đi, `nextDate = startDate` |
| `updateRecurringAction` | Sửa; đổi chu kỳ hoặc ngày kế tiếp thì đặt lại mốc, ngày mới từ hôm nay trở đi |
| `setRecurringStatusAction` | Tạm dừng / bật lại; bật lại thì xóa `issue` và nhảy đến kỳ kế tiếp |
| `deleteRecurringAction` | Xóa khoản, **giữ** các giao dịch đã ghi |
| `confirmRecurringAction` | Ghi kỳ đang chờ; được sửa số tiền và ngày trước khi ghi |
| `skipRecurringAction` | Bỏ qua kỳ đang chờ, không tạo giao dịch |
| `runRecurringAction` | Ghi bù cho người dùng hiện tại |

- Schema ở `lib/validations/recurring.ts`; mọi truy vấn lọc theo `userId`.
- Ví và danh mục phải thuộc người dùng, danh mục đúng loại thu/chi. Không nhận ví loại `savings`.
- `confirm` và `skip` gửi kèm ngày của kỳ. Kỳ đã xử lý ở nơi khác thì báo "Kỳ này đã được xử lý".
- Đổi từ Nhắc sang Tự ghi khi còn kỳ đang chờ thì các kỳ đó được ghi hết. Form phải nói rõ số kỳ trước khi lưu.

**Ví và danh mục đang dùng:** `archiveWalletAction` và `deleteCategoryAction` từ chối khi còn khoản định kỳ dùng tới, kể cả danh mục con, và nêu số khoản. `WalletManager` hiện đúng lỗi này thay cho câu chung hiện tại.

## 7. Giao diện

- **Trang `/recurring`** (màn 08): tổng thu/chi cố định mỗi tháng, mục Chờ xác nhận, danh sách Sắp tới xếp theo ngày, mục Tạm dừng. Khoản bị hệ thống dừng nêu lý do và nút **Sửa**.
- **Form thêm/sửa** (màn 09): loại, tên, số tiền (`AmountInput`), danh mục, ví, chu kỳ, ngày ghi đầu tiên, cách xử lý khi đến hạn. Dưới ô ngày có câu giải thích, ví dụ "Ghi vào ngày 1 hằng tháng". Chọn ngày 29–31 thì ghi thêm "tháng thiếu ngày sẽ ghi vào ngày cuối tháng".
- **Thẻ ở Tổng quan** (màn 01): kỳ chờ cũ nhất, nút **Ghi**; nhiều hơn một kỳ thì có thêm "và 2 khoản khác". Chạm vào thẻ để sửa số tiền hoặc ngày trước khi ghi.
- **Danh sách giao dịch:** biểu tượng lặp lại cạnh tên với giao dịch do định kỳ tạo.
- **Điều hướng:** thêm "Định kỳ" vào `NAV_ITEMS`. Trên mobile hiện nằm trong menu ☰ cho tới khi làm lại thanh điều hướng.

Phần này dùng component hiện có, không chờ đợt làm lại giao diện.

## 8. Kiểm thử

**Vitest, `lib/recurrence.test.ts`:** mốc 31 và 29/02; chuyển năm; tuần qua ranh giới tháng; hôm nay đúng ngày đến hạn; bỏ app nhiều kỳ; bật lại sau khi dừng; giới hạn số kỳ; quy đổi mỗi tháng.

**Vitest, `lib/validations/recurring.test.ts`:** thiếu trường, số tiền không hợp lệ, ngày không tồn tại.

**Chạy thử với database tạm có replica set** (Mongo transaction cần replica set, không dùng dữ liệu thật):

1. Khoản lỡ 3 kỳ được ghi đủ 3 giao dịch đúng ngày và số dư đúng.
2. Gọi ghi bù 5 lần song song vẫn chỉ ra 3 giao dịch.
3. Cron không có hoặc sai secret trả 401; đúng secret thì chạy, chạy lại không tạo thêm.
4. Ví bị lưu trữ trực tiếp trong database thì khoản tự dừng, không ghi giao dịch.
5. Xác nhận với số tiền đã sửa, bỏ qua một kỳ, bấm xác nhận hai lần.

## 9. Triển khai

1. Đặt `CRON_SECRET` trên Vercel: chuỗi ngẫu nhiên ít nhất 16 ký tự, chỉ gồm chữ và số. Deploy lại để có hiệu lực.
2. Deploy bản production; cron không chạy trên bản preview.
3. Cập nhật `CLAUDE.md`: biến môi trường, model, trang và component mới.

Chưa đặt `CRON_SECRET` thì tính năng vẫn dùng được nhờ ghi bù khi mở app.

## 10. Chưa làm trong đợt này

Chuyển ví định kỳ, ngày kết thúc hoặc số kỳ, chu kỳ tùy ý (mỗi 2 tuần), nhắc qua email hoặc thông báo đẩy, tạo định kỳ từ một giao dịch có sẵn.
