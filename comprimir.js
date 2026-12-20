'use strict';
// Comprimir PDF y Reparar PDF (T3). Se carga la primera vez que se usa (comprimirCargar en app.js), después de contenido.js y extraer-ui.js,
// y comparte el ámbito global con ellos: csOps, extSub, extFiltros, extNum, extDecodificador, textoStream, contenidoPag, tarea, editar, enDoc...
// El trabajo de píxeles va en comprimir-worker.js (hilos aparte): la interfaz sigue fluida. Todo es local.

const CMP_NIVELES = {
  rec: {ppp: 150, q: .72, t: 'Recomendada', d: 'Imágenes a 150 ppp con buena calidad. Lo normal para enviar por correo o subir a una web.'},
  max: {ppp: 100, q: .55, t: 'Máxima compresión', d: 'El archivo más pequeño: imágenes a 100 ppp. Se nota algo de pérdida al ampliar.'},
  poca: {ppp: 220, q: .85, t: 'Poca compresión', d: 'Imágenes a 220 ppp: casi igual que el original, buena para imprimir.'},
  nada: {ppp: 0, q: 0, t: 'Sin tocar las imágenes', d: 'Solo quita lo que sobra y compacta el archivo.'}
};
const CMP_MIN_BYTES = 20 * 1024, CMP_MIN_INDEXADA = 200 * 1024;

// ---------- buscar imágenes y su tamaño real en la página ----------
const cmpMul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
// Recorre las páginas siguiendo q/Q/cm hasta cada Do (también dentro de Form XObjects): devuelve Map(ref -> {ref, stm, w, h, maxW, maxH}) con la caja
// MÁS GRANDE (en puntos) en la que se dibuja cada imagen. Las imágenes que solo aparecen en patrones, anotaciones o en línea no se tocan.
async function cmpBuscar(d, cancelado) {
  const imgs = new Map(), veces = new Map(); let noLeidos = 0, ops = 0;
  const n = d.getPageCount();
  for (let i = 0; i < n; i++) {
    if (cancelado()) break;
    if (i % 3 === 2) await new Promise(r => setTimeout(r));                // la interfaz respira entre páginas
    const node = d.getPage(i).node;
    const walk = (texto, res, ctm0, prof) => {
      let ctm = ctm0; const pila = [];
      for (const o of csOps(texto)) {
        if (++ops > 6e6) return;
        if (o.op === 'q') pila.push(ctm);
        else if (o.op === 'Q') { if (pila.length) ctm = pila.pop(); }
        else if (o.op === 'cm' && o.a.length >= 6) { const v = o.a.slice(-6).map(parseFloat); if (v.every(isFinite)) ctm = cmpMul(v, ctm); }
        else if (o.op === 'Do' && o.a[0] && o.a[0][0] === '/') {
          const sb = extSub(res, 'XObject'), nombre = N(nomDe(o.a[0])), x = sb && sb.lookup(nombre); if (!(x instanceof PDFStream)) continue;
          const tipo = String(x.dict.get(N('Subtype')));
          if (tipo === '/Image') {
            const r = sb.get(nombre); if (!(r instanceof PDFRef)) continue;
            let it = imgs.get(r.tag);
            if (!it) { const w = extNum(x.dict, 'Width'), h = extNum(x.dict, 'Height'); if (!(w > 0 && h > 0)) continue; it = {ref: r, stm: x, w, h, maxW: 0, maxH: 0, pag: i + 1}; imgs.set(r.tag, it); }
            it.maxW = Math.max(it.maxW, Math.hypot(ctm[0], ctm[1])); it.maxH = Math.max(it.maxH, Math.hypot(ctm[2], ctm[3]));
          } else if (tipo === '/Form' && prof < 10) {
            const k = x, c = (veces.get(k) || 0) + 1; veces.set(k, c); if (c > 12) continue;       // un formulario usado mil veces no se recorre mil veces
            const t = textoStream(x); if (t === null) { noLeidos++; continue; }
            const mt = x.dict.lookupMaybe(N('Matrix'), PDFArray), m = mt && mt.size() === 6 ? mt.asArray().map(e => { const v = x.dict.context.lookup(e); return v && v.asNumber ? v.asNumber() : 0; }) : [1, 0, 0, 1, 0, 0];
            walk(t, x.dict.lookupMaybe(N('Resources'), PDFDict) || res, cmpMul(m, ctm), prof + 1);
          }
        }
      }
    };
    const t = contenidoPag(node); if (t === null) { noLeidos++; continue; }
    walk(t, node.Resources ? node.Resources() : node.lookupMaybe(N('Resources'), PDFDict), [1, 0, 0, 1, 0, 0], 0);
  }
  return {imgs, noLeidos};
}

