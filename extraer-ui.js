'use strict';
// Extraer imágenes, recortar una zona como PNG y «Quitar texto» (diálogos). Se carga la primera vez que se usa (extraerCargar en app.js) junto con
// contenido.js (tokenizador y quitarTextoDoc) y comparte el ámbito global con app.js: dialogo, editar, pdf, bytes, curPage, campos, parseRango, aviso...
// Todo es local. Cómo se obtienen las imágenes (decisión):
//  - El RECORRIDO lo hace pdf-lib + el tokenizador de contenido.js: así cada imagen se ve con su referencia de objeto (se deduplica por ella), también las que
//    están dentro de Form XObjects anidados, patrones de mosaico, apariencias de anotaciones (sellos) e imágenes en línea (BI/ID/EI).
//  - Los bytes de un JPEG (DCTDecode, sin máscara ni Decode raro) se guardan TAL CUAL (.jpg idéntico al incrustado).
//  - Todo lo demás se DECODIFICA con pdf.js (color Gray/RGB/CMYK/ICC/Indexed, bits por componente, /SMask, /Mask, JPX, CCITT, JBIG2) sobre un PDF temporal
//    con una página por imagen, y se escribe como PNG propio (con alfa si lo hay). Así no se reimplementan los espacios de color.

const EXT_MAX_PX = 1.2e8, EXT_MAX_LADO = 16000;
const ctx2d = cv => cv.getContext('2d', {willReadFrequently: true});

// ---------- PNG ----------
const EXT_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const extCrc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = EXT_CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const extChunk = (tipo, datos) => {
  const o = new Uint8Array(12 + datos.length), v = new DataView(o.buffer);
  v.setUint32(0, datos.length); for (let i = 0; i < 4; i++) o[4 + i] = tipo.charCodeAt(i);
  o.set(datos, 8); v.setUint32(8 + datos.length, extCrc(o.subarray(4, 8 + datos.length))); return o;
};
// RGBA (sin premultiplicar) -> PNG. RGB si no hay ninguna transparencia. Filtro «Sub» + deflate del navegador.
async function pngDe(w, h, rgba) {
  let alfa = false; for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { alfa = true; break; }
  const bpp = alfa ? 4 : 3, fila = w * bpp, raw = new Uint8Array((fila + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (fila + 1); raw[o] = 1;
    for (let x = 0; x < w; x++) for (let c = 0; c < bpp; c++) { const k = (y * w + x) * 4 + c; raw[o + 1 + x * bpp + c] = (rgba[k] - (x ? rgba[k - 4] : 0)) & 255; }
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, w); v.setUint32(4, h); ih[8] = 8; ih[9] = alfa ? 6 : 2;
  const partes = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), extChunk('IHDR', ih), extChunk('IDAT', z), extChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(partes.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}
const pngDeLienzo = cv => pngDe(cv.width, cv.height, cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data);
const extMsgGrande = 'La imagen es demasiado grande para procesarla en esta computadora.';
const extFijar = () => {                                 // mientras haya un diálogo abierto, abrir otro PDF se deja en cola (ver ocrEspera): lo que se saca no puede ir a otro documento
  ocrAbierto = true;
  DT.addEventListener('close', () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; if (f) setTimeout(f, 0); }, {once: true});
};
const extHtmlPaginas = (n, id) => `<fieldset class="fs"><legend>Páginas</legend>
  <label class="rad"><input type="radio" name="${id}" value="act"${n === 1 ? ' checked' : ''}>Solo la página ${curPage + 1}</label>
  <label class="rad"><input type="radio" name="${id}" value="all"${n === 1 ? '' : ' checked'}>Todas (${n})</label>
  <label class="rad"><input type="radio" name="${id}" value="rng">Rango <input type="text" id="${id}-r" placeholder="1-3, 5" aria-label="Rango de páginas, por ejemplo 1-3, 5" autocomplete="off" spellcheck="false"></label></fieldset>`;
const extPaginas = (n, id) => {                          // -> lista de páginas (0..) o un texto de error
  const m = document.querySelector(`input[name=${id}]:checked`).value;
  const idx = m === 'all' ? [...Array(n).keys()] : m === 'act' ? [curPage] : parseRango($(id + '-r').value, n);
  return idx || `Escribe páginas entre 1 y ${n}, por ejemplo 1-3, 5.`;
};
const extRango = id => { const r = $(id + '-r'); if (r) r.oninput = () => { document.querySelector(`input[name=${id}][value=rng]`).checked = true; }; };
const extProgreso = (id, lbl) => `<div class="ocrp" id="${id}-p" hidden><progress id="${id}-bar" max="1000" value="0" aria-label="${lbl}"></progress><small id="${id}-st" aria-live="polite"></small></div>`;
const extUi = (id, fn) => { const e = $(id); if (e) fn(e); };

// Guardado en tandas: se pide la carpeta (o el nombre) UNA vez y las imágenes van al proceso principal en grupos de ~24 MB, no todas en un solo mensaje.
// produce = función generadora asíncrona de {tipo, pagina, n, ext, data}. Devuelve {n, name} | {error} | {n: 0} (canceló el diálogo).
async function extGuardarTandas(total, muestra, produce) {
  const ini = await api.saveGenIni(total, muestra);
  if (ini.error) return ini; if (!ini.ok) return {n: 0};
  let lote = [], tam = 0, n = 0, name = null;
  const vacia = async () => { if (!lote.length) return null; const r = await api.saveGenLote(lote); lote = []; tam = 0; if (r.error) return r; n += r.n; name = name || r.name; return null; };
  try {
    for await (const it of produce()) { lote.push(it); tam += it.data.length; if (tam > 24e6 || lote.length >= 40) { const e = await vacia(); if (e) return e; } }
    const e = await vacia(); if (e) return e;
  } finally { api.saveGenFin().catch(() => {}); }
  return {n, name};
}

