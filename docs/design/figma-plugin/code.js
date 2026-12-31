/* Icon Lucide, lấy từ lucide-react của dự án */
const ICONS = {
"trash-2":"<path d='M10 11v6'/><path d='M14 11v6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M3 6h18'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/>",
"house":"<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'/><path d='M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/>",
"arrow-left-right":"<path d='M8 3 4 7l4 4'/><path d='M4 7h16'/><path d='m16 21 4-4-4-4'/><path d='M20 17H4'/>",
"plus":"<path d='M5 12h14'/><path d='M12 5v14'/>",
"chart-pie":"<path d='M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z'/><path d='M21.21 15.89A10 10 0 1 1 8 2.83'/>",
"ellipsis":"<circle cx='12' cy='12' r='1'/><circle cx='19' cy='12' r='1'/><circle cx='5' cy='12' r='1'/>",
"wallet":"<path d='M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1'/><path d='M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'/>",
"bell":"<path d='M10.268 21a2 2 0 0 0 3.464 0'/><path d='M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'/>",
"chevron-right":"<path d='m9 18 6-6-6-6'/>",
"chevron-down":"<path d='m6 9 6 6 6-6'/>",
"chevron-left":"<path d='m15 18-6-6 6-6'/>",
"search":"<path d='m21 21-4.34-4.34'/><circle cx='11' cy='11' r='8'/>",
"sliders-horizontal":"<path d='M10 5H3'/><path d='M12 19H3'/><path d='M14 3v4'/><path d='M16 17v4'/><path d='M21 12h-9'/><path d='M21 19h-5'/><path d='M21 5h-7'/><path d='M8 10v4'/><path d='M8 12H3'/>",
"utensils":"<path d='M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2'/><path d='M7 2v20'/><path d='M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'/>",
"coffee":"<path d='M10 2v2'/><path d='M14 2v2'/><path d='M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1'/><path d='M6 2v2'/>",
"car":"<path d='M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2'/><circle cx='7' cy='17' r='2'/><path d='M9 17h6'/><circle cx='17' cy='17' r='2'/>",
"shopping-bag":"<path d='M16 10a4 4 0 0 1-8 0'/><path d='M3.103 6.034h17.794'/><path d='M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z'/>",
"receipt":"<path d='M12 17V7'/><path d='M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8'/><path d='M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z'/>",
"heart-pulse":"<path d='M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5'/><path d='M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'/>",
"briefcase":"<path d='M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16'/><rect width='20' height='14' x='2' y='6' rx='2'/>",
"repeat":"<path d='m17 2 4 4-4 4'/><path d='M3 11v-1a4 4 0 0 1 4-4h14'/><path d='m7 22-4-4 4-4'/><path d='M21 13v1a4 4 0 0 1-4 4H3'/>",
"zap":"<path d='M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z'/>",
"piggy-bank":"<path d='M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z'/><path d='M16 10h.01'/><path d='M2 8v1a2 2 0 0 0 2 2h1'/>",
"landmark":"<path d='M10 18v-7'/><path d='M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z'/><path d='M14 18v-7'/><path d='M18 18v-7'/><path d='M3 22h18'/><path d='M6 18v-7'/>",
"tags":"<path d='M13.172 2a2 2 0 0 1 1.414.586l6.71 6.71a2.4 2.4 0 0 1 0 3.408l-4.592 4.592a2.4 2.4 0 0 1-3.408 0l-6.71-6.71A2 2 0 0 1 6 9.172V3a1 1 0 0 1 1-1z'/><path d='M2 7v6.172a2 2 0 0 0 .586 1.414l6.71 6.71a2.4 2.4 0 0 0 3.191.193'/><circle cx='10.5' cy='6.5' r='.5'/>",
"settings":"<path d='M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915'/><circle cx='12' cy='12' r='3'/>",
"delete":"<path d='M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z'/><path d='m12 9 6 6'/><path d='m18 9-6 6'/>",
"camera":"<path d='M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z'/><circle cx='12' cy='13' r='3'/>",
"calendar":"<path d='M8 2v3'/><path d='M16 2v3'/><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M3 9h18'/>",
"x":"<path d='M18 6 6 18'/><path d='m6 6 12 12'/>",
"check":"<path d='M20 6 9 17l-5-5'/>",
"credit-card":"<rect width='20' height='14' x='2' y='5' rx='2'/><line x1='2' x2='22' y1='10' y2='10'/><path d='M6 14h2'/>",
"smartphone":"<rect width='14' height='20' x='5' y='2' rx='2' ry='2'/><path d='M12 18h.01'/>",
"download":"<path d='M12 15V3'/><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><path d='m7 10 5 5 5-5'/>",
"pencil":"<path d='M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z'/><path d='m15 5 4 4'/>",
"copy":"<rect width='14' height='14' x='8' y='8' rx='2' ry='2'/><path d='M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'/>",
"fuel":"<path d='M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5'/><path d='M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16'/><path d='M2 21h13'/><path d='M3 9h11'/>",
"tv":"<path d='m17 2-5 5-5-5'/><rect width='20' height='15' x='2' y='7' rx='2'/>",
"banknote":"<rect width='20' height='12' x='2' y='6' rx='2'/><circle cx='12' cy='12' r='2'/><path d='M6 12h.01M18 12h.01'/>",
"file-spreadsheet":"<path d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/><path d='M14 2v5a1 1 0 0 0 1 1h5'/><path d='M8 13h2'/><path d='M14 13h2'/><path d='M8 17h2'/><path d='M14 17h2'/>",
"share":"<path d='M12 2v13'/><path d='m16 6-4-4-4 4'/><path d='M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8'/>",
"graduation-cap":"<path d='M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z'/><path d='M22 10v6'/><path d='M6 12.5V16a6 3 0 0 0 12 0v-3.5'/>",
"users":"<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><path d='M16 3.128a4 4 0 0 1 0 7.744'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><circle cx='9' cy='7' r='4'/>",
"eye":"<path d='M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0'/><circle cx='12' cy='12' r='3'/>",
"lock":"<rect width='18' height='11' x='3' y='11' rx='2' ry='2'/><path d='M7 11V7a5 5 0 0 1 10 0v4'/>",
"minus":"<path d='M5 12h14'/>",
"arrow-right":"<path d='M5 12h14'/><path d='m12 5 7 7-7 7'/>",
"hand-coins":"<path d='M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17'/><path d='m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9'/><path d='m2 16 6 6'/><circle cx='16' cy='9' r='2.9'/><circle cx='6' cy='5' r='3'/>",
};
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

