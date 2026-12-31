/* ---------- Màn hình Chi tiêu nhóm: thay danh sách SCREENS nên plugin chỉ vẽ phần này ---------- */
const PEOPLE = ['An', 'Bình', 'Hà', 'Dũng'];
const PCOLOR = ['cat/transport', 'cat/food', 'cat/shopping', 'cat/fun'];
const FUND = 500000;
// ngày, người chi, mục, số tiền, các ô nhập tay theo người
const SPEND = [
  ['26/12', 'Quỹ', 'Thuê xe', 1200000, {}],
  ['26/12', 'An', 'Ăn tối', 640000, {}],
  ['27/12', 'Bình', 'Vé tham quan', 450000, { 3: 0 }],
  ['27/12', 'Quỹ', 'Khách sạn', 600000, {}],
  ['28/12', 'Hà', 'Cà phê', 200000, { 0: 80000 }],
].map(([date, payer, what, amount, fixed]) => {
  const typed = Object.keys(fixed).reduce((s, k) => s + fixed[k], 0), free = PEOPLE.length - Object.keys(fixed).length;
  return { date, payer, what, amount, fixed, parts: PEOPLE.map((_, i) => i in fixed ? fixed[i] : (amount - typed) / free) };
});
const vnd = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const signed = n => (n < 0 ? '−' : '') + vnd(n);
const TOTAL = SPEND.reduce((s, r) => s + r.amount, 0);
const SHARED = PEOPLE.map((_, i) => SPEND.reduce((s, r) => s + r.parts[i], 0));
const PAID = PEOPLE.map(p => SPEND.filter(r => r.payer === p).reduce((s, r) => s + r.amount, 0));
const NEED = PEOPLE.map((_, i) => SHARED[i] - FUND - PAID[i]);
const FUND_LEFT = FUND * PEOPLE.length - SPEND.filter(r => r.payer === 'Quỹ').reduce((s, r) => s + r.amount, 0);
const FOOT = [
  ['Tổng cộng', vnd(TOTAL), SHARED.map(vnd)],
  ['Đã góp quỹ', vnd(FUND * PEOPLE.length), PEOPLE.map(() => vnd(FUND))],
  ['Đã trả', vnd(PAID.reduce((a, b) => a + b, 0)), PAID.map(vnd)],
  ['Cần bù thêm', '', NEED.map(signed)],
];
// Có quỹ: ai dương trả vào quỹ, ai âm được quỹ hoàn. Không có quỹ thì mới trả trực tiếp cho nhau.
const SETTLE = PEOPLE.map((p, i) => NEED[i] > 0 ? [p, 'Quỹ', NEED[i]] : ['Quỹ', p, -NEED[i]]).sort((a, b) => (a[0] === 'Quỹ') - (b[0] === 'Quỹ'));

const colorOf = p => PCOLOR[PEOPLE.indexOf(p)] || 'primary';
const Avatar = (p, s) => Row('Ảnh ' + p, { w: s || 36, h: s || 36, ju: 'c', r: 'full', bg: 'surface' },
  Row('Nền', { w: s || 36, h: s || 36, ju: 'c', r: 'full', bg: colorOf(p), op: 0.16 }, p === 'Quỹ' ? I('piggy-bank', 18, 'primary') : T('Label', p[0], colorOf(p))));
