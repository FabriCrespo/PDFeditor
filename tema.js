// Interacción: ayudas, atajos, paleta de acciones (Ctrl+K), arrastrar y efectos.
(() => {
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Iconos de la segunda fila
for (const [id, d] of Object.entries({
  join: 'M8 3H5v18h14V8l-5-5h-3M12 11v6M9 14h6',
  split: 'M6 3v6h12V3M6 21v-6h12v6M3 12h3M10 12h4M18 12h3',
  compress: 'M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16',
  excel: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16'
})) $('#' + id).insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`);

// Marca
const brand = $('.brand');
brand.textContent = '';
brand.append(el('i', { textContent: 'PDF' }), el('span', { textContent: 'Editor PDF' }));

// Atajos de una letra
const keys = { v: '[data-tool=select]', e: '[data-tool=edit]', t: '[data-tool=text]', b: '[data-tool=cover]', c: '[data-tool=copy]', i: '#addImg', f: '#sign' };

// Ayudas al pasar el ratón
const tips = {
  '#open': ['Abrir uno o varios PDF', 'Ctrl+O'],
  '[data-tool=select]': ['Seleccionar y copiar texto, o mover lo que añadiste', 'V'],
  '[data-tool=edit]': ['Haz clic en una frase para reescribirla', 'E'],
  '#ocr': ['Reconocer el texto de una página escaneada', ''],
  '[data-tool=text]': ['Escribir texto nuevo donde hagas clic', 'T'],
  '[data-tool=cover]': ['Tapar una zona con el color del fondo', 'B'],
  '[data-tool=copy]': ['Copiar una foto o zona como imagen', 'C'],
  '#addImg': ['Poner una imagen en la página', 'I'],
  '#sign': ['Dibujar o cargar tu firma', 'F'],
  '#undo': ['Deshacer el último cambio', 'Ctrl+Z'],
  '#del': ['Quitar lo seleccionado', 'Supr'],
  '#print': ['Imprimir con los cambios', 'Ctrl+P'],
  '#save': ['Guardar una copia; el original no cambia', 'Ctrl+S'],
  '#join': ['Añadir otros PDF al final de este', ''],
  '#split': ['Separar páginas en documentos nuevos', ''],
  '#compress': ['Reducir el peso para enviarlo', ''],
  '#excel': ['Pasar las tablas a una hoja de Excel', ''],
  '#find': ['Buscar texto en el documento', 'Ctrl+F']
};
const tip = el('div', { id: 'tip' });
document.body.append(tip);
for (const [selector, [text, key]] of Object.entries(tips)) {
  const node = $(selector);
  if (!node) continue;
  node.removeAttribute('title');
  node.addEventListener('pointerenter', () => {
    tip.textContent = text;
    if (key) tip.append(el('kbd', { textContent: key }));
    const r = node.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
    tip.style.top = r.bottom + 9 + 'px';
    tip.classList.add('on');
  });
  for (const type of ['pointerleave', 'pointerdown']) node.addEventListener(type, () => tip.classList.remove('on'));
}

// Letra, color y tamaño aparecen solo cuando hacen falta.
const formats = () => document.body.classList.toggle('fmt', document.body.dataset.tool === 'text' || !!(sel && sel.type === 'text'));
const baseSelect = select, baseTool = setTool, baseRecognize = recognize, baseRender = render;
select = o => { baseSelect(o); formats(); };
setTool = t => { baseTool(t); formats(); };

// Haz de luz al abrir y mientras se reconoce texto.
const beam = (p, extra) => { p.el.classList.remove('scan'); void p.el.offsetWidth; p.el.classList.add('scan', ...extra); };
let shown = null;
render = async () => {
  await baseRender();
  if (pdf && shown !== pdf && pages.length) { shown = pdf; const p = pages[0]; beam(p, []); setTimeout(() => p.el.classList.contains('reading') || p.el.classList.remove('scan'), 1400); }
};
recognize = async p => {
  if (ocrBusy || ocrCache.has(p.n)) return baseRecognize(p);
  beam(p, ['reading']);
  try { await baseRecognize(p); } finally { p.el.classList.remove('scan', 'reading'); }
};

// El mensaje de abajo destella cuando cambia.
const hintBox = $('#hint');
new MutationObserver(() => { hintBox.classList.remove('new'); void hintBox.offsetWidth; hintBox.classList.add('new'); }).observe(hintBox, { childList: true });
new ResizeObserver(() => layout()).observe($('header'));

// Pantalla de inicio
emptyBox.querySelector('h2').textContent = 'Suelta aquí tus PDF';
const boot = $('#boot'), skip = () => boot.remove();
if (boot) { boot.onclick = skip; addEventListener('keydown', skip, { once: true }); setTimeout(skip, 2800); }
emptyBox.querySelector('p').textContent = 'Todo se queda en esta computadora. Nada se sube a internet.';
const shortcuts = el('div', { className: 'keys' });
for (const [key, text] of [['Ctrl+O', 'Abrir'], ['Ctrl+K', 'Todas las acciones'], ['Ctrl+F', 'Buscar'], ['E', 'Cambiar texto']]) {
  const item = el('span');
  item.append(el('kbd', { textContent: key }), ' ' + text);
  shortcuts.append(item);
}
emptyBox.append(shortcuts);

// Zona de soltar
document.body.append(el('div', { id: 'drop', textContent: 'Suelta para abrir' }));
addEventListener('dragenter', e => e.dataTransfer.types.includes('Files') && document.body.classList.add('dropping'));
addEventListener('dragleave', e => !e.relatedTarget && document.body.classList.remove('dropping'));
addEventListener('drop', () => document.body.classList.remove('dropping'), true);

// Paleta de acciones
const actions = [
  ['Abrir PDF', 'Ctrl+O', '#open'], ['Guardar copia', 'Ctrl+S', '#save'], ['Imprimir', 'Ctrl+P', '#print'],
  ['Seleccionar y copiar texto', 'V', '[data-tool=select]'], ['Cambiar texto', 'E', '[data-tool=edit]'], ['Añadir texto', 'T', '[data-tool=text]'],
  ['Borrar zona', 'B', '[data-tool=cover]'], ['Copiar zona como imagen', 'C', '[data-tool=copy]'], ['Poner imagen', 'I', '#addImg'], ['Firmar', 'F', '#sign'],
  ['Reconocer escaneado', '', '#ocr'], ['Unir PDF', '', '#join'], ['Dividir o separar páginas', '', '#split'], ['Comprimir', '', '#compress'],
  ['Exportar a Excel', '', '#excel'], ['Deshacer', 'Ctrl+Z', '#undo']
];
const cmd = el('dialog', { id: 'cmd' }), input = el('input', { type: 'text', placeholder: '¿Qué quieres hacer?' }), list = el('ul');
cmd.append(input, list);
document.body.append(cmd);
let found = [], at = 0;
const run = a => { cmd.close(); $(a[2]).click(); };
const mark = () => [...list.children].forEach((li, i) => { li.classList.toggle('at', i === at); if (i === at) li.scrollIntoView({ block: 'nearest' }); });
function fill() {
  const q = plain(input.value.trim());
  found = actions.filter(a => plain(a[0]).includes(q)); at = 0;
  list.textContent = '';
  found.forEach((a, i) => {
    const li = el('li', { onclick: () => run(a), onpointermove: () => { at = i; mark(); } });
    li.append(el('span', { textContent: a[0] }));
    if (a[1]) li.append(el('kbd', { textContent: a[1] }));
    list.append(li);
  });
  mark();
}
input.oninput = fill;
input.onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; mark(); }
  if (e.key === 'Enter') { e.preventDefault(); if (found[at]) run(found[at]); }
};
cmd.onclick = e => e.target === cmd && cmd.close();

const button = el('button', { id: 'openCmd' });
button.innerHTML = 'Acciones <kbd>Ctrl+K</kbd>';
button.onclick = () => { input.value = ''; fill(); cmd.showModal(); input.focus(); };
$('#find').before(button);
button.style.marginLeft = 'auto';
$('#find').style.marginLeft = '0';

addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey && key === 'k') { e.preventDefault(); return button.click(); }
  if (e.ctrlKey && key === 'o') { e.preventDefault(); return $('#open').click(); }
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.isContentEditable || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (keys[key]) { e.preventDefault(); $(keys[key]).click(); }
});
formats();
})();
