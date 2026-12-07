'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
const {PDFDocument, StandardFonts, degrees, rgb} = PDFLib;
const $ = id => document.getElementById(id);

// ---------- iconos ----------
const ICONS = {
  code:'<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
  save:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/>',
  saveas:'<path d="M12 21H5V3h11l3 3v4"/><path d="M8 3v6h7V3M8 21v-7h4"/><path d="M18 14v7M14.5 17.5h7"/>',
  refresh:'<path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8"/><path d="M3 21v-5h5M21 3v5h-5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  open:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  rotate:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
  extract:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 15h6M13 12l3 3-3 3"/>',
  scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  text:'<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
  up:'<path d="m6 15 6-6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  left:'<path d="m15 6-6 6 6 6"/>',
  right:'<path d="m9 6 6 6-6 6"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  fitw:'<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  fitp:'<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>',
  keyboard:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  blank:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/>',
  file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  pointer:'<path d="M5 3l14 7-6.5 2.5L10 19z"/>',
  hl:'<path d="m14 3.5 6.5 6.5-8 8H6v-6.5z"/><path d="M4 21h9"/>',
  pen:'<path d="M16 3l5 5L8 21H3v-5z"/><path d="m13 6 5 5"/>',
  shapes:'<rect x="3" y="10" width="10" height="10" rx="1"/><circle cx="16" cy="8" r="5"/>',
  note:'<path d="M4 4h16v12h-7l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  sign:'<path d="M3 17c3 0 4-8 6-8s0 8 3 8 2-4 4-4 1 2 3 2"/><path d="M3 21h18"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',
  rect:'<rect x="4" y="6" width="16" height="12" rx="1"/>',
  ellipse:'<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  line:'<path d="M5 19 19 5"/>',
  arrow:'<path d="M5 19 19 5M10 5h9v9"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  toolbox:'<path d="M3 8h18v12H3z"/><path d="M9 8V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M3 13h18M10 13v2h4v-2"/>',
  stamp:'<path d="M12 3a3 3 0 0 0-3 3c0 1.5 1 2.2 1 4H7a2 2 0 0 0-2 2v2h14v-2a2 2 0 0 0-2-2h-3c0-1.8 1-2.5 1-4a3 3 0 0 0-3-3z"/><path d="M4 18h16v3H4z"/>',
  hash:'<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  download:'<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  form:'<path d="M5 4h14v16H5z"/><path d="m8 9 1.5 1.5L12 8M14 9.5h3M8 15h9"/>',
  redact:'<path d="M5 4h14M5 20h9"/><rect x="3" y="9" width="18" height="6" rx="1" fill="currentColor"/>',
  bolt:'<path d="m13 3-8 11h6l-1 7 8-11h-6z"/>',
  images:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',
  imgplus:'<path d="M13 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="m3 17 5-5 4 4M17 3v6M14 6h6"/>'
};
const icono = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
document.querySelectorAll('i[data-i]').forEach(el => { el.outerHTML = icono(el.dataset.i); });

// ---------- ajustes ----------
const DEF = {theme:'system', zoom:130, size:14, auto:true, repo:'WallasGMS/MiPDF'};
const cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mipdf') || '{}'));
const ANN0 = {resaltar:{color:'#FFD23F', opacity:55}, dibujar:{color:'#2F6FEB', width:3, opacity:100}, forma:{color:'#E5484D', width:3, opacity:100, shape:'rect'},
  texto:{color:'#000000'}, nota:{color:'#FFD23F'}, firmar:{color:'#2F6FEB'}, ocultar:{color:'#000000'}};
cfg.ann = Object.fromEntries(Object.entries(ANN0).map(([t, d]) => {      // última elección por herramienta, validada
  const s = Object.assign({}, d, (cfg.ann || {})[t]);
  if (!/^#[0-9a-f]{6}$/i.test(s.color)) s.color = d.color;
  if ('width' in d) s.width = Math.min(12, Math.max(1, +s.width || d.width));
  if ('opacity' in d) s.opacity = Math.min(100, Math.max(10, +s.opacity || d.opacity));
  if (d.shape && !['rect', 'ellipse', 'line', 'arrow'].includes(s.shape)) s.shape = d.shape;
  return [t, s];
}));
const saveCfg = () => localStorage.setItem('mipdf', JSON.stringify(cfg));
const dark = matchMedia('(prefers-color-scheme: dark)');
function aplicarTema() {
  document.documentElement.dataset.theme = cfg.theme === 'system' ? (dark.matches ? 'dark' : 'light') : cfg.theme;
}
dark.onchange = aplicarTema; aplicarTema();

const bind = (id, key, num) => {
  const el = $(id), chk = el.type === 'checkbox';
  el[chk ? 'checked' : 'value'] = cfg[key];
  el.onchange = () => {
    cfg[key] = chk ? el.checked : num ? Math.max(+el.min, Math.min(+el.max, +el.value || DEF[key])) : el.value.trim() || DEF[key];
    if (num) el.value = cfg[key];
    saveCfg(); aplicarTema();
  };
};
bind('s-theme', 'theme'); bind('s-zoom', 'zoom', 1); bind('s-size', 'size', 1); bind('s-auto', 'auto'); bind('s-repo', 'repo');
$('bset').onclick = () => $('dset').showModal();
$('sclose').onclick = () => $('dset').close();
api.version().then(v => $('ver').textContent = 'Mi PDF ' + v);

// ---------- estado ----------
let bytes, savedBytes, pdf, name = 'documento.pdf', scale = cfg.zoom / 100, tool = null, scripts = [], sucio = false, jsBytes = null;
let sel = new Set(), last = -1, undo = [], curPage = 0, seq = 0;
let pend = [], caja = null, colocar = null, busy = false, gestoAct = null;   // trazos sin aplicar, caja de firma/imagen, recurso a colocar, edición en curso, gesto en curso
let red = [], formN = 0, formVisto = false;           // zonas marcadas en "Ocultar" (sin aplicar), campos de formulario del PDF, aviso de formulario cerrado
const cambios = () => !!bytes && (bytes !== savedBytes || sucio || pend.length > 0 || !!caja || red.length > 0);   // mismo objeto que se guardó = sin cambios (también al deshacer)

function toast(msg, act, fn) {
  $('tmsg').textContent = msg;
  const b = $('tact'); b.style.display = act ? '' : 'none'; b.textContent = act || ''; b.onclick = () => { fn(); $('toast').classList.remove('show'); };
  $('toast').classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('show'), 5000);
}

function titulo() {
  const d = cambios();
  $('fn').textContent = bytes ? name : '';
  $('dot').hidden = !d;
  document.title = bytes ? `${d ? '• ' : ''}${name} — Mi PDF` : 'Mi PDF';
  api.setDirty(d, name);
}

// ---------- herramientas (modos del cursor sobre la página) ----------
// Para añadir una: entrada en TOOLS + botón en #rail. down(ctx, evento) = arrastre; click(ctx, evento) = clic.
// ctx = {pg, c, p, i, ov} de la página pulsada. o = grupos de opciones que muestra #opts. enter() al activarla.
const TOOLS = {
  resaltar: {btn: 'bhl', key: 'h', o: 'color opacity', hint: 'Arrastra sobre la página para resaltar', down: (x, e) => arrastrarForma(x, e), enter: () => { if (haySel()) resaltarSeleccion(); }},
  dibujar: {btn: 'bdraw', key: 'd', o: 'color width opacity draw', hint: 'Dibuja con el ratón. Pulsa Intro para aplicar los trazos', down: (x, e) => dibujar(x, e)},
  forma: {btn: 'bshape', key: 'r', o: 'shape color width opacity', hint: 'Arrastra para dibujar la forma. Con Mayús mantiene proporción o ángulo', down: (x, e) => arrastrarForma(x, e)},
  texto: {btn: 'btext', key: 't', o: 'color', hint: 'Haz clic en la página donde quieres escribir', click: (x, e) => ponerTexto(x, e)},
  nota: {btn: 'bnote', key: 'n', o: 'color', hint: 'Haz clic donde quieres dejar la nota', click: (x, e) => ponerNota(x, e)},
  firmar: {btn: 'bsign', key: 's', o: '', hint: 'Elige una firma', click: (x, e) => crearCaja(x, e), enter: () => abrirFirma()},
  imagen: {btn: 'bimg', key: 'i', o: '', hint: 'Elige una imagen', click: (x, e) => crearCaja(x, e), enter: () => elegirImagen()},
  ocultar: {btn: 'bred', key: 'o', o: 'red', hint: 'Arrastra sobre lo que quieras tapar. Después pulsa «Aplicar redacción»', down: (x, e) => marcarRed(x, e)}
};
function salirDeHerramienta() {
  gestoAct && gestoAct(); cerrarPop();
  if (caja) aplicarTodo(); else { liberar(); aplicarPend(); }       // la firma/imagen ya colocada se aplica, no se tira
}
function setTool(t) {
  const nuevo = t && t !== tool ? t : null;
  if (nuevo !== tool) salirDeHerramienta();
  tool = nuevo;
  $('bsel').classList.toggle('on', !tool); $('bsel').setAttribute('aria-pressed', !tool);
  for (const [k, v] of Object.entries(TOOLS)) { $(v.btn).classList.toggle('on', k === tool); $(v.btn).setAttribute('aria-pressed', k === tool); }
  if (tool) document.body.dataset.tool = tool; else delete document.body.dataset.tool;
  pintarSel(); posSelbar();
  if (tool && TOOLS[tool].enter) TOOLS[tool].enter();
}

// ---------- render (perezoso: solo lo visible) ----------
const io = new IntersectionObserver(es => es.forEach(e => {
  const c = e.target; if (!e.isIntersecting || c._done) return;
  c._done = 1; io.unobserve(c);
  c._doc.getPage(c._n).then(async p => {
    await p.render({canvasContext: c.getContext('2d'), viewport: p.getViewport({scale: c._k * devicePixelRatio})}).promise;
    if (c._txt) { await capaTexto(c, p); await capaNotas(c, p); }
  }).catch(() => {});                               // el documento pudo cambiar mientras tanto
}), {rootMargin: '400px'});

function lienzo(doc, p, n, k, texto) {
  const vp = p.getViewport({scale: k}), c = document.createElement('canvas');
  c.width = vp.width * devicePixelRatio; c.height = vp.height * devicePixelRatio;
  c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
  Object.assign(c, {_doc: doc, _n: n, _k: k, _txt: texto});
  io.observe(c); return c;
}

async function capaTexto(c, p) {                     // texto invisible encima del lienzo: permite seleccionar y copiar
  const pg = c.parentNode; if (!pg) return;
  const div = document.createElement('div'); div.className = 'textLayer';
  div.style.setProperty('--scale-factor', c._k);
  pg.appendChild(div);
  await pdfjsLib.renderTextLayer({textContentSource: await p.getTextContent(), container: div, viewport: p.getViewport({scale: c._k}), textDivs: []}).promise;
}

// posición de lectura (página + fracción) para no perder el sitio al volver a dibujar
const LECTURA = 72;
function anclaActual() {
  const v = $('viewer'), pgs = v.children; if (!pgs.length) return null;
  const L = v.scrollTop + LECTURA; let i = 0;
  while (i + 1 < pgs.length && pgs[i + 1].offsetTop <= L) i++;
  return {i, f: (L - pgs[i].offsetTop) / pgs[i].offsetHeight};
}
function restaurar(a) {
  const v = $('viewer');
  if (a === 'inicio') { v.scrollTop = 0; return; }
  const pg = a && v.children[Math.min(a.i, v.children.length - 1)];
  if (pg) v.scrollTop = pg.offsetTop + a.f * pg.offsetHeight - LECTURA;
}

let anclaPend = null;                                  // 'inicio' hasta que termine de dibujarse un documento recién abierto
async function cargar(b, o = {}) {
  // Un documento nuevo fija su estado AQUÍ, antes del primer await: así ninguna recarga (zoom, edición)
  // que lo releve a medias puede dejarlo "modificado" ni conservar el deshacer del documento anterior.
  const antes = {bytes, name, savedBytes, undo, sel, last, sucio};
  bytes = b; if (o.nombre) name = o.nombre;
  if (o.nuevo) { undo = []; sel = new Set(); last = -1; savedBytes = b; sucio = false; anclaPend = 'inicio'; pend = []; caja = null; liberar(); red = []; formVisto = false; }
  const ancla = anclaPend || o.ancla || anclaActual(), my = ++seq;
  let doc;
  try { doc = await pdfjsLib.getDocument({data: b.slice(), isEvalSupported: false}).promise; }
  catch (e) {                                          // no se pudo abrir: volver al documento anterior tal cual
    if (bytes === b) { ({bytes, name, savedBytes, undo, sel, last, sucio} = antes); if (o.nuevo) anclaPend = null; }
    throw e;
  }
  if (my !== seq) { doc.destroy(); return; }
  const prev = pdf; pdf = doc; prev && prev.destroy().catch(() => {});
  sel = new Set([...sel].filter(i => i < doc.numPages));
  $('viewer').innerHTML = ''; $('thumbs').innerHTML = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n), i = n - 1;
    if (my !== seq) return;
    const pg = document.createElement('div'); pg.className = 'page'; pg.id = 'p' + i;
    const c = lienzo(doc, p, n, scale, true); pg.appendChild(c);
    const ov = pg._ov = crearOv(c, scale), ctx = {pg, c, p, i, ov}; pg.appendChild(ov);
    ov.onpointerdown = e => { if (tool && !e.button && !busy && TOOLS[tool].down) TOOLS[tool].down(ctx, e); };
    ov.onclick = e => { if (tool && !busy && TOOLS[tool].click) TOOLS[tool].click(ctx, e); };
    $('viewer').appendChild(pg);
    $('thumbs').appendChild(miniatura(doc, p, n, i));
  }
  restaurar(ancla); anclaPend = null;
  pintarPend(); pintarRed(); pintarCaja();
  document.body.classList.add('loaded');
  titulo(); pintarSel(); actualizarPagina();
  if (!$('find').hidden) buscar(false);
  if (jsBytes !== b) { jsBytes = b; revisarForm(); await cargarJS(); }
}

function pintarSel() {
  document.querySelectorAll('.thumb').forEach(t => t.classList.toggle('sel', sel.has(+t.dataset.i)));
  const n = sel.size, total = pdf ? pdf.numPages : 0;
  $('selinfo').textContent = n ? `${n} de ${total} elegidas` : `${total} páginas`;
  $('ball').textContent = n === total && n ? 'Ninguna' : 'Todas';
  for (const id of ['brot', 'bdel', 'bext']) $(id).disabled = !n;
  $('bundo').disabled = !undo.length && !pend.length && !red.length;
  $('hint').textContent = caja ? 'Arrastra para mover, las esquinas cambian el tamaño. Intro aplica, Esc cancela' : tool === 'firmar' && colocar ? 'Haz clic en la página donde va la firma' : tool === 'imagen' && colocar ? 'Haz clic en la página donde va la imagen' : tool ? TOOLS[tool].hint : n ? '' : 'Elige páginas en la columna de la izquierda (Ctrl o Mayús para varias)';
  pintarOpts();
}

function elegir(i, e) {
  if (e.shiftKey && last >= 0) { for (let k = Math.min(i, last); k <= Math.max(i, last); k++) sel.add(k); }
  else if (e.ctrlKey || e.metaKey) sel.has(i) ? sel.delete(i) : sel.add(i);
  else { sel = new Set([i]); }
  last = i; pintarSel();
  if (!e.ctrlKey && !e.shiftKey) $('p' + i).scrollIntoView({block: 'start'});
}
$('ball').onclick = () => { if (!pdf) return; sel = sel.size === pdf.numPages ? new Set() : new Set([...Array(pdf.numPages).keys()]); pintarSel(); };

// ---------- miniaturas: arrastrar para ordenar, menú, teclado ----------
let arrastre = null;                                  // índices que se están moviendo
function miniatura(doc, p, n, i) {
  const t = document.createElement('button'); t.className = 'thumb'; t.dataset.i = i; t.draggable = true;
  t.setAttribute('aria-label', 'Página ' + n);
  t.append(lienzo(doc, p, n, .2), Object.assign(document.createElement('i'), {textContent: n}));
  t.onclick = e => elegir(i, e);
  t.ondragstart = e => {
    arrastre = sel.has(i) && sel.size > 1 ? orden() : [i];
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'página ' + n);
    requestAnimationFrame(() => arrastre && arrastre.forEach(k => document.querySelector(`.thumb[data-i="${k}"]`)?.classList.add('drag')));
  };
  t.ondragend = finArrastre;
  t.oncontextmenu = e => { e.preventDefault(); menuPagina(i, e.clientX || t.getBoundingClientRect().left + 20, e.clientY || t.getBoundingClientRect().top + 20); };
  t.onkeydown = e => {
    const tt = [...document.querySelectorAll('.thumb')];
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const idx = sel.has(i) ? orden() : [i], arriba = e.key === 'ArrowUp';
      const dest = arriba ? idx[0] - 1 : idx[idx.length - 1] + 2;
      if (dest >= 0 && dest <= pdf.numPages) moverPaginas(idx, dest, true);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); tt[tt.indexOf(t) + (e.key === 'ArrowUp' ? -1 : 1)]?.focus();
    }
  };
  return t;
}
function finArrastre() {
  arrastre = null;
  document.querySelectorAll('.thumb').forEach(t => t.classList.remove('drag', 'ins-b', 'ins-a'));
}
function destinoDe(e) {                               // posición de inserción según el puntero
  const t = e.target.closest?.('.thumb'); if (!t) return null;
  const r = t.getBoundingClientRect(), despues = e.clientY > r.top + r.height / 2;
  return {t, despues, dest: +t.dataset.i + (despues ? 1 : 0)};
}
$('thumbs').addEventListener('dragover', e => {
  if (!arrastre) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.thumb').forEach(t => t.classList.remove('ins-b', 'ins-a'));
  const d = destinoDe(e); if (d) d.t.classList.add(d.despues ? 'ins-a' : 'ins-b');
});
$('thumbs').addEventListener('drop', e => {
  if (!arrastre) return;
  e.preventDefault();
  const d = destinoDe(e), idx = arrastre; finArrastre();
  if (d) moverPaginas(idx, d.dest);
});

