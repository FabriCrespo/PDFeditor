// El texto añadido o cambiado se dibuja igual que el de la página (mismo grosor y suavizado).
(() => {
const style = document.createElement('style');
style.textContent = 'body:not(.moving) .obj .txt:not([contenteditable=plaintext-only]){color:transparent!important}.ink{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}body.moving .ink{display:none}';
document.head.append(style);
let turn = 0;
async function ink() {
  const mine = ++turn;
  for (const p of pages) {
    const editing = p.layer.querySelector('.txt[contenteditable=plaintext-only]')?.parentElement.dataset.id;
    const list = objs.filter(o => o.page === p.n && o.type === 'text' && String(o.id) !== editing);
    const canvas = document.createElement('canvas');
    canvas.className = 'ink'; canvas.width = p.canvas.width; canvas.height = p.canvas.height;
    await paint(canvas, list, p.canvas.width / p.w);
    if (mine !== turn) return;
    p.layer.querySelector('.ink')?.remove(); p.layer.append(canvas);
  }
}
const baseDraw = draw;
draw = () => { baseDraw(); ink(); };
addEventListener('focusin', e => e.target.classList?.contains('txt') && ink());
addEventListener('pointerdown', e => e.target.closest?.('.obj') && !e.target.isContentEditable && document.body.classList.add('moving'), true);
addEventListener('pointerup', () => { if (!document.body.classList.contains('moving')) return; setTimeout(async () => { await ink(); document.body.classList.remove('moving'); }); }, true);
})();