// ¿Qué hacer con esta imagen? -> {motivo} (se deja como está) o {nw, nh, rapida}
function cmpDecidir(it, nivel) {
  const dd = it.stm.dict, f = extFiltros(dd), ult = f[f.length - 1], cs = dd.lookup(N('ColorSpace'));
  const bpc = extNum(dd, 'BitsPerComponent'), bytesOrig = it.stm.getContentsSize ? it.stm.getContentsSize() : (it.stm.contents ? it.stm.contents.length : 0);
  if (!(it.stm instanceof PDFRawStream)) return {motivo: 'no leída'};
  if (String(dd.lookup(N('ImageMask'))) === 'true' || bpc === 1) return {motivo: 'de 1 bit'};
  if (ult === '/CCITTFaxDecode' || ult === '/JBIG2Decode') return {motivo: 'de 1 bit'};
  if (ult === '/JPXDecode') return {motivo: 'JPEG 2000'};
  if (dd.has(N('Mask')) || dd.has(N('SMaskInData')) || dd.has(N('Matte')) || (dd.lookupMaybe(N('SMask'), PDFStream) && dd.lookupMaybe(N('SMask'), PDFStream).dict.has(N('Matte')))) return {motivo: 'con máscara especial'};
  if (bytesOrig < CMP_MIN_BYTES) return {motivo: 'pequeña'};
  if (cs instanceof PDFArray && String(cs.lookup(0)) === '/Indexed' && bytesOrig < CMP_MIN_INDEXADA) return {motivo: 'pequeña'};
  if (it.w * it.h > EXT_MAX_PX || Math.max(it.w, it.h) > EXT_MAX_LADO) return {motivo: 'demasiado grande'};
  if (!(it.maxW > 0.01 && it.maxH > 0.01)) return {motivo: 'no visible'};
  const dpi = Math.min(it.w / (it.maxW / 72), it.h / (it.maxH / 72)), esc = nivel.ppp / dpi;
  if (!isFinite(esc) || esc >= .95) return {motivo: 'ya pequeña'};                     // ya está en el objetivo (o por debajo)
  const nw = Math.max(8, Math.ceil(it.w * esc)), nh = Math.max(1, Math.round(it.h * nw / it.w));
  let rapida = false;                                                                     // JPEG sencillo: el hilo aparte lo decodifica él mismo
  if (f.length === 1 && ult === '/DCTDecode' && !dd.has(N('SMask')) && !dd.has(N('Decode'))) {
    if (cs instanceof PDFName) rapida = /^\/(DeviceRGB|DeviceGray|CalRGB|CalGray)$/.test(String(cs));
    else if (cs instanceof PDFArray && String(cs.lookup(0)) === '/ICCBased') { const ic = cs.lookupMaybe(1, PDFStream), n = ic ? extNum(ic.dict, 'N') : 0; rapida = n === 1 || n === 3; }
  }
  return {nw, nh, rapida, bytesOrig, dpi: Math.round(dpi)};
}

