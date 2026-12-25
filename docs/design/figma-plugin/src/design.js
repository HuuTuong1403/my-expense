/* ---------- Token ---------- */
const COLORS = {
  bg: ['F4F7F6', '0B1412'], surface: ['FFFFFF', '14201D'], muted: ['E8EFED', '1F2E2A'],
  text: ['10211D', 'ECF4F2'], 'text-2': ['566661', '9BB0AA'], border: ['DCE5E2', '263733'],
  primary: ['0F766E', '2DD4BF'], 'on-primary': ['FFFFFF', '04211D'],
  'primary-soft': ['D5F0EB', '12403A'], 'on-primary-soft': ['0B5850', '8FE9DC'],
  income: ['15803D', '4ADE80'], 'income-soft': ['DCF5E4', '143A23'],
  expense: ['C81E1E', 'F87171'], 'expense-soft': ['FDE5E5', '43201F'],
  warning: ['A34A07', 'FBBF24'], 'warning-soft': ['FEF0D3', '3D2E0B'],
  hero: ['0B4F49', '0E3B36'], 'on-hero': ['FFFFFF', 'F2FBF9'], 'on-hero-2': ['B9DEDA', 'A5CFC9'],
  'cat/food': ['EA6A0C', 'FB923C'], 'cat/transport': ['2F74E8', '60A5FA'], 'cat/home': ['7C4DEB', 'A78BFA'],
  'cat/shopping': ['DB3A8A', 'F472B6'], 'cat/health': ['DF3B3B', 'F87171'], 'cat/education': ['5558E0', '818CF8'],
  'cat/fun': ['0E9384', '2DD4BF'], 'cat/bill': ['9A45E6', 'C084FC'], 'cat/other': ['64748B', '94A3B8'],
  'cat/income': ['15803D', '4ADE80'],
};
const FONT = 'Be Vietnam Pro';
const STYLES = {
  Display: [36, 44, 'Bold'], Title: [22, 28, 'SemiBold'], Heading: [17, 24, 'SemiBold'],
  Body: [15, 22, 'Regular'], BodyStrong: [15, 22, 'SemiBold'], Label: [13, 18, 'Medium'],
  Caption: [12, 16, 'Medium'], Keypad: [26, 32, 'Medium'],
};
const RADII = { sm: 12, md: 16, lg: 24, full: 999 };

/* ---------- Mô tả layout (dùng chung cho Figma và bản xem trước) ----------
   d: hướng (r/c) · w,h: số | 'fill' | bỏ trống = hug · g: gap · p: padding · bg/op: nền
   al/ju: căn cross/main (s/c/e/b) · abs: vị trí tuyệt đối · comp: tên component */
const F = (n, p, ...kids) => Object.assign({ k: 'F', n, d: 'r', kids: [].concat.apply([], kids).filter(Boolean) }, p);
const Row = (n, p, ...kids) => F(n, Object.assign({ d: 'r', al: 'c' }, p), ...kids);
const Col = (n, p, ...kids) => F(n, Object.assign({ d: 'c' }, p), ...kids);
const T = (s, t, c, p) => Object.assign({ k: 'T', s, t, c: c || 'text' }, p);
const I = (i, size, c) => ({ k: 'I', i, size: size || 20, c: c || 'text' });
const Gap = () => F('Khoảng trống', { w: 'fill', h: 1 });

/* ---------- Component ---------- */
const CatIcon = (icon, color, s) => Row('Icon danh mục', { w: s || 44, h: s || 44, ju: 'c', r: 'full', bg: color, op: 0.14 }, I(icon, s && s < 40 ? 16 : 20, color));
const Btn = (label, kind, p) => {
  const m = { primary: ['primary', 'on-primary'], soft: ['primary-soft', 'on-primary-soft'], plain: ['muted', 'text'], danger: ['expense-soft', 'expense'] }[kind || 'primary'];
  return Row('Nút', Object.assign({ h: 48, p: [0, 20, 0, 20], ju: 'c', r: 'md', bg: m[0], comp: 'Nút' }, p), T('BodyStrong', label, m[1]));
};
const IconBtn = (icon, bg, c) => Row('Nút icon', { w: 44, h: 44, ju: 'c', r: 'full', bg: bg || 'muted', comp: 'Nút icon' }, I(icon, 20, c));
const Chip = (label, on, p) => Row('Chip', Object.assign({ h: 44, p: [0, 16, 0, 16], ju: 'c', r: 'full', bg: on ? 'primary' : 'surface', bd: on ? 'primary' : 'border', comp: 'Chip' }, p), T('Label', label, on ? 'on-primary' : 'text'));
const IChip = (icon, label, p) => Row('Chip icon', Object.assign({ h: 44, g: 8, p: [0, 14, 0, 12], ju: 'c', r: 'full', bg: 'surface', bd: 'border', comp: 'Chip icon' }, p), I(icon, 18, 'primary'), T('Label', label));
const Tag = (label, kind) => {
  const m = { warn: ['warning-soft', 'warning'], bad: ['expense-soft', 'expense'], ok: ['income-soft', 'income'] }[kind];
  return Row('Nhãn', { p: [3, 8, 3, 8], r: 'full', bg: m[0], comp: 'Nhãn' }, T('Caption', label, m[1]));
};
const Tx = (icon, color, title, sub, amount, kind, p) => Row('Dòng giao dịch', Object.assign({ w: 'fill', g: 12, p: [10, 16, 10, 16], comp: 'Dòng giao dịch' }, p),
  CatIcon(icon, color),
  Col('Nội dung', { w: 'fill', g: 2 }, T('BodyStrong', title, 'text', { w: 'fill', one: 1 }), T('Label', sub, 'text-2', { w: 'fill', one: 1 })),
  T('BodyStrong', amount, kind === 'in' ? 'income' : kind === 'out' ? 'expense' : 'text'));