// ---------- 1. Quitar texto ----------
function quitarTextoDialogo() {
  if (!pdf) return;
  const n = pdf.numPages; let abortar = false; extFijar();
  dialogo({titulo: 'Quitar texto', verbo: 'Quitar texto', ancho: 480,
    cancelar: () => { abortar = true; },
    cuerpo: box => {
      campos(box, `<fieldset class="fs" id="qt-opt">${extHtmlPaginas(n, 'qt')}
        <label class="rad"><input type="checkbox" id="qt-anot">Quitar también el texto de campos de formulario y anotaciones</label>
        <label class="rad"><input type="checkbox" id="qt-wm">Conservar las marcas de agua de texto</label>
        <p class="note">Quita solo las letras: las imágenes, los dibujos, los sellos y los logotipos vectoriales se quedan. También se va el texto invisible que dejó el OCR. Se puede deshacer con Ctrl+Z. Una marca de agua se detecta si el PDF la marca como tal (Acrobat y otros programas lo hacen).</p>
      </fieldset>${extProgreso('qt', 'Progreso')}`);
      extRango('qt');
    },
    ok: async () => {
      abortar = false;
      const idx = extPaginas(n, 'qt'); if (typeof idx === 'string') return idx;
      if (red.length) return 'Tienes zonas marcadas en «Ocultar». Aplica la redacción o quita las marcas antes de quitar el texto.';
      if (!await aplicarTodo()) return false;
      const doc0 = pdf, bytes0 = bytes, conservar = $('qt-wm').checked, anot = $('qt-anot').checked;
      const barra = $('qt-bar'), est = $('qt-st'); let st = null; const resid = [];
      $('qt-opt').disabled = true; $('qt-p').hidden = false; $('tcancel').focus(); est.textContent = 'Quitando el texto…';
      let hecho;
      try {
        await cargarPL();
        hecho = await editar(async d => {
          st = await quitarTextoDoc(d, idx, {conservar, anot, cancelado: () => abortar, alAvanzar: k => { barra.value = Math.round(k / idx.length * 900); est.textContent = `Página ${k} de ${idx.length}…`; }});
          if (pdf !== doc0 || bytes !== bytes0) throw aviso('El documento cambió mientras se quitaba el texto; no se aplicó nada.');
          if (abortar) throw Object.assign(new Error('Cancelado. El PDF no cambió.'), {completo: true});
          const out = await d.save({updateFieldAppearances: false});
          est.textContent = 'Comprobando…';
          const chk = await pdfjsLib.getDocument({data: out.slice(), isEvalSupported: false}).promise;   // comprobación: la búsqueda y la copia de texto ya no ven nada
          try { for (const i of idx) if ((await (await chk.getPage(i + 1)).getTextContent()).items.some(t => t.str.trim())) resid.push(i + 1); } finally { chk.destroy(); }
          if (abortar) throw Object.assign(new Error('Cancelado. El PDF no cambió.'), {completo: true});   // última ocasión: después de esto el cambio se aplica
          if (pdf !== doc0 || bytes !== bytes0) throw aviso('El documento cambió mientras se quitaba el texto; no se aplicó nada.');
          return out;
        }, idx.length === 1 ? `Texto quitado de la página ${idx[0] + 1}` : `Texto quitado de ${idx.length} páginas`, {ligera: idx});
      } finally { extUi('qt-opt', e => { e.disabled = false; }); extUi('qt-p', e => { e.hidden = true; }); }
      if (!hecho) return abortar ? false : (editar.err || 'No se pudo quitar el texto.');
      if (!DT.open) return false;
      const aviso2 = [];
      if (st && !st.quitados) aviso2.push('No había texto que quitar en esas páginas.');
      if (st && st.clips) aviso2.push(`Había ${st.clips} recorte${st.clips === 1 ? '' : 's'} con forma de letras: lo que se veía a través de ellas se quitó también.`);
      if (st && st.noLeidos) aviso2.push(`${st.noLeidos} elemento${st.noLeidos === 1 ? '' : 's'} del PDF no se pudo${st.noLeidos === 1 ? '' : 'ieron'} leer y se dejó${st.noLeidos === 1 ? '' : 'aron'} como estaba${st.noLeidos === 1 ? '' : 'n'}.`);
      if (resid.length && !conservar) aviso2.push(`Aún queda algo de texto en ${resid.length === 1 ? 'la página' : 'las páginas'} ${resid.slice(0, 8).join(', ')}${resid.length > 8 ? '…' : ''} (por ejemplo dentro de una máscara).`);
      if (!aviso2.length) return;
      return {verbo: 'Listo', ok: async () => {}, info: aviso2.join(' ')};
    }});
}

