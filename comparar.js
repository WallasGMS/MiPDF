'use strict';
// Comparar PDF (T8). Se carga la primera vez que se usa (compararCargar en app.js) junto con comparar-nucleo.js y comparte el ámbito global con app.js
// (api, tarea, toast, aviso, esc, icono, descifrar, esCifrado, abrirPdfjs, leerPdf, fuenteTexto, conProteccion, rectas, medir, textoPagina…).
// Todo es local: los dos PDF se leen con pdf.js (copias propias, el documento abierto no se toca) y el informe sale como un archivo nuevo.
//   Texto     → palabras con Myers, páginas alineadas por parecido (insertadas, borradas, movidas), dos columnas con desplazamiento unido o libre
//   Superponer → las dos páginas a la misma escala: magenta = solo en el anterior, cian = solo en el nuevo, negro = en los dos
// Nunca se muestra una ruta: los archivos llegan por api.openFiles (main comprueba tipo y tamaño).

let C = null;                                   // la comparación abierta (o null)
const CM_COLOR = {del: 'rgba(220,38,38,.30)', ins: 'rgba(22,163,74,.30)'};
const cmCorta = (t, n = 60) => { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const cmEl = (tag, o, ...hijos) => { const e = document.createElement(tag); if (o) for (const [k, v] of Object.entries(o)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== undefined && v !== false && v !== null) e.setAttribute(k, v === true ? '' : v); } e.append(...hijos.filter(h => h !== null && h !== undefined)); return e; };
const cmEsperar = () => new Promise(r => setTimeout(r));

// ---------- entrada ----------
// libre = elegir los dos archivos; si no, el documento abierto es el anterior y se elige el nuevo
async function compararAbrir(libre) {
  if (C) return;
  if (!libre && !pdf) return toast('Abre un PDF para compararlo con otro.');
  const actual = true, nombre0 = name, datos0 = bytes, cif0 = cif, clave0 = claveLect;       // el documento abierto se fija ahora, antes de cualquier espera
  let elegidos;
  if (libre) {
    const r = await api.openFiles({filtro: 'pdf', multi: true}); if (!r) return;
    if (r.files.length > 2) return toast('Elige solo dos PDF para compararlos.');
    if (r.files.length === 1 && !r.errors.length) {
      toast('Ahora elige el segundo PDF.');
      const r2 = await api.openFiles({filtro: 'pdf', multi: false}); if (!r2) return;
      if (!r2.files.length) return toast(r2.errors[0] || 'No se pudo leer ese archivo.');
      r.files.push(r2.files[0]);
    }
    if (r.files.length < 2) return toast(r.errors[0] || 'Elige dos PDF para compararlos.');
    elegidos = r.files;
  } else {
    const r = await api.openFiles({filtro: 'pdf', multi: false}); if (!r) return;
    if (!r.files.length) return toast(r.errors[0] || 'No se pudo leer ese archivo.');
    elegidos = [{actual, name: nombre0, data: datos0, cif: cif0, clave: clave0}, r.files[0]];
  }
  await compararDocs(elegidos);
}
// elegidos = [{actual?, name, data}, {name, data}]: abre los dos, los lee y muestra la vista (también lo usan las pruebas)
// Mientras se lee o se muestra la comparación, abrir otro PDF se deja en cola (ocrEspera) y lo protegido no puede acabar en otro documento
const cmFijar = () => { ocrAbierto = true; };
const cmSoltar = () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; if (f) setTimeout(f, 0); };
async function compararDocs(elegidos) {
  if (C) return;
  C = {cargando: true}; cmFijar();                  // antes de cualquier await: no pueden empezar dos comparaciones ni cambiar el documento por debajo
  const docs = [];
  try {
    for (const f of elegidos) {
      const D = {name: f.name || 'documento.pdf', actual: !!f.actual, data: null, doc: null, pags: [], n: 0, ocr: false};
      docs.push(D);
      D.cif = f.cif || null; D.prot = !!(f.cif || f.clave);
      if (D.actual) { D.data = f.data; D.clave = f.clave; D.doc = await pdfjsLib.getDocument({data: f.data.slice(), isEvalSupported: false, password: f.clave}).promise; }
      else {
        let datos = f.data;
        if (esCifrado(datos)) {
          D.prot = true;
          const r = await descifrar({name: D.name, data: datos});
          if (!r) throw aviso('Sin la contraseña no se puede comparar «' + cmCorta(D.name, 40) + '».');
          datos = r.data; D.clave = r.clave; D.cif = r.cif || null;
        }
        D.data = datos;
        try { D.doc = await pdfjsLib.getDocument({data: datos.slice(), isEvalSupported: false, password: D.clave}).promise; }
        catch { throw aviso('No se pudo leer «' + cmCorta(D.name, 40) + '». Parece dañado o no es un PDF válido.'); }
      }
      D.n = D.doc.numPages;
      if (!D.n) throw aviso('«' + cmCorta(D.name, 40) + '» no tiene páginas.');
    }
    const iguales = docs[0].data.length === docs[1].data.length && docs[0].data.every((v, i) => v === docs[1].data[i]);
    C = {A: docs[0], B: docs[1], modo: 'texto', vinc: true, gen: 0, tareas: new Set(), idem: iguales, cola: [], activos: 0, cambios: [], filas: [], actual: -1};
    const r = await cmAnalizar(C);
    if (!r) { cmDestruir(); return; }
  } catch (e) {
    for (const D of docs) { try { D.doc && D.doc.destroy(); } catch {} }
    C = null; cmSoltar(); toast(e.userMsg || e.completo ? e.message : 'No se pudo comparar: ' + e.message); return;
  }
  cmAbrirVista();
}

// ---------- lectura del texto de las páginas ----------
// Una página: {t: {vp, items}, raw, toks, w, h}. Los cortes de palabra salen de los saltos de línea y de los huecos entre trozos de texto.
function cmPagina(vp, items) {
  let raw = '', prev = null; const cortes = [];
  for (const it of items) {
    if (it.str === undefined) continue;
    const fs = Math.hypot(it.transform[0], it.transform[1]) || 1, m = pdfjsLib.Util.transform(vp.transform, it.transform), ux = m[0] / (Math.hypot(m[0], m[1]) || 1), uy = m[1] / (Math.hypot(m[0], m[1]) || 1);
    const p = m[4] * ux + m[5] * uy, q = -m[4] * uy + m[5] * ux;
    if (prev && it.str.trim() && (Math.abs(q - prev.q) > fs * .5 || p - prev.fin > fs * .2)) cortes.push(raw.length);
    raw += it.str;
    if (it.str.trim()) prev = {q, fin: p + it.width};
    if (it.hasEOL) { cortes.push(raw.length); prev = null; }
  }
  return {t: {vp, items}, raw, cortes: new Set(cortes), toks: CMP.tokenizar(raw, cortes), w: vp.width, h: vp.height};
}
async function cmLeerDoc(D, i, ctl) {
  const p = await D.doc.getPage(i + 1), vp = p.getViewport({scale: 1}), tc = await p.getTextContent();
  D.pags[i] = cmPagina(vp, tc.items); D.pags[i].t.styles = tc.styles; D.pags[i].v = p.view; D.pags[i].rot = p.rotate || 0; p.cleanup();
}
// Lee los dos documentos con la barra «Página X de N» (Cancelar o Esc paran y no queda nada abierto). Luego compara.
async function cmAnalizar(c) {
  const total = c.A.n + c.B.n;
  const r = await tarea({titulo: 'Leyendo los dos PDF', total, unidad: 'Página', paso: async i => { const D = i < c.A.n ? c.A : c.B; await cmLeerDoc(D, i < c.A.n ? i : i - c.A.n); if (i % 6 === 5) await cmEsperar(); }});
  if (r.cancelado) { toast('Comparación cancelada.'); return false; }
  if (r.error) throw r.error;
  cmComparar(c);
  return true;
}

