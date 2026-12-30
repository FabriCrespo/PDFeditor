// Páginas (unir, dividir, ordenar, girar), comprimir, exportar a Excel y buscar.
let busy = false;
const hint = t => $('#hint').textContent = t;
const openPdf = data => pdfjsLib.getDocument({ data: data.slice(), isEvalSupported: false }).promise;

async function task(message, work) {
  if (!pdf) return alert('Primero abre un PDF.');
  if (busy) return;
  busy = true; document.activeElement.blur(); hint(message);
  try { await work(); }
  catch (e) {
    if (e.name !== 'AbortError') alert(/encrypt/i.test(e.message) ? 'Este PDF está protegido y no permite esta operación.' : 'No se pudo completar: ' + e.message);
    else hint('Cancelado.');
  }
  busy = false;
}

// ---------- Páginas ----------
async function replaceDoc(data, newObjs, newOcr) {
  const y = scrollY;
  pdf = await openPdf(data); bytes = data; objs = newObjs; ocrCache = newOcr; sel = null;
  await render();
  scrollTo(0, y);
  autoOcr();
}
const pageState = () => ({ bytes, objs: JSON.stringify(objs), ocr: new Map(ocrCache) });

// Nuevo orden de páginas; las que no estén en la lista se quitan.
async function reorder(order) {
  const before = pageState();
  const src = await PDFLib.PDFDocument.load(bytes), out = await PDFLib.PDFDocument.create();
  (await out.copyPages(src, order.map(n => n - 1))).forEach(p => out.addPage(p));
  const moved = objs.filter(o => order.includes(o.page)).map(o => ({ ...o, page: order.indexOf(o.page) + 1 }));
  const cache = new Map();
  order.forEach((n, i) => ocrCache.has(n) && cache.set(i + 1, ocrCache.get(n)));
  await replaceDoc(await out.save(), moved, cache);
  history.push(before); dirty = true;
}
function movePage(from, to) {
  if (from === to || to < 1 || to > pdf.numPages) return;
  const order = pages.map(p => p.n);
  order.splice(to - 1, 0, ...order.splice(from - 1, 1));
  task('Ordenando…', async () => { await reorder(order); hint('Página movida. Ctrl+Z para deshacer.'); });
}
function deletePage(n) {
  if (pages.length < 2) return alert('El documento necesita al menos una página.');
  task('Quitando la página…', async () => { await reorder(pages.map(p => p.n).filter(x => x !== n)); hint('Página quitada. Ctrl+Z para deshacer.'); });
}
function rotatePage(n) {
  task('Girando…', async () => {
    const before = pageState();
    const doc = await PDFLib.PDFDocument.load(bytes);
    // Si la página tiene cambios, se fijan antes de girarla.
    if (objs.some(o => o.page === n)) {
      const baked = await PDFLib.PDFDocument.load(await buildPdf());
      const [page] = await doc.copyPages(baked, [n - 1]);
      doc.removePage(n - 1); doc.insertPage(n - 1, page);
    }
    const page = doc.getPage(n - 1);
    page.setRotation(PDFLib.degrees((page.getRotation().angle + 90) % 360));
    const cache = new Map(ocrCache); cache.delete(n);
    await replaceDoc(await doc.save(), objs.filter(o => o.page !== n), cache);
    history.push(before); dirty = true;
    hint('Página girada. Ctrl+Z para deshacer.');
  });
}
async function restorePages(state) {
  await task('Deshaciendo…', async () => { await replaceDoc(state.bytes, JSON.parse(state.objs), state.ocr); hint('Deshecho.'); });
}

// Unir: añade al final los PDF elegidos.
$('#join').onclick = () => pdf ? $('#fileJoin').click() : alert('Primero abre un PDF.');
$('#fileJoin').onchange = e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  task('Uniendo…', async () => {
    const before = pageState();
    const out = await PDFLib.PDFDocument.load(bytes);
    for (const file of files) {
      const src = await PDFLib.PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
    }
    await replaceDoc(await out.save(), objs, ocrCache);
    history.push(before); dirty = true;
    hint('Unidos: ahora son ' + pdf.numPages + ' páginas. Arrastra las miniaturas para ordenarlas.');
  });
};

