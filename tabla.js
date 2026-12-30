// Añadir una fila a una tabla: se copia la fila elegida, se baja lo que sigue y se llenan las casillas.
(() => {
let armed = false;
const button = Object.assign(document.createElement('button'), { id: 'addRow', textContent: 'Añadir fila' });
$('#excel').before(button);
const box = document.createElement('dialog');
box.id = 'rowBox';
box.innerHTML = '<b>Nueva fila</b><br>Deja vacías las casillas que no quieras llenar.<div id="rowFields" style="display:grid;gap:8px;margin:12px 0;width:min(440px,80vw);max-height:55vh;overflow:auto"></div><button id="rowOk" class="main">Añadir</button> <button id="rowNo">Cancelar</button>';
document.body.append(box);

const arm = on => { armed = on; button.classList.toggle('on', on); document.body.style.cursor = on ? 'crosshair' : ''; };
button.onclick = () => {
  if (!pdf) return alert('Primero abre un PDF.');
  close();
  arm(!armed); hint(armed ? 'Haz clic en una fila, o arrastra un recuadro sobre ella. Esc cancela.' : '');
};
addEventListener('keydown', e => { if (e.key === 'Escape' && armed) { arm(false); hint(''); } });

// Todas las casillas que están a la misma altura que la del clic.
function rowAt(p, x, y) {
  const first = cellAt(p, x, y);
  if (!first) return null;
  const cells = [first], mid = (first.t + first.b) / 2;
  for (const way of [-1, 1]) for (let c = first; ;) {
    c = cellAt(p, way < 0 ? c.l - 3 : c.r + 3, mid);
    if (!c || Math.abs(c.t - first.t) > 2 || Math.abs(c.b - first.b) > 2) break;
    way < 0 ? cells.unshift(c) : cells.push(c);
  }
  return { cells, t: first.t, b: first.b };
}

const style = document.createElement('style');
style.textContent = `
.mark{position:absolute;z-index:6;box-sizing:border-box;border:1px solid #ff5b14;background:#ff5b1414;touch-action:none}
.mark.new{border-style:dashed;border-color:#0a9d5a;background:#0a9d5a26;pointer-events:none}
.grip{position:absolute;z-index:7;touch-action:none}
.grip.h{height:11px;margin-top:-5px;cursor:ns-resize}
.grip.v{width:11px;margin-left:-5px;cursor:ew-resize}
.grip::after{content:"";position:absolute;background:#ff5b14}
.grip.h::after{left:0;right:0;top:4px;height:2px}
.grip.v::after{top:0;bottom:0;left:4px;width:2px}
.grip.new::after{background:#0a9d5a}
#rowBar{position:fixed;left:50%;transform:translateX(-50%);bottom:44px;z-index:20;display:flex;align-items:center;gap:10px;max-width:94vw;padding:10px 14px;background:var(--panel);border:1px solid var(--edge);box-shadow:0 14px 40px #000b}`;
document.head.append(style);

let edit = null;
function close() {
  if (!edit) return;
  edit.nodes.forEach(n => n.remove()); edit.bar.remove(); edit = null;
}
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

// Marcas sobre la página: se arrastran los límites de la fila, las columnas y el alto de la fila nueva.
function paintMarks() {
  const { p, m } = edit;
  edit.nodes.forEach(n => n.remove()); edit.nodes = [];
  const add = (cls, x, y, w, h) => {
    const d = document.createElement('div'); d.className = cls;
    Object.assign(d.style, { left: x * zoom + 'px', top: y * zoom + 'px' });
    if (w != null) d.style.width = w * zoom + 'px';
    if (h != null) d.style.height = h * zoom + 'px';
    p.el.append(d); edit.nodes.push(d); return d;
  };
  const left = m.xs[0], width = m.xs[m.xs.length - 1] - left;
  const box = add('mark', left, m.top, width, m.bottom - m.top);
  box.ondblclick = e => {
    const x = (e.clientX - p.el.getBoundingClientRect().left) / zoom;
    m.xs.push(x); m.xs.sort((a, b) => a - b); paintMarks();
  };
  add('mark new', left, m.bottom, width, m.h);
  const grip = (cls, x, y, w, h, move) => {
    const d = add('grip ' + cls, x, y, w, h);
    d.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation();
      const r = p.el.getBoundingClientRect();
      drag(ev => { move(Math.min(p.w, Math.max(0, (ev.clientX - r.left) / zoom)), Math.min(p.h, Math.max(0, (ev.clientY - r.top) / zoom))); paintMarks(); }, () => {});
    };
    return d;
  };
  grip('h', left, m.top, width, null, (x, y) => m.top = Math.min(y, m.bottom - 5));
  grip('h', left, m.bottom, width, null, (x, y) => m.bottom = Math.max(y, m.top + 5));
  grip('h new', left, m.bottom + m.h, width, null, (x, y) => m.h = Math.max(6, y - m.bottom));
  m.xs.forEach((v, i) => {
    const g = grip('v', v, m.top, null, m.bottom - m.top, x => {
      const low = i ? m.xs[i - 1] + 5 : 0, high = i < m.xs.length - 1 ? m.xs[i + 1] - 5 : p.w;
      m.xs[i] = Math.min(high, Math.max(low, x));
    });
    g.ondblclick = () => { if (m.xs.length > 2) { m.xs.splice(i, 1); paintMarks(); } };
  });
}
// Tablas sin líneas entre filas: cada línea de texto es una fila.
function textRow(p, m, y) {
  const lines = [];
  for (let i = 0; i < m.xs.length - 1; i++) for (const q of within(p, m, i)) {
    const c = q.y + q.h / 2;
    let line = lines.find(l => Math.abs(l.c - c) < q.h * 0.6);
    if (!line) lines.push(line = { c, cols: new Set() });
    line.cols.add(i);
  }
  // Solo cuentan las líneas que llenan media tabla; así un texto partido en dos no es otra fila.
  const rows = lines.filter(l => l.cols.size >= (m.xs.length - 1) / 2).sort((a, b) => a.c - b.c);
  if (rows.length < 2) return m;
  const gaps = rows.slice(1).map((l, i) => l.c - rows[i].c).sort((a, b) => a - b), pitch = gaps[Math.floor(gaps.length / 2)];
  const near = rows.reduce((a, b) => Math.abs(b.c - y) < Math.abs(a.c - y) ? b : a);
  return { ...m, top: near.c - pitch / 2, bottom: near.c + pitch / 2, pitch };
}
function mark(p, m) {
  close();
  snap(p, m);
  const texts = p.runs.filter(q => q.y + q.h / 2 > m.top && q.y + q.h / 2 < m.bottom);
  // La fila nueva empieza con el alto de una sola línea de texto.
  const size = texts.length ? texts[0].size : 9;
  m.h = m.pitch || Math.min(m.bottom - m.top, size * 1.9);
  const bar = document.createElement('div'); bar.id = 'rowBar';
  bar.innerHTML = '<span>Arrastra las líneas <b style="color:#ff5b14">naranjas</b> para marcar la fila y la <b style="color:#3ddc8c">verde</b> para el alto de la nueva. Doble clic: añade o quita una columna.</span>';
  const ok = Object.assign(document.createElement('button'), { className: 'main', textContent: 'Continuar', onclick: () => { const e = edit; close(); ask(e.p, e.m); } });
  const no = Object.assign(document.createElement('button'), { textContent: 'Cancelar', onclick: close });
  bar.append(ok, no); document.body.append(bar);
  edit = { p, m, bar, nodes: [] };
  paintMarks();
}

// Clic: detecta la fila. Arrastrar: se marca a mano.
addEventListener('pointerdown', e => {
  if (!armed) return;
  const p = pages.find(p => p.el.contains(e.target));
  if (!p) return;
  e.preventDefault(); e.stopPropagation();
  const r = p.el.getBoundingClientRect();
  const at = ev => ({ x: (ev.clientX - r.left) / zoom, y: (ev.clientY - r.top) / zoom });
  const s = at(e);
  let end = s;
  drag(ev => end = at(ev), () => {
    arm(false);
    if (Math.hypot(end.x - s.x, end.y - s.y) > 8)
      return mark(p, { top: Math.min(s.y, end.y), bottom: Math.max(s.y, end.y), xs: [Math.min(s.x, end.x), Math.max(s.x, end.x)] });
    const row = rowAt(p, s.x, s.y);
    if (!row) { arm(true); return hint('No encontré bordes ahí. Arrastra un recuadro sobre la fila para marcarla a mano.'); }
    mark(p, textRow(p, { top: row.t - 0.5, bottom: row.b + 0.5, xs: [row.cells[0].l - 0.5, ...row.cells.map(c => c.r + 0.5)] }, s.y));
    hint('Ajusta las marcas y pulsa Continuar.');
  });
}, true);

const within = (p, m, i) => p.runs.filter((q, n) => { const x = q.x + q.w / 2, y = q.y + q.h / 2; return !covered(p, n) && x > m.xs[i] && x < m.xs[i + 1] && y > m.top && y < m.bottom; }).sort((a, b) => a.y - b.y || a.x - b.x);

function ask(p, m) {
  const samples = m.xs.slice(1).map((_, i) => within(p, m, i));
  const fields = $('#rowFields'); fields.textContent = '';
  const inputs = samples.map((list, i) => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.textContent = 'Columna ' + (i + 1);
    input.type = 'text'; input.placeholder = list.length ? 'Ejemplo: ' + list.map(q => q.str).join(' ') : '';
    input.style.cssText = 'display:block;width:100%;padding:7px;background:var(--panel2);border:1px solid var(--line)';
    label.append(input); fields.append(label);
    return input;
  });
  $('#rowOk').onclick = () => { box.close(); insert(p, m, samples, inputs.map(i => i.value.trim())); };
  box.showModal(); inputs[0].focus();
}
$('#rowNo').onclick = () => box.close();