// ---------- comparación ----------
// texto de raw[a..b) con un espacio donde acaba una línea o hay un hueco (pdf.js no los lleva en el texto)
function cmTramo(pg, a, b) {
  let r = '';
  for (let i = a; i < b; i++) { if (i > a && pg.cortes && pg.cortes.has(i) && !/\s/.test(pg.raw[i - 1]) && !/\s/.test(pg.raw[i])) r += ' '; r += pg.raw[i]; }
  return r.replace(/\s+/g, ' ');
}
function cmComparar(c) {
  const t0 = performance.now(), {A, B} = c, nA = A.n, nB = B.n;
  const claves = [...A.pags, ...B.pags].map(p => p.toks.map(t => t.k)), peso = CMP.pesos(claves), bolsas = claves.map(l => CMP.bolsa(l, peso));
  const memo = new Map(), grande = nA * nB > 250000, banda = Math.max(40, Math.abs(nA - nB) + 40);
  const sim = (i, j) => { if (grande && Math.abs(i - j) > banda) return 0; const k = i * (nB + 1) + j; let s = memo.get(k); if (s === undefined) { s = CMP.parecido(bolsas[i], bolsas[nA + j], peso); memo.set(k, s); } return s; };
  const larga = (l, i) => bolsas[l === 'a' ? i : nA + i].n >= 10;
  const cnt = P => P.reduce((s, p) => s + p.toks.filter(t => CMP.esPalabra(t.k)).length, 0), sinTexto = cnt(A.pags) < 3 || cnt(B.pags) < 3;
  // un lado sin texto (escaneo): el parecido por palabras no sirve; con el mismo número de páginas se emparejan por posición
  const sim2 = sinTexto && nA === nB ? (i, j) => i === j ? 1 : 0 : sim;
  const al = CMP.alinear(nA, nB, sim2, larga);
  c.al = al; c.filas = CMP.filas(al, nA, nB); c.cambios = [];
  const ids = new Map(), id = k => { let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
  let palDel = 0, palIns = 0;
  // si un lado no tiene texto (escaneo) el emparejamiento por palabras no vale: no se anuncian páginas «movidas»
  c.filas.forEach((f, fi) => {
    f.idx = fi; f.hunks = [];
    if (f.t === 'borrada') c.cambios.push({fila: fi, tipo: 'pag-borrada', texto: `Página ${f.a + 1} del anterior: borrada`, lado: 'a'});
    else if (f.t === 'nueva') c.cambios.push({fila: fi, tipo: 'pag-nueva', texto: `Página ${f.b + 1}: nueva`, lado: 'b'});
    else if (f.t === 'movida' && !sinTexto) c.cambios.push({fila: fi, tipo: 'pag-movida', texto: `La página ${f.a + 1} del anterior ahora es la ${f.b + 1} (movida)`, lado: 'b'});
    if (f.a === null || f.b === null) return;
    const pa = A.pags[f.a], pb = B.pags[f.b];
    if (f.rees && pa.toks.length && pb.toks.length) {            // casi nada en común: un solo cambio con toda la página, no decenas de palabras sueltas
      const h = {a0: 0, a1: pa.toks.length, b0: 0, b1: pb.toks.length, c: c.cambios.length};
      palDel += pa.toks.filter(t => CMP.esPalabra(t.k)).length; palIns += pb.toks.filter(t => CMP.esPalabra(t.k)).length;
      f.hunks.push(h); c.cambios.push({fila: fi, tipo: 'texto', hunk: h, lado: 'ab', ta: pa.toks, tb: pb.toks, texto: `Página ${f.b + 1}: reescrita por completo`}); return;
    }
    const r = CMP.myers(pa.toks.map(t => id(t.k)), pb.toks.map(t => id(t.k)));
    f.parcial = r.parcial;
    for (const h of CMP.hunks(r.delA, r.insB)) {
      const ta = pa.toks.slice(h.a0, h.a1), tb = pb.toks.slice(h.b0, h.b1);
      const sa = ta.length ? cmCorta(cmTramo(pa, ta[0].s, ta[ta.length - 1].e)) : '', sb = tb.length ? cmCorta(cmTramo(pb, tb[0].s, tb[tb.length - 1].e)) : '';
      palDel += ta.filter(t => CMP.esPalabra(t.k)).length; palIns += tb.filter(t => CMP.esPalabra(t.k)).length;
      const cambio = {fila: fi, tipo: 'texto', hunk: h, lado: ta.length && tb.length ? 'ab' : ta.length ? 'a' : 'b', ta, tb,
        texto: `Página ${f.b + 1}: ` + (sa && sb ? `«${sa}» → «${sb}»` : sa ? `se borró «${sa}»` : `se añadió «${sb}»`)};
      h.c = c.cambios.length; f.hunks.push(h); c.cambios.push(cambio);
    }
  });
  c.cuenta = {cambios: c.cambios.length, palDel, palIns, pagDel: al.borradas.length, pagIns: al.nuevas.length, pagMov: al.movidas.length,
    pagCamb: c.filas.filter(f => f.hunks && f.hunks.length).length};
  c.palabrasA = A.pags.reduce((s, p) => s + p.toks.filter(t => CMP.esPalabra(t.k)).length, 0); c.palabrasB = B.pags.reduce((s, p) => s + p.toks.filter(t => CMP.esPalabra(t.k)).length, 0);
  c.sinTextoA = c.palabrasA < 3; c.sinTextoB = c.palabrasB < 3;
  c.ms = Math.round(performance.now() - t0); c.actual = -1;
}

// ---------- OCR opcional (en memoria: no cambia ningún PDF) ----------
async function cmOcr(c) {
  const lista = []; if (c.sinTextoA && !c.A.ocr) lista.push(c.A); if (c.sinTextoB && !c.B.ocr) lista.push(c.B);
  if (!lista.length) return;
  for (const D of lista) D.pags0 = D.pags.slice();
  const total = lista.reduce((s, D) => s + D.n, 0); let hecho = 0; const cv = document.createElement('canvas');
  const idioma = typeof OCR_IDIOMAS !== 'undefined' && OCR_IDIOMAS.some(x => x[0] === cfg.ocrLang) ? cfg.ocrLang : 'spa';
  c.ocupado = true;
  const ini = await api.ocrInit(idioma); if (ini.error) { c.ocupado = false; return toast(ini.error); }
  let fallo = '';
  try {
    const r = await tarea({titulo: 'Reconociendo el texto', total, unidad: 'Página', cancelar: () => api.ocrCancel().catch(() => {}), paso: async () => {
      let D = lista[0], i = hecho; for (const X of lista) { if (i < X.n) { D = X; break; } i -= X.n; }
      hecho++;
      const p = await D.doc.getPage(i + 1), b0 = p.getViewport({scale: 1}), s = Math.min(250 / 72, 5200 / Math.max(b0.width, b0.height), Math.sqrt(24e6 / (b0.width * b0.height))), vp = p.getViewport({scale: s});
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff', annotationMode: pdfjsLib.AnnotationMode.DISABLE}).promise; p.cleanup();
      const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) throw new Error('no se pudo preparar la página ' + (i + 1));
      const res = await api.ocrPage(new Uint8Array(await blob.arrayBuffer()));
      if (res.cancelado) return;
      if (res.error && !res.timeout) { fallo = res.error; throw aviso(res.error); }
      D.pags[i] = res.timeout ? cmPagina(b0, []) : cmPaginaOcr(b0, s, res.lineas);
    }});
    if (r.cancelado) { for (const D of lista) D.pags = D.pags0; toast('Reconocimiento cancelado. No cambió nada.'); return; }
    if (r.error) throw r.error;
  } catch (e) { for (const D of lista) D.pags = D.pags0; toast(fallo || (e.userMsg ? e.message : 'No se pudo reconocer el texto.')); return; }
  finally { cv.width = cv.height = 0; await api.ocrEnd().catch(() => {}); }
  for (const D of lista) D.ocr = true;
  cmComparar(c); cmPintar(); cmAvisar('Texto reconocido. Se comparó con el texto leído por el OCR.');
}
// páginas del OCR: se fabrican «trozos» con la caja de cada palabra en coordenadas de la vista (escala 1) para reutilizar rectas()
function cmPaginaOcr(vp0, s, lineas) {
  const items = [], vp = {transform: [1, 0, 0, 1, 0, 0], width: vp0.width, height: vp0.height, scale: 1};
  for (const l of lineas) l.words.forEach((w, k) => {
    const t = String(w.t || '').replace(/[\u0000-\u001F\u007F]/g, '').trim(); if (!t) return;
    const x0 = w.x0 / s, x1 = w.x1 / s, y0 = w.y0 / s, y1 = w.y1 / s, fs = Math.max(2, (y1 - y0) / 1.2);
    items.push({str: t, transform: [fs, 0, 0, -fs, x0, y1 - .2 * fs], width: Math.max(1, x1 - x0), hasEOL: false});
    items.push({str: k === l.words.length - 1 ? '\n' : ' ', transform: [fs, 0, 0, -fs, x1, y1 - .2 * fs], width: 0, hasEOL: false});
  });
  let raw = ''; for (const it of items) raw += it.str;
  return {t: {vp, items}, raw, toks: CMP.tokenizar(raw, []), w: vp0.width, h: vp0.height};
}

