const { app, BrowserWindow, ipcMain, dialog, Menu, shell, nativeTheme, clipboard, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const crypto = require('crypto');
const { registrar: registrarOffice, rutasHtml } = require('./office-main');

let win;
let docPath = null;      // ruta del PDF abierto (null = sin ruta: Ctrl+S pedirá "Guardar como")
let dirty = false, docName = 'documento.pdf';
let force = false;       // true = cerrar sin preguntar (descartó cambios o se está instalando una actualización)
let asking = false;
let pendingOpen = null;  // PDF pedido por la línea de comandos antes de que la ventana esté lista

const send = (c, ...a) => win && !win.isDestroyed() && win.webContents.send(c, ...a);
const pdfFilter = [{ name: 'Documentos PDF', extensions: ['pdf'] }, { name: 'Todos los archivos', extensions: ['*'] }];
const IMG_EXT = ['png', 'jpg', 'jpeg'];
const tipoImg = b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 ? 'png' : b[0] === 0xFF && b[1] === 0xD8 ? 'jpg' : null;   // por los primeros bytes, no por la extensión
const abrirFiltros = [{ name: 'PDF e imágenes', extensions: ['pdf', ...IMG_EXT] }, { name: 'Documentos PDF', extensions: ['pdf'] }, { name: 'Imágenes (PNG, JPG)', extensions: IMG_EXT }, { name: 'Todos los archivos', extensions: ['*'] }];

// --- recientes (máx. 8) en userData/recientes.json ---
const recFile = () => path.join(app.getPath('userData'), 'recientes.json');
function leerRec() {
  try { const a = JSON.parse(fs.readFileSync(recFile(), 'utf8')); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 8) : []; }
  catch { return []; }
}
function guardarRec(a) {
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(recFile(), JSON.stringify(a)); } catch {}
}
const mismo = (a, b) => a.toLowerCase() === b.toLowerCase();   // Windows no distingue mayúsculas
const addRec = p => guardarRec([p, ...leerRec().filter(x => !mismo(x, p))].slice(0, 8));
const quitarRec = p => guardarRec(leerRec().filter(x => !mismo(x, p)));

// primer argumento que sea un .pdf existente (sirve con "electron . x.pdf" y con la app instalada)
function pdfDeArgv(argv, cwd) {
  for (const a of argv.slice(1)) {
    if (a.startsWith('-') || !/\.pdf$/i.test(a)) continue;
    const p = path.resolve(cwd || process.cwd(), a);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// MIPDF_TEST_PANTALLA=2 (solo pruebas, sin empaquetar): la ventana va a una pantalla que no sea la principal y nunca toma el foco;
// los cuadros del sistema no se muestran y no se abre nada fuera de la app
const otraPantalla = !app.isPackaged && process.env.MIPDF_TEST_PANTALLA === '2';
if (otraPantalla) {
  dialog.showMessageBox = () => new Promise(() => {});      // como un aviso que nadie contesta
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  dialog.showSaveDialog = async () => ({ canceled: true });
  shell.openExternal = async () => {};
}
// Con MIPDF_TEST_PANTALLA=2 y una sola pantalla las pruebas caerían encima de quien usa el equipo: mejor no arrancar
function sinSegundaPantalla() {
  if (!otraPantalla || !process.env.MIPDF_TEST_UNA_PANTALLA && require('electron').screen.getAllDisplays().length > 1) return false;
  process.stderr.write('Mi PDF (pruebas): MIPDF_TEST_PANTALLA=2 y no hay segunda pantalla. Conéctala o quita la variable.\n');
  app.exit(2); return true;
}
function sitio(w, h) {
  if (!otraPantalla) return {};
  const { screen } = require('electron'), principal = screen.getPrimaryDisplay();
  const a = (screen.getAllDisplays().find(d => d.id !== principal.id) || principal).workArea;
  return { x: a.x + Math.max(0, Math.round((a.width - w) / 2)), y: a.y + Math.max(0, Math.round((a.height - h) / 2)), focusable: false };
}

function createWindow() {
  win = new BrowserWindow({
    ...sitio(1320, 840),
    width: 1320, height: 840, minWidth: 900, minHeight: 600,
    title: 'Mi PDF', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    show: false, backgroundColor: temaFondo(),
    // backgroundThrottling: con la ventana tapada o la pantalla bloqueada, Chromium dejaba de dar «cuadros» y pdf.js no acababa de dibujar (exportar, convertir)
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
  });
  win.on('enter-full-screen', () => send('fullscreen-changed', true)); win.on('leave-full-screen', () => send('fullscreen-changed', false));
  const mostrar = () => { if (otraPantalla) win.showInactive(); else win.show(); };
  win.once('ready-to-show', mostrar);          // sin ventana en blanco: se muestra cuando ya hay algo pintado
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) mostrar(); }, 4000).unref();
  // en pruebas la ventana nunca tiene el foco: se le hace creer a la página que sí
  if (otraPantalla) try { win.webContents.debugger.attach(); win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {}); } catch {}
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));      // nada abre ventanas nuevas
  win.webContents.on('will-navigate', e => e.preventDefault());           // ni sale de index.html (p. ej. al soltar un archivo fuera de la zona)
  win.webContents.setVisualZoomLevelLimits(1, 1);   // el zoom lo maneja la app, no el navegador
  win.loadFile('index.html');
  win.on('close', e => {
    if (force || !dirty) return;
    e.preventDefault();
    if (asking) return;
    asking = true;
    askUnsaved(docName).then(r => {
      asking = false;
      if (r === 'save') send('save-and-close');
      else if (r === 'discard') { force = true; win.close(); }
    });
  });
}

