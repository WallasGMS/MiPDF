// OCR sin conexión (tesseract.js 7, WebAssembly) en el proceso principal.
// tesseract.js lanza su propio hilo (worker_threads); este módulo solo se carga la primera vez que se usa el OCR.
// Todo es local: el wasm viene de tesseract.js-core y los datos de idioma (español e inglés) de lib/ocr/lang. Nunca hay red.
const path = require('path');

const IDIOMAS = new Set(['spa', 'eng', 'spa+eng']);
const MAX_IMG = 120 * 1024 * 1024;          // una página a 300 ppp pesa unos MB; esto es solo un tope de cordura
let TIEMPO_PAGINA = 180000;               // una página que tarda más de 3 minutos se da por perdida
const sinAsar = p => p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);   // un Worker no lee de dentro del .asar

let T = null, w = null, idioma = '', cola = Promise.resolve(), gen = 0, emitir = () => {}, soltar = null;

// Ojo al empaquetar (package.json, build.files): tesseract.js 7 llama a getCore con un booleano en vez del OEM y acaba cargando siempre
// el núcleo completo (tesseract-core*.js/.wasm), no el «-lstm». Por eso se empaquetan esos tres y no los -lstm. Si una versión futura lo arregla, hay que invertirlo.
function lib() {
  if (T) return T;
  T = require('tesseract.js');
  return T;
}

// Parte síncrona de la cancelación: invalida lo que esté en curso y entrega el worker viejo. Así el número de generación cambia
// AHORA, y una cancelación que llegue mientras se espera a terminar el worker anterior no se pierde.
function invalidar() {
  gen++;
  if (soltar) soltar({ error: 'cancelado', cancelado: true });   // la página que esperaba respuesta se libera ya
  const x = w; w = null; idioma = '';
  return x;
}
async function matar() {
  const x = invalidar();
  if (x) { try { await x.terminate(); } catch {} }
}

// Idioma pedido -> worker listo. Reutiliza el actual si es el mismo.
async function preparar(langs) {
  if (!IDIOMAS.has(langs)) return { error: 'Idioma no válido.' };
  if (w && idioma === langs) return { ok: true };
  const viejo = invalidar(), mi = gen;
  if (viejo) { try { await viejo.terminate(); } catch {} }
  if (mi !== gen) return { error: 'cancelado', cancelado: true };
  try {
    const t = lib();
    const nuevo = await t.createWorker(langs.split('+'), t.OEM ? t.OEM.LSTM_ONLY : 1, {
      workerPath: sinAsar(path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'src', 'worker-script', 'node', 'index.js')),
      langPath: sinAsar(path.join(__dirname, 'lib', 'ocr', 'lang')),    // carpeta local: nunca descarga
      cacheMethod: 'none',                                              // lee directo de la app; no escribe nada en disco
      gzip: true,
      logger: m => { if (m && m.status === 'recognizing text') emitir({ p: m.progress }); },
      errorHandler: () => {}
    });
    if (mi !== gen) { try { await nuevo.terminate(); } catch {} return { error: 'cancelado', cancelado: true }; }
    w = nuevo; idioma = langs;
    return { ok: true };
  } catch (e) {
    return { error: 'No se pudo iniciar el reconocimiento de texto: ' + limpiar(e) };
  }
}
const limpiar = e => String(e && e.message || e).replace(/[A-Za-z]:\\[^\s'"]*/g, '«ruta»').slice(0, 200);   // sin rutas del sistema en los mensajes

// Imagen (PNG) -> líneas con palabras y cajas en píxeles de la imagen.
function reconocer(img) {
  const tarea = cola.then(async () => {
    if (!w) return { error: 'El reconocimiento no está iniciado.' };
    if (!img || !(img.byteLength > 0) || img.byteLength > MAX_IMG) return { error: 'Imagen no válida.' };
    const mi = gen, actual = w;
    let tm;
    const limite = new Promise(res => {
      soltar = res;
      tm = setTimeout(() => { soltar = null; matar(); res({ error: 'Esta página tardó más de 3 minutos y se saltó.', timeout: true }); }, TIEMPO_PAGINA);
    });
    const trabajo = actual.recognize(img, {}, { blocks: true }).then(r => {
      if (mi !== gen) return { error: 'cancelado', cancelado: true };
      const lineas = [];
      for (const b of (r.data.blocks || [])) for (const p of (b.paragraphs || [])) for (const l of (p.lines || [])) {
        const ws = (l.words || []).filter(x => x.text && x.text.trim()).map(x => ({ t: x.text, x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1, c: Math.round(x.confidence) }));
        if (ws.length) lineas.push({ words: ws, bl: l.baseline ? { x0: l.baseline.x0, y0: l.baseline.y0, x1: l.baseline.x1, y1: l.baseline.y1, ok: l.baseline.has_baseline !== false } : null });
      }
      return { lineas, conf: Math.round(r.data.confidence || 0) };
    }, e => mi !== gen ? { error: 'cancelado', cancelado: true } : { error: 'No se pudo reconocer la página: ' + limpiar(e) });
    try { return await Promise.race([trabajo, limite]); } finally { clearTimeout(tm); soltar = null; }
  });
  cola = tarea.catch(() => {});
  return tarea;
}

function registrar(ipcMain, enviar) {
  emitir = d => enviar('ocr-progress', d);
  ipcMain.handle('ocr-init', (_e, langs) => preparar(String(langs)));
  ipcMain.handle('ocr-page', (_e, img) => reconocer(img));
  ipcMain.handle('ocr-cancel', async () => { await matar(); return true; });   // termina el hilo de verdad, también a mitad de página
  ipcMain.handle('ocr-end', async () => { await matar(); return true; });      // libera la memoria del wasm
}
module.exports = { registrar, matar, preparar, reconocer, _tiempo: ms => { TIEMPO_PAGINA = ms; } };   // _tiempo: solo para pruebas