const Card = (n, p, ...kids) => Col(n, Object.assign({ w: 'fill', r: 'md', bg: 'surface', bd: 'border', clip: 1 }, p), ...kids);
const Head = (title, link) => Row('Tiêu đề mục', { w: 'fill' }, T('Heading', title), Gap(), link ? T('Label', link, 'primary') : null);
const Bar = (pct, color, w) => F('Thanh tiến độ', { w, h: 8, r: 'full', bg: 'muted', clip: 1 }, F('Đã dùng', { w: Math.round(w * Math.min(pct, 100) / 100), h: 8, r: 'full', bg: color }));
const Seg = (items, on) => Row('Chọn loại', { w: 'fill', h: 48, p: 2, g: 2, r: 'full', bg: 'muted' },
  items.map((t, i) => Row('Mục', { w: 'fill', h: 44, ju: 'c', r: 'full', bg: i === on ? 'surface' : undefined }, T('Label', t, i === on ? 'text' : 'text-2'))));

const Status = () => Row('Thanh trạng thái', { w: 'fill', h: 44, p: [0, 24, 0, 24] }, T('Label', '9:41'), Gap(),
  Row('Pin', { w: 24, h: 12, p: 2, r: 4, bd: 'text' }, F('Mức pin', { w: 16, h: 8, r: 2, bg: 'text' })));
const NAV = [['house', 'Tổng quan'], ['arrow-left-right', 'Giao dịch'], null, ['piggy-bank', 'Ngân sách'], ['ellipsis', 'Thêm']];
const Nav = on => Row('Thanh điều hướng', { w: 'fill', h: 84, p: [8, 8, 20, 8], bg: 'surface', bd: 'border', comp: 'Thanh điều hướng' },
  NAV.map((x, i) => x
    ? Col(x[1], { w: 'fill', h: 52, g: 4, al: 'c', ju: 'c' }, I(x[0], 22, i === on ? 'primary' : 'text-2'), T('Caption', x[1], i === on ? 'primary' : 'text-2'))
    : Row('Thêm giao dịch', { w: 'fill', h: 56, ju: 'c' }, Row('Nút thêm', { w: 56, h: 56, ju: 'c', r: 'full', bg: 'primary', sh: 1 }, I('plus', 26, 'on-primary')))));
const Top = (title, ...right) => Row('Đầu trang', { w: 'fill', h: 56, p: [0, 16, 0, 16], g: 8 }, T('Title', title, 'text', { w: 'fill' }), ...right);
const Sub = (title, ...right) => Row('Đầu trang', { w: 'fill', h: 56, p: [0, 16, 0, 8], g: 4 }, IconBtn('chevron-left', 'bg'), T('Heading', title, 'text', { w: 'fill' }), ...right);
const Body = (...kids) => Col('Nội dung', { w: 'fill', h: 'fill', p: [8, 16, 24, 16], g: 16 }, ...kids);
const Phone = (n, h, ...kids) => Col(n, { w: 390, h: h || 844, bg: 'bg', clip: 1, r: 'lg', bd: 'border' }, ...kids);
const Sheet = (h, sheetH, ...kids) => [
  F('Lớp phủ', { abs: [0, 0], w: 390, h, bg: 'black', op: 0.45 }),
  Col('Bảng kéo lên', { abs: [0, h - sheetH], w: 390, h: sheetH, p: [10, 16, 28, 16], g: 16, r: 'lg', bg: 'bg' },
    Row('Tay kéo', { w: 'fill', ju: 'c' }, F('Vạch', { w: 40, h: 4, r: 'full', bg: 'border' })), ...kids)];
const Field = (label, value, icon) => Col('Ô nhập', { w: 'fill', g: 6 }, T('Label', label, 'text-2'),
  Row('Giá trị', { w: 'fill', h: 48, p: [0, 14, 0, 14], g: 10, r: 'sm', bg: 'surface', bd: 'border' }, I(icon, 20, 'primary'), T('Body', value, 'text', { w: 'fill', one: 1 }), I('chevron-down', 18, 'text-2')));