// Dividir: cada grupo de páginas se abre en una pestaña nueva.
function readRange(text, total) {
  const list = [];
  for (const part of text.split(',').map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    const a = m && +m[1], b = m && +(m[2] || m[1]);
    if (!m || a < 1 || b < a || b > total) return null;
    for (let n = a; n <= b; n++) list.push(n);
  }
  return list.length ? list : null;
}
async function split(groups) {
  const source = await PDFLib.PDFDocument.load(await buildPdf()), base = name.replace(/\.pdf$/i, '');
  let last = null;
  for (const group of groups) {
    const out = await PDFLib.PDFDocument.create();
    (await out.copyPages(source, group.map(n => n - 1))).forEach(p => out.addPage(p));
    const data = await out.save();
    const label = base + ' - pág ' + (group.length === 1 ? group[0] : group[0] + '-' + group[group.length - 1]) + '.pdf';
    last = { pdf: await openPdf(data), bytes: data, name: label, objs: [], history: [], ocrCache: new Map(), dirty: true };
    docs.push(last);
  }
  await show(last);
  hint('Listo. Cada parte está en su pestaña; guárdala con «Guardar copia».');
}
$('#split').onclick = () => {
  if (!pdf) return alert('Primero abre un PDF.');
  $('#range').value = '1'; $('#range').placeholder = 'Ejemplo: 1-3, 5';
  $('#splitInfo').textContent = 'El documento tiene ' + pdf.numPages + ' página(s).';
  $('#splitBox').showModal();
};
$('#splitSome').onclick = () => {
  const list = readRange($('#range').value, pdf.numPages);
  if (!list) return alert('Escribe páginas válidas, por ejemplo: 1-3, 5');
  $('#splitBox').close(); task('Separando…', () => split([list]));
};
$('#splitAll').onclick = () => {
  if (pdf.numPages > 40) return alert('Son demasiadas páginas para abrirlas todas a la vez. Usa un rango.');
  $('#splitBox').close(); task('Separando…', () => split(pages.map(p => [p.n])));
};
$('#splitClose').onclick = () => $('#splitBox').close();

// ---------- Guardar archivos ----------
async function pickFile(suggested, description, type, ext) {
  if (window.showSaveFilePicker) return showSaveFilePicker({ suggestedName: suggested, types: [{ description, accept: { [type]: [ext] } }] });
  return null;
}
async function writeFile(handle, blob, suggested) {
  if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); return handle.name; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = suggested; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return suggested;
}
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';

// ---------- Comprimir ----------
async function shrink(dpi, quality) {
  const out = await PDFLib.PDFDocument.create();
  for (let n = 1; n <= pdf.numPages; n++) {
    hint('Comprimiendo página ' + n + ' de ' + pdf.numPages + '…');
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 });
    const k = Math.min(dpi / 72, 4000 / Math.max(vp.width, vp.height));
    const canvas = await renderCanvas(page, k);
    await paint(canvas, objs.filter(o => o.page === n), k);
    const img = await out.embedJpg(canvas.toDataURL('image/jpeg', quality));
    out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
  }
  return out.save();
}
$('#compress').onclick = () => {
  if (!pdf) return alert('Primero abre un PDF.');
  $('#sizeInfo').textContent = 'Tamaño actual: ' + size(bytes.length) + '.';
  $('#zipBox').showModal();
};
$('#zipClose').onclick = () => $('#zipBox').close();
for (const b of document.querySelectorAll('[data-dpi]')) b.onclick = () => {
  $('#zipBox').close();
  task('Elige dónde guardar…', async () => {
    const suggested = name.replace(/\.pdf$/i, '') + ' - comprimido.pdf';
    const handle = await pickFile(suggested, 'PDF', 'application/pdf', '.pdf');
    let data = await shrink(+b.dataset.dpi, +b.dataset.q);
    // Si convertir a imagen no ayuda, se guarda el normal.
    const normal = await buildPdf(), worse = data.length >= normal.length;
    if (worse) data = normal;
    const saved = await writeFile(handle, new Blob([data], { type: 'application/pdf' }), suggested);
    hint(worse ? 'Este PDF ya era liviano: se guardó sin comprimir (' + size(data.length) + ') como ' + saved
      : 'Guardado ' + saved + ': de ' + size(bytes.length) + ' a ' + size(data.length) + '.');
  });
};