// ---------- hilos de trabajo ----------
function cmpPool(n) {
  const w = [], libres = [], esperan = []; let id = 0;
  const pend = new Map();
  for (let i = 0; i < n; i++) {
    const x = new Worker('comprimir-worker.js');
    x.onmessage = e => { const p = pend.get(e.data.id); pend.delete(e.data.id); libres.push(x); p && p(e.data); const s = esperan.shift(); if (s) s(); };
    x.onerror = e => { for (const [k, p] of pend) { pend.delete(k); p({id: k, error: e.message || 'El hilo de trabajo falló'}); } };
    w.push(x); libres.push(x);
  }
  return {
    async enviar(msg, tr) {
      while (!libres.length) await new Promise(r => esperan.push(r));
      const x = libres.pop(), i = ++id; msg.id = i;
      return new Promise(r => { pend.set(i, r); x.postMessage(msg, tr || []); });
    },
    cerrar() { w.forEach(x => x.terminate()); }
  };
}
// Pixeles de la imagen k del decodificador (pdf.js) sin tocar el hilo principal: devuelve {bitmap}|{raw} para enviar al hilo de trabajo
async function cmpPixeles(dec, k, it) {
  const p = await dec.getPage(k + 1);
  try {
    const ol = await p.getOperatorList(), O = pdfjsLib.OPS;
    const j = ol.fnArray.findIndex(f => f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintJpegXObject);
    if (j < 0) return null;
    const a = ol.argsArray[j][0], img = typeof a === 'string' ? (p.objs.has(a) ? p.objs.get(a) : p.commonObjs.has(a) ? p.commonObjs.get(a) : null) : a;
    if (!img) return null;
    if (img.bitmap) return {bitmap: await createImageBitmap(img.bitmap), w: img.width, h: img.height, alfa: !!it.conMascara};      // con máscara, el hilo separa el alfa del bitmap
    if (!img.data) return null;
    const kind = img.kind; if (kind !== pdfjsLib.ImageKind.RGB_24BPP && kind !== pdfjsLib.ImageKind.RGBA_32BPP) return null;
    const copia = new Uint8Array(img.data.length); copia.set(img.data);
    return {raw: {kind: kind === pdfjsLib.ImageKind.RGBA_32BPP ? 3 : 2, data: copia}, w: img.width, h: img.height};
  } finally { p.cleanup(); }
}