/* ---------- Khối dùng lại ---------- */
const Hero = () => Col('Số dư', { w: 'fill', p: 20, g: 16, r: 'lg', bg: 'hero' },
  Row('Ví đang xem', { w: 'fill', g: 6 }, T('Label', 'Tất cả ví', 'on-hero-2'), I('chevron-down', 16, 'on-hero-2')),
  Col('Số tiền', { w: 'fill', g: 2 }, T('Display', '31.220.000 ₫', 'on-hero'), T('Label', 'Tài sản khả dụng', 'on-hero-2')),
  Row('Thu chi tháng', { w: 'fill', g: 12 },
    [['Thu tháng 12', '22.000.000 ₫'], ['Chi tháng 12', '9.900.000 ₫']].map(x => Col(x[0], { w: 'fill', g: 2 }, T('Label', x[0], 'on-hero-2'), T('BodyStrong', x[1], 'on-hero')))));
const Daily = w => Card('Còn tiêu được', { p: 16, g: 12 },
  Row('Dòng chính', { w: 'fill' }, Col('Mức mỗi ngày', { w: 'fill', g: 2 }, T('Label', 'Còn tiêu được mỗi ngày', 'text-2'), T('Title', '300.000 ₫')), Tag('Đã dùng 83%', 'warn')),
  Bar(83, 'warning', w),
  T('Label', 'Còn 2.100.000 ₫ cho 7 ngày cuối tháng', 'text-2'));
const QUICK = [['coffee', 'cat/food', 'Cà phê', '35.000'], ['utensils', 'cat/food', 'Ăn trưa', '65.000'], ['fuel', 'cat/transport', 'Đổ xăng', '80.000']];
const Quick = () => Col('Ghi nhanh', { w: 'fill', g: 10 }, Head('Ghi nhanh', 'Sửa mẫu'),
  Row('Mẫu', { w: 'fill', g: 8 }, QUICK.map(q => Col('Mẫu ' + q[2], { w: 'fill', p: 12, g: 8, r: 'md', bg: 'surface', bd: 'border' },
    CatIcon(q[0], q[1], 36), Col('Chữ', { g: 0 }, T('Label', q[2]), T('Label', q[3] + ' ₫', 'text-2'))))));
const Pending = () => Row('Chờ xác nhận', { w: 'fill', p: 12, g: 12, r: 'md', bg: 'primary-soft' },
  I('repeat', 20, 'on-primary-soft'),
  Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', 'Tiền internet đến hạn', 'on-primary-soft'), T('Label', '220.000 ₫ · Vietcombank', 'on-primary-soft')),
  Btn('Ghi', 'primary', { h: 44, p: [0, 18, 0, 18] }));
const TODAY = () => [
  Tx('fuel', 'cat/transport', 'Di chuyển', '17:45 · Đổ xăng', '−80.000 ₫', 'out'),
  Tx('utensils', 'cat/food', 'Ăn uống', '12:20 · Ăn trưa', '−65.000 ₫', 'out'),
  Tx('coffee', 'cat/food', 'Cafe', '08:12 · Cà phê sáng', '−35.000 ₫', 'out')];
const YESTERDAY = () => [
  Tx('banknote', 'cat/income', 'Ngân hàng', '19:05 · Anh Minh chuyển tiền', '+500.000 ₫', 'in'),
  Tx('shopping-bag', 'cat/shopping', 'Mua sắm', '18:30 · Siêu thị', '−412.000 ₫', 'out'),
  Tx('car', 'cat/transport', 'Di chuyển', '08:40 · Đi làm', '−58.000 ₫', 'out')];
const List = (...rows) => Card('Danh sách', { p: [6, 0, 6, 0] }, ...rows);
const Recent = () => Col('Gần đây', { w: 'fill', g: 10 }, Head('Hôm nay', 'Xem tất cả'), List(TODAY()));
const Day = (title, sum, color, ...rows) => Col(title, { w: 'fill', g: 8 },
  Row('Ngày', { w: 'fill', p: [0, 4, 0, 4] }, T('Label', title, 'text-2'), Gap(), T('Label', sum, color)), List(...rows));
const Summary = () => Card('Tổng tháng', { d: 'r', p: 14 },
  [['Thu', '22.000.000 ₫', 'income'], ['Chi', '9.900.000 ₫', 'expense'], ['Còn lại', '12.100.000 ₫', 'text']].map(x => Col(x[0], { w: 'fill', g: 2 }, T('Caption', x[0], 'text-2'), T('Label', x[1], x[2]))));

