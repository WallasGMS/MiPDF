'use strict';
// Imágenes ↔ PDF (T4). Se carga la primera vez que se usa (imgCargar en app.js) y comparte el ámbito global con app.js: dialogo, editar, enDoc, pdf, bytes,
// campos, tarea, aviso, crearPdf, nuevo, api... Todo es local.
//  - Una JPEG se incrusta TAL CUAL (los bytes del archivo, sin recomprimir). Su orientación EXIF se corrige al dibujarla (matriz de la página), no en los píxeles.
//  - PNG se incrusta como PNG (pdf-lib guarda el alfa como máscara) sobre un fondo blanco. WEBP, BMP y GIF (primer fotograma) se decodifican con
//    createImageBitmap y se reescriben como JPEG (fotos) o PNG (si tienen transparencia).

const IM_TAM = {a4: [595.28, 841.89], carta: [612, 792], oficio: [612, 936]};
const IM_MARGEN = {0: 0, 10: 72 * 10 / 25.4, 25: 72 * 25 / 25.4};
const IM_MAX_LADO = 16000, IM_MAX_PX = 1.2e8;

// ---------- lectura de cabeceras ----------
// JPEG -> {w, h, comps, orient} o null. orient es la etiqueta EXIF Orientation (1 si no hay).
function imJpeg(u) {
  if (!(u[0] === 0xFF && u[1] === 0xD8)) return null;
  let i = 2, orient = 1, w = 0, h = 0, comps = 0;
  while (i + 4 <= u.length) {
    if (u[i] !== 0xFF) { i++; continue; }
    const m = u[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    if (m === 0xD9 || m === 0xDA) break;
    const len = (u[i + 2] << 8) | u[i + 3];
    if (len < 2) break;
    if (m === 0xE1 && len >= 16 && u[i + 4] === 0x45 && u[i + 5] === 0x78 && u[i + 6] === 0x69 && u[i + 7] === 0x66 && u[i + 8] === 0 && u[i + 9] === 0) orient = imExif(u, i + 10, Math.min(u.length, i + 2 + len)) || 1;
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { h = (u[i + 5] << 8) | u[i + 6]; w = (u[i + 7] << 8) | u[i + 8]; comps = u[i + 9]; }
    i += 2 + len;
  }
  return w && h ? {w, h, comps, orient} : null;
}
function imExif(u, t0, fin) {                              // cabecera TIFF dentro del APP1: orientación de la primera lista de etiquetas (IFD0)
  const little = u[t0] === 0x49 && u[t0 + 1] === 0x49, big = u[t0] === 0x4D && u[t0 + 1] === 0x4D;
  if (!little && !big) return 0;
  const r16 = o => o + 2 <= fin ? (little ? u[o] | (u[o + 1] << 8) : (u[o] << 8) | u[o + 1]) : 0;
  const r32 = o => o + 4 <= fin ? (little ? (u[o] | (u[o + 1] << 8) | (u[o + 2] << 16) | (u[o + 3] << 24)) >>> 0 : ((u[o] << 24) | (u[o + 1] << 16) | (u[o + 2] << 8) | u[o + 3]) >>> 0) : 0;
  if (r16(t0 + 2) !== 42) return 0;
  const ifd = t0 + r32(t0 + 4), n = r16(ifd);
  for (let k = 0; k < n && k < 64; k++) {
    const e = ifd + 2 + k * 12;
    if (r16(e) === 0x0112) { const v = r16(e + 8); return v >= 1 && v <= 8 ? v : 0; }
  }
  return 0;
}
// PNG -> {w, h, alfa} o null
function imPng(u) {
  if (!(u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47) || u.length < 33) return null;
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), tipo = u[25];
  let alfa = tipo === 4 || tipo === 6;
  for (let i = 33; !alfa && i + 8 <= u.length;) {         // la transparencia por paleta va en el trozo tRNS, antes de los datos
    const len = v.getUint32(i), t = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
    if (t === 'tRNS') alfa = true;
    if (t === 'IDAT' || t === 'IEND') break;
    i += 12 + len;
  }
  return {w: v.getUint32(16), h: v.getUint32(20), alfa};
}
const imTipo = u => imJpeg(u) ? 'jpg' : imPng(u) ? 'png' : 'otro';
const imSinExt = n => String(n).replace(/\.[^.]+$/, '');