const Toggle = on => Row('Công tắc', { w: 48, h: 28, p: 3, ju: on ? 'e' : 's', r: 'full', bg: on ? 'primary' : 'border' }, F('Nút gạt', { w: 22, h: 22, r: 'full', bg: 'surface' }));
const Input = (value, p, ...tail) => Row('Ô nhập', Object.assign({ w: 'fill', h: 48, p: [0, 14, 0, 14], g: 10, r: 'sm', bg: 'surface', bd: 'border' }, p), T('Body', value, 'text', { w: 'fill', one: 1 }), ...tail);
const Labeled = (label, ...kids) => Col(label, { w: 'fill', g: 6 }, T('Label', label, 'text-2'), ...kids);
const Push = () => F('Đẩy xuống', { w: 'fill', h: 'fill' });
// Trang mở từ link không bắt đăng nhập, nhưng luôn có chỗ để đăng nhập.
const Login = () => Btn('Đăng nhập', 'soft', { h: 44, p: [0, 16, 0, 16] });
const Brand = () => Row('Tên app', { w: 'fill', h: 56, p: [0, 16, 0, 16], g: 10 }, Row('Biểu tượng', { w: 32, h: 32, ju: 'c', r: 10, bg: 'hero' }, I('wallet', 16, 'on-hero')), T('Heading', 'Sổ thu chi', 'text', { w: 'fill' }), Login());
const Stat = items => Card('Tổng quan nhóm', { d: 'r', p: 14 }, items.map(x => Col(x[0], { w: 'fill', g: 2 }, T('Caption', x[0], 'text-2'), T('BodyStrong', x[1], x[2] || 'text'))));