/* ---------- Màn hình ---------- */
const Home = n => Phone(n, 1056, Status(),
  Row('Đầu trang', { w: 'fill', h: 56, p: [0, 16, 0, 16], g: 8 }, Col('Lời chào', { w: 'fill' }, T('Label', 'Thứ Sáu, 25/12', 'text-2'), T('Heading', 'Tổng quan')), IconBtn('chart-pie', 'surface'), IconBtn('bell', 'surface')),
  Body(Hero(), Pending(), Quick(), Daily(326), Recent()), Nav(0));

const CATS = [['utensils', 'cat/food', 'Ăn uống'], ['coffee', 'cat/food', 'Cafe'], ['car', 'cat/transport', 'Di chuyển'], ['shopping-bag', 'cat/shopping', 'Mua sắm'],
  ['receipt', 'cat/bill', 'Hóa đơn'], ['house', 'cat/home', 'Nhà cửa'], ['heart-pulse', 'cat/health', 'Sức khỏe'], ['ellipsis', 'cat/other', 'Tất cả']];
const CatCell = (c, on) => Col('Danh mục ' + c[2], { w: 'fill', h: 72, g: 4, al: 'c', ju: 'c', r: 'sm', bg: on ? 'primary-soft' : undefined, bd: on ? 'primary' : undefined }, CatIcon(c[0], c[1], 40), T('Caption', c[2], on ? 'on-primary-soft' : 'text'));
const KEYS = [['7', '8', '9', '÷'], ['4', '5', '6', '×'], ['1', '2', '3', '−'], ['000', '0', 'xóa', '+']];
const Key = k => Row('Phím ' + k, { w: 'fill', h: 48, ju: 'c', r: 'sm', bg: /[0-9]/.test(k) ? 'surface' : 'muted' }, k === 'xóa' ? I('delete', 24) : T(k === '000' ? 'Title' : 'Keypad', k, /[0-9]/.test(k) ? 'text' : 'primary'));
const Add = n => Phone(n, 844, Status(),
  Row('Đầu trang', { w: 'fill', h: 48, p: [0, 16, 0, 8] }, IconBtn('x', 'bg'), T('Heading', 'Thêm giao dịch', 'text', { w: 'fill' }), T('Label', 'Nhập nhiều', 'primary')),
  Col('Nội dung', { w: 'fill', h: 'fill', p: [4, 16, 20, 16], g: 10, ju: 'b' },
    Seg(['Chi tiêu', 'Thu nhập', 'Chuyển ví'], 0),
    Col('Số tiền', { w: 'fill', al: 'c' }, T('Label', '35.000 + 20.000', 'text-2'), T('Display', '55.000 ₫', 'expense')),
    Col('Lưới danh mục', { w: 'fill', g: 6 }, [0, 4].map(o => Row('Hàng', { w: 'fill', g: 6 }, CATS.slice(o, o + 4).map((c, i) => CatCell(c, o + i === 0))))),
    Row('Chi tiết', { w: 'fill', g: 8 }, IChip('wallet', 'Tiền mặt', { w: 'fill' }), IChip('calendar', 'Hôm nay', { w: 'fill' }), IconBtn('pencil', 'surface', 'primary'), IconBtn('camera', 'primary-soft', 'on-primary-soft')),
    Col('Bàn phím', { w: 'fill', g: 6 }, KEYS.map(r => Row('Hàng phím', { w: 'fill', g: 6 }, r.map(Key)))),
    Row('Lưu', { w: 'fill', g: 8 }, Btn('Lưu & thêm', 'soft', { w: 'fill' }), Btn('Lưu', 'primary', { w: 'fill' }))));

const Filters = () => Row('Bộ lọc', { w: 'fill', g: 8 }, IChip('calendar', 'Tháng này'), IChip('wallet', 'Tất cả ví'), Gap(), IconBtn('sliders-horizontal', 'surface', 'primary'));
const TxList = n => Phone(n, 1040, Status(), Top('Giao dịch', IconBtn('search', 'surface'), IconBtn('calendar', 'surface'), IconBtn('ellipsis', 'surface')),
  Body(Filters(), Summary(),
    Day('Hôm nay, 25/12', '−180.000 ₫', 'expense', TODAY()),
    Day('Thứ Năm, 24/12', '+30.000 ₫', 'income', YESTERDAY()),
    Day('Thứ Tư, 23/12', '−640.000 ₫', 'expense', Tx('receipt', 'cat/bill', 'Hóa đơn', '20:10 · Tiền điện', '−640.000 ₫', 'out'), Tx('arrow-left-right', 'cat/other', 'Vietcombank → MoMo', '09:15 · Chuyển ví', '500.000 ₫'))), Nav(1));
