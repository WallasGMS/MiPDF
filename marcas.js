'use strict';
// T5: marca de agua (texto o imagen), números de página y «Quitar marcas de agua de Mi PDF». Se carga al usarlos (marcasCargar en app.js).
// Todo lo que se dibuja va marcado como artefacto (/Artifact): no es contenido del documento, así que no sale al seleccionar o leer en voz alta.
//  - Marca de agua: un Form XObject por página con /PieceInfo /ADBE_CompoundType /Private /Watermark y, en la página, /Artifact <</Type/Pagination/Subtype/Watermark>> BDC … EMC.
//    Así «Quitar texto → Conservar marcas de agua» la respeta y otros programas la reconocen.
//  - Números: /Artifact <</Type/Pagination/Subtype/Footer o Header>> BDC … EMC directamente en la página.
// Los flujos que añadimos llevan /MiPDFMarca para poder quitarlos después sin tocar el resto.

const MK_N = n => String(Math.round(n * 1e4) / 1e4);
const MK_POS9 = [['tl', 'Arriba a la izquierda'], ['tc', 'Arriba al centro'], ['tr', 'Arriba a la derecha'], ['ml', 'Centro a la izquierda'], ['mc', 'Centro'], ['mr', 'Centro a la derecha'], ['bl', 'Abajo a la izquierda'], ['bc', 'Abajo al centro'], ['br', 'Abajo a la derecha']];
const MK_FUENTES = [['helv', 'Helvetica'], ['times', 'Times'], ['courier', 'Courier'], ['noto', 'Noto Sans (todos los alfabetos)']];