// ---------- incrustar una imagen en un PDF ----------
// -> {img, w, h, orient, alfa}. Para JPEG y PNG se usan los bytes originales; lo demás (o lo que pdf-lib no pueda leer) pasa por createImageBitmap.
async function imIncrustar(d, it) {
  const u = it.data, jp = imJpeg(u), pn = jp ? null : imPng(u);
  if (jp) { try { return {img: await d.embedJpg(u), w: jp.w, h: jp.h, orient: jp.orient, alfa: false}; } catch { /* se prueba abajo */ } }
  if (pn) { try { const img = await d.embedPng(u); return {img, w: img.width, h: img.height, orient: 1, alfa: pn.alfa}; } catch { /* se prueba abajo */ } }
  let bmp;
  try { bmp = await createImageBitmap(new Blob([u]), {imageOrientation: 'from-image'}); } catch { throw aviso(`No se pudo leer «${it.name}». Quítala de la lista y vuelve a intentarlo.`); }
  try {
    const k = Math.min(1, IM_MAX_LADO / Math.max(bmp.width, bmp.height), Math.sqrt(IM_MAX_PX / (bmp.width * bmp.height)));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', {willReadFrequently: true}); cx.drawImage(bmp, 0, 0, w, h);
    const px = cx.getImageData(0, 0, w, h).data; let alfa = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { alfa = true; break; }
    const blob = await new Promise(r => cv.toBlob(r, alfa ? 'image/png' : 'image/jpeg', .92)); cv.width = cv.height = 0;
    if (!blob) throw aviso(`«${it.name}» es demasiado grande para procesarla en esta computadora.`);
    const data = new Uint8Array(await blob.arrayBuffer());
    return {img: alfa ? await d.embedPng(data) : await d.embedJpg(data), w, h, orient: 1, alfa};
  } finally { bmp.close(); }
}
// Pasa de la imagen guardada (u, v: de 0 a 1, v hacia arriba) a la imagen ya derecha (p, q) según EXIF; luego gira rot grados a la derecha.
function imPosicion(orient, rot, u, v) {
  let p, q;
  switch (orient) {
    case 2: p = 1 - u; q = v; break;
    case 3: p = 1 - u; q = 1 - v; break;
    case 4: p = u; q = 1 - v; break;
    case 5: p = 1 - v; q = 1 - u; break;
    case 6: p = v; q = 1 - u; break;
    case 7: p = v; q = u; break;
    case 8: p = 1 - v; q = u; break;
    default: p = u; q = v;
  }
  for (let k = 0; k < ((rot / 90) % 4 + 4) % 4; k++) [p, q] = [q, 1 - p];     // un giro de 90° a la derecha
  return [p, q];
}
// Añade UNA página con la imagen. o = {tam: 'fit'|'a4'|'carta'|'oficio', ori: 'auto'|'v'|'h', m: puntos}
async function imPagina(d, it, o) {
  const e = await imIncrustar(d, it), rot = ((it.rot || 0) % 360 + 360) % 360;
  let dw = e.orient >= 5 ? e.h : e.w, dh = e.orient >= 5 ? e.w : e.h;
  if (rot === 90 || rot === 270) [dw, dh] = [dh, dw];
  const m = o.m || 0; let pw, ph, s;
  if (o.tam === 'fit') {
    s = Math.min(.75, 1200 / Math.max(dw, dh));
    if (Math.min(dw, dh) * s + 2 * m < 144) s = (144 - 2 * m) / Math.min(dw, dh);          // un icono de 32 px no debe dar una página de 24 pt: mínimo ~2 pulgadas de lado corto
    s = Math.min(s, (14000 - 2 * m) / Math.max(dw, dh)); pw = dw * s + 2 * m; ph = dh * s + 2 * m;
  }     // 96 ppp, con tope: el PDF admite páginas de hasta 14 400 pt
  else {
    [pw, ph] = o.tam === 'actual' ? o.pag : IM_TAM[o.tam];
    if (o.tam !== 'actual' && ((o.ori === 'h') || (o.ori === 'auto' && dw > dh))) [pw, ph] = [ph, pw];
    s = Math.min((pw - 2 * m) / dw, (ph - 2 * m) / dh);
  }
  const W = dw * s, H = dh * s, x = (pw - W) / 2, y = (ph - H) / 2, pag = d.addPage([pw, ph]);
  if (e.alfa) pag.drawRectangle({x, y, width: W, height: H, color: rgb(1, 1, 1)});          // la transparencia se ve sobre blanco
  const p00 = imPosicion(e.orient, rot, 0, 0), p10 = imPosicion(e.orient, rot, 1, 0), p01 = imPosicion(e.orient, rot, 0, 1);
  const a = (p10[0] - p00[0]) * W, b = (p10[1] - p00[1]) * H, c = (p01[0] - p00[0]) * W, dd = (p01[1] - p00[1]) * H;
  const clave = pag.node.newXObject('Image', e.img.ref);
  pag.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(a, b, c, dd, x + p00[0] * W, y + p00[1] * H), PDFLib.drawObject(clave), PDFLib.popGraphicsState());
}
// Todas las imágenes en `d`, con barra de progreso y Cancelar. Lanza aviso si se cancela.
async function imConstruir(d, items, o) {
  let parado = false;
  const r = await tarea({titulo: 'Creando las páginas', total: items.length, unidad: 'Imagen', cancelar: () => { parado = true; }, paso: async i => { if (!parado) await imPagina(d, items[i], o); }});
  if (r.error) throw r.error;
  if (r.cancelado) throw aviso('Cancelado. No se cambió nada.');
}
const imFijar = () => {                                   // mientras haya un diálogo abierto, abrir otro PDF se deja en cola (ver ocrEspera)
  ocrAbierto = true;
  DT.addEventListener('close', () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; if (f) setTimeout(f, 0); }, {once: true});
};