// Sustituye el flujo de la imagen por el JPEG nuevo (y su máscara en gris, comprimida)
function cmpReemplazar(d, it, r) {
  const cx = d.context, viejo = cx.lookup(it.ref), nd = cx.obj({Type: 'XObject', Subtype: 'Image', Width: r.nw, Height: r.nh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode'});
  const quitar = new Set(['Type', 'Subtype', 'Width', 'Height', 'ColorSpace', 'BitsPerComponent', 'Filter', 'DecodeParms', 'Decode', 'SMask', 'Mask', 'Length', 'Matte', 'SMaskInData', 'Metadata', 'Alternates']);
  for (const [k, v] of viejo.dict.entries()) { const nombre = String(k).slice(1); if (!quitar.has(nombre)) nd.set(k, v); }
  nd.set(N('Length'), PDFNumber.of(r.jpeg.length));
  if (r.alfa) {
    const sm = cx.obj({Type: 'XObject', Subtype: 'Image', Width: r.nw, Height: r.nh, ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode', Length: r.alfa.length});
    nd.set(N('SMask'), cx.register(PDFRawStream.of(sm, r.alfa)));
  }
  cx.assign(it.ref, PDFRawStream.of(nd, r.jpeg));
}

function cmpFirmas(d) {                                // ¿hay firmas digitales? (comprimir las invalida)
  const af = d.catalog.lookupMaybe(N('AcroForm'), PDFDict); if (!af) return false;
  const f = af.lookupMaybe(N('SigFlags'), PDFNumber); if (f && f.asNumber() & 1) return true;
  let n = 0;
  const rec = (arr, prof) => {
    if (!arr || prof > 8) return false;
    for (let i = 0; i < arr.size() && n++ < 5000; i++) {
      const o = arr.lookupMaybe(i, PDFDict); if (!o) continue;
      if (String(o.get(N('FT'))) === '/Sig' && o.has(N('V'))) return true;
      if (rec(o.lookupMaybe(N('Kids'), PDFArray), prof + 1)) return true;
    }
    return false;
  };
  return rec(af.lookupMaybe(N('Fields'), PDFArray), 0);
}

// ---------- diálogo Comprimir ----------
function comprimirDialogo() {
  if (!pdf) return;
  const doc0 = pdf, bytes0 = bytes, nPag = pdf.numPages; let firmas = false;
  extFijar();
  dialogo({titulo: 'Comprimir PDF', verbo: 'Comprimir', ancho: 520, cuerpo: box => {
    const radios = Object.entries(CMP_NIVELES).map(([k, v]) => `<label class="rad"><input type="radio" name="cn" value="${k}"${k === 'rec' ? ' checked' : ''}><span><b>${esc(v.t)}</b><br><small>${esc(v.d)}</small></span></label>`).join('');
    campos(box, `<p>Tamaño ahora: <b id="c-t"></b></p><fieldset class="fs"><legend>Cuánto comprimir</legend>${radios}</fieldset>
      <label class="rad"><input type="checkbox" id="c-xmp">Quitar metadatos XMP</label>
      <label class="rad"><input type="checkbox" id="c-pi">Quitar miniaturas incrustadas y datos de edición (PieceInfo)</label>
      <label class="rad"><input type="checkbox" id="c-lin">Optimizar para ver en la web (linealizar)</label>
      <p class="note" id="c-av"></p>
      <div id="c-res" aria-live="polite"></div>
      <p class="note">Las imágenes en CMYK pasan a RGB. El texto, los enlaces, los marcadores y los campos no se tocan. Con Ctrl+Z vuelves al archivo anterior.</p>`);
    $('c-t').textContent = fmtBytes(bytes.length);
    leerPdf(bytes).then(d => { firmas = cmpFirmas(d); if (firmas && DT.open) $('c-av').textContent = 'Este PDF tiene firmas digitales: al comprimirlo quedarán invalidadas.'; }).catch(() => {});
  }, ok: async () => {
    if (soloLectura) return soloLectura;
    if (red.length) return 'Aplica o quita las marcas de «Ocultar» antes de comprimir.';
    if (!await aplicarTodo()) return 'No se pudo aplicar lo que tenías pendiente.';
    const dc = pdf, bc = bytes, nivel = CMP_NIVELES[document.querySelector('input[name=cn]:checked').value];
    const opt = {xmp: $('c-xmp').checked, pieza: $('c-pi').checked, lineal: $('c-lin').checked};
    $('c-res').replaceChildren();
    const antes = bc.length; let st = null, fin = {};
    const hecho = await editar(async d => {
      if (pdf !== dc || bytes !== bc) throw aviso('El documento cambió mientras se comprimía. No se hizo nada.');
      st = await cmpTrabajo(d, nivel, bc, dc);
      if (opt.xmp) { d.catalog.delete(N('Metadata')); for (const p of paginasVivas(d)) p.node.delete(N('Metadata')); }
      if (opt.pieza) { d.catalog.delete(N('PieceInfo')); for (const p of paginasVivas(d)) { p.node.delete(N('PieceInfo')); p.node.delete(N('Thumb')); } }
      limpiarHuerfanos(d);
      let out = await d.save({useObjectStreams: false, updateFieldAppearances: false});
      const q = await api.qpdfOptimize({data: out, linearize: opt.lineal});
      if (q && q.data && (q.data.length < out.length || opt.lineal)) out = q.data;         // linealizar puede pesar algo más: si se pidió, se respeta
      const ahorro = antes - out.length;
      if (opt.lineal) { if (out.length > antes * 1.1 + 4096) throw Object.assign(new Error('Linealizar haría el archivo más de un 10 % mayor. No hice cambios.'), {completo: true}); }
      else if (!st.reducidas && ahorro < Math.max(2048, antes * .01)) throw Object.assign(new Error('Este PDF ya estaba optimizado: no se puede reducir más. No hice cambios.'), {completo: true});
      else if (out.length >= antes) throw Object.assign(new Error('No se pudo reducir el tamaño: el archivo comprimido no pesaba menos. No hice cambios.'), {completo: true});
      fin.bytes = out.length;
      if (opt.lineal && cif) cif.lineal = true;                                             // al guardar con contraseña se vuelve a linealizar
      return out;
    }, 'PDF comprimido');
    if (!hecho) return editar.err || 'No se pudo comprimir.';
    if (!DT.open) return false;
    const ahora = fin.bytes, pc = Math.round((1 - ahora / antes) * 100);
    const partes = [];
    if (st.reducidas) partes.push(`${st.reducidas} ${st.reducidas === 1 ? 'imagen reducida' : 'imágenes reducidas'}`);
    if (st.conservadas) partes.push(`${st.conservadas} ${st.conservadas === 1 ? 'se dejó' : 'se dejaron'} como estaban (no ganaban nada)`);
    if (st.fallidas) partes.push(`${st.fallidas} no se pudieron leer y se dejaron como estaban`);
    cmpResultado($('c-res'), antes, ahora, pc, st, opt.lineal && !st.reducidas);
    document.querySelectorAll('#tbody input').forEach(i => { i.disabled = true; });       // ya está hecho: los controles no valen para nada
    return {verbo: 'Listo', ok: async () => {}, info: (partes.join('; ') + (partes.length ? '.' : '') + (firmas ? ' Las firmas digitales quedaron invalidadas.' : '')).trim() || 'Hecho.'};
  }});
}
function cmpResultado(div, antes, ahora, pc, st, lineal) {
  const t = document.createElement('p'); t.className = 'cmp-res'; t.innerHTML = lineal ? `<b>Linealizado (${esc(fmtBytes(antes))} → ${esc(fmtBytes(ahora))})</b>` : `<b>${esc(fmtBytes(antes))} → ${esc(fmtBytes(ahora))} (−${pc} %)</b>`; div.replaceChildren(t);
  if (!st || !st.prev) return;
  const fig = document.createElement('div'); fig.className = 'cmp-ant';
  for (const [tit, bmp] of [['Antes', st.prev.antes], ['Después', st.prev.despues]]) {
    const f = document.createElement('figure'), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', tit + ': recorte de la imagen más grande, a tamaño real');
    const cap = document.createElement('figcaption'); cap.textContent = tit; f.append(c, cap); fig.appendChild(f);
  }
  const nota = document.createElement('p'); nota.className = 'note'; nota.textContent = 'Recorte de la imagen más grande, a tamaño real.';
  div.append(fig, nota);
}

// El trabajo pesado: busca imágenes, decide, las reduce en los hilos y las sustituye en d. Devuelve estadísticas.
async function cmpTrabajo(d, nivel, bytes0, doc0) {
  const st = {reducidas: 0, conservadas: 0, fallidas: 0, saltadas: 0, prev: null};
  if (!nivel.ppp) return st;
  let parado = false;
  const hechoBusca = await cmpBuscar(await leerPdf(bytes0), () => parado);
  const lista = [...hechoBusca.imgs.values()].map(it => ({...it, ...cmpDecidir(it, nivel)}));
  // los objetos de d son otros que los de la copia que se recorrió: se busca cada imagen por su referencia
  for (const it of lista) { const o = d.context.lookup(it.ref); if (o instanceof PDFStream) it.stm = o; else it.motivo = it.motivo || 'no leída'; }
  const trabajo = lista.filter(it => !it.motivo); st.saltadas = lista.length - trabajo.length;
  if (!trabajo.length) return st;
  const lentas = trabajo.filter(it => !it.rapida);
  let dec = null; const idxLenta = new Map();
  const mayor = trabajo.reduce((a, b) => (b.bytesOrig > a.bytesOrig ? b : a));
  const hilos = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1)), pool = cmpPool(hilos), res = new Map(), enVuelo = [];
  const totalPasos = trabajo.length + hilos - 1;
  try {
    if (lentas.length) {
      for (const it of lentas) it.conMascara = d.context.lookup(it.ref).dict.has(N('SMask'));
      dec = await extDecodificador(await leerPdf(bytes0), lentas);
      lentas.forEach((it, k) => idxLenta.set(it, k));
    }
    const procesa = async it => {
      let msg, tr = [];
      if (it.rapida) {
        const c = it.stm.contents.slice(); msg = {jpeg: c, w: it.w, h: it.h}; tr = [c.buffer];
      } else {
        const px = await cmpPixeles(dec, idxLenta.get(it), it);
        if (!px) { st.fallidas++; return; }
        msg = px.bitmap ? {bitmap: px.bitmap, w: px.w, h: px.h, alfaBmp: px.alfa} : {raw: px.raw, w: px.w, h: px.h};
        tr = px.bitmap ? [px.bitmap] : [px.raw.data.buffer];
      }
      Object.assign(msg, {nw: it.nw, nh: it.nh, q: nivel.q}); if (it === mayor) msg.prev = {cw: 260, ch: 170};
      const r = await pool.enviar(msg, tr);
      if (r.error) { st.fallidas++; return; }
      if (r.prev) { const a = r.prev.antes, b = r.prev.despues; r.prev = {antes: await createImageBitmap(a), despues: await createImageBitmap(b)}; }
      const nuevo = r.jpeg.length + (r.alfa ? r.alfa.length : 0);
      if (nuevo >= it.bytesOrig * .97) { st.conservadas++; if (r.prev) { r.prev.antes.close(); r.prev.despues.close(); } return; }      // nunca más grande que el original
      res.set(it, r); if (r.prev) { if (st.prev) { st.prev.antes.close(); st.prev.despues.close(); } st.prev = r.prev; }
    };
    const r = await tarea({titulo: 'Comprimiendo las imágenes', total: totalPasos, unidad: 'Imagen', cancelar: () => { parado = true; }, paso: async i => {
      if (parado) return;
      if (i < trabajo.length) enVuelo.push(procesa(trabajo[i]));
      if (enVuelo.length >= hilos) await enVuelo.shift();       // como mucho un trabajo por hilo a la vez
    }});
    let fallo = r.error; for (const p of enVuelo) { try { await p; } catch (e) { fallo = fallo || e; } }
    if (r.cancelado) throw aviso('Cancelado. El PDF no cambió.');
    if (fallo) throw fallo;
  } finally { pool.cerrar(); if (dec) dec.destroy().catch(() => {}); }
  for (const [it, r] of res) { cmpReemplazar(d, it, r); st.reducidas++; }
  if (st.prev && ![...res.keys()].includes(mayor)) { st.prev.antes.close(); st.prev.despues.close(); st.prev = null; }
  return st;
}

// ---------- Reparar PDF ----------
// Cuenta las páginas que pdf.js puede leer: {total, malas: [n...]}; una página sin nada que dibujar o que da error cuenta como mala.
async function repAnalizar(data, alAvanzar) {
  let d; try { d = await pdfjsLib.getDocument({data: data.slice(), isEvalSupported: false, standardFontDataUrl: FUENTES_STD, stopAtErrors: false}).promise; } catch { return {total: 0, malas: [], abre: false}; }
  const malas = []; let total = 0;
  try {
    total = d.numPages;
    for (let n = 1; n <= total; n++) {
      if (alAvanzar && alAvanzar(n, total) === false) break;
      try { const p = await d.getPage(n), ol = await p.getOperatorList(); if (!ol.fnArray.length) malas.push(n); p.cleanup(); } catch { malas.push(n); }
      if (n % 8 === 0) await new Promise(r => setTimeout(r));
    }
  } catch { /* total ya vale lo que se pudo */ } finally { d.destroy().catch(() => {}); }
  return {total, malas, abre: true};
}
// Quita del árbol de páginas lo que apunta a objetos que no existen (archivo cortado): así lo que sí está se puede abrir
function repPodar(d) {
  const poda0 = n => { try { const poda = (m, p) => { const k = m.lookupMaybe(N('Kids'), PDFArray); if (!k || p > 20) return 0; let t = 0; for (let i = k.size() - 1; i >= 0; i--) { const h = d.context.lookupMaybe(k.get(i), PDFDict); if (!h) { k.remove(i); continue; } if (String(h.get(N('Type'))) === '/Pages') { const c = poda(h, p + 1); if (!c) { k.remove(i); continue; } t += c; } else t++; } m.set(N('Count'), PDFNumber.of(t)); return t; }; poda(n, 0); } catch { /* se rehace abajo */ } };
  const cx = d.context; let raiz = null;
  try { raiz = d.catalog.lookupMaybe(N('Pages'), PDFDict); } catch { /* sin raíz */ }
  const vacia = () => { try { return !raiz || !paginasVivas(d).length; } catch { return true; } };
  if (!raiz || (poda0(raiz), vacia())) {                                            // el árbol de páginas estaba en la parte que falta: se rehace con las páginas que sí quedan, por orden de objeto
    const pags = [];
    for (const [ref, o] of cx.enumerateIndirectObjects()) if (o instanceof PDFDict && String(o.get(N('Type'))) === '/Page') pags.push(ref);
    if (!pags.length) return;
    pags.sort((x, y) => x.objectNumber - y.objectNumber);
    const kids = cx.obj(pags); raiz = cx.obj({Type: 'Pages', Kids: kids, Count: pags.length});
    const rref = cx.register(raiz);
    for (const r of pags) cx.lookup(r, PDFDict).set(N('Parent'), rref);
    d.catalog.set(N('Pages'), rref); return;
  }
  const poda = (n, prof) => {
    const kids = n.lookupMaybe(N('Kids'), PDFArray); if (!kids || prof > 20) return 0;
    let total = 0;
    for (let i = kids.size() - 1; i >= 0; i--) {
      const k = cx.lookupMaybe(kids.get(i), PDFDict);
      if (!k) { kids.remove(i); continue; }
      if (String(k.get(N('Type'))) === '/Pages') { const c = poda(k, prof + 1); if (!c) { kids.remove(i); continue; } total += c; } else total++;
    }
    n.set(N('Count'), PDFNumber.of(total)); return total;
  };
  poda(raiz, 0);
}
const repLista = n => n.length === 1 ? 'La página ' + n[0] : 'Las páginas ' + (n.length > 6 ? n.slice(0, 6).join(', ') + '…' : n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1]);
function repInforme(inf) {
  const buenas = inf.total - inf.malas.length;
  if (inf.cortado) return `Recuperé ${buenas} ${buenas === 1 ? 'página' : 'páginas'}. Al archivo le faltaba el final, así que puede que falten páginas.` + (inf.malas.length ? ` ${repLista(inf.malas)} ${inf.malas.length === 1 ? 'estaba vacía o dañada' : 'estaban vacías o dañadas'}.` : '');
  if (!inf.malas.length) return inf.total === 1 ? 'Recuperé la página.' : `Recuperé las ${inf.total} páginas.`;
  return `Recuperé ${buenas} de ${inf.total} páginas. ${repLista(inf.malas)} ${inf.malas.length === 1 ? 'estaba vacía o dañada' : 'estaban vacías o dañadas'}.`;
}
// Abre el resultado como documento nuevo, sin ruta (Ctrl+S pide «Guardar como»)
async function repAbrir(data, nombre, ocr) {
  const prev = {soloLectura, claveLect}; soloLectura = ''; claveLect = undefined;
  try { await nuevo(data, nombre); } catch (e) { ({soloLectura, claveLect} = prev); throw e; }
  cif = null; cifSucio = false; rutaAbierta = null; await api.setPath(null); savedBytes = null; titulo(); pintarSel(); pintarAviso();
  if (ocr) setTimeout(() => ocrAbrir(), 300);
}
const repNombre = n => n.replace(/\.pdf$/i, '') + '-reparado.pdf';
// Reconstruye cada página como imagen (200 ppp) con lo que pdf.js pueda dibujar
async function repRasterizar(data) {
  const d = await pdfjsLib.getDocument({data: data.slice(), isEvalSupported: false, standardFontDataUrl: FUENTES_STD, stopAtErrors: false}).promise;
  const out = await crearPdf(), malas = []; let parado = false;
  try {
    const total = d.numPages;
    const r = await tarea({titulo: 'Reconstruyendo las páginas', total, cancelar: () => { parado = true; }, paso: async i => {
      try {
        const p = await d.getPage(i + 1), vp1 = p.getViewport({scale: 1}), k = Math.min(200 / 72, 7000 / Math.max(vp1.width, vp1.height)), vp = p.getViewport({scale: k});
        const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise;
        const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .85)); cv.width = cv.height = 1;
        const im = await out.embedJpg(new Uint8Array(await blob.arrayBuffer())), pg = out.addPage([vp1.width, vp1.height]);
        pg.drawImage(im, {x: 0, y: 0, width: vp1.width, height: vp1.height}); p.cleanup();
      } catch { malas.push(i + 1); }
    }});
    if (r.cancelado || parado) throw aviso('Cancelado.');
    if (!out.getPageCount()) throw aviso('No pude leer ninguna página de este archivo.');
    return {data: await out.save({updateFieldAppearances: false}), total, malas};
  } finally { d.destroy().catch(() => {}); }
}