// Píxeles oscuros de cada fila de puntos entre dos alturas.
function darkness(canvas, x0, x1, y0, y1) {
  const w = x1 - x0, d = canvas.getContext('2d').getImageData(x0, y0, w, y1 - y0).data, rows = [];
  for (let j = 0; j < y1 - y0; j++) {
    const cols = [];
    for (let i = 0; i < w; i++) { const q = (j * w + i) * 4; if (0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2] < 200) cols.push(x0 + i); }
    rows.push({ y: y0 + j, cols });
  }
  return rows;
}
// Una fila de puntos sin texto: solo tiene las líneas verticales y el fondo.
function cleanRow(canvas, m, k) {
  const x0 = Math.max(0, Math.floor((m.xs[0] - 2) * k)), x1 = Math.min(canvas.width, Math.ceil((m.xs[m.xs.length - 1] + 2) * k));
  const rows = darkness(canvas, x0, x1, Math.max(0, Math.round(m.top * k)), Math.min(canvas.height, Math.round(m.bottom * k)));
  return { x0, x1, row: rows.reduce((a, b) => b.cols.length <= a.cols.length ? b : a) };
}
// Tira de un punto de alto con las líneas verticales y el fondo: en cada posición se toma
// el tono que domina en todo el alto de la fila, así las letras no cuentan y ninguna línea sale cortada.
function strip(canvas, x0, x1, y0, y1) {
  const w = x1 - x0, h = y1 - y0, d = canvas.getContext('2d').getImageData(x0, y0, w, h).data;
  const lum = q => 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2];
  // Las rayas horizontales no forman parte de la tira.
  const rows = [...Array(h).keys()].filter(j => { let dark = 0; for (let i = 0; i < w; i++) if (lum((j * w + i) * 4) < 200) dark++; return dark <= w * 0.85; });
  const out = document.createElement('canvas'); out.width = w; out.height = 1;
  const img = out.getContext('2d').createImageData(w, 1);
  for (let i = 0; i < w; i++) {
    const tones = rows.map(j => (j * w + i) * 4).sort((a, b) => lum(a) - lum(b));
    const q = tones[Math.floor(tones.length * 0.75)] ?? i * 4;
    img.data.set(d.subarray(q, q + 4), i * 4);
  }
  out.getContext('2d').putImageData(img, 0, 0);
  return out;
}
function snap(p, m) {
  const k = p.canvas.width / p.w, { row } = cleanRow(p.canvas, m, k), runs = [];
  for (const x of row.cols) { const last = runs[runs.length - 1]; last && x - last[1] <= 1 ? last[1] = x : runs.push([x, x]); }
  const centers = runs.map(r => (r[0] + r[1] + 1) / 2 / k);
  m.xs = m.xs.map(x => centers.find(c => Math.abs(c - x) < 2.5) ?? x);
}

