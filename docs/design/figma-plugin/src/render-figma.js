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