async function moverPaginas(idx, dest, enfocar) {     // dest = posición de inserción en el orden actual (0..n)
  idx = [...idx].sort((a, b) => a - b);
  const n = pdf.numPages, resto = [...Array(n).keys()].filter(i => !idx.includes(i));
  const pos = resto.filter(i => i < dest).length;
  const nuevo = [...resto.slice(0, pos), ...idx, ...resto.slice(pos)];
  if (nuevo.every((v, k) => v === k)) return;
  const antes = sel, lastAntes = last;
  sel = new Set(idx.map((_, k) => pos + k)); last = pos;
  const ok = await editar(d => {
    const ps = d.getPages();
    for (let k = ps.length - 1; k >= 0; k--) d.removePage(k);
    nuevo.forEach(i => d.addPage(ps[i]));
  }, idx.length > 1 ? `${idx.length} páginas movidas` : 'Página movida');
  if (!ok) { sel = antes; last = lastAntes; pintarSel(); }
  else if (enfocar) document.querySelector(`.thumb[data-i="${pos}"]`)?.focus();
}

// menú contextual propio
let menuDe = -1;
function menuPagina(i, x, y) {
  if (!sel.has(i)) { sel = new Set([i]); last = i; pintarSel(); }
  const n = sel.size, m = $('ctx'); menuDe = i;
  const items = [
    ['rotate', n > 1 ? `Rotar ${n} páginas` : 'Rotar', rotar],
    ['copy', n > 1 ? `Duplicar ${n} páginas` : 'Duplicar', duplicar],
    ['blank', 'Insertar página en blanco después', () => blanco(i)],
    ['extract', n > 1 ? `Extraer ${n} páginas…` : 'Extraer…', extraer],
    null,
    ['trash', n > 1 ? `Borrar ${n} páginas` : 'Borrar', borrar, true]
  ];
  m.innerHTML = '';
  for (const it of items) {
    if (!it) { m.appendChild(document.createElement('hr')); continue; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.tabIndex = -1;
    if (it[3]) b.className = 'danger';
    b.innerHTML = icono(it[0]); b.append(it[1]);
    b.onclick = () => { cerrarMenu(false); it[2](); };
    m.appendChild(b);
  }
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  m.querySelector('button').focus();
}
function cerrarMenu(devolverFoco = true) {
  const m = $('ctx'); if (m.hidden) return;
  m.hidden = true;
  if (devolverFoco) document.querySelector(`.thumb[data-i="${menuDe}"]`)?.focus();
}
$('ctx').addEventListener('keydown', e => {
  const bs = [...$('ctx').querySelectorAll('button')], k = bs.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarMenu(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(k + 1) % bs.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(k - 1 + bs.length) % bs.length].focus(); }
  else if (e.key === 'Home') { e.preventDefault(); bs[0].focus(); }
  else if (e.key === 'End') { e.preventDefault(); bs[bs.length - 1].focus(); }
  else if (e.key === 'Tab') { e.preventDefault(); cerrarMenu(); }
});
document.addEventListener('pointerdown', e => { if (!$('ctx').contains(e.target)) cerrarMenu(false); }, true);
addEventListener('blur', () => cerrarMenu(false));
addEventListener('resize', () => { cerrarMenu(false); if (!$('opts').hidden) pintarOpts(); });

// ---------- acciones sobre el PDF ----------
// fn(doc) puede devolver unos bytes ya listos (Uint8Array) en lugar de dejar que se guarde doc.
// Si falla, editar.err dice por qué (los diálogos lo muestran: un toast quedaría tapado por el diálogo).
async function editar(fn, ok, o = {}) {
  editar.err = '';
  if (red.length && !o.redaccion && !o.sinPend) {       // las zonas de "Ocultar" van por página: otro cambio las descolocaría
    editar.err = 'Tienes zonas marcadas en «Ocultar». Aplica la redacción o quita las marcas antes de hacer otros cambios.';
    toast(editar.err); return false;
  }
  if (!o.sinPend) { if (!await aplicarTodo()) return false; cancelarColocar(); }   // primero lo pendiente (caja y trazos)
  busy = true;
  try {
    const doc = await PDFDocument.load(bytes);
    const r = await fn(doc);
    const out = r instanceof Uint8Array ? r : await doc.save();
    undo.push(bytes); if (undo.length > 20) undo.shift();
    await cargar(out);
    toast(ok, 'Deshacer', deshacer);
    return true;
  } catch (e) { editar.err = e.message; toast('No se pudo: ' + e.message); return false; }
  finally { busy = false; }
}
function deshacer() {
  if (red.length) { red.pop(); pintarRed(); pintarSel(); titulo(); return toast('Última zona quitada'); }
  if (pend.length) { pend.pop(); pintarPend(); pintarSel(); return toast('Último trazo quitado'); }
  const b = undo.pop(); if (b) cargar(b).then(() => toast('Cambio deshecho'));
}

const orden = () => [...sel].sort((a, b) => a - b);
function rotar() { return editar(d => orden().forEach(i => { const p = d.getPage(i); p.setRotation(degrees((p.getRotation().angle + 90) % 360)); }), 'Páginas rotadas'); }
function borrar() {
  if (sel.size >= pdf.numPages) return toast('Deja al menos una página en el documento');
  const idx = orden().reverse(), n = idx.length; sel = new Set();
  return editar(d => idx.forEach(i => d.removePage(i)), n === 1 ? 'Página borrada' : `${n} páginas borradas`);
}
function duplicar() {
  const idx = orden(), n = idx.length;
  sel = new Set(idx.map((i, k) => i + k + 1));        // quedan elegidas las copias
  return editar(async d => {
    const src = await PDFDocument.load(bytes);
    for (const i of [...idx].reverse()) { const [c] = await d.copyPages(src, [i]); d.insertPage(i + 1, c); }
  }, n === 1 ? 'Página duplicada' : `${n} páginas duplicadas`);
}
function blanco(i) {                                  // mismo tamaño y giro que la página de referencia
  sel = new Set([i + 1]);
  return editar(d => { const s = d.getPage(i), {width, height} = s.getSize(); d.insertPage(i + 1, [width, height]).setRotation(s.getRotation()); }, 'Página en blanco añadida');
}

async function subdoc(doc, idx) {
  const n = await PDFDocument.create();
  (await n.copyPages(doc, idx)).forEach(p => n.addPage(p));
  return n.save();
}
const base = () => name.replace(/\.pdf$/i, '');
async function extraer() {
  const f = await api.save(await subdoc(await PDFDocument.load(bytes), orden()), base() + '_extracto.pdf');
  if (f) toast('Guardado ' + f);
}
$('brot').onclick = rotar; $('bdel').onclick = borrar; $('bext').onclick = extraer;
$('bsplit').onclick = async () => {
  const doc = await PDFDocument.load(bytes), idx = sel.size ? orden() : [...Array(doc.getPageCount()).keys()], files = [];
  for (const i of idx) files.push({name: `${base()}_p${i + 1}.pdf`, data: await subdoc(doc, [i])});
  const n = await api.saveMany(files);
  if (n) toast(`${n} PDF guardados en la carpeta`);
};
$('bmerge').onclick = async () => {
  const f = await api.open(); if (!f) return;
  const otro = await PDFDocument.load(f.data);
  editar(async d => (await d.copyPages(otro, otro.getPageIndices())).forEach(p => d.addPage(p)), `Se añadieron ${otro.getPageCount()} páginas de ${f.name}`);
};
$('bundo').onclick = deshacer;

// ---------- guardar ----------
async function guardar(como) {                        // true si el archivo quedó guardado
  if (!bytes) return false;
  if (red.length) { toast('Tienes zonas marcadas sin aplicar. Pulsa «Aplicar redacción» o quita las marcas antes de guardar.'); return false; }   // guardarlo así dejaría el texto a la vista
  if (!await aplicarTodo()) return false;
  if (sucio && !await editar(d => ponerJS(d, scripts), 'Scripts aplicados al PDF')) return false;   // el JS editado se guarda con el archivo
  if (!como && !cambios()) { toast('No hay cambios que guardar'); return true; }
  const data = bytes;
  const r = await (como ? api.saveDocAs(data, name) : api.saveDoc(data, name));
  if (!r) return false;                               // canceló el diálogo
  if (r.error) { toast(r.error); return false; }
  name = r.name; savedBytes = data; titulo();
  toast('Guardado ' + r.name);
  return true;
}
$('bsave').onclick = () => guardar(false);
$('bsaveas').onclick = () => guardar(true);
async function confirmarCambios() {                   // true si se puede seguir (guardó o descartó)
  if (!await aplicarTodo()) return false;
  if (!cambios()) return true;
  const r = await api.confirmUnsaved(name);
  if (r === 'cancel') return false;
  return r === 'save' ? guardar(false) : true;
}
api.onSaveAndClose(async () => { if (await guardar(false)) api.closeNow(); });