// ---------- la vista ----------
function cmAbrirVista() {
  const d = cmEl('dialog', {id: 'cmp', 'aria-label': 'Comparar PDF', class: 'cmp'});
  d.innerHTML = `
    <header class="cmp-cab">
      <div class="cmp-nombres"><strong>Comparar</strong>
        <span class="cmp-doc"><small>Anterior</small><span id="cmp-na"></span></span>
        <span class="cmp-flecha" aria-hidden="true">→</span>
        <span class="cmp-doc"><small>Nuevo</small><span id="cmp-nb"></span></span>
        <button class="btn" id="cmp-swap" title="Intercambiar anterior y nuevo" aria-label="Intercambiar anterior y nuevo">${icono('reverse')}<span>Intercambiar</span></button></div>
      <div class="cmp-modos" role="group" aria-label="Modo de comparación">
        <button class="btn" id="cmp-m-texto" aria-pressed="true">Texto</button>
        <button class="btn" id="cmp-m-sup" aria-pressed="false">Superponer</button></div>
      <div class="cmp-nav" role="group" aria-label="Cambios">
        <button class="btn ic" id="cmp-ant" title="Cambio anterior (Mayús+F7)" aria-label="Cambio anterior">${icono('up')}</button>
        <span id="cmp-cont" class="cmp-cont">—</span>
        <button class="btn ic" id="cmp-sig" title="Cambio siguiente (F7)" aria-label="Cambio siguiente">${icono('down')}</button></div>
      <button class="btn" id="cmp-vinc" aria-pressed="true" title="Los dos lados se desplazan juntos">${icono('fitw')}<span>Desplazamiento unido</span></button>
      <label class="cmp-op" id="cmp-op-l" hidden>Opacidad de la diferencia <input type="range" id="cmp-op" min="0" max="100" value="100" aria-label="Opacidad de la diferencia"></label>
      <button class="btn solid" id="cmp-inf" title="Guarda el documento nuevo con los cambios marcados y una portada con el resumen">${icono('download')}<span>Guardar informe</span></button>
      <button class="btn" id="cmp-x" aria-label="Cerrar la comparación" title="Cerrar (Esc)">${icono('close')}<span>Cerrar</span></button>
    </header>
    <div class="cmp-aviso" id="cmp-aviso" hidden></div>
    <div class="cmp-cuerpo">
      <div class="cmp-main" id="cmp-main"></div>
      <aside class="cmp-lista" aria-label="Lista de cambios"><h2 id="cmp-h2">Cambios</h2><p id="cmp-res" class="cmp-res"></p><ol id="cmp-ol" class="cmp-ol"></ol></aside>
    </div>
    <p class="sr" id="cmp-live" role="status" aria-live="polite"></p>`;
  document.body.append(d); C.dlg = d;
  const $c = id => d.querySelector('#' + id);
  $c('cmp-x').onclick = () => d.close();
  $c('cmp-m-texto').onclick = () => cmModo('texto'); $c('cmp-m-sup').onclick = () => cmModo('sup');
  $c('cmp-sig').onclick = () => cmIr(1); $c('cmp-ant').onclick = () => cmIr(-1);
  $c('cmp-vinc').onclick = () => { C.vinc = !C.vinc; cmPintarBotones(); cmAvisar(C.vinc ? 'Los dos lados se desplazan juntos.' : 'Cada lado se desplaza por su cuenta.'); if (C.vinc && C.izq && C.der) C.der.scrollTop = C.izq.scrollTop; };
  $c('cmp-swap').onclick = () => { [C.A, C.B] = [C.B, C.A]; cmComparar(C); cmPintar(); cmAvisar('Intercambiados: ahora «' + cmCorta(C.A.name, 30) + '» es el anterior.'); };
  $c('cmp-inf').onclick = () => cmInforme();
  $c('cmp-op').oninput = () => { C.opac = +$c('cmp-op').value / 100; d.querySelectorAll('.cmp-dif').forEach(e => { e.style.opacity = C.opac; }); };
  d.addEventListener('keydown', e => {
    if (e.key === 'F7') { e.preventDefault(); cmIr(e.shiftKey ? -1 : 1); }
  });
  d.addEventListener('close', cmCerrado);
  d.addEventListener('cancel', e => { if (C && C.ocupado) e.preventDefault(); });
  C.ro = new ResizeObserver(() => { clearTimeout(C.rt); C.rt = setTimeout(() => { if (C && C.dlg.open && Math.abs($c('cmp-main').clientWidth - (C.anchoMain || 0)) > 2) cmPintar(); }, 160); });
  C.ro.observe($c('cmp-main'));
  d.showModal(); cmPintar();
  (C.cambios.length ? $c('cmp-sig') : $c('cmp-x')).focus();
}
function cmCerrado() {
  if (!C) return;
  const c = C; C = null; cmSoltar(); clearTimeout(c.rt); c.gen++; c.ro && c.ro.disconnect(); c.obs && c.obs.forEach(o => o.disconnect());
  for (const t of c.tareas) { try { t.cancel(); } catch {} }
  c.dlg.remove();
  for (const D of [c.A, c.B]) { try { D.doc.destroy(); } catch {} D.pags = []; }
}
function cmDestruir() { const c = C; C = null; cmSoltar(); if (!c) return; for (const D of [c.A, c.B]) { try { D.doc.destroy(); } catch {} } }
function cmAvisar(t) { if (C && C.dlg) { const l = C.dlg.querySelector('#cmp-live'); l.textContent = ''; setTimeout(() => { l.textContent = t; }, 30); } }
function cmModo(m) { if (C.modo === m) return; C.modo = m; cmPintar(); }
function cmPintarBotones() {
  const d = C.dlg, q = id => d.querySelector('#' + id);
  q('cmp-m-texto').setAttribute('aria-pressed', C.modo === 'texto'); q('cmp-m-sup').setAttribute('aria-pressed', C.modo === 'sup');
  q('cmp-m-texto').classList.toggle('on', C.modo === 'texto'); q('cmp-m-sup').classList.toggle('on', C.modo === 'sup');
  q('cmp-vinc').hidden = C.modo !== 'texto'; q('cmp-op-l').hidden = C.modo !== 'sup';
  q('cmp-vinc').setAttribute('aria-pressed', C.vinc); q('cmp-vinc').classList.toggle('on', C.vinc);
  q('cmp-vinc').querySelector('span').textContent = C.vinc ? 'Desplazamiento unido' : 'Desplazamiento libre';
}