// ---------- 2. Extraer imágenes ----------
const extNombres = {'/DCTDecode': 'JPEG', '/JPXDecode': 'JPEG 2000', '/CCITTFaxDecode': 'CCITT', '/JBIG2Decode': 'JBIG2', '/FlateDecode': 'PNG', '/LZWDecode': 'PNG', '/RunLengthDecode': 'PNG'};
const extSub = (res, cat) => res && res.lookupMaybe(N(cat), PDFDict);
const extNum = (dd, k) => { const v = dd.lookup(N(k)); return v && v.asNumber ? v.asNumber() : 0; };
function extFiltros(dd) {
  const f = dd.lookup(N('Filter')); if (!f) return [];
  return f instanceof PDFArray ? f.asArray().map(e => String(dd.context.lookup(e))) : [String(f)];
}
function extEsJpegCrudo(x) {                           // ¿se puede guardar tal cual como .jpg sin cambiar cómo se ve?
  if (!(x instanceof PDFRawStream)) return false;
  const dd = x.dict, f = extFiltros(dd);
  if (f.length !== 1 || f[0] !== '/DCTDecode' || dd.has(N('SMask')) || dd.has(N('Mask')) || dd.has(N('Decode')) || String(dd.lookup(N('ImageMask'))) === 'true') return false;
  const c = dd.lookup(N('ColorSpace'));
  let ok = false;
  if (c instanceof PDFName) ok = String(c) === '/DeviceGray' || String(c) === '/DeviceRGB';
  else if (c instanceof PDFArray) {
    const t = String(dd.context.lookup(c.get(0)));
    if (t === '/ICCBased') { const s = dd.context.lookup(c.get(1)), nn = s && s.dict ? extNum(s.dict, 'N') : 0; ok = nn === 1 || nn === 3; }
    else ok = t === '/CalRGB' || t === '/CalGray';
  }
  return ok && x.contents.length > 4 && x.contents[0] === 0xFF && x.contents[1] === 0xD8;
}
const EXT_ABREV = {BPC: 'BitsPerComponent', CS: 'ColorSpace', D: 'Decode', DP: 'DecodeParms', F: 'Filter', H: 'Height', IM: 'ImageMask', I: 'Interpolate', W: 'Width', L: 'Length'};
const EXT_VALOR = {G: 'DeviceGray', RGB: 'DeviceRGB', CMYK: 'DeviceCMYK', I: 'Indexed', AHx: 'ASCIIHexDecode', A85: 'ASCII85Decode', LZW: 'LZWDecode', Fl: 'FlateDecode', RL: 'RunLengthDecode', CCF: 'CCITTFaxDecode', DCT: 'DCTDecode'};
function extObjeto(cx, t, res) {                       // token en bruto de una imagen en línea -> objeto de pdf-lib (con las abreviaturas ya expandidas)
  if (t[0] === '/') { const nm = nomPdf(t.slice(1)); return N(EXT_VALOR[nm] || nm); }
  if (t[0] === '[') return cx.obj(csOps(t.slice(1, -1) + ' _')[0].a.map(e => extObjeto(cx, e, res)));
  if (t[0] === '<' && t[1] === '<') { const a = csOps(t.slice(2, -2) + ' _')[0].a, o = cx.obj({}); for (let i = 0; i + 1 < a.length; i += 2) o.set(N(EXT_ABREV[nomPdf(a[i].slice(1))] || nomPdf(a[i].slice(1))), extObjeto(cx, a[i + 1], res)); return o; }
  if (t[0] === '<') return PDFHexString.of(t.slice(1, -1).replace(/\s+/g, ''));
  if (t[0] === '(') return PDFString.of(t.slice(1, -1).replace(/\\([()\\])/g, '$1'));
  if (t === 'true' || t === 'false') return cx.obj(t === 'true');
  return PDFNumber.of(parseFloat(t) || 0);
}
// Recorre las páginas y devuelve las imágenes distintas (por objeto) en orden de aparición: [{stm, ref, w, h, pag, n, tambien, jpeg, filtro, inline}]
async function extBuscar(d, idx, cancelado) {
  const cx = d.context, items = new Map(), lista = [], porPag = new Map(); let noLeidos = 0;
  let hechas = 0;
  for (const i of idx) {
    if (cancelado()) break;
    if (hechas++ % 4 === 3) await new Promise(r => setTimeout(r));      // deja respirar a la interfaz: Cancelar y Esc responden
    const node = d.getPage(i).node, vistos = new Set(); let m = 0;
    const reg = (clave, mk) => {
      let it = items.get(clave);
      if (!it) { it = mk(); if (!it) return; it.pag = i + 1; it.n = ++m; it.tambien = []; items.set(clave, it); lista.push(it); }
      else if (it.pag !== i + 1 && !it.tambien.includes(i + 1)) it.tambien.push(i + 1);
      (porPag.get(i + 1) || porPag.set(i + 1, []).get(i + 1)).push(it);       // cada vez que la página la dibuja
    };
    const entra = (x, res) => { if (vistos.has(x)) return; vistos.add(x); const t = textoStream(x); if (t === null) noLeidos++; else walk(t, x.dict.lookupMaybe(N('Resources'), PDFDict) || res); };
    const walk = (texto, res) => {
      for (const o of csOps(texto)) {
        if (o.op === 'Do' && o.a[0] && o.a[0][0] === '/') {
          const sb = extSub(res, 'XObject'), x = sb && sb.lookup(N(nomDe(o.a[0]))); if (!(x instanceof PDFStream)) continue;
          const tipo = String(x.dict.get(N('Subtype')));
          if (tipo === '/Image') reg(x, () => { const w = extNum(x.dict, 'Width'), h = extNum(x.dict, 'Height'); if (!(w > 0 && h > 0)) return null; const f = extFiltros(x.dict); const r = sb.get(N(nomDe(o.a[0]))); return {stm: x, ref: r instanceof PDFRef ? r : cx.register(x), w, h, jpeg: extEsJpegCrudo(x), filtro: extNombres[f[f.length - 1]] || 'Imagen', mascara: String(x.dict.lookup(N('ImageMask'))) === 'true'}; });
          else if (tipo === '/Form') entra(x, res);
        } else if ((o.op === 'scn' || o.op === 'SCN' || o.op === 'sc' || o.op === 'SC') && o.a.length && o.a[o.a.length - 1][0] === '/') {
          const sb = extSub(res, 'Pattern'), x = sb && sb.lookup(N(nomDe(o.a[o.a.length - 1]))); if (x instanceof PDFStream && String(x.dict.get(N('PatternType'))) === '1') entra(x, res);
        } else if (o.op === 'BI') {
          reg({}, () => {
            const dd = cx.obj({Type: 'XObject', Subtype: 'Image'});
            for (let k = 0; k + 1 < o.dict.length; k += 2) {
              const kk = nomPdf(o.dict[k].slice(1)), key = EXT_ABREV[kk] || kk; let v = o.dict[k + 1];
              if (key === 'ColorSpace' && v[0] === '/' && !EXT_VALOR[nomPdf(v.slice(1))] && !/^\/Device/.test(v)) { const c = extSub(res, 'ColorSpace'), cs = c && c.get(N(nomPdf(v.slice(1)))); if (cs) { dd.set(N(key), cs); continue; } }
              dd.set(N(key), extObjeto(cx, v, res));
            }
            const w = extNum(dd, 'Width'), h = extNum(dd, 'Height'); if (!(w > 0 && h > 0)) return null;
            const f = extFiltros(dd), stm = PDFRawStream.of(dd, bytesDe(texto.slice(o.d0, o.d1)));
            return {stm, ref: cx.register(stm), w, h, jpeg: false, inline: true, filtro: 'En línea', mascara: String(dd.lookup(N('ImageMask'))) === 'true'};
          });
        }
      }
    };
    const t = contenidoPag(node); if (t === null) noLeidos++; else walk(t, node.Resources ? node.Resources() : node.lookupMaybe(N('Resources'), PDFDict));
    const an = node.lookupMaybe(N('Annots'), PDFArray);                // sellos y otras anotaciones con imágenes en su apariencia
    if (an) for (let k = 0; k < an.size(); k++) {
      const ap = an.lookupMaybe(k, PDFDict) && an.lookupMaybe(k, PDFDict).lookupMaybe(N('AP'), PDFDict), nn = ap && ap.lookup(N('N'));
      for (const x of nn instanceof PDFStream ? [nn] : nn instanceof PDFDict ? [...nn.entries()].map(([, v]) => nn.lookup(v)) : []) if (x instanceof PDFStream) entra(x, null);
    }
  }
  return {lista, noLeidos, porPag};
}
// PDF temporal con una página del tamaño de cada imagen que solo la dibuja: pdf.js la decodifica con todos sus colores, máscaras y filtros.
async function extDecodificador(d, lista) {
  const cx = d.context, n0 = d.getPageCount();
  for (const it of lista) {
    const w = Math.min(it.w, 200000), h = Math.min(it.h, 200000), pg = d.addPage([w, h]);
    pg.node.set(N('Resources'), cx.obj({XObject: {Im: it.ref}}));
    pg.node.set(N('Contents'), cx.register(cx.flateStream(bytesDe(`q ${w} 0 0 ${h} 0 0 cm /Im Do Q`))));
  }
  for (let k = n0 - 1; k >= 0; k--) d.removePage(k);
  for (const k of ['AcroForm', 'Outlines', 'Names', 'OpenAction', 'Dests', 'AA', 'Threads', 'StructTreeRoot', 'PageLabels']) d.catalog.delete(N(k));
  limpiarHuerfanos(d);
  return pdfjsLib.getDocument({data: await d.save({updateFieldAppearances: false}), isEvalSupported: false}).promise;
}
// Pixeles de la imagen k (0..) del decodificador -> lienzo w×h con alfa (sin escalar)
async function extPixeles(dec, k, it) {
  if (it.w * it.h > EXT_MAX_PX || Math.max(it.w, it.h) > EXT_MAX_LADO) throw aviso(extMsgGrande);
  const p = await dec.getPage(k + 1), ol = await p.getOperatorList(), O = pdfjsLib.OPS;
  const cv = document.createElement('canvas'); let cx2;
  try {
    const j = ol.fnArray.findIndex(f => f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintJpegXObject);
    let img = null;
    if (j >= 0) { const a = ol.argsArray[j][0]; img = typeof a === 'string' ? (p.objs.has(a) ? p.objs.get(a) : p.commonObjs.has(a) ? p.commonObjs.get(a) : null) : a; }
    if (img && (img.bitmap || img.data)) {
      cv.width = img.width; cv.height = img.height; cx2 = ctx2d(cv);
      if (img.bitmap) cx2.drawImage(img.bitmap, 0, 0);
      else {
        const rgba = new Uint8ClampedArray(img.width * img.height * 4), s = img.data, np = img.width * img.height;
        if (img.kind === pdfjsLib.ImageKind.RGBA_32BPP) rgba.set(s.subarray(0, np * 4));
        else if (img.kind === pdfjsLib.ImageKind.RGB_24BPP) for (let q = 0, o = 0; q < np; q++, o += 4) { rgba[o] = s[q * 3]; rgba[o + 1] = s[q * 3 + 1]; rgba[o + 2] = s[q * 3 + 2]; rgba[o + 3] = 255; }
        else { const fila = (img.width + 7) >> 3; for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const v = s[y * fila + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0, o = (y * img.width + x) * 4; rgba[o] = rgba[o + 1] = rgba[o + 2] = v; rgba[o + 3] = 255; } }
        cx2.putImageData(new ImageData(rgba, img.width, img.height), 0, 0);
      }
    } else {                                           // máscaras de recorte (stencil) y casos raros: se dibuja la página a 1:1 sobre transparente (negro sobre transparente)
      cv.width = it.w; cv.height = it.h; cx2 = ctx2d(cv);
      await p.render({canvasContext: cx2, viewport: p.getViewport({scale: 1}), background: 'rgba(0,0,0,0)'}).promise;
    }
  } finally { p.cleanup(); }
  return cv;
}