// ---------- anotar ----------
const {BlendMode, LineCapStyle, PDFRef, PDFString} = PDFLib;
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (n, at) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); return e; };
const rgbHex = h => { const v = /^#[0-9a-f]{6}$/i.test(h) ? h : '#000000'; return rgb(...[1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255)); };
const A = () => cfg.ann[tool] || {};
const estilo = () => { const a = A(); return {color: a.color, width: a.width || 2, opacity: a.opacity || 100}; };
// Todo lo que se dibuja se guarda en "puntos de vista": píxeles / zoom sobre la página ya girada (escala 1).
// Al aplicar se pasa a coordenadas PDF con vp.convertToPdfPoint, que ya tiene en cuenta /Rotate y el MediaBox.
const vistaDe = (ctx, e) => { const r = ctx.c.getBoundingClientRect(), k = ctx.c._k; return {x: Math.min(Math.max(e.clientX - r.left, 0), r.width) / k, y: Math.min(Math.max(e.clientY - r.top, 0), r.height) / k}; };

function crearOv(c, k) {                              // capa de cada página: recibe el ratón con una herramienta y pinta las previsualizaciones
  const ov = document.createElement('div'); ov.className = 'ov'; ov._k = k;
  const sv = svgEl('svg', {class: 'pv', width: parseFloat(c.style.width), height: parseFloat(c.style.height), 'aria-hidden': 'true'});
  sv.append(svgEl('g', {class: 'pend'}), svgEl('g', {class: 'red'}), svgEl('g', {class: 'live'}));
  ov.appendChild(sv); return ov;
}
const capt = (el, id) => { try { el.setPointerCapture(id); } catch {} };
function gesto(ctx, e, onMove, onUp) {                // arrastre con puntero capturado; Esc lo cancela (onUp(null))
  const ov = ctx.ov, id = e.pointerId;
  try { ov.setPointerCapture(id); } catch {}
  const fin = () => { ov.removeEventListener('pointermove', onMove); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', ca); gestoAct = null; try { ov.releasePointerCapture(id); } catch {} };
  const up = ev => { fin(); onUp(ev); }, ca = () => { fin(); onUp(null); };
  ov.addEventListener('pointermove', onMove); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', ca);
  gestoAct = ca;
}

function suave(pts, n = 2) {                          // Chaikin: redondea las esquinas del trazo
  for (; n > 0 && pts.length > 2; n--) {
    const o = [pts[0]];
    for (let j = 0; j < pts.length - 1; j++) { const p = pts[j], q = pts[j + 1]; o.push({x: .75 * p.x + .25 * q.x, y: .75 * p.y + .25 * q.y}, {x: .25 * p.x + .75 * q.x, y: .25 * p.y + .75 * q.y}); }
    o.push(pts[pts.length - 1]); pts = o;
  }
  return pts;
}
const trazoD = (pts, k) => pts.length === 1 ? `M${pts[0].x * k} ${pts[0].y * k}l.01 0` : pts.map((q, j) => (j ? 'L' : 'M') + (q.x * k).toFixed(1) + ' ' + (q.y * k).toFixed(1)).join('');
function cabeza(a, b, w) {                            // dos puntos de la punta de flecha
  const L = Math.min(Math.max(10, w * 4.5), Math.hypot(b.x - a.x, b.y - a.y) * .7), an = Math.atan2(b.y - a.y, b.x - a.x);
  return [-.5, .5].map(d => ({x: b.x - L * Math.cos(an + d), y: b.y - L * Math.sin(an + d)}));
}
function limitar(k, a, b, shift) {                    // Mayús: cuadrado/círculo, o ángulos de 45° en líneas
  if (!shift || k === 'hl') return b;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (k === 'line' || k === 'arrow') { const L = Math.hypot(dx, dy), an = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4); return {x: a.x + L * Math.cos(an), y: a.y + L * Math.sin(an)}; }
  const m = Math.max(Math.abs(dx), Math.abs(dy)); return {x: a.x + (dx < 0 ? -m : m), y: a.y + (dy < 0 ? -m : m)};
}
function svgForma(it, k) {                            // previsualización (mismo aspecto que lo que se guardará)
  const {a, b, color, width, opacity} = it, x = Math.min(a.x, b.x) * k, y = Math.min(a.y, b.y) * k, w = Math.abs(b.x - a.x) * k, h = Math.abs(b.y - a.y) * k;
  const st = {fill: 'none', stroke: color, 'stroke-width': width * k, 'stroke-opacity': opacity / 100, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'};
  if (it.k === 'hl') return svgEl('rect', {x, y, width: w, height: h, fill: color, 'fill-opacity': opacity / 100, class: 'mul'});
  if (it.k === 'rect') return svgEl('rect', {x, y, width: w, height: h, ...st});
  if (it.k === 'ellipse') return svgEl('ellipse', {cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, ...st});
  const d = `M${a.x * k} ${a.y * k}L${b.x * k} ${b.y * k}` + (it.k === 'arrow' ? cabeza(a, b, width).map(q => `M${q.x * k} ${q.y * k}L${b.x * k} ${b.y * k}`).join('') : '');
  return svgEl('path', {d, ...st});
}
function pintarEnPdf(page, vp, it) {                  // it en puntos de vista -> operadores PDF
  const U = q => vp.convertToPdfPoint(q.x, q.y), col = rgbHex(it.color), op = it.opacity / 100;
  if (it.k === 'hl' || it.k === 'rect' || it.k === 'ellipse') {
    const [x1, y1] = U(it.a), [x2, y2] = U(it.b), x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
    if (it.k === 'hl') page.drawRectangle({x, y, width: w, height: h, color: col, opacity: op, borderWidth: 0, blendMode: BlendMode.Multiply});   // Multiply: el texto de debajo se sigue leyendo
    else if (it.k === 'rect') page.drawRectangle({x, y, width: w, height: h, borderColor: col, borderWidth: it.width, borderOpacity: op});
    else page.drawEllipse({x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2, borderColor: col, borderWidth: it.width, borderOpacity: op});
    return;
  }
  const sub = pts => pts.map((q, j) => { const [x, y] = U(q); return (j ? 'L ' : 'M ') + x.toFixed(2) + ' ' + (-y).toFixed(2); }).join(' ');   // drawSvgPath invierte Y: se pasa -y
  const d = it.k === 'draw' ? sub(suave(it.pts)) : sub([it.a, it.b]) + (it.k === 'arrow' ? ' ' + cabeza(it.a, it.b, it.width).map(q => sub([q, it.b])).join(' ') : '');
  page.drawSvgPath(d, {x: 0, y: 0, borderColor: col, borderWidth: it.width, borderOpacity: op, borderLineCap: LineCapStyle.Round});
}
async function aplicarItems(items, msg, o) {          // items = [{i, ...forma}] ; una sola edición
  return editar(async d => {
    const vps = {};
    for (const it of items) {
      vps[it.i] ||= (await pdf.getPage(it.i + 1)).getViewport({scale: 1});
      pintarEnPdf(d.getPage(it.i), vps[it.i], it);
    }
  }, msg, o);
}

// resaltar y formas: arrastrar un rectángulo/línea
function arrastrarForma(ctx, e) {
  e.preventDefault();
  const k = tool === 'resaltar' ? 'hl' : A().shape, st = estilo(), a = vistaDe(ctx, e), live = ctx.ov.querySelector('.live'), K = ctx.c._k;
  let b = a;
  const ver = () => live.replaceChildren(svgForma({k, a, b, ...st}, K));
  gesto(ctx, e, ev => { b = limitar(k, a, vistaDe(ctx, ev), ev.shiftKey); ver(); }, ev => {
    live.replaceChildren();
    if (!ev) return;
    b = limitar(k, a, vistaDe(ctx, ev), ev.shiftKey);
    if (Math.hypot(b.x - a.x, b.y - a.y) * K < 4) return;       // un clic suelto no dibuja nada
    aplicarItems([{k, i: ctx.i, a, b, ...st}], k === 'hl' ? 'Texto resaltado' : 'Forma añadida');
  });
}
// dibujar a mano: los trazos se acumulan (pend) y se aplican juntos con Intro, al cambiar de herramienta o al guardar
function dibujar(ctx, e) {
  e.preventDefault();
  const st = estilo(), pts = [vistaDe(ctx, e)], live = ctx.ov.querySelector('.live'), K = ctx.c._k;
  const path = svgEl('path', {fill: 'none', stroke: st.color, 'stroke-width': st.width * K, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': st.opacity / 100});
  live.replaceChildren(path); path.setAttribute('d', trazoD(pts, K));
  gesto(ctx, e, ev => {
    const q = vistaDe(ctx, ev), l = pts[pts.length - 1];
    if (Math.hypot(q.x - l.x, q.y - l.y) * K >= 1.5) { pts.push(q); path.setAttribute('d', trazoD(pts, K)); }
  }, ev => {
    live.replaceChildren();
    if (!ev) return;
    pend.push({k: 'draw', i: ctx.i, pts, ...st}); pintarPend(); pintarSel(); titulo();
  });
}
function pintarPend() {
  document.querySelectorAll('.ov .pend').forEach(g => g.replaceChildren());
  for (const it of pend) {
    const ov = $('p' + it.i)?._ov; if (!ov) continue;
    ov.querySelector('.pend').appendChild(svgEl('path', {d: trazoD(suave(it.pts), ov._k), fill: 'none', stroke: it.color, 'stroke-width': it.width * ov._k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': it.opacity / 100}));
  }
}
async function aplicarTodo() {                        // caja de firma/imagen y trazos pendientes; true si todo quedó aplicado
  if (caja && !await aplicarCaja()) return false;
  return aplicarPend();
}
async function aplicarPend() {                        // true si no quedó nada pendiente o se aplicó bien
  if (!pend.length) return true;
  const items = pend, n = items.length; pend = []; pintarPend(); pintarSel();
  const ok = await aplicarItems(items, n === 1 ? 'Trazo añadido' : `${n} trazos añadidos`, {sinPend: true});
  if (!ok) { pend = items; pintarPend(); pintarSel(); titulo(); }
  return ok;
}
function descartarPend() {
  const n = pend.length, items = pend; pend = []; pintarPend(); pintarSel(); titulo();
  toast(n === 1 ? 'Trazo descartado' : `${n} trazos descartados`, 'Deshacer', () => { pend = items.concat(pend); pintarPend(); pintarSel(); titulo(); });
}

// resaltar el texto seleccionado (capa de texto)
function haySel() {
  const s = getSelection();
  return !!s && !s.isCollapsed && s.rangeCount > 0 && $('viewer').contains(s.anchorNode) && !!s.toString().trim();
}
function resaltarSeleccion() {
  const s = getSelection(); if (!haySel()) return;
  const rg = s.getRangeAt(0), st = {...cfg.ann.resaltar, width: 0}, items = [];
  const raiz = rg.commonAncestorContainer.nodeType === 1 ? rg.commonAncestorContainer : rg.commonAncestorContainer.parentNode;
  const tw = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    if (!rg.intersectsNode(n)) continue;
    const pg = n.parentElement.closest('.textLayer')?.parentNode; if (!pg || !pg.id) continue;
    const c = pg.querySelector('canvas'), cr = c.getBoundingClientRect(), k = c._k;
    const r = document.createRange(); r.setStart(n, n === rg.startContainer ? rg.startOffset : 0); r.setEnd(n, n === rg.endContainer ? rg.endOffset : n.length);
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) items.push({k: 'hl', i: +pg.id.slice(1), a: {x: (q.left - cr.left) / k, y: (q.top - cr.top) / k}, b: {x: (q.right - cr.left) / k, y: (q.bottom - cr.top) / k}, ...st});
  }
  s.removeAllRanges(); $('selbar').hidden = true;
  if (!items.length) return toast('No se pudo resaltar esa selección');
  if (tool) setTool(null);
  return aplicarItems(items, 'Texto resaltado');
}
function posSelbar() {                                // botón flotante "Resaltar selección" junto al texto elegido
  const b = $('selbar');
  if (tool || !pdf || !haySel()) { b.hidden = true; return; }
  const r = getSelection().getRangeAt(0).getBoundingClientRect(); b.hidden = false;
  b.style.left = Math.max(8, Math.min(r.left + r.width / 2 - b.offsetWidth / 2, innerWidth - b.offsetWidth - 8)) + 'px';
  b.style.top = (r.top > 110 ? r.top - 46 : r.bottom + 8) + 'px';
}
let sbt = 0;
document.addEventListener('selectionchange', () => { if (!sbt) sbt = requestAnimationFrame(() => { sbt = 0; posSelbar(); }); });
$('viewer').addEventListener('scroll', () => { if (!$('selbar').hidden && !sbt) sbt = requestAnimationFrame(() => { sbt = 0; posSelbar(); }); });
$('selbar').onmousedown = e => e.preventDefault();      // no perder la selección al pulsar
$('selbar').onclick = resaltarSeleccion;

// barra de opciones (color, grosor, opacidad)
const PALETA = [['#FFD23F', 'Amarillo'], ['#FF8A3D', 'Naranja'], ['#E5484D', 'Rojo'], ['#30A46C', 'Verde'], ['#2F6FEB', 'Azul'], ['#8E4EC6', 'Morado'], ['#000000', 'Negro']];
function swatches(box, get, set) {                   // paleta corta + color libre; reutilizada por la barra y el diálogo de firma
  box.innerHTML = '';
  const cur = get().toLowerCase();
  for (const [h, n] of PALETA) {
    const b = Object.assign(document.createElement('button'), {className: 'sw', title: n, type: 'button'});
    b.style.background = h; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', h.toLowerCase() === cur);
    b.onclick = () => { set(h); swatches(box, get, set); };
    box.appendChild(b);
  }
  const ci = Object.assign(document.createElement('input'), {type: 'color', className: 'sw sw-c', value: cur, title: 'Otro color'});
  ci.setAttribute('aria-label', 'Otro color'); ci.setAttribute('aria-pressed', !PALETA.some(([h]) => h.toLowerCase() === cur));
  ci.oninput = () => set(ci.value);
  ci.onchange = () => swatches(box, get, set);
  box.appendChild(ci);
}
function pintarOpts() {
  const t = tool && TOOLS[tool], o = $('opts'), g = t ? t.o.split(' ').filter(Boolean) : [];
  o.hidden = !g.length; $('hint').style.top = ''; $('find').style.top = '';
  if (o.hidden) return;
  o.querySelectorAll('[data-g]').forEach(el => { el.hidden = !g.includes(el.dataset.g); });
  const a = A();
  if (document.activeElement?.type !== 'color') swatches($('o-sw'), () => A().color, c => { A().color = c; saveCfg(); });
  $('o-w').value = a.width || 2; $('o-wv').textContent = (a.width || 2) + ' pt';
  $('o-o').value = a.opacity || 100; $('o-ov').textContent = (a.opacity || 100) + '%';
  o.querySelectorAll('[data-shape]').forEach(b => b.setAttribute('aria-pressed', b.dataset.shape === a.shape));
  $('find').style.top = $('hint').style.top = o.offsetTop + o.offsetHeight + 8 + 'px';   // buscar y pista van debajo de las opciones       // la pista va debajo de la barra de opciones, tenga una o dos filas
  const n = pend.length;
  $('o-apply').textContent = n ? `Aplicar ${n === 1 ? '1 trazo' : n + ' trazos'}` : 'Aplicar'; $('o-apply').disabled = !n; $('o-disc').disabled = !n;
  const r = red.length;
  $('o-rapply').textContent = r ? `Aplicar redacción (${r === 1 ? '1 zona' : r + ' zonas'})` : 'Aplicar redacción'; $('o-rapply').disabled = !r; $('o-rdisc').disabled = !r;
}
$('o-w').oninput = () => { A().width = +$('o-w').value; $('o-wv').textContent = A().width + ' pt'; saveCfg(); };
$('o-o').oninput = () => { A().opacity = +$('o-o').value; $('o-ov').textContent = A().opacity + '%'; saveCfg(); };
$('opts').querySelectorAll('[data-shape]').forEach(b => b.onclick = () => { A().shape = b.dataset.shape; saveCfg(); pintarOpts(); });
$('o-apply').onclick = aplicarPend; $('o-disc').onclick = descartarPend;
$('o-rapply').onclick = () => aplicarRed(); $('o-rdisc').onclick = () => { red = []; pintarRed(); pintarSel(); titulo(); toast('Marcas quitadas'); };
$('bsel').onclick = () => setTool(null);
for (const [k, v] of Object.entries(TOOLS)) $(v.btn).onclick = () => setTool(k);

// ---------- texto ----------
function ponerTexto({pg, c, p, i}, e) {
  if (pg.querySelector('.tin')) return;
  const k = c._k, r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, col = A().color;
  const inp = Object.assign(document.createElement('input'), {className: 'tin'});
  inp.setAttribute('aria-label', 'Texto que quieres añadir');
  inp.style.cssText = `left:${x}px;top:${y}px;font-size:${cfg.size * k}px;color:${col}`;
  let hecho = false;
  const fin = async ok => {
    if (hecho) return; hecho = true;
    const t = inp.value; inp.remove();
    if (!ok || !t.trim()) return;
    const vp = p.getViewport({scale: 1}), [px, py] = vp.convertToPdfPoint(x / k, y / k);
    // rotate = giro de la página: el texto sale derecho en pantalla. ponytail: solo caracteres WinAnsi (Helvetica estándar)
    editar(async d => {
      const font = await d.embedFont(StandardFonts.Helvetica);
      d.getPage(i).drawText(t, {x: px, y: py, size: cfg.size, font, color: rgbHex(col), rotate: degrees(vp.rotation)});
    }, 'Texto añadido');
  };
  inp.onkeydown = ev => { if (ev.key === 'Enter') fin(true); if (ev.key === 'Escape') { ev.stopPropagation(); fin(false); } };
  inp.onblur = () => fin(true);
  pg.appendChild(inp); inp.focus();
}

// ---------- notas ----------
let popDe = null;
function cerrarPop() { document.querySelectorAll('.pop,.nota.prev').forEach(e => e.remove()); const h = !!popDe; popDe = null; return h; }
function popover(pg, x, y, etiqueta) {                // caja flotante pegada a la página (se mueve con ella al desplazar)
  cerrarPop();
  const d = document.createElement('div'); d.className = 'pop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', etiqueta);
  d.style.left = Math.max(0, Math.min(x, pg.offsetWidth - 260)) + 'px'; d.style.top = (y + 26) + 'px';
  pg.appendChild(d); popDe = d; return d;
}
function ponerNota({pg, c, p, i}, e) {
  if (pg.querySelector('.pop')) { cerrarPop(); return; }
  const k = c._k, r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, col = A().color;
  const pop = popover(pg, x, y, 'Nueva nota');
  const chip = Object.assign(document.createElement('div'), {className: 'nota prev', innerHTML: icono('note')}); chip.style.cssText = `left:${x}px;top:${y}px;background:${col}`; pg.appendChild(chip);
  const ta = Object.assign(document.createElement('textarea'), {placeholder: 'Escribe la nota'}); ta.setAttribute('aria-label', 'Texto de la nota');
  const bar = Object.assign(document.createElement('div'), {className: 'pb'});
  const no = Object.assign(document.createElement('button'), {className: 'btn', textContent: 'Cancelar', type: 'button'});
  const si = Object.assign(document.createElement('button'), {className: 'btn solid', textContent: 'Añadir nota', type: 'button'});
  bar.append(no, si); pop.append(ta, bar);
  const guardarNota = () => {
    const t = ta.value.trim(); if (!t) return ta.focus();
    cerrarPop();
    editar(async d => {
      const vp = (await pdf.getPage(i + 1)).getViewport({scale: 1}), [x1, y1] = vp.convertToPdfPoint(x / k, y / k), [x2, y2] = vp.convertToPdfPoint(x / k + 20, y / k + 20), cx = d.context, h = rgbHex(col);
      const ref = cx.register(cx.obj({Type: 'Annot', Subtype: 'Text', Rect: [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)], Contents: PDFHexString.fromText(t), Name: 'Comment',
        C: [h.red, h.green, h.blue], T: PDFHexString.fromText('Mi PDF'), M: PDFString.fromDate(new Date()), F: 4, Open: false}));
      d.getPage(i).node.addAnnot(ref);
    }, 'Nota añadida');
  };
  no.onclick = cerrarPop; si.onclick = guardarNota;
  ta.onkeydown = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrarPop(); } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); guardarNota(); } };
  ta.focus();
}
async function capaNotas(c, p) {                      // iconos de las notas (anotaciones /Text) del PDF: pdf.js no las dibuja si no traen apariencia
  const pg = c.parentNode; if (!pg) return;
  const lista = (await p.getAnnotations()).filter(a => a.subtype === 'Text' && !a.inReplyTo);
  pg.querySelector('.nl')?.remove(); if (!lista.length) return;
  const capa = Object.assign(document.createElement('div'), {className: 'nl'}), vp = p.getViewport({scale: c._k});
  for (const a of lista) {
    const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect), txt = a.contentsObj?.str ?? a.contents ?? '';
    const b = Object.assign(document.createElement('button'), {className: 'nota', type: 'button', innerHTML: icono('note'), title: txt.slice(0, 160) || 'Nota'});
    b.setAttribute('aria-label', 'Nota: ' + (txt.slice(0, 80) || 'sin texto'));
    b.style.cssText = `left:${Math.min(x1, x2)}px;top:${Math.min(y1, y2)}px` + (a.color ? `;background:rgb(${a.color[0]},${a.color[1]},${a.color[2]})` : '');
    b.onclick = ev => { ev.stopPropagation(); verNota(pg, b, a, txt); };
    capa.appendChild(b);
  }
  pg.appendChild(capa);
}
function verNota(pg, b, a, txt) {
  const pop = popover(pg, parseFloat(b.style.left), parseFloat(b.style.top), 'Nota');
  const t = Object.assign(document.createElement('p'), {className: 'ptxt', textContent: txt || '(Nota sin texto)'});
  const bar = Object.assign(document.createElement('div'), {className: 'pb'});
  const cerrar = Object.assign(document.createElement('button'), {className: 'btn', textContent: 'Cerrar', type: 'button'});
  const borrar = Object.assign(document.createElement('button'), {className: 'btn danger', innerHTML: icono('trash') + 'Borrar nota', type: 'button'});
  cerrar.onclick = cerrarPop;
  borrar.onclick = () => { cerrarPop(); borrarNota(+pg.id.slice(1), a.id); };
  bar.append(borrar, cerrar); pop.append(t, bar); cerrar.focus();
  pop.onkeydown = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrarPop(); b.focus(); } };
}
function borrarNota(i, id) {
  return editar(d => {
    const m = /^(\d+)R(\d*)$/.exec(String(id)); if (!m) throw new Error('no encuentro esa nota en el PDF');
    const an = d.getPage(i).node.lookupMaybe(N('Annots'), PDFArray), num = +m[1];
    const quitar = n => { for (let k = 0; an && k < an.size(); k++) { const r = an.get(k); if (r instanceof PDFRef && r.objectNumber === n) { an.remove(k); d.context.delete(r); return true; } } return false; };
    const dict = d.context.lookup(PDFRef.of(num, +(m[2] || 0)));
    const pop = dict instanceof PDFDict ? dict.get(N('Popup')) : null;
    if (!quitar(num)) throw new Error('no encuentro esa nota en el PDF');
    if (pop instanceof PDFRef) quitar(pop.objectNumber);
  }, 'Nota borrada');
}

// ---------- caja movible y redimensionable (firma, sello, imagen) ----------
function liberar() { if (colocar && colocar.url.startsWith('blob:')) URL.revokeObjectURL(colocar.url); colocar = null; }
function cancelarColocar() {
  if (!caja && !colocar) return;
  caja = null; liberar(); pintarCaja();
  if (tool === 'firmar' || tool === 'imagen') setTool(null); else pintarSel();
}
function crearCaja(ctx, e) {
  if (!colocar) return;
  const {c, i} = ctx, k = c._k, r = c.getBoundingClientRect(), pw = r.width / k, ph = r.height / k, cx = (e.clientX - r.left) / k, cy = (e.clientY - r.top) / k;
  let w, h;
  if (caja) { w = caja.w; h = caja.h; }                       // otro clic: la misma caja se muda de sitio
  else {
    w = colocar.kind === 'firma' ? 150 : colocar.kind === 'sello' ? 100 : Math.min(colocar.nat.w * .75, pw * .5);
    w = Math.max(30, Math.min(w, pw)); h = w * colocar.ratio;
    if (h > ph) { h = ph; w = h / colocar.ratio; }
  }
  caja = {i, x: Math.max(0, Math.min(cx - w / 2, pw - w)), y: Math.max(0, Math.min(cy - h / 2, ph - h)), w, h};
  pintarCaja(true); pintarSel();
}
function pintarCaja(foco) {
  titulo();
  document.querySelectorAll('.caja').forEach(e => e.remove());
  const pg = caja && $('p' + caja.i); if (!pg) return;
  const b = document.createElement('div'); b.className = 'caja'; b.tabIndex = 0; b.setAttribute('role', 'group');
  b.setAttribute('aria-label', 'Caja para colocar. Arrastra para mover, flechas para ajustar, Intro para aplicar, Esc para cancelar');
  const pos = () => { const k = pg._ov._k; Object.assign(b.style, {left: caja.x * k + 'px', top: caja.y * k + 'px', width: caja.w * k + 'px', height: caja.h * k + 'px'}); };
  const img = Object.assign(new Image(), {src: colocar.url, alt: '', draggable: false});
  b.appendChild(img);
  const lim = () => { const k = pg._ov._k, cv = pg.querySelector('canvas'), W = cv.width / devicePixelRatio / k, H = cv.height / devicePixelRatio / k; caja.x = Math.max(0, Math.min(caja.x, W - caja.w)); caja.y = Math.max(0, Math.min(caja.y, H - caja.h)); };
  for (const q of ['nw', 'ne', 'sw', 'se']) {
    const a = Object.assign(document.createElement('span'), {className: 'asa ' + q});
    a.onpointerdown = e => {                                  // redimensionar conservando proporción, anclado a la esquina opuesta
      e.preventDefault(); e.stopPropagation(); capt(a, e.pointerId);
      const k = pg._ov._k, cr = pg.querySelector('canvas').getBoundingClientRect(), dx = q[1] === 'e', dy = q[0] === 's';
      const ax = dx ? caja.x : caja.x + caja.w, ay = dy ? caja.y : caja.y + caja.h, ratio = caja.h / caja.w;
      const mv = ev => {
        const px = (ev.clientX - cr.left) / k, py = (ev.clientY - cr.top) / k;
        const w = Math.max(24, Math.max(dx ? px - ax : ax - px, (dy ? py - ay : ay - py) / ratio));
        caja.w = w; caja.h = w * ratio; caja.x = dx ? ax : ax - w; caja.y = dy ? ay : ay - caja.h; pos();
      };
      const fin = () => { a.removeEventListener('pointermove', mv); a.removeEventListener('pointerup', fin); a.removeEventListener('pointercancel', fin); };
      a.addEventListener('pointermove', mv); a.addEventListener('pointerup', fin); a.addEventListener('pointercancel', fin);
    };
    b.appendChild(a);
  }
  const bar = Object.assign(document.createElement('div'), {className: 'cbar'});
  const no = Object.assign(document.createElement('button'), {className: 'btn', textContent: 'Cancelar', type: 'button'});
  const si = Object.assign(document.createElement('button'), {className: 'btn solid', innerHTML: icono('check') + 'Aplicar', type: 'button'});
  no.onclick = cancelarColocar; si.onclick = aplicarCaja; bar.append(no, si); b.appendChild(bar);
  b.onpointerdown = e => {                                    // mover
    if (e.target.closest('.cbar') || e.target.classList.contains('asa')) return;
    e.preventDefault(); b.focus(); capt(b, e.pointerId);
    const k = pg._ov._k, sx = e.clientX, sy = e.clientY, x0 = caja.x, y0 = caja.y;
    const mv = ev => { caja.x = x0 + (ev.clientX - sx) / k; caja.y = y0 + (ev.clientY - sy) / k; lim(); pos(); };
    const fin = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', fin); b.removeEventListener('pointercancel', fin); };
    b.addEventListener('pointermove', mv); b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
  };
  b.onkeydown = e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!d) return;
    e.preventDefault(); const s = e.shiftKey ? 10 : 1; caja.x += d[0] * s; caja.y += d[1] * s; lim(); pos();
  };
  pos(); pg.appendChild(b); if (foco) b.focus({preventScroll: true});
}
async function aplicarCaja() {                          // true si quedó aplicada
  const B = caja, R = colocar; if (!B || !R) return true;
  const msg = R.kind === 'imagen' ? 'Imagen añadida' : R.kind === 'sello' ? 'Sello de fecha añadido' : 'Firma añadida';
  caja = null; pintarCaja();
  const vp = (await pdf.getPage(B.i + 1)).getViewport({scale: 1}), [ox, oy] = vp.convertToPdfPoint(B.x, B.y + B.h);   // esquina inferior izquierda tal como se ve
  const ok = await editar(async d => {
    const im = R.tipo === 'jpg' ? await d.embedJpg(R.bytes) : await d.embedPng(R.bytes);
    d.getPage(B.i).drawImage(im, {x: ox, y: oy, width: B.w, height: B.h, rotate: degrees(vp.rotation)});
  }, msg, {sinPend: true});
  if (ok) { if (colocar === R) liberar(); if (tool === 'firmar' || tool === 'imagen') setTool(null); }
  else if (tool === 'firmar' || tool === 'imagen') { caja = B; pintarCaja(); }
  return ok;
}