function askUnsaved(name) {
  return dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Guardar', 'No guardar', 'Cancelar'], defaultId: 0, cancelId: 2, noLink: true, title: 'Mi PDF',
    message: `¿Quieres guardar los cambios de «${name}»?`, detail: 'Si no los guardas, se perderán.'
  }).then(r => ['save', 'discard', 'cancel'][r.response]);
}

// Chromium resuelve por su cuenta los nombres de <link rel="dns-prefetch"> (y de los enlaces) sin pasar por webRequest ni por el proxy: con una
// página hostil en «HTML a PDF» eso sería una fuga. Este ajuste de Blink lo apaga (--dns-prefetch-disable no sirve).
app.commandLine.appendSwitch('blink-settings', 'dnsPrefetchingEnabled=false');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv, cwd) => {
    if (win && !otraPantalla) { if (win.isMinimized()) win.restore(); win.focus(); }
    const p = pdfDeArgv(argv, cwd);
    if (!p) return;
    if (win && !win.webContents.isLoading()) send('open-request', p); else pendingOpen = p;
  });
  app.whenReady().then(() => {
    if (sinSegundaPantalla()) return;
    Menu.setApplicationMenu(null);                  // sin menú: sus atajos (zoom, recargar) chocarían con los de la app
    pendingOpen = pdfDeArgv(process.argv);
    createWindow();
  });
}
app.on('window-all-closed', () => app.quit());

ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('startup-file', () => { const p = pendingOpen; pendingOpen = null; return p; });

// --- abrir ---
const entregadas = new Set();   // rutas que el proceso principal ya dio al renderer (diálogo, lectura): solo esas pueden ser el documento abierto
const leer = p => (entregadas.add(p), { name: path.basename(p), path: p, data: new Uint8Array(fs.readFileSync(p)) });

// {soloPdf} = para unir/añadir: solo PDF. Si elige una imagen, vuelve {imagen:true, data, name} (el renderer la convierte en un PDF nuevo, sin ruta).
ipcMain.handle('open', async (_e, o) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: o && o.soloPdf ? pdfFilter : abrirFiltros });
  if (r.canceled) return null;
  const p = r.filePaths[0], n = path.basename(p);
  try {
    if (IMG_EXT.includes(path.extname(p).slice(1).toLowerCase())) {
      if (fs.statSync(p).size > 40 * 1024 * 1024) return { error: `«${n}» pesa más de 40 MB. Elige una imagen más pequeña.` };
      const data = new Uint8Array(fs.readFileSync(p));
      if (!tipoImg(data)) return { error: `«${n}» no es un PNG ni un JPG válido.` };
      return { imagen: true, name: n, data, type: tipoImg(data) };
    }
    return leer(p);
  } catch { return { error: `No se pudo abrir «${n}». Comprueba que existe y que tienes permiso para leerlo.` }; }
});

ipcMain.handle('read', (_e, p) => {
  const n = path.basename(String(p));
  try {
    if (!/\.pdf$/i.test(p)) throw new Error('no es un PDF');
    return leer(p);
  } catch (e) {
    if (e.code === 'ENOENT') { quitarRec(p); return { error: `No encuentro «${n}». Puede que lo hayan movido o borrado; lo quité de recientes.` }; }
    return { error: `No se pudo abrir «${n}». Comprueba que existe y que tienes permiso para leerlo.` };
  }
});

ipcMain.handle('set-path', (_e, p) => {
  const ok = typeof p === 'string' && /\.pdf$/i.test(p) && (entregadas.has(p) || leerRec().some(r => mismo(r, p)));
  docPath = ok ? p : null;
  if (docPath) addRec(docPath);
  return ok || !p;
});
ipcMain.handle('recents', () => leerRec().map(p => ({ path: p, name: path.basename(p), dir: path.dirname(p) })));
ipcMain.handle('recents-remove', (_e, p) => { quitarRec(String(p)); return true; });
ipcMain.handle('fullscreen', (_e, on) => { if (win && !win.isDestroyed()) win.setFullScreen(typeof on === 'boolean' ? on : !win.isFullScreen()); return win ? win.isFullScreen() : false; });
// el tema elegido se guarda para pintar el fondo de la ventana del color correcto antes de que cargue la página (sin destello)
const temaFile = () => path.join(app.getPath('userData'), 'tema.json');
ipcMain.handle('set-theme', (_e, t) => { if (t !== 'dark' && t !== 'light') return false; try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(temaFile(), JSON.stringify({ t })); } catch {} return true; });
function temaFondo() { let t; try { t = JSON.parse(fs.readFileSync(temaFile(), 'utf8')).t; } catch {} if (t !== 'dark' && t !== 'light') t = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'; return t === 'dark' ? '#101318' : '#E4E7EC'; }

// --- guardar ---
function escribir(p, data) {
  if (!/\.pdf$/i.test(p)) return { error: 'Solo se pueden guardar archivos con extensión .pdf. Cambia el nombre y vuelve a guardar.' };                        // escribe a un temporal y lo renombra: un fallo no deja el PDF a medias
  const tmp = p + '.mipdf-tmp';
  try {
    fs.writeFileSync(tmp, Buffer.from(data));
    fs.renameSync(tmp, p);
    return { name: path.basename(p) };
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    return { error: `No se pudo guardar en «${path.basename(p)}». Cierra el archivo si está abierto en otro programa o usa «Guardar como».` };
  }
}
async function guardarComo(data, name) {
  const r = await dialog.showSaveDialog(win, { defaultPath: docPath || name, filters: pdfFilter });
  if (r.canceled) return null;
  const dest = /\.pdf$/i.test(r.filePath) ? r.filePath : r.filePath + '.pdf';
  const res = escribir(dest, data);
  if (!res.error) { docPath = dest; entregadas.add(dest); addRec(dest); }
  return res;
}
ipcMain.handle('save-doc', (_e, data, name) => docPath ? escribir(docPath, data) : guardarComo(data, name));
ipcMain.handle('save-doc-as', (_e, data, name) => guardarComo(data, name));

ipcMain.handle('save', async (_e, data, name) => {  // copia suelta (extraer): no cambia el documento abierto
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: pdfFilter });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return path.basename(r.filePath);
});

