'use strict';
// Word, Excel y HTML a PDF (T10), proceso principal. Todo en local y SIN red: cada conversión usa una ventana oculta y aislada
// (sandbox, contextIsolation, sin preload, sin Node, sesión propia en memoria) con un proxy muerto (las conexiones que no pasen por el filtro, como
// las preconexiones, no llegan a ningún sitio), la resolución anticipada de nombres apagada en main.js (no la para ni el proxy ni el filtro)
// y un filtro de peticiones: solo pasan data:, blob: y los file:// imprescindibles:
//  - .docx/.xlsx: cvoffice.html y sus scripts (carpeta de la app). El documento llega como datos, no como archivo.
//  - .html: ese archivo y, de su carpeta, solo imágenes, estilos y fuentes. JavaScript desactivado; sin marcos ni otros documentos.
const { BrowserWindow, session, ipcMain, app } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL, fileURLToPath } = require('url');

const MAX_MS = 60000;                                        // tiempo máximo de una conversión
const MAX_DATOS = 100 * 1024 * 1024;
const MAX_DESCOMPRIMIDO = 600 * 1024 * 1024;                 // contra «bombas zip»
const RECURSOS = { image: /\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i, stylesheet: /\.css$/i, font: /\.(woff2?|ttf|otf)$/i };

const dentro = (hijo, padre) => { const r = path.relative(padre, hijo); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
// Carpeta de red (\\servidor\…), también vista como letra de unidad o a través de un enlace: leer de ahí sería usar la red.
const enRed = ruta => { let r = ruta; try { r = fs.realpathSync.native(ruta); } catch {} return /^(\\\\(?!\?\\[a-z]:)|\/\/)/i.test(r); };
// ¿Puede salir esta petición? politica = {raiz, pagina?}. Devuelve {ok, remoto, host}: remoto = a Internet (se avisa de que se bloqueó).
function decidir(url, tipo, pol) {
  let u; try { u = new URL(url); } catch { return { ok: false }; }
  if (u.protocol === 'data:' || u.protocol === 'blob:') return { ok: tipo !== 'subFrame' && tipo !== 'object' };
  if (u.protocol !== 'file:') return { ok: false, remoto: true, host: u.host || u.protocol };
  if (u.host) return { ok: false };                          // \\servidor\recurso: sería red (y mandaría credenciales de Windows)
  let p; try { p = path.normalize(fileURLToPath(u)).toLowerCase(); } catch { return { ok: false }; }
  const raiz = path.normalize(pol.raiz).toLowerCase();
  if (tipo === 'mainFrame') return { ok: p === path.normalize(pol.pagina).toLowerCase() };
  if (!dentro(p, raiz)) return { ok: false };
  if (pol.app) return { ok: tipo === 'script' };
  if (!RECURSOS[tipo] || !RECURSOS[tipo].test(p)) return { ok: false };
  // un enlace o unión dentro de la carpeta puede apuntar fuera: se mira dónde está el archivo de verdad
  let real, base;
  try { real = fs.realpathSync.native(p); base = fs.realpathSync.native(raiz); } catch { return { ok: true }; }     // no existe: fallará al cargarlo
  return { ok: dentro(real.toLowerCase(), base.toLowerCase()) };
}

// Suma de los tamaños descomprimidos que declara el índice del zip (-1 = no es un zip legible: ya lo dirá el conversor).
function tamDescomprimido(b) {
  const d = Buffer.from(b.buffer, b.byteOffset, b.byteLength);
  let i = d.length - 22; while (i >= 0 && i > d.length - 66000 && d.readUInt32LE(i) !== 0x06054b50) i--;
  if (i < 0 || d.readUInt32LE(i) !== 0x06054b50) return -1;
  let n = d.readUInt16LE(i + 10), o = d.readUInt32LE(i + 16), total = 0;
  while (n-- > 0 && o + 46 <= d.length && d.readUInt32LE(o) === 0x02014b50) { total += d.readUInt32LE(o + 24); o += 46 + d.readUInt16LE(o + 28) + d.readUInt16LE(o + 30) + d.readUInt16LE(o + 32); }
  return total;
}

// Ventana oculta y aislada. Devuelve {win, lista (promesa), bloqueos, cerrar()}.
function ventanaAislada(pol) {
  const particion = 'cv-' + crypto.randomUUID();             // sin «persist:»: vive en memoria
  const ses = session.fromPartition(particion, { cache: false });
  const bloqueos = { remotos: new Set(), nRemotos: 0, locales: 0 };
  ses.webRequest.onBeforeRequest((d, cb) => {
    const r = decidir(d.url, d.resourceType, pol);
    if (!r.ok) { if (r.remoto) { bloqueos.nRemotos++; bloqueos.remotos.add(r.host); } else bloqueos.locales++; }
    cb({ cancel: !r.ok });
  });
  ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', e => e.preventDefault());
  const lista = ses.setProxy({ proxyRules: '127.0.0.1:9', proxyBypassRules: '<-loopback>' });   // red de seguridad: lo que no pase por webRequest no llega a ningún sitio
  const w = new BrowserWindow({
    show: false, width: 1000, height: 800, paintWhenInitiallyHidden: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, javascript: !!pol.app, partition: particion,
      spellcheck: false, webviewTag: false, navigateOnDragDrop: false, backgroundThrottling: false }
  });
  const wc = w.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', e => e.preventDefault());
  wc.on('will-redirect', e => e.preventDefault());
  wc.on('will-attach-webview', e => e.preventDefault());
  return { win: w, lista, bloqueos, cerrar: () => { if (!w.isDestroyed()) w.destroy(); } };
}