// f = {name, data}; auto = true cuando se ofrece al fallar la apertura
function repararDialogo(f, auto) {
  const nombre = f.name || 'documento.pdf';
  const finaliza = async (data, inf, via) => {
    if (inf.malas.length && via !== 'img') {            // las páginas ilegibles quedan en blanco: así el archivo resultante no arrastra flujos corruptos
      try { const d = await leerPdf(data, {throwOnInvalidObject: false}), cx = d.context; for (const n of inf.malas) d.getPage(n - 1).node.set(N('Contents'), cx.register(cx.flateStream(new Uint8Array(0)))); limpiarHuerfanos(d); data = await d.save({updateFieldAppearances: false}); } catch { /* se queda como está */ }
    }
    const ocr = $('rp-ocr') && $('rp-ocr').checked;
    await repAbrir(data, repNombre(nombre), ocr);
    toast(repInforme(inf) + (inf.mas ? ` Se podrían recuperar ${inf.mas} ${inf.mas === 1 ? 'página más' : 'páginas más'} dibujándolas como imágenes: vuelve a repararlo y elige «Reconstruir como imágenes».` : '') + (via === 'img' ? ' Las páginas son imágenes: no se puede seleccionar el texto.' : ''));
  };
  const masPorImagen = async inf => {                   // ¿pdf.js lee más páginas del original que las que quedaron tras reparar la estructura? Se avisa
    try { const i2 = await repAnalizar(f.data), mas = i2.abre ? (i2.total - i2.malas.length) - (inf.total - inf.malas.length) : 0; if (mas > 0) inf.mas = mas; } catch { /* sin aviso */ }
  };
  const porImagenes = async inf2 => {
    const r = await repRasterizar(f.data), inf = {total: r.total, malas: [...new Set([...r.malas, ...((inf2 && inf2.malas) || [])])].sort((a, b) => a - b)};
    await finaliza(r.data, inf, 'img');
  };
  dialogo({titulo: auto ? 'Este PDF parece dañado' : 'Reparar PDF', verbo: 'Intentar repararlo', ancho: 480, cuerpo: box => {
    campos(box, `<p>${auto ? `«${esc(nombre)}» no se pudo abrir. ¿Intento repararlo?` : `Voy a intentar reconstruir «${esc(nombre)}».`}</p>
      <p class="note">Primero reconstruyo la estructura del archivo. Si no basta, puedo dibujar cada página como imagen. El resultado se abre como un documento nuevo y tu archivo original no se toca.</p>
      <label class="rad"><input type="checkbox" id="rp-ocr">Reconocer el texto (OCR) al terminar, por si quedan páginas como imagen</label>`);
  }, ok: async () => {
    const q = await api.qpdfRepair({data: f.data});                                   // paso 1: qpdf reconstruye la tabla de referencias
    if (q && q.data) {
      const inf = await repAnalizar(q.data);
      if (inf.abre && inf.total > inf.malas.length) { await masPorImagen(inf); await finaliza(q.data, inf, 'qpdf'); return; }
    }
    for (const cortar of [false, true]) {                                            // paso 1b: pdf-lib lee los objetos uno tras otro sin fiarse de la xref; si no puede, se corta tras el último «endobj» (descarga a medias, basura al final)
      try {
        let datos = f.data;
        if (cortar) { const k = new TextDecoder('latin1').decode(datos).lastIndexOf('endobj'); if (k < 0) break; datos = new Uint8Array([...datos.subarray(0, k + 6), ...new TextEncoder().encode('\n%%EOF\n')]); const t = new TextDecoder('latin1').decode(datos), m = /\/Pages\s+(\d+)\s+(\d+)\s+R/.exec(t); if (m && !new RegExp('(^|[\\r\\n])' + m[1] + '\\s+' + m[2] + '\\s+obj').test(t)) datos = new Uint8Array([...datos.subarray(0, datos.length - 7), ...new TextEncoder().encode(`\n${m[1]} ${m[2]} obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n%%EOF\n`)]); }
        const d = await leerPdf(datos, {throwOnInvalidObject: false}); repPodar(d);
        const out = await (await leerPdf(await d.save({updateFieldAppearances: false, addDefaultPage: false}), {throwOnInvalidObject: false})).save({updateFieldAppearances: false}), inf = await repAnalizar(out);   // se guarda y se vuelve a leer: así el árbol rehecho es de verdad un árbol de páginas
        if (inf.abre && inf.total > inf.malas.length) { inf.cortado = cortar && !/%%EOF/.test(new TextDecoder('latin1').decode(f.data.subarray(Math.max(0, f.data.length - 1024)))); await masPorImagen(inf); await finaliza(out, inf, 'pdflib'); return; }
      } catch { /* se prueba lo siguiente */ }
    }
    // paso 2: ni qpdf ni pdf.js bastan con la estructura
    const inf2 = await repAnalizar(f.data);
    if (!inf2.abre || !inf2.total || inf2.total === inf2.malas.length) return 'No pude recuperar nada de este archivo: está demasiado dañado.';
    return {verbo: 'Reconstruir como imágenes', ok: () => porImagenes(inf2), info: `No pude arreglar la estructura, pero puedo leer ${inf2.total - inf2.malas.length} de ${inf2.total} páginas. Si sigues, cada página se dibuja como una imagen (se pierde el texto seleccionable, los enlaces y los campos).`};
  }});
}