// ---------- Exportar a Excel ----------
// Junta valores cercanos y devuelve el inicio de cada grupo.
const starts = (values, gap) => [...values].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > gap);
const slot = (list, v) => { let i = 0; while (i + 1 < list.length && list[i + 1] <= v + 2) i++; return i; };

function pageGrid(p) {
  const cells = new Map(), loose = [];
  const words = p.runs.filter((r, i) => !covered(p, i));
  for (const o of objs) if (o.page === p.n && o.type === 'text') words.push({ str: o.text, x: o.x, y: o.y, w: 1, h: o.size, size: o.size });
  for (const r of words) {
    const c = cellAt(p, r.x + r.w / 2, r.y + r.h / 2);
    if (!c) { loose.push(r); continue; }
    const key = [c.l, c.t, c.r, c.b].map(Math.round).join();
    if (!cells.has(key)) cells.set(key, { x: c.l, y: c.t, items: [] });
    cells.get(key).items.push({ ...r, page: p.n });
  }
  const list = [...cells.values()].map(c => ({ x: c.x, y: c.y, text: joinText(c.items).replace(/[\t\n]+/g, ' ') }));
  const all = list.concat(loose.map(r => ({ x: r.x, y: r.y, text: r.str.trim() })));
  if (!all.length) return [];
  const cols = starts((list.length ? list : all).map(i => i.x), 8), rows = starts(all.map(i => i.y), 4);
  const grid = rows.map(() => cols.map(() => ''));
  for (const i of all.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = grid[slot(rows, i.y)], col = slot(cols, i.x);
    row[col] = row[col] ? row[col] + ' ' + i.text : i.text;
  }
  return grid;
}

