const { contextBridge, ipcRenderer, webUtils } = require('electron');
const inv = c => (...a) => ipcRenderer.invoke(c, ...a);
const on = c => cb => ipcRenderer.on(c, (_e, ...a) => cb(...a));
contextBridge.exposeInMainWorld('api', {
  version: inv('version'),
  // abrir / guardar
  open: inv('open'),                    // diálogo; devuelve {name, path, data} sin cambiar el documento actual
  read: inv('read'),                    // lee una ruta; devuelve {name, path, data} o {error}
  setPath: inv('set-path'),             // el documento abierto ahora es esta ruta (null = sin ruta); lo añade a recientes
  recents: inv('recents'),
  recentsRemove: inv('recents-remove'), // quita una ruta de la lista de recientes
  fullscreen: inv('fullscreen'),        // pantalla completa (sin argumento alterna)
  onFullscreen: on('fullscreen-changed'), // true/false cuando entra o sale de pantalla completa
  setTheme: inv('set-theme'),           // 'dark' | 'light': color de fondo de la ventana al arrancar
  save: inv('save'),                    // "guardar una copia" con diálogo (extraer); no cambia el documento actual
  saveDoc: inv('save-doc'),             // Ctrl+S: sobrescribe la ruta abierta o pide "Guardar como"
  saveDocAs: inv('save-doc-as'),
  saveMany: inv('save-many'),
  openImage: inv('open-image'),         // diálogo png/jpg; devuelve {name, type, data} o {error}
  openImages: inv('open-images'),       // varias imágenes: {files:[{name,type,data}], errors:[texto]} o null si cancela
  openFiles: inv('open-files'),         // ({filtro:'pdf'|'imagen'|'office'|'html', multi}) -> {files:[{id,name,data}], errors:[texto]} | null si cancela; nunca rutas
  saveImages: inv('save-images'),       // [{name:'x_p1.png', data}] -> pide carpeta; devuelve cuántas guardó
  saveGenIni: inv('save-gen-ini'),      // (cuántas, {tipo,pagina,n,ext} o {sufijo,ext,n,pagina} de ejemplo para el nombre sugerido) -> pide carpeta o nombre una vez -> {ok} | {ok:false} | {error}
  saveGenLote: inv('save-gen-lote'),    // [{tipo:'imagen'|'zona'|'sin-texto', pagina, n, ext, data} | {sufijo, ext:'pdf'|'jpg'|'png'|'docx'|'xlsx'|'pptx'|'md'|'txt', n?, pagina?, data}] -> {n, name} | {error}; los nombres los pone el proceso principal
  officePdf: inv('office-pdf'),         // ({tipo:'docx'|'xlsx'|'html', data|id, opciones}) -> {ok, pdf, avisos, paginas} | {error}; sin red, en una ventana aislada
  officeCancel: inv('office-cancel'),
  saveGenFin: inv('save-gen-fin'),
  copyPng: inv('copy-png'),             // PNG al portapapeles -> {ok} | {error}
  pathFor: f => webUtils.getPathForFile(f),
  openExternal: inv('open-external'),   // solo http/https/mailto; devuelve {ok} o {error}
  qpdfDecrypt: inv('qpdf-decrypt'),     // {data, password} -> {data sin cifrar, info} | {error:'clave'|texto}
  qpdfEncrypt: inv('qpdf-encrypt'),     // {data, abrir, owner, info} -> {data cifrado AES-256} | {error}
  qpdfOptimize: inv('qpdf-optimize'),   // {data, linearize} -> {data} | {error}
  qpdfRepair: inv('qpdf-repair'),       // {data} -> {data, avisos} | {error}
  saveText: inv('save-text'),           // (texto, nombre.txt) -> {name} | {error} | null si cancela
  ocrInit: inv('ocr-init'),             // 'spa' | 'eng' | 'spa+eng' -> {ok} | {error}
  ocrPage: inv('ocr-page'),             // PNG de una página -> {lineas:[{words:[{t,x0,y0,x1,y1,c}], bl}], conf} | {error, cancelado?, timeout?}
  ocrCancel: inv('ocr-cancel'),         // termina el hilo del OCR aunque esté a mitad de página
  ocrEnd: inv('ocr-end'),               // libera el OCR (memoria del wasm)
  onOcrProgress: on('ocr-progress'),    // {p: 0..1} dentro de la página actual
  libBytes: inv('lib-bytes'),           // fuentes Noto empaquetadas: {data} | {error}
  print: inv('print'),                  // imprime el contenedor #printarea ya preparado por el renderer
  // cambios sin guardar
  setDirty: inv('set-dirty'),
  confirmUnsaved: inv('confirm-unsaved'),   // 'save' | 'discard' | 'cancel'
  closeNow: inv('close-now'),
  onSaveAndClose: on('save-and-close'),
  // abrir desde fuera
  startupFile: inv('startup-file'),
  onOpenRequest: on('open-request'),
  // actualizaciones
  updateCheck: inv('update-check'),
  updateDownload: inv('update-download'),
  updateInstall: inv('update-install'),
  onUpdate: on('update-status')
});