// Deja en el PDF solo enlaces internos o a http(s)/mailto/tel: Chromium convierte los enlaces relativos en file:///C:/Users/… (ruta del usuario)
// y un documento hostil podría dejar file:, javascript: u otros.
function limpiarEnlaces(doc) {
  const { PDFName, PDFDict, PDFArray, PDFRef } = require('./lib/pdf-lib.min.js');
  // quitarlo de /Annots no basta: el objeto (con la ruta) se seguiría escribiendo en el archivo
  const borrar = x => { if (x instanceof PDFRef) doc.context.delete(x); };
  let quitados = 0;
  for (const pg of doc.getPages()) {
    const an = pg.node.lookupMaybe(PDFName.of('Annots'), PDFArray); if (!an) continue;
    for (let i = an.size() - 1; i >= 0; i--) {
      const a = an.lookupMaybe(i, PDFDict), act = a && a.lookupMaybe(PDFName.of('A'), PDFDict); if (!act) continue;
      const s = String(act.get(PDFName.of('S'))), uri = act.lookup(PDFName.of('URI'));
      if (s === '/GoTo' || (s === '/URI' && uri && /^(https?|mailto|tel):/i.test(uri.decodeText()))) continue;
      borrar(a.get(PDFName.of('A'))); borrar(an.get(i));
      an.remove(i); quitados++;
    }
  }
  return quitados;
}

let actual = null;                                           // conversión en marcha: {abortar(mensaje)}
async function aPdf({ tipo, datos, ruta, opciones }) {
  const html = tipo === 'html';
  const paginaApp = path.join(__dirname, 'cvoffice.html');
  const v = ventanaAislada(html ? { raiz: path.dirname(ruta), pagina: ruta } : { app: true, raiz: __dirname, pagina: paginaApp });
  const wc = v.win.webContents;
  let reloj;
  const corte = new Promise((_, ko) => {
    const fin = (m, extra) => ko(Object.assign(new Error(m), { usuario: true }, extra));
    actual = { abortar: () => fin('Conversión cancelada.', { cancelado: true }) };
    reloj = setTimeout(() => fin('La conversión tardó más de 60 segundos y se detuvo. Prueba con un documento más pequeño o menos hojas.'), MAX_MS);
    wc.on('render-process-gone', () => fin('El documento es demasiado grande o complejo y no se pudo convertir.'));
  });
  const js = c => wc.executeJavaScript(c, true);
  const { PDFDocument } = require('./lib/pdf-lib.min.js');
  const imprime = async margins => PDFDocument.load(await wc.printToPDF({ printBackground: true, preferCSSPageSize: true, pageSize: 'A4', margins }), { updateMetadata: false });
  const trabajo = (async () => {
    await v.lista;
    let avisos = [], doc;
    if (html) {
      await v.win.loadURL(pathToFileURL(ruta).href);
      await new Promise(r => setTimeout(r, 150));
      doc = await imprime({ marginType: 'default' });
    } else {
      await v.win.loadFile(paginaApp);
      const j = JSON.stringify({ d: Buffer.from(datos).toString('base64'), o: opciones });
      const r = await js(`window.cvConvertir(${j}.d, ${j}.o, ${JSON.stringify(tipo)})`);
      if (!r || r.error) throw Object.assign(new Error(r && r.error || 'No se pudo convertir este archivo.'), { usuario: true });
      if (r.hojas) return { hojas: r.hojas };
      avisos = r.avisos;
      // Cada parte (mismo tamaño, márgenes y encabezado) se imprime por separado; así se sabe cuántas páginas ocupa.
      const partes = [];
      for (let i = 0; i < r.partes; i++) { await js(`window.cvCuerpo(${i})`); partes.push(await imprime({ marginType: 'none' })); }
      const total = partes.reduce((s, p) => s + p.getPageCount(), 0);
      let inicio = 1;
      for (let i = 0; i < partes.length; i++) {             // encabezados y pies: una capa por página (con su número), dibujada encima
        const n = partes[i].getPageCount();
        if (await js(`window.cvCapa(${i}, ${n}, ${inicio}, ${total})`)) {
          const capa = await imprime({ marginType: 'none' }), hojas = capa.getPages();
          for (let k = 0; k < Math.min(n, hojas.length); k++) {
            if (!hojas[k].node.Contents()) continue;
            partes[i].getPage(k).drawPage(await partes[i].embedPage(hojas[k]));
          }
        }
        inicio += n;
      }
      doc = partes[0];
      if (partes.length > 1) { doc = await PDFDocument.create(); for (const p of partes) for (const pg of await doc.copyPages(p, p.getPageIndices())) doc.addPage(pg); }
      doc.setTitle('');                                     // si no, el título sería el de la página interna
    }
    limpiarEnlaces(doc);
    doc.setCreator('Mi PDF'); doc.setProducer('Mi PDF');    // sin nombres ni versiones de Chromium o del equipo
    return { pdf: new Uint8Array(await doc.save()), paginas: doc.getPageCount(), avisos };
  })();
  trabajo.catch(() => {});
  try {
    const res = await Promise.race([trabajo, corte]);
    if (res.hojas) return { ok: true, hojas: res.hojas };
    const b = v.bloqueos;
    if (b.nRemotos) res.avisos.push(`Se bloquearon ${b.nRemotos === 1 ? '1 recurso' : b.nRemotos + ' recursos'} de Internet (${[...b.remotos].slice(0, 3).join(', ')}${b.remotos.size > 3 ? '…' : ''}): Mi PDF no usa la red al convertir, así que el PDF no los lleva.`);
    if (b.locales) res.avisos.push(`Se ${b.locales === 1 ? 'ignoró 1 archivo' : 'ignoraron ' + b.locales + ' archivos'} de tu equipo que la página pedía: solo se leen imágenes, estilos y fuentes de su misma carpeta.`);
    return { ok: true, ...res };
  } catch (e) {
    if (e.cancelado) return { cancelado: true };
    return { error: e.usuario ? e.message : 'No se pudo convertir este archivo. Comprueba que se abre bien y vuelve a intentarlo.' };
  } finally { clearTimeout(reloj); actual = null; v.cerrar(); }
}

