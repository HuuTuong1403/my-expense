# CLAUDE.md

## 1. Quy ước chung

### Ngôn ngữ
- **Luôn phản hồi bằng tiếng Việt** (giải thích, tóm tắt, câu hỏi, commit message mô tả cho người dùng).
- Code, tên biến/hàm/file viết bằng tiếng Anh; text hiển thị trên UI và thông báo lỗi trả về người dùng viết bằng tiếng Việt (vd: `"Dữ liệu không hợp lệ"`).

### Lệnh thường dùng
```bash
npm run dev      # chạy dev server (http://localhost:3000)
npm run build    # build production (kiểm tra type + build)
npm run start    # chạy bản build
npm run lint     # ESLint (eslint-config-next)
npm test         # Vitest — unit test cho lib/**/*.test.ts
npm run test:integration # Vitest + MongoDB tạm (tests/integration), lần đầu tải khoảng 600 MB
npx tsc --noEmit # kiểm tra type nhanh, không build
npx shadcn@latest add <component>  # thêm component shadcn vào components/ui
```
- Unit test dùng **Vitest** (`vitest.config.mts`, môi trường node), chỉ cho hàm thuần trong `lib/`; đặt file `*.test.ts` cạnh file nguồn. Phần cần database (ghi định kỳ, Server Action liên quan) test ở `tests/integration/` với `mongodb-memory-server-core` chạy replica set tạm; **không bao giờ** dùng `MONGODB_URI` trong `.env.local` để test. Phần còn lại của UI / Server Action xác minh bằng `npx tsc --noEmit`, `npm run lint` và chạy thử app.
- `.npmrc` có `legacy-peer-deps=true` → peer dependency không tự cài (vd `vite` cho Vitest phải cài riêng).
- Luôn chạy test bằng `npm test` (đi qua `scripts/vitest.mjs`), không gọi `npx vitest` trực tiếp: trên Windows, cwd `d:` chữ thường làm Vitest nạp 2 bản và mọi test báo "failed to find the current suite".
- Biến môi trường (file `.env.local`): `MONGODB_URI` (bắt buộc), `AUTH_SECRET` (NextAuth), `AUTH_URL` (chỉ NextAuth dùng; tên miền cho WebAuthn lấy từ request qua `lib/webauthn-rp.ts`; link trong email dùng `lib/app-url.ts`, không lấy từ request), `SMTP_USER` / `SMTP_PASS` (gửi email đặt lại mật khẩu; mặc định Gmail + mật khẩu ứng dụng; tuỳ chọn `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`), `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` (upload ảnh hoá đơn), `ANTHROPIC_API_KEY` (đọc số tiền từ ảnh hoá đơn), `CRON_SECRET` (bảo vệ `/api/cron/*`; chưa đặt thì cron trả 401: app vẫn ghi bù khoản định kỳ khi mở, nhưng không gửi thông báo nhắc nào), `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (thông báo đẩy, tạo bằng `npx web-push generate-vapid-keys`; thiếu thì giao diện thông báo ẩn và cron không gửi; đổi khoá thì mọi thiết bị phải bật lại), `VAPID_SUBJECT` (tuỳ chọn, mặc định `appOrigin()`; chạy local cần đặt vì phải là `https:` hoặc `mailto:`), `ABLY_API_KEY` (realtime của Chi tiêu nhóm, dạng `<tên khoá>:<bí mật>`, chỉ dùng ở server; thiếu thì bảng vẫn dùng được, tự tải lại mỗi 10 giây và không hiện ai đang ở ô nào), `ABLY_REST_URL` (**chỉ cho test**: trỏ việc server gửi tin sang bản giả lập chạy local, không đặt khi chạy thật).

### Công nghệ
| Nhóm | Thư viện |
|---|---|
| Framework | **Next.js 16.3** (App Router, Turbopack, `proxy.ts` thay cho `middleware.ts`), **React 19.2**, TypeScript 5 |
| Database | MongoDB + **Mongoose 8** (kết nối cache tại `lib/mongodb.ts`) |
| Auth | **NextAuth v5 beta** (Credentials, JWT session) + **SimpleWebAuthn** (đăng nhập sinh trắc học), `bcryptjs` |
| UI | **Tailwind CSS v4**, **shadcn/ui** (style `radix-nova`, package `radix-ui`), `lucide-react`, `react-icons`, `next-themes`, `sonner` (toast), `cmdk` |
| Validate | **Zod 4** (`react-hook-form` + `@hookform/resolvers` đã cài nhưng chưa dùng) |
| Data fetching client | **TanStack Query v5** (`staleTime` 20s, không refetch khi focus) |
| Biểu đồ / lịch | Highcharts 13 (`@highcharts/react`), FullCalendar 6, `react-day-picker` |
| Thông báo đẩy | `web-push` (`lib/push.ts`), service worker `public/sw.js` |
| Realtime | `@ably/pubsub-device` (Chi tiêu nhóm; tài khoản Ably mới từ chối gói `ably` cũ, lỗi 40168): trình duyệt dùng bản `/modular` nạp bằng `import()` (`lib/ably-client.ts`); server tự ký JWT và gọi REST (`lib/group-realtime.ts`), không dùng SDK |
| Lưu ảnh | **Cloudinary** — trình duyệt upload trực tiếp bằng chữ ký do server cấp (`lib/cloudinary.ts`) |
| AI | `@anthropic-ai/sdk` — Claude Haiku 5.5 đọc ảnh hoá đơn (`actions/receipt-ocr.ts`, `lib/receipt-ocr.ts`) |
| Khác | `date-fns`, `exceljs` (import/export Excel), `@dnd-kit` (kéo thả sắp xếp) |

> Next.js bản này có breaking changes so với kiến thức cũ — đọc `node_modules/next/dist/docs/` trước khi dùng API của Next (xem block `nextjs-agent-rules` cuối file).

### Quy ước code
- Import dùng alias `@/` (gốc repo).
- **Server Actions** (`actions/*.ts`, có `"use server"`):
  - Validate input bằng schema trong `lib/validations/*` với `safeParse`; lỗi trả về `fail(message)`.
  - Lấy user bằng `requireUserId()` (`lib/session.ts`) — hàm này đồng thời gọi `connectDB()`. Mọi query **phải lọc theo `userId`**.
  - Trả kết quả dạng `ActionResult` qua `ok(data)` / `fail(error)`; sau khi ghi dữ liệu gọi `revalidatePath(...)`.
  - Document Mongoose phải qua `serializeDoc` / `serializeMany` (`lib/serialize.ts`) trước khi trả về client: `_id` → `id`, `Date` → ISO string, `ObjectId` → string. Kiểu dữ liệu phía client là các `*Client` trong `types/index.ts`.
  - Thao tác ảnh hưởng số dư ví dùng `withMongoTransaction` + `applyBalanceDelta` (`lib/balance.ts`) để giữ `currentBalance` nhất quán.
- **Models** (`models/*.ts`): khai báo interface `IXxx`, schema có `timestamps`, index theo `userId`, gọi `applyIdTransform`, export dạng `models.X || model("X", schema)` để tránh đăng ký lại khi hot reload.
- Tiền tệ là VND, định dạng bằng `formatVnd` (`lib/format.ts`); dùng `components/amount-input.tsx` cho ô nhập tiền.

## 2. Tổng quan dự án

**my-expense — "Sổ thu chi cá nhân"**: ứng dụng web quản lý tài chính cá nhân, giao diện tiếng Việt, responsive (sidebar trên desktop, bottom nav trên mobile).

Chức năng chính:
- **Tổng quan (Dashboard)** — tổng số dư khả dụng, tóm tắt thu/chi. Tổng quan và Báo cáo lọc theo ví đang chọn (`lib/wallet-filter.ts`).
- **Giao dịch** — thu (`income`), chi (`expense`), chuyển ví (`transfer`); dạng danh sách + lịch; bộ lọc theo kỳ (`PeriodFilter`), nhiều danh mục (`categoryIds`) và khoảng tiền (`minAmount`/`maxAmount`, `lib/amount-range.ts`); thêm nhiều giao dịch cùng lúc (dạng bảng); ô số tiền nhận phép tính (`lib/amount-expression.ts`, vd `50k+20k`); gợi ý danh mục theo số tiền từ lịch sử (`lib/category-hint.ts`); mặc định ví đang chọn / ví dùng lần cuối; sửa hàng loạt danh mục, ngày, ghi chú cho các dòng đã tick; đính kèm tối đa 5 ảnh hoá đơn (Cloudinary, kéo thả / dán ảnh; lưu `receipts[]`; xem bằng carousel có zoom/tải ảnh); đọc số tiền/ngày/cửa hàng từ ảnh hoá đơn hoặc ảnh chuyển khoản bằng Claude (30 lượt/user/ngày; chuyển khoản cho người → danh mục chi "Chuyển tiền" + ghi chú "Chuyển tiền đến …", chuyển khoản trả điện/nước/internet/điện thoại/truyền hình → "Hóa đơn"; nhận tiền từ người khác → tự đổi sang thu nhập + danh mục thu "Ngân hàng" + ghi chú "… chuyển tiền", không cộng chung ảnh thu với ảnh chi; danh mục tạo nếu chưa có); import/export Excel.
- **Giao dịch định kỳ** — thu/chi lặp theo tuần, tháng, năm; mỗi khoản chọn "Tự ghi" hoặc "Nhắc để xác nhận". Ghi bù khi mở app (`components/recurring/recurring-runner.tsx`), cron Vercel mỗi ngày là lớp phụ (`vercel.json`); cả hai gọi `runDueRules` (`lib/recurring-runner.ts`). Mỗi kỳ chỉ ghi một lần nhờ dịch `nextDate` có điều kiện trong transaction + index unique `{recurringId, recurringDate}`. Ngày của kỳ là chuỗi `YYYY-MM-DD` giờ VN (`lib/recurrence.ts`). Ví/danh mục đang dùng cho khoản định kỳ không lưu trữ/xoá được.
- **Trả góp** — nhập tổng tiền + số tháng (2–120) + phí mỗi tháng; kỳ 1 trả đúng ngày bắt đầu, kỳ cuối nhận phần dư (`lib/installment.ts`). Lúc tạo, các kỳ đã qua mặc định tính là đã trả (sửa được số kỳ), không tạo giao dịch. Chỉ ghi giao dịch khi người dùng xác nhận hoặc tất toán (`lib/installment-records.ts`): mỗi kỳ một lần nhờ cập nhật có điều kiện theo `paidCount` trong transaction + index unique `{installmentId, installmentPeriod}`. Xoá giao dịch trả góp hoàn tiền ví nhưng **không** giảm `paidCount` (muốn ghi lại thì sửa số kỳ đã trả; khoản đã tất toán phải mở lại trước). Còn giao dịch gắn với khoản thì khoá tổng tiền, số tháng, ngày bắt đầu. Ví/danh mục của khoản `active` không lưu trữ/xoá được. Danh mục "Trả góp" nếu bị xoá sẽ được tạo lại khi mở trang.
- **Ghi nợ** (`/debts`) — ai đang nợ mình (`lend`) và mình nợ ai (`borrow`), chiều không đổi được sau khi tạo; tab "Cho vay" / "Đi vay" / "Đã xong", gom theo người (không phân biệt hoa thường, có phân biệt dấu; không tự bù trừ hai chiều), không tính lãi; tối đa 500 khoản, mỗi khoản 100 lần trả. Trả một phần hoặc "Đã tất toán" (một lần trả bằng số còn nợ, ngày hôm nay), không được quá số còn nợ; xoá một lần trả thì khoản trở lại đang nợ; xoá khoản thì xoá mọi giao dịch của nó và hoàn số dư (kể cả ví đã lưu trữ). Tiền ra vào ví là giao dịch loại `debt` chỉ có **một** ví (`fromWalletId` là tiền ra, `toWalletId` là tiền vào; `walletId`, `categoryId` là `null`), **không** tính vào thu/chi, Báo cáo, Ngân sách; khoản hoặc lần trả "Không dùng ví" không tạo giao dịch. Giao dịch `debt` chỉ sửa/xoá qua trang Ghi nợ: trong danh sách Giao dịch không tick được, chạm vào thì mở khoản nợ, server từ chối sửa/xoá; Excel ghi loại "Vay nợ" (nhập lại bị báo lỗi và bỏ qua). Mọi thao tác ghi ở `lib/debt-records.ts` trong transaction; trả, tất toán và sửa cập nhật có điều kiện theo `paidAmount` người dùng đang thấy (lệch thì "Khoản này vừa thay đổi, hãy kiểm tra lại"), thêm index unique `{debtId, debtPaymentId}`. Sửa số tiền/ngày vay/ví thì hoàn lại và ghi lại giao dịch lúc vay; số tiền không nhỏ hơn số đã trả; đổi tên/ghi chú thì cập nhật `note` mọi giao dịch của khoản. Ví chọn mới phải chưa lưu trữ và không phải ví tiết kiệm, nhưng khoản nợ **không** chặn lưu trữ ví (khác định kỳ, trả góp): ví ban đầu không dùng được thì form trả chọn sẵn "Không dùng ví", sửa khoản mà giữ ví cũ vẫn lưu được. Khoản đến hẹn/quá hạn hiện thẻ "Nợ đến hẹn" ở Tổng quan.
- **Chi tiêu nhóm** (`/groups`, link `/nhom/<token>`) — một nhóm cùng ghi một bảng giống Excel qua một link, app tự chia tiền và tính ai phải trả ai; người có link không cần tài khoản. **Tách riêng** khỏi ví và giao dịch: không tạo giao dịch, không đổi số dư hay thu/chi của ai. Giới hạn: 50 nhóm mỗi người tạo, 2–20 người mỗi nhóm (tên tối đa 30 ký tự, không trùng; tên nhóm 60), 500 dòng mỗi nhóm, "Mục" 200 ký tự, tiền là số nguyên tối đa 12 chữ số. Link có chế độ "Người đọc" hoặc "Người chỉnh sửa" (mặc định). Người tạo (luôn là người đầu tiên) tạo, sửa, chia sẻ, đổi chế độ, "Gỡ" người, đổi link mới, xoá nhóm (xoá cả các dòng); mở link của chính mình thì được chuyển sang `/groups/[id]`. Không bớt được người tạo, người đã là Người chi hoặc có ô nhập tay (kể cả 0); không tắt được quỹ khi còn dòng chi từ quỹ.
  - **Chia tiền** (`lib/group-split.ts`, hàm thuần dùng chung client/server): chỉ lưu ô **nhập tay** (`shares`), ô còn lại chia đều phần dư, đồng lẻ cộng lần lượt theo thứ tự cột; xoá trống ô thì trở lại tự chia, nhập 0 là không chia. Dòng lỗi (phần nhập tay lớn hơn số tiền, mọi ô nhập tay mà chưa bằng số tiền, hoặc có số tiền mà Người chi trống/không hợp lệ) vẫn lưu, được tô cảnh báo và **không tính** vào dòng tổng lẫn thanh toán. Cần bù thêm = phần tiêu − đã góp − đã trả. Có quỹ (mỗi người góp như nhau): ai dương trả vào quỹ, ai âm được quỹ hoàn; dòng chi từ quỹ không tính là ai đã trả; chi quá số đã góp thì cảnh báo quỹ âm. Không có quỹ: lặp việc người thiếu nhiều nhất trả người được nhận nhiều nhất.
  - **Vai trò và nhận diện** (`lib/group-access.ts`): người tạo (đăng nhập, là `ownerId`, sửa được ở cả hai chế độ), người sửa (chế độ sửa + đã giữ một tên), người đọc (chế độ đọc), chưa có tên (chỉ thấy danh sách tên), đủ người (hết tên trống). Người được nhận ra theo tài khoản trước, rồi tới cookie `group_device` (`lib/group-device.ts`: ngẫu nhiên 256 bit, `httpOnly`, `sameSite=lax`, `secure` ở production, 400 ngày; database **chỉ lưu mã băm SHA-256**). Cookie được đặt khi xin giấy phép realtime mà chưa giữ tên, **kể cả khi chưa cấu hình Ably** (nên máy thường có cookie trước khi chọn tên: mất câu trả lời thì chọn lại vẫn là máy đó; `clientId` cũng nhờ vậy mà ổn định), và khi chọn tên; chọn tên rồi mới đăng nhập thì tên được gắn vào tài khoản ở lần mở sau. "Gỡ" xoá `userId` và `deviceHash` (số liệu giữ nguyên, người đó còn link vẫn chọn lại được); đổi link thay cả `linkToken` lẫn `channelKey`, tên đã nhận vẫn giữ.
  - **Action của link** (`actions/group-sheet.ts`) phục vụ cả người chưa đăng nhập: **không dùng `requireUserId`**, mà `connectDB` + `resolveGroupAccess` (đọc) / `writeFilter` (ghi), danh tính chỉ lấy từ session và cookie, **không bao giờ** tin vai trò hay danh tính client gửi lên; lỗi bất ngờ trả câu chung. Action của người tạo ở `actions/groups.ts` (lọc theo `userId` như thường lệ).
  - **Ghi và phiên bản** (`lib/group-rows.ts`, `lib/group-members.ts`): mọi lần ghi dòng nằm trong transaction và **bắt đầu** bằng cập nhật nhóm có điều kiện (`writeFilter`) kèm `$inc version` — nhờ đó đổi chế độ/link/tên/người cùng lúc không ghi lọt, các lần ghi một nhóm xếp hàng. `version` tăng khi nhóm hoặc bảng thay đổi; `settingsVersion` riêng, chỉ tăng khi người tạo "Sửa nhóm" (chặn lưu từ form cũ) nên người khác đang nhập không làm form bị từ chối. Id dòng do **client** sinh (`lib/object-id.ts`, luôn sau dòng cuối kể cả khi đồng hồ máy chậm) nên gửi lại hay hoàn tác không tạo dòng trùng; mỗi lần rời ô chỉ ghi ô đó, cùng một ô thì người lưu sau thắng.
  - **Chữ chưa lưu** (`lib/sheet-writer.ts`, `lib/sheet-overlay.ts`, `components/groups/use-group-sheet.ts`): thay đổi xếp hàng gửi từng cái theo thứ tự gõ và phủ lên dữ liệu server cho tới khi nhận được `version` đã gồm nó; không nhận bản cũ hơn bản đang hiện. Quá 3 giây thì báo đang lâu, quá 15 giây thì "Chưa lưu" và bỏ chờ để gửi cái sau (trả lời đến muộn vẫn được tính). Vì Next gửi Server Action lần lượt, một request treo chặn mọi request sau: `skipHungAction` gọi `history.replaceState` để Next đi tiếp — đây là hành vi nội bộ của Next, nâng phiên bản phải kiểm tra lại. Hàng đợi giữ theo `QueryClient` nên đi trang khác trong app không mất; mất quyền sửa thì bỏ phần chưa gửi được và báo. Trang bị ẩn thì lưu luôn chữ đang gõ, ô vẫn mở. Dòng mới mất câu trả lời mà dữ liệu mới về đã có thì coi như đã tạo.
  - **Realtime (Ably)**: chỉ **server** gửi tin, sau khi ghi (`announce` trong `after`, lỗi không làm hỏng lần ghi), nội dung chỉ `{ version }` rồi máy nhận tự tải lại; kênh `group:<channelKey>`, giấy phép JWT 1 giờ cho đúng một kênh (ai cũng được nghe và presence, không ai được gửi tin). Mọi người mở link đều được đếm ở đầu trang (`group-viewers.tsx`): người đọc và người chưa chọn tên là "Khách" (`clientId` dạng `d-…`, đếm theo thiết bị), không bao giờ hiện ở ô. Presence chỉ mang vị trí ô `{ rowId, column }`, khách không mang gì; tên người đang ở ô nằm ngoài mép trên của ô (dòng đầu thì mép dưới); `clientId` do server cấp theo thành viên và dữ liệu presence được kiểm tra lại (`lib/group-live.ts`). Không có khoá hoặc mất kết nối: tải lại mỗi 10 giây, không hiện ai ở ô và số người xem; đang nghe được thì vẫn tải lại mỗi 2 phút. Tab ẩn quá 60 giây thì ngắt kết nối.
  - **Giữ kín link**: ai có link là vào được, nên **không bao giờ** log hay trả về `linkToken`, `channelKey`, `deviceHash` (ngoại lệ có chủ ý: người tạo nhận `linkPath`, giấy phép realtime có tên kênh); log lỗi chỉ ghi `error.name`. `next.config.ts` tắt log Server Function, bỏ log request chứa `/nhom/` khi dev, gửi `X-Robots-Tag: noindex, nofollow` + `Referrer-Policy: no-referrer` (trang cũng khai metadata như vậy). Trang `/nhom/` nằm ngoài `AppShell`; "Đăng nhập" mang `callbackUrl` quay lại link.
  - **Giao diện**: ngưỡng của bảng là **1024px** (`lg:`, `hooks/use-wide-screen.ts`), khác ngưỡng `md:` của app. Máy tính: gõ thẳng trên ô (Tab / Enter / Esc), đứng yên tới cột "Mục", "Ai trả tiền cho ai" nằm dưới bảng. Dưới 1024px: STT và "Mục" đứng yên, thứ tự Mục, Số tiền, Người chi, Ngày, từng người; ô tiền dùng bàn phím số của app (ẩn dòng tổng khi đang gõ); tab "Bảng chi" / "Ai trả ai"; chạm STT để xoá dòng (hỏi lại). "Mục" dài: người đọc thấy đủ chữ (dòng cao lên), người sửa thấy hai dòng và mở ô để đọc hết. Xoá dòng có "Hoàn tác" trên máy người xoá.
- **Thông báo đẩy** — nhắc khoản trả góp và khoản định kỳ "Nhắc để xác nhận" vào ngày đến hạn, thêm một lần hôm sau; khoản nợ chưa xong có ngày hẹn trả cũng nhắc đúng ngày hẹn và hôm sau, nêu tên người (`/debts?confirm=<id>` chỉ tới khoản đó, không mở hộp tất toán); bật riêng từng thiết bị (tối đa 10). Cron `/api/cron/reminders` chạy 8h sáng giờ VN (`lib/reminder-runner.ts`): ghi `ReminderLog` giữ chỗ **trước** khi gửi (lỗi gửi thì mất lần đó, không gửi trùng), dừng nhận người dùng mới sau 40 giây, mỗi lần gửi tối đa 10 giây, thiết bị trả 404/410 bị xoá. Thông báo **không ghi số tiền**; mở từ thông báo (`?confirm=<id>`, `components/use-confirm-link.ts`) chỉ mở hộp xác nhận, không tự ghi. Server chỉ nhận `endpoint` của dịch vụ push đã biết và không log endpoint. `public/sw.js` chỉ xử lý thông báo, **không** cache; `proxy.ts` phải cho qua `sw.js`. `logoutAction` nhận endpoint của thiết bị để xoá đăng ký (không chặn đăng xuất).
- **Mẫu ghi nhanh** — khoản thu/chi hay lặp, chạm là ghi ngay với giờ hiện tại, có "Hoàn tác" (`actions/templates.ts`, `components/templates/`); tối đa 30 mẫu, 3 mẫu hiện ở Tổng quan. Mẫu **không** chặn xoá ví/danh mục: khi đó `broken: true` ("Cần sửa") và không ghi được. "Ghi với số khác" mở form thêm đã điền sẵn qua `useAddTransactionFrom()`.
- **Hoàn tác khi xoá giao dịch** — bản đã xoá giữ 1 ngày trong `deletedtransactions` để khôi phục (`lib/deleted-transactions.ts`). Xoá giao dịch của người dùng phải qua `deleteTransactions`, **không** gọi `destroyReceipt` trực tiếp: ảnh chỉ bị xoá khi bản lưu hết hạn (dọn lúc mở app và trong cron). Ngoại lệ: giao dịch `debt` xoá qua `lib/debt-records.ts` (không lưu bản hoàn tác, vì khôi phục dòng đó sẽ làm khoản nợ bị lệch). Thông báo có nút hoàn tác: `components/undo-toast.ts`.
- **Cài lên màn hình chính** — `app/manifest.ts`, icon sinh bằng `node scripts/generate-icons.mjs`, thẻ cài ở trang "Thêm" (`components/layout/install-card.tsx`). `proxy.ts` phải cho qua `manifest.webmanifest`.
- **Ví** — loại `cash | bank | ewallet | credit | savings`; số dư ban đầu/hiện tại, có/không tính vào tổng, kéo thả sắp xếp, lưu trữ (archive).
- **Sổ tiết kiệm** — mở sổ, gửi thêm, rút, tất toán, xoá (xoá cả giao dịch liên quan và hoàn lại số dư ví) (`lib/savings.ts`, `actions/savings.ts`).
- **Danh mục** — thu/chi, dạng cây (cha–con), icon & màu; dữ liệu mặc định được seed khi user vào app (`lib/seed-defaults.ts`).
- **Ngân sách** — đặt ngân sách theo danh mục theo tháng, theo dõi đã chi; "Dùng lại" chép từ tháng gần nhất có ngân sách (trong 12 tháng) vào danh mục chưa đặt, không ghi đè (`lib/budget-copy.ts`).
- **Báo cáo** — biểu đồ Highcharts.
- **Cài đặt** — theme (light/dark/system), bật/tắt đăng nhập sinh trắc học (WebAuthn) và thông báo nhắc trả.
- **Xác thực** — đăng ký, đăng nhập (email/mật khẩu hoặc WebAuthn), quên/đặt lại mật khẩu.

Luồng xác thực:
- `auth.ts` cấu hình NextAuth; `theme` và `biometricEnabled` được lưu trong JWT và cập nhật qua `session.update()`.
- `proxy.ts` chặn route: chưa đăng nhập → redirect `/login?callbackUrl=...`; đã đăng nhập mà vào trang auth → redirect tới `callbackUrl` đã qua `safeCallbackUrl` (không có thì `/`). Phải cho qua `/nhom/` (mở nhóm không cần tài khoản) và Server Action gửi tới `/groups/<id>` (để trang đang mở báo "Phiên đăng nhập đã hết hạn" kèm nút đăng nhập, chữ chưa lưu vẫn giữ; action tự kiểm tra quyền). Route `/api/*` tự kiểm tra quyền (cron dùng `lib/cron-auth.ts`).
- `callbackUrl` giữ cả query; sau khi đăng nhập quay lại đó, chỉ nhận đường dẫn trong app (`lib/callback-url.ts`); các link giữa đăng nhập, đăng ký, quên mật khẩu giữ nguyên `callbackUrl`.
- `app/(app)/layout.tsx` kiểm tra session lần nữa, `ensureUserDefaults`, rồi nạp danh sách ví cho `SelectedWalletProvider`.

## 3. Tài liệu quan trọng

Tài liệu thiết kế và kế hoạch triển khai (theo quy trình superpowers) đặt trong:
- `docs/superpowers/specs/` — **spec/thiết kế** tính năng (kết quả brainstorming): mục tiêu, phạm vi, data model, UI, edge case.
- `docs/superpowers/plans/` — **kế hoạch triển khai** từng bước được sinh từ spec.

Quy tắc:
- Trước khi làm một tính năng, kiểm tra spec/plan liên quan trong hai thư mục trên và bám theo đó; nếu code thực tế khác spec, hỏi lại thay vì tự đoán.
- Tính năng mới: viết spec vào `docs/superpowers/specs/YYYY-MM-DD-<ten-tinh-nang>-design.md`, sau đó plan vào `docs/superpowers/plans/YYYY-MM-DD-<ten-tinh-nang>.md`.

Tài liệu khác: `node_modules/next/dist/docs/` (tài liệu Next.js đúng phiên bản).

## 4. Cấu trúc frontend

```
app/
├── layout.tsx               # Root layout: font Be Vietnam Pro, <Providers>, lang="vi"
├── globals.css              # Tailwind v4 + màu theme sáng/tối; màu theo nghĩa: income, expense, warning, hero, primary-soft (kèm *-soft)
├── (auth)/                  # Trang công khai: login, register, forgot-password, reset-password
├── (group)/nhom/[token]/    # Trang công khai của một nhóm chi tiêu, ngoài AppShell
├── (app)/                   # Trang cần đăng nhập, bọc bởi AppShell
│   ├── layout.tsx           # Kiểm tra session, seed dữ liệu, nạp ví
│   ├── page.tsx             # Dashboard "/"
│   ├── transactions/ wallets/ savings/ categories/ budgets/ recurring/ installments/ debts/ groups/ templates/ reports/ settings/
│   ├── more/                # tab "Thêm" trên mobile: lối vào Ví, Sổ tiết kiệm, Định kỳ, Trả góp, Ghi nợ, Chi tiêu nhóm, Báo cáo, Mẫu ghi nhanh, Danh mục, Excel, Cài đặt, cài app
│   ├── loading.tsx, error.tsx
└── api/
    ├── auth/[...nextauth]/  # NextAuth handlers
    ├── webauthn/            # register, authenticate
    ├── cron/                # recurring (ghi định kỳ), reminders (gửi thông báo); đều cần CRON_SECRET
    ├── export/              # transactions, template (Excel)
    └── import/transactions/ # import Excel

components/
├── ui/                      # shadcn/ui primitives ĐÃ chỉnh theo thiết kế (nút cao 44–48px, dialog trượt từ dưới lên trên mobile, button variant "soft") — đừng ghi đè bằng shadcn CLI
├── layout/                  # app-shell (sidebar desktop + bottom-nav mobile), page-header (tiêu đề + nút của mỗi trang), more-view, nav-links (NAV_ITEMS), add-transaction-context (mở form thêm từ mọi nơi)
├── providers.tsx            # SessionProvider, QueryClientProvider, ThemeProvider, TooltipProvider, Toaster
├── <feature>/               # auth, dashboard, transactions, wallets, savings, categories, budgets, recurring, installments, debts, groups, push, templates, reports, settings
│                            #   *-manager.tsx / *-list.tsx: màn hình chính; *-dialog.tsx: form tạo/sửa
│                            #   *-inner.tsx: phần nặng (Highcharts, FullCalendar) load bằng next/dynamic
├── wallets/selected-wallet-context.tsx  # context ví đang chọn (dùng chung toàn app)
└── amount-input, date-picker, date-range-picker, time-input, icon-picker,
    category-tree-select, category-multi-select, image-upload, receipt-viewer,
    confirm-dialog, use-confirm-link, app-icon, category-icon, section-title, summary-strip, hero-total, period-chip, undo-toast, use-action (chạy action + toast + làm mới)   # component dùng chung

actions/      # Server Actions theo domain (auth, wallets, transactions, categories, budgets, savings, recurring, installments, debts, groups, group-sheet, push, templates, dashboard, settings)
models/       # Mongoose models: user, wallet, transaction, category, budget, savings-account, recurring-rule, quick-template, deleted-transaction, receipt-ocr-usage, installment, debt, push-subscription, reminder-log, expense-group, group-expense
lib/          # mongodb, session, serialize, balance, savings, format, date-range, excel, icons, webauthn, seed-defaults, utils (cn),
              # webauthn-rp, app-url, mail (nodemailer), icon-groups (icon theo nhóm + từ khoá tiếng Việt), cloudinary, receipt-image, receipt-ocr, mongo-errors, amount-expression, category-hint, category-selection, default-wallet,
              # bulk-rows, bulk-edit, transaction-query, recurrence, recurring-runner, keypad (bàn phím số), budget-plan, budget-copy, money-references (kiểm tra ví/danh mục dùng được), deleted-transactions, install-target, category-share, month-series, category-grid,
              # installment, installment-records, debt, debt-records, transaction-groups, reminders, reminder-runner, push, push-state, push-devices, callback-url, cron-auth, time-limit,
              # group-access, group-device, group-link, group-members, group-rows, group-split, group-form, group-view, group-realtime, group-live, ably-client,
              # sheet-cells, sheet-navigation, sheet-overlay, sheet-sender, sheet-writer, object-id (+ *.test.ts cạnh file nguồn)
lib/validations/  # Zod schema validate input của Server Actions
tests/integration/  # test cần MongoDB (replica set tạm)
hooks/        # use-debounce, use-wide-screen, use-awake, use-leave-warning
types/        # index.ts (kiểu *Client, enum), next-auth.d.ts (mở rộng Session)
```

Pattern frontend:
- **Page** trong `app/(app)/*/page.tsx` mỏng: là Server Component, chỉ render component feature; tiêu đề nằm trong component qua `PageHeader` (có thể gọi action để lấy dữ liệu ban đầu, vd dashboard).
- **Component feature** là Client Component (`"use client"`): lấy dữ liệu bằng `useQuery` với `queryFn` gọi Server Action và `throw` khi `!result.success`; sau khi ghi dữ liệu thì `queryClient.invalidateQueries(...)` và báo kết quả bằng `toast` (sonner).
- **Form** đặt trong `Dialog`/`Sheet` của shadcn, state quản lý bằng `useState` (kèm cờ `pending`), submit gọi trực tiếp Server Action; validate chính nằm ở server bằng Zod. (`react-hook-form` đã cài nhưng hiện chưa dùng.)
- Thư viện nặng chỉ chạy client (Highcharts, FullCalendar) tách thành `*-inner.tsx` và import qua `next/dynamic` với `ssr: false`.
- Styling dùng Tailwind + `cn()` (`lib/utils.ts`); responsive mobile-first, breakpoint `md:` để chuyển giữa bottom nav và sidebar. Lưới một cột phải ghi rõ `grid-cols-1`: thiếu thì cột nở theo chữ dài nhất và tràn ngang.
- Thiết kế gốc: `docs/design/figma-plugin/` (`src/design.js`, `preview-*.png`). Form thêm giao dịch trên mobile dùng bàn phím số riêng (`transactions/amount-keypad.tsx`), desktop dùng `AmountInput`.
- Thêm trang mới: tạo thư mục trong `app/(app)/`, thêm mục vào `NAV_ITEMS` (`components/layout/nav-links.tsx`) (desktop) và `more-view.tsx` (mobile); thanh dưới chỉ hiện ở các tab chính (`bottom-nav.tsx`).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