let SCREENS = [
  { title: 'Ghi chép hằng ngày', items: [Home('01 Tổng quan'), Add('02 Thêm giao dịch'), Templates('03 Mẫu ghi nhanh'), TxList('04 Giao dịch'), FilterSheet('05 Bộ lọc'), Select('06 Chọn nhiều')] },
  { title: 'Ngân sách, định kỳ và quản lý', items: [Budget('07 Ngân sách'), Recur('08 Định kỳ'), RecurForm('09 Thêm định kỳ'), Wallets('10 Ví'), Reports('11 Báo cáo'), More('12 Thêm'), Install('13 Cài ứng dụng')] },
  { title: 'Giao diện tối và desktop', items: [Object.assign(Home('14 Tổng quan, tối'), { dark: 1 }), Object.assign(Add('15 Thêm giao dịch, tối'), { dark: 1 }), Desktop('16 Tổng quan desktop')] },
];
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
/* ---------- Vẽ vào Figma ---------- */
async function run() {
  const rgb = h => ({ r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 });
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) await figma.loadFontAsync({ family: FONT, style: s });

  // Biến: tìm theo tên, thiếu thì tạo. Gói Starter chỉ có 1 mode nên sáng và tối là 2 bộ riêng.
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const allVars = await figma.variables.getLocalVariablesAsync();
  function variables(name, type, values, scopes) {
    const c = cols.find(x => x.name === name) || figma.variables.createVariableCollection(name);
    const out = {};
    Object.keys(values).forEach(k => {
      let v = allVars.find(x => x.variableCollectionId === c.id && x.name === k);
      if (!v) {
        v = figma.variables.createVariable(k, c, type);
        v.scopes = scopes;
        v.setValueForMode(c.modes[0].modeId, values[k]);
      }
      out[k] = v;
    });
    return out;
  }
  const palette = i => Object.keys(COLORS).reduce((o, k) => { o[k] = rgb(COLORS[k][i]); return o; }, {});
  const themes = [
    variables('Sổ thu chi / Màu', 'COLOR', palette(0), ['ALL_FILLS', 'STROKE_COLOR']),
    variables('Sổ thu chi / Màu tối', 'COLOR', palette(1), ['ALL_FILLS', 'STROKE_COLOR']),
  ];
  const radius = variables('Sổ thu chi / Bo góc', 'FLOAT', Object.keys(RADII).reduce((o, k) => { o['r/' + k] = RADII[k]; return o; }, {}), ['CORNER_RADIUS']);

  const textStyles = {};
  const localStyles = await figma.getLocalTextStylesAsync();
  for (const k of Object.keys(STYLES)) {
    let s = localStyles.find(x => x.name === 'App/' + k);
    if (s) await figma.loadFontAsync(s.fontName);
    else { s = figma.createTextStyle(); s.name = 'App/' + k; }
    s.fontName = { family: FONT, style: STYLES[k][2] };
    s.fontSize = STYLES[k][0];
    s.lineHeight = { unit: 'PIXELS', value: STYLES[k][1] };
    textStyles[k] = s;
  }

  let theme = 0;
  function paint(token, opacity) {
    if (!token) return [];
    const base = { type: 'SOLID', color: token === 'black' ? { r: 0, g: 0, b: 0 } : rgb(COLORS[token][theme]) };
    if (opacity !== undefined) base.opacity = opacity;
    return [token === 'black' ? base : figma.variables.setBoundVariableForPaint(base, 'color', themes[theme][token])];
  }

  // Trang component: dùng lại trang cũ nếu đã có, xếp phần mới xuống dưới.
  const page = figma.currentPage;
  let lib = figma.root.children.find(p => p.name === 'Thành phần');
  if (!lib) { lib = figma.createPage(); lib.name = 'Thành phần'; }
  await figma.setCurrentPageAsync(lib);
  const top = lib.children.reduce((m, n) => Math.max(m, n.y + n.height + 80), 0);
  let compY = top + 320;
  const icons = {}, comps = {}, compCount = {};
  // Chỉ tạo icon mà các màn hình sắp vẽ dùng tới.
  const used = JSON.stringify(SCREENS);
  Object.keys(ICONS).filter(name => used.includes('"i":"' + name + '"')).forEach((name, i) => {
    const svg = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10211D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>');
    const c = figma.createComponent();
    c.name = 'Icon/' + name;
    c.resize(24, 24);
    c.fills = [];
    svg.children.slice().forEach(ch => c.appendChild(ch));
    svg.remove();
    c.findAll(n => 'constraints' in n).forEach(n => { n.constraints = { horizontal: 'SCALE', vertical: 'SCALE' }; });
    lib.appendChild(c);
    c.x = (i % 12) * 56;
    c.y = top + Math.floor(i / 12) * 56;
    icons[name] = c;
  });

  function tint(node, token) {
    node.findAll(n => 'strokes' in n && n.strokes.length > 0).forEach(n => { n.strokes = paint(token); });
  }
  function icon(spec) {
    const n = icons[spec.i].createInstance();
    n.rescale(spec.size / 24);
    tint(n, spec.c);
    return n;
  }
  async function text(spec) {
    const t = figma.createText();
    t.fontName = { family: FONT, style: STYLES[spec.s][2] };
    t.characters = spec.t;
    await t.setTextStyleIdAsync(textStyles[spec.s].id);
    t.fills = paint(spec.c);
    if (spec.w) {
      t.textAutoResize = 'HEIGHT';
      if (spec.one) { t.textTruncation = 'ENDING'; t.maxLines = 1; }
    }
    return t;
  }
  function look(f, spec) {
    f.fills = paint(spec.bg, spec.op);
    f.strokes = paint(spec.bd);
    if (spec.bd) { f.strokeWeight = 1; f.strokeAlign = 'INSIDE'; }
  }
  async function frame(spec, node) {
    const f = node || figma.createFrame();
    f.name = spec.n;
    f.layoutMode = spec.d === 'c' ? 'VERTICAL' : 'HORIZONTAL';
    const p = spec.p === undefined ? [0, 0, 0, 0] : Array.isArray(spec.p) ? spec.p : [spec.p, spec.p, spec.p, spec.p];
    f.paddingTop = p[0]; f.paddingRight = p[1]; f.paddingBottom = p[2]; f.paddingLeft = p[3];
    f.itemSpacing = spec.g || 0;
    const fixedW = typeof spec.w === 'number', fixedH = typeof spec.h === 'number';
    f.resize(fixedW ? Math.max(spec.w, 1) : 100, fixedH ? Math.max(spec.h, 1) : 100);
    f.layoutSizingHorizontal = fixedW ? 'FIXED' : 'HUG';
    f.layoutSizingVertical = fixedH ? 'FIXED' : 'HUG';
    f.counterAxisAlignItems = { s: 'MIN', c: 'CENTER', e: 'MAX' }[spec.al || 's'];
    f.primaryAxisAlignItems = { s: 'MIN', c: 'CENTER', e: 'MAX', b: 'SPACE_BETWEEN' }[spec.ju || 's'];
    f.clipsContent = !!spec.clip;
    look(f, spec);
    if (typeof spec.r === 'number') f.cornerRadius = spec.r;
    else if (spec.r) ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'].forEach(k => f.setBoundVariable(k, radius['r/' + spec.r]));
    if (spec.sh) f.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0.2, b: 0.18, a: 0.25 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0, visible: true, blendMode: 'NORMAL' }];
    for (const kid of spec.kids) {
      const n = await build(kid);
      f.appendChild(n);
      if (kid.abs) { n.layoutPositioning = 'ABSOLUTE'; n.x = kid.abs[0]; n.y = kid.abs[1]; continue; }
      if (kid.w === 'fill') n.layoutSizingHorizontal = 'FILL';
      if (kid.h === 'fill') n.layoutSizingVertical = 'FILL';
    }
    return f;
  }
  // Áp chữ, màu, icon của bản mô tả lên một instance có cùng cấu trúc.
  async function override(node, spec) {
    if (spec.k === 'T') { node.characters = spec.t; node.fills = paint(spec.c); return; }
    if (spec.k === 'I') {
      const main = await node.getMainComponentAsync();
      if (!main || main.id !== icons[spec.i].id) node.swapComponent(icons[spec.i]);
      tint(node, spec.c);
      return;
    }
    look(node, spec);
    for (let i = 0; i < spec.kids.length; i++) await override(node.children[i], spec.kids[i]);
  }
  const shape = s => s.k !== 'F' ? s.k + (s.s || s.size) : '(' + [s.d, s.g, s.p, s.r, typeof s.h === 'number' ? s.h : ''].join('|') + s.kids.map(shape).join('') + ')';
  let fallbacks = 0;
  async function build(spec) {
    if (spec.k === 'T') return text(spec);
    if (spec.k === 'I') return icon(spec);
    if (!spec.comp) return frame(spec);
    const key = spec.comp + shape(spec);
    if (!comps[key]) {
      const c = await frame(Object.assign({}, spec, { w: spec.w === 'fill' ? 358 : spec.w }), figma.createComponent());
      compCount[spec.comp] = (compCount[spec.comp] || 0) + 1;
      c.name = spec.comp + (compCount[spec.comp] > 1 ? ' ' + compCount[spec.comp] : '');
      lib.appendChild(c);
      c.x = 0; c.y = compY;
      compY += c.height + 32;
      comps[key] = c;
    }
    const inst = comps[key].createInstance();
    try {
      await override(inst, spec);
      if (typeof spec.w === 'number') inst.resize(spec.w, inst.height);
      else if (spec.w !== 'fill') inst.layoutSizingHorizontal = 'HUG';
      return inst;
    } catch (e) {
      inst.remove();
      fallbacks++;
      return frame(spec);
    }
  }

  // Trang màn hình: đặt dưới những gì đã có, không sửa hay xoá gì.
  await figma.setCurrentPageAsync(page);
  let y = page.children.reduce((m, n) => Math.max(m, n.y + n.height + 200), 0), count = 0;
  const made = [];
  for (const group of SCREENS) {
    theme = 0;
    const title = await text({ s: 'Display', t: group.title, c: 'text' });
    page.appendChild(title);
    title.x = 0; title.y = y;
    made.push(title);
    let x = 0, tall = 0;
    for (const spec of group.items) {
      theme = 0;
      const label = await text({ s: 'Heading', t: spec.n, c: 'text-2' });
      page.appendChild(label);
      label.x = x; label.y = y + 76;
      theme = spec.dark ? 1 : 0;
      const f = await build(spec);
      page.appendChild(f);
      f.x = x; f.y = y + 116;
      made.push(f);
      x += f.width + 80;
      tall = Math.max(tall, f.height);
      count++;
    }
    y += tall + 116 + 160;
  }
  figma.viewport.scrollAndZoomIntoView(made);
  figma.closePlugin('Đã vẽ ' + count + ' màn hình' + (fallbacks ? ' (' + fallbacks + ' phần tử không dùng component)' : ''));
}

if (typeof figma !== 'undefined') run().catch(e => figma.closePlugin('Lỗi khi vẽ: ' + (e && e.message ? e.message : e)));