// ---------- insertar imagen ----------
const tipoImagen = b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 ? 'png' : b[0] === 0xFF && b[1] === 0xD8 ? 'jpg' : null;
const dimsDe = url => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok({w: im.naturalWidth, h: im.naturalHeight}); im.onerror = () => no(new Error('imagen dañada')); im.src = url; });
async function elegirImagen() {
  const f = await api.openImage();
  const salir = m => { if (m) toast(m); if (tool === 'imagen') setTool(null); };
  if (!f) return salir();
  if (f.error) return salir(f.error);
  const tipo = tipoImagen(f.data); if (!tipo) return salir('Ese archivo no es un PNG ni un JPG válido');
  const url = URL.createObjectURL(new Blob([f.data], {type: tipo === 'png' ? 'image/png' : 'image/jpeg'}));
  try {
    const nat = await dimsDe(url);
    if (tool !== 'imagen') return URL.revokeObjectURL(url);
    colocar = {kind: 'imagen', url, bytes: f.data, tipo, nat, ratio: nat.h / nat.w}; pintarSel();
  } catch { URL.revokeObjectURL(url); salir('No se pudo leer esa imagen'); }
}

// ---------- firmar ----------
const FIRMAS = 'mipdf-firmas', MAXF = 5;
const leerFirmas = () => { try { return JSON.parse(localStorage.getItem(FIRMAS) || '[]').filter(u => typeof u === 'string' && u.startsWith('data:image/png;base64,')).slice(0, MAXF); } catch { return []; } };
const urlABytes = u => Uint8Array.from(atob(u.split(',')[1]), ch => ch.charCodeAt(0));
const FUENTES = ['Segoe Script', 'Lucida Handwriting', 'Ink Free', 'Brush Script MT'];
const medidor = document.createElement('canvas').getContext('2d');
const hayFuente = f => ['monospace', 'serif'].some(g => { const t = 'Abc xyz 123'; medidor.font = `40px ${g}`; const w0 = medidor.measureText(t).width; medidor.font = `40px "${f}", ${g}`; return medidor.measureText(t).width !== w0; });
const Sg = {modo: 'd', trazos: [], fuente: 0, fuentes: []};
const PW = 460, PH = 150, PX = 2;                       // lienzo del pad (px CSS) y su factor de resolución
const pad = $('spad'), prev = $('sprev');
pad.width = PW * PX; pad.height = PH * PX; prev.width = PW * PX; prev.height = PH * PX;
const tinta = () => cfg.ann.firmar.color;
function pintarPad() {
  const x = pad.getContext('2d'); x.setTransform(PX, 0, 0, PX, 0, 0); x.clearRect(0, 0, PW, PH);
  x.strokeStyle = x.fillStyle = tinta(); x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round';
  for (const s of Sg.trazos) {
    if (s.length === 1) { x.beginPath(); x.arc(s[0].x, s[0].y, 1.4, 0, 7); x.fill(); continue; }
    x.beginPath(); x.moveTo(s[0].x, s[0].y);
    for (let j = 1; j < s.length - 1; j++) x.quadraticCurveTo(s[j].x, s[j].y, (s[j].x + s[j + 1].x) / 2, (s[j].y + s[j + 1].y) / 2);
    x.lineTo(s[s.length - 1].x, s[s.length - 1].y); x.stroke();
  }
}
function pintarEscrita() {
  const x = prev.getContext('2d'), t = $('stext').value.trim(), f = Sg.fuentes[Sg.fuente] || 'cursive';
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, prev.width, prev.height);
  if (!t) return;
  let px = 120; x.font = `${px}px "${f}", cursive`;
  while (px > 24 && x.measureText(t).width > prev.width - 60) { px -= 4; x.font = `${px}px "${f}", cursive`; }
  x.fillStyle = tinta(); x.textBaseline = 'middle'; x.fillText(t, 30, prev.height / 2);
}
function recortar(cv) {                                 // PNG transparente ajustado a la tinta
  const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const m = 8, o = document.createElement('canvas'); o.width = x1 - x0 + 1 + 2 * m; o.height = y1 - y0 + 1 + 2 * m;
  o.getContext('2d').drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, m, m, x1 - x0 + 1, y1 - y0 + 1);
  return o.toDataURL('image/png');
}
function selloFecha() {
  const f = new Date(), t = [f.getDate(), f.getMonth() + 1].map(n => String(n).padStart(2, '0')).concat(f.getFullYear()).join('/');
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = 520; cv.height = 140;
  x.font = '700 80px "Segoe UI Variable Text","Segoe UI",sans-serif'; x.fillStyle = tinta(); x.textBaseline = 'middle'; x.fillText(t, 20, 70);
  return recortar(cv);
}
async function usarImagen(url, kind) {                  // pasa a "colocar": el siguiente clic sobre una página crea la caja
  const nat = await dimsDe(url);
  liberar(); caja = null; pintarCaja();
  colocar = {kind, url, bytes: urlABytes(url), tipo: 'png', nat, ratio: nat.h / nat.w};
  $('dsign').close(); pintarSel();
}
function pintarMias() {
  const l = leerFirmas(), box = $('slist'); box.innerHTML = ''; $('smine').hidden = !l.length;
  l.forEach((u, k) => {
    const d = document.createElement('div'); d.className = 'sf';
    const b = Object.assign(document.createElement('button'), {className: 'sfb', type: 'button', title: 'Usar esta firma'}); b.setAttribute('aria-label', 'Usar la firma ' + (k + 1));
    b.appendChild(Object.assign(new Image(), {src: u, alt: ''})); b.onclick = () => usarImagen(u, 'firma');
    const x = Object.assign(document.createElement('button'), {className: 'sfx', type: 'button', title: 'Borrar esta firma', innerHTML: icono('close')}); x.setAttribute('aria-label', 'Borrar la firma ' + (k + 1));
    x.onclick = () => { localStorage.setItem(FIRMAS, JSON.stringify(leerFirmas().filter(v => v !== u))); pintarMias(); };
    d.append(b, x); box.appendChild(d);
  });
}
function modoFirma(m) {
  Sg.modo = m;
  for (const [id, mm] of [['tab-d', 'd'], ['tab-e', 'e']]) { $(id).setAttribute('aria-selected', mm === m); $(id).tabIndex = mm === m ? 0 : -1; }
  $('pane-d').hidden = m !== 'd'; $('pane-e').hidden = m !== 'e'; $('serr').textContent = '';
  if (m === 'e') { pintarEscrita(); $('stext').focus(); }
}
function abrirFirma() {
  Sg.trazos = []; Sg.fuentes = FUENTES.filter(hayFuente); if (!Sg.fuentes.length) Sg.fuentes = ['cursive']; Sg.fuente = 0;
  $('stext').value = ''; $('ssave').checked = true; $('serr').textContent = '';
  $('sfonts').innerHTML = '';
  Sg.fuentes.forEach((f, k) => {
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'ff', textContent: 'Firma'}); b.style.fontFamily = `"${f}", cursive`; b.title = f;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Letra ' + f);
    b.onclick = () => { Sg.fuente = k; [...$('sfonts').children].forEach((e, j) => e.setAttribute('aria-checked', j === k)); pintarEscrita(); };
    b.setAttribute('aria-checked', k === 0); $('sfonts').appendChild(b);
  });
  swatches($('sink'), tinta, c => { cfg.ann.firmar.color = c; saveCfg(); pintarPad(); pintarEscrita(); });
  pintarMias(); pintarPad(); modoFirma('d');
  $('dsign').showModal();
}
$('dsign').addEventListener('close', () => { if (tool === 'firmar' && !colocar) setTool(null); });
$('tab-d').onclick = () => modoFirma('d'); $('tab-e').onclick = () => modoFirma('e');
$('dsign').querySelector('[role=tablist]').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); modoFirma(Sg.modo === 'd' ? 'e' : 'd'); $(Sg.modo === 'd' ? 'tab-d' : 'tab-e').focus(); } };
$('sclear').onclick = () => { Sg.trazos = []; pintarPad(); };
$('stext').oninput = pintarEscrita;
pad.onpointerdown = e => {
  e.preventDefault(); capt(pad, e.pointerId);
  const r = pad.getBoundingClientRect(), pt = ev => ({x: (ev.clientX - r.left) * PW / r.width, y: (ev.clientY - r.top) * PH / r.height}), s = [pt(e)];
  Sg.trazos.push(s); pintarPad(); $('serr').textContent = '';
  const mv = ev => { s.push(pt(ev)); pintarPad(); }, fin = () => { pad.removeEventListener('pointermove', mv); pad.removeEventListener('pointerup', fin); pad.removeEventListener('pointercancel', fin); };
  pad.addEventListener('pointermove', mv); pad.addEventListener('pointerup', fin); pad.addEventListener('pointercancel', fin);
};
$('sdate').onclick = () => usarImagen(selloFecha(), 'sello');
$('scancel').onclick = () => $('dsign').close();
$('suse').onclick = () => {
  const url = Sg.modo === 'd' ? (Sg.trazos.length ? recortar(pad) : null) : ($('stext').value.trim() ? recortar(prev) : null);
  if (!url) { $('serr').textContent = Sg.modo === 'd' ? 'Dibuja tu firma en el recuadro.' : 'Escribe tu nombre.'; return; }
  if ($('ssave').checked) { const l = leerFirmas().filter(v => v !== url); l.unshift(url); localStorage.setItem(FIRMAS, JSON.stringify(l.slice(0, MAXF))); }
  usarImagen(url, 'firma');
};

// ---------- zoom y navegación ----------
let zt, zAncla = null;
function ponerZoom(s, ancla) {
  s = Math.min(4, Math.max(.25, s));
  if (Math.abs(s - scale) < .001) return;
  scale = s; $('zoomv').textContent = Math.round(scale * 100) + '%';
  if (ancla) zAncla = ancla;
  clearTimeout(zt);
  zt = setTimeout(() => { const a = zAncla; zAncla = null; bytes && cargar(bytes, {ancla: a}).catch(() => {}); }, 70);
}
async function ajustar(modo) {
  if (!pdf) return;
  const vp = (await pdf.getPage(curPage + 1)).getViewport({scale: 1}), v = $('viewer');
  const cs = getComputedStyle(v), margen = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);   // incluye el hueco de la barra de herramientas
  const w = (Math.min(v.clientWidth, v.offsetWidth - 17) - margen) / vp.width;      // deja sitio a la barra de desplazamiento
  const h = (v.clientHeight - LECTURA - 72) / vp.height;
  ponerZoom(modo === 'ancho' ? w : Math.min(w, h), {i: curPage, f: 0});
  if (Math.abs((modo === 'ancho' ? w : Math.min(w, h)) - scale) < .001) irAPagina(curPage);
}
$('bzi').onclick = () => ponerZoom(scale + .1); $('bzo').onclick = () => ponerZoom(scale - .1);
$('bfitw').onclick = () => ajustar('ancho'); $('bfitp').onclick = () => ajustar('pagina');
$('zoomv').textContent = Math.round(scale * 100) + '%';
$('viewer').addEventListener('wheel', e => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  if (pdf) ponerZoom(scale * Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * .0015));
}, {passive: false});

function irAPagina(i) { const n = pdf ? pdf.numPages : 0; if (n) $('p' + Math.max(0, Math.min(n - 1, i))).scrollIntoView({block: 'start'}); }
function actualizarPagina() {
  const v = $('viewer'), pgs = v.children, n = pgs.length; if (!n) return;
  const L = v.scrollTop + v.clientHeight * .4; let i = 0;
  while (i + 1 < n && pgs[i + 1].offsetTop <= L) i++;
  curPage = i;
  if (document.activeElement !== $('pgin')) $('pgin').value = i + 1;
  $('pgtot').textContent = 'de ' + n;
  $('bprev').disabled = i === 0; $('bnext').disabled = i === n - 1;
}
let tick = 0;
$('viewer').addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; actualizarPagina(); }); });
$('bprev').onclick = () => irAPagina(curPage - 1); $('bnext').onclick = () => irAPagina(curPage + 1);
$('pgin').onkeydown = e => {
  if (e.key === 'Enter') { const n = parseInt($('pgin').value, 10); if (n) irAPagina(n - 1); $('pgin').value = curPage + 1; $('pgin').select(); }
  else if (e.key === 'Escape') { $('pgin').value = curPage + 1; $('pgin').blur(); }
};
$('pgin').onfocus = () => $('pgin').select();
$('pgin').onblur = () => { $('pgin').value = curPage + 1; };

// ---------- buscar (Ctrl+F) ----------
const S = {matches: [], cur: -1};
let bt = 0, tc = {doc: null, p: []};
const fold = s => { let o = ''; for (let i = 0; i < s.length; i++) o += s[i].normalize('NFD')[0].toLowerCase()[0]; return o; };  // sin mayúsculas ni tildes, misma longitud

function textoPagina(doc, n) {                        // texto y medidas de cada página, guardados mientras sea el mismo documento
  if (tc.doc !== doc) tc = {doc, p: []};            // clave = el documento de pdf.js: al recargarse se destruye y sus promesas no resolverían
  return tc.p[n] ??= doc.getPage(n).then(async p => ({vp: p.getViewport({scale: 1}), items: (await p.getTextContent()).items.filter(it => it.str !== undefined)}));
}
const medir = (() => { const x = document.createElement('canvas').getContext('2d'); x.font = '100px Arial, Helvetica, sans-serif'; return str => x.measureText(str).width; })();
function rectas(t, s, e) {                            // rectángulos (a escala 1) de las letras s..e de la página
  const out = []; let st = 0;
  for (const it of t.items) {
    const L = it.str.length, a = Math.max(s, st), b = Math.min(e, st + L), fs = Math.hypot(it.transform[0], it.transform[1]);
    if (L && b > a && fs) {
      const m = pdfjsLib.Util.transform(t.vp.transform, it.transform), W = it.width / fs, tot = medir(it.str) || 1, u0 = medir(it.str.slice(0, a - st)) / tot * W, u1 = medir(it.str.slice(0, b - st)) / tot * W, xs = [], ys = [];   // reparto por anchura de letra (aprox.: la fuente real puede variar)
      for (const [u, v] of [[u0, -.2], [u1, -.2], [u1, 1], [u0, 1]]) { xs.push(m[0] * u + m[2] * v + m[4]); ys.push(m[1] * u + m[3] * v + m[5]); }
      const x = Math.min(...xs), y = Math.min(...ys);
      out.push({x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y});
    }
    st += L; if (st >= e) break;
  }
  return out;
}
async function buscar(saltar) {
  const q = $('fq').value, my = ++bt;
  if (!q.trim() || !pdf) { S.matches = []; S.cur = -1; S.sinTexto = false; pintarResaltes(); pintarConteo(); return; }
  const doc = pdf, fq = fold(q), out = []; let hayTexto = false;
  try {
    for (let n = 1; n <= doc.numPages && out.length < 5000; n++) {
      const t = await textoPagina(doc, n);
      if (my !== bt) return;
      if (t.items.length) hayTexto = true;
      const f = fold(t.items.map(it => it.str).join(''));
      for (let at = f.indexOf(fq); at >= 0 && out.length < 5000; at = f.indexOf(fq, at + fq.length)) out.push({page: n - 1, rects: rectas(t, at, at + fq.length)});
    }
  } catch { return; }                                 // el documento cambió durante la búsqueda: cargar() la repite
  S.matches = out; S.sinTexto = !hayTexto;
  S.cur = !out.length ? -1 : saltar ? Math.max(0, out.findIndex(m => m.page >= curPage)) : Math.min(Math.max(S.cur, 0), out.length - 1);
  pintarResaltes(); pintarConteo();
  if (saltar) irAResalte();
}
function pintarResaltes() {
  document.querySelectorAll('.hl').forEach(e => e.remove());
  const capas = {};
  S.matches.forEach((m, k) => {
    const pg = $('p' + m.page); if (!pg) return;
    const L = capas[m.page] ||= pg.appendChild(Object.assign(document.createElement('div'), {className: 'hl'}));
    for (const r of m.rects) {
      const d = document.createElement('div'); d.className = 'mk' + (k === S.cur ? ' cur' : ''); d.dataset.k = k;
      d.style.cssText = `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.w * scale}px;height:${r.h * scale}px`;
      L.appendChild(d);
    }
  });
}
function pintarConteo() {
  const n = S.matches.length, vacio = !$('fq').value.trim();
  $('fcount').textContent = vacio ? '' : n ? `${S.cur + 1} de ${n >= 5000 ? '5000+' : n}` : S.sinTexto ? 'Sin texto en el PDF' : 'Sin resultados';
  $('fcount').title = !vacio && !n && S.sinTexto ? 'Este PDF son imágenes: no hay texto que buscar.' : '';
  $('fcount').classList.toggle('none', !vacio && !n);
  $('fq').classList.toggle('none', !vacio && !n);
  $('fprev').disabled = $('fnext').disabled = !n;
}
function irAResalte() { document.querySelector(`.mk[data-k="${S.cur}"]`)?.scrollIntoView({block: 'center', inline: 'center'}); }
function paso(d) {
  const n = S.matches.length; if (!n) return;
  S.cur = (S.cur + d + n) % n;
  document.querySelectorAll('.mk.cur').forEach(e => e.classList.remove('cur'));
  document.querySelectorAll(`.mk[data-k="${S.cur}"]`).forEach(e => e.classList.add('cur'));
  pintarConteo(); irAResalte();
}
function abrirBusqueda() {
  if (!pdf) return;
  const s = getSelection().toString().trim();
  if (s && s.length < 80 && !/\n/.test(s)) $('fq').value = s;
  $('find').hidden = false; $('bfind').classList.add('on');
  $('fq').focus(); $('fq').select();
  buscar(true);
}
function cerrarBusqueda() {
  if ($('find').hidden) return;
  $('find').hidden = true; $('bfind').classList.remove('on');
  bt++; S.matches = []; S.cur = -1; pintarResaltes();
}
$('bfind').onclick = () => $('find').hidden ? abrirBusqueda() : cerrarBusqueda();
$('fclose').onclick = cerrarBusqueda;
$('fprev').onclick = () => paso(-1); $('fnext').onclick = () => paso(1);
let ft; $('fq').oninput = () => { clearTimeout(ft); ft = setTimeout(() => buscar(true), 160); };
$('fq').onkeydown = e => {
  if (e.key === 'Enter') { e.preventDefault(); clearTimeout(ft); if (S.matches.length) paso(e.shiftKey ? -1 : 1); else buscar(true); }
  else if (e.key === 'Escape') { e.preventDefault(); cerrarBusqueda(); }
};