// ---------- 1. JPG, PNG, WEBP, BMP y GIF a PDF ----------
async function imgsAPdf(anadir) {
  if (anadir && !pdf) return;
  let imPagActual = null; if (anadir && typeof pdf !== 'undefined' && pdf) { try { const vp = (await pdf.getPage(curPage + 1)).getViewport({scale: 1}); imPagActual = [vp.width, vp.height]; } catch { imPagActual = null; } }
  const imgs = [], avisos = []; let foco = 0, cerrado = false, cola = [], activos = 0, mTocado = false;
  const traer = async () => {
    const r = await api.openFiles({filtro: 'imagen', multi: true}); if (!r) return false;
    for (const f of r.files || []) imgs.push({name: f.name, data: f.data, rot: 0, tipo: imTipo(f.data), cv: null});
    avisos.length = 0; avisos.push(...(r.errors || []));
    return true;
  };
  if (!await traer()) return;
  if (!imgs.length) return toast(avisos[0] ? 'No se pudo usar la imagen: ' + avisos[0] : 'No elegiste ninguna imagen');
  // Miniaturas: en segundo plano y de dos en dos, para que el diálogo salga de inmediato aunque sean 50 fotos de 12 Mpx.
  const miniatura = async it => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; it.cv = cv; cv.setAttribute('aria-hidden', 'true'); if (it.li) { const cj = it.li.querySelector('.imcaja'); if (cj) { cv.style.transform = it.rot ? `rotate(${it.rot}deg)` : ''; cj.appendChild(cv); } }
    try {
      const jp = it.tipo === 'jpg' ? imJpeg(it.data) : null, pn = it.tipo === 'png' ? imPng(it.data) : null, inf = jp || pn;
      let dw = inf ? (jp && jp.orient >= 5 ? jp.h : inf.w) : 0, dh = inf ? (jp && jp.orient >= 5 ? jp.w : inf.h) : 0, bmp;
      const op = {imageOrientation: 'from-image', resizeQuality: 'low'};
      if (dw && dh) { if (dw >= dh) op.resizeWidth = Math.min(dw, 160); else op.resizeHeight = Math.min(dh, 160); }
      bmp = await createImageBitmap(new Blob([it.data]), op);
      const k = Math.min(96 / bmp.width, 96 / bmp.height), w = bmp.width * k, h = bmp.height * k, cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect((96 - w) / 2, (96 - h) / 2, w, h); cx.drawImage(bmp, (96 - w) / 2, (96 - h) / 2, w, h); bmp.close();
    } catch { it.mala = true; const cx = cv.getContext('2d'); cx.fillStyle = '#8884'; cx.fillRect(0, 0, 96, 96); }
    it.listo = true; const li = it.li; if (li) { li.classList.toggle('mala', !!it.mala); }
  };
  const bombea = () => {
    while (activos < 2 && cola.length && !cerrado) {
      const it = cola.shift(); activos++; miniatura(it).finally(() => { activos--; bombea(); });
    }
  };
  const anuncia = t => { const e = $('im-av'); if (e) e.textContent = t; };
  const pinta = enfocar => {
    const ul = $('im-grid'); if (!ul) return; ul.replaceChildren();
    foco = Math.max(0, Math.min(foco, imgs.length - 1));
    imgs.forEach((it, k) => {
      if (!it.cv && !it.pedida) { it.pedida = true; cola.push(it); }
      const li = document.createElement('li'); it.li = li; li.setAttribute('role', 'option'); li.tabIndex = k === foco ? 0 : -1; li.draggable = true; li.dataset.k = k;
      li.setAttribute('aria-selected', k === foco ? 'true' : 'false');
      li.setAttribute('aria-label', `${k + 1} de ${imgs.length}: ${it.name}${it.rot ? ', girada ' + it.rot + ' grados' : ''}`);
      const caja = document.createElement('div'); caja.className = 'imcaja';
      if (it.cv) { it.cv.style.transform = it.rot ? `rotate(${it.rot}deg)` : ''; caja.appendChild(it.cv); }
      const num = Object.assign(document.createElement('b'), {textContent: k + 1}), nom = Object.assign(document.createElement('small'), {textContent: it.name, title: it.name});
      li.append(caja, num, nom); ul.appendChild(li);
      li.onfocus = () => { foco = k; };
      li.onclick = () => { foco = k; for (const o of ul.children) { const e = +o.dataset.k === k; o.tabIndex = e ? 0 : -1; o.setAttribute('aria-selected', e ? 'true' : 'false'); } actualiza(); };
      li.ondragstart = e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(k)); li.classList.add('arrastra'); };
      li.ondragend = () => { li.classList.remove('arrastra'); for (const o of ul.children) o.classList.remove('sobre'); };
      li.ondragover = e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; li.classList.add('sobre'); };
      li.ondragleave = () => li.classList.remove('sobre');
      li.ondrop = e => { e.preventDefault(); const de = +e.dataTransfer.getData('text/plain'); if (Number.isInteger(de) && de !== k) mover(de, k); };
    });
    bombea();
    $('im-av').textContent = avisos.length ? 'No se pudieron usar: ' + avisos.join('; ') + '.' : '';
    actualiza();
    if (enfocar && ul.children[foco]) ul.children[foco].focus();
  };
  const actualiza = () => {
    const n = imgs.length, a = $('im-sub'); if (!a) return;
    $('im-ant').disabled = foco <= 0; $('im-sig').disabled = foco >= n - 1; $('im-gir').disabled = !n; $('im-quita').disabled = !n; $('tok').disabled = !n;
    $('im-cuenta').textContent = n === 1 ? '1 imagen' : n + ' imágenes';
    const un = $('im-s'); if (un) { un.disabled = n < 2; if (n < 2) un.value = 'uno'; }
  };
  const mover = (de, a) => {
    const [x] = imgs.splice(de, 1); imgs.splice(a, 0, x); foco = a; pinta(true);
    anuncia(`Imagen movida a la posición ${a + 1} de ${imgs.length}.`);
  };
  const gira = d => { const it = imgs[foco]; if (!it) return; it.rot = (it.rot + d + 360) % 360; if (it.cv) it.cv.style.transform = it.rot ? `rotate(${it.rot}deg)` : ''; pinta(true); anuncia(`Imagen ${foco + 1} girada: ${it.rot} grados.`); };
  const quita = () => { if (!imgs.length) return; const [x] = imgs.splice(foco, 1); cola = cola.filter(c => c !== x); pinta(true); anuncia('Imagen quitada. Quedan ' + imgs.length + '.'); };
  imFijar(); DT.addEventListener('close', () => { cerrado = true; cola = []; }, {once: true});
  dialogo({titulo: anadir ? 'Añadir imágenes como páginas' : 'Crear PDF desde imágenes', verbo: anadir ? 'Añadir las páginas' : 'Crear PDF', ancho: 600, cuerpo: box => {
    const f = campos(box, `<div class="fld" id="im-sub"><span id="im-l">Imágenes, en el orden en que quedarán <small id="im-cuenta"></small></span>
      <div class="imbarra" role="toolbar" aria-label="Acciones sobre la imagen elegida">
        <button type="button" class="btn ic" id="im-ant" title="Mover antes (Alt + flecha izquierda)" aria-label="Mover la imagen elegida antes">${icono('left')}</button>
        <button type="button" class="btn ic" id="im-sig" title="Mover después (Alt + flecha derecha)" aria-label="Mover la imagen elegida después">${icono('right')}</button>
        <button type="button" class="btn ic" id="im-gir" title="Girar 90° (R)" aria-label="Girar la imagen elegida 90 grados">${icono('rotate')}</button>
        <button type="button" class="btn ic" id="im-quita" title="Quitar (Supr)" aria-label="Quitar la imagen elegida">${icono('trash')}</button>
        <button type="button" class="btn" id="im-mas">${icono('plus')}Añadir más</button></div>
      <ul id="im-grid" class="igrid" role="listbox" aria-labelledby="im-l" aria-orientation="horizontal"></ul>
      <p class="note" id="im-av" role="status" aria-live="polite"></p></div>
      <div class="two"><label class="fld"><span>Tamaño de página</span><select id="im-t">${anadir && imPagActual ? '<option value="actual">Como la página actual</option>' : ''}<option value="fit">Ajustar a la imagen</option><option value="a4">A4</option><option value="carta">Carta</option><option value="oficio">Oficio</option></select></label>
      <label class="fld"><span>Orientación</span><select id="im-o"><option value="auto">Automática</option><option value="v">Vertical</option><option value="h">Horizontal</option></select></label></div>
      <div class="two"><label class="fld"><span>Margen</span><select id="im-m"><option value="0">Ninguno</option><option value="10">Pequeño (10 mm)</option><option value="25">Grande (25 mm)</option></select></label>
      ${anadir ? '<div></div>' : '<label class="fld"><span>Resultado</span><select id="im-s"><option value="uno">Un PDF con todas</option><option value="cada">Un PDF por imagen</option></select></label>'}</div>`);
    const ul = $('im-grid');
    if (anadir && imPagActual) { $('im-t').value = 'actual'; $('im-m').value = '10'; }
    $('im-t').onchange = () => { const fit = $('im-t').value === 'fit' || $('im-t').value === 'actual'; $('im-o').disabled = fit; if (!mTocado) $('im-m').value = $('im-t').value === 'fit' ? '0' : '10'; };
    $('im-m').onchange = () => { mTocado = true; };
    $('im-o').disabled = true; 
    $('im-ant').onclick = () => { if (foco > 0) mover(foco, foco - 1); };
    $('im-sig').onclick = () => { if (foco < imgs.length - 1) mover(foco, foco + 1); };
    $('im-gir').onclick = () => gira(90);
    $('im-quita').onclick = quita;
    $('im-mas').onclick = async () => { const n0 = imgs.length; if (await traer()) { if (imgs.length > n0) foco = n0; pinta(false); } };
    ul.onkeydown = e => {
      const k = e.key, n = imgs.length; if (!n) return;
      const sueltas = !e.ctrlKey && !e.metaKey;
      if (e.altKey && (k === 'ArrowLeft' || k === 'ArrowUp')) { e.preventDefault(); if (foco > 0) mover(foco, foco - 1); }
      else if (e.altKey && (k === 'ArrowRight' || k === 'ArrowDown')) { e.preventDefault(); if (foco < n - 1) mover(foco, foco + 1); }
      else if (sueltas && (k === 'ArrowLeft' || k === 'ArrowUp')) { e.preventDefault(); foco = Math.max(0, foco - 1); ul.children[foco].focus(); pintaFoco(); }
      else if (sueltas && (k === 'ArrowRight' || k === 'ArrowDown')) { e.preventDefault(); foco = Math.min(n - 1, foco + 1); ul.children[foco].focus(); pintaFoco(); }
      else if (k === 'Home') { e.preventDefault(); foco = 0; ul.children[0].focus(); pintaFoco(); }
      else if (k === 'End') { e.preventDefault(); foco = n - 1; ul.children[n - 1].focus(); pintaFoco(); }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); quita(); }
      else if ((k === 'r' || k === 'R') && sueltas && !e.altKey) { e.preventDefault(); gira(e.shiftKey ? -90 : 90); }
    };
    const pintaFoco = () => { for (const o of ul.children) { const e = +o.dataset.k === foco; o.tabIndex = e ? 0 : -1; o.setAttribute('aria-selected', e ? 'true' : 'false'); } actualiza(); };
    pinta(false); setTimeout(() => { const l = $('im-grid'); if (l && l.children[0] && DT.open) l.children[0].focus(); }, 0);       // dialogo() enfoca el primer campo justo después de montar el cuerpo
  }, ok: async () => {
    if (!imgs.length) return 'Elige al menos una imagen.';
    const o = {tam: $('im-t').value, ori: $('im-o').value, m: IM_MARGEN[$('im-m').value] || 0, pag: imPagActual}, n = imgs.length, cada = !anadir && $('im-s').value === 'cada' && n > 1;
    const items = imgs.map(i => ({name: i.name, data: i.data, rot: i.rot}));
    if (anadir) {
      const dc = pdf, bc = bytes;
      return enDoc(async d => { if (pdf !== dc || bytes !== bc) throw aviso('El documento cambió mientras se añadían las imágenes. No se hizo nada.'); await imConstruir(d, items, o); }, n === 1 ? 'Se añadió 1 página' : `Se añadieron ${n} páginas`);
    }
    if (cada) return imPorSeparado(items, o);
    if (!await confirmarCambios()) return false;
    const d = await crearPdf(); await imConstruir(d, items, o);
    await enTurno(async () => {
      const out = await d.save(), prev = {soloLectura, claveLect}; soloLectura = ''; claveLect = undefined;     // es un documento nuevo: nada del anterior (protección, solo lectura, ruta) se hereda
      try { await nuevo(out, n === 1 ? imSinExt(items[0].name) + '.pdf' : 'Imágenes.pdf'); } catch (e) { ({soloLectura, claveLect} = prev); throw e; }
      cif = null; cifSucio = false; rutaAbierta = null;
      await api.setPath(null); savedBytes = null; titulo(); pintarSel(); pintarAviso();     // documento nuevo sin ruta: Ctrl+S pedirá «Guardar como»
      toast(n === 1 ? 'PDF creado. Guárdalo con Ctrl+S' : `PDF creado con ${n} páginas. Guárdalo con Ctrl+S`);
    });
  }});
}
// Un PDF por imagen: cada uno se guarda al terminar (carpeta pedida una sola vez); no toca el documento abierto.
async function imPorSeparado(items, o) {
  const ini = await api.saveGenIni(items.length, {tipo: 'propio', base: imSinExt(items[0].name), ext: 'pdf'});
  if (ini.error) return ini.error; if (!ini.ok) return false;
  let parado = false, n = 0, err = null;
  try {
    const r = await tarea({titulo: 'Creando los PDF', total: items.length, unidad: 'Imagen', cancelar: () => { parado = true; }, paso: async i => {
      const d = await crearPdf(); await imPagina(d, items[i], o);
      const w = await api.saveGenLote([{tipo: 'propio', base: imSinExt(items[i].name), ext: 'pdf', data: await d.save()}]);
      if (w.error) { err = w.error; throw new Error(w.error); } n += w.n;
    }});
    if (r.error) return err || r.error.userMsg || 'No se pudo crear uno de los PDF.';
    if (r.cancelado) { toast(n ? `Cancelado. Se guardaron ${n} de ${items.length} PDF.` : 'Cancelado. No se guardó nada.'); return false; }
  } finally { api.saveGenFin().catch(() => {}); }
  toast(n === 1 ? '1 PDF guardado' : `${n} PDF guardados`);
}

