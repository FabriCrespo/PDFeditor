// Herramienta Línea: dibujar, mover y estirar líneas que encajan con las de la tabla.
(() => {
const button = Object.assign(document.createElement('button'), { textContent: 'Línea (L)', id: 'lineTool' });
button.dataset.tool = 'line';
button.onclick = () => pdf ? setTool('line') : alert('Primero abre un PDF.');
$('#addRow').before(button);
HINTS.line = 'Arrastra en horizontal o vertical. Luego muévela, estírala desde los puntos o ajústala con las flechas.';
const style = document.createElement('style');
style.textContent = '.obj.line::before{content:"";position:absolute;inset:-5px}.obj.line .handle{display:none!important}.end{position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;background:#1f6bff;border:2px solid #fff;display:none;z-index:2}.obj.sel .end{display:block}';
document.head.append(style);

const dark = (p, x, y) => {
  const W = p.canvas.width, H = p.canvas.height, k = W / p.w, i = Math.round(x * k), j = Math.round(y * k);
  p.pix ||= p.canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const q = (j * W + i) * 4;
  return i >= 0 && j >= 0 && i < W && j < H && 0.3 * p.pix[q] + 0.59 * p.pix[q + 1] + 0.11 * p.pix[q + 2] < 200;
};
// Busca una línea de la página cerca de «at». axis 'x' = línea vertical; 'y' = horizontal.
function nearLine(p, axis, at, across, reach) {
  const k = p.canvas.width / p.w, step = 1 / k;
  const isLine = v => {
    // Continúa al menos 8 puntos a un lado u otro: así no es parte de una letra.
    let run = 0, best = 0;
    for (let t = across - 9; t <= across + 9; t += step) { (axis === 'x' ? dark(p, v, t) : dark(p, t, v)) ? best = Math.max(best, ++run) : run = 0; }
    return best >= 8 * k;
  };
  for (let d = 0; d <= reach; d += step) for (const v of [at - d, at + d]) if (isLine(v)) {
    let a = v, b = v;
    while (b - a < 4 && isLine(a - step)) a -= step;
    while (b - a < 4 && isLine(b + step)) b += step;
    return { center: (a + b) / 2 + step / 2, size: b - a + step, v };
  }
  return null;
}
function look(p, horizontal, x, y) {
  const found = nearLine(p, horizontal ? 'y' : 'x', horizontal ? y : x, horizontal ? x : y, 30);
  if (!found) return { size: 0.8, color: '#000000' };
  const k = p.canvas.width / p.w, px = horizontal ? x : found.center - 0.5 / k, py = horizontal ? found.center - 0.5 / k : y;
  const d = p.canvas.getContext('2d').getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data;
  return { size: found.size, color: '#' + [0, 1, 2].map(i => d[i].toString(16).padStart(2, '0')).join('') };
}
// Deja la línea entre «a» y «b», enganchando cada extremo a la línea que la cruza.
function span(p, o, a, b, level, free) {
  const horizontal = o.dir === 'h';
  const end = (v, sign) => {
    const cross = !free && nearLine(p, horizontal ? 'x' : 'y', v, level, 4);
    return cross ? cross.center + sign * cross.size / 2 : v;
  };
  const from = end(Math.min(a, b), -1), to = end(Math.max(a, b), 1);
  Object.assign(o, horizontal ? { x: from, w: Math.max(2, to - from), y: level - o.size / 2, h: o.size } : { y: from, h: Math.max(2, to - from), x: level - o.size / 2, w: o.size });
}

addEventListener('pointerdown', e => {
  if (document.body.dataset.tool !== 'line') return;
  const p = pages.find(p => p.el.contains(e.target));
  if (!p) return;
  e.preventDefault();
  const r = p.el.getBoundingClientRect(), at = ev => ({ x: (ev.clientX - r.left) / zoom, y: (ev.clientY - r.top) / zoom });
  const s = at(e), ghost = Object.assign(document.createElement('div'), { className: 'drag' });
  let end = s;
  p.layer.append(ghost);
  drag(ev => {
    end = at(ev);
    const h = Math.abs(end.x - s.x) >= Math.abs(end.y - s.y);
    place(ghost, { x: h ? Math.min(s.x, end.x) : s.x, y: h ? s.y : Math.min(s.y, end.y), w: h ? Math.abs(end.x - s.x) : 0.5, h: h ? 0.5 : Math.abs(end.y - s.y) });
  }, () => {
    ghost.remove();
    if (Math.hypot(end.x - s.x, end.y - s.y) < 4) return;
    const horizontal = Math.abs(end.x - s.x) >= Math.abs(end.y - s.y);
    const style = look(p, horizontal, s.x, s.y);
    snapshot();
    const o = { id: nextId++, page: p.n, type: 'line', dir: horizontal ? 'h' : 'v', size: style.size, fill: style.color };
    // Si hay una línea en la misma dirección muy cerca, se alinea con ella.
    const same = nearLine(p, horizontal ? 'y' : 'x', horizontal ? s.y : s.x, horizontal ? s.x : s.y, 2.5);
    span(p, o, horizontal ? s.x : s.y, horizontal ? end.x : end.y, same ? same.center : horizontal ? s.y : s.x);
    objs.push(o); setTool('select'); select(o);
  });
}, true);

const baseMake = makeEl;
makeEl = o => {
  const d = baseMake(o);
  if (o.type !== 'line') return d;
  d.classList.add('line'); d.style.background = o.fill;
  for (const last of [false, true]) {
    const dot = Object.assign(document.createElement('div'), { className: 'end' }), h = o.dir === 'h';
    dot.style.left = h ? (last ? '100%' : '0') : '50%';
    dot.style.top = h ? '50%' : (last ? '100%' : '0');
    dot.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation();
      const p = pages[o.page - 1], r = p.el.getBoundingClientRect(), level = h ? o.y + o.h / 2 : o.x + o.w / 2;
      const fixed = h ? (last ? o.x : o.x + o.w) : (last ? o.y : o.y + o.h);
      snapshot(); select(o);
      drag(ev => {
        const v = h ? (ev.clientX - r.left) / zoom : (ev.clientY - r.top) / zoom;
        span(p, o, fixed, v, level, ev.altKey);
        elOf(o).replaceWith(makeEl(o));
      }, () => {});
    };
    d.append(dot);
  }
  return d;
};
const basePaint = paint;
paint = async (canvas, list, k) => {
  await basePaint(canvas, list, k);
  const ctx = canvas.getContext('2d');
  for (const o of list) if (o.type === 'line') { ctx.fillStyle = o.fill; ctx.fillRect(o.x * k, o.y * k, o.w * k, o.h * k); }
};
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.target.isContentEditable || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.key.toLowerCase() === 'l' && !e.ctrlKey && pdf) return setTool('line');
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!move || !sel) return;
  e.preventDefault();
  if (!e.repeat) snapshot();
  const step = e.shiftKey ? 2 : 0.25;
  sel.x += move[0] * step; sel.y += move[1] * step; draw();
});
})();