// ---------- JS del PDF ----------
const {PDFName, PDFDict, PDFArray, PDFHexString, PDFRawStream, decodePDFRawStream} = PDFLib;
const N = k => PDFName.of(k);
const txt = o => !o ? '' : o.decodeText ? o.decodeText() : o instanceof PDFRawStream ? new TextDecoder().decode(decodePDFRawStream(o).decode()) : '';
function codigoAccion(a) {                       // texto del JS si 'a' es una acción JavaScript, si no null
  if (!(a instanceof PDFDict)) return null;
  const t = a.lookup(N('S'));
  return t && t.toString() === '/JavaScript' ? txt(a.lookup(N('JS'))) : null;
}
function leerJS(doc) {
  const out = [], cat = doc.catalog;
  const tree = cat.lookupMaybe(N('Names'), PDFDict)?.lookupMaybe(N('JavaScript'), PDFDict);
  const walk = n => {
    const arr = n.lookupMaybe(N('Names'), PDFArray);
    if (arr) for (let i = 0; i + 1 < arr.size(); i += 2) out.push({name: txt(arr.lookup(i)), code: codigoAccion(arr.lookup(i + 1)) ?? ''});
    const kids = n.lookupMaybe(N('Kids'), PDFArray);
    if (kids) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i, PDFDict));
  };
  if (tree) walk(tree);
  const c = codigoAccion(cat.lookup(N('OpenAction')));
  if (c != null) out.push({name: 'Al abrir', code: c});
  return out;
}
function ponerJS(doc, list) {                    // reemplaza todos los scripts a nivel de documento
  const cat = doc.catalog, ctx = doc.context;
  if (codigoAccion(cat.lookup(N('OpenAction'))) != null) cat.delete(N('OpenAction'));
  let names = cat.lookupMaybe(N('Names'), PDFDict);
  if (!list.length) return names && names.delete(N('JavaScript'));
  if (!names) cat.set(N('Names'), names = ctx.obj({}));
  const arr = ctx.obj([]), usados = new Set();
  list.map((s, i) => {                           // nombres únicos y ordenados (lo pide el formato PDF)
    let n = (s.name || '').trim() || 'script' + (i + 1);
    while (usados.has(n)) n += '_';
    usados.add(n); return {n, code: s.code};
  }).sort((a, b) => a.n < b.n ? -1 : 1).forEach(s => {
    arr.push(PDFHexString.fromText(s.n));
    arr.push(ctx.register(ctx.obj({S: 'JavaScript', JS: PDFHexString.fromText(s.code)})));
  });
  names.set(N('JavaScript'), ctx.obj({Names: arr}));
}
function quitarTodoJS(doc) {                     // además: acciones de páginas, botones y campos
  ponerJS(doc, []);
  doc.catalog.delete(N('AA'));
  for (const p of doc.getPages()) {
    p.node.delete(N('AA'));
    const an = p.node.lookupMaybe(N('Annots'), PDFArray);
    if (an) for (let i = 0; i < an.size(); i++) {
      const d = an.lookupMaybe(i, PDFDict); if (!d) continue;
      d.delete(N('AA'));
      if (codigoAccion(d.lookup(N('A'))) != null) d.delete(N('A'));
    }
  }
}

async function cargarJS() {
  try { scripts = leerJS(await PDFDocument.load(bytes, {ignoreEncryption: true})); } catch { scripts = []; }
  sucio = false; pintarJS(); titulo();
}
function marcar() { sucio = true; $('jsapply').disabled = false; titulo(); }
function pintarJS() {
  const box = $('jslist'); box.innerHTML = '';
  if (!scripts.length) box.innerHTML = '<p class="vacio">Este PDF no lleva JavaScript. Pulsa «Añadir script» para ponerle uno.</p>';
  scripts.forEach((s, i) => {
    const c = document.createElement('div'); c.className = 'sc';
    const nm = Object.assign(document.createElement('input'), {type: 'text', value: s.name, placeholder: 'Nombre del script'});
    const rm = Object.assign(document.createElement('button'), {className: 'btn danger', title: 'Quitar este script', innerHTML: icono('trash')});
    rm.setAttribute('aria-label', 'Quitar este script');
    const ta = Object.assign(document.createElement('textarea'), {value: s.code, spellcheck: false, placeholder: '// código JavaScript'});
    nm.oninput = () => { s.name = nm.value; marcar(); };
    ta.oninput = () => { s.code = ta.value; marcar(); };
    ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); } };
    rm.onclick = () => { scripts.splice(i, 1); pintarJS(); marcar(); };
    const fila = document.createElement('div'); fila.append(nm, rm);
    c.append(fila, ta); box.appendChild(c);
  });
  $('jsapply').disabled = !sucio;
  $('bjs').classList.toggle('has', scripts.length > 0);
  $('bjs').title = scripts.length ? `Este PDF lleva ${scripts.length} script(s)` : 'Este PDF no lleva JavaScript';
}
$('bjs').onclick = () => { $('fp').classList.remove('open'); $('jsp').classList.toggle('open'); pintarFormBar(); };
$('bjsx').onclick = () => $('jsp').classList.remove('open');
$('jsadd').onclick = () => {
  scripts.push({name: 'script' + (scripts.length + 1), code: '// Se ejecuta al abrir el PDF en Acrobat u otro lector\napp.alert("Hola");'});
  pintarJS(); marcar(); $('jslist').scrollTop = 1e6;
};
$('jsapply').onclick = () => editar(d => ponerJS(d, scripts), 'Scripts aplicados al PDF');
$('jsclear').onclick = () => editar(d => quitarTodoJS(d), 'JavaScript quitado del PDF');

// ---------- herramientas de documento (menú Herramientas) ----------
// Cada acción abre el mismo <dialog> (#dtool) con sus opciones. dialogo({titulo, verbo, cuerpo(box), ok}):
// ok() devuelve undefined/true = cerrar, un texto = mostrar ese error, {info} = mostrar un aviso, false = seguir abierto sin mensaje.
const {PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFStream} = PDFLib;
const DT = $('dtool');
let dtOk = null, dtBusy = false, prevTok = 0;
function dialogo({titulo, verbo, cuerpo, ok, peligro, ancho}) {
  $('ttit').textContent = titulo; $('tok').textContent = verbo; $('tok').classList.toggle('bad', !!peligro);
  DT.style.width = ancho ? ancho + 'px' : '';
  const b = $('tbody'); b.innerHTML = ''; b.className = ''; $('terr').textContent = ''; $('terr').className = '';
  cuerpo(b); dtOk = ok; DT.showModal();
  b.querySelector('input:not([type=radio]):not([type=checkbox]):not([type=range]),select,textarea')?.focus();
}
$('tform').onsubmit = async e => {
  e.preventDefault(); if (dtBusy || !dtOk) return;
  dtBusy = true; const lbl = $('tok').textContent, er = $('terr'); $('tok').disabled = $('tcancel').disabled = true; er.textContent = ''; er.className = '';
  let r; try { r = await dtOk(); } catch (x) { r = 'No se pudo: ' + x.message; }
  dtBusy = false; $('tcancel').disabled = false; $('tok').disabled = false; $('tok').textContent = lbl;
  if (typeof r === 'string') er.textContent = r; else if (r && r.info) { er.textContent = r.info; er.className = 'info'; } else if (r !== false) DT.close();
};
$('tcancel').onclick = () => DT.close();
DT.addEventListener('cancel', e => { if (dtBusy) e.preventDefault(); });
DT.addEventListener('close', () => { if (DT.open) return; dtOk = null; prevTok++; $('tbody').innerHTML = ''; });   // si ya se abrió otro diálogo, este aviso es del anterior

const aviso = m => Object.assign(new Error(m), {userMsg: m});
const num = (id, a, b, def) => { const t = $(id).value.trim(), v = t === '' ? NaN : +t; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def; };
const mm = p => p * 25.4 / 72, pt = x => x * 72 / 25.4;
const fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024).toLocaleString('es') + ' KB' : (n / 1048576).toLocaleString('es', {maximumFractionDigits: 1}) + ' MB';
const enDoc = async (fn, msg) => (await editar(fn, msg)) ? undefined : (editar.err || 'No se pudo aplicar. Inténtalo otra vez.');
function validarTexto(font, t) {                      // ponytail: solo caracteres WinAnsi (fuentes estándar del PDF)
  try { font.widthOfTextAtSize(t, 10); } catch { throw aviso('El texto lleva un carácter que el PDF no puede escribir. Usa letras, números y signos comunes.'); }
}

// Geometría de la página tal como se VE (con /Rotate): la vista tiene origen abajo-izquierda y tamaño W×H.
// aPdf pasa un punto de la vista a coordenadas PDF; el giro del texto/imagen en PDF es el de la vista + g.r.
function geom(pg) {
  const b = pg.getCropBox(), r = ((pg.getRotation().angle % 360) + 360) % 360, gira = r % 180 !== 0;
  return {x0: b.x, y0: b.y, w: b.width, h: b.height, r, W: gira ? b.height : b.width, H: gira ? b.width : b.height};
}
function aPdf(g, u, v) {
  return g.r === 0 ? [g.x0 + u, g.y0 + v] : g.r === 90 ? [g.x0 + g.w - v, g.y0 + u] : g.r === 180 ? [g.x0 + g.w - u, g.y0 + g.h - v] : [g.x0 + v, g.y0 + g.h - u];
}
function textoEn(pg, font, t, size, cu, cv, ang, o) {   // texto centrado en (cu, cv) de la vista, girado ang° (antihorario) respecto a la vista
  const g = geom(pg), tw = font.widthOfTextAtSize(t, size), th = font.heightAtSize(size, {descender: false}), a = ang * Math.PI / 180;
  const [x, y] = aPdf(g, cu - (tw / 2 * Math.cos(a) - th / 2 * Math.sin(a)), cv - (tw / 2 * Math.sin(a) + th / 2 * Math.cos(a)));
  pg.drawText(t, {x, y, size, font, rotate: degrees(ang + g.r), ...o});
}

// "Páginas": elegidas / actual / todas. Devuelve () => índices.
function ambito(box, {actual, cambio} = {}) {
  const ops = [];
  if (sel.size) ops.push(['sel', `Páginas elegidas (${sel.size})`]);
  if (actual) ops.push(['act', `Solo la página ${curPage + 1}`]);
  ops.push(['all', `Todas las páginas (${pdf.numPages})`]);
  const f = document.createElement('fieldset'); f.className = 'fs';
  if (ops.length === 1) {
    f.innerHTML = '<legend>Páginas</legend><p class="note"></p>';
    f.querySelector('p').textContent = pdf.numPages === 1 ? 'Se aplicará a la única página.' : `Se aplicará a las ${pdf.numPages} páginas.`;
  } else {
    f.innerHTML = '<legend>Páginas</legend>' + ops.map(([v, t]) => `<label class="rad"><input type="radio" name="amb" value="${v}"${v === (sel.size ? 'sel' : 'all') ? ' checked' : ''}>${t}</label>`).join('');
    f.onchange = () => cambio && cambio();
  }
  box.appendChild(f);
  return () => { const q = f.querySelector(':checked'), v = q ? q.value : 'all'; return v === 'sel' ? orden() : v === 'act' ? [curPage] : [...Array(pdf.numPages).keys()]; };
}
// Vista previa real: copia la primera página afectada a un PDF nuevo, le aplica lo mismo que se aplicará de verdad y la dibuja.
function previa(box, getIdx, aplicar) {
  const w = document.createElement('div'); w.className = 'tprev';
  const cv = document.createElement('canvas'), cap = document.createElement('small'); cv.width = 440; cv.height = 620; cap.setAttribute('aria-live', 'polite');
  w.append(cv, cap); box.appendChild(w);
  const srcP = PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true}); srcP.catch(() => {});
  let t = 0;
  const run = async () => {
    const my = ++prevTok;
    try {
      const idx = getIdx(), i = idx.length ? idx[0] : curPage, src = await srcP, d = await PDFDocument.create();
      const [pg] = await d.copyPages(src, [i]); d.addPage(pg);
      await aplicar(d, [0]);
      const out = await d.save({updateFieldAppearances: false});
      if (my !== prevTok) return;
      const doc = await pdfjsLib.getDocument({data: out, isEvalSupported: false}).promise, p = await doc.getPage(1);
      const vp = p.getViewport({scale: 440 / p.getViewport({scale: 1}).width}), oc = document.createElement('canvas');
      oc.width = vp.width; oc.height = vp.height;
      await p.render({canvasContext: oc.getContext('2d'), viewport: vp, background: '#fff'}).promise; doc.destroy();
      if (my !== prevTok) return;
      cv.width = oc.width; cv.height = oc.height; cv.getContext('2d').drawImage(oc, 0, 0);
      cap.textContent = `Vista previa · página ${i + 1}`;
    } catch (e) { if (my === prevTok) cap.textContent = e.userMsg || ''; }
  };
  run();
  return () => { clearTimeout(t); t = setTimeout(run, 180); };
}
const campos = (box, html) => { const d = document.createElement('div'); d.className = 'tf'; d.innerHTML = html; box.appendChild(d); return d; };

// --- 1. marca de agua ---
function marcaAgua() {
  let col = '#667085', refresca = () => {}, getIdx = () => [];
  const dibujar = async (d, idx) => {
    const t = $('w-t').value.trim(), size = num('w-s', 8, 400, 72), ang = num('w-a', -90, 90, 45), op = num('w-o', 5, 100, 30) / 100;
    if (!t) throw aviso('Escribe el texto de la marca de agua.');
    const font = await d.embedFont(StandardFonts.HelveticaBold); validarTexto(font, t);
    for (const i of idx) { const pg = d.getPage(i), g = geom(pg); textoEn(pg, font, t, size, g.W / 2, g.H / 2, ang, {color: rgbHex(col), opacity: op}); }
  };
  dialogo({titulo: 'Marca de agua', verbo: 'Añadir marca de agua', ancho: 700, cuerpo: box => {
    box.classList.add('cols');
    const f = campos(box, `<label class="fld"><span>Texto</span><input type="text" id="w-t" maxlength="60" autocomplete="off" spellcheck="false"></label>
      <div class="two"><label class="fld"><span>Tamaño (pt)</span><input type="number" id="w-s" min="8" max="400"></label>
      <label class="fld"><span>Ángulo (°)</span><input type="number" id="w-a" min="-90" max="90" step="5"></label></div>
      <label class="fld"><span>Opacidad: <output id="w-ov"></output></span><input type="range" id="w-o" min="5" max="100" step="5"></label>
      <div class="fld"><span id="w-cl">Color</span><div class="og" id="w-c" role="group" aria-labelledby="w-cl"></div></div>`);
    $('w-t').value = 'BORRADOR'; $('w-s').value = 72; $('w-a').value = 45; $('w-o').value = 30; $('w-ov').textContent = '30 %';
    const pintaCol = () => swatches($('w-c'), () => col, c => { col = c; refresca(); pintaCol(); });
    pintaCol();
    getIdx = ambito(f, {actual: true, cambio: () => refresca()});
    refresca = previa(box, () => getIdx(), dibujar);
    f.addEventListener('input', e => { if (e.target.id === 'w-o') $('w-ov').textContent = e.target.value + ' %'; refresca(); });
  }, ok: () => enDoc(d => dibujar(d, getIdx()), 'Marca de agua añadida')});
}

// --- 2. números de página / encabezado y pie ---
function numeros() {
  let refresca = () => {}, getIdx = () => [];
  const POS = [['top-left', 'Arriba a la izquierda'], ['top-center', 'Arriba al centro'], ['top-right', 'Arriba a la derecha'], ['bottom-left', 'Abajo a la izquierda'], ['bottom-center', 'Abajo al centro'], ['bottom-right', 'Abajo a la derecha']];
  const dibujar = async (d, idx) => {
    const fmt = $('n-f').value, size = num('n-s', 6, 72, 10), m = pt(num('n-m', 0, 100, 12)), ini = Math.round(num('n-i', -9999, 99999, 1)), total = pdf.numPages;
    if (!fmt.trim()) throw aviso('Escribe el texto. Por ejemplo: Página {n} de {total}');
    const font = await d.embedFont(StandardFonts.Helvetica), [v, h] = $('tbody').querySelector('[name=pos]:checked').value.split('-');
    const texto = k => fmt.replaceAll('{n}', ini + k).replaceAll('{total}', total);
    validarTexto(font, texto(0));
    idx.forEach((i, k) => {
      const pg = d.getPage(i), g = geom(pg), t = texto(k), tw = font.widthOfTextAtSize(t, size), th = font.heightAtSize(size, {descender: false});
      const cu = h === 'left' ? m + tw / 2 : h === 'right' ? g.W - m - tw / 2 : g.W / 2, cv = v === 'top' ? g.H - m - th / 2 : m + th / 2;
      textoEn(pg, font, t, size, cu, cv, 0, {color: rgb(.2, .2, .2)});
    });
  };
  dialogo({titulo: 'Números de página y pie', verbo: 'Añadir números de página', ancho: 700, cuerpo: box => {
    box.classList.add('cols');
    const f = campos(box, `<label class="fld"><span>Texto</span><input type="text" id="n-f" autocomplete="off" spellcheck="false"><small>{n} es el número de página y {total} el total.</small></label>
      <fieldset class="fs"><legend>Posición</legend><div class="posg">${POS.map(([v, t]) => `<label class="pos ${v}"><input type="radio" name="pos" value="${v}" class="sr" aria-label="${t}"${v === 'bottom-center' ? ' checked' : ''}><span title="${t}"></span></label>`).join('')}</div></fieldset>
      <div class="three"><label class="fld"><span>Tamaño (pt)</span><input type="number" id="n-s" min="6" max="72"></label>
      <label class="fld"><span>Margen (mm)</span><input type="number" id="n-m" min="0" max="100"></label>
      <label class="fld"><span>Empezar en</span><input type="number" id="n-i" min="-9999" max="99999"></label></div>`);
    $('n-f').value = 'Página {n} de {total}'; $('n-s').value = 10; $('n-m').value = 12; $('n-i').value = 1;
    getIdx = ambito(f, {actual: true, cambio: () => refresca()});
    refresca = previa(box, () => getIdx(), dibujar);
    f.addEventListener('input', () => refresca()); f.addEventListener('change', () => refresca());
  }, ok: () => enDoc(d => dibujar(d, getIdx()), 'Números de página añadidos')});
}