function imagenesDialogo() {
  if (!pdf) return;
  const n = pdf.numPages; let abortar = false, vivo = true, dec = null, lista = [], sel = new Set(); extFijar();
  DT.addEventListener('close', () => { vivo = false; if (dec) dec.destroy().catch(() => {}); dec = null; }, {once: true});
  let doc0 = pdf, bytes0 = bytes;                      // se fijan otra vez tras aplicarTodo() en ok()
  const guardar = async () => {
    const ch = lista.filter((_, k) => sel.has(k)); if (!ch.length) return 'Elige al menos una imagen.';
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto; cierra este diálogo y vuelve a abrirlo.';
    abortar = false;
    const r = await extGuardarTandas(ch.length, {tipo: 'imagen', pagina: ch[0].pag, n: ch[0].n, ext: ch[0].jpeg ? 'jpg' : 'png'}, async function* () {
      for (const [q, it] of ch.entries()) {
        if (abortar) return;
        $('tok').textContent = `Guardando ${q + 1} de ${ch.length}…`;
        if (it.jpeg) yield {tipo: 'imagen', pagina: it.pag, n: it.n, ext: 'jpg', data: new Uint8Array(it.stm.contents)};
        else { const cv = await extPixeles(dec, lista.indexOf(it), it); try { yield {tipo: 'imagen', pagina: it.pag, n: it.n, ext: 'png', data: await pngDeLienzo(cv)}; } finally { cv.width = cv.height = 0; } }
        if (q % 3 === 2) await new Promise(r2 => setTimeout(r2));
      }
    });
    if (r.error) return r.error;
    if (abortar) { toast(`Cancelado. Se guardaron ${r.n} de ${ch.length}.`); return false; }
    if (!r.n) return false;
    toast(r.n === 1 ? `Imagen guardada${r.name ? ' «' + r.name + '»' : ''}` : `${r.n} imágenes guardadas`);
  };
  dialogo({titulo: 'Extraer imágenes', verbo: 'Buscar imágenes', ancho: 640,
    cancelar: () => { abortar = true; },
    cuerpo: box => {
      campos(box, `<div id="xi-opt" class="tf">${extHtmlPaginas(n, 'xi')}<p class="note">Busca las fotos, logotipos y sellos que son imágenes dentro del PDF (también las que están dentro de otros elementos) y te deja elegir cuáles guardar. Los JPEG se guardan tal cual; el resto, como PNG con su transparencia. Los dibujos hechos con trazos (logotipos vectoriales) no son imágenes: para ellos usa «Recortar zona como imagen».</p></div>
        ${extProgreso('xi', 'Progreso')}
        <div id="xi-gal" hidden><div class="acts"><button type="button" class="btn" id="xi-all">Elegir todas</button><button type="button" class="btn" id="xi-none">Quitar la elección</button><button type="button" class="btn" id="xi-copy" disabled>Copiar al portapapeles</button></div><div class="eg" id="xi-g" role="group" aria-label="Imágenes encontradas"></div></div>`);
      extRango('xi');
    },
    ok: async () => {
      abortar = false;
      const idx = extPaginas(n, 'xi'); if (typeof idx === 'string') return idx;
      if (!await aplicarTodo()) return false;
      doc0 = pdf; bytes0 = bytes;
      $('xi-opt').hidden = true; $('xi-p').hidden = false; $('tcancel').focus(); $('xi-st').textContent = 'Buscando imágenes…'; $('xi-bar').removeAttribute('value');
      let d, r;
      try {
        d = await leerPdf(bytes, {updateMetadata: false});
        r = await extBuscar(d, idx, () => abortar);
        if (abortar) { extUi('xi-opt', e => { e.hidden = false; }); extUi('xi-p', e => { e.hidden = true; }); return false; }
        if (!r.lista.length) { extUi('xi-opt', e => { e.hidden = false; }); extUi('xi-p', e => { e.hidden = true; }); return 'No encontré imágenes en esas páginas.' + (r.noLeidos ? ` (${r.noLeidos} elemento${r.noLeidos === 1 ? '' : 's'} no se pudo leer.)` : '') + ' Si lo que buscas es un dibujo o un sello hecho con trazos, usa «Recortar zona como imagen».'; }
        lista = r.lista; $('xi-st').textContent = 'Preparando miniaturas…';
        dec = await extDecodificador(d, lista);
      } catch (e) { extUi('xi-opt', e2 => { e2.hidden = false; }); extUi('xi-p', e2 => { e2.hidden = true; }); throw e; }
      if (!vivo) { dec && dec.destroy().catch(() => {}); return false; }
      $('xi-p').hidden = true; $('xi-gal').hidden = false;
      const g = $('xi-g'), cnt = () => { $('tok').textContent = sel.size ? `Guardar ${sel.size === 1 ? '1 imagen' : sel.size + ' imágenes'}` : 'Guardar imágenes'; $('xi-copy').disabled = sel.size !== 1; };
      lista.forEach((it, k) => {
        const l = document.createElement('label'); l.className = 'ei';
        const c = Object.assign(document.createElement('input'), {type: 'checkbox'}); c.onchange = () => { c.checked ? sel.add(k) : sel.delete(k); cnt(); };
        const th = document.createElement('span'); th.className = 'th'; const cv = document.createElement('canvas'); cv.width = cv.height = 8; cv.setAttribute('aria-hidden', 'true'); th.appendChild(cv);
        const m = document.createElement('span'); m.className = 'meta';
        const as = `Imagen ${k + 1}: página ${it.pag}, ${it.w} por ${it.h} píxeles`; c.setAttribute('aria-label', as);
        m.innerHTML = `<b>Pág. ${it.pag}</b> · ${it.w} × ${it.h} px<br>${it.jpeg ? 'JPEG (tal cual)' : it.inline ? 'En línea → PNG' : it.mascara ? 'Máscara → PNG' : esc(it.filtro) === 'JPEG' ? 'JPEG → PNG' : 'PNG'}${it.tambien.length ? `<br><small>También en ${it.tambien.slice(0, 4).join(', ')}${it.tambien.length > 4 ? '…' : ''}</small>` : ''}`;
        l.append(c, th, m); g.appendChild(l); it._cv = cv;
      });
      $('xi-all').onclick = () => { lista.forEach((_, k) => sel.add(k)); g.querySelectorAll('input').forEach(c => { c.checked = true; }); cnt(); };
      $('xi-none').onclick = () => { sel.clear(); g.querySelectorAll('input').forEach(c => { c.checked = false; }); cnt(); };
      $('xi-copy').onclick = async () => {
        const k = [...sel][0], it = lista[k]; if (it === undefined) return;
        try { const cv = await extPixeles(dec, k, it); const png = await pngDeLienzo(cv); cv.width = cv.height = 0; const r2 = await api.copyPng(png); toast(r2.error || 'Imagen copiada'); } catch (e) { toast(e.userMsg || 'No se pudo copiar la imagen.'); }
      };
      (async () => {                                   // miniaturas una a una, sin bloquear el diálogo
        for (const [k, it] of lista.entries()) {
          if (!vivo || !dec) return;
          try {
            const cv = await extPixeles(dec, k, it), s = Math.min(1, 132 / Math.max(cv.width, cv.height)), t = it._cv;
            t.width = Math.max(1, Math.round(cv.width * s)); t.height = Math.max(1, Math.round(cv.height * s));
            const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, t.width, t.height); cv.width = cv.height = 0;
          } catch { it._cv.parentNode.classList.add('mal'); it._cv.parentNode.title = 'No se pudo mostrar la miniatura'; }
          if (k % 2) await new Promise(r => setTimeout(r));
        }
      })();
      cnt();
      return {verbo: 'Guardar imágenes', ok: guardar, info: `Encontré ${lista.length === 1 ? '1 imagen' : lista.length + ' imágenes'}${r.noLeidos ? ` (${r.noLeidos} elemento${r.noLeidos === 1 ? '' : 's'} no se pudo leer)` : ''}. Marca las que quieras guardar.`};
    }});
}