const FilterSheet = n => {
  const s = TxList(n);
  s.h = 844;
  s.kids = s.kids.slice(0, 3).concat(Sheet(844, 584,
    Row('Tiêu đề', { w: 'fill' }, T('Title', 'Bộ lọc', 'text', { w: 'fill' }), T('BodyStrong', 'Đặt lại', 'primary')),
    Col('Kỳ', { w: 'fill', g: 8 }, T('Label', 'Thời gian', 'text-2'), Row('Chip', { g: 8 }, Chip('Tháng này', 1), Chip('Tháng trước'), Chip('Quý này')), Row('Chip', { g: 8 }, Chip('Năm nay'), Chip('Tất cả'), Chip('Chọn ngày'))),
    Col('Danh mục', { w: 'fill', g: 8 }, T('Label', 'Danh mục', 'text-2'), Row('Chip', { g: 8 }, Chip('Ăn uống', 1), Chip('Di chuyển', 1), Chip('+ Thêm'))),
    Col('Khoảng tiền', { w: 'fill', g: 8 }, T('Label', 'Khoảng tiền', 'text-2'), Row('Ô', { w: 'fill', g: 8 }, ['Từ 50.000 ₫', 'Đến 500.000 ₫'].map(t => Row(t, { w: 'fill', h: 48, p: [0, 14, 0, 14], r: 'sm', bg: 'surface', bd: 'border' }, T('Body', t))))),
    F('Đẩy xuống', { w: 'fill', h: 'fill' }),
    Btn('Xem giao dịch', 'primary', { w: 'fill' })));
  return s;
};
const Pick = (on, tx) => Row('Dòng chọn', { w: 'fill', p: [0, 0, 0, 16], bg: on ? 'primary-soft' : undefined },
  Row('Ô chọn', { w: 24, h: 24, ju: 'c', r: 'full', bg: on ? 'primary' : 'surface', bd: on ? 'primary' : 'text-2' }, on ? I('check', 16, 'on-primary') : null), tx);
const Select = n => {
  const a = TODAY(), b = YESTERDAY();
  return Phone(n, 844, Status(),
    Row('Đầu trang', { w: 'fill', h: 56, p: [0, 16, 0, 8] }, IconBtn('x', 'bg'), T('Heading', 'Đã chọn 3', 'text', { w: 'fill' }), T('BodyStrong', 'Chọn tất cả', 'primary')),
    Body(Day('Hôm nay, 25/12', 'Chọn cả ngày', 'primary', Pick(0, a[0]), Pick(1, a[1]), Pick(1, a[2])), Day('Thứ Năm, 24/12', 'Chọn cả ngày', 'primary', Pick(0, b[0]), Pick(1, b[1]), Pick(0, b[2]))),
    Row('Thao tác', { w: 'fill', p: [12, 16, 28, 16], g: 8, bg: 'surface', bd: 'border' }, Btn('Sửa 3 dòng', 'soft', { w: 'fill' }), Btn('Xóa', 'danger', { w: 'fill' })));
};

const BUD = [['utensils', 'cat/food', 'Ăn uống', '3.480.000', '4.000.000', 87, 'Còn 74.000 ₫ mỗi ngày'], ['car', 'cat/transport', 'Di chuyển', '860.000', '1.500.000', 57, 'Còn 91.000 ₫ mỗi ngày'],
  ['shopping-bag', 'cat/shopping', 'Mua sắm', '1.620.000', '1.500.000', 108, 'Vượt 120.000 ₫'], ['receipt', 'cat/bill', 'Hóa đơn', '1.560.000', '2.000.000', 78, 'Còn 440.000 ₫'], ['house', 'cat/home', 'Nhà cửa', '2.380.000', '3.000.000', 79, 'Còn 620.000 ₫']];