// cola de dibujo: dos páginas a la vez como mucho
function cmEncola(gen, fn) {
  C.cola.push({gen, fn}); cmBombea();
}
function cmBombea() {
  const c = C; if (!c) return;
  while (c.activos < 2 && c.cola.length) {
    const t = c.cola.shift(); if (t.gen !== c.gen) continue;
    c.activos++;
    Promise.resolve().then(() => t.fn()).catch(() => {}).finally(() => { c.activos--; if (C === c) cmBombea(); });
  }
}
async function cmDibuja(D, n, ancho, dpr, cv, gen) {
  const p = await D.doc.getPage(n + 1); if (!C || gen !== C.gen) return false;
  const vp0 = p.getViewport({scale: 1}); let k = ancho / vp0.width * dpr; const tope = 3200 / Math.max(vp0.width, vp0.height); if (k > tope) k = tope;
  const vp = p.getViewport({scale: k}); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
  const tarea1 = p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}); C.tareas.add(tarea1);
  try { await tarea1.promise; } catch { return false; } finally { C && C.tareas.delete(tarea1); }
  p.cleanup(); return !!C && gen === C.gen;
}

// rectas de un grupo de palabras (en puntos de la página, escala 1)
function cmRectas(D, n, toks) {
  if (!toks.length) return [];
  const pg = D.pags[n]; try { return rectas(pg.t, toks[0].s, toks[toks.length - 1].e); } catch { return []; }
}
// Marco común de dos páginas en el modo superpuesto: cada una se coloca según su CropBox respecto a la otra (el mismo punto del papel cae en el mismo píxel).
// Con páginas giradas o sin caja conocida se alinean por la esquina superior izquierda.
const cmMarco = (pa, pb) => CMP.marco(pa, pb);
function cmGeom(c) {                              // posición de cada fila y tamaños de página en esta anchura
  const main = c.dlg.querySelector('#cmp-main'), W = Math.max(280, main.clientWidth || 800);
  if (c.modo === 'texto') {
    c.ancho = Math.max(220, Math.min(760, Math.floor((W - 3 * 14) / 2) - 18));   // 18 = barra de desplazamiento de cada columna
  } else c.ancho = Math.max(280, Math.min(900, W - 44 - 18));
  let top = 8;
  for (const f of c.filas) {
    const pa = f.a !== null ? c.A.pags[f.a] : null, pb = f.b !== null ? c.B.pags[f.b] : null;
    if (c.modo === 'texto') {
      const ha = f.t === 'movida-origen' ? 70 : pa && f.t !== 'nueva' ? c.ancho * pa.h / pa.w : 0, hb = pb ? c.ancho * pb.h / pb.w : 0;
      f.alto = Math.max(ha, hb, 70) + 34;
    } else {
      const m = cmMarco(pa, pb), k = c.ancho / (m.w || 1); f.k = k;
      f.alto = Math.max(m.h * k, 70) + 40;
    }
    f.top = top; top += f.alto + 10;
  }
  c.total = top;
}
function cmPintar() {
  const c = C, d = c.dlg, main = d.querySelector('#cmp-main'); c.gen++; c.cola = []; c.obs && c.obs.forEach(o => o.disconnect()); c.obs = [];
  for (const t of c.tareas) { try { t.cancel(); } catch {} } c.tareas.clear();
  const guardado = c.izq ? c.izq.scrollTop / Math.max(1, c.izq.scrollHeight) : 0, modoAntes = c.modoPintado; c.modoPintado = c.modo;
  main.replaceChildren(); c.izq = c.der = null; c.celdas = [];
  cmPintarBotones(); cmPintarLista(); cmPintarAviso();
  d.querySelector('#cmp-na').textContent = c.A.name; d.querySelector('#cmp-nb').textContent = c.B.name;
  d.querySelector('#cmp-na').title = c.A.name; d.querySelector('#cmp-nb').title = c.B.name;
  const sinCambios = !c.cambios.length && !c.sinTextoA && !c.sinTextoB;
  if (c.modo === 'texto' && sinCambios) {
    main.append(cmEl('div', {class: 'cmp-igual', role: 'status'}, cmEl('h2', {text: 'No hay diferencias'}),
      cmEl('p', {text: c.idem ? 'Los dos archivos son idénticos.' : 'El texto de los dos PDF es el mismo (' + c.A.n + (c.A.n === 1 ? ' página' : ' páginas') + ').'}),
      c.idem ? null : cmEl('p', {class: 'cmp-nota', text: 'Si cambió alguna imagen o el dibujo, míralo en el modo Superponer.'}),
      c.idem ? null : cmEl('button', {class: 'btn', onclick: () => cmModo('sup'), text: 'Ver superpuestos'})));
    d.querySelector('#cmp-cont').textContent = '0 cambios'; d.querySelector('#cmp-sig').disabled = d.querySelector('#cmp-ant').disabled = true;
    return;
  }
  cmGeom(c); c.anchoMain = main.clientWidth;
  d.querySelector('#cmp-sig').disabled = d.querySelector('#cmp-ant').disabled = !c.cambios.length; cmContador();
  if (c.modo === 'texto') cmPintarTexto(main); else cmPintarSup(main);
  const sc = c.izq; if (sc) sc.scrollTop = guardado * sc.scrollHeight;
  if (c.actual >= 0) cmMarcar(false);
}
function cmPintarAviso() {
  const c = C, av = c.dlg.querySelector('#cmp-aviso'); av.replaceChildren(); av.hidden = true;
  if (c.modo !== 'texto') return;
  const sin = [c.sinTextoA && !c.A.ocr ? 'anterior' : '', c.sinTextoB && !c.B.ocr ? 'nuevo' : ''].filter(Boolean);
  if (!sin.length) return;
  av.hidden = false;
  av.append(cmEl('span', {text: (sin.length === 2 ? 'Los dos PDF no tienen texto' : 'El PDF ' + sin[0] + ' no tiene texto') + ' (parece un escaneo), así que no se pueden comparar las palabras. '}),
    cmEl('button', {class: 'btn', onclick: () => cmOcr(c), text: 'Reconocer texto (OCR)'}), cmEl('button', {class: 'btn', onclick: () => cmModo('sup'), text: 'Comparar superpuestos'}));
}
function cmContador() {
  const c = C, q = c.dlg.querySelector('#cmp-cont'), n = c.cambios.length;
  q.textContent = !n ? '0 cambios' : c.actual < 0 ? `${n} ${n === 1 ? 'cambio' : 'cambios'}` : `Cambio ${c.actual + 1} de ${n}`;
}
function cmPintarLista() {
  const c = C, ol = c.dlg.querySelector('#cmp-ol'), res = c.dlg.querySelector('#cmp-res'), k = c.cuenta; ol.replaceChildren();
  const partes = [`${k.cambios} ${k.cambios === 1 ? 'cambio' : 'cambios'}`, `${k.palDel} ${k.palDel === 1 ? 'palabra borrada' : 'palabras borradas'}`, `${k.palIns} ${k.palIns === 1 ? 'añadida' : 'añadidas'}`];
  if (k.pagDel) partes.push(`${k.pagDel} ${k.pagDel === 1 ? 'página borrada' : 'páginas borradas'}`);
  if (k.pagIns) partes.push(`${k.pagIns} ${k.pagIns === 1 ? 'página nueva' : 'páginas nuevas'}`);
  if (k.pagMov) partes.push(`${k.pagMov} ${k.pagMov === 1 ? 'página movida' : 'páginas movidas'}`);
  res.textContent = k.cambios ? partes.join(' · ') : 'Sin cambios en el texto.';
  c.cambios.slice(0, 500).forEach((cb, i) => {
    const b = cmEl('button', {class: 'cmp-item', 'data-i': i, 'aria-label': `Cambio ${i + 1}: ${cb.texto}`}, cmEl('span', {class: 'cmp-ico ' + (cb.tipo === 'pag-movida' ? 'mod' : cb.lado === 'a' ? 'del' : cb.lado === 'b' ? 'ins' : 'mod'), 'aria-hidden': 'true', text: cb.tipo === 'pag-movida' ? '⇄' : cb.lado === 'a' ? '−' : cb.lado === 'b' ? '+' : '±'}), cmEl('span', {text: cb.texto}));
    b.onclick = () => { c.actual = i; cmMarcar(true); };
    ol.append(cmEl('li', null, b));
  });
  if (c.cambios.length > 500) ol.append(cmEl('li', {class: 'cmp-mas', text: `Se muestran los primeros 500 de ${c.cambios.length}. Sigue con F7.`}));
}