// Texto centrado en (cx, cy) del espacio del PDF, girado ang radianes y, si hace falta, inclinado skew grados (cursiva de Noto)
function mkTexto(font, nombre, t, size, cx, cy, ang, skew) {
  const tw = font.widthOfTextAtSize(t, size), th = font.heightAtSize(size, {descender: false}), co = Math.cos(ang), si = Math.sin(ang), tg = Math.tan((skew || 0) * Math.PI / 180);
  const x = cx - (tw / 2 * co - th / 2 * si), y = cy - (tw / 2 * si + th / 2 * co);
  return `BT /${nombre} ${MK_N(size)} Tf ${MK_N(co)} ${MK_N(si)} ${MK_N(co * tg - si)} ${MK_N(si * tg + co)} ${MK_N(x)} ${MK_N(y)} Tm ${font.encodeText(t)} Tj ET\n`;
}
const mkImagen = (nombre, w, h, cx, cy, ang) => {
  const co = Math.cos(ang), si = Math.sin(ang);
  return `q ${MK_N(w * co)} ${MK_N(w * si)} ${MK_N(-h * si)} ${MK_N(h * co)} ${MK_N(cx - (w / 2 * co - h / 2 * si))} ${MK_N(cy - (w / 2 * si + h / 2 * co))} cm /${nombre} Do Q\n`;
};
const mkRgb = col => { const v = /^#[0-9a-f]{6}$/i.test(col) ? col : '#000000'; return [1, 3, 5].map(i => MK_N(parseInt(v.slice(i, i + 2), 16) / 255)).join(' '); };

// Añade a la página un trozo de contenido propio (cadena de operadores) delante o detrás de lo que ya tiene. enc = true: encima.
function mkAnadir(d, pg, ops, enc) {
  const cx = d.context; pg.node.normalize();
  const id = Math.floor(Math.random() * 1e9) + 1, mk = s => cx.register(cx.flateStream(s, {MiPDFMarca: id}));        // el mismo número en el flujo de inicio y en el de fin
  pg.node.wrapContentStreams(mk(enc ? 'q\n' : ops), mk(enc ? 'Q\n' + ops : ''));
}

// ---------------------------------------------------------------- marca de agua
const mkLeerImagen = data => {
  const b = new Uint8Array(data);
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'png';
  if (b[0] === 0xFF && b[1] === 0xD8) return 'jpg';
  return null;
};
async function mkDibujarMarca(d, idx, o) {
  let fuente = null, img = null, iw = 1, ih = 1;
  if (o.modo === 'texto') {
    if (!o.texto.trim()) throw aviso('Escribe el texto de la marca de agua.');
    fuente = await fuenteTipografia(d, o.texto, {font: o.font, b: o.b, i: o.i});
    if (fuente.cambio && !mkDibujarMarca.avisado) { mkDibujarMarca.avisado = true; toast('Hay caracteres que esa fuente no tiene: usé Noto Sans.'); }
  } else {
    if (!o.img) throw aviso('Elige primero la imagen de la marca de agua.');
    img = o.img.tipo === 'png' ? await d.embedPng(o.img.data) : await d.embedJpg(o.img.data); iw = img.width; ih = img.height;
  }
  const gs = d.context.register(d.context.obj({Type: 'ExtGState', ca: o.op, CA: o.op}));
  for (const i of idx) {
    const pg = d.getPage(i), g = geom(pg), ang = o.ang * Math.PI / 180;
    let w, h;                                              // tamaño de una marca, en puntos de la vista
    if (img) { w = g.W * o.esc / 100; h = w * ih / iw; }
    else { w = fuente.font.widthOfTextAtSize(o.texto, o.size); h = fuente.font.heightAtSize(o.size, {descender: false}); }
    const bw = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang)), bh = Math.abs(w * Math.sin(ang)) + Math.abs(h * Math.cos(ang));
    const pts = [];
    if (o.mosaico) {                                       // retícula girada el mismo ángulo que las marcas, centrada en la página
      const sx = w + o.sep, sy = h + o.sep, R = Math.hypot(g.W, g.H) / 2 + Math.max(w, h), nx = Math.ceil(R / sx), ny = Math.ceil(R / sy);
      if ((2 * nx + 1) * (2 * ny + 1) > 4000) throw aviso('Con ese tamaño y esa separación salen demasiadas repeticiones. Sube la separación o reduce la marca.');
      for (let a = -nx; a <= nx; a++) for (let b = -ny; b <= ny; b++) {
        const u = a * sx, v = b * sy, cu = g.W / 2 + u * Math.cos(ang) - v * Math.sin(ang), cv = g.H / 2 + u * Math.sin(ang) + v * Math.cos(ang);
        if (cu > -bw && cu < g.W + bw && cv > -bh && cv < g.H + bh) pts.push([cu, cv]);
      }
    } else {
      const m = pt(o.margen), p = o.pos, cu = p[1] === 'l' ? m + bw / 2 : p[1] === 'r' ? g.W - m - bw / 2 : g.W / 2, cv = p[0] === 't' ? g.H - m - bh / 2 : p[0] === 'b' ? m + bh / 2 : g.H / 2;
      pts.push([cu, cv]);
    }
    let ops = `/G gs ${img ? '' : mkRgb(o.color) + ' rg\n'}`;
    for (const [cu, cv] of pts) {
      const [x, y] = aPdf(g, cu, cv), a2 = (o.ang + g.r) * Math.PI / 180;
      ops += img ? mkImagen('WI', w, h, x, y, a2) : mkTexto(fuente.font, 'WF', o.texto, o.size, x, y, a2, fuente.skew);
    }
    const res = {ExtGState: {G: gs}}; if (img) res.XObject = {WI: img.ref}; else res.Font = {WF: fuente.font.ref};
    const cb = pg.getCropBox(), form = d.context.register(d.context.flateStream(ops, {Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: [cb.x, cb.y, cb.x + cb.width, cb.y + cb.height], Resources: res, PieceInfo: {ADBE_CompoundType: {Private: 'Watermark'}}}));
    const clave = pg.node.newXObject('MiMarca', form);
    mkAnadir(d, pg, `/Artifact <</Type /Pagination /Subtype /Watermark>> BDC\nq /${clave.asString().slice(1)} Do Q\nEMC\n`, o.capa === 'encima');
  }
}
// ¿Páginas que son solo una imagen (escaneos)? Una marca «debajo» quedaría tapada.
async function mkEscaneadas(idx) {
  let n = 0;
  for (const i of idx.slice(0, 40)) {
    try {
      const p = await pdf.getPage(i + 1), ol = await p.getOperatorList(), O = pdfjsLib.OPS; let img = false, otro = false;
      for (const f of ol.fnArray) { if (f === O.paintImageXObject || f === O.paintInlineImageXObject) img = true; else if (f === O.showText || f === O.showSpacedText || f === O.fill || f === O.stroke || f === O.eoFill || f === O.fillStroke || f === O.constructPath) otro = true; }
      p.cleanup(); if (img && !otro) n++;
    } catch { /* se ignora */ }
  }
  return n;
}
function marcaAguaUI() {
  let col = '#667085', refresca = () => {}, getIdx = () => [], modo = 'texto', imagen = null, posic = 'mc';
  const leer = () => ({
    modo, texto: $('w-t').value, font: $('w-f').value, b: $('w-b').checked, i: $('w-i').checked, size: num('w-s', 8, 400, 72), color: col, op: num('w-o', 5, 100, 30) / 100,
    ang: Math.round(num('w-a', -180, 180, 45)), img: imagen, esc: num('w-e', 5, 150, 50), pos: posic, margen: num('w-m', 0, 100, 10), mosaico: $('w-mo').checked, sep: pt(num('w-sep', 0, 200, 20)), capa: $('w-capa').value
  });
  const dibujar = (d, idx) => mkDibujarMarca(d, idx, leer());
  const indices = () => { const r = $('w-rg').value.trim(); if (!r) return getIdx(); const l = rangos(r, pdf.numPages); return Array.isArray(l) ? l : []; };
  dialogo({titulo: 'Marca de agua', verbo: 'Añadir marca de agua', ancho: 760, cuerpo: box => {
    box.classList.add('cols');
    const f = campos(box, `<div class="tabs" role="tablist" aria-label="Tipo de marca de agua" id="w-tabs"><button role="tab" id="w-tt" aria-selected="true" type="button">Texto</button><button role="tab" id="w-ti" aria-selected="false" type="button" tabindex="-1">Imagen</button></div>
      <div id="w-pt">
        <label class="fld"><span>Texto</span><input type="text" id="w-t" maxlength="80" autocomplete="off" spellcheck="false"></label>
        <div class="two"><label class="fld"><span>Fuente</span><select id="w-f">${MK_FUENTES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
        <label class="fld"><span>Tamaño (pt)</span><input type="number" id="w-s" min="8" max="400"></label></div>
        <div class="two"><label class="rad"><input type="checkbox" id="w-b" checked>Negrita</label><label class="rad"><input type="checkbox" id="w-i">Cursiva</label></div>
        <div class="fld"><span id="w-cl">Color</span><div class="og" id="w-c" role="group" aria-labelledby="w-cl"></div></div>
      </div>
      <div id="w-pi" hidden>
        <div class="srow" style="padding:0"><button class="btn" id="w-img" type="button"><i data-i="image"></i>Elegir imagen…</button><span id="w-imn" class="note"></span></div>
        <label class="fld"><span>Tamaño: <output id="w-ev"></output> del ancho de la página</span><input type="range" id="w-e" min="5" max="150" step="5"></label>
      </div>
      <div class="two"><label class="fld"><span>Ángulo (°)</span><select id="w-as"><option value="0">0</option><option value="45">45</option><option value="-45">−45</option><option value="90">90</option><option value="x">Otro…</option></select></label>
      <label class="fld"><span>Otro ángulo</span><input type="number" id="w-a" min="-180" max="180" step="1" aria-label="Ángulo en grados"></label></div>
      <label class="fld"><span>Opacidad: <output id="w-ov"></output></span><input type="range" id="w-o" min="5" max="100" step="5"></label>
      <fieldset class="fs"><legend>Posición</legend><div class="posg" role="radiogroup" aria-label="Posición de la marca">${MK_POS9.map(([v, t]) => `<label class="pos p-${v[0]} p-${v[1]}"><input type="radio" name="wpos" value="${v}" class="sr" aria-label="${t}"${v === 'mc' ? ' checked' : ''}><span title="${t}"></span></label>`).join('')}</div>
        <div class="two"><label class="fld"><span>Margen (mm)</span><input type="number" id="w-m" min="0" max="100"></label>
        <label class="rad"><input type="checkbox" id="w-mo">Mosaico (repetida)</label></div>
        <label class="fld" id="w-sepf" hidden><span>Separación entre marcas (mm)</span><input type="number" id="w-sep" min="0" max="200"></label></fieldset>
      <label class="fld"><span>Capa</span><select id="w-capa"><option value="encima">Encima del contenido</option><option value="debajo">Debajo del contenido</option></select></label>
      <label class="fld"><span>Solo estas páginas (opcional)</span><input type="text" id="w-rg" autocomplete="off" placeholder="1-3, 5" spellcheck="false"></label>`);
    $('w-t').value = 'BORRADOR'; $('w-s').value = 72; $('w-a').value = 45; $('w-as').value = '45'; $('w-o').value = 30; $('w-ov').textContent = '30 %'; $('w-e').value = 50; $('w-ev').textContent = '50 %'; $('w-m').value = 10; $('w-sep').value = 20; $('w-f').value = 'helv';
    const pintaCol = () => swatches($('w-c'), () => col, c => { col = c; refresca(); pintaCol(); });
    pintaCol();
    const tab = m => { modo = m; $('w-tt').setAttribute('aria-selected', m === 'texto'); $('w-ti').setAttribute('aria-selected', m === 'imagen'); $('w-tt').tabIndex = m === 'texto' ? 0 : -1; $('w-ti').tabIndex = m === 'imagen' ? 0 : -1; $('w-pt').hidden = m !== 'texto'; $('w-pi').hidden = m !== 'imagen'; refresca(); };
    $('w-tt').onclick = () => tab('texto'); $('w-ti').onclick = () => tab('imagen');
    $('w-tabs').onkeydown = e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const m = modo === 'texto' ? 'imagen' : 'texto'; tab(m); $(m === 'texto' ? 'w-tt' : 'w-ti').focus(); };
    $('w-as').onchange = () => { if ($('w-as').value !== 'x') $('w-a').value = $('w-as').value; else $('w-a').focus(); refresca(); };
    $('w-a').oninput = () => { const v = String($('w-a').value); $('w-as').value = ['0', '45', '-45', '90'].includes(v) ? v : 'x'; };
    $('w-mo').onchange = () => { $('w-sepf').hidden = !$('w-mo').checked; $('w-m').disabled = $('w-mo').checked; };
    $('w-img').onclick = async () => {
      const r = await api.openFiles({filtro: 'imagen', multi: false}); if (!r) return;
      if (!r.files || !r.files.length) { $('terr').textContent = (r.errors && r.errors[0] || 'No se pudo usar esa imagen') + '.'; return; }
      const t = mkLeerImagen(r.files[0].data); if (!t) { $('terr').textContent = 'Usa una imagen PNG o JPG.'; return; }
      $('terr').textContent = ''; imagen = {tipo: t, data: new Uint8Array(r.files[0].data)}; $('w-imn').textContent = r.files[0].name; refresca();
    };
    f.querySelectorAll('[name=wpos]').forEach(r => r.onchange = () => { posic = r.value; });
    getIdx = ambito(f, {actual: true, cambio: () => refresca()});
    refresca = previa(box, indices, dibujar);
    f.addEventListener('input', e => { if (e.target.id === 'w-o') $('w-ov').textContent = e.target.value + ' %'; if (e.target.id === 'w-e') $('w-ev').textContent = e.target.value + ' %'; refresca(); }); f.addEventListener('change', () => refresca());
  }, ok: async () => {
    const o = leer(), r = $('w-rg').value.trim(); let idx = getIdx();
    if (r) { const l = rangos(r, pdf.numPages); if (!Array.isArray(l)) return l.error; idx = l; }
    if (!idx.length) return 'No hay páginas elegidas.';
    mkDibujarMarca.avisado = false;
    const esc = o.capa === 'debajo' ? await mkEscaneadas(idx) : 0;
    const e = await enDoc(d => mkDibujarMarca(d, idx, o), idx.length === 1 ? 'Marca de agua añadida' : `Marca de agua añadida en ${idx.length} páginas`);
    if (!e && esc) toast(`${esc === 1 ? 'Una página es un escaneo' : esc + ' páginas son escaneos'}: la imagen tapa la marca. Si no la ves, usa «Encima del contenido».`);
    return e;
  }});
}