// ---------- 3. Recortar zona como imagen / página sin texto ----------
const EXT_PPP = [150, 300, 600];
// Un PDF de una o varias páginas con el texto quitado (copia temporal; el documento abierto no se toca)
async function extSinTexto(idx, fuente) {               // fuente = documento de pdf-lib ya cargado (se reutiliza entre llamadas); si no, se carga uno
  const d = fuente || await leerPdf(bytes, {updateMetadata: false});
  await quitarTextoDoc(d, idx, {anot: true});
  const nd = await crearPdf(), cop = await nd.copyPages(d, idx); cop.forEach(p => nd.addPage(p));
  return pdfjsLib.getDocument({data: await nd.save({updateFieldAppearances: false}), isEvalSupported: false}).promise;
}
// Dibuja la zona (x,y,w,h en puntos de la vista, origen arriba a la izquierda) a ppp; reduce los ppp si no cabe en un lienzo
async function extZona(page, z, ppp, transp) {
  let s = ppp / 72; const lim = Math.min(EXT_MAX_LADO / Math.max(z.w, z.h), Math.sqrt(EXT_MAX_PX / (z.w * z.h)));
  const bajo = s > lim; if (bajo) s = lim;
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(z.w * s)); cv.height = Math.max(1, Math.round(z.h * s));
  const vp = page.getViewport({scale: s, offsetX: -z.x * s, offsetY: -z.y * s});
  await page.render({canvasContext: ctx2d(cv), viewport: vp, background: transp ? 'rgba(0,0,0,0)' : '#fff'}).promise;
  return {cv, ppp: Math.round(s * 72), bajo};
}