const BudRow = b => Card('Ngân sách ' + b[2], { p: 14, g: 10 },
  Row('Dòng', { w: 'fill', g: 12 }, CatIcon(b[0], b[1]), Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', b[2]), T('Label', b[3] + ' / ' + b[4] + ' ₫', 'text-2')), Tag(b[5] + '%', b[5] >= 100 ? 'bad' : b[5] >= 80 ? 'warn' : 'ok')),
  Bar(b[5], b[5] >= 100 ? 'expense' : b[5] >= 80 ? 'warning' : 'primary', 330), T('Label', b[6], b[5] >= 100 ? 'expense' : 'text-2'));
const Budget = n => Phone(n, 1180, Status(), Top('Ngân sách', IconBtn('plus', 'surface', 'primary')),
  Body(Row('Tháng', { w: 'fill' }, IconBtn('chevron-left', 'surface'), Row('Tên tháng', { w: 'fill', ju: 'c' }, T('BodyStrong', 'Tháng 12/2026')), IconBtn('chevron-right', 'surface')),
    Daily(326),
    Row('Sao chép', { w: 'fill', h: 52, p: [0, 16, 0, 16], g: 12, r: 'md', bg: 'primary-soft' }, I('copy', 20, 'on-primary-soft'), T('BodyStrong', 'Dùng lại cho tháng 1', 'on-primary-soft', { w: 'fill' }), I('chevron-right', 18, 'on-primary-soft')),
    Col('Theo danh mục', { w: 'fill', g: 10 }, Head('Theo danh mục'), BUD.map(BudRow))), Nav(3));

const Recur = n => Phone(n, 844, Status(), Sub('Giao dịch định kỳ', IconBtn('plus', 'surface', 'primary')),
  Body(Card('Tổng', { d: 'r', p: 14 }, [['Chi cố định', '3.290.000 ₫', 'expense'], ['Thu cố định', '21.500.000 ₫', 'income']].map(x => Col(x[0], { w: 'fill', g: 2 }, T('Caption', x[0] + ' mỗi tháng', 'text-2'), T('BodyStrong', x[1], x[2])))),
    Col('Đến hạn', { w: 'fill', g: 10 }, Head('Chờ xác nhận'), Card('Đến hạn hôm nay', { p: 14, g: 12 }, Tx('receipt', 'cat/bill', 'Tiền internet', 'Hôm nay · Vietcombank', '−220.000 ₫', 'out', { p: 0 }), Row('Nút', { w: 'fill', g: 8 }, Btn('Bỏ qua', 'plain', { w: 'fill' }), Btn('Ghi', 'primary', { w: 'fill' })))),
    Col('Sắp tới', { w: 'fill', g: 10 }, Head('Sắp tới'), List(
      Tx('tv', 'cat/fun', 'Gói xem phim', '28/12 · Tự ghi', '−260.000 ₫', 'out'), Tx('house', 'cat/home', 'Tiền nhà', '01/01 · Nhắc trước', '−2.380.000 ₫', 'out'),
      Tx('graduation-cap', 'cat/education', 'Học tiếng Anh', '03/01 · Tự ghi', '−430.000 ₫', 'out'), Tx('briefcase', 'cat/income', 'Lương', '05/01 · Tự ghi', '+21.500.000 ₫', 'in')))));
const RecurForm = n => Phone(n, 844, Status(), Sub('Thêm định kỳ'),
  Body(Seg(['Chi tiêu', 'Thu nhập'], 0), Col('Số tiền', { w: 'fill', al: 'c' }, T('Label', 'Tiền nhà', 'text-2'), T('Display', '2.380.000 ₫', 'expense')),
    Field('Danh mục', 'Nhà cửa', 'house'), Field('Ví', 'Vietcombank', 'wallet'),
    Col('Lặp lại', { w: 'fill', g: 8 }, T('Label', 'Lặp lại', 'text-2'), Row('Chip', { w: 'fill', g: 8 }, Chip('Tuần', 0, { w: 'fill' }), Chip('Tháng', 1, { w: 'fill' }), Chip('Năm', 0, { w: 'fill' }))),
    Field('Ngày ghi', 'Ngày 1 hằng tháng', 'calendar'),
    Col('Khi đến hạn', { w: 'fill', g: 8 }, T('Label', 'Khi đến hạn', 'text-2'), Row('Chip', { w: 'fill', g: 8 }, Chip('Nhắc để xác nhận', 1, { w: 'fill' }), Chip('Tự ghi', 0, { w: 'fill' }))),
    F('Đẩy xuống', { w: 'fill', h: 'fill' }),
    Btn('Lưu', 'primary', { w: 'fill' })));

const TPL = QUICK.concat([['car', 'cat/transport', 'Gửi xe', '5.000'], ['shopping-bag', 'cat/shopping', 'Đi chợ', '150.000']]);
const Templates = n => Phone(n, 844, Status(), Sub('Mẫu ghi nhanh', IconBtn('plus', 'surface', 'primary')),
  Body(T('Body', 'Chạm vào mẫu để ghi ngay với ví và danh mục đã lưu.', 'text-2', { w: 'fill' }),
    List(TPL.map((t, i) => Tx(t[0], t[1], t[2], (i < 1 ? 'MoMo' : 'Tiền mặt') + (i < 3 ? ' · Ở Tổng quan' : ''), t[3] + ' ₫'))),
    F('Đẩy xuống', { w: 'fill', h: 'fill' }),
    Row('Thông báo', { w: 'fill', h: 56, p: [0, 16, 0, 16], g: 12, r: 'md', bg: 'text' }, I('check', 20, 'bg'), T('BodyStrong', 'Đã ghi Cà phê 35.000 ₫', 'bg', { w: 'fill' }), T('BodyStrong', 'Hoàn tác', 'bg'))));

const Wallets = n => Phone(n, 844, Status(), Sub('Ví', IconBtn('plus', 'surface', 'primary')),
  Body(Col('Tổng', { w: 'fill', p: 20, g: 2, r: 'lg', bg: 'hero' }, T('Label', 'Tài sản khả dụng', 'on-hero-2'), T('Display', '31.220.000 ₫', 'on-hero')),
    Row('Thao tác', { w: 'fill', g: 8 }, Btn('Chuyển tiền', 'primary', { w: 'fill' }), Btn('Thêm ví', 'soft', { w: 'fill' })),
    Col('Tính vào tổng', { w: 'fill', g: 10 }, Head('Tính vào tổng', 'Sắp xếp'), List(Tx('landmark', 'cat/income', 'Vietcombank', 'Ngân hàng', '28.450.000 ₫'), Tx('banknote', 'cat/food', 'Tiền mặt', 'Tiền mặt', '1.850.000 ₫'), Tx('smartphone', 'cat/shopping', 'MoMo', 'Ví điện tử', '920.000 ₫'))),
    Col('Thẻ', { w: 'fill', g: 10 }, Head('Thẻ tín dụng'), List(Tx('credit-card', 'cat/transport', 'Thẻ VIB', 'Dư nợ', '3.200.000 ₫', 'out')))));

const TREND = [['T7', 21.5, 8.6], ['T8', 21.5, 10.4], ['T9', 21.5, 9.1], ['T10', 23, 11.2], ['T11', 21.5, 9.5], ['T12', 22, 9.9]];
const Trend = h => Col('Biểu đồ', { w: 'fill', g: 12 },
  Row('Cột', { w: 'fill', al: 'e' }, TREND.map(t => Col(t[0], { w: 'fill', al: 'c', g: 6 }, Row('Cặp cột', { al: 'e', g: 3 }, F('Thu', { w: 14, h: Math.round(t[1] / 23 * h), r: 4, bg: 'income' }), F('Chi', { w: 14, h: Math.round(t[2] / 23 * h), r: 4, bg: 'cat/food' })), T('Caption', t[0], 'text-2')))),
  Row('Chú thích', { g: 16 }, [['Thu', 'income'], ['Chi', 'cat/food']].map(x => Row(x[0], { g: 6 }, F('Màu', { w: 10, h: 10, r: 'full', bg: x[1] }), T('Label', x[0], 'text-2')))));
const SHARE = [['Ăn uống', 'cat/food', 35, '3.480.000'], ['Nhà cửa', 'cat/home', 24, '2.380.000'], ['Mua sắm', 'cat/shopping', 16, '1.620.000'], ['Hóa đơn', 'cat/bill', 16, '1.560.000'], ['Di chuyển', 'cat/transport', 9, '860.000']];
const Share = w => Col('Theo danh mục', { w: 'fill', g: 14 }, Row('Thanh tỷ lệ', { w, h: 16, g: 2, r: 'full', clip: 1 }, SHARE.map(s => F(s[0], { w: Math.floor((w - 8) * s[2] / 100), h: 16, bg: s[1] }))),
  SHARE.map(s => Row(s[0], { w: 'fill', g: 10 }, F('Màu', { w: 10, h: 10, r: 'full', bg: s[1] }), T('Body', s[0], 'text', { w: 'fill' }), T('Label', s[2] + '%', 'text-2'), T('BodyStrong', s[3] + ' ₫'))));
const Reports = n => Phone(n, 844, Status(), Sub('Báo cáo', IconBtn('download', 'surface')),
  Body(Filters(), Summary(), Card('Chi theo danh mục', { p: 16, g: 14 }, Head('Chi theo danh mục'), Share(326)), Card('Xu hướng', { p: 16, g: 14 }, Head('6 tháng gần nhất'), Trend(130))));

const Item = (icon, t, sub) => Row('Mục ' + t, { w: 'fill', p: [10, 16, 10, 16], g: 12 }, CatIcon(icon, 'primary'), Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', t), sub ? T('Label', sub, 'text-2') : null), I('chevron-right', 18, 'text-2'));
const More = n => Phone(n, 960, Status(), Top('Thêm'),
  Body(Col('Tiền', { w: 'fill', g: 10 }, Head('Quản lý tiền'), List(Item('wallet', 'Ví', '4 ví'), Item('landmark', 'Sổ tiết kiệm', '2 sổ đang gửi'), Item('repeat', 'Giao dịch định kỳ', '1 khoản chờ xác nhận'), Item('chart-pie', 'Báo cáo'))),
    Col('Thiết lập', { w: 'fill', g: 10 }, Head('Thiết lập'), List(Item('zap', 'Mẫu ghi nhanh', '5 mẫu'), Item('tags', 'Danh mục'), Item('file-spreadsheet', 'Nhập / xuất Excel'), Item('settings', 'Cài đặt', 'Giao diện, đăng nhập sinh trắc học'))),
    Row('Cài app', { w: 'fill', p: 16, g: 12, r: 'md', bg: 'primary-soft' }, I('smartphone', 22, 'on-primary-soft'), Col('Chữ', { w: 'fill', g: 2 }, T('BodyStrong', 'Cài lên màn hình chính', 'on-primary-soft'), T('Label', 'Mở nhanh, toàn màn hình', 'on-primary-soft')), I('chevron-right', 18, 'on-primary-soft'))), Nav(4));
const Install = n => {
  const s = More(n);
  s.h = 844;
  s.kids = s.kids.slice(0, 3).concat(Sheet(844, 390,
    Row('App', { w: 'fill', g: 14 }, Row('Biểu tượng app', { w: 60, h: 60, ju: 'c', r: 'md', bg: 'hero' }, I('wallet', 30, 'on-hero')), Col('Chữ', { w: 'fill', g: 2 }, T('Title', 'Cài Sổ thu chi'), T('Label', 'Mở như một ứng dụng riêng', 'text-2'))),
    Card('Cách cài trên iPhone', { p: 16, g: 16 }, [['share', 'Chạm Chia sẻ trong Safari'], ['plus', 'Chọn Thêm vào MH chính'], ['check', 'Chạm Thêm để hoàn tất']].map(x => Row(x[1], { w: 'fill', g: 12 }, I(x[0], 22, 'primary'), T('Body', x[1], 'text', { w: 'fill' })))),
    F('Đẩy xuống', { w: 'fill', h: 'fill' }),
    Btn('Đã hiểu', 'primary', { w: 'fill' })));
  return s;
};

const SIDE = [['house', 'Tổng quan'], ['arrow-left-right', 'Giao dịch'], ['piggy-bank', 'Ngân sách'], ['repeat', 'Định kỳ'], ['chart-pie', 'Báo cáo'], ['wallet', 'Ví'], ['landmark', 'Sổ tiết kiệm'], ['tags', 'Danh mục'], ['settings', 'Cài đặt']];
const Desktop = n => Row(n, { w: 1440, h: 900, al: 's', bg: 'bg', clip: 1, bd: 'border' },
  Col('Thanh bên', { w: 248, h: 'fill', p: [24, 12, 24, 12], g: 4, bg: 'surface', bd: 'border' }, Row('Tên app', { p: [0, 12, 20, 12], g: 10 }, Row('Biểu tượng', { w: 36, h: 36, ju: 'c', r: 'sm', bg: 'hero' }, I('wallet', 18, 'on-hero')), T('Heading', 'Sổ thu chi')),
    SIDE.map((s, i) => Row(s[1], { w: 'fill', h: 44, p: [0, 12, 0, 12], g: 12, r: 'sm', bg: i ? undefined : 'primary-soft' }, I(s[0], 20, i ? 'text-2' : 'on-primary-soft'), T('BodyStrong', s[1], i ? 'text-2' : 'on-primary-soft')))),
  Col('Vùng chính', { w: 'fill', h: 'fill', p: [24, 32, 24, 32], g: 20 },
    Row('Đầu trang', { w: 'fill', g: 12 }, Col('Tiêu đề', { w: 'fill' }, T('Label', 'Thứ Sáu, 25/12', 'text-2'), T('Title', 'Tổng quan')), IconBtn('search', 'surface'), IconBtn('bell', 'surface'), Btn('Thêm giao dịch', 'primary', { h: 44 })),
    Row('Hai cột', { w: 'fill', h: 'fill', g: 24, al: 's' },
      Col('Cột trái', { w: 'fill', g: 20 }, Hero(), Row('Hai thẻ', { w: 'fill', g: 20, al: 's' }, Card('Chi theo danh mục', { p: 20, g: 14 }, Head('Chi theo danh mục'), Share(300)), Card('Xu hướng', { p: 20, g: 14 }, Head('6 tháng gần nhất'), Trend(136))), Recent()),
      Col('Cột phải', { w: 380, g: 20 }, Pending(), Quick(), Daily(348), Card('Cần chú ý', { p: 16, g: 12 }, Head('Ngân sách cần chú ý', 'Tất cả'), [BUD[2], BUD[0]].map(b => Col(b[2], { w: 'fill', g: 6 }, Row('Dòng', { w: 'fill' }, T('BodyStrong', b[2], 'text', { w: 'fill' }), T('Label', b[6], b[5] >= 100 ? 'expense' : 'text-2')), Bar(b[5], b[5] >= 100 ? 'expense' : 'warning', 348))))))));

const SCREENS = [
  { title: 'Ghi chép hằng ngày', items: [Home('01 Tổng quan'), Add('02 Thêm giao dịch'), Templates('03 Mẫu ghi nhanh'), TxList('04 Giao dịch'), FilterSheet('05 Bộ lọc'), Select('06 Chọn nhiều')] },
  { title: 'Ngân sách, định kỳ và quản lý', items: [Budget('07 Ngân sách'), Recur('08 Định kỳ'), RecurForm('09 Thêm định kỳ'), Wallets('10 Ví'), Reports('11 Báo cáo'), More('12 Thêm'), Install('13 Cài ứng dụng')] },
  { title: 'Giao diện tối và desktop', items: [Object.assign(Home('14 Tổng quan, tối'), { dark: 1 }), Object.assign(Add('15 Thêm giao dịch, tối'), { dark: 1 }), Desktop('16 Tổng quan desktop')] },
];