// Quitar las marcas que puso Mi PDF: se borran los flujos marcados con /MiPDFMarca que contengan una marca de agua (los números de página no se tocan)
async function quitarMarcasMiPdf() {
  if (!pdf) return;
  let quitadas = 0;
  const e = await enDoc(async d => {
    for (let i = 0; i < d.getPageCount(); i++) {
      const pg = d.getPage(i); pg.node.normalize(); const c = pg.node.Contents();
      if (!c || !c.size()) continue;
      const por = new Map();                                   // id -> posiciones (inicio y fin) y si lleva una marca de agua
      for (let k = 0; k < c.size(); k++) {
        const s = d.context.lookup(c.get(k)), m = s && s.dict && s.dict.get(PDFName.of('MiPDFMarca')); if (!m) continue;
        const id = String(m.asNumber ? m.asNumber() : m), e = por.get(id) || {pos: [], wm: false}; e.pos.push(k);
        if (!e.wm) { try { e.wm = /Subtype\s*\/Watermark/.test(new TextDecoder('latin1').decode(decodePDFRawStream(s).decode())); } catch { /* sin leer: se deja */ } }
        por.set(id, e);
      }
      const fuera = [...por.values()].filter(e => e.wm).flatMap(e => e.pos).sort((a, b) => b - a);
      for (const k of fuera) c.remove(k);
      quitadas += [...por.values()].filter(e => e.wm).length;
    }
    if (!quitadas) throw aviso('No encontré marcas de agua hechas con Mi PDF en este documento.');
  }, 'Marcas de agua quitadas');
  return e;                                                  // marcasHerr lo muestra si es un error
}