function zonaDialogo() {
  if (!pdf) return;
  const n = pdf.numPages, doc0 = pdf, bytes0 = bytes; let pag = curPage, W = 1, H = 1, k = 1, Z = {x: 0, y: 0, w: 1, h: 1}, vivo = true, my = 0, sinT = new Map(); extFijar();
  DT.addEventListener('close', () => { vivo = false; for (const p of sinT.values()) p.then(dd => dd.destroy(), () => {}); sinT.clear(); }, {once: true});
  let srcP = null;                                     // el PDF se carga con pdf-lib UNA vez por diálogo (cada página solo se limpia una vez y se copia a su propio documento)
  const fuente = () => srcP ||= leerPdf(bytes, {updateMetadata: false}).catch(e => { srcP = null; throw e; });
  const incluir = () => $('zn-txt').checked;
  const docPag = async () => {                          // documento de pdf.js que se dibuja: el abierto, o una copia sin texto (una por página, se guarda)
    if (incluir()) return {doc: doc0, num: pag + 1};
    if (!sinT.has(pag)) sinT.set(pag, fuente().then(d => extSinTexto([pag], d)));
    return {doc: await sinT.get(pag), num: 1};
  };
  const caja = () => { const el = $('zn-box'); if (!el) return; el.style.cssText = `left:${Z.x * k}px;top:${Z.y * k}px;width:${Z.w * k}px;height:${Z.h * k}px`; el.hidden = false; $('zn-size').textContent = medida(); };
  const medida = () => { const ppp = +$('zn-ppp').value; return `Zona de ${Math.round(mm(Z.w))} × ${Math.round(mm(Z.h))} mm → ${Math.round(Z.w * ppp / 72)} × ${Math.round(Z.h * ppp / 72)} px a ${ppp} ppp`; };
  const campo = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = (+mm(v).toFixed(1)).toString(); };
  const num2 = () => { campo('zn-x', Z.x); campo('zn-y', Z.y); campo('zn-w', Z.w); campo('zn-h', Z.h); };
  const pintar = async () => {
    const yo = ++my, c = $('zn-c'); if (!c) return;
    try {
      const {doc, num} = await docPag(); if (!vivo || yo !== my) return;
      const p = await doc.getPage(num), b = p.getViewport({scale: 1}), nueva = b.width !== W || b.height !== H || !Z.w;
      W = b.width; H = b.height; k = Math.min(430 / W, 520 / H);
      if (nueva || Z.x + Z.w > W + 1 || Z.y + Z.h > H + 1) Z = {x: 0, y: 0, w: W, h: H};
      const vp = p.getViewport({scale: k * devicePixelRatio});
      const t = document.createElement('canvas'); t.width = Math.ceil(vp.width); t.height = Math.ceil(vp.height);
      await p.render({canvasContext: t.getContext('2d'), viewport: vp, background: $('zn-tr').checked ? 'rgba(0,0,0,0)' : '#fff'}).promise; p.cleanup();
      if (!vivo || yo !== my) return;
      c.width = t.width; c.height = t.height; c.style.width = (W * k) + 'px'; c.style.height = (H * k) + 'px'; c.getContext('2d').drawImage(t, 0, 0);
      $('zn-p').style.width = (W * k) + 'px'; $('zn-cap').textContent = `Página ${pag + 1} de ${n}`; $('zn-err').textContent = ''; caja(); num2();
    } catch (e) { if (yo === my && $('zn-err')) $('zn-err').textContent = e.userMsg || 'No se pudo dibujar la página: ' + e.message; }
  };
  dialogo({titulo: 'Recortar zona como imagen', verbo: 'Guardar PNG', ancho: 780,
    cuerpo: box => {
      box.classList.add('cols'); box.style.gridTemplateColumns = 'minmax(0,1fr) 440px';
      const izq = campos(box, `<p>Arrastra sobre la página para elegir la zona (un logotipo, un sello, una marca de agua), o escribe sus medidas.</p>
        <label class="fld"><span>Página</span><input type="number" id="zn-pg" min="1" max="${n}" value="${pag + 1}"></label>
        <div class="two"><label class="fld"><span>Izquierda (mm)</span><input type="number" id="zn-x" min="0" step="any"></label><label class="fld"><span>Arriba (mm)</span><input type="number" id="zn-y" min="0" step="any"></label></div>
        <div class="two"><label class="fld"><span>Ancho (mm)</span><input type="number" id="zn-w" min="1" step="any"></label><label class="fld"><span>Alto (mm)</span><input type="number" id="zn-h" min="1" step="any"></label></div>
        <label class="fld"><span>Resolución</span><select id="zn-ppp">${EXT_PPP.map(v => `<option value="${v}"${v === 300 ? ' selected' : ''}>${v} ppp${v === 150 ? ' (pantalla)' : v === 300 ? ' (impresión)' : ' (muy grande)'}</option>`).join('')}</select><small id="zn-size" aria-live="polite"></small></label>
        <label class="rad"><input type="checkbox" id="zn-tr" checked>Fondo transparente</label>
        <label class="rad"><input type="checkbox" id="zn-txt">Incluir el texto</label>
        <p class="note" id="zn-nota">Sin el texto, solo quedan imágenes y dibujos. Si el logotipo tiene letras dibujadas con trazos, se conservan; si son texto de verdad, se quitan.</p>
        <div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="zn-copy">Copiar al portapapeles</button></div>
        <p class="note" id="zn-err" role="alert"></p>`);
      const w = document.createElement('div'); w.className = 'crw';
      w.innerHTML = '<div class="crp chk" id="zn-p"><canvas id="zn-c" aria-label="Vista de la página para elegir la zona"></canvas><div id="zn-box" class="zbox" hidden></div></div><small id="zn-cap" aria-live="polite"></small>';
      box.appendChild(w);
      if (soloLectura) { $('zn-txt').checked = true; $('zn-txt').disabled = true; $('zn-nota').textContent = 'Este PDF está protegido con contraseña: no se le puede quitar el texto, así que la imagen lo incluirá.'; }
      for (const id of ['x', 'y', 'w', 'h']) $('zn-' + id).oninput = () => {
        const v = pt(+$('zn-' + id).value || 0), z = {...Z}; z[id] = v;
        z.x = Math.min(Math.max(0, z.x), W - 4); z.y = Math.min(Math.max(0, z.y), H - 4); z.w = Math.min(Math.max(4, z.w), W - z.x); z.h = Math.min(Math.max(4, z.h), H - z.y); Z = z; caja();
      };
      $('zn-ppp').onchange = () => { $('zn-size').textContent = medida(); };
      $('zn-tr').onchange = pintar; $('zn-txt').onchange = pintar;
      $('zn-pg').onchange = () => { const v = Math.round(+$('zn-pg').value); if (v >= 1 && v <= n) { pag = v - 1; Z = {x: 0, y: 0, w: 0, h: 0}; pintar(); } else $('zn-pg').value = pag + 1; };
      $('zn-p').onpointerdown = e => {
        if (e.button) return; e.preventDefault();
        const r = $('zn-c').getBoundingClientRect(), pos = ev => ({x: Math.min(W, Math.max(0, (ev.clientX - r.left) / k)), y: Math.min(H, Math.max(0, (ev.clientY - r.top) / k))}), a = pos(e), el = $('zn-p');
        el.setPointerCapture(e.pointerId);
        const mover = ev => { const q = pos(ev); Z = {x: Math.min(a.x, q.x), y: Math.min(a.y, q.y), w: Math.max(4, Math.abs(q.x - a.x)), h: Math.max(4, Math.abs(q.y - a.y))}; caja(); num2(); };
        const fin = () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerup', fin); el.removeEventListener('pointercancel', fin); };
        el.addEventListener('pointermove', mover); el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
      };
      $('zn-copy').onclick = async () => { try { const png = await hacerPng(); if (png) { const r = await api.copyPng(png); toast(r.error || 'Imagen copiada'); } } catch (e) { toast(e.userMsg || 'No se pudo copiar la imagen.'); } };
      pintar();
    },
    ok: async () => {
      const png = await hacerPng(true); if (typeof png === 'string') return png; if (!png) return false;
      const r = await extGuardarTandas(1, {tipo: 'zona', pagina: pag + 1, n: 1, ext: 'png'}, async function* () { yield {tipo: 'zona', pagina: pag + 1, n: 1, ext: 'png', data: png}; });
      if (r.error) return r.error; if (!r.n) return false; toast(`Imagen guardada${r.name ? ' «' + r.name + '»' : ''}`);
    }});
  async function hacerPng(avisar) {
    if (pdf !== doc0 || bytes !== bytes0) { if (avisar) return 'El documento cambió mientras tanto; cierra este diálogo y vuelve a abrirlo.'; toast('El documento cambió.'); return null; }
    const {doc, num} = await docPag(), p = await doc.getPage(num), z = {...Z};
    if (!(z.w >= 4 && z.h >= 4)) return 'Elige una zona sobre la página.';
    const {cv, ppp, bajo} = await extZona(p, z, +$('zn-ppp').value, $('zn-tr').checked); p.cleanup();
    try { const png = await pngDeLienzo(cv); if (bajo) toast(`La zona es muy grande: se guardó a ${ppp} ppp.`); return png; } finally { cv.width = cv.height = 0; }
  }
}