// --- 3. propiedades del documento ---
function ponerInfo(d, k, v) { const info = d.getInfoDict(); if (v) info.set(N(k), PDFHexString.fromText(v)); else info.delete(N(k)); }
async function propiedades() {
  if (!pdf) return;
  let src;
  try { src = await PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true}); } catch (e) { return toast('No se pudieron leer las propiedades: ' + e.message); }
  const g = geom(src.getPage(0)), A = mm(g.W), B = mm(g.H);
  const casi = (a, b) => Math.abs(a - b) < 2, formato = [['A4', 210, 297], ['Carta', 215.9, 279.4], ['A3', 297, 420], ['Oficio', 215.9, 355.6]].find(([, w, h]) => casi(A, w) && casi(B, h) || casi(A, h) && casi(B, w));
  const fecha = x => x ? x.toLocaleString('es', {dateStyle: 'medium', timeStyle: 'short'}) : '—';
  const ini = {t: src.getTitle() || '', a: src.getAuthor() || '', s: src.getSubject() || '', k: src.getKeywords() || ''};
  const filas = [['Páginas', String(src.getPageCount())], ['Tamaño de la primera página', `${Math.round(A)} × ${Math.round(B)} mm${formato ? ' (' + formato[0] + ')' : ''}`], ['Creado con', src.getCreator() || '—'],
    ['Productor', src.getProducer() || '—'], ['Creado', fecha(src.getCreationDate())], ['Modificado', fecha(src.getModificationDate())], ['Tamaño del archivo', fmtBytes(bytes.length)]];
  dialogo({titulo: 'Propiedades del documento', verbo: 'Guardar propiedades', cuerpo: box => {
    const f = campos(box, `<label class="fld"><span>Título</span><input type="text" id="p-t" autocomplete="off"></label>
      <label class="fld"><span>Autor</span><input type="text" id="p-a" autocomplete="off"></label>
      <label class="fld"><span>Asunto</span><input type="text" id="p-s" autocomplete="off"></label>
      <label class="fld"><span>Palabras clave</span><input type="text" id="p-k" autocomplete="off"><small>Sepáralas con comas.</small></label><dl class="props"></dl>`);
    $('p-t').value = ini.t; $('p-a').value = ini.a; $('p-s').value = ini.s; $('p-k').value = ini.k;
    const dl = f.querySelector('dl');
    for (const [k, v] of filas) dl.append(Object.assign(document.createElement('dt'), {textContent: k}), Object.assign(document.createElement('dd'), {textContent: v}));
  }, ok: async () => {
    const v = {t: $('p-t').value.trim(), a: $('p-a').value.trim(), s: $('p-s').value.trim(), k: $('p-k').value.trim()};
    if (v.t === ini.t && v.a === ini.a && v.s === ini.s && v.k === ini.k) return {info: 'No has cambiado nada.'};
    return enDoc(d => { ponerInfo(d, 'Title', v.t); ponerInfo(d, 'Author', v.a); ponerInfo(d, 'Subject', v.s); ponerInfo(d, 'Keywords', v.k); }, 'Propiedades guardadas');
  }});
}

// --- 4. crear PDF desde imágenes / añadir imágenes como páginas ---
const PAGINAS = {a4: [595.28, 841.89], carta: [612, 792]};
async function armarImagenes(d, imgs, o) {
  for (const im of imgs) {
    let e; try { e = im.tipo === 'png' ? await d.embedPng(im.data) : await d.embedJpg(im.data); } catch { throw new Error(`No se pudo leer «${im.name}». Quítala de la lista y vuelve a intentarlo.`); }
    const w = e.width, h = e.height, m = o.m;
    let pw, ph, s;
    if (o.tam === 'fit') { s = Math.min(.75, 1200 / Math.max(w, h)); pw = w * s + 2 * m; ph = h * s + 2 * m; }   // 96 ppp, con tope: el PDF admite páginas de hasta 14 400 pt
    else { [pw, ph] = PAGINAS[o.tam]; if (o.auto && w > h) [pw, ph] = [ph, pw]; s = Math.min((pw - 2 * m) / w, (ph - 2 * m) / h); }
    const dw = w * s, dh = h * s;
    d.addPage([pw, ph]).drawImage(e, {x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh});
  }
}
async function desdeImagenes(anadir) {
  if (anadir && !pdf) return;
  const imgs = [], avisos = [];
  const traer = async () => {
    const r = await api.openImages(); if (!r) return false;
    for (const f of r.files || []) { const tipo = tipoImagen(f.data); if (tipo) imgs.push({name: f.name, data: f.data, tipo}); else avisos.push(`«${f.name}»: no es un PNG ni un JPG válido`); }
    avisos.push(...(r.errors || [])); return true;
  };
  if (!await traer()) return;
  if (!imgs.length) return toast(avisos[0] ? 'No se pudo usar la imagen: ' + avisos[0] : 'No elegiste ninguna imagen');
  let mTocado = false;
  const pintaLista = foco => {
    const ul = $('i-lista'); ul.innerHTML = '';
    imgs.forEach((im, k) => {
      const li = document.createElement('li'); li.appendChild(Object.assign(document.createElement('span'), {textContent: `${k + 1}. ${im.name}`, title: im.name}));
      const acc = [['up', 'Subir', () => { [imgs[k - 1], imgs[k]] = [imgs[k], imgs[k - 1]]; }, k === 0], ['down', 'Bajar', () => { [imgs[k + 1], imgs[k]] = [imgs[k], imgs[k + 1]]; }, k === imgs.length - 1], ['close', 'Quitar', () => imgs.splice(k, 1), false]];
      for (const [ic, tt, fn, off] of acc) {
        const b = Object.assign(document.createElement('button'), {type: 'button', className: 'btn ic', title: tt + ' ' + im.name, innerHTML: icono(ic)}); b.setAttribute('aria-label', tt + ' ' + im.name); b.disabled = off;
        b.onclick = () => { fn(); pintaLista(); }; li.appendChild(b);
      }
      ul.appendChild(li);
    });
    $('i-av').textContent = avisos.length ? 'No se pudieron usar: ' + avisos.join('; ') + '.' : '';
    $('tok').disabled = !imgs.length;
  };
  dialogo({titulo: anadir ? 'Añadir imágenes como páginas' : 'Crear PDF desde imágenes', verbo: anadir ? 'Añadir las páginas' : 'Crear PDF', ancho: 520, cuerpo: box => {
    campos(box, `<div class="fld"><span id="i-l">Imágenes (una por página)</span><ul id="i-lista" class="ilist" aria-labelledby="i-l"></ul>
      <p class="note" id="i-av" role="status"></p><div><button type="button" class="btn" id="i-mas">${icono('plus')}Añadir más imágenes</button></div></div>
      <div class="two"><label class="fld"><span>Tamaño de página</span><select id="i-t"><option value="fit">Ajustar a la imagen</option><option value="a4">A4</option><option value="carta">Carta</option></select></label>
      <label class="fld"><span>Margen (mm)</span><input type="number" id="i-m" min="0" max="50"></label></div>
      <label class="rad"><input type="checkbox" id="i-a" checked> Girar la página según la imagen (vertical u horizontal)</label>`);
    $('i-t').value = 'fit'; $('i-m').value = 0; $('i-a').disabled = true;
    $('i-m').oninput = () => { mTocado = true; };
    $('i-t').onchange = () => { $('i-a').disabled = $('i-t').value === 'fit'; if (!mTocado) $('i-m').value = $('i-t').value === 'fit' ? 0 : 10; };
    $('i-mas').onclick = async () => { if (await traer()) pintaLista(); };
    pintaLista();
  }, ok: async () => {
    if (!imgs.length) return 'Elige al menos una imagen.';
    const o = {tam: $('i-t').value, auto: $('i-a').checked, m: pt(num('i-m', 0, 50, 0))}, n = imgs.length;
    if (anadir) return enDoc(d => armarImagenes(d, imgs, o), n === 1 ? 'Se añadió 1 página' : `Se añadieron ${n} páginas`);
    if (!await confirmarCambios()) return false;
    const d = await PDFDocument.create(); await armarImagenes(d, imgs, o);
    await nuevo(await d.save(), n === 1 ? imgs[0].name.replace(/\.[^.]+$/, '') + '.pdf' : 'Imágenes.pdf');
    await api.setPath(null); savedBytes = null; titulo();     // documento nuevo sin ruta: Ctrl+S pedirá «Guardar como»
    toast(n === 1 ? 'PDF creado. Guárdalo con Ctrl+S' : `PDF creado con ${n} páginas. Guárdalo con Ctrl+S`);
  }});
}

// --- 5. exportar páginas como PNG ---
function exportarPng() {
  let getIdx = () => [];
  const medida = async () => {
    const idx = getIdx(), res = +$('e-r').value; if (!idx.length) return;
    const v = (await pdf.getPage(idx[0] + 1)).getViewport({scale: res});
    $('e-m').textContent = `Cada imagen medirá unos ${Math.round(v.width)} × ${Math.round(v.height)} px.`;
  };
  dialogo({titulo: 'Exportar como imágenes', verbo: 'Guardar imágenes', ancho: 460, cuerpo: box => {
    const f = campos(box, '');
    getIdx = ambito(f, {actual: true, cambio: medida});
    f.insertAdjacentHTML('beforeend', `<label class="fld"><span>Calidad</span><select id="e-r"><option value="1">1x · 72 ppp (pantalla)</option><option value="2">2x · 144 ppp</option><option value="3">3x · 216 ppp (impresión)</option></select><small id="e-m"></small></label>
      <p class="note">Te pido una carpeta y guardo un archivo por página, con nombres como nombre_p3.png.</p>`);
    $('e-r').value = '2'; $('e-r').onchange = medida; medida();
  }, ok: async () => {
    const idx = getIdx(), res = +$('e-r').value, files = [];
    if (!idx.length) return 'No hay páginas que exportar.';
    for (const [k, i] of idx.entries()) {
      $('tok').textContent = `Preparando ${k + 1} de ${idx.length}…`;
      const p = await pdf.getPage(i + 1), b = p.getViewport({scale: 1}), vp = p.getViewport({scale: Math.min(res, 8000 / Math.max(b.width, b.height))});   // tope: los lienzos enormes fallan
      const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise;
      const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) throw new Error('no se pudo crear la imagen de la página ' + (i + 1));
      files.push({name: `${base()}_p${i + 1}.png`, data: new Uint8Array(await blob.arrayBuffer())}); cv.width = cv.height = 0;
    }
    $('tok').textContent = 'Guardando…';
    const n = await api.saveImages(files);
    if (!n) return false;
    toast(n === 1 ? '1 imagen guardada en la carpeta' : `${n} imágenes guardadas en la carpeta`);
  }});
}

// --- 6. rellenar formularios (AcroForm) ---
let formCtl = [], formXfa = false;
function pintarFormBar() { $('formbar').hidden = !(formN && !formVisto && !$('fp').classList.contains('open') && !$('jsp').classList.contains('open')); }
async function revisarForm() {
  const doc = pdf; let n = 0;
  try { const f = await doc.getFieldObjects(); n = f ? Object.values(f).flat().filter(x => ['text', 'checkbox', 'radiobutton', 'combobox', 'listbox'].includes(x.type)).length : 0; } catch {}
  if (doc !== pdf) return;
  formXfa = false;
  if (n) try { formXfa = (await PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true})).catalog.lookupMaybe(N('AcroForm'), PDFDict)?.has(N('XFA')) || false; } catch {}   // getForm() de pdf-lib borra el /XFA al guardar
  if (doc !== pdf) return;
  formN = n; $('fpxfa').hidden = !formXfa; pintarFormBar();
  if ($('fp').classList.contains('open')) n ? poblarForm() : $('fp').classList.remove('open');
}
function abrirForm() {
  if (!formN) return toast('Este PDF no tiene campos para rellenar');
  $('jsp').classList.remove('open'); $('fp').classList.add('open'); pintarFormBar(); poblarForm();
}
async function poblarForm() {
  const box = $('fplist'); box.innerHTML = '<p class="vacio">Leyendo los campos…</p>'; formCtl = [];
  let fields;
  try { fields = (await PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true})).getForm().getFields(); }
  catch (e) { box.innerHTML = ''; box.append(Object.assign(document.createElement('p'), {className: 'vacio', textContent: 'No se pudo leer el formulario: ' + e.message})); return; }
  box.innerHTML = ''; let k = 0;
  for (const f of fields) {
    const nombre = f.getName(), id = 'fpf' + (k++), fila = document.createElement('div'); fila.className = 'ffield';
    const rotulo = Object.assign(document.createElement('label'), {htmlFor: id, textContent: nombre});
    let ctl = null, ro = false; try { ro = f.isReadOnly(); } catch {}
    if (f instanceof PDFTextField) {
      const multi = f.isMultiline(), el = document.createElement(multi ? 'textarea' : 'input'); el.id = id; el.disabled = ro; if (!multi) el.type = 'text'; el.value = f.getText() ?? '';
      const ini = el.value; fila.append(rotulo, el);
      ctl = {get: () => el.value, ini, aplicar: (form, v) => form.getTextField(nombre).setText(v || undefined)};
    } else if (f instanceof PDFCheckBox) {
      const el = Object.assign(document.createElement('input'), {type: 'checkbox', id, checked: f.isChecked(), disabled: ro}); fila.className += ' chk'; fila.append(el, rotulo);
      ctl = {get: () => el.checked, ini: el.checked, aplicar: (form, v) => v ? form.getCheckBox(nombre).check() : form.getCheckBox(nombre).uncheck()};
    } else if (f instanceof PDFRadioGroup) {
      const fs = document.createElement('fieldset'), ini = f.getSelected() ?? '';
      fs.appendChild(Object.assign(document.createElement('legend'), {textContent: nombre}));
      for (const o of f.getOptions()) { const l = document.createElement('label'); l.className = 'rad'; l.append(Object.assign(document.createElement('input'), {type: 'radio', name: id, value: o, checked: o === ini, disabled: ro}), document.createTextNode(o)); fs.appendChild(l); }
      fila.appendChild(fs);
      ctl = {get: () => fs.querySelector(':checked')?.value ?? '', ini, aplicar: (form, v) => { if (v) form.getRadioGroup(nombre).select(v); }};
    } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
      const lista = f instanceof PDFOptionList, el = document.createElement('select'); el.id = id; el.disabled = ro;
      if (lista) { el.multiple = true; el.size = Math.min(6, Math.max(3, f.getOptions().length)); } else el.appendChild(new Option('', ''));
      const ya = new Set(f.getSelected());
      for (const o of f.getOptions()) el.appendChild(Object.assign(new Option(o, o), {selected: ya.has(o)}));
      const val = () => [...el.selectedOptions].map(o => o.value).filter(Boolean).join('\u0001'), ini = val(); fila.append(rotulo, el);
      ctl = {get: val, ini, aplicar: (form, v) => { const fld = lista ? form.getOptionList(nombre) : form.getDropdown(nombre); if (v) fld.select(lista ? v.split('\u0001') : v); else fld.clear(); }};
    } else continue;                                  // botones y firmas: no se rellenan aquí
    if (ro) fila.title = 'Este campo es de solo lectura';
    formCtl.push({nombre, ...ctl}); box.appendChild(fila);
  }
  if (!formCtl.length) box.innerHTML = '<p class="vacio">Este PDF no tiene campos que se puedan rellenar.</p>';
  $('fpn').textContent = formCtl.length === 1 ? '1 campo' : formCtl.length + ' campos';
}
async function aplicarForm() {
  const cambiados = formCtl.filter(c => c.get() !== c.ini), aplanar = $('fpflat').checked, fallos = [];
  if (!cambiados.length && !aplanar) return toast('No has cambiado ningún campo');
  const ok = await editar(async d => {
    const form = d.getForm(), font = await d.embedFont(StandardFonts.Helvetica);
    for (const c of cambiados) { try { c.aplicar(form, c.get()); } catch { fallos.push(c.nombre); } }
    for (const f of form.getFields()) { try { if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(font); } catch { if (!fallos.includes(f.getName())) fallos.push(f.getName()); } }
    if (aplanar) form.flatten({updateFieldAppearances: false});
    return d.save({updateFieldAppearances: false});    // la apariencia se actualizó campo a campo: un campo roto no frena a los demás
  }, aplanar ? 'Formulario rellenado y aplanado' : 'Formulario rellenado');
  if (ok && fallos.length) toast('Formulario rellenado, pero estos campos fallaron: ' + fallos.join(', ') + '. Revisa que su texto no lleve símbolos raros.', 'Deshacer', deshacer);
}
$('bform').onclick = abrirForm; $('bformx').onclick = () => { formVisto = true; pintarFormBar(); };
$('fpx').onclick = () => { $('fp').classList.remove('open'); pintarFormBar(); };
$('fpapply').onclick = aplicarForm;