// ---------------------------------------------------------------- números de página
const MK_ROMANO = n => { const t = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]; let s = ''; for (const [v, r] of t) while (n >= v) { s += r; n -= v; } return s; };
const MK_LETRAS = n => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } return s; };
function mkNumero(n, estilo) {
  if (estilo === 'arabigo' || n < 1) return String(n);
  return estilo === 'romano' ? MK_ROMANO(n) : estilo === 'ROMANO' ? MK_ROMANO(n).toUpperCase() : estilo === 'letra' ? MK_LETRAS(n) : MK_LETRAS(n).toUpperCase();
}
const MK_PLANTILLAS = [['{n}', '1'], ['Página {n}', 'Página 1'], ['Página {n} de {total}', 'Página 1 de 10'], ['{n} / {total}', '1 / 10']];
async function mkDibujarNumeros(d, idx, o, real) {              // real(i) = posición en el documento de la página i de d (la vista previa dibuja en una copia de una sola página)
  if (!o.fmt.trim()) throw aviso('Escribe el texto. Por ejemplo: Página {n} de {total}');
  const R = real || (i => i), total = o.ini + (pdf.numPages - o.salto) - 1, texto = r => o.fmt.replaceAll('{n}', mkNumero(o.ini + r - o.salto, o.estilo)).replaceAll('{total}', mkNumero(total, o.estilo));
  const lista = idx.filter(i => R(i) >= o.salto);
  if (!lista.length) { if (real) return; throw aviso('Con «No numerar las primeras ' + o.salto + ' páginas» no queda ninguna página que numerar.'); }
  const fu = await fuenteTipografia(d, texto(R(lista[0])), {font: o.font, b: o.b, i: o.i});
  const gs = d.context.register(d.context.obj({Type: 'ExtGState', ca: o.op, CA: o.op}));
  for (const i of lista) {
    const r = R(i), t = texto(r), pg = d.getPage(i), g = geom(pg), tw = fu.font.widthOfTextAtSize(t, o.size), th = fu.font.heightAtSize(o.size, {descender: false});
    let [v, h] = o.pos.split('-');
    if (o.enfrentadas && h !== 'center' && r % 2 === 1) h = h === 'left' ? 'right' : 'left';           // páginas pares (a la izquierda del libro): se espeja
    const mx = pt(o.mh), my = pt(o.mv), cu = h === 'left' ? mx + tw / 2 : h === 'right' ? g.W - mx - tw / 2 : g.W / 2, cv = v === 'top' ? g.H - my - th / 2 : my + th / 2;
    const [x, y] = aPdf(g, cu, cv), nf = pg.node.newFontDictionary('NF', fu.font.ref).asString().slice(1), ng = pg.node.newExtGState('NG', gs).asString().slice(1);
    mkAnadir(d, pg, `/Artifact <</Type /Pagination /Subtype /${v === 'top' ? 'Header' : 'Footer'}>> BDC\nq /${ng} gs ${mkRgb(o.color)} rg\n${mkTexto(fu.font, nf, t, o.size, x, y, g.r * Math.PI / 180, fu.skew)}Q\nEMC\n`, true);
  }
}
function numerosUI() {
  let col = '#333333', refresca = () => {}, getIdx = () => [];
  const POS = [['top-left', 'Arriba a la izquierda'], ['top-center', 'Arriba al centro'], ['top-right', 'Arriba a la derecha'], ['bottom-left', 'Abajo a la izquierda'], ['bottom-center', 'Abajo al centro'], ['bottom-right', 'Abajo a la derecha']];
  const leer = () => ({fmt: $('n-f').value, estilo: $('n-e').value, font: $('n-fu').value, b: $('n-b').checked, i: $('n-i2').checked, size: num('n-s', 6, 72, 10), color: col, op: num('n-o', 10, 100, 100) / 100,
    pos: $('tbody').querySelector('[name=pos]:checked').value, mh: num('n-mh', 0, 100, 12), mv: num('n-mv', 0, 100, 12), ini: Math.round(num('n-i', -9999, 99999, 1)), salto: Math.max(0, Math.round(num('n-sk', 0, 9999, 0))), enfrentadas: $('n-en').checked});
  const dibujar = (d, idx) => mkDibujarNumeros(d, idx, leer(), d.getPageCount() === pdf.numPages ? null : () => { const l = getIdx(); return l.length ? l[0] : curPage; });
  dialogo({titulo: 'Números de página y pie', verbo: 'Añadir números de página', ancho: 760, cuerpo: box => {
    box.classList.add('cols');
    const f = campos(box, `<label class="fld"><span>Plantilla</span><select id="n-pl">${MK_PLANTILLAS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}<option value="">Personalizada…</option></select></label>
      <label class="fld"><span>Texto</span><input type="text" id="n-f" autocomplete="off" spellcheck="false"><small>{n} es el número de página y {total} el último número.</small></label>
      <div class="two"><label class="fld"><span>Estilo del número</span><select id="n-e"><option value="arabigo">1, 2, 3</option><option value="romano">i, ii, iii</option><option value="ROMANO">I, II, III</option><option value="letra">a, b, c</option><option value="LETRA">A, B, C</option></select></label>
      <label class="fld"><span>Fuente</span><select id="n-fu">${MK_FUENTES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label></div>
      <div class="three"><label class="fld"><span>Tamaño (pt)</span><input type="number" id="n-s" min="6" max="72"></label><label class="rad"><input type="checkbox" id="n-b">Negrita</label><label class="rad"><input type="checkbox" id="n-i2">Cursiva</label></div>
      <div class="fld"><span id="n-cl">Color</span><div class="og" id="n-c" role="group" aria-labelledby="n-cl"></div></div>
      <label class="fld"><span>Opacidad: <output id="n-ov"></output></span><input type="range" id="n-o" min="10" max="100" step="5"></label>
      <fieldset class="fs"><legend>Posición</legend><div class="posg">${POS.map(([v, t]) => `<label class="pos ${v}"><input type="radio" name="pos" value="${v}" class="sr" aria-label="${t}"${v === 'bottom-center' ? ' checked' : ''}><span title="${t}"></span></label>`).join('')}</div>
        <label class="rad"><input type="checkbox" id="n-en">Páginas enfrentadas (la posición vale para las impares; las pares se espejan)</label></fieldset>
      <div class="two"><label class="fld"><span>Margen horizontal (mm)</span><input type="number" id="n-mh" min="0" max="100"></label><label class="fld"><span>Margen vertical (mm)</span><input type="number" id="n-mv" min="0" max="100"></label></div>
      <div class="two"><label class="fld"><span>No numerar las primeras</span><input type="number" id="n-sk" min="0" max="9999" aria-label="Cuántas páginas del principio no se numeran"></label><label class="fld"><span>Empezar a contar en</span><input type="number" id="n-i" min="-9999" max="99999"></label></div>
      <p class="note">El número sale de la posición de la página en el documento: con «No numerar las primeras 1» la 2.ª página lleva el número de inicio.</p>`);
    $('n-f').value = 'Página {n} de {total}'; $('n-pl').value = 'Página {n} de {total}'; $('n-s').value = 10; $('n-mh').value = 12; $('n-mv').value = 12; $('n-i').value = 1; $('n-sk').value = 0; $('n-o').value = 100; $('n-ov').textContent = '100 %'; $('n-fu').value = 'helv'; $('n-e').value = 'arabigo';
    $('n-pl').onchange = () => { if ($('n-pl').value) $('n-f').value = $('n-pl').value; else $('n-f').focus(); refresca(); };
    $('n-f').oninput = () => { const k = MK_PLANTILLAS.find(([v]) => v === $('n-f').value); $('n-pl').value = k ? k[0] : ''; };
    const pintaCol = () => swatches($('n-c'), () => col, c => { col = c; refresca(); pintaCol(); });
    pintaCol();
    getIdx = ambito(f, {actual: true, cambio: () => refresca()});
    refresca = previa(box, () => getIdx(), dibujar);
    f.addEventListener('input', e => { if (e.target.id === 'n-o') $('n-ov').textContent = e.target.value + ' %'; refresca(); }); f.addEventListener('change', () => refresca());
  }, ok: () => { const o = leer(), idx = getIdx(); return enDoc(d => mkDibujarNumeros(d, idx, o), 'Números de página añadidos'); }});
}