// ---------- modo Texto ----------
function cmPintarTexto(main) {
  const c = C, cab = cmEl('div', {class: 'cmp-cols-cab'}, cmEl('div', {text: 'Anterior · ' + cmCorta(c.A.name, 50)}), cmEl('div', {text: 'Nuevo · ' + cmCorta(c.B.name, 50)}));
  const mk = (lado, etiqueta) => cmEl('div', {class: 'cmp-col', tabindex: 0, role: 'region', 'aria-label': etiqueta, 'data-lado': lado}, cmEl('div', {class: 'cmp-lienzo', style: `height:${c.total}px`}));
  const izq = mk('a', 'Documento anterior'), der = mk('b', 'Documento nuevo'); c.izq = izq; c.der = der;
  main.append(cab, cmEl('div', {class: 'cmp-cols'}, izq, der));
  let ign = null;
  const sync = (de, a) => { de.onscroll = () => { if (ign === de) { ign = null; return; } if (!c.vinc) return; if (a.scrollTop !== de.scrollTop) { ign = a; a.scrollTop = de.scrollTop; requestAnimationFrame(() => { if (ign === a) ign = null; }); } }; };
  sync(izq, der); sync(der, izq);
  const mkObs = sc => { const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && e.target._pinta) { const f = e.target._pinta; e.target._pinta = null; f(); } }, {root: sc, rootMargin: '900px 0px'}); c.obs.push(o); return o; };
  const oi = mkObs(izq), od = mkObs(der), gen = c.gen;
  for (const f of c.filas) {
    for (const [sc, lado, o] of [[izq, 'a', oi], [der, 'b', od]]) {
      const cel = cmCeldaTexto(f, lado, gen); cel.style.top = f.top + 'px'; cel.style.height = f.alto + 'px'; sc.firstChild.append(cel);
      if (cel._pinta) o.observe(cel);
    }
  }
}
const CM_ESTADO = {par: '', movida: 'Movida', 'movida-origen': 'Se movió', borrada: 'Borrada', nueva: 'Nueva'};
function cmCeldaTexto(f, lado, gen) {
  const c = C, D = lado === 'a' ? c.A : c.B, n = lado === 'a' ? f.a : f.b;
  const cel = cmEl('div', {class: 'cmp-fila' + (f.hunks && f.hunks.length ? ' cambiada' : ''), 'data-fila': f.idx});
  const etq = (txt, est) => cmEl('div', {class: 'cmp-etq'}, cmEl('span', {text: txt}), est ? cmEl('span', {class: 'cmp-est ' + f.t, text: est}) : null);
  if (n === null || (f.t === 'movida-origen' && lado === 'b') || (f.t === 'borrada' && lado === 'b') || (f.t === 'nueva' && lado === 'a')) {
    const msg = f.t === 'borrada' ? 'Esta página ya no está' : f.t === 'nueva' ? 'Esta página no estaba' : f.t === 'movida-origen' ? `Ahora es la página ${f.haciaB + 1}` : '';
    cel.append(cmEl('div', {class: 'cmp-hueco', 'aria-label': msg || 'Sin página'}, cmEl('span', {text: msg}))); return cel;
  }
  if (f.t === 'movida-origen') {       // solo el cartel: la página se ve en su sitio nuevo
    cel.append(etq(`Página ${n + 1}`, 'Se movió'), cmEl('div', {class: 'cmp-hueco'}, cmEl('span', {text: `Esta página pasó a ser la ${f.haciaB + 1} del nuevo`}))); return cel;
  }
  const pg = D.pags[n];
  const estado = f.t === 'par' ? (f.hunks.length ? `${f.hunks.length} ${f.hunks.length === 1 ? 'cambio' : 'cambios'}` : '') : CM_ESTADO[f.t] + (f.t === 'movida' && lado === 'b' ? ` (era la ${f.a + 1})` : '');
  cel.append(etq(`Página ${n + 1}`, estado));
  const caja = cmEl('div', {class: 'cmp-pag'}), cv = cmEl('canvas', {class: 'vacio', role: 'img', 'aria-label': `Página ${n + 1} de ${cmCorta(D.name, 30)}`}), hl = cmEl('div', {class: 'cmp-hls'});
  cv.style.width = '100%'; cv.style.height = '100%'; caja.style.width = c.ancho + 'px'; caja.style.height = (c.ancho * pg.h / pg.w) + 'px';
  caja.append(cv, hl); cel.append(caja);
  const pintaMarcas = () => {
    for (const h of f.hunks || []) {
      const toks = lado === 'a' ? c.cambios[h.c].ta : c.cambios[h.c].tb; if (!toks.length) continue;
      for (const r of cmRectas(D, n, toks)) hl.append(cmEl('i', {class: 'cmp-hl ' + (lado === 'a' ? 'del' : 'ins'), 'data-c': h.c, style: `left:${r.x / pg.w * 100}%;top:${r.y / pg.h * 100}%;width:${r.w / pg.w * 100}%;height:${r.h / pg.h * 100}%`}));
    }
    if (f.t === 'borrada' || f.t === 'nueva') hl.classList.add('toda');
  };
  cel._pinta = () => { cmEncola(gen, async () => { const ok = await cmDibuja(D, n, c.ancho, Math.min(2, window.devicePixelRatio || 1), cv, gen); if (ok) { cv.classList.remove('vacio'); pintaMarcas(); if (c.actual >= 0) cmMarcar(false, true); } }); };
  return cel;
}

