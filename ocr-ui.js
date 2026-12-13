'use strict';
// OCR: diálogo, render a ~300 ppp, envío al proceso principal y capa de texto invisible.
// Se carga la primera vez que se usa (ocrCargar en app.js) y comparte el ámbito global con app.js:
// usa dialogo, editar, pdf, curPage, fuenteTexto, textoPagina, parseRango, campos, aviso, base...
// Todo es local: la imagen de cada página pasa por IPC al hilo de tesseract.js (ver ocr-main.js); no hay red.

const OCR_DPI = 300, OCR_MAX_LADO = 5200, OCR_MAX_PX = 24e6;   // tope de tamaño: una página enorme (planos, A0) se reconoce a menos ppp en vez de agotar la memoria
let ocrFrac = 0, ocrPag = null;                                // avance dentro de la página que se está reconociendo (llega del proceso principal)
api.onOcrProgress(d => { ocrFrac = d && d.p > 0 ? Math.min(1, d.p) : 0; if (ocrPag) ocrPag(); });

// Solo los caracteres que la fuente Noto incluida sabe escribir; el resto del ruido del OCR se descarta.
const ocrLimpia = t => [...String(t).normalize('NFC')].filter(c => c.trim() && SOPORTA.test(c)).join('');

// Líneas del OCR (píxeles de la imagen, y hacia abajo) -> palabras en coordenadas PDF.
// vp = viewport de pdf.js con el que se dibujó la imagen: ya incluye /Rotate y el desplazamiento del MediaBox/CropBox,
// así que convertToPdfPoint da directamente el punto del espacio de usuario de la página.
function ocrPalabras(vp, lineas) {
  const out = [];
  for (const l of lineas) {
    const b = l.bl && l.bl.ok !== false && l.bl.x1 > l.bl.x0 ? l.bl : null;
    const base = (x, def) => b ? b.y0 + (b.y1 - b.y0) * (x - b.x0) / (b.x1 - b.x0) : def;       // la línea base sigue la inclinación del escaneo
    const alt = l.words.map(w => base((w.x0 + w.x1) / 2, w.y1) - w.y0).sort((p, q) => p - q);
    const em = Math.max(4, alt[Math.min(alt.length - 1, Math.floor(alt.length * .8))] / .76);   // la altura de una mayúscula o ascendente es ~0,76 em
    for (const w of l.words) {
      const t = ocrLimpia(w.t); if (!t) continue;
      const [x0, y0] = vp.convertToPdfPoint(w.x0, base(w.x0, w.y1)), [x1, y1] = vp.convertToPdfPoint(w.x1, base(w.x1, w.y1)), ancho = Math.hypot(x1 - x0, y1 - y0);
      if (!(ancho > 0)) continue;
      const ux = (x1 - x0) / ancho, uy = (y1 - y0) / ancho;
      out.push({t, size: em / vp.scale, w: ancho, m: [ux, uy, -uy, ux, x0, y0]});
    }
  }
  return out;
}

// Escribe en cada página una capa de texto INVISIBLE (modo de render 3), palabra por palabra, con Noto Sans incrustada (subconjunto) y estirada a la caja de cada palabra.
// Cada palabra lleva un espacio detrás: así la búsqueda y el copiado ven «hola mundo» y no «holamundo».
async function ocrAplicar(d, paginas) {
  const font = await fuenteTexto(d, paginas.map(p => p.pal.map(w => w.t + ' ').join('')).join(''), false, true);
  const {pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, setTextMatrix, setTextRenderingMode, TextRenderingMode, showText, PDFOperator, PDFOperatorNames} = PDFLib;
  const tz = v => PDFOperator.of(PDFOperatorNames.SetTextHorizontalScaling, [PDFNumber.of(v)]);   // pdf-lib no trae función para Tz (ancho horizontal en %)
  for (const {i, pal} of paginas) {
    const pg = d.getPage(i); pg.setFont(font);
    const ops = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)];
    for (const w of pal) {
      const nat = font.widthOfTextAtSize(w.t, w.size); if (!(nat > 0)) continue;
      ops.push(setFontAndSize(pg.fontKey, w.size), tz(Math.min(2000, Math.max(5, w.w / nat * 100))), setTextMatrix(...w.m), showText(font.encodeText(w.t + ' ')));
    }
    ops.push(endText(), popGraphicsState());
    pg.pushOperators(...ops);
  }
}

const OCR_IDIOMAS = [['spa', 'Español'], ['eng', 'Inglés'], ['spa+eng', 'Español e inglés']];
let ocrTextos = new Map();                                      // página (0..) -> texto reconocido, para copiar o guardar