function paginaSinTextoDialogo() {
  if (!pdf) return;
  const n = pdf.numPages; let doc0 = pdf, bytes0 = bytes, abortar = false; extFijar();
  dialogo({titulo: 'Exportar páginas sin texto', verbo: 'Guardar PNG', ancho: 460, cancelar: () => { abortar = true; },
    cuerpo: box => {
      campos(box, `<fieldset class="fs" id="pt-opt">${extHtmlPaginas(n, 'pt')}
        <label class="fld"><span>Resolución</span><select id="pt-ppp">${EXT_PPP.map(v => `<option value="${v}"${v === 150 ? ' selected' : ''}>${v} ppp${v === 150 ? ' (pantalla)' : v === 300 ? ' (impresión)' : ' (muy grande)'}</option>`).join('')}</select></label>
        <label class="rad"><input type="checkbox" id="pt-tr" checked>Fondo transparente</label>
        <p class="note">Guarda cada página como PNG con todo lo que no es texto: imágenes, dibujos, sellos y marcas de agua hechas con trazos. Te pido una carpeta (o el nombre del archivo, si es una sola página).${soloLectura ? ' Este PDF está protegido con contraseña: no se le puede quitar el texto.' : ''}</p>
      </fieldset>${extProgreso('pt', 'Progreso')}`);
      extRango('pt');
    },
    ok: async () => {
      abortar = false;
      if (soloLectura) return soloLectura;
      const idx = extPaginas(n, 'pt'); if (typeof idx === 'string') return idx;
      if (!await aplicarTodo()) return false;
      doc0 = pdf; bytes0 = bytes;                       // se fija DESPUÉS de aplicarTodo(): los trazos pendientes cambian los bytes
      const ppp = +$('pt-ppp').value, tr = $('pt-tr').checked, barra = $('pt-bar'), est = $('pt-st');
      $('pt-opt').disabled = true; $('pt-p').hidden = false; $('tcancel').focus(); est.textContent = 'Quitando el texto…'; barra.removeAttribute('value');
      let dd, r;
      try {
        r = await extGuardarTandas(idx.length, {tipo: 'sin-texto', pagina: idx[0] + 1, n: 1, ext: 'png'}, async function* () {
          est.textContent = 'Quitando el texto…';
          dd = await extSinTexto(idx);
          for (const [q, i] of idx.entries()) {
            if (abortar) return;
            est.textContent = idx.length === 1 ? `Dibujando la página ${i + 1}…` : `Dibujando la página ${i + 1} (${q + 1} de ${idx.length})…`; barra.value = Math.round(q / idx.length * 1000);
            const p = await dd.getPage(q + 1), b = p.getViewport({scale: 1}), {cv, ppp: pp, bajo} = await extZona(p, {x: 0, y: 0, w: b.width, h: b.height}, ppp, tr); p.cleanup();
            try { if (bajo && q === 0) toast(`Las páginas son muy grandes: se guardan a ${pp} ppp.`); yield {tipo: 'sin-texto', pagina: i + 1, n: 1, ext: 'png', data: await pngDeLienzo(cv)}; } finally { cv.width = cv.height = 0; }
          }
        });
      } finally { if (dd) dd.destroy().catch(() => {}); extUi('pt-opt', e => { e.disabled = false; }); extUi('pt-p', e => { e.hidden = true; }); }
      if (r.error) return r.error;
      if (abortar) { toast(`Cancelado. Se guardaron ${r.n} de ${idx.length}.`); return false; }
      if (!r.n) return false; toast(r.n === 1 ? 'Imagen guardada' : `${r.n} imágenes guardadas`);
    }});
}
