// Arma app/index.html a partir de editor.src.html y las librerías.
const fs = require('fs'), path = require('path');
const dir = p => path.join(__dirname, p);
const nm = p => fs.readFileSync(dir('node_modules/' + p), 'utf8').replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(dir('editor.src.html'), 'utf8');
for (const [mark, file] of [['PDFJS', 'pdfjs-dist/build/pdf.min.js'], ['WORKER', 'pdfjs-dist/build/pdf.worker.min.js'], ['PDFLIB', 'pdf-lib/dist/pdf-lib.min.js'], ['TESS', 'tesseract.js/dist/tesseract.min.js'], ['OCRCORE', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'], ['OCRWORKER', 'tesseract.js/dist/worker.min.js']])
  html = html.replace(`/*${mark}*/`, () => nm(file));
if (!html.includes('?t:t.data}')) throw new Error('parche OCR');
html = html.replace('?t:t.data}', '?t:t.code}');
html = html.replace('/*OCRLANG*/', () => fs.readFileSync(dir('node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz')).toString('base64'));
html = html.replace('/*FUNCIONES*/', () => fs.readFileSync(dir('funciones.js'), 'utf8'));
html = html.replace('<body data-tool="select">', m => m + '\n' + fs.readFileSync(dir('arranque.html'), 'utf8'));
const tail = html.lastIndexOf('</body>');
html = html.slice(0, tail) + '<script>' + fs.readFileSync(dir('imprimir.js'), 'utf8') + '</script>\n' + html.slice(tail);
const end = html.lastIndexOf('</body>');
html = html.slice(0, end) + '<script>' + fs.readFileSync(dir('tabla.js'), 'utf8') + '</script>\n' + html.slice(end);
const fin = html.lastIndexOf('</body>');
html = html.slice(0, fin) + '<script>' + fs.readFileSync(dir('nitidez.js'), 'utf8') + '</script>\n' + html.slice(fin);
const cierre = html.lastIndexOf('</body>');
html = html.slice(0, cierre) + '<script>' + fs.readFileSync(dir('linea.js'), 'utf8') + '</script>\n' + html.slice(cierre);
// Tema visual: estilos al final de la cabecera y su script al final de la página.
const last = (mark, text) => { const i = html.lastIndexOf(mark); html = html.slice(0, i) + text + html.slice(i); };
html = html.replace('</head>', () => '<style>' + fs.readFileSync(dir('tema.css'), 'utf8') + '</style>\n</head>');
last('</body>', '<script>' + fs.readFileSync(dir('tema.js'), 'utf8') + '</script>\n');
fs.writeFileSync(dir('app/index.html'), html);
console.log('listo');
