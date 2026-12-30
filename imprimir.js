// Ventana de impresión propia: el motor de la app no tiene vista previa de Windows.
if (window.printerBridge) {
  const box = document.createElement('dialog');
  box.id = 'printBox';
  box.innerHTML = `<style>
    #printBox{width:min(820px,94vw)}
    #printBox .cols{display:flex;gap:18px;margin-top:12px}
    #printBox .preview{flex:1;height:60vh;overflow:auto;background:#141516;padding:14px;text-align:center}
    #printBox .preview img{max-width:100%;background:#fff;margin-bottom:12px;box-shadow:0 4px 14px #000a}
    #printBox .opts{width:260px;display:flex;flex-direction:column;gap:6px}
    #printBox select,#printBox input{width:100%;background:var(--panel2);border:1px solid var(--line);padding:7px}
    #printBox .opts button{margin-top:8px;padding:9px}
  </style>
  <b>Imprimir</b>
  <div class="cols">
    <div class="preview"></div>
    <div class="opts">
      <label>Impresora<select id="prDevice"></select></label>
      <label>Copias<input id="prCopies" type="number" min="1" max="99" value="1"></label>
      <label>Papel<select id="prPaper"><option value="Letter">Carta</option><option value="Legal">Oficio (Legal)</option><option value="A4">A4</option></select></label>
      <label>Orientación<select id="prSide"><option value="">Vertical</option><option value="1">Horizontal</option></select></label>
      <label>Color<select id="prColor"><option value="1">A color</option><option value="">Blanco y negro</option></select></label>
      <label>Páginas<input id="prRange" type="text" placeholder="Todas (o 1-3, 5)"></label>
      <button id="prGo" class="main">Imprimir</button>
      <button id="prClose">Cancelar</button>
    </div>
  </div>`;
  document.body.append(box);
  let images = [], preparing = false;

  printDoc = async () => {
    if (!pdf) return alert('Primero abre un PDF.');
    if (preparing || box.open) return;
    preparing = true; document.activeElement.blur();
    try {
      $('#hint').textContent = 'Preparando la vista previa…';
      const printers = await window.printerBridge.printers();
      if (!printers.length) throw new Error('no hay ninguna impresora instalada en Windows.');
      const device = $('#prDevice'); device.textContent = '';
      for (const p of printers) device.add(new Option(p.displayName || p.name, p.name, p.isDefault, p.isDefault));
      images = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 });
        const k = Math.min(2.5, 3000 / Math.max(vp.width, vp.height));
        const canvas = await renderCanvas(page, k);
        await paint(canvas, objs.filter(o => o.page === n), k);
        images.push({ src: canvas.toDataURL('image/png'), wide: vp.width > vp.height });
      }
      const preview = box.querySelector('.preview'); preview.textContent = '';
      for (const i of images) preview.append(Object.assign(new Image(), { src: i.src }));
      $('#prSide').value = images[0].wide ? '1' : '';
      $('#prRange').value = '';
      $('#hint').textContent = 'Revisa la vista previa y elige la impresora.';
      box.showModal();
    } catch (e) { alert('No se pudo imprimir: ' + e.message); }
    preparing = false;
  };
  $('#print').onclick = () => printDoc();

  $('#prClose').onclick = () => box.close();
  $('#prGo').onclick = async () => {
    const range = $('#prRange').value.trim();
    const list = range ? readRange(range, images.length) : images.map((_, i) => i + 1);
    if (!list) return alert('Escribe páginas válidas, por ejemplo: 1-3, 5');
    const options = { device: $('#prDevice').value, copies: Math.max(1, Math.floor(+$('#prCopies').value) || 1), paper: $('#prPaper').value, landscape: !!$('#prSide').value, color: !!$('#prColor').value };
    box.close();
    const area = $('#printArea'); area.textContent = '';
    for (const n of list) { const img = new Image(); img.src = images[n - 1].src; await img.decode(); area.append(img); }
    $('#hint').textContent = 'Enviando a la impresora…';
    const { success, reason } = await window.printerBridge.print(options);
    area.textContent = '';
    $('#hint').textContent = success ? 'Enviado a ' + options.device + '.' : 'No se imprimió: ' + reason;
  };
}