ipcMain.handle('save-many', async (_e, files) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Elige la carpeta donde guardar' });
  if (r.canceled) return 0;
  let n = 0;
  for (const f of files) {
    const nombre = path.basename(String(f.name));          // solo el nombre: nada de rutas ni ".."
    if (!/\.pdf$/i.test(nombre)) continue;
    fs.writeFileSync(path.join(r.filePaths[0], nombre), Buffer.from(f.data)); n++;
  }
  return n;
});

ipcMain.handle('save-text', async (_e, text, name) => {   // texto reconocido por el OCR -> .txt (UTF-8)
  const r = await dialog.showSaveDialog(win, { defaultPath: path.basename(String(name || 'texto.txt')), filters: [{ name: 'Texto', extensions: ['txt'] }] });
  if (r.canceled) return null;
  const dest = /\.txt$/i.test(r.filePath) ? r.filePath : r.filePath + '.txt';
  try { fs.writeFileSync(dest, String(text), 'utf8'); return { name: path.basename(dest) }; }
  catch { return { error: `No se pudo guardar en «${path.basename(dest)}».` }; }
});

// --- imágenes para insertar ---
ipcMain.handle('open-image', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg'] }] });
  if (r.canceled) return null;
  const p = r.filePaths[0], ext = path.extname(p).slice(1).toLowerCase();
  if (!['png', 'jpg', 'jpeg'].includes(ext)) return { error: 'Elige una imagen PNG o JPG.' };
  try {
    if (fs.statSync(p).size > 40 * 1024 * 1024) return { error: 'La imagen pesa más de 40 MB. Elige una más pequeña.' };
    return { name: path.basename(p), type: ext === 'png' ? 'png' : 'jpg', data: new Uint8Array(fs.readFileSync(p)) };
  } catch { return { error: `No se pudo leer «${path.basename(p)}».` }; }
});

ipcMain.handle('open-images', async () => {            // varias imágenes a la vez; las que no sirven se cuentan en errors
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg'] }] });
  if (r.canceled) return null;
  const files = [], errors = [];
  for (const p of r.filePaths) {
    const n = path.basename(p);
    try {
      if (!['png', 'jpg', 'jpeg'].includes(path.extname(p).slice(1).toLowerCase())) { errors.push(`«${n}» no es PNG ni JPG`); continue; }
      if (fs.statSync(p).size > 40 * 1024 * 1024) { errors.push(`«${n}» pesa más de 40 MB`); continue; }
      const data = new Uint8Array(fs.readFileSync(p)), type = tipoImg(data);
      if (!type) { errors.push(`«${n}» no es un PNG ni un JPG válido`); continue; }
      files.push({ name: n, type, data });
    } catch { errors.push(`«${n}» no se pudo leer`); }
  }
  return { files, errors };
});