// Ids de archivos HTML abiertos con «open-files» (main.js los registra): el renderer nunca ve rutas, solo el id.
const rutasHtml = new Map();
let enCurso = false;
function registrar() {
  ipcMain.handle('office-pdf', async (_e, o) => {
    if (!o || typeof o !== 'object' || !['docx', 'xlsx', 'html'].includes(o.tipo)) return { error: 'Tipo de archivo no permitido.' };
    if (enCurso) return { error: 'Ya hay una conversión en marcha. Espera a que acabe.' };
    let ruta = null, datos = null;
    if (o.tipo === 'html') {
      ruta = typeof o.id === 'string' ? rutasHtml.get(o.id) : null;
      if (ruta && enRed(ruta)) return { error: 'La página está en una carpeta de red: cópiala a tu equipo primero.' };
      if (!ruta || !fs.existsSync(ruta)) return { error: 'No encuentro la página. Vuelve a elegirla.' };
    } else {
      datos = o.data instanceof Uint8Array ? o.data : null;
      if (!datos || datos.length < 8 || datos.length > MAX_DATOS) return { error: 'El archivo está vacío o es demasiado grande.' };
      if (datos[0] !== 0x50 || datos[1] !== 0x4B) return { error: 'El archivo no es un .' + o.tipo + ' válido.' };
      if (tamDescomprimido(datos) > MAX_DESCOMPRIMIDO) return { error: 'El archivo es demasiado grande por dentro y no se puede convertir.' };
    }
    const x = o.opciones && typeof o.opciones === 'object' ? o.opciones : {}, op = {};
    if (Array.isArray(x.hojas)) op.hojas = x.hojas.filter(n => Number.isInteger(n) && n >= 0 && n < 5000).slice(0, 5000);
    if (typeof x.ajustar === 'boolean') op.ajustar = x.ajustar;
    if (['auto', 'vertical', 'horizontal'].includes(x.orientacion)) op.orientacion = x.orientacion;
    if (['A4', 'Letter'].includes(x.papel)) op.papel = x.papel;
    if (x.soloHojas === true) op.soloHojas = true;
    op.locale = !app.isPackaged && process.env.MIPDF_TEST_LOCALE || app.getSystemLocale() || 'es-ES';   // fechas y separadores como en el resto de Windows
    enCurso = true;
    try { return await aPdf({ tipo: o.tipo, datos, ruta, opciones: op }); }
    catch { return { error: 'No se pudo preparar la conversión. Cierra Mi PDF y vuelve a intentarlo.' }; }
    finally { enCurso = false; }
  });
  ipcMain.handle('office-cancel', () => { if (actual) actual.abortar(); return true; });
}
module.exports = { registrar, rutasHtml, decidir, enRed, tamDescomprimido, limpiarEnlaces };