// --- 7. ocultar información (redacción real) ---
// Las zonas se marcan sobre la vista (puntos a escala 1, como el resto de anotaciones). Al aplicar, cada página con marcas se
// dibuja con pdf.js, se pintan las zonas en negro y la página se sustituye por esa imagen en un documento NUEVO: pdf-lib no borra
// los objetos huérfanos al quitar una página, así que reconstruir el documento es lo único que garantiza que el texto no se queda en el archivo.
function svgRed(it, k, op = 1) {
  const x = Math.min(it.a.x, it.b.x) * k, y = Math.min(it.a.y, it.b.y) * k;
  return svgEl('rect', {x, y, width: Math.abs(it.b.x - it.a.x) * k, height: Math.abs(it.b.y - it.a.y) * k, fill: '#000', 'fill-opacity': op, stroke: '#FFD23F', 'stroke-width': 1.5, 'stroke-dasharray': '5 3'});
}
function pintarRed() {
  document.querySelectorAll('.ov .red').forEach(g => g.replaceChildren());
  for (const it of red) { const ov = $('p' + it.i)?._ov; if (ov) ov.querySelector('.red').appendChild(svgRed(it, ov._k)); }
}
function marcarRed(ctx, e) {
  e.preventDefault();
  const a = vistaDe(ctx, e), live = ctx.ov.querySelector('.live'), K = ctx.c._k; let b = a;
  gesto(ctx, e, ev => { b = vistaDe(ctx, ev); live.replaceChildren(svgRed({a, b}, K, .55)); }, ev => {
    live.replaceChildren(); if (!ev) return;
    b = vistaDe(ctx, ev);
    if (Math.abs(b.x - a.x) * K < 4 || Math.abs(b.y - a.y) * K < 4) return;
    red.push({i: ctx.i, a, b}); pintarRed(); pintarSel(); titulo();
  });
}
function sinSaltos(pg) {                              // un enlace interno hacia una página tapada arrastraría esa página entera al copiar
  const an = pg.node.lookupMaybe(N('Annots'), PDFArray); if (!an) return;
  for (let k = 0; k < an.size(); k++) {
    const a = an.lookupMaybe(k, PDFDict); if (!a) continue;
    a.delete(N('Dest')); const acc = a.lookupMaybe(N('A'), PDFDict);
    if (acc && String(acc.lookup(N('S'))) === '/GoTo') a.delete(N('A'));
  }
}
// Fugas posibles al copiar páginas "limpias": /Resources compartidos (arrastran XObjects, patrones, etc. de la página tapada), campos de
// formulario (el /Parent del widget lleva a los /Kids de la tapada) y enlaces internos. Se corta cada vía y al final se BUSCA el texto tapado.
const textoStream = o => {                              // null si no se puede leer: entonces no se poda nada (mejor conservar de más que perder contenido)
  try { const u = o instanceof PDFRawStream ? decodePDFRawStream(o).decode() : o.getUnencodedContents(); return new TextDecoder('latin1').decode(u); } catch { return null; }
};
const nomPdf = s => s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const CATS = {XObject: ['Do'], Pattern: ['scn', 'SCN', 'sc', 'SC'], ExtGState: ['gs'], Shading: ['sh'], Properties: ['BDC', 'DP']};   // categoría de /Resources -> operadores que usan sus nombres
const nombresUsados = s => {
  const u = {};
  for (const [c, ops] of Object.entries(CATS)) {
    u[c] = new Set();
    for (const m of s.matchAll(new RegExp('/([^\\s/\\[\\]<>()]+)\\s+(?:' + ops.join('|') + ')(?![A-Za-z*\'"])', 'g'))) u[c].add(nomPdf(m[1]));
  }
  return u;
};
function contenidoPag(node) {
  const c = node.lookup(N('Contents')), partes = c instanceof PDFArray ? c.asArray().map((_, k) => c.lookup(k)) : [c];
  let s = '';
  for (const x of partes) { if (!(x instanceof PDFStream)) continue; const t = textoStream(x); if (t === null) return null; s += t + '\n'; }
  return s;
}
function podarRecursos(holder, contenido, vistos) {   // holder = página o diccionario de un Form XObject / patrón de mosaico: recursos propios y sin lo que no usa
  if (vistos.has(holder) || contenido === null) return; vistos.add(holder);   // sin contenido legible no se toca nada
  const res = holder.lookupMaybe(N('Resources'), PDFDict); if (!res) return;
  const usados = nombresUsados(contenido);
  for (let hecho = false; !hecho;) {                     // un Form o patrón sin /Resources propios usa los de quien lo llama: sus nombres cuentan aquí
    hecho = true;
    for (const c of ['XObject', 'Pattern']) {
      const sub = res.lookupMaybe(N(c), PDFDict); if (!sub) continue;
      for (const nom of [...usados[c]]) {
        const o = sub.lookup(N(nom));
        if (!(o instanceof PDFStream) || o.dict.has(N('Resources')) || vistos.has(o)) continue;
        vistos.add(o); const t = textoStream(o); if (t === null) return;   // no se puede saber qué usa: se deja todo
        const u2 = nombresUsados(t); hecho = false;
        for (const k of Object.keys(CATS)) u2[k].forEach(n => usados[k].add(n));
      }
    }
  }
  const nueva = holder.context.obj({});
  for (const [k, v] of res.entries()) nueva.set(k, v);   // copia propia: el diccionario original puede ser de varias páginas
  for (const c of Object.keys(CATS)) {
    const sub = res.lookupMaybe(N(c), PDFDict); if (!sub) continue;
    const propio = holder.context.obj({});
    for (const [k, v] of sub.entries()) {
      if (!usados[c].has(k.decodeText())) continue;
      propio.set(k, v);
      const o = sub.lookup(k);
      if ((c === 'XObject' || c === 'Pattern') && o instanceof PDFStream && o.dict.has(N('Resources'))) podarRecursos(o.dict, textoStream(o), vistos);
    }
    nueva.set(N(c), propio);
  }
  holder.set(N('Resources'), nueva);
}
// Operandos de texto en bruto (Tj/TJ): cadenas ( ) y < > tal como están en el contenido, sin depender de la codificación de la fuente (Identity-H, /Differences…)
function operandos(s, out) {
  for (const m of s.matchAll(/\(((?:\\[\s\S]|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>/g)) {
    let t;
    if (m[2] !== undefined) { const h = m[2].replace(/\s+/g, ''); t = h.length % 2 ? '' : h.replace(/../g, x => String.fromCharCode(parseInt(x, 16))); }
    else t = m[1].replace(/\\([0-7]{1,3}|[\s\S])/g, (_, e) => /^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8) & 255) : ({n: '\n', r: '\r', t: '\t', b: '\b', f: '\f'}[e] ?? e));
    if (t.length >= 4) out.add(t);
  }
}
function operandosPagina(node, out, vistos = new Set()) {   // de la página y de los Form/patrones que usa (recursivo)
  const c = contenidoPag(node); if (c === null) return;
  const rec = (cont, res) => {
    operandos(cont, out);
    if (!res) return;
    const u = nombresUsados(cont);
    for (const cat of ['XObject', 'Pattern']) {
      const sub = res.lookupMaybe(N(cat), PDFDict); if (!sub) continue;
      for (const n of u[cat]) {
        const o = sub.lookup(N(n)); if (!(o instanceof PDFStream) || vistos.has(o)) continue;
        vistos.add(o); const t = textoStream(o); if (t === null) continue;
        rec(t, o.dict.lookupMaybe(N('Resources'), PDFDict) || res);
      }
    }
  };
  rec(c, node.lookupMaybe(N('Resources'), PDFDict));
}
function buscarFugas(nd, terminos, crudos) {            // primer término (o texto en bruto) que aparezca en alguna cadena o stream (descomprimido); null si no hay
  const hex = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase();
  const h8 = s => hex(s).replace(/(..)(..)/g, (_, a, b) => b), h16 = s => 'FEFF' + hex(s);
  const enCadena = s => terminos.find(t => s.includes(t));
  const ver = o => {
    if (o instanceof PDFString || o instanceof PDFHexString) { let s = ''; try { s = o.decodeText(); } catch {} return enCadena(s) || enCadena(o.asString ? o.asString() : ''); }
    if (o instanceof PDFDict) { for (const [, v] of o.entries()) { const r = ver(v); if (r) return r; } }
    else if (o instanceof PDFArray) { for (const v of o.asArray()) { const r = ver(v); if (r) return r; } }
  };
  const info = nd.context.trailerInfo.Info;            // Título/Autor/...: ya se muestran en el aviso para que el usuario los revise
  for (const [ref, o] of nd.context.enumerateIndirectObjects()) {
    if (ref === info) continue;
    if (o instanceof PDFStream) {
      const r0 = ver(o.dict); if (r0) return {t: r0};
      // solo streams que pueden llevar texto visible: Forms (incluye las apariencias de anotaciones) y patrones de mosaico. No el contenido de las
      // páginas (es lo que se conserva), ni fuentes, ICC, XMP ni imágenes (sus tablas llevan licencias y nombres que coinciden por azar).
      if (String(o.dict.get(N('Subtype'))) !== '/Form' && !o.dict.has(N('PatternType'))) continue;
      const s = textoStream(o) ?? '', up = s.toUpperCase();
      const r = terminos.find(t => s.includes(t) || up.includes(h8(t)) || up.includes(h16(t)));
      if (r) return {t: r};
      const ops = new Set(); operandos(s, ops);          // también literales con escapes () y hex, ya decodificados
      const b = crudos.find(t => ops.has(t) || s.includes(t) || up.includes(h8(t)));
      if (b) return {t: b, crudo: true};
    } else { const r = ver(o); if (r) return {t: r}; }
  }
  return null;
}
async function terminosTapados(pgs, total, d) {         // textos de las páginas tapadas que NO aparecen en las demás (un encabezado repetido no cuenta)
  const strs = async i => {
    const p = await pdf.getPage(i + 1), out = (await p.getTextContent()).items.map(t => t.str);
    for (const a of await p.getAnnotations()) for (const v of [a.fieldValue, a.contents, a.contentsObj && a.contentsObj.str, a.alternativeText].flat()) if (typeof v === 'string') out.push(v);
    return out;
  };
  const tapados = new Set(), lineas = new Set(), resto = [], porPag = [], crudosT = new Set(), crudosL = new Set();
  for (let i = 0; i < total; i++) {
    const s = await strs(i); porPag.push(s.join('\n'));
    if (pgs.includes(i)) s.forEach(x => { x = x.trim(); if (x.length > 4) tapados.add(x); if (x.length >= 8) lineas.add(x); x.split(/\s+/).forEach(w => w.length > 4 && tapados.add(w)); }); else resto.push(...s);
    if (d) operandosPagina(d.getPage(i).node, pgs.includes(i) ? crudosT : crudosL);
  }
  const rest = resto.join('\n'), unionL = [...crudosL].join('\u0000');   // un fragmento tapado que es parte de un texto conservado no cuenta
  const repetidos = []; for (const t of lineas) { const k = porPag.findIndex((s, i) => !pgs.includes(i) && s.includes(t)); if (k >= 0) repetidos.push({t, pagina: k + 1}); }
  return {terminos: [...tapados].filter(t => !rest.includes(t)).slice(0, 3000), repetidos, crudos: [...crudosT].filter(t => !unionL.includes(t)).slice(0, 4000)};
}
function limpiarAnotaciones(pg) {                       // quita lo que arrastraría páginas o campos de otras páginas
  const an = pg.node.lookupMaybe(N('Annots'), PDFArray); if (!an) return;
  for (let k = 0; k < an.size(); k++) {
    const a = an.lookupMaybe(k, PDFDict); if (!a) continue;
    for (const key of ['Dest', 'Parent', 'P']) a.delete(N(key));
    const acc = a.lookupMaybe(N('A'), PDFDict);
    if (acc && String(acc.lookup(N('S'))) === '/GoTo') a.delete(N('A'));
  }
}
function quitarWidgets(pg) {
  const an = pg.node.lookupMaybe(N('Annots'), PDFArray); if (!an) return;
  for (let k = an.size() - 1; k >= 0; k--) { const a = an.lookupMaybe(k, PDFDict); if (a && String(a.lookup(N('Subtype'))) === '/Widget') an.remove(k); }
}
function quitarOcultos(d, form) {                       // flatten() de pdf-lib ignora /F Hidden (2) y NoView (32) y los dibujaría: se quitan antes
  const oculto = w => { const F = w.dict.lookup(N('F')), v = F && F.asNumber ? F.asNumber() : 0; return !!(v & 2) || !!(v & 32); };
  for (const f of form.getFields()) {
    const ws = f.acroField.getWidgets(), malos = ws.filter(oculto);
    if (!malos.length) continue;
    if (malos.length === ws.length) { form.removeField(f); continue; }
    for (const w of malos) {
      f.acroField.removeWidget(f.acroField.getWidgets().indexOf(w));
      for (const p of d.getPages()) { const an = p.node.lookupMaybe(N('Annots'), PDFArray); if (an) for (let k = an.size() - 1; k >= 0; k--) if (an.lookup(k) === w.dict) an.remove(k); }
    }
  }
}
// Aplana el formulario para que ningún widget arrastre su /Parent. Devuelve {d, nivel, malos}: nivel 'ok' | 'parcial' (algunos campos no se
// pudieron dibujar y se quitaron: malos) | 'perdido' (los valores de todas las páginas se pierden). Cada intento parte de un documento recién cargado.
async function aplanarForm(bytesDoc, d0) {
  if (!d0.catalog.lookupMaybe(N('AcroForm'), PDFDict)) return {d: d0, nivel: 'ok', malos: []};
  try { quitarOcultos(d0, d0.getForm()); d0.getForm().flatten({updateFieldAppearances: true}); return {d: d0, nivel: 'ok', malos: []}; } catch {}
  const d1 = await PDFDocument.load(bytesDoc, {ignoreEncryption: true}), malos = [];
  try {
    const form = d1.getForm(), font = await d1.embedFont(StandardFonts.Helvetica);
    quitarOcultos(d1, form);
    for (const f of form.getFields()) { try { if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(font); } catch { malos.push(f.getName()); try { form.removeField(f); } catch {} } }
    form.flatten({updateFieldAppearances: false});
    return {d: d1, nivel: malos.length ? 'parcial' : 'ok', malos};
  } catch {}
  const d2 = await PDFDocument.load(bytesDoc, {ignoreEncryption: true});
  d2.getPages().forEach(quitarWidgets);
  return {d: d2, nivel: 'perdido', malos: []};
}
async function aplicarRed() {
  const pgs = [...new Set(red.map(m => m.i))].sort((a, b) => a - b);
  if (!pgs.length) return;
  const perd = [], meta = [], extra = []; let rep = [];
  try {                                                 // qué se pierde en este documento concreto (se prueba todo sobre una copia)
    const src = await PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true}), cat = src.catalog, nm = cat.lookupMaybe(N('Names'), PDFDict);
    for (const [k, t] of [['Outlines', 'marcadores'], ['PageLabels', 'etiquetas de página'], ['Metadata', 'metadatos XMP'], ['OCProperties', 'capas (las que estaban ocultas pasarán a verse)'], ['AcroForm', 'campos de formulario (se aplanan: quedan como texto fijo)']]) if (cat.has(N(k))) perd.push(t);
    if (nm && nm.has(N('EmbeddedFiles'))) perd.push('archivos adjuntos');
    for (const [t, v] of [['Título', src.getTitle()], ['Autor', src.getAuthor()], ['Asunto', src.getSubject()], ['Palabras clave', src.getKeywords()]]) if (v) meta.push(`${t}: «${v.length > 60 ? v.slice(0, 60) + '…' : v}»`);
    if (cat.has(N('AcroForm'))) {
      const r = await aplanarForm(bytes, await PDFDocument.load(bytes, {ignoreEncryption: true}));
      if (r.nivel === 'perdido') extra.push('No se pueden aplanar los campos de este PDF: los valores de los campos de las páginas no tapadas se perderán.');
      else if (r.malos.length) extra.push('Estos campos no se pueden aplanar y se perderán: ' + r.malos.join(', ') + '.');
    }
    rep = (await terminosTapados(pgs, src.getPageCount(), src)).repetidos;
  } catch {}
  dialogo({titulo: 'Ocultar información', verbo: 'Aplicar redacción', peligro: true, cuerpo: box => {
    campos(box, `<p class="warn"><b>Las páginas marcadas se convertirán en imagen:</b> el texto de esas páginas dejará de poder seleccionarse o buscarse. No se puede deshacer después de guardar.</p>
      <p id="r-n"></p><p class="note" id="r-p"></p><p class="note" id="r-m"></p><p class="note" id="r-x"></p><p class="note" id="r-r"></p>`);
    $('r-n').textContent = `${red.length === 1 ? '1 zona' : red.length + ' zonas'} en ${pgs.length === 1 ? 'la página' : 'las páginas'} ${pgs.map(i => i + 1).join(', ')}.`;
    $('r-p').textContent = 'También se quitan las anotaciones de esas páginas. En el documento se pierde: ' + (perd.length ? perd.join(', ') : 'nada más que las anotaciones') + '. El JavaScript del PDF se conserva.';
    $('r-m').textContent = meta.length ? 'Se conservan estos datos del archivo; revísalos por si dicen algo privado. ' + meta.join(' · ') : '';
    $('r-x').textContent = extra.join(' ');
    const pp = [...new Set(rep.map(r => r.pagina))];
    $('r-r').textContent = pp.length ? `Parte del texto tapado aparece también en ${pp.length === 1 ? 'la página' : 'las páginas'} ${pp.slice(0, 5).join(', ')} (por ejemplo «${rep[0].t.slice(0, 40)}»). Si debe ocultarse, tapa también esa parte.` : '';
  }, ok: async () => {
    const marcas = red.slice(), n = pgs.length;
    let aviso = '';
    const hecho = await editar(async d0 => {
      const total = d0.getPageCount(), nd = await PDFDocument.create(), limpias = [...Array(total).keys()].filter(i => !pgs.includes(i));
      const js = leerJS(d0);
      const infoV = [['Title', d0.getTitle()], ['Author', d0.getAuthor()], ['Subject', d0.getSubject()], ['Keywords', d0.getKeywords()]];
      const T = await terminosTapados(pgs, total, d0);   // antes de aplanar: lee las páginas tal como están
      for (const [f, v] of infoV) if (v) ponerInfo(nd, f, v);
      const fo = await aplanarForm(bytes, d0), d = fo.d;   // un widget arrastraría su /Parent y con él los /Kids (y el valor) de la página tapada
      if (fo.nivel === 'perdido') aviso = ' Los valores de los campos de las páginas no tapadas se han perdido.';
      else if (fo.malos.length) aviso = ' Estos campos no se pudieron aplanar y se quitaron: ' + fo.malos.join(', ') + '.';
      limpias.forEach(i => { sinSaltos(d.getPage(i)); limpiarAnotaciones(d.getPage(i)); });
      const copias = await nd.copyPages(d, limpias); let c = 0;
      for (let i = 0; i < total; i++) {
        if (!pgs.includes(i)) { nd.addPage(copias[c++]); continue; }
        const p = await pdf.getPage(i + 1), b = p.getViewport({scale: 1}), s = Math.min(200 / 72, 6000 / Math.max(b.width, b.height)), vp = p.getViewport({scale: s});
        const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await p.render({canvasContext: cx, viewport: vp, background: '#fff'}).promise;
        cx.fillStyle = '#000';
        for (const m of marcas) if (m.i === i) cx.fillRect(Math.min(m.a.x, m.b.x) * s, Math.min(m.a.y, m.b.y) * s, Math.abs(m.b.x - m.a.x) * s, Math.abs(m.b.y - m.a.y) * s);
        const jpg = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); if (!jpg) throw new Error('no se pudo crear la imagen de la página ' + (i + 1));
        const g = geom(d.getPage(i)), np = nd.addPage([g.w, g.h]), [x, y] = aPdf(g, 0, 0);
        np.setMediaBox(g.x0, g.y0, g.w, g.h); np.setRotation(degrees(g.r));
        np.drawImage(await nd.embedJpg(new Uint8Array(await jpg.arrayBuffer())), {x, y, width: g.W, height: g.H, rotate: degrees(g.r)}); cv.width = cv.height = 0;
      }
      const vistos = new Set();
      nd.getPages().forEach((q, i) => { if (!pgs.includes(i)) podarRecursos(q.node, contenidoPag(q.node), vistos); });
      nd.getPages().forEach((q, i) => {                  // apariencias /AP de las anotaciones conservadas: pueden compartir el /Resources de la página tapada
        if (pgs.includes(i)) return;
        const an = q.node.lookupMaybe(N('Annots'), PDFArray); if (!an) return;
        const ap = (o, nivel = 0) => {
          if (o instanceof PDFStream) podarRecursos(o.dict, textoStream(o), vistos);
          else if (o instanceof PDFDict && nivel < 2) for (const [, v] of o.entries()) ap(o.context.lookup(v), nivel + 1);
        };
        for (let k = 0; k < an.size(); k++) { const a = an.lookupMaybe(k, PDFDict), apd = a && a.lookupMaybe(N('AP'), PDFDict); if (apd) for (const [, v] of apd.entries()) ap(apd.context.lookup(v)); }
      });
      if (js.length) ponerJS(nd, js);
      limpiarHuerfanos(nd);                             // lo que ya nadie usa (recursos compartidos, campos) no se guarda
      const vivas = new Set(nd.getPages().map(q => q.ref));   // ninguna página vieja puede haberse colado en el archivo nuevo
      const pista = 'Prueba a aplanar el formulario, a borrar las notas o anotaciones que se refieren a esa página, o a tapar también las páginas que repiten ese contenido.';
      for (const [ref, o] of nd.context.enumerateIndirectObjects()) if (o instanceof PDFDict && String(o.get(N('Type'))) === '/Page' && !vivas.has(ref)) throw new Error('el archivo conservaría una copia de una página tapada (por un enlace, un campo o una anotación), así que no apliqué nada. ' + pista);
      const fuga = buscarFugas(nd, T.terminos, T.crudos);
      if (fuga) throw new Error(`el texto ${fuga.crudo ? 'de una página tapada' : '«' + fuga.t.slice(0, 40) + '» de una página tapada'} seguiría dentro del archivo (en un formulario, una anotación, una capa o un recurso compartido). No apliqué nada. ${pista}`);
      const out = await nd.save({updateFieldAppearances: false});
      const chk = await pdfjsLib.getDocument({data: out.slice(), isEvalSupported: false}).promise;   // comprobación: esas páginas ya no tienen texto
      try {
        if (chk.numPages !== total) throw new Error('el resultado no tiene las mismas páginas');
        for (const i of pgs) if ((await (await chk.getPage(i + 1)).getTextContent()).items.some(t => t.str.trim())) throw new Error(`el texto de la página ${i + 1} seguía en el archivo, así que no apliqué nada`);
      } finally { chk.destroy(); }
      red = [];                                       // ya verificado: cargar() no debe volver a pintar las marcas
      return out;
    }, n === 1 ? 'Información oculta en 1 página' : `Información oculta en ${n} páginas`, {redaccion: true});
    if (!hecho) { if (!red.length) red = marcas; return editar.err || 'No se pudo aplicar la redacción.'; }
    pintarRed(); pintarSel(); titulo(); if (tool === 'ocultar') setTool(null);
    if (aviso) toast((n === 1 ? 'Información oculta en 1 página.' : `Información oculta en ${n} páginas.`) + aviso, 'Deshacer', deshacer);
  }});
}