const xml = s => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const column = i => (i >= 26 ? column(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
// Los montos van como número; códigos largos o con ceros delante quedan como texto.
function number(s) {
  if (/^-?(0|[1-9]\d{0,2}(,\d{3})+|[1-9]\d{0,8})(\.\d+)?$/.test(s)) return +s.replace(/,/g, '');
  if (/^-?(0|[1-9]\d{0,2}(\.\d{3})*),\d{1,2}$/.test(s)) return +s.replace(/\./g, '').replace(',', '.');
  return null;
}
function sheet(grid) {
  const rows = grid.map((row, r) => '<row r="' + (r + 1) + '">' + row.map((v, c) => {
    if (!v) return '';
    const ref = column(c) + (r + 1), n = number(v.trim());
    return n === null ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>` : `<c r="${ref}"><v>${n}</v></c>`;
  }).join('') + '</row>').join('');
  const widths = (grid[0] || []).map((_, c) => Math.min(60, Math.max(8, ...grid.map(r => r[c].length + 2))));
  const cols = widths.length ? '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rows}</sheetData></worksheet>`;
}
// Archivo .zip sin compresión, que es lo que Excel abre como .xlsx.
function crc32(data) {
  let c = ~0;
  for (const b of data) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ 0xedb88320 & -(c & 1); }
  return ~c >>> 0;
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], index = [];
  const bin = (...fields) => {
    const out = new Uint8Array(fields.reduce((t, f) => t + f[0], 0)), view = new DataView(out.buffer);
    let at = 0;
    for (const [len, v] of fields) { len === 2 ? view.setUint16(at, v, true) : view.setUint32(at, v, true); at += len; }
    return out;
  };
  let offset = 0;
  for (const [path, text] of files) {
    const file = enc.encode(path), data = enc.encode(text), crc = crc32(data);
    const head = bin([4, 0x04034b50], [2, 20], [2, 0x800], [2, 0], [4, 0x21 << 16], [4, crc], [4, data.length], [4, data.length], [2, file.length], [2, 0]);
    index.push(bin([4, 0x02014b50], [2, 20], [2, 20], [2, 0x800], [2, 0], [4, 0x21 << 16], [4, crc], [4, data.length], [4, data.length], [2, file.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), file);
    parts.push(head, file, data);
    offset += head.length + file.length + data.length;
  }
  const length = index.reduce((t, a) => t + a.length, 0);
  return new Blob([...parts, ...index, bin([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, length], [4, offset], [2, 0])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function workbook(grids) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const head = '<?xml version="1.0" encoding="UTF-8"?>';
  return zip([
    ['[Content_Types].xml', head + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/>` + grids.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}worksheet+xml"/>`).join('') + '</Types>'],
    ['_rels/.rels', head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', head + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>` + grids.map((_, i) => `<sheet name="Página ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + grids.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + '</Relationships>'],
    ...grids.map((g, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(g)])
  ]);
}
$('#excel').onclick = () => task('Elige dónde guardar…', async () => {
  const suggested = name.replace(/\.pdf$/i, '') + '.xlsx';
  const handle = await pickFile(suggested, 'Excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx');
  for (const p of pages) if (!p.runs.length && !ocrCache.has(p.n)) await recognize(p);
  hint('Creando el Excel…');
  const saved = await writeFile(handle, workbook(pages.map(pageGrid)), suggested);
  hint('Excel guardado: ' + saved + '. Revisa las columnas y los montos.');
});

// ---------- Buscar ----------
let hits = [], hitAt = 0;
const plain = s => [...s].map(c => c.normalize('NFD')[0].toLowerCase()).join('');
function find() {
  const q = plain($('#find').value.trim());
  hits = [];
  if (q) for (const p of pages) p.runs.forEach((r, i) => {
    if (covered(p, i)) return;
    const chars = [...r.str], text = plain(r.str);
    meter.font = '100px sans-serif';
    const total = meter.measureText(r.str).width || 1;
    for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
      const before = meter.measureText(chars.slice(0, at).join('')).width, own = meter.measureText(chars.slice(at, at + q.length).join('')).width;
      hits.push({ page: p.n, x: r.x + r.w * before / total, y: r.y, w: r.w * own / total, h: r.h });
    }
  });
}
function drawHits() {
  document.querySelectorAll('.hit').forEach(d => d.remove());
  hits.forEach((h, i) => {
    const p = pages[h.page - 1];
    if (!p) return;
    const d = document.createElement('div'); d.className = 'hit' + (i === hitAt ? ' now' : '');
    place(d, h); p.layer.append(d);
  });
  $('#findCount').textContent = $('#find').value.trim() ? (hits.length ? (hitAt + 1) + ' de ' + hits.length : 'Sin resultados') : '';
}
function goHit(step) {
  if (hits.length) hitAt = (hitAt + step + hits.length) % hits.length;
  drawHits();
  document.querySelector('.hit.now')?.scrollIntoView({ block: 'center', inline: 'nearest' });
}
// Se llama cada vez que la página se vuelve a dibujar.
function refreshHits() { if ($('#find').value.trim()) { find(); hitAt = Math.min(hitAt, Math.max(0, hits.length - 1)); } else hits = []; drawHits(); }
$('#find').oninput = () => { find(); hitAt = 0; goHit(0); };
$('#find').onkeydown = e => {
  if (e.key === 'Enter') goHit(e.shiftKey ? -1 : 1);
  if (e.key === 'Escape') { e.target.value = ''; refreshHits(); e.target.blur(); }
};
$('#findPrev').onclick = () => goHit(-1);
$('#findNext').onclick = () => goHit(1);
addEventListener('keydown', e => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#find').focus(); $('#find').select(); } });