// --- abrir varios archivos (T0): {filtro:'pdf'|'imagen'|'office'|'html', multi} -> {files:[{id, name, data}], errors:[texto]} | null si cancela ---
// Nunca devuelve rutas: id es opaco. Los primeros bytes han de coincidir con el tipo y el tamaño tiene tope.
const MB = 1024 * 1024;
const FILTROS_ABRIR = {
  pdf: { filtros: [{ name: 'Documentos PDF', extensions: ['pdf'] }], max: 200 * MB, que: 'un PDF',
    ok: d => { const h = Buffer.from(d.subarray(0, 1024)).toString('latin1'); return h.includes('%PDF-'); } },     // como Acrobat y pdf.js: la cabecera puede ir en los primeros 1024 bytes
  imagen: { filtros: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'heic', 'heif', 'tif', 'tiff'] }], max: 40 * MB, que: 'una imagen válida',
    ok: d => !!tipoImg(d) || (d.length > 12 && d.subarray(0, 4).toString() === 'RIFF' && d.subarray(8, 12).toString() === 'WEBP') || (d[0] === 0x42 && d[1] === 0x4D) || d.subarray(0, 4).toString() === 'GIF8' },
  office: { filtros: [{ name: 'Word y Excel', extensions: ['docx', 'xlsx'] }], max: 100 * MB, que: 'un documento de Office moderno (.docx o .xlsx)',
    ok: d => d.length > 4 && d[0] === 0x50 && d[1] === 0x4B && d[2] === 3 && d[3] === 4 },
  html: { filtros: [{ name: 'Páginas web', extensions: ['html', 'htm'] }], max: 20 * MB, que: 'una página HTML',
    ok: d => Buffer.from(d.subarray(0, 4096)).toString('latin1').includes('<') && !Buffer.from(d.subarray(0, 4)).toString('latin1').startsWith('%PDF'), ruta: true },
  // Word, Excel y HTML a PDF (T10): según la extensión. .doc y .xls antiguos pasan (cabecera OLE) para poder decir «guárdalo como .docx/.xlsx».
  convertibles: { filtros: [{ name: 'Word, Excel y páginas web', extensions: ['docx', 'xlsx', 'html', 'htm', 'doc', 'xls'] }], max: 100 * MB, que: 'un .docx, .xlsx, .html, .doc o .xls', ruta: true,
    ok: (d, n) => { const zip = d.length > 4 && d[0] === 0x50 && d[1] === 0x4B && d[2] === 3 && d[3] === 4, ole = d.length > 8 && d[0] === 0xD0 && d[1] === 0xCF && d[2] === 0x11 && d[3] === 0xE0;   // con contraseña, un .docx es OLE
      return /\.(docx|xlsx)$/i.test(n) ? zip || ole : /\.(doc|xls)$/i.test(n) ? ole : /\.html?$/i.test(n) && Buffer.from(d.subarray(0, 4096)).toString('latin1').includes('<'); } }
};
let idArchivo = 0;
const MAX_TOTAL = 1024 * MB;                               // tope de todo lo que devuelve una llamada
async function leerVarios(rutas, def) {
  const files = [], errors = []; let total = 0;
  for (const p of rutas) {
    const n = path.basename(p);
    try {
      const st = await fs.promises.stat(p);
      if (!st.isFile()) { errors.push(`«${n}» no es un archivo`); continue; }
      if (st.size > def.max) { errors.push(`«${n}» pesa más de ${Math.round(def.max / MB)} MB`); continue; }
      if (total + st.size > MAX_TOTAL) { errors.push('Son demasiados datos de una vez: elige menos archivos.'); break; }
      const data = new Uint8Array(await fs.promises.readFile(p));
      total += data.length;
      if (!data.length || !def.ok(Buffer.from(data.buffer, data.byteOffset, data.length), n)) { errors.push(def.que === 'una imagen válida' && /\.(heic|heif|tiff?)$/i.test(n) ? `«${n}» es HEIC o TIFF y no lo puedo leer: conviértela a JPG primero` : `«${n}» no es ${def.que}`); continue; }
      const id = 'f' + (++idArchivo); if (def.ruta && /\.html?$/i.test(n)) rutasHtml.set(id, p);    // el renderer solo conoce el id; la conversión de HTML necesita la carpeta para sus imágenes locales
      files.push({ id, name: n, data });
    } catch { errors.push(`«${n}» no se pudo leer`); }
  }
  return { files, errors };
}
registrarOffice();
ipcMain.handle('open-files', async (_e, o) => {
  const def = o && typeof o.filtro === 'string' && Object.hasOwn(FILTROS_ABRIR, o.filtro) ? FILTROS_ABRIR[o.filtro] : null;
  if (!def) return { files: [], errors: ['Tipo de archivo no permitido.'] };
  const prueba = process.env.MIPDF_TEST_OPEN_FILES && !app.isPackaged ? process.env.MIPDF_TEST_OPEN_FILES : null;   // solo en desarrollo (pruebas): evita el diálogo
  if (prueba) return leerVarios(prueba.split(';').filter(Boolean), def);
  const r = await dialog.showOpenDialog(win, { properties: o.multi ? ['openFile', 'multiSelections'] : ['openFile'], filters: [...def.filtros, { name: 'Todos los archivos', extensions: ['*'] }] });
  if (r.canceled) return null;
  return leerVarios(r.filePaths.slice(0, 200), def);
});

ipcMain.handle('save-images', async (_e, files) => {   // como save-many, pero solo .png
  if (!Array.isArray(files) || !files.length) return 0;
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Elige la carpeta donde guardar las imágenes' });
  if (r.canceled) return 0;
  let n = 0;
  for (const f of files) {
    const nombre = path.basename(String(f && f.name));
    if (!/\.png$/i.test(nombre) || !f.data) continue;
    fs.writeFileSync(path.join(r.filePaths[0], nombre), Buffer.from(f.data)); n++;
  }
  return n;
});