// ---------------------------------------------------------------- recortar automático
// Dibuja cada página a 50 ppp y busca la caja de lo que no es blanco (luminosidad < 250). Devuelve los márgenes (en pt, tal como se ve la página) que sobran
// alrededor de esa caja menos la holgura. null = página en blanco.
async function mkDetectarMargenes(i, holguraMm) {
  const p = await pdf.getPage(i + 1), s = 50 / 72, vp = p.getViewport({scale: s}), W = Math.ceil(vp.width), H = Math.ceil(vp.height), cv = document.createElement('canvas');
  cv.width = W; cv.height = H; const cx = cv.getContext('2d', {willReadFrequently: true});
  await p.render({canvasContext: cx, viewport: vp, background: '#fff'}).promise; p.cleanup();
  const dat = cx.getImageData(0, 0, W, H).data; cv.width = cv.height = 0;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; if (.299 * dat[o] + .587 * dat[o + 1] + .114 * dat[o + 2] < 250) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null;
  const h = holguraMm * 72 / 25.4, pw = vp.width / s, ph = vp.height / s;
  return {l: Math.max(0, x0 / s - h), t: Math.max(0, y0 / s - h), r: Math.max(0, pw - (x1 + 1) / s - h), b: Math.max(0, ph - (y1 + 1) / s - h)};
}