// ---------- modo Superponer ----------
function cmPintarSup(main) {
  const c = C, sc = cmEl('div', {class: 'cmp-col cmp-una', tabindex: 0, role: 'region', 'aria-label': 'Páginas superpuestas'}, cmEl('div', {class: 'cmp-lienzo', style: `height:${c.total}px`}));
  c.izq = sc; c.der = null;
  main.append(cmEl('p', {class: 'cmp-leyenda'}, cmEl('span', {class: 'cmp-mag', 'aria-hidden': 'true'}), ' Solo en el anterior (magenta) ', cmEl('span', {class: 'cmp-cian', 'aria-hidden': 'true'}), ' Solo en el nuevo (cian) ', cmEl('span', {class: 'cmp-neg', 'aria-hidden': 'true'}), ' En los dos (negro)'), sc);
  const gen = c.gen, o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && e.target._pinta) { const f = e.target._pinta; e.target._pinta = null; f(); } }, {root: sc, rootMargin: '900px 0px'}); c.obs.push(o);
  for (const f of c.filas) {
    const cel = cmEl('div', {class: 'cmp-fila cmp-fila-sup', 'data-fila': f.idx}); cel.style.top = f.top + 'px'; cel.style.height = f.alto + 'px';
    const pa = f.a !== null && f.t !== 'nueva' ? c.A.pags[f.a] : null, pb = f.b !== null && f.t !== 'borrada' ? c.B.pags[f.b] : null;
    const tit = f.t === 'borrada' ? `Página ${f.a + 1} del anterior (borrada)` : f.t === 'nueva' ? `Página ${f.b + 1} del nuevo (nueva)` : f.t === 'movida-origen' ? `Página ${f.a + 1} del anterior (pasó a ser la ${f.haciaB + 1})` : `Anterior ${f.a + 1} sobre nuevo ${f.b + 1}` + (f.t === 'movida' ? ' (movida)' : '');
    const est = cmEl('span', {class: 'cmp-est', text: ''}); cel.append(cmEl('div', {class: 'cmp-etq'}, cmEl('span', {text: tit}), est));
    if (f.t === 'movida-origen') { cel.append(cmEl('div', {class: 'cmp-hueco'}, cmEl('span', {text: `Se ve en su sitio nuevo (página ${f.haciaB + 1})`}))); sc.firstChild.append(cel); continue; }
    const caja = cmEl('div', {class: 'cmp-pag cmp-sup'}), base = cmEl('canvas', {class: 'vacio', role: 'img', 'aria-label': 'Página ' + tit}), dif = cmEl('canvas', {class: 'cmp-dif'});
    const mc = cmMarco(pa, pb), pw = mc.w, ph = mc.h;
    for (const e of [base, dif]) { e.style.width = c.ancho + 'px'; e.style.height = ph * f.k + 'px'; }
    caja.style.width = c.ancho + 'px'; caja.style.height = ph * f.k + 'px'; dif.style.opacity = c.opac ?? 1; caja.append(base, dif); cel.append(caja);
    cel._pinta = () => cmEncola(gen, async () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1), cA = document.createElement('canvas'), cB = document.createElement('canvas');
      const rA = pa ? await cmDibujaEscala(c.A, f.a, f.k, dpr, cA, gen) : true, rB = pb ? await cmDibujaEscala(c.B, f.b, f.k, dpr, cB, gen) : true;
      if (!rA || !rB || !C || gen !== C.gen) return;
      const W = Math.ceil(pw * f.k * dpr), H = Math.ceil(ph * f.k * dpr); base.width = dif.width = W; base.height = dif.height = H;
      const r = cmSuperpone(cA, cB, W, H, base, dif, [mc.ax * f.k * dpr, mc.ay * f.k * dpr], [mc.bx * f.k * dpr, mc.by * f.k * dpr]); base.classList.remove('vacio');
      est.textContent = !pa || !pb ? '' : r === 0 ? 'Sin diferencias visibles' : r < .0005 ? 'Diferencias mínimas' : `${(r * 100).toFixed(r < .01 ? 2 : 1)} % distinto`;
      est.className = 'cmp-est ' + (!pa || !pb ? '' : r === 0 ? 'igual' : 'dist'); cA.width = cB.width = 0;
    });
    sc.firstChild.append(cel); o.observe(cel);
  }
}
async function cmDibujaEscala(D, n, k, dpr, cv, gen) {      // una página a k puntos→píxel, tope de tamaño
  const p = await D.doc.getPage(n + 1); if (!C || gen !== C.gen) return false;
  const b = p.getViewport({scale: 1}); let s = k * dpr; const tope = 3200 / Math.max(b.width, b.height); if (s > tope) s = tope;
  const vp = p.getViewport({scale: s}); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); cv._s = s / (k * dpr);
  const t = p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}); C.tareas.add(t);
  try { await t.promise; } catch { return false; } finally { C && C.tareas.delete(t); }
  p.cleanup(); return true;
}
// dibuja en `base` la página nueva atenuada y en `dif` la diferencia (magenta = solo anterior, cian = solo nuevo). Devuelve la fracción de píxeles distintos.
function cmSuperpone(cA, cB, W, H, base, dif, oA = [0, 0], oB = [0, 0]) {
  const gris = (cv, W, H, [ox, oy]) => {                                    // luminancia 0..255 a W×H (la página va arriba a la izquierda; fuera de ella, blanco)
    const g = new Uint8Array(W * H).fill(255); if (!cv.width) return g;
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const x = tmp.getContext('2d', {willReadFrequently: true}); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(cv, Math.round(ox), Math.round(oy), Math.round(cv.width / (cv._s || 1)), Math.round(cv.height / (cv._s || 1)));
    const d = x.getImageData(0, 0, W, H).data; for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; tmp.width = 0; return g;
  };
  const a = gris(cA, W, H, oA), b = gris(cB, W, H, oB), bx = base.getContext('2d'), dx = dif.getContext('2d'), im = dx.createImageData(W, H), id = im.data, ib = bx.createImageData(W, H), db = ib.data; let distintos = 0;
  for (let i = 0; i < a.length; i++) {
    const la = a[i], lb = b[i], o = i * 4;
    id[o] = lb; id[o + 1] = la; id[o + 2] = Math.max(la, lb); id[o + 3] = 255;           // R = lb, G = la, B = max: solo A oscuro → magenta, solo B oscuro → cian, los dos → negro
    const v = 255 - ((255 - lb) * .35); db[o] = db[o + 1] = db[o + 2] = v; db[o + 3] = 255;
    if (Math.abs(la - lb) > 64) distintos++;
  }
  dx.putImageData(im, 0, 0); bx.putImageData(ib, 0, 0);
  return distintos / a.length;
}