/* --- Danh sách, tạo, sửa --- */
const GroupCard = (name, sub, total, tag, people) => Card('Nhóm ' + name, { p: 16, g: 12 },
  Row('Dòng', { w: 'fill', g: 8 }, Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', name), T('Label', sub, 'text-2')), tag, I('chevron-right', 18, 'text-2')),
  Row('Tổng', { w: 'fill', g: 6 }, Row('Mọi người', { g: 4 }, people.map(p => Avatar(p, 28))), Gap(), T('BodyStrong', total)));
const GroupList = n => Phone(n, 844, Status(), Sub('Chi tiêu nhóm', IconBtn('plus', 'surface', 'primary')),
  Body(T('Body', 'Cùng ghi một bảng chi tiêu, app tự chia tiền và tính ai phải trả ai.', 'text-2', { w: 'fill' }),
    GroupCard('Đà Lạt 3 ngày', '4 người · 5 khoản chi', vnd(TOTAL) + ' ₫', Tag('2 người đang xem', 'ok'), PEOPLE),
    GroupCard('Tiền nhà tháng 12', '3 người · 4 khoản chi', '6.420.000 ₫', null, PEOPLE.slice(0, 3)),
    Push(), Btn('Tạo nhóm', 'primary', { w: 'fill' })));
const GroupForm = (n, edit) => Phone(n, edit ? 940 : 900, Status(), Sub(edit ? 'Sửa nhóm' : 'Tạo nhóm'),
  Body(Labeled('Tên nhóm', Input('Đà Lạt 3 ngày')),
    Row('Số người', { w: 'fill', g: 12 }, Col('Chữ', { w: 'fill' }, T('BodyStrong', 'Số người'), T('Label', 'Từ 2 đến 20 người', 'text-2')), IconBtn('minus', 'muted'), T('Title', edit ? '5' : '4'), IconBtn('plus', 'muted')),
    Labeled('Tên từng người', ...PEOPLE.map((p, i) => Row('Người ' + (i + 1), { w: 'fill', g: 10 }, Avatar(p), Input(p, null, edit && i < 3 ? I('lock', 18, 'text-2') : null))),
      edit ? Row('Người 5', { w: 'fill', g: 10 }, Avatar('Em'), Input('Nhập tên', { bd: 'primary' }, I('x', 18, 'text-2'))) : null,
      edit ? T('Label', 'Người đã trả tiền hoặc có ô nhập tay thì không bớt được. Thêm người thì các ô tự chia được chia lại.', 'text-2', { w: 'fill' }) : null),
    Card('Quỹ nhóm', { p: 16, g: 12 },
      Row('Bật quỹ', { w: 'fill', g: 12 }, Col('Chữ', { w: 'fill' }, T('BodyStrong', 'Dùng quỹ nhóm'), T('Label', 'Mọi người góp trước một khoản', 'text-2')), Toggle(1)),
      Row('Mỗi người góp', { w: 'fill', g: 12 }, T('Label', 'Mỗi người góp', 'text-2', { w: 'fill' }), Input('500.000 ₫', { w: 160 })),
      Row('Tổng quỹ', { w: 'fill' }, T('Label', edit ? 'Tổng quỹ (5 người)' : 'Tổng quỹ (4 người)', 'text-2', { w: 'fill' }), T('BodyStrong', edit ? '2.500.000 ₫' : '2.000.000 ₫', 'primary'))),
    Push(), Btn(edit ? 'Lưu' : 'Tạo nhóm và lấy link', 'primary', { w: 'fill' })));

/* --- Chia sẻ --- */
// Chỉ một link; đổi chế độ thì mọi máy đang mở link đổi theo ngay.
const MODES = [['eye', 'Người đọc', 'Ai có link cũng xem được, không sửa được'], ['pencil', 'Người chỉnh sửa', 'Chọn tên rồi cùng nhập vào bảng']];
const ModeOption = (m, on) => Row('Chế độ ' + m[1], { w: 'fill', p: [10, 14, 10, 14], g: 12, bg: on ? 'primary-soft' : 'surface' }, I(m[0], 20, 'primary'),
  Col('Chữ', { w: 'fill' }, T('BodyStrong', m[1]), T('Caption', m[2], 'text-2', { w: 'fill' })), on ? I('check', 18, 'primary') : null);
const LinkCard = open => Card('Link nhóm', { p: 16, g: 12, clip: 0 },
  Row('Link', { w: 'fill', g: 8 }, Input('sothuchi.app/nhom/k7Qx2m', { bg: 'muted' }), IconBtn('copy', 'primary-soft', 'on-primary-soft'), IconBtn('share', 'primary-soft', 'on-primary-soft')),
  Labeled('Người có link là', Input('Người chỉnh sửa', { bd: open ? 'primary' : 'border' }, I('chevron-down', 18, 'text-2')),
    open ? Card('Danh sách chế độ', { p: [4, 0, 4, 0], g: 0 }, MODES.map((m, i) => ModeOption(m, i === 1))) : null),
  T('Label', 'Đổi chế độ thì mọi máy đang mở link đổi theo ngay, không cần gửi lại link.', 'text-2', { w: 'fill' }),
  Row('Đổi', { g: 6 }, I('repeat', 16, 'primary'), T('Label', 'Đổi link mới (link cũ hết dùng được)', 'primary')));
const Member = (p, sub, action) => Row('Thành viên ' + p, { w: 'fill', p: [8, 16, 8, 16], g: 12 }, Avatar(p), Col('Chữ', { w: 'fill' }, T('BodyStrong', p), T('Label', sub, 'text-2')), action ? T('Label', action, 'expense') : null);
const Share2 = (n, open) => Phone(n, open ? 960 : 844, Status(), Sub('Chia sẻ nhóm'),
  Body(LinkCard(open),
    Col('Đã vào', { w: 'fill', g: 8 }, Head('Đã vào 3/4 người'),
      List(Member('An', 'Bạn · người tạo'), Member('Bình', 'Đang xem', 'Gỡ'), Member('Hà', 'Vào lúc 10:24', 'Gỡ'), Member('Dũng', 'Chưa vào'))),
    T('Label', 'Gỡ khi ai đó đổi máy hoặc chọn nhầm tên. Số liệu của người đó vẫn giữ nguyên.', 'text-2', { w: 'fill' })));

/* --- Người nhận link --- */
const PickRow = (p, state) => Row('Chọn ' + p, { w: 'fill', h: 64, p: [0, 16, 0, 16], g: 12, r: 'md', bg: state === 'on' ? 'primary-soft' : state === 'taken' ? 'muted' : 'surface', bd: state === 'on' ? 'primary' : 'border' },
  Avatar(p), T('BodyStrong', p, state === 'taken' ? 'text-2' : 'text', { w: 'fill' }), state === 'taken' ? T('Label', 'Đã có người chọn', 'text-2') : state === 'on' ? I('check', 20, 'primary') : null);
const Join = n => Phone(n, 844, Status(), Brand(),
  Body(Col('Lời mời', { w: 'fill', g: 4 }, T('Title', 'Đà Lạt 3 ngày'), T('Body', 'Bạn là ai trong nhóm? Tên này sẽ hiện ở ô bạn đang nhập.', 'text-2', { w: 'fill' })),
    Col('Danh sách tên', { w: 'fill', g: 10 }, PickRow('An', 'taken'), PickRow('Bình', 'taken'), PickRow('Hà', 'on'), PickRow('Dũng')),
    T('Label', 'Không cần tài khoản, lần sau mở link trên máy này sẽ vào thẳng. Đăng nhập thì tên gắn với tài khoản, đổi máy vẫn vào được.', 'text-2', { w: 'fill' }),
    Push(), Btn('Vào nhóm với tên Hà', 'primary', { w: 'fill' })));
const Full = n => Phone(n, 844, Status(), Brand(),
  Col('Nội dung', { w: 'fill', h: 'fill', p: [0, 24, 80, 24], g: 16, al: 'c', ju: 'c' }, CatIcon('users', 'warning', 72), T('Title', 'Đã đủ người'),
    Row('Giải thích', { w: 300 }, T('Body', 'Nhóm Đà Lạt 3 ngày đã đủ 4 người. Nếu bạn là thành viên, hãy đăng nhập tài khoản đã dùng, hoặc nhờ người tạo nhóm gỡ thiết bị cũ.', 'text-2', { w: 'fill' })),
    Row('Nút', { g: 8 }, Btn('Thử lại', 'plain'), Btn('Đăng nhập', 'primary'))));

/* --- Bảng: dùng chung cho điện thoại và máy tính --- */
const Cell = (w, h, value, p, abs) => Row('Ô', Object.assign({ w, h, p: [0, 10, 0, 10], ju: 'e', bg: 'surface', bd: 'border' }, p), value, abs);
const Num = (t, c, s) => T(s || 'Label', t, c || 'text');
// Người đang ở ô: viền màu và tên nằm trên mép ô.
const Here = (who, x) => Row('Đang sửa: ' + who, { abs: [x || 0, -16], h: 18, p: [0, 6, 0, 6], r: 4, bg: colorOf(who) }, T('Caption', who, 'surface'));
const PartCell = (r, i, w, h, who) => {
  const typed = i in r.fixed, zero = r.parts[i] === 0;
  return Cell(w, h, Row('Số', { g: 6 }, typed ? F('Dấu nhập tay', { w: 6, h: 6, r: 'full', bg: 'warning' }) : null, Num(vnd(r.parts[i]), zero ? 'text-2' : 'text')),
    { bg: zero ? 'muted' : 'surface', bd: who ? colorOf(who) : 'border' }, who ? Here(who) : null);
};
// Ô đang gõ: viền màu chính, con trỏ sau chữ.
const Typing = (w, h, t, right) => Row('Ô đang nhập', { w, h, p: [0, 10, 0, 10], g: 2, ju: right ? 'e' : 's', bg: 'primary-soft', bd: 'primary' }, t ? T('Label', t, 'on-primary-soft') : null, F('Con trỏ', { w: 2, h: 18, bg: 'primary' }));
const footColor = (row, i) => row !== 3 ? 'text' : NEED[i] > 0 ? 'expense' : NEED[i] < 0 ? 'income' : 'text';
const Legend = () => Row('Chú thích', { w: 'fill', g: 16 },
  Row('Nhập tay', { g: 6 }, F('Dấu', { w: 6, h: 6, r: 'full', bg: 'warning' }), T('Caption', 'Số nhập tay', 'text-2')), T('Caption', 'Cần bù thêm: số âm là được nhận lại', 'text-2'));

// Điện thoại: STT và Mục đứng yên, các cột còn lại cuộn ngang. Mọi ô đều sửa ngay tại chỗ.
const PH = 44, PCOLS = [['Số tiền', 90], ['Người chi', 88], ['Ngày', 64]].concat(PEOPLE.map(p => [p, 84]));
const PhoneTable = o => {
  const from = o.from || 0, shown = PCOLS.slice(from);
  const left = (w, t, extra) => Row('Ô', { w, h: PH, p: [0, 8, 0, 10], g: 4, bg: 'surface', bd: 'border' }, T('Label', t, 'text', { w: 'fill', one: 1 }), extra);
  const cell = (r, k, c) => {
    const who = o.here && o.here[1] === k && o.here[2] === c ? o.here[0] : null, w = PCOLS[c][1];
    if (c === 0) return Cell(w, PH, Num(vnd(r.amount)), { bd: who ? colorOf(who) : 'border' }, who ? Here(who) : null);
    if (c === 1) return left(w, r.payer, I('chevron-down', 14, 'text-2'));
    if (c === 2) return left(w, r.date);
    return PartCell(r, c - 3, w, PH, who);
  };
  return Card('Bảng chi', { g: 0 },
    Row('Tiêu đề cột', { h: 36 }, Cell(32, 36, T('Caption', '#', 'text-2'), { bg: 'muted', p: 0, ju: 'c' }), Cell(110, 36, T('Caption', 'Mục', 'text-2', { w: 'fill' }), { bg: 'muted' }), shown.map(c => Cell(c[1], 36, T('Caption', c[0], 'text-2', c[0] === 'Người chi' || c[0] === 'Ngày' ? { w: 'fill' } : undefined), { bg: 'muted' }))),
    SPEND.map((r, k) => Row('Dòng ' + (k + 1), { h: PH }, Cell(32, PH, Num(String(k + 1), 'text-2'), { p: 0, ju: 'c' }), left(110, r.what), shown.map((c, i) => cell(r, k, i + from)))),
    o.adding ? Row('Dòng mới', { h: PH }, Cell(32, PH, Num('6', 'text-2'), { p: 0, ju: 'c' }), left(110, 'Ăn sáng'), Typing(90, PH, '180.000', 1), left(88, 'Hà', I('chevron-down', 14, 'text-2')), left(64, '28/12')) : null,
    Row('Thêm', { w: 'fill', h: 44, p: [0, 10, 0, 8], g: 8, bg: 'surface' }, I('plus', 18, 'primary'), T('Label', 'Thêm dòng', 'primary')));
};
const PhoneFoot = from => Card('Dòng tổng cố định', { g: 0 },
  FOOT.map((f, k) => {
    const bg = k === 3 ? 'primary-soft' : 'muted';
    return Row(f[0], { h: 38 }, Cell(142, 38, T('Label', f[0], k === 3 ? 'on-primary-soft' : 'text-2', { w: 'fill' }), { bg }),
      PCOLS.slice(from || 0).map((c, i) => { const n = i + (from || 0); return Cell(c[1], 38, n === 0 ? Num(f[1]) : n > 2 ? Num(f[2][n - 3], footColor(k, n - 3)) : null, { bg }); }));
  }));
const Presence = () => Row('Đang xem', { g: 4 }, ['An', 'Bình'].map(p => Avatar(p, 28)));
const SheetPhone = n => Phone(n, 844, Status(), Sub('Đà Lạt 3 ngày', Presence(), IconBtn('share', 'surface', 'primary'), IconBtn('ellipsis', 'surface')),
  Body(Seg(['Bảng chi', 'Ai trả ai'], 0), PhoneTable({ from: 3, here: ['Bình', 1, 3] }), Legend(), Push(), PhoneFoot(3)));

// Người nhận link: không có nút quay lại, chia sẻ, sửa nhóm.
const SheetGuest = n => Phone(n, 900, Status(), Brand(),
  Body(Row('Nhóm', { w: 'fill', g: 8 }, Col('Chữ', { w: 'fill' }, T('Heading', 'Đà Lạt 3 ngày'), T('Label', 'Bạn đang nhập với tên Hà', 'text-2')), Presence()),
    Seg(['Bảng chi', 'Ai trả ai'], 0), PhoneTable({ here: ['Bình', 2, 0] }), Legend(), Push(), PhoneFoot()));

// Gõ thẳng vào ô: bàn phím số của app hiện lên, dòng tổng tạm ẩn, "Ô tiếp" chuyển sang ô bên cạnh.
const TypePhone = n => Phone(n, 844, Status(), Brand(),
  Col('Nội dung', { w: 'fill', h: 'fill', p: [8, 16, 12, 16], g: 12 }, PhoneTable({ adding: 1 }), Push()),
  Col('Bàn phím', { w: 'fill', p: [10, 16, 24, 16], g: 8, bg: 'bg', bd: 'border' },
    Row('Ô đang nhập', { w: 'fill', g: 8 }, Col('Chữ', { w: 'fill' }, T('BodyStrong', 'Số tiền, dòng 6'), T('Caption', 'Mỗi người 45.000 ₫', 'text-2')), Btn('Xong', 'plain', { h: 44, p: [0, 16, 0, 16] }), Btn('Ô tiếp', 'primary', { h: 44, p: [0, 16, 0, 16] })),
    KEYS.map(k => Row('Hàng phím', { w: 'fill', g: 6 }, k.map(Key)))));

/* --- Ai trả ai --- */
const Pay = ([from, to, amount], p) => Row(from + ' trả ' + to, Object.assign({ w: 'fill', p: [12, 16, 12, 16], g: 10 }, p), Avatar(from), I('arrow-right', 18, 'text-2'), Avatar(to),
  T('BodyStrong', from === 'Quỹ' ? 'Quỹ hoàn ' + to : from + ' trả quỹ', 'text', { w: 'fill' }), T('BodyStrong', vnd(amount) + ' ₫', 'primary'));
const PersonSum = i => Row('Tổng ' + PEOPLE[i], { w: 'fill', p: [10, 16, 10, 16], g: 12 }, Avatar(PEOPLE[i]),
  Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', PEOPLE[i]), T('Caption', 'Tiêu ' + vnd(SHARED[i]) + ' · Đã trả ' + vnd(PAID[i]), 'text-2')),
  Col('Kết quả', { al: 'e', g: 2 }, T('BodyStrong', vnd(NEED[i]) + ' ₫', NEED[i] > 0 ? 'expense' : 'income'), T('Caption', NEED[i] > 0 ? 'Cần bù' : 'Nhận lại', 'text-2')));
const SettlePhone = n => Phone(n, 930, Status(), Sub('Đà Lạt 3 ngày', Presence(), IconBtn('share', 'surface', 'primary'), IconBtn('ellipsis', 'surface')),
  Body(Seg(['Bảng chi', 'Ai trả ai'], 1), Stat([['Tổng chi', vnd(TOTAL) + ' ₫'], ['Quỹ đang còn', vnd(FUND_LEFT) + ' ₫', 'primary']]),
    Col('Cần chuyển', { w: 'fill', g: 8 }, Head('Ai trả tiền cho ai'), List(SETTLE.map(x => Pay(x))), T('Label', 'Thu và hoàn xong thì quỹ về 0 ₫.', 'text-2')),
    Col('Từng người', { w: 'fill', g: 8 }, Head('Từng người'), List(PEOPLE.map((_, i) => PersonSum(i))))));

/* --- Máy tính --- */
const RH = 44, PW = 112;
const WideTable = (edit, whatW) => {
  const head = (w, t, left) => Cell(w, 40, T('Label', t, 'text-2', left ? { w: 'fill' } : undefined), { bg: 'muted' });
  const left = (w, h, t, p, extra) => Row('Ô', Object.assign({ w, h, p: [0, 10, 0, 10], g: 6, bg: 'surface', bd: 'border' }, p), T('Label', t, 'text', { w: 'fill', one: 1 }), extra);
  const end = edit ? 44 : 0;
  return Card('Bảng chi', { g: 0 },
    Row('Tiêu đề cột', { h: 40 }, head(48, 'STT'), head(100, 'Ngày chi', 1), head(128, 'Người chi', 1), head(whatW, 'Mục', 1), head(128, 'Số tiền'), PEOPLE.map(p => head(PW, p)), edit ? head(end, '') : null),
    SPEND.map((r, k) => {
      const here = edit && k === 2, there = edit && k === 4;
      return Row('Dòng ' + (k + 1), { h: RH }, Cell(48, RH, Num(String(k + 1), 'text-2')), left(100, RH, r.date),
        left(128, RH, r.payer, null, edit ? I('chevron-down', 16, 'text-2') : null),
        Row('Ô', { w: whatW, h: RH, p: [0, 10, 0, 10], bg: 'surface', bd: here ? colorOf('Bình') : 'border' }, T('Label', r.what, 'text', { w: 'fill', one: 1 }), here ? Here('Bình', whatW - 40) : null),
        Cell(128, RH, Num(vnd(r.amount), 'text', 'BodyStrong')), PEOPLE.map((_, i) => PartCell(r, i, PW, RH, there && i === 2 ? 'Hà' : null)),
        edit ? Cell(end, RH, I('trash-2', 16, 'text-2'), { p: 0, ju: 'c' }) : null);
    }),
    edit ? Row('Dòng mới', { h: RH }, Cell(48, RH, Num('6', 'text-2')), left(100, RH, '28/12'), left(128, RH, 'An', null, I('chevron-down', 16, 'text-2')), Typing(whatW, RH, 'Ăn sáng'),
      Cell(128, RH, null), PEOPLE.map(() => Cell(PW, RH, null)), Cell(end, RH, I('trash-2', 16, 'text-2'), { p: 0, ju: 'c' })) : null,
    edit ? Row('Thêm', { w: 'fill', h: RH, p: [0, 14, 0, 14], g: 8, bg: 'surface' }, I('plus', 18, 'primary'), T('Label', 'Thêm dòng', 'primary')) : null,
    FOOT.map((f, k) => {
      const bg = k === 3 ? 'primary-soft' : 'muted';
      return Row(f[0], { h: 40 }, Row('Ô', { w: 276 + whatW, h: 40, p: [0, 14, 0, 14], bg, bd: 'border' }, T('BodyStrong', f[0], k === 3 ? 'on-primary-soft' : 'text', { w: 'fill' })),
        Cell(128, 40, Num(f[1], 'text', 'BodyStrong'), { bg }), f[2].map((v, i) => Cell(PW, 40, Num(v, footColor(k, i), 'BodyStrong'), { bg })), edit ? Cell(end, 40, null, { bg }) : null);
    }));
};
const WideSettle = () => Col('Ai trả tiền cho ai', { w: 'fill', g: 10 }, Head('Ai trả tiền cho ai'),
  [0, 2].map(o => Row('Các lượt chuyển', { w: 'fill', g: 12 }, SETTLE.slice(o, o + 2).map(x => Pay(x, { r: 'md', bg: 'surface', bd: 'border' })))));
const SIDE2 = [['house', 'Tổng quan'], ['arrow-left-right', 'Giao dịch'], ['piggy-bank', 'Ngân sách'], ['repeat', 'Định kỳ'], ['credit-card', 'Trả góp'], ['hand-coins', 'Ghi nợ'], ['users', 'Chi tiêu nhóm'], ['zap', 'Mẫu ghi nhanh'], ['chart-pie', 'Báo cáo'], ['wallet', 'Ví'], ['landmark', 'Sổ tiết kiệm'], ['tags', 'Danh mục'], ['settings', 'Cài đặt']];
const WideOwner = n => Row(n, { w: 1440, h: 900, al: 's', bg: 'bg', clip: 1, bd: 'border' },
  Col('Thanh bên', { w: 248, h: 'fill', p: [24, 12, 24, 12], g: 4, bg: 'surface', bd: 'border' }, Row('Tên app', { p: [0, 12, 20, 12], g: 10 }, Row('Biểu tượng', { w: 36, h: 36, ju: 'c', r: 'sm', bg: 'hero' }, I('wallet', 18, 'on-hero')), T('Heading', 'Sổ thu chi')),
    SIDE2.map((s, i) => Row(s[1], { w: 'fill', h: 44, p: [0, 12, 0, 12], g: 12, r: 'sm', bg: i === 6 ? 'primary-soft' : undefined }, I(s[0], 20, i === 6 ? 'on-primary-soft' : 'text-2'), T('BodyStrong', s[1], i === 6 ? 'on-primary-soft' : 'text-2')))),
  Col('Vùng chính', { w: 'fill', h: 'fill', p: [24, 32, 24, 32], g: 18 },
    Row('Đầu trang', { w: 'fill', g: 10 }, IconBtn('chevron-left', 'surface'), Col('Tiêu đề', { w: 'fill' }, T('Title', 'Đà Lạt 3 ngày'), T('Label', '4 người · Quỹ 2.000.000 ₫, còn ' + vnd(FUND_LEFT) + ' ₫', 'text-2')),
      Row('Đang xem', { g: 4 }, ['An', 'Bình', 'Hà'].map(p => Avatar(p, 32))), T('Label', '3 người đang xem', 'text-2'), Btn('Sửa nhóm', 'plain', { h: 44 }), Btn('Chia sẻ', 'primary', { h: 44 })),
    WideTable(1, 232), Legend(), WideSettle()));
const ModeNotice = t => Row('Báo đổi chế độ', { w: 'fill', p: [10, 14, 10, 14], g: 10, r: 'sm', bg: 'primary-soft' }, I('eye', 18, 'on-primary-soft'), T('Label', t, 'on-primary-soft', { w: 'fill' }));
const WideGuest = n => Col(n, { w: 1200, h: 940, bg: 'bg', clip: 1, bd: 'border' },
  Row('Thanh trên', { w: 'fill', h: 64, p: [0, 32, 0, 32], g: 10, bg: 'surface', bd: 'border' }, Row('Biểu tượng', { w: 32, h: 32, ju: 'c', r: 10, bg: 'hero' }, I('wallet', 16, 'on-hero')), T('Heading', 'Sổ thu chi'), Gap(),
    Row('Chỉ đọc', { h: 32, p: [0, 12, 0, 12], g: 6, r: 'full', bg: 'muted' }, I('eye', 16, 'text-2'), T('Label', 'Người đọc', 'text-2')), Login()),
  Col('Nội dung', { w: 'fill', h: 'fill', p: [24, 32, 24, 32], g: 18 }, Col('Tiêu đề', { w: 'fill' }, T('Title', 'Đà Lạt 3 ngày'), T('Label', '4 người · Quỹ 2.000.000 ₫, còn ' + vnd(FUND_LEFT) + ' ₫ · Tự cập nhật khi có thay đổi', 'text-2')),
    ModeNotice('Người tạo vừa chuyển link sang Người đọc. Bạn vẫn xem được, chưa sửa được.'),
    WideTable(0, 284), Legend(), WideSettle()));

const dark = s => Object.assign(s, { dark: 1 });
SCREENS = [
  { title: 'Chi tiêu nhóm: người tạo', items: [GroupList('31 Danh sách nhóm'), GroupForm('32 Tạo nhóm'), Share2('33 Chia sẻ link'), Share2('34 Chọn chế độ link', 1), GroupForm('35 Sửa nhóm', 1)] },
  { title: 'Chi tiêu nhóm: vào link và nhập trên điện thoại', items: [Join('36 Chọn tên khi vào'), Full('37 Đã đủ người'), SheetGuest('38 Bảng chi, người nhận link'), SheetPhone('39 Bảng chi, cuộn ngang'), TypePhone('40 Thêm dòng, nhập trên ô'), SettlePhone('41 Ai trả ai'), dark(SheetPhone('42 Bảng chi, tối'))] },
  { title: 'Chi tiêu nhóm: máy tính', items: [WideOwner('43 Bảng chi, cùng nhập'), WideGuest('44 Link ở chế độ Người đọc')] },
];
