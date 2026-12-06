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
  file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'
};
const icono = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
document.querySelectorAll('i[data-i]').forEach(el => { el.outerHTML = icono(el.dataset.i); });

// ---------- ajustes ----------
const DEF = {theme:'system', zoom:130, size:14, auto:true, repo:'WallasGMS/MiPDF'};
const cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mipdf') || '{}'));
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
const cambios = () => !!bytes && (bytes !== savedBytes || sucio);   // mismo objeto que se guardó = sin cambios (también al deshacer)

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
// Para añadir una: entrada en TOOLS + botón en #tools. click(ctx, evento) recibe {pg, c, p, i} de la página pulsada.
const TOOLS = {
  texto: {btn: 'btext', hint: 'Haz clic en la página donde quieres escribir', click: (ctx, e) => ponerTexto(ctx, e)}
};
function setTool(t) {
  tool = t && t !== tool ? t : null;
  for (const [k, v] of Object.entries(TOOLS)) { $(v.btn).classList.toggle('on', k === tool); $(v.btn).setAttribute('aria-pressed', k === tool); }
  if (tool) document.body.dataset.tool = tool; else delete document.body.dataset.tool;
  pintarSel();
}

// ---------- render (perezoso: solo lo visible) ----------
const io = new IntersectionObserver(es => es.forEach(e => {
  const c = e.target; if (!e.isIntersecting || c._done) return;
  c._done = 1; io.unobserve(c);
  c._doc.getPage(c._n).then(async p => {
    await p.render({canvasContext: c.getContext('2d'), viewport: p.getViewport({scale: c._k * devicePixelRatio})}).promise;
    if (c._txt) await capaTexto(c, p);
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
  const antes = {bytes, name, savedBytes, undo, sel, last};
  bytes = b; if (o.nombre) name = o.nombre;
  if (o.nuevo) { undo = []; sel = new Set(); last = -1; savedBytes = b; sucio = false; anclaPend = 'inicio'; }
  const ancla = anclaPend || o.ancla || anclaActual(), my = ++seq;
  let doc;
  try { doc = await pdfjsLib.getDocument({data: b.slice(), isEvalSupported: false}).promise; }
  catch (e) {                                          // no se pudo abrir: volver al documento anterior tal cual
    if (bytes === b) { ({bytes, name, savedBytes, undo, sel, last} = antes); if (o.nuevo) anclaPend = null; }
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
    pg.onclick = e => tool && TOOLS[tool].click({pg, c, p, i}, e);
    $('viewer').appendChild(pg);
    $('thumbs').appendChild(miniatura(doc, p, n, i));
  }
  restaurar(ancla); anclaPend = null;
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
  $('bundo').disabled = !undo.length;
  $('hint').textContent = tool ? TOOLS[tool].hint : n ? '' : 'Elige páginas en la columna de la izquierda (Ctrl o Mayús para varias)';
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
addEventListener('resize', () => cerrarMenu(false));

// ---------- acciones sobre el PDF ----------
async function editar(fn, ok) {
  try {
    const doc = await PDFDocument.load(bytes);
    await fn(doc);
    undo.push(bytes); if (undo.length > 20) undo.shift();
    await cargar(await doc.save());
    toast(ok, 'Deshacer', deshacer);
    return true;
  } catch (e) { toast('No se pudo: ' + e.message); return false; }
}
function deshacer() { const b = undo.pop(); if (b) cargar(b).then(() => toast('Cambio deshecho')); }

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
  if (!cambios()) return true;
  const r = await api.confirmUnsaved(name);
  if (r === 'cancel') return false;
  return r === 'save' ? guardar(false) : true;
}
api.onSaveAndClose(async () => { if (await guardar(false)) api.closeNow(); });

// ---------- texto ----------
$('btext').onclick = () => setTool('texto');
function ponerTexto({pg, c, p, i}, e) {
  if (e.target.classList.contains('tin')) return;
  const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const inp = Object.assign(document.createElement('input'), {className: 'tin'});
  inp.setAttribute('aria-label', 'Texto que quieres añadir');
  inp.style.cssText = `left:${x}px;top:${y}px;font-size:${cfg.size * scale}px`;
  let hecho = false;
  const fin = async ok => {
    if (hecho) return; hecho = true;
    const t = inp.value; inp.remove();
    if (!ok || !t.trim()) return;
    const [px, py] = p.getViewport({scale: 1}).convertToPdfPoint(x / scale, y / scale);
    editar(async d => {
      const font = await d.embedFont(StandardFonts.Helvetica);
      // ponytail: sin soporte de páginas rotadas ni caracteres fuera de WinAnsi
      d.getPage(i).drawText(t, {x: px, y: py, size: cfg.size, font, color: rgb(0, 0, 0)});
    }, 'Texto añadido');
  };
  inp.onkeydown = ev => { if (ev.key === 'Enter') fin(true); if (ev.key === 'Escape') fin(false); };
  inp.onblur = () => fin(true);
  pg.appendChild(inp); inp.focus();
}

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
  const w = (Math.min(v.clientWidth, v.offsetWidth - 17) - 48) / vp.width;      // deja sitio a la barra de desplazamiento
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
  ['General', [['Salir de la herramienta Texto', 'Esc'], ['Ver esta lista', '?']]]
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
  else if (e.key === 'Escape') { if (tool) setTool(null); else if (!$('find').hidden) cerrarBusqueda(); }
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