// ---------- ir a un cambio ----------
function cmIr(dir) {
  const c = C, n = c.cambios.length; if (!n) return cmAvisar('No hay cambios.');
  c.actual = c.actual < 0 ? (dir > 0 ? 0 : n - 1) : (c.actual + dir + n) % n;
  cmMarcar(true);
}
const cmUbic = (c, cb) => {                     // posición vertical (px del lienzo) donde mirar para este cambio
  const f = c.filas[cb.fila]; let y = 0;
  if (cb.tipo === 'texto' && c.modo === 'texto') {
    const rs = cmRectas(cb.lado === 'a' ? c.A : c.B, cb.lado === 'a' ? f.a : f.b, cb.lado === 'a' ? cb.ta : cb.tb), pg = (cb.lado === 'a' ? c.A : c.B).pags[cb.lado === 'a' ? f.a : f.b];
    if (rs.length) y = 30 + rs[0].y / pg.w * c.ancho;
  }
  return Math.max(0, f.top + y - 90);
};
function cmMarcar(mover, soloMarcas) {
  const c = C, cb = c.cambios[c.actual]; if (!cb) return;
  c.dlg.querySelectorAll('.cmp-hl.cur').forEach(e => e.classList.remove('cur'));
  c.dlg.querySelectorAll(`.cmp-hl[data-c="${c.actual}"]`).forEach(e => e.classList.add('cur'));
  c.dlg.querySelectorAll('.cmp-fila.sel').forEach(e => e.classList.remove('sel'));
  c.dlg.querySelectorAll(`.cmp-fila[data-fila="${cb.fila}"]`).forEach(e => e.classList.add('sel'));
  c.dlg.querySelectorAll('.cmp-item.cur').forEach(e => { e.classList.remove('cur'); e.removeAttribute('aria-current'); });
  const it = c.dlg.querySelector(`.cmp-item[data-i="${c.actual}"]`); if (it) { it.classList.add('cur'); it.setAttribute('aria-current', 'true'); if (mover) it.scrollIntoView({block: 'nearest'}); }
  cmContador();
  if (soloMarcas) return;
  if (mover) {
    const y = cmUbic(c, cb);
    if (c.modo === 'texto') { if (c.vinc) { c.izq.scrollTop = y; if (c.der.scrollTop !== y) c.der.scrollTop = y; } else { (cb.lado === 'b' ? c.der : c.izq).scrollTop = y; if (cb.lado === 'ab') c.der.scrollTop = y; } }
    else c.izq.scrollTop = y;
    cmAvisar(`Cambio ${c.actual + 1} de ${c.cambios.length}. ${cb.texto}`);
  }
}