// --- 8. optimizar ---
function limpiarHuerfanos(d) {                        // pdf-lib guarda también los objetos que ya nadie usa (p. ej. páginas borradas): se quitan los inalcanzables
  const cx = d.context, vivo = new Set(), pila = [cx.trailerInfo.Root, cx.trailerInfo.Info, cx.trailerInfo.Encrypt];
  while (pila.length) {
    const o = pila.pop();
    if (o instanceof PDFRef) { if (!vivo.has(o)) { vivo.add(o); pila.push(cx.lookup(o)); } }
    else if (o instanceof PDFDict) for (const [, v] of o.entries()) pila.push(v);
    else if (o instanceof PDFArray) pila.push(...o.asArray());
    else if (o instanceof PDFStream) pila.push(o.dict);
  }
  for (const [ref] of [...cx.enumerateIndirectObjects()]) if (!vivo.has(ref)) cx.delete(ref);
}
function optimizar() {
  dialogo({titulo: 'Optimizar', verbo: 'Optimizar', ancho: 460, cuerpo: box => {
    campos(box, `<p>Tamaño ahora: <b id="o-t"></b></p>
      <p class="note">Quita lo que el archivo ya no usa (por ejemplo, páginas que borraste) y lo guarda de forma más compacta. No vuelve a comprimir las imágenes, así que en muchos PDF el ahorro es pequeño.</p>
      <label class="rad"><input type="checkbox" id="x-meta"> Quitar también los metadatos XMP (datos de edición ocultos)</label>`);
    $('o-t').textContent = fmtBytes(bytes.length);
  }, ok: async () => {
    if (red.length) return 'Aplica o quita las marcas de «Ocultar» antes de optimizar.';
    if (!await aplicarTodo()) return 'No se pudo aplicar lo que tenías pendiente.';
    const antes = bytes.length, d = await PDFDocument.load(bytes);
    if ($('x-meta').checked) d.catalog.delete(N('Metadata'));
    limpiarHuerfanos(d);
    const out = await d.save({useObjectStreams: true}), ahora = out.length;
    if (ahora > antes * .98) return {info: `Este PDF ya estaba optimizado: el ahorro sería de solo ${fmtBytes(Math.max(0, antes - ahora))}. No hice cambios.`};
    return enDoc(() => out, `Optimizado: ${fmtBytes(antes)} → ${fmtBytes(ahora)} (−${Math.round((1 - ahora / antes) * 100)} %)`);
  }});
}

// --- menú Herramientas ---
const HERR = [
  'Modificar el documento',
  {ic: 'stamp', t: 'Marca de agua', d: 'Pon un texto suave sobre las páginas, como «Borrador».', f: marcaAgua},
  {ic: 'hash', t: 'Números de página y pie', d: 'Numera las páginas o añade un encabezado.', f: numeros},
  {ic: 'redact', t: 'Ocultar información', d: 'Tapa datos privados de verdad: el texto de debajo desaparece.', f: () => tool !== 'ocultar' && setTool('ocultar')},
  {ic: 'form', t: 'Rellenar formulario', d: 'Escribe en los campos del PDF.', f: abrirForm, ok: () => formN > 0, no: 'Este PDF no tiene campos para rellenar.'},
  {ic: 'info', t: 'Propiedades', d: 'Título, autor y datos del archivo.', f: propiedades},
  {ic: 'bolt', t: 'Optimizar', d: 'Quita lo que sobra para que pese menos.', f: optimizar},
  'Imágenes',
  {ic: 'download', t: 'Exportar como imágenes', d: 'Guarda páginas como archivos PNG.', f: exportarPng},
  {ic: 'images', t: 'Crear PDF desde imágenes', d: 'Junta fotos o capturas en un PDF nuevo.', f: () => desdeImagenes(false), libre: true},
  {ic: 'imgplus', t: 'Añadir imágenes como páginas', d: 'Pon cada imagen en una página nueva, al final.', f: () => desdeImagenes(true)}
];
function abrirHerr() {
  const m = $('herr'); m.innerHTML = '';
  for (const it of HERR) {
    if (typeof it === 'string') { m.appendChild(Object.assign(document.createElement('h3'), {textContent: it})); continue; }
    const b = document.createElement('button'), s = document.createElement('span'), puede = it.libre || !!pdf, extra = puede && it.ok && !it.ok();
    b.type = 'button'; b.setAttribute('role', 'menuitem'); b.tabIndex = -1; b.disabled = !puede || extra; b.innerHTML = icono(it.ic);
    s.append(Object.assign(document.createElement('b'), {textContent: it.t}), Object.assign(document.createElement('small'), {textContent: extra ? it.no : puede ? it.d : 'Abre antes un PDF.'}));
    b.appendChild(s); b.onclick = () => { cerrarHerr(false); it.f(); }; m.appendChild(b);
  }
  m.hidden = false; $('bherr').setAttribute('aria-expanded', 'true');
  const r = $('bherr').getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = r.bottom + 6 + 'px';
  (m.querySelector('button:not(:disabled)') || m).focus();
}
function cerrarHerr(foco = true) {
  const m = $('herr'); if (m.hidden) return;
  m.hidden = true; $('bherr').setAttribute('aria-expanded', 'false'); if (foco) $('bherr').focus();
}
$('bherr').onclick = () => $('herr').hidden ? abrirHerr() : cerrarHerr();
$('herr').addEventListener('keydown', e => {
  const bs = [...$('herr').querySelectorAll('button:not(:disabled)')], k = bs.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarHerr(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(k + 1) % bs.length]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(k - 1 + bs.length) % bs.length]?.focus(); }
  else if (e.key === 'Home') { e.preventDefault(); bs[0]?.focus(); }
  else if (e.key === 'End') { e.preventDefault(); bs[bs.length - 1]?.focus(); }
  else if (e.key === 'Tab') { e.preventDefault(); cerrarHerr(); }
});
document.addEventListener('pointerdown', e => { if (!$('herr').hidden && !$('herr').contains(e.target) && !$('bherr').contains(e.target)) cerrarHerr(false); }, true);
addEventListener('blur', () => cerrarHerr(false));

// ---------- abrir ----------
function nuevo(data, nombre) { return cargar(data, {nombre, ancla: 'inicio', nuevo: true}); }
async function abrirFichero(f) {                      // f = {name, data, path|null}
  if (!await confirmarCambios()) return;
  try { await nuevo(f.data, f.name); }
  catch (e) { return toast('No se pudo abrir «' + f.name + '»: ' + (/password|encrypt/i.test(e.message) ? 'está protegido con contraseña.' : 'el archivo no es un PDF válido o está dañado.')); }
  await api.setPath(f.path); pintarRecientes();
}
async function abrirRuta(p) {
  const f = await api.read(p);
  if (f.error) { toast(f.error); pintarRecientes(); return; }
  abrirFichero(f);
}
async function abrirArchivo() { const f = await api.open(); if (f) abrirFichero(f); }
$('bopen').onclick = $('bopen2').onclick = abrirArchivo;

const tieneArchivos = e => [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragover', e => { if (!tieneArchivos(e)) return; e.preventDefault(); document.body.classList.add('over'); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
document.addEventListener('drop', e => {
  if (!tieneArchivos(e)) return;
  e.preventDefault(); document.body.classList.remove('over');
  const f = e.dataTransfer.files[0];
  if (!f || !/\.pdf$/i.test(f.name)) return toast('Solo se pueden abrir archivos PDF. Suelta uno que termine en .pdf');
  const p = api.pathFor(f);
  if (p) abrirRuta(p);
  else f.arrayBuffer().then(b => abrirFichero({name: f.name, data: new Uint8Array(b), path: null}));
});

async function pintarRecientes() {
  const list = await api.recents(), ul = $('reclist'); ul.innerHTML = '';
  $('recent').hidden = !list.length;
  for (const r of list) {
    const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
    b.className = 'rec'; b.title = r.path; b.innerHTML = icono('file');
    s.append(Object.assign(document.createElement('b'), {textContent: r.name}), Object.assign(document.createElement('small'), {textContent: r.dir}));
    b.appendChild(s); b.onclick = () => abrirRuta(r.path);
    li.appendChild(b); ul.appendChild(li);
  }
}
api.onOpenRequest(abrirRuta);

// ---------- atajos ----------
const ATAJOS = [
  ['Archivo', [['Abrir un PDF', 'Ctrl+O'], ['Guardar', 'Ctrl+S'], ['Guardar como…', 'Ctrl+Mayús+S'], ['Deshacer', 'Ctrl+Z']]],
  ['Buscar', [['Buscar en el documento', 'Ctrl+F'], ['Siguiente coincidencia', 'Enter'], ['Coincidencia anterior', 'Mayús+Enter'], ['Cerrar la búsqueda', 'Esc']]],
  ['Vista', [['Acercar / alejar', 'Ctrl+rueda'], ['Acercar', 'Ctrl++'], ['Alejar', 'Ctrl+-'], ['Página completa', 'Ctrl+0'], ['Tamaño real (100%)', 'Ctrl+1'], ['Ajustar al ancho', 'Ctrl+2']]],
  ['Páginas', [['Elegir varias', 'Ctrl o Mayús+clic'], ['Elegir todas', 'Ctrl+A'], ['Borrar las elegidas', 'Supr'], ['Menú de la página', 'Clic derecho'], ['Mover la página elegida', 'Alt+↑ / ↓'], ['Ir a una página', 'Escribe su número']]],
  ['Herramientas', [['Seleccionar (sin herramienta)', 'V'], ['Resaltar', 'H'], ['Dibujar a mano', 'D'], ['Formas', 'R'], ['Texto', 'T'], ['Nota', 'N'], ['Firmar', 'S'], ['Imagen', 'I'], ['Ocultar información', 'O'], ['Aplicar trazos o caja', 'Intro'], ['Cancelar / volver a Seleccionar', 'Esc'], ['Forma proporcionada o a 45°', 'Mayús']]],
  ['Documento', [['Abrir el menú Herramientas', 'Ctrl+K'], ['Propiedades del documento', 'Ctrl+D']]],
  ['General', [['Ver esta lista', '?']]]
];
$('kbody').append(...ATAJOS.map(([t, rows]) => {
  const s = document.createElement('section'); s.append(Object.assign(document.createElement('h3'), {textContent: t}));
  for (const [l, k] of rows) {
    const r = document.createElement('div'); r.className = 'krow';
    const kk = document.createElement('span'); kk.className = 'k';
    k.split(/(?<=[^+])\+(?=.)/).forEach(x => kk.appendChild(Object.assign(document.createElement('kbd'), {textContent: x})));
    r.append(Object.assign(document.createElement('span'), {textContent: l}), kk); s.appendChild(r);
  }
  return s;
}));
$('bkeys').onclick = () => $('dkeys').showModal();
$('kclose').onclick = () => $('dkeys').close();

document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (c && k === 'f') { e.preventDefault(); abrirBusqueda(); return; }
  if (c && k === 's') { e.preventDefault(); guardar(e.shiftKey); return; }
  if (e.key === 'F3' && !$('find').hidden) { e.preventDefault(); paso(e.shiftKey ? -1 : 1); return; }
  if (c && k === 'k') { e.preventDefault(); $('herr').hidden ? abrirHerr() : cerrarHerr(); return; }
  if (c && k === 'd' && pdf) { e.preventDefault(); propiedades(); return; }
  if (typing) return;
  if (c && k === 'o') { e.preventDefault(); abrirArchivo(); }
  else if (c && k === 'z') deshacer();
  else if (c && k === 'a' && pdf) { e.preventDefault(); sel = new Set([...Array(pdf.numPages).keys()]); pintarSel(); }
  else if (c && k === '0') { e.preventDefault(); ajustar('pagina'); }
  else if (c && k === '1') { e.preventDefault(); ponerZoom(1, {i: curPage, f: 0}); }
  else if (c && k === '2') { e.preventDefault(); ajustar('ancho'); }
  else if (c && (k === '+' || k === '=')) { e.preventDefault(); ponerZoom(scale + .1); }
  else if (c && (k === '-' || k === '_')) { e.preventDefault(); ponerZoom(scale - .1); }
  else if (e.key === 'Delete' && sel.size) borrar();
  else if (e.key === '?') { e.preventDefault(); $('dkeys').showModal(); }
  else if (e.key === 'Enter' && !e.target.closest?.('button') && (caja || pend.length)) { e.preventDefault(); caja ? aplicarCaja() : aplicarPend(); }
  else if (!c && !e.altKey && pdf && /^[vhdrtnsio]$/.test(k)) { e.preventDefault(); k === 'v' ? setTool(null) : setTool(Object.keys(TOOLS).find(t => TOOLS[t].key === k)); }
  else if (e.key === 'Escape') {
    if (gestoAct) gestoAct();
    else if (cerrarPop()) { /* cerrada */ }
    else if (caja) cancelarColocar();
    else if (pend.length) descartarPend();
    else if (tool) setTool(null);
    else if (!$('find').hidden) cerrarBusqueda();
  }
});

// ---------- actualizaciones ----------
let up = {state: 'idle'};
const LABEL = {idle: 'Actualizar', checking: 'Buscando…', none: 'Estás al día', error: 'Actualizar'};
function pintarUp() {
  const s = up.state;
  $('updt').textContent = s === 'available' ? `Descargar ${up.version}` : s === 'downloading' ? `Descargando ${up.percent}%` : s === 'ready' ? 'Reiniciar e instalar' : LABEL[s];
  $('bupd').classList.toggle('pulse', s === 'available' || s === 'ready');
  $('bupd').disabled = s === 'checking' || s === 'downloading';
}
$('bupd').onclick = async () => {
  if (up.state === 'available') api.updateDownload();
  else if (up.state === 'ready') { if (await confirmarCambios()) api.updateInstall(); }   // el aviso va antes: no frena la instalación
  else api.updateCheck(cfg.repo);
};
api.onUpdate(s => {
  up = s; pintarUp();
  if (s.state === 'none') toast('Ya tienes la versión más reciente');
  if (s.state === 'error') toast(s.msg);
  if (s.state === 'available') toast(`Hay una versión nueva: ${s.version}`);
  if (s.state === 'none' || s.state === 'error') setTimeout(() => { up = {state: 'idle'}; pintarUp(); }, 4000);
});
if (cfg.auto) api.updateCheck(cfg.repo);
pintarUp(); pintarSel(); pintarRecientes();
api.startupFile().then(p => p && abrirRuta(p));