const insert = (p, m, samples, values) => task('Añadiendo la fila…', async () => {
  const before = pageState(), k = 4;
  const full = await renderCanvas(await pdf.getPage(p.n), k);
  await paint(full, objs.filter(o => o.page === p.n), k);
  const out = document.createElement('canvas'); out.width = full.width; out.height = full.height;
  const ctx = out.getContext('2d'), W = full.width;
  const h = Math.round(m.h * k), clean = cleanRow(full, m, k), width = clean.x1 - clean.x0;
  // Solo es borde de fila si hay línea arriba y abajo. Si solo hay abajo, es el final de la tabla:
  // la fila nueva va antes de esa línea, para que la línea quede debajo.
  const rules = (y0, y1) => darkness(full, clean.x0, clean.x1, Math.max(0, Math.round(y0 * k)), Math.min(full.height, Math.round(y1 * k)))
    .filter(r => r.cols.length > width * 0.85).map(r => r.y);
  const under = rules((m.top + m.bottom) / 2, m.bottom + 2), ruled = under.length > 0 && rules(m.top - 2, m.top + 2).length > 0;
  const cut = ruled ? under[under.length - 1] + 1 : under.length ? under[0] - 1 : Math.round(m.bottom * k);
  const thick = ruled ? cut - under[0] : 0;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, full.height);
  ctx.drawImage(full, 0, 0, W, cut, 0, 0, W, cut);
  const rest = full.height - cut - h;
  if (rest > 0) ctx.drawImage(full, 0, cut, W, rest, 0, cut + h, W, rest);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(strip(full, clean.x0, clean.x1, Math.max(0, Math.round(m.top * k)), Math.min(full.height, Math.round(m.bottom * k))), 0, 0, width, 1, clean.x0, cut, width, h);
  if (thick) ctx.drawImage(full, clean.x0, cut - thick, width, thick, clean.x0, cut + h - thick, width, thick);
  ctx.imageSmoothingEnabled = true;

  const shift = h / k, start = cut / k, texts = [];
  values.forEach((value, i) => {
    if (!value) return;
    const own = samples[i][0], s = own || samples.flat()[0];
    const info = s && s.orig && fontInfo[s.orig], look = localFont(info ? info.name : s?.family || '');
    const size = s ? s.size : 9, l = m.xs[i], r = m.xs[i + 1];
    const o = { id: nextId++, page: p.n, type: 'text', x: l + 4, y: 0, size, font: look.family, bold: look.bold, italic: look.italic,
      orig: info && info.embedded ? s.orig : null, color: s ? inkColor(p, s, background(p, s)) : '#000000', text: value, sx: 1 };
    const w = lineWidth(o, value, size);
    // Misma alineación que la muestra: derecha, centro o izquierda.
    if (own) {
      const left = own.x - l, right = r - own.x - own.w;
      o.x = Math.abs(left - right) < 4 ? (l + r - w) / 2 : right < left ? r - right - w : own.x;
    }
    // Misma altura de letra que en la fila copiada.
    const same = own?.base != null && Math.abs(m.h - (m.bottom - m.top)) < 0.25 * (m.bottom - m.top);
    const base = same ? start + own.base - m.top : start + (shift + 0.7 * size) / 2;
    o.y = base - metrics(o, size);
    o.run = { str: value, orig: s?.orig, base, pw: w, x: o.x, y: base - 0.85 * size, w, h: 1.1 * size, size, family: s?.family || 'sans-serif' };
    texts.push(o);
  });

  // La página queda como imagen; su texto se conserva para seguir copiando y editando.
  const moved = p.runs.filter((q, i) => !covered(p, i)).map(q => q.y + q.h / 2 <= start ? q
    : { ...q, y: q.y + shift, base: q.base == null ? q.base : q.base + shift, ty: q.ty == null ? q.ty : q.ty + shift });
  await paint(out, texts, k);
  moved.push(...texts.map(t => t.run));
  const doc = await PDFLib.PDFDocument.load(bytes);
  const size = [out.width / k, out.height / k];
  doc.removePage(p.n - 1);
  doc.insertPage(p.n - 1, size).drawImage(await doc.embedPng(out.toDataURL('image/png')), { x: 0, y: 0, width: size[0], height: size[1] });
  const cache = new Map(ocrCache); cache.set(p.n, moved);
  await replaceDoc(await doc.save(), objs.filter(o => o.page !== p.n), cache);
  history.push(before); dirty = true;
  hint('Fila añadida. Los totales no se recalculan: cámbialos con «Cambiar texto». Ctrl+Z deshace.');
});
})();
