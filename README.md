# Editor PDF

Editor de PDF de escritorio para Windows. Funciona sin internet: los documentos no salen de la computadora.

## Funciones

- Seleccionar y copiar texto, también por casillas de una tabla.
- Cambiar y añadir texto, imágenes y firmas; borrar zonas.
- Reconocimiento de texto (OCR) en páginas escaneadas.
- Unir, dividir, ordenar, girar y quitar páginas.
- Añadir filas a tablas y dibujar líneas.
- Comprimir, exportar a Excel y buscar.
- Impresión con vista previa.

## Desarrollo

Requiere Node.js.

```
npm install
npm --prefix app install
npm start        # arma la app y la abre
npm run dist     # crea el instalador en app/dist
```

## Archivos

| Archivo | Contenido |
|---|---|
| `editor.src.html` | Editor principal |
| `funciones.js` | Páginas, comprimir, Excel y buscar |
| `imprimir.js` | Ventana de impresión |
| `tabla.js`, `linea.js` | Añadir filas y dibujar líneas |
| `nitidez.js` | Texto nuevo con el mismo aspecto que el de la página |
| `tema.css`, `tema.js`, `arranque.html` | Diseño, atajos y animación de inicio |
| `build.js` | Junta todo en `app/index.html` |
| `app/` | Aplicación Electron |
