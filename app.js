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
  check:'<path d="m5 12 5 5 9-10"/>'
};
const icono = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
document.querySelectorAll('i[data-i]').forEach(el => { el.outerHTML = icono(el.dataset.i); });

// ---------- ajustes ----------
const DEF = {theme:'system', zoom:130, size:14, auto:true, repo:'WallasGMS/MiPDF'};
const cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mipdf') || '{}'));
const ANN0 = {resaltar:{color:'#FFD23F', opacity:55}, dibujar:{color:'#2F6FEB', width:3, opacity:100}, forma:{color:'#E5484D', width:3, opacity:100, shape:'rect'},
  texto:{color:'#000000'}, nota:{color:'#FFD23F'}, firmar:{color:'#2F6FEB'}};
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
const cambios = () => !!bytes && (bytes !== savedBytes || sucio || pend.length > 0 || !!caja);   // mismo objeto que se guardó = sin cambios (también al deshacer)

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
  imagen: {btn: 'bimg', key: 'i', o: '', hint: 'Elige una imagen', click: (x, e) => crearCaja(x, e), enter: () => elegirImagen()}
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
  if (o.nuevo) { undo = []; sel = new Set(); last = -1; savedBytes = b; sucio = false; anclaPend = 'inicio'; pend = []; caja = null; liberar(); }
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
  pintarPend(); pintarCaja();
  document.body.classList.add('loaded');
  titulo(); pintarSel(); actualizarPagina();
  if (!$('find').hidden) buscar(false);
  if (jsBytes !== b) { jsBytes = b; await cargarJS(); }
}

function pintarSel() {
  document.querySelectorAll('.thumb').forEach(t => t.classList.toggle('sel', sel.has(+t.dataset.i)));
  const n = sel.size, total = pdf ? pdf.numPages : 0;
  $('selinfo').textContent = n ? `${n} de ${total} elegidas` : `${total} páginas`;
  $('ball').textContent = n === total && n ? 'Ninguna' : 'Todas';
  for (const id of ['brot', 'bdel', 'bext']) $(id).disabled = !n;
  $('bundo').disabled = !undo.length && !pend.length;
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
async function editar(fn, ok, o = {}) {
  if (!o.sinPend) { if (!await aplicarTodo()) return false; cancelarColocar(); }   // primero lo pendiente (caja y trazos)
  busy = true;
  try {
    const doc = await PDFDocument.load(bytes);
    await fn(doc);
    undo.push(bytes); if (undo.length > 20) undo.shift();
    await cargar(await doc.save());
    toast(ok, 'Deshacer', deshacer);
    return true;
  } catch (e) { toast('No se pudo: ' + e.message); return false; }
  finally { busy = false; }
}
function deshacer() {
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
  sv.append(svgEl('g', {class: 'pend'}), svgEl('g', {class: 'live'}));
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
}
$('o-w').oninput = () => { A().width = +$('o-w').value; $('o-wv').textContent = A().width + ' pt'; saveCfg(); };
$('o-o').oninput = () => { A().opacity = +$('o-o').value; $('o-ov').textContent = A().opacity + '%'; saveCfg(); };
$('opts').querySelectorAll('[data-shape]').forEach(b => b.onclick = () => { A().shape = b.dataset.shape; saveCfg(); pintarOpts(); });
$('o-apply').onclick = aplicarPend; $('o-disc').onclick = descartarPend;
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
$('bjs').onclick = () => $('jsp').classList.toggle('open');
$('bjsx').onclick = () => $('jsp').classList.remove('open');
$('jsadd').onclick = () => {
  scripts.push({name: 'script' + (scripts.length + 1), code: '// Se ejecuta al abrir el PDF en Acrobat u otro lector\napp.alert("Hola");'});
  pintarJS(); marcar(); $('jslist').scrollTop = 1e6;
};
$('jsapply').onclick = () => editar(d => ponerJS(d, scripts), 'Scripts aplicados al PDF');
$('jsclear').onclick = () => editar(d => quitarTodoJS(d), 'JavaScript quitado del PDF');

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
  ['Herramientas', [['Seleccionar (sin herramienta)', 'V'], ['Resaltar', 'H'], ['Dibujar a mano', 'D'], ['Formas', 'R'], ['Texto', 'T'], ['Nota', 'N'], ['Firmar', 'S'], ['Imagen', 'I'], ['Aplicar trazos o caja', 'Intro'], ['Cancelar / volver a Seleccionar', 'Esc'], ['Forma proporcionada o a 45°', 'Mayús']]],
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
  else if (!c && !e.altKey && pdf && /^[vhdrtnsi]$/.test(k)) { e.preventDefault(); k === 'v' ? setTool(null) : setTool(Object.keys(TOOLS).find(t => TOOLS[t].key === k)); }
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