function ocrDialogo() {
  if (!pdf) return;
  const n = pdf.numPages; let abortar = false, hecho = false, aplicando = false;
  ocrAbierto = true;                                              // mientras el diálogo esté abierto, abrir otro PDF se deja en cola (ver ocrEspera)
  DT.addEventListener('close', () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; if (f) setTimeout(f, 0); }, {once: true});
  const ui = (id, fn) => { const e = $(id); if (e) fn(e); };     // el diálogo pudo cerrarse (Esc sin gesto previo): sin elemento no hay nada que pintar
  const lang0 = OCR_IDIOMAS.some(x => x[0] === cfg.ocrLang) ? cfg.ocrLang : 'spa';
  dialogo({titulo: 'Reconocer texto (OCR)', verbo: 'Reconocer texto', ancho: 460,
    cancelar: () => { if (aplicando) { toast('Añadiendo el texto al PDF… un momento.'); return; } abortar = true; api.ocrCancel(); },       // termina el hilo del OCR de verdad, también a mitad de página
    cuerpo: box => {
      const f = campos(box, `<fieldset class="fs" id="oc-opt">
        <label class="fld"><span>Idioma del texto</span><select id="oc-l">${OCR_IDIOMAS.map(([v, t]) => `<option value="${v}"${v === lang0 ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <fieldset class="fs"><legend>Páginas</legend>
          <label class="rad"><input type="radio" name="oc" value="act"${n === 1 ? ' checked' : ''}>Solo la página ${curPage + 1}</label>
          <label class="rad"><input type="radio" name="oc" value="all"${n === 1 ? '' : ' checked'}>Todas (${n})</label>
          <label class="rad"><input type="radio" name="oc" value="rng">Rango <input type="text" id="oc-r" placeholder="1-3, 5" aria-label="Rango de páginas, por ejemplo 1-3, 5" autocomplete="off" spellcheck="false"></label>
        </fieldset>
        <label class="rad"><input type="checkbox" id="oc-skip" checked>Omitir las páginas que ya tienen texto</label>
        <p class="note">Se hace en tu computadora, sin conexión. Cada página tarda unos segundos. El texto queda invisible sobre la imagen, no cambia cómo se ve el PDF y se puede deshacer con Ctrl+Z.</p>
      </fieldset>
      <div class="ocrp" id="oc-p" hidden><progress id="oc-bar" max="1000" value="0" aria-label="Progreso del reconocimiento"></progress><small id="oc-st" aria-live="polite"></small></div>
      <div class="ocrr" id="oc-res" hidden><div class="acts"><button type="button" class="btn" id="oc-copy">Copiar texto reconocido</button><button type="button" class="btn" id="oc-txt">Guardar como .txt</button></div></div>`);
      $('oc-r').oninput = () => { document.querySelector('input[name=oc][value=rng]').checked = true; };
      $('oc-copy').onclick = ocrCopiar; $('oc-txt').onclick = ocrGuardarTxt;
    },
    ok: async () => {
      if (hecho) return;
      abortar = false;
      const m = document.querySelector('input[name=oc]:checked').value;
      const idx = m === 'all' ? [...Array(n).keys()] : m === 'act' ? [curPage] : parseRango($('oc-r').value, n);
      if (!idx) return `Escribe páginas entre 1 y ${n}, por ejemplo 1-3, 5.`;
      if (red.length) return 'Tienes zonas marcadas en «Ocultar». Aplica la redacción o quita las marcas antes de reconocer texto.';
      if (!await aplicarTodo()) return false;                     // trazos y campos pendientes quedan escritos antes
      const lang = $('oc-l').value; cfg.ocrLang = lang; saveCfg();
      const doc0 = pdf, bytes0 = bytes;                           // el documento sobre el que se trabaja: si cambia a mitad, no se aplica nada
      let lista = idx, omitidas = 0;
      if ($('oc-skip').checked) {
        lista = [];
        for (const i of idx) {                                    // ya tiene texto: mucho texto, o algo de texto sin ser una imagen de página entera
          const car = ocrCaracteres(await textoPagina(doc0, i + 1));
          if (car >= 40 || (car >= 8 && !await ocrEscaneada(doc0, i + 1))) omitidas++; else lista.push(i);
        }
        if (!lista.length) return 'Esas páginas ya tienen texto. Desmarca «Omitir las páginas que ya tienen texto» para reconocerlas igualmente.';
      }
      const barra = $('oc-bar'), est = $('oc-st'), total = lista.length, res = [], textos = new Map(), confs = [];
      let saltadas = 0;
      $('oc-opt').disabled = true; $('oc-p').hidden = false; $('tcancel').focus();
      est.textContent = 'Preparando el reconocimiento…';
      const cv = document.createElement('canvas');
      try {
        const ini = await api.ocrInit(lang);
        if (!abortar && ini.error) return ini.error;
        for (const [k, i] of lista.entries()) {
          if (abortar) break;
          est.textContent = total === 1 ? `Reconociendo la página ${i + 1}…` : `Reconociendo la página ${i + 1} (${k + 1} de ${total})…`;
          ocrFrac = 0; ocrPag = () => { barra.value = Math.round((k + ocrFrac) / total * 1000); }; ocrPag();
          const p = await doc0.getPage(i + 1), b0 = p.getViewport({scale: 1});
          const s = Math.min(OCR_DPI / 72, OCR_MAX_LADO / Math.max(b0.width, b0.height), Math.sqrt(OCR_MAX_PX / (b0.width * b0.height))), vp = p.getViewport({scale: s});
          cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
          await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff', annotationMode: pdfjsLib.AnnotationMode.DISABLE}).promise;   // sin anotaciones: solo lo que hay impreso en la página
          p.cleanup();
          const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) throw new Error('no se pudo preparar la página ' + (i + 1));
          const png = new Uint8Array(await blob.arrayBuffer()); if (abortar) break;
          const r = await api.ocrPage(png);
          if (abortar || r.cancelado) break;
          if (r.timeout) { saltadas++; const re = await api.ocrInit(lang); if (re.error) return re.error; continue; }   // tardó demasiado: se salta y se sigue con las demás
          if (r.error) return r.error;
          const pal = ocrPalabras(vp, r.lineas);
          if (pal.length) { res.push({i, pal}); confs.push(r.conf); }
          textos.set(i, r.lineas.map(l => l.words.map(w => w.t).join(' ')).join('\n'));
          barra.value = Math.round((k + 1) / total * 1000);
          if (k % 4 === 3) await new Promise(r => setTimeout(r));    // deja respirar a la interfaz
        }
      } finally {
        cv.width = cv.height = 0; ocrPag = null;
        await api.ocrEnd().catch(() => {});                          // libera la memoria del wasm
        ui('oc-opt', e => { e.disabled = false; }); ui('oc-p', e => { e.hidden = true; });
      }
      if (abortar) { toast('Reconocimiento cancelado. El PDF no cambió.'); return false; }
      if (!res.length) return saltadas ? 'Ninguna página se pudo reconocer a tiempo.' : 'No se encontró texto en esas páginas. Si están giradas o muy borrosas, rótalas o prueba con otro idioma.';
      if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras se reconocía el texto; no se aplicó nada.';
      est.textContent = 'Añadiendo el texto al PDF…'; ui('oc-p', e => { e.hidden = false; }); barra.removeAttribute('value');
      aplicando = true; ui('tcancel', e => { e.disabled = true; });   // en esta fase ya no se puede cancelar
      const msg = res.length === 1 ? `Texto reconocido en la página ${res[0].i + 1}` : `Texto reconocido en ${res.length} páginas`;
      let ok;
      try { ok = await editar(d => ocrAplicar(d, res), msg, {ligera: res.map(r => r.i)}); }
      finally { aplicando = false; ui('tcancel', e => { e.disabled = false; }); ui('oc-p', e => { e.hidden = true; }); }
      if (!ok) return editar.err || 'No se pudo añadir el texto al PDF.';
      ocrDetectar(pdf, seq);                                         // si aún quedan páginas sin texto, el aviso sigue
      ocrTextos = textos; hecho = true;
      if (!DT.open) { toast(msg); return false; }                  // se cerró el diálogo mientras tanto: el texto ya está aplicado
      $('oc-opt').hidden = true; $('oc-res').hidden = false;
      const conf = Math.round(confs.reduce((a, c) => a + c, 0) / confs.length);
      DT.addEventListener('close', () => { $('tcancel').textContent = 'Cancelar'; }, {once: true});
      $('tcancel').textContent = 'Cerrar';
      setTimeout(() => $('tok').focus(), 0);
      return {verbo: 'Listo', ok: async () => {}, info: `${msg} (confianza media ${conf} %).` + (omitidas ? ` Se omitieron ${omitidas} con texto.` : '') + (saltadas ? ` ${saltadas} se saltaron por tardar demasiado.` : '') + ' Ya se puede buscar y seleccionar.'};
    }});
}

function ocrTodoElTexto() { return [...ocrTextos.keys()].sort((a, b) => a - b).map(i => (ocrTextos.size > 1 ? `--- Página ${i + 1} ---\n` : '') + ocrTextos.get(i)).join('\n\n'); }
async function ocrCopiar() {
  try { await navigator.clipboard.writeText(ocrTodoElTexto()); toast('Texto copiado'); }
  catch { toast('No se pudo copiar al portapapeles.'); }
}
async function ocrGuardarTxt() {
  const r = await api.saveText(ocrTodoElTexto(), base() + '-texto.txt');
  if (r && r.error) toast(r.error); else if (r) toast('Guardado «' + r.name + '»');
}