// --- extraer imágenes, zonas y páginas sin texto ---
// El renderer NO manda rutas ni nombres: manda {tipo, pagina, n, ext, data} y los nombres los genera este proceso
// (pagina-3-imagen-2.jpg, pagina-3-zona-1.png, pagina-3-sin-texto.png). El contenido se comprueba por sus primeros bytes: .png ha de ser PNG y .jpg, JPEG.
const entero = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
const MAX_GEN = 1.5 * 1024 * 1024 * 1024;
// Guardado genérico (T0): {sufijo, ext, n?, pagina?, data}. El nombre es <base del documento>-<sufijo>[-p<pagina>][-<n>].<ext>; el renderer solo elige de listas blancas.
const SUFIJOS = new Set(['dividido', 'parte', 'extracto', 'pagina', 'pares', 'impares', 'comprimido', 'reparado', 'pdfa', 'convertido', 'imagen', 'texto', 'resumen']);
const EXT_GEN = new Set(['pdf', 'jpg', 'png', 'docx', 'xlsx', 'pptx', 'md', 'txt']);
const baseLimpia = (s, ext) => {                                    // nombre del documento abierto, sin extensión, sin caracteres prohibidos en Windows y con 80 como máximo
  let b = String(s || '').replace(ext || /\.pdf$/i, '').replace(/[<>:"\/\\|?*\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^\.+/, '').replace(/[. ]+$/, '').trim().slice(0, 80).replace(/[. ]+$/, '');
  if (!b || /^(con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3]|conin\$|conout\$)(\.|$)/i.test(b)) b = 'documento';   // Windows reserva el nombre aunque lleve «.algo» detrás
  return b;
};
const baseDoc = () => baseLimpia(docName);
const bytesOk = (ext, d) => {                              // los primeros bytes han de coincidir con el tipo
  if (!(d instanceof Uint8Array) || !d.length) return false;
  if (ext === 'pdf') return d.length > 5 && d[0] === 0x25 && d[1] === 0x50 && d[2] === 0x44 && d[3] === 0x46 && d[4] === 0x2D;
  if (ext === 'docx' || ext === 'xlsx' || ext === 'pptx') return d.length > 4 && d[0] === 0x50 && d[1] === 0x4B && d[2] === 3 && d[3] === 4;
  if (ext === 'jpg' || ext === 'png') return tipoImg(d) === ext;
  try { new TextDecoder('utf-8', { fatal: true }).decode(d); return true; } catch { return false; }   // md, txt
};
function nombreSuf(f, conDatos) {
  if (!f || !SUFIJOS.has(f.sufijo) || !EXT_GEN.has(f.ext)) return null;
  if (f.n !== undefined && !entero(f.n, 1e6)) return null;
  if (f.pagina !== undefined && !entero(f.pagina, 1e6)) return null;
  if (conDatos && !bytesOk(f.ext, f.data)) return null;
  return `${baseDoc()}-${f.sufijo}${f.pagina ? '-p' + f.pagina : ''}${f.n ? '-' + f.n : ''}.${f.ext}`;
}
const FILTROS_GEN = { pdf: 'Documento PDF', jpg: 'Imagen JPEG', png: 'Imagen PNG', docx: 'Documento Word', xlsx: 'Hoja de Excel', pptx: 'Presentación', md: 'Markdown', txt: 'Texto' };
const tmpDe = dir => path.join(dir, '.' + crypto.randomUUID() + '.mipdf-tmp');
function escribirSeguro(dest, data) {                      // temporal único + renombrar: un fallo no deja un archivo a medias
  const tmp = tmpDe(path.dirname(dest));
  try { fs.writeFileSync(tmp, Buffer.from(data), { flag: 'wx' }); fs.renameSync(tmp, dest); } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}
function escribirNuevo(dir, nombre, data) {                // nunca pisa: si el nombre apareció mientras tanto, se recalcula
  const tmp = tmpDe(dir);
  try {
    fs.writeFileSync(tmp, Buffer.from(data), { flag: 'wx' });
    for (let k = 0; k < 50; k++) { const l = libre(dir, nombre), dest = path.join(dir, l); if (fs.existsSync(dest)) continue; fs.renameSync(tmp, dest); return l; }
    throw new Error('sin nombre libre');
  } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}
function nombreGen(f) {
  if (f && f.tipo === 'propio') {                          // nombre dado por el renderer (solo el texto: aquí se limpia); lo usan «imágenes a PDF» y «PDF a imágenes»
    if (!(f.ext === 'pdf' || f.ext === 'jpg' || f.ext === 'png') || typeof f.base !== 'string') return null;
    if (f.data !== undefined && !bytesOk(f.ext, f.data)) return null;
    return baseLimpia(f.base, /\.[a-z0-9]{1,5}$/i) + '.' + f.ext;
  }
  if (f && f.sufijo !== undefined) return nombreSuf(f, true);
  if (!f || !entero(f.pagina, 1e6) || !entero(f.n, 1e6) || !(f.ext === 'png' || f.ext === 'jpg')) return null;
  const d = f.data instanceof Uint8Array ? f.data : null;
  if (!d || !d.length || tipoImg(d) !== f.ext) return null;
  if (f.tipo === 'imagen') return `pagina-${f.pagina}-imagen-${f.n}.${f.ext}`;
  if (f.ext !== 'png') return null;
  if (f.tipo === 'zona') return `pagina-${f.pagina}-zona-${f.n}.png`;
  if (f.tipo === 'sin-texto') return `pagina-${f.pagina}-sin-texto.png`;
  return null;
}
const libre = (dir, nombre) => {                          // nunca pisa un archivo que ya existe: añade (2), (3)...
  const e = path.extname(nombre), b = nombre.slice(0, -e.length);
  for (let k = 1; ; k++) { const n = k === 1 ? nombre : `${b} (${k})${e}`; if (!fs.existsSync(path.join(dir, n))) return n; }
};
// Guardado en tandas: 1) save-gen-ini(cuántos) pide la carpeta (o el nombre, si es una sola imagen) UNA vez; 2) save-gen-lote(items) escribe cada tanda (el renderer
// no acumula gigas en un solo mensaje); 3) save-gen-fin cierra la sesión. El destino solo vive en este proceso: el renderer nunca ve ni manda rutas.
let genSes = null;
ipcMain.handle('save-gen-ini', async (_e, cuantos, muestra) => {
  genSes = null;
  if (!entero(cuantos, 5000)) return { error: 'No hay nada que guardar.' };
  let dir = process.env.MIPDF_TEST_SAVE_DIR && !app.isPackaged ? process.env.MIPDF_TEST_SAVE_DIR : null, uno = null;   // la variable solo vale en desarrollo (pruebas)
  try {
    if (!dir && cuantos === 1) {
      const nuevo = muestra && (muestra.sufijo !== undefined || muestra.tipo === 'propio' && muestra.ext === 'pdf');
      const r = nuevo
        ? await dialog.showSaveDialog(win, { title: 'Guardar', defaultPath: (muestra.tipo === 'propio' ? nombreGen(muestra) : nombreSuf(muestra, false)) || 'documento.pdf', filters: [{ name: FILTROS_GEN[muestra.ext] || 'Archivo', extensions: [muestra.ext] }] })
        : await dialog.showSaveDialog(win, { title: 'Guardar imagen', defaultPath: (muestra && nombreGen({ ...muestra, data: muestra.ext === 'jpg' ? Uint8Array.of(0xFF, 0xD8, 0xFF) : Uint8Array.of(0x89, 0x50, 0x4E, 0x47) })) || 'imagen.png', filters: [{ name: 'Imagen PNG o JPEG', extensions: ['png', 'jpg'] }] });
      if (r.canceled || !r.filePath) return { ok: false };
      uno = r.filePath;
    } else if (!dir) {
      const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Elige la carpeta donde guardar' });
      if (r.canceled) return { ok: false };
      dir = r.filePaths[0];
    }
  } catch { return { error: 'No se pudo abrir el selector de carpetas.' }; }
  genSes = { dir, uno, restan: cuantos, bytes: 0 };
  return { ok: true };
});
ipcMain.handle('save-gen-lote', (_e, items) => {
  const s = genSes;
  if (!s) return { error: 'La operación ya terminó. Vuelve a intentarlo.' };
  if (!Array.isArray(items) || !items.length || items.length > s.restan) return { error: 'Uno de los archivos no es válido.' };
  const lista = [];
  for (const f of items) {
    const n = nombreGen(f); if (!n) return { error: 'Uno de los archivos no es válido.' };
    if (f.sub !== undefined && (f.sub !== 'imagenes' || f.tipo !== 'imagen' || s.uno)) return { error: 'Uno de los archivos no es válido.' };   // solo las imágenes de «PDF a Markdown» van a la subcarpeta imagenes
    s.bytes += f.data.length; lista.push([n, f.data, f.sub === 'imagenes']);
  }
  if (s.bytes > MAX_GEN) return { error: 'Es demasiado grande para guardarlo de una vez. Elige menos imágenes.' };
  try {
    const nombres = [];
    if (s.uno) {                                            // una sola imagen: el nombre lo eligió el usuario; la extensión la fija el contenido
      const ext = path.extname(lista[0][0]), cand = s.uno.replace(/\.[^.\\/]*$/, '') + ext, d = path.dirname(cand);
      const destino = cand !== s.uno && fs.existsSync(cand) ? path.join(d, libre(d, path.basename(cand))) : cand;   // si se cambió la extensión, no se pisa un archivo que ya estaba
      escribirSeguro(destino, lista[0][1]); nombres.push(path.basename(destino));
    } else for (const [n, d, sub] of lista) {
      let dir = s.dir; if (sub) { dir = path.join(s.dir, 'imagenes'); fs.mkdirSync(dir, { recursive: true }); }
      nombres.push(escribirNuevo(dir, n, d));
    }
    s.restan -= items.length;
    return { n: nombres.length, nombres, name: nombres[0] };
  } catch (e) { return { error: 'No se pudo guardar: ' + (e.code === 'EACCES' || e.code === 'EPERM' ? 'no tienes permiso para escribir ahí.' : e.code === 'ENOSPC' ? 'no hay espacio en el disco.' : 'revisa la carpeta elegida.') }; }
});
ipcMain.handle('save-gen-fin', () => { genSes = null; return true; });
ipcMain.handle('copy-png', (_e, data) => {
  if (!(data instanceof Uint8Array) || tipoImg(data) !== 'png' || data.length > 200 * 1024 * 1024) return { error: 'Imagen no válida.' };
  const img = nativeImage.createFromBuffer(Buffer.from(data));
  if (img.isEmpty()) return { error: 'No se pudo preparar la imagen para copiarla.' };
  clipboard.writeImage(img); return { ok: true };
});

// --- contraseñas con qpdf (WebAssembly, en un hilo aparte) ---
// El worker y su wasm van desempaquetados (asarUnpack): un Worker no lee de dentro del .asar.
const sinAsar = p => p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
// secretos: contraseñas que nunca deben salir en un mensaje de error (qpdf las repite en su registro)
const sinSecretos = (t, sec) => (sec || []).filter(s => s && String(s).length).reduce((a, s) => a.split(String(s)).join('***'), String(t));
function qpdf(args, files, outs, ms = 60000) {
  return new Promise(res => {
    let w; try { w = new Worker(sinAsar(path.join(__dirname, 'qpdf-worker.js')), { workerData: { args, files, outs } }); }
    catch (e) { return res({ code: -1, log: String(e.message || e), out: {} }); }
    let fin = false; const f = r => { if (!fin) { fin = true; clearTimeout(tm); res(r); } };
    const tm = setTimeout(() => { f({ code: -1, log: 'qpdf tardó más de ' + Math.round(ms / 1000) + ' segundos', out: {}, timeout: true }); w.terminate(); }, ms);   // un PDF enorme o dañado no deja la app esperando para siempre
    w.once('message', f); w.once('error', e => f({ code: -1, log: String(e.message || e), out: {} }));
    w.once('exit', c => f({ code: -1, log: 'qpdf terminó sin respuesta (' + c + ')', out: {} }));
  });
}
const aBuf = o => o ? Buffer.from(o.buffer, o.byteOffset, o.length) : null;
const claveMala = log => /invalid password/i.test(log);
// {data, password} -> {data (sin cifrar), info:{imprimir, copiar, modificar}} | {error:'clave'} | {error:texto}
ipcMain.handle('qpdf-decrypt', async (_e, { data, password }) => {
  const pw = '--password=' + String(password || '');
  const r = await qpdf([pw, '--decrypt', '/in.pdf', '/out.pdf'], { 'in.pdf': data }, ['out.pdf']);
  if (claveMala(r.log)) return { error: 'clave' };
  if (r.timeout) return { error: 'El PDF tardó demasiado en procesarse (más de 60 s). Prueba con un archivo más pequeño.' };
  if (!r.out['out.pdf'] || (r.code !== 0 && r.code !== 3)) return { error: 'No se pudo quitar la protección del PDF: ' + sinSecretos(r.log.trim().split('\n').pop(), [password]) };
  const s = await qpdf([pw, '--show-encryption', '/in.pdf'], { 'in.pdf': data }, []);
  if (/not encrypted/i.test(s.log)) return { data: aBuf(r.out['out.pdf']), info: null };    // «/Encrypt» sin cifrado real
  const rol = /supplied password is owner password/i.test(s.log) ? 'owner' : /supplied password is user password/i.test(s.log) ? 'user' : '';
  const um = /^User password = (.*)$/m.exec(s.log);       // qpdf solo la da en cifrados antiguos (RC4/AES-128) y abriendo con la de propietario
  const ok = t => new RegExp(t + ': allowed').test(s.log);
  const info = {
    imprimir: ok('print high resolution') ? 'full' : ok('print low resolution') ? 'low' : 'none',
    copiar: ok('extract for any purpose'),
    modificar: ok('modify anything') ? 'all' : ok('modify annotations') ? 'annotate' : ok('modify forms') ? 'form' : ok('modify document assembly') ? 'assembly' : 'none'
  };
  return { data: aBuf(r.out['out.pdf']), info, rol, abrirOrig: um && um[1].replace(/\r/g, '') ? um[1].replace(/\r/g, '') : undefined };   // vacío = no la sabe (cifrado AES-256)
});
// {data, abrir, owner, info} -> {data cifrado AES-256} | {error}
ipcMain.handle('qpdf-encrypt', async (_e, { data, abrir, owner, info, linearize }) => {
  const i = info || {}, pr = ['none', 'low', 'full'].includes(i.imprimir) ? i.imprimir : 'full', md = ['none', 'assembly', 'form', 'annotate', 'all'].includes(i.modificar) ? i.modificar : 'all';
  // formato con «=»: una contraseña que empieza por «-» o «@» no se confunde con una opción
  const args = ['--encrypt', '--user-password=' + String(abrir || ''), '--owner-password=' + String(owner || abrir || ''), '--bits=256', '--print=' + pr, '--extract=' + (i.copiar === false ? 'n' : 'y'), '--modify=' + md, '--', ...(linearize === true ? ['--linearize'] : []), '/in.pdf', '/out.pdf'];
  const r = await qpdf(args, { 'in.pdf': data }, ['out.pdf']);
  if (r.timeout) return { error: 'El PDF tardó demasiado en procesarse (más de 60 s). Prueba con un archivo más pequeño.' };
  if (!r.out['out.pdf'] || (r.code !== 0 && r.code !== 3)) return { error: 'No se pudo proteger el PDF: ' + sinSecretos(r.log.trim().split('\n').pop(), [abrir, owner]) };
  return { data: aBuf(r.out['out.pdf']) };
});

// {data, linearize} -> {data} | {error}: objetos en flujos y flujos recomprimidos (y linealizado si se pide). El renderer decide si el resultado pesa menos.
const esBytes = d => d instanceof Uint8Array && d.length > 0 && d.length < 1.5 * 1024 * MB;
ipcMain.handle('qpdf-optimize', async (_e, { data, linearize }) => {
  if (!esBytes(data)) return { error: 'Datos no válidos.' };
  const args = ['--object-streams=generate', '--compress-streams=y', '--recompress-flate', '--compression-level=9'];
  if (linearize === true) args.push('--linearize');
  const r = await qpdf([...args, '/in.pdf', '/out.pdf'], { 'in.pdf': data }, ['out.pdf'], 240000);
  if (r.timeout) return { error: 'El PDF tardó demasiado en procesarse (más de 4 minutos).' };
  if (!r.out['out.pdf'] || (r.code !== 0 && r.code !== 3)) return { error: 'No se pudo optimizar el PDF: ' + r.log.trim().split('\n').pop() };
  return { data: aBuf(r.out['out.pdf']) };
});
// {data} -> {data, avisos} | {error}: qpdf reconstruye la tabla de referencias; el código 3 (avisos) también vale
ipcMain.handle('qpdf-repair', async (_e, { data }) => {
  if (!esBytes(data)) return { error: 'Datos no válidos.' };
  const r = await qpdf(['/in.pdf', '/out.pdf'], { 'in.pdf': data }, ['out.pdf'], 120000);
  if (r.timeout) return { error: 'El PDF tardó demasiado en procesarse.' };
  if (!r.out['out.pdf'] || (r.code !== 0 && r.code !== 3)) return { error: r.log.trim().split('\n').pop() || 'qpdf no pudo reconstruir el archivo.' };
  return { data: aBuf(r.out['out.pdf']), avisos: r.log.trim().split('\n').filter(Boolean).slice(0, 8) };
});

// --- OCR (tesseract.js, en su propio hilo; ocr-main.js no carga la librería hasta la primera página) ---
const ocr = require('./ocr-main');
ocr.registrar(ipcMain, send);
app.on('before-quit', () => { ocr.matar(); });

// --- fuentes y librerías empaquetadas (el renderer no puede hacer fetch de file://) ---
const LIB_OK = new Set(['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf']);
ipcMain.handle('lib-bytes', (_e, name) => {
  if (!LIB_OK.has(name)) return { error: 'Recurso no permitido.' };
  try { return { data: fs.readFileSync(path.join(__dirname, 'lib', 'fonts', name)) }; } catch { return { error: 'No se pudo leer la fuente ' + name + '.' }; }
});

// --- enlaces externos: solo http, https y mailto; la confirmación con la URL la pide el renderer antes de llamar ---
ipcMain.handle('open-external', async (_e, url) => {
  let u; try { u = new URL(String(url)); } catch { return { error: 'La dirección del enlace no es válida.' }; }
  if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) return { error: 'Solo se abren enlaces web (http, https) y de correo (mailto).' };
  try { await shell.openExternal(u.href); return { ok: true }; } catch { return { error: 'No se pudo abrir el enlace.' }; }
});