// ---------- 2. PDF a imágenes (PNG o JPG) ----------
function pdfAImagenes() {
  if (!pdf) return;
  const n = pdf.numPages, doc0 = pdf; let tok = 0;
  imFijar();
  const indices = () => {
    const m = document.querySelector('input[name=pi-a]:checked').value;
    if (m === 'all') return [...Array(n).keys()];
    if (m === 'act') return [curPage];
    if (m === 'sel') return orden();
    const r = rangos($('pi-r').value, n); return Array.isArray(r) ? r : r;
  };
  const escalaDe = (w1, h1, ppp) => {                      // 1 pt = 1/72 pulgada; topes de lado y de megapíxeles
    let s = ppp / 72; const w = w1 * s, h = h1 * s;
    const k = Math.min(1, IM_MAX_LADO / Math.max(w, h), Math.sqrt(IM_MAX_PX / (w * h)));
    return {s: s * k, reducida: k < 1};
  };
  const toBlobCv = (cv, fmt, q) => new Promise(r => cv.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', q));
  const mide = async () => {
    const mi = ++tok, cu = $('pi-m'); if (!cu) return;
    const idx = indices();
    if (!Array.isArray(idx)) { cu.textContent = idx.error || ''; return; }
    if (!idx.length) { cu.textContent = 'No hay páginas elegidas.'; return; }
    const fmt = $('pi-f').value, ppp = +$('pi-d').value, q = +$('pi-q').value / 100;
    try {
      const p = await pdf.getPage(idx[0] + 1), b = p.getViewport({scale: 1}), {s, reducida} = escalaDe(b.width, b.height, ppp), vp = p.getViewport({scale: s});
      const px = Math.ceil(vp.width) * Math.ceil(vp.height);
      let txt = `Cada imagen medirá unos ${Math.ceil(vp.width)} × ${Math.ceil(vp.height)} px (${(px / 1e6).toLocaleString('es', {maximumFractionDigits: 1})} Mpx).`;
      if (reducida) txt += ' Se reduce al límite de 16 000 px de lado o 120 Mpx.';
      cu.textContent = txt + ' Calculando el peso…';
      // El peso se estima codificando de verdad la primera página (a menor tamaño si es enorme) y escalando por píxeles.
      await new Promise(r => setTimeout(r, 250)); if (mi !== tok) return;
      const sm = Math.min(s, Math.sqrt(3e6 / (b.width * b.height))), vm = p.getViewport({scale: sm}), cv = document.createElement('canvas');
      cv.width = Math.ceil(vm.width); cv.height = Math.ceil(vm.height);
      await p.render({canvasContext: cv.getContext('2d'), viewport: vm, background: '#fff'}).promise;
      const blob = await toBlobCv(cv, fmt, q), pxm = cv.width * cv.height; cv.width = cv.height = 0; p.cleanup();
      if (mi !== tok || !blob) return;
      const una = blob.size * (px / pxm), total = una * idx.length;
      cu.textContent = txt + ` Pesará unos ${fmtBytes(Math.round(una))} cada una${idx.length > 1 ? ` y ${fmtBytes(Math.round(total))} en total (${idx.length} páginas)` : ''}.`;
    } catch { if (mi === tok) cu.textContent = ''; }
  };
  let tiempo = 0; const retarda = () => { clearTimeout(tiempo); tiempo = setTimeout(mide, 350); };
  dialogo({titulo: 'Exportar páginas como imágenes', verbo: 'Guardar imágenes', ancho: 500, cuerpo: box => {
    const f = campos(box, `<fieldset class="fs"><legend>Páginas</legend>
      ${sel.size ? `<label class="rad"><input type="radio" name="pi-a" value="sel" checked>Páginas elegidas (${sel.size})</label>` : ''}
      <label class="rad"><input type="radio" name="pi-a" value="act"${!sel.size && n === 1 ? ' checked' : ''}>Solo la página ${curPage + 1}</label>
      <label class="rad"><input type="radio" name="pi-a" value="all"${!sel.size && n > 1 ? ' checked' : ''}>Todas (${n})</label>
      <label class="rad"><input type="radio" name="pi-a" value="rng">Rango <input type="text" id="pi-r" placeholder="1-3, 5, 8-" aria-label="Rango de páginas, por ejemplo 1-3, 5, 8-" autocomplete="off" spellcheck="false"></label></fieldset>
      <div class="two"><label class="fld"><span>Formato</span><select id="pi-f"><option value="jpg">JPG (más ligero)</option><option value="png">PNG (sin pérdida)</option></select></label>
      <label class="fld"><span>Resolución</span><select id="pi-d"><option value="72">72 ppp (pantalla)</option><option value="150" selected>150 ppp (recomendada)</option><option value="200">200 ppp</option><option value="300">300 ppp (impresión)</option><option value="600">600 ppp (muy grande)</option></select></label></div>
      <label class="fld" id="pi-qw"><span>Calidad del JPG: <output id="pi-qv">85</output> %</span><input type="range" id="pi-q" min="60" max="95" step="1" value="85" aria-label="Calidad del JPG, de 60 a 95"></label>
      <p class="note" id="pi-m" aria-live="polite"></p>
      <p class="note">Te pido una carpeta (una sola vez) y guardo un archivo por página, como ${esc(base())}-pagina-${String(1).padStart(String(n).length, '0')}.jpg. No se pisa ningún archivo.</p>`);
    const q = $('pi-q'); q.oninput = () => { $('pi-qv').textContent = q.value; retarda(); };
    $('pi-f').onchange = () => { $('pi-qw').hidden = $('pi-f').value !== 'jpg'; retarda(); };
    $('pi-d').onchange = retarda; $('pi-r').oninput = () => { document.querySelector('input[name=pi-a][value=rng]').checked = true; retarda(); };
    f.addEventListener('change', e => { if (e.target.name === 'pi-a') retarda(); });
    mide();
  }, ok: async () => {
    const idx = indices(); if (!Array.isArray(idx)) return idx.error || 'Escribe páginas entre 1 y ' + n + ', por ejemplo 1-3, 5.';
    if (!idx.length) return 'No hay páginas que exportar.';
    if (pdf !== doc0) return 'El documento cambió. Cierra este diálogo y vuelve a intentarlo.';
    const fmt = $('pi-f').value, ppp = +$('pi-d').value, q = +$('pi-q').value / 100, ancho = String(n).length, nombre = base();
    const ini = await api.saveGenIni(idx.length, {tipo: 'propio', base: `${nombre}-pagina-${String(idx[0] + 1).padStart(ancho, '0')}`, ext: fmt});
    if (ini.error) return ini.error; if (!ini.ok) return false;
    let lote = [], tam = 0, hechas = 0, err = null, parado = false, aviso1 = false;
    const vacia = async () => { if (!lote.length) return; const l = lote; lote = []; tam = 0; const r = await api.saveGenLote(l); if (r.error) { err = r.error; throw new Error(r.error); } hechas += r.n; };
    const cv = document.createElement('canvas');
    try {
      const r = await tarea({titulo: 'Guardando las páginas como imágenes', total: idx.length, unidad: 'Página', cancelar: () => { parado = true; }, paso: async k => {
        if (parado) return;
        if (pdf !== doc0) throw aviso('El documento cambió. Se paró el guardado.');
        const i = idx[k], p = await pdf.getPage(i + 1), b = p.getViewport({scale: 1}), {s, reducida} = escalaDe(b.width, b.height, ppp), vp = p.getViewport({scale: s});
        if (reducida) aviso1 = true;
        cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise; p.cleanup();
        const blob = await toBlobCv(cv, fmt, q); if (!blob) throw aviso(`No se pudo crear la imagen de la página ${i + 1}. Prueba con menos resolución.`);
        const data = new Uint8Array(await blob.arrayBuffer());
        lote.push({tipo: 'propio', base: `${nombre}-pagina-${String(i + 1).padStart(ancho, '0')}`, ext: fmt, data}); tam += data.length;
        if (tam > 24e6 || lote.length >= 20) await vacia();
      }});
      cv.width = cv.height = 0;
      if (r.error) return err || r.error.userMsg || r.error.message || 'No se pudieron guardar las imágenes.';
      if (r.cancelado) { toast(hechas ? `Cancelado. Se guardaron ${hechas} de ${idx.length} imágenes.` : 'Cancelado. No se guardó nada.'); return false; }
      await vacia();
    } catch (e) { return err || e.userMsg || 'No se pudieron guardar las imágenes. Revisa la carpeta elegida.'; }
    finally { api.saveGenFin().catch(() => {}); }
    toast((hechas === 1 ? '1 imagen guardada en la carpeta' : `${hechas} imágenes guardadas en la carpeta`) + (aviso1 ? '. Alguna se redujo al límite de tamaño.' : ''));
  }});
}