// ---------- informe ----------
// los bytes del informe (con barra de progreso y Cancelar); null si se cancela
async function cmInformeBytes(c) {
  if (CMP.cifInforme(c.A, c.B).bloqueado) throw aviso('No se puede crear el informe: uno de los PDF tiene restricciones que Mi PDF no pudo quitar y la copia no se podría proteger igual.');
  await cargarPL();
  const bor = c.filas.filter(f => f.t === 'borrada').slice(0, 30), imgs = []; let salida = null;
  const r = await tarea({titulo: 'Creando el informe', total: bor.length + 1, unidad: 'Paso', paso: async i => {
    if (i < bor.length) {                                     // páginas borradas: se copian como imagen (las del anterior no se mezclan con el PDF nuevo)
      const f = bor[i], p = await c.A.doc.getPage(f.a + 1), vp0 = p.getViewport({scale: 1}), s = Math.min(150 / 72, 2600 / Math.max(vp0.width, vp0.height)), vp = p.getViewport({scale: s}), cv = document.createElement('canvas');
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise; p.cleanup();
      const blob = await new Promise(rs => cv.toBlob(rs, 'image/jpeg', .85)); cv.width = cv.height = 0;
      if (!blob) throw new Error('no se pudo copiar la página ' + (f.a + 1));
      imgs.push({f, vp: vp0, jpg: new Uint8Array(await blob.arrayBuffer())});
    } else salida = await cmConstruirInforme(c, imgs);
  }});
  if (r.cancelado) return null;
  if (r.error) throw r.error;
  return salida;
}
async function cmInforme() {
  const c = C; if (!c || c.ocupado) return;
  c.ocupado = true; const btn = c.dlg.querySelector('#cmp-inf'); btn.disabled = true;
  try {
    let data = await cmInformeBytes(c); if (!data) return cmAvisar('Informe cancelado. No se guardó nada.');
    const pc = CMP.cifInforme(c.A, c.B);                       // lo protegido sigue protegido: el informe lleva la protección del nuevo y, si no la tiene, la del anterior
    if (pc.cif) { data = await conProteccion(data, pc.cif); if (pc.distinta) toast('Los dos PDF tenían contraseña distinta: el informe usa la del nuevo.'); }
    const nombre = 'Comparación - ' + c.B.name.replace(/\.pdf$/i, '') + '.pdf', res = await api.save(data, nombre);
    if (!res) return cmAvisar('No se guardó el informe.');
    if (typeof res === 'object' && res.error) throw aviso(res.error);
    toast('Informe guardado: ' + (typeof res === 'string' ? res : nombre)); cmAvisar('Informe guardado.');
  } catch (e) { const m = e.userMsg || e.completo ? e.message : 'No se pudo crear el informe: ' + e.message; toast(m); cmAvisar(m); }
  finally { if (C === c) { c.ocupado = false; btn.disabled = false; } }
}
// Notas de las anotaciones: PDFHexString lleva Unicode completo, solo se quitan los caracteres de control. cmLimpia es para el texto dibujado en las portadas (fuente estándar)
const cmNota = t => String(t).replace(/[\u0000-\u001F\u007F]+/g, ' ');
const cmLimpia = t => [...String(t).replace(/→/g, '->')].map(ch => typeof SOPORTA !== 'undefined' && !SOPORTA.test(ch) ? '?' : ch).join('').replace(/[\r\n\t]+/g, ' ');
async function cmConstruirInforme(c, imgs) {
  let d;
  try { d = await PDFDocument.load(c.B.data.slice()); }
  catch (e) { throw aviso(/encrypt/i.test(e.message) ? 'No se puede crear el informe de un PDF con contraseña o restricciones. Quítaselas y vuelve a probar.' : 'No se pudo leer «' + cmCorta(c.B.name, 40) + '» para crear el informe.'); }
  const cx = d.context, pgs = d.getPages(), ahora = new Date(), autor = PDFHexString.fromText('Mi PDF · comparación');
  const quad = (vp, rs) => rs.map(r => { const p = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => vp.convertToPdfPoint(x, y)); return p; });
  const anota = (pagina, vp, subt, rs, color, texto) => {
    const qs = quad(vp, rs); if (!qs.length) return;
    const xs = qs.flat().map(p => p[0]), ys = qs.flat().map(p => p[1]);
    const ref = cx.register(cx.obj({Type: 'Annot', Subtype: subt, Rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], QuadPoints: qs.flat(2), C: color, CA: subt === 'Highlight' ? .45 : 1, F: 4,
      Contents: PDFHexString.fromText(cmNota(texto).slice(0, 500)), T: autor, M: PDFString.fromDate(ahora)}));
    pagina.node.addAnnot(ref);
  };
  for (const f of c.filas) {
    if (f.b === null || f.t === 'borrada' || f.t === 'movida-origen') continue;
    const pagina = pgs[f.b], pg = c.B.pags[f.b], vp = pg.t.vp;
    if (f.t === 'nueva') { const rs = [{x: 0, y: 0, w: pg.w, h: Math.min(18, pg.h)}]; anota(pagina, vp, 'Highlight', rs, [.1, .65, .25], 'Página nueva: no estaba en el documento anterior.'); continue; }
    for (const h of f.hunks) {
      const cb = c.cambios[h.c], antes = cb.ta.length ? cmCorta(cmTramo(c.A.pags[f.a], cb.ta[0].s, cb.ta[cb.ta.length - 1].e), 300) : '';
      if (cb.tb.length) { anota(pagina, vp, 'Highlight', cmRectas(c.B, f.b, cb.tb), [.1, .65, .25], antes ? 'Antes decía: «' + antes + '»' : 'Añadido'); }
      else {                                                            // solo se borró algo: no hay nada que marcar en el nuevo; una nota en el sitio donde estaba
        const ant = cb.hunk.b0 > 0 ? pg.toks[cb.hunk.b0 - 1] : null, sig = pg.toks[cb.hunk.b0] || null, rr = ant ? cmRectas(c.B, f.b, [ant]) : sig ? cmRectas(c.B, f.b, [sig]) : [];
        const r0 = rr[0] || {x: 10, y: 10, w: 10, h: 10}, [x, y] = vp.convertToPdfPoint(ant ? r0.x + r0.w : r0.x, r0.y);
        const ref = cx.register(cx.obj({Type: 'Annot', Subtype: 'Text', Rect: [x, y - 16, x + 16, y], Contents: PDFHexString.fromText(cmNota('Se borró: «' + antes + '»').slice(0, 500)), Name: 'Comment', C: [.85, .15, .15], T: autor, M: PDFString.fromDate(ahora), F: 4, Open: false}));
        pagina.node.addAnnot(ref);
      }
    }
    if (f.t === 'movida') anota(pagina, vp, 'Highlight', [{x: 0, y: 0, w: pg.w, h: Math.min(18, pg.h)}], [.2, .4, .9], `Página movida: era la ${f.a + 1} del documento anterior.`);
  }
  // páginas borradas del anterior, al final: copia como imagen con todas sus palabras tachadas (anotaciones StrikeOut)
  for (const im of imgs) {
    const img = await d.embedJpg(im.jpg), pg = d.addPage([im.vp.width, im.vp.height]); pg.drawImage(img, {x: 0, y: 0, width: im.vp.width, height: im.vp.height});
    const P = c.A.pags[im.f.a]; if (P.toks.length) {
      const rs = []; for (const t of P.toks) rs.push(...cmRectas(c.A, im.f.a, [t]));
      anota(pg, im.vp, 'StrikeOut', rs, [.85, .15, .15], `Página ${im.f.a + 1} del documento anterior: ya no está en el nuevo.`);
    }
  }
  // portada(s)
  const lineas = [], tit = 'Informe de comparación';
  const k = c.cuenta, pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  lineas.push(['b', 'Documento anterior'], ['n', cmLimpia(c.A.name) + ` (${pl(c.A.n, 'página', 'páginas')})`], ['b', 'Documento nuevo'], ['n', cmLimpia(c.B.name) + ` (${pl(c.B.n, 'página', 'páginas')})`], ['n', 'Fecha: ' + ahora.toLocaleString('es')], ['', ''],
    ['b', 'Resumen'], ['n', `${pl(k.cambios, 'cambio', 'cambios')} en total`], ['n', `${pl(k.palDel, 'palabra borrada', 'palabras borradas')} y ${pl(k.palIns, 'añadida', 'añadidas')}`],
    ['n', `${pl(k.pagDel, 'página borrada', 'páginas borradas')}, ${pl(k.pagIns, 'página nueva', 'páginas nuevas')} y ${pl(k.pagMov, 'página movida', 'páginas movidas')}`],
    ['n', 'En el documento nuevo, lo añadido va resaltado en verde (con «Antes decía…» en la nota) y una nota roja señala lo que se borró.'],
    ...(imgs.length ? [['n', `Al final se copian ${pl(imgs.length, 'página borrada', 'páginas borradas')} del anterior, con sus palabras tachadas.`]] : []), ['', ''], ['b', 'Cambios']);
  if (!c.cambios.length) lineas.push(['n', 'No hay diferencias en el texto.']);
  c.cambios.slice(0, 120).forEach((cb, i) => lineas.push(['n', `${i + 1}. ${cmLimpia(cb.texto)}`]));
  if (c.cambios.length > 120) lineas.push(['n', `… y ${c.cambios.length - 120} más (están en el propio documento).`]);
  const todo = tit + '\n' + lineas.map(l => l[1]).join('\n'), F = await fuenteTexto(d, todo, false), FB = await fuenteTexto(d, todo, true);
  const W = 595.28, H = 841.89, M = 56, tam = 10.5, inter = 14.5, ancho = W - 2 * M; let portadas = [], pag = null, y = 0;
  const nueva = () => { pag = d.insertPage(portadas.length, [W, H]); portadas.push(pag); y = H - M; if (portadas.length === 1) { pag.drawText(tit, {x: M, y: y - 14, size: 20, font: FB, color: rgb(.09, .125, .17)}); y -= 44; } };
  nueva();
  for (const [e, t] of lineas) {
    const font = e === 'b' ? FB : F, size = e === 'b' ? 12 : tam, partes = []; let cur = '';
    for (const w of t.split(' ')) { const t2 = cur ? cur + ' ' + w : w; if (font.widthOfTextAtSize(t2, size) > ancho && cur) { partes.push(cur); cur = w; } else cur = t2; }
    partes.push(cur);
    for (const p of partes) { if (y < M + 20) nueva(); if (p) pag.drawText(p, {x: M, y: y - size, size, font, color: rgb(.09, .125, .17)}); y -= e === 'b' ? inter + 2 : inter; }
  }
  d.setTitle('Comparación - ' + cmLimpia(c.B.name).replace(/\.pdf$/i, '')); d.setProducer('Mi PDF'); d.setCreator('Mi PDF');
  return await d.save({updateFieldAppearances: false});
}