// --- imprimir: el renderer deja las páginas ya rasterizadas en un contenedor solo de impresión y llama aquí ---
// MIPDF_TEST_PRINT_TO=ruta.pdf (solo pruebas): escribe un PDF con printToPDF en vez de abrir el diálogo del sistema.
ipcMain.handle('print', async () => {
  if (!win || win.isDestroyed()) return { error: 'No hay ventana para imprimir.' };
  const wc = win.webContents, aPdf = app.isPackaged ? null : process.env.MIPDF_TEST_PRINT_TO;     // solo en desarrollo: la app instalada no escribe PDF por variable de entorno
  if (aPdf) {
    try { fs.writeFileSync(aPdf, await wc.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } })); return { ok: true }; }
    catch (e) { return { error: String(e.message || e) }; }
  }
  if (otraPantalla) return { ok: false, cancelado: true };
  return new Promise(res => wc.print({ silent: false, printBackground: true }, (ok, why) => res(ok || why === 'cancelled' || why === 'Print job canceled' ? { ok, cancelado: !ok } : { error: 'No se pudo imprimir: ' + why })));
});

// --- cambios sin guardar ---
ipcMain.handle('set-dirty', (_e, d, name) => { dirty = !!d; docName = String(name || 'documento.pdf'); });
ipcMain.handle('confirm-unsaved', (_e, name) => askUnsaved(String(name)));
ipcMain.handle('close-now', () => { force = true; win && win.close(); });

// --- actualizaciones (GitHub Releases) ---
// electron-updater se carga la primera vez que se usa (no en cada arranque).
let au = null;
function updater() {
  if (au) return au;
  const { autoUpdater: autoUpdater } = require('electron-updater'); au = autoUpdater;
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on('checking-for-update', () => send('update-status', { state: 'checking' }));
autoUpdater.on('update-available', i => send('update-status', { state: 'available', version: i.version }));
autoUpdater.on('update-not-available', () => send('update-status', { state: 'none' }));
autoUpdater.on('download-progress', p => send('update-status', { state: 'downloading', percent: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', i => send('update-status', { state: 'ready', version: i.version }));
autoUpdater.on('error', e => send('update-status', { state: 'error', msg: /404|latest\.yml|No published/i.test(String(e)) ? 'Aún no hay versiones publicadas.' : 'No se pudo buscar actualizaciones.' }));
  return au;
}

ipcMain.handle('update-check', (_e, repo) => {
  if (!app.isPackaged) return send('update-status', { state: 'error', msg: 'Solo funciona en la app instalada.' });
  const [owner, name] = String(repo || '').split('/');
  if (owner && name) updater().setFeedURL({ provider: 'github', owner, repo: name });
  updater().checkForUpdates().catch(() => {});
});
ipcMain.handle('update-download', () => updater().downloadUpdate().catch(() => {}));
ipcMain.handle('update-install', () => {
  // El instalador se lanza antes de salir: si queda una ventana viva dice "Mi PDF cannot be closed".
  // Se salta el aviso de cambios (la ventana ya preguntó antes), se destruyen todas las ventanas y luego se instala.
  force = true;
  app.removeAllListeners('window-all-closed');
  BrowserWindow.getAllWindows().forEach(w => w.destroy());
  setImmediate(() => {
    updater().quitAndInstall(true, true);
    setTimeout(() => app.exit(0), 3000).unref();   // por si algo retiene el cierre: que no quede ningún proceso vivo
  });
});
