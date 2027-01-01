'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
const $ = id => document.getElementById(id);

// pdf-lib (y fontkit) pesan casi 1,3 MB: se cargan la primera vez que algo los necesita, no al arrancar.
// Abrir, leer, buscar, imprimir o seguir enlaces no los usan; todo lo que edita pasa por leerPdf() o cargarPL().
let PDFDocument, StandardFonts, degrees, rgb, BlendMode, LineCapStyle, PDFRef, PDFString, PDFName, PDFDict, PDFArray, PDFHexString, PDFRawStream, PDFNumber, decodePDFRawStream;
let PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFStream;
const cargarScript = src => new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = src; s.onload = ok;
  s.onerror = () => { s.remove(); no(new Error('No se pudo cargar ' + src + '. Reinstala Mi PDF si el problema sigue.')); };
  document.head.appendChild(s);
});
let plP = null;
function cargarPL() {
  return plP ||= cargarScript('lib/pdf-lib.min.js').then(() => {
    ({PDFDocument, StandardFonts, degrees, rgb, BlendMode, LineCapStyle, PDFRef, PDFString, PDFName, PDFDict, PDFArray, PDFHexString, PDFRawStream, PDFNumber, decodePDFRawStream,
      PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFStream} = PDFLib);
  }).catch(e => { plP = null; throw e; });
}

// ---------- iconos ----------
const ICONS = {
  mdfile:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8 17v-4l2 2 2-2v4"/>',
  pptx:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  archivo:'<path d="M4 4h16v4H4zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  docx:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8 13l1.5 5 2.5-4 2.5 4 1.5-5"/>',
  xlsx:'<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  compare:'<rect x="3" y="4" width="10" height="16" rx="1.5"/><rect x="11" y="4" width="10" height="16" rx="1.5"/>',
  code:'<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
  save:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/>',
  saveas:'<path d="M12 21H5V3h11l3 3v4"/><path d="M8 3v6h7V3M8 21v-7h4"/><path d="M18 14v7M14.5 17.5h7"/>',
  refresh:'<path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8"/><path d="M3 21v-5h5M21 3v5h-5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  open:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  rotate:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  rotate180:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  rotatel:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  reverse:'<path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
  extract:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 15h6M13 12l3 3-3 3"/>',
  scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  text:'<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  notext:'<path d="M4 7V5h12M20 5v2M12 5v14M9 19h6"/><path d="m3 3 18 18"/>',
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
  ftext:'<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M8 10.5v3"/>',
  fmulti:'<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9h10M7 13h10M7 17h5"/>',
  fcheck:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 3 3 5-6"/>',
  fradio:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
  fdrop:'<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="m14 11.5 2.5 2.5 2.5-2.5"/>',
  flist:'<rect x="4" y="3" width="16" height="18" rx="1.5"/><rect x="6.5" y="5.5" width="11" height="4" fill="currentColor"/><path d="M7 13.5h10M7 17.5h6"/>',
  imgplus:'<path d="M13 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="m3 17 5-5 4 4M17 3v6M14 6h6"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  printer:'<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  chev:'<path d="m9 6 6 6-6 6"/>',
  crop:'<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
  expand:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  scan:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 9h10M7 12h10M7 15h6"/>'
};
const icono = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
document.querySelectorAll('i[data-i]').forEach(el => { el.outerHTML = icono(el.dataset.i); });

// ---------- ajustes ----------
const DEF = {theme:'system', zoom:130, size:14, auto:true, repo:'WallasGMS/MiPDF', fhl:true, vista:'normal', ocrLang:'spa', busca:{caso:false, palabra:false, tildes:true}};
const cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mipdf') || '{}'));
const ANN0 = {resaltar:{color:'#FFD23F', opacity:55}, dibujar:{color:'#2F6FEB', width:3, opacity:100}, forma:{color:'#E5484D', width:3, opacity:100, shape:'rect'},
  texto:{color:'#000000', font:'helv', size:14, b:false, i:false, al:'l'}, nota:{color:'#FFD23F'}, firmar:{color:'#2F6FEB'}, ocultar:{color:'#000000'}};
cfg.busca = Object.assign({}, DEF.busca, cfg.busca);
if (!['normal', 'oscuro', 'sepia', 'contraste', 'gris'].includes(cfg.vista)) cfg.vista = 'normal';
cfg.ann = Object.fromEntries(Object.entries(ANN0).map(([t, d]) => {      // última elección por herramienta, validada
  const s = Object.assign({}, d, (cfg.ann || {})[t]);
  if (!/^#[0-9a-f]{6}$/i.test(s.color)) s.color = d.color;
  if ('width' in d) s.width = Math.min(12, Math.max(1, +s.width || d.width));
  if ('opacity' in d) s.opacity = Math.min(100, Math.max(10, +s.opacity || d.opacity));
  if (d.shape && !['rect', 'ellipse', 'line', 'arrow'].includes(s.shape)) s.shape = d.shape;
  if (d.font) { if (!['helv', 'times', 'courier', 'noto'].includes(s.font)) s.font = d.font; s.size = Math.min(96, Math.max(6, Math.round(+s.size) || d.size)); s.b = !!s.b; s.i = !!s.i; if (!['l', 'c', 'r'].includes(s.al)) s.al = d.al; }
  return [t, s];
}));
const saveCfg = () => localStorage.setItem('mipdf', JSON.stringify(cfg));
const dark = matchMedia('(prefers-color-scheme: dark)');
function aplicarTema() {
  const t = cfg.theme === 'system' ? (dark.matches ? 'dark' : 'light') : cfg.theme;
  document.documentElement.dataset.theme = t; api.setTheme(t);          // main lo recuerda para el fondo de la ventana al arrancar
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
bind('s-vista', 'vista'); bind('s-theme', 'theme'); bind('s-zoom', 'zoom', 1); bind('s-size', 'size', 1); bind('s-auto', 'auto'); bind('s-repo', 'repo');
$('bset').onclick = () => $('dset').showModal();
$('sclose').onclick = () => $('dset').close();
api.version().then(v => $('ver').textContent = 'Mi PDF ' + v);

// ---------- estado ----------
let bytes, savedBytes, pdf, name = 'documento.pdf', scale = cfg.zoom / 100, tool = null, scripts = [], sucio = false, jsBytes = null;
let sel = new Set(), last = -1, undo = [], undoMem = 0, curPage = 0, seq = 0, jsListo = false;
let pend = [], caja = null, colocar = null, busy = false, gestoAct = null;   // trazos sin aplicar, caja de firma/imagen, recurso a colocar, edición en curso, gesto en curso
let red = [], formN = 0;                              // zonas marcadas en "Ocultar" (sin aplicar), campos rellenables del PDF
// formularios: valores escritos sin aplicar (fv) y su pila de deshacer, valores iniciales del PDF (fini), widgets del documento (fcampos), controles vivos (fctl)
let fv = new Map(), fvPila = [], fini = new Map(), fcampos = new Map(), fctl = new Map(), fSel = null, fSelPend = null, fFocoPend = false, fTipo = 'texto', fpend = null;
let fbtn = new Map(), fbsel = new Map(), fgrp = new Map(), fextra = new Map(), fdup = new Set();   // casillas y radios leídos con pdf-lib: estado de cada widget, estado elegido de cada campo, widgets por campo
let formAviso = '';
// protección: soloLectura = texto del aviso si el PDF está cifrado y no se pudo descifrar (nada de editar ni guardar: pdf-lib lo dañaría); claveLect = contraseña con la que pdf.js lo abre
let soloLectura = '', claveLect;
// cif = protección que tenía el PDF al abrirlo (o que se le ha puesto): {abrir, info, mantener}. Se edita siempre el PDF DESCIFRADO y la protección se vuelve a aplicar al guardar (mantener: true | false | null = aún sin decidir).
let cif = null, cifSucio = false;
let modoCanvas = false, formJS = false, formXfa = false, avisadoForm = false;
const hayValores = () => { for (const [n, v] of fv) if (!mismoValor(v, fini.get(n))) return true; return false; };   // solo cuenta lo que de verdad difiere del PDF
const cambios = () => !!bytes && (bytes !== savedBytes || sucio || pend.length > 0 || !!caja || red.length > 0 || hayValores() || !!fpend || cifSucio);   // mismo objeto que se guardó = sin cambios (también al deshacer)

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
let firmaTipo = 'firma';                                  // lo que abre el diálogo de firma la próxima vez (firma, iniciales, nombre o fecha); vuelve a 'firma' al abrirlo
const TOOLS = {
  resaltar: {btn: 'bhl', key: 'h', o: 'color opacity', hint: 'Arrastra sobre la página para resaltar', down: (x, e) => arrastrarForma(x, e), enter: () => { if (haySel()) resaltarSeleccion(); }},
  dibujar: {btn: 'bdraw', key: 'd', o: 'color width opacity draw', hint: 'Dibuja con el ratón. Pulsa Intro para aplicar los trazos', down: (x, e) => dibujar(x, e)},
  forma: {btn: 'bshape', key: 'r', o: 'shape color width opacity', hint: 'Arrastra para dibujar la forma. Con Mayús mantiene proporción o ángulo', down: (x, e) => arrastrarForma(x, e)},
  texto: {btn: 'btext', key: 't', o: 'color text', hint: 'Haz clic en la página donde quieres escribir', click: (x, e) => ponerTexto(x, e)},
  nota: {btn: 'bnote', key: 'n', o: 'color', hint: 'Haz clic donde quieres dejar la nota', click: (x, e) => ponerNota(x, e)},
  firmar: {btn: 'bsign', key: 's', o: '', hint: 'Elige una firma', click: (x, e) => crearCaja(x, e), enter: () => { const t = firmaTipo; firmaTipo = 'firma'; abrirFirma(t); }},
  imagen: {btn: 'bimg', key: 'i', o: '', hint: 'Elige una imagen', click: (x, e) => crearCaja(x, e), enter: () => elegirImagen()},
  ocultar: {btn: 'bred', key: 'o', o: 'red', hint: 'Arrastra sobre lo que quieras tapar. Después pulsa «Aplicar redacción»', down: (x, e) => marcarRed(x, e)},
  formulario: {btn: 'bform2', key: 'f', o: '', hint: 'Arrastra sobre la página para crear un campo. Haz clic en uno para cambiarlo', down: (x, e) => crearArrastrando(x, e), click: () => seleccionarCampo(null), enter: () => entrarEditorForm()}
};
function salirDeHerramienta() {
  gestoAct && gestoAct(); cerrarPop();
  if (tool === 'ocultar' && boP) boCerrar();
  if (caja || tool === 'formulario') aplicarTodo(); else { liberar(); aplicarPend(); }       // la firma/imagen ya colocada se aplica, no se tira
}
function setTool(t) {
  if (t && soloLectura) { toast(soloLectura); return; }
  const nuevo = t && t !== tool ? t : null, ant = tool;
  if (nuevo !== tool) salirDeHerramienta();
  tool = nuevo;
  $('fp').classList.toggle('open', tool === 'formulario'); if (tool === 'formulario') $('jsp').classList.remove('open');
  if (ant === 'formulario' && tool !== 'formulario') { fSel = null; cambioModoForm(); }
  pintarFormBar();
  $('bsel').classList.toggle('on', !tool); $('bsel').setAttribute('aria-pressed', !tool);
  for (const [k, v] of Object.entries(TOOLS)) { $(v.btn).classList.toggle('on', k === tool); $(v.btn).setAttribute('aria-pressed', k === tool); }
  if (tool) document.body.dataset.tool = tool; else delete document.body.dataset.tool;
  pintarSel(); posSelbar();
  if (tool && TOOLS[tool].enter) TOOLS[tool].enter();
}

// ---------- render (perezoso: solo lo visible) ----------
// Cada página es un lienzo vacío con el tamaño (provisional: el de la página 1) que se dibuja al acercarse a la pantalla y se VACÍA al alejarse
// (c.width = 0 suelta su memoria): un PDF de cientos de páginas no acumula lienzos. Los tamaños reales se corrigen al dibujar y en segundo plano.
const mkIO = (root, ver, lib) => ({
  ver: new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) dibujarPagina(e.target); }), {root, rootMargin: ver}),
  lib: new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) liberarPagina(e.target); }), {root, rootMargin: lib})
});
const ioP = mkIO($('viewer'), '700px 0px', '3500px 0px'), ioT = mkIO($('thumbs'), '300px 0px', '1500px 0px');
const desconectarIO = () => { for (const o of [ioP, ioT]) { o.ver.disconnect(); o.lib.disconnect(); } };
let dibId = 0;

function lienzo(doc, vp1, n, k, texto) {
  const c = document.createElement('canvas');
  c.style.width = vp1.width * k + 'px'; c.style.height = vp1.height * k + 'px';
  Object.assign(c, {_doc: doc, _n: n, _k: k, _txt: texto, _done: 0, _try: 0}); c.className = 'vacio';   // «vacio»: esqueleto animado hasta que se dibuja
  const io = texto ? ioP : ioT; io.ver.observe(c); io.lib.observe(c);
  return c;
}
function ajustarTam(c, p) {                           // tamaño real de la página (el provisional era el de la primera)
  const vp = p.getViewport({scale: 1}), w = vp.width * c._k, h = vp.height * c._k, pg0 = c._txt && c.parentNode;
  if (pg0) pg0._vp1 = vp;                             // siempre el real: lleva el origen (viewBox) para convertir coordenadas
  if (Math.abs(parseFloat(c.style.width) - w) < .5 && Math.abs(parseFloat(c.style.height) - h) < .5) return vp;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const pg = c._txt && c.parentNode;
  if (pg) { pg._vp1 = vp; const sv = pg._ov && pg._ov.querySelector('svg.pv'); if (sv) { sv.setAttribute('width', w); sv.setAttribute('height', h); } }
  return vp;
}
async function dibujarPagina(c) {
  if (c._done || !c.isConnected) return;
  const tok = c._done = ++dibId, vivo = () => c._done === tok;
  try {
    const p = await c._doc.getPage(c._n); if (!vivo()) return;
    ajustarTam(c, p);
    const vp = p.getViewport({scale: c._k * devicePixelRatio});
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const rt = c._rt = p.render({canvasContext: c.getContext('2d'), viewport: vp, annotationMode: c._txt && modoCanvas ? pdfjsLib.AnnotationMode.ENABLE_FORMS : pdfjsLib.AnnotationMode.ENABLE});
    await rt.promise; if (c._rt === rt) c._rt = null;
    if (vivo()) { c.classList.remove('vacio'); c._try = 0; }
    if (c._txt && vivo()) { await capaTexto(c, p, vivo); if (vivo()) await capaNotas(c, p, vivo); if (vivo()) await capaEnlaces(c, p, vivo); }
    p.cleanup();
  } catch (e) {                                      // el documento pudo cambiar mientras tanto
    if (!vivo() || (e && e.name === 'RenderingCancelledException')) return;
    c._done = 0;
    if (c._try++ < 3) setTimeout(() => reobservar(c), 250 * c._try);   // un fallo pasajero no deja la página en blanco: se reintenta si sigue a la vista
  }
}
function reobservar(c) { if (!c.isConnected || c._done) return; const io = c._txt ? ioP : ioT; io.ver.unobserve(c); io.ver.observe(c); }
function revisarVisibles() {                           // red de seguridad: lo que está a la vista y sigue sin dibujar se vuelve a pedir
  for (const c of document.querySelectorAll('#viewer canvas.vacio, #thumbs canvas.vacio')) if (!c._done) reobservar(c);
}
addEventListener('focus', () => setTimeout(revisarVisibles, 50));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(revisarVisibles, 50); });
function liberarPagina(c) {
  if (!c._done) return;
  c._done = 0;
  try { c._rt && c._rt.cancel(); } catch {}
  c._rt = null; c.width = 0; c.height = 0; c.classList.add('vacio');   // suelta la memoria del lienzo
  const pg = c._txt && c.parentNode;
  if (pg) pg.querySelectorAll(':scope > .textLayer, :scope > .nl, :scope > .lkl').forEach(e => e.remove());
}
function redibujar(c) { liberarPagina(c); const io = c._txt ? ioP : ioT; io.ver.unobserve(c); io.ver.observe(c); }   // al observar de nuevo, si está a la vista se dibuja

async function capaTexto(c, p, vivo) {                // texto invisible encima del lienzo: permite seleccionar y copiar
  const pg = c.parentNode; if (!pg) return;
  const tc = await p.getTextContent(); if (!vivo()) return;
  const div = document.createElement('div'); div.className = 'textLayer';
  div.style.setProperty('--scale-factor', c._k);
  pg.appendChild(div);
  await pdfjsLib.renderTextLayer({textContentSource: tc, container: div, viewport: p.getViewport({scale: c._k}), textDivs: []}).promise;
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

// _de: los bytes de los que salió (para medir sin pedírselos de vuelta al hilo de pdf.js, que los duplica)
const abrirPdfjs = b => pdfjsLib.getDocument({data: b.slice(), password: claveLect, isEvalSupported: false}).promise.then(d => (d._de = b, d));
let hookCargar = null, hookSel = null;                  // la vista de cuadrícula (unir.js) se redibuja y repinta la selección con ellos
let anclaPend = null;                                  // 'inicio' hasta que termine de dibujarse un documento recién abierto
async function cargar(b, o = {}) {
  // Un documento nuevo fija su estado AQUÍ, antes del primer await: así ninguna recarga (zoom, edición)
  // que lo releve a medias puede dejarlo "modificado" ni conservar el deshacer del documento anterior.
  const antes = {bytes, name, savedBytes, undo, sel, last, sucio, docN};
  bytes = b; if (o.nombre) name = o.nombre;
  if (o.nuevo) docN = ++cuenta;
  if (o.nuevo) { $('toast').classList.remove('show'); clearTimeout(toast.t);   // el «Deshacer» de un documento anterior (p. ej. una redacción) no debe poder tocar el nuevo
    undo = []; undoMem = 0; sel = new Set(); last = -1; savedBytes = b; sucio = false; cifSucio = false; anclaPend = 'inicio'; pend = []; caja = null; liberar(); red = []; fv = new Map(); fvPila = []; fSel = null; fpend = null; avisadoForm = false; winAvisado = false; }
  const ancla = anclaPend || o.ancla || anclaActual(), my = ++seq;
  let doc;
  try { doc = await abrirPdfjs(b); }
  catch (e) {                                          // no se pudo abrir: volver al documento anterior tal cual
    if (bytes === b) { ({bytes, name, savedBytes, undo, sel, last, sucio, docN} = antes); if (o.nuevo) anclaPend = null; }
    throw e;
  }
  if (my !== seq) { doc.destroy(); return; }
  const fi = soloLectura ? {n: 0, js: false} : await formInfo(doc);
  if (my !== seq) { doc.destroy(); return; }
  formN = fi.n; formJS = fi.js; modoCanvas = modoForms();
  const prev = pdf; pdf = doc; prev && prev.destroy().catch(() => {});
  soltarLector();
  sel = new Set([...sel].filter(i => i < doc.numPages));
  let vp1; try { vp1 = (await doc.getPage(1)).getViewport({scale: 1}); } catch { vp1 = {width: 612, height: 792, rotation: 0}; }   // tamaño provisional de todas las páginas
  if (my !== seq) return;
  desconectarIO(); $('viewer').replaceChildren(); $('thumbs').replaceChildren(); descartarMarcadores();
  const frag = document.createDocumentFragment(), ft = document.createDocumentFragment();
  for (let n = 1; n <= doc.numPages; n++) {
    const i = n - 1, pg = document.createElement('div'); pg.className = 'page'; pg.id = 'p' + i; pg._vp1 = vp1;
    const c = lienzo(doc, vp1, n, scale, true); pg.appendChild(c);
    const ov = pg._ov = crearOv(c, scale), ctx = {pg, c, i, ov}; pg.appendChild(ov);
    ov.onpointerdown = e => { if (tool && !e.button && !busy && TOOLS[tool].down) TOOLS[tool].down(ctx, e); };
    ov.onclick = e => { if (tool && !busy && TOOLS[tool].click) TOOLS[tool].click(ctx, e); };
    frag.appendChild(pg); ft.appendChild(miniatura(doc, vp1, n, i));
  }
  $('viewer').appendChild(frag); $('thumbs').appendChild(ft);
  restaurar(ancla); anclaPend = null;
  pintarPend(); pintarRed(); pintarCaja();
  await cargarWidgets(doc, my); if (my !== seq) return;
  document.body.classList.add('loaded');
  titulo(); pintarSel(); actualizarPagina(); pintarAviso();
  if (!$('find').hidden) buscar(false);
  if (typeof boCambio === 'function') boCambio();
  if (jsBytes !== b) { jsBytes = b; sucio = false; scripts = []; jsListo = false; if ($('jsp').classList.contains('open')) cargarJS(); if (formN) revisarForm(); }
  corregirTamanos(doc, my); pintarMarcadores(doc); ocrDetectar(doc, my);     // en segundo plano
  setTimeout(revisarVisibles, 600);
  hookCargar && hookCargar();
}
async function corregirTamanos(doc, my) {             // lee el tamaño real de cada página sin bloquear la interfaz; el navegador mantiene lo que se está leyendo
  const pgs = $('viewer').children, ths = $('thumbs').children;
  for (let n = 2; n <= doc.numPages; n++) {
    if (n % 16 === 0) await new Promise(r => setTimeout(r, 16));
    if (my !== seq) return;
    let p; try { p = await doc.getPage(n); } catch { return; }
    if (my !== seq) return;
    const pg = pgs[n - 1], vp = p.getViewport({scale: 1}); if (!pg) return;
    if (Math.abs(pg._vp1.width - vp.width) < .01 && Math.abs(pg._vp1.height - vp.height) < .01 && pg._vp1.rotation === vp.rotation && pg._vp1.viewBox.every((v, j) => Math.abs(v - vp.viewBox[j]) < .01)) continue;
    const c = pg.querySelector('canvas'); ajustarTam(c, p); pg._vp1 = vp;
    const t = ths[n - 1] && ths[n - 1].querySelector('canvas'); if (t) { t.style.width = vp.width * t._k + 'px'; t.style.height = vp.height * t._k + 'px'; }
  }
}
// zoom: las páginas ya están en memoria, solo cambian de tamaño y se vuelven a dibujar las visibles (sin releer el PDF ni rehacer las miniaturas)
function reescalar(ancla) {
  cerrarPop();
  for (const pg of $('viewer').children) {
    const c = pg.querySelector('canvas'), vp = pg._vp1; liberarPagina(c); c._k = scale;
    c.style.width = vp.width * scale + 'px'; c.style.height = vp.height * scale + 'px';
    const sv = pg._ov.querySelector('svg.pv'); pg._ov._k = scale; sv.setAttribute('width', vp.width * scale); sv.setAttribute('height', vp.height * scale);
    ioP.ver.unobserve(c); ioP.ver.observe(c);
  }
  restaurar(ancla);
  pintarPend(); pintarRed(); pintarCaja(); repintarForm(); pintarResaltes(); actualizarPagina();
}

function pintarSel() {
  hookSel && hookSel();
  document.querySelectorAll('.thumb').forEach(t => t.classList.toggle('sel', sel.has(+t.dataset.i)));
  const n = sel.size, total = pdf ? pdf.numPages : 0;
  $('selinfo').textContent = n ? `${n} de ${total} elegidas` : total === 1 ? '1 página' : `${total} páginas`;
  $('ball').textContent = n === total && n ? 'Ninguna' : 'Todas';
  const ro = !!soloLectura;
  for (const id of ['brot', 'bdel', 'bext']) $(id).disabled = !n || ro;
  $('bsplit').disabled = $('bmerge').disabled = ro;
  $('bundo').disabled = ro || (!undo.length && !pend.length && !red.length && !fvPila.length);
  $('hint').textContent = caja ? 'Arrastra para mover, las esquinas cambian el tamaño. Intro aplica, Esc cancela' : tool === 'firmar' && colocar ? 'Haz clic en la página donde va la firma' : tool === 'imagen' && colocar ? 'Haz clic en la página donde va la imagen' : tool ? TOOLS[tool].hint : n ? '' : ''+(document.body.classList.contains('gridv') ? 'Elige páginas en la cuadrícula (Espacio, Ctrl o Mayús)' : 'Elige páginas en la columna de la izquierda (Ctrl o Mayús para varias)')+'';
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
function miniatura(doc, vp1, n, i) {
  const t = document.createElement('button'); t.className = 'thumb'; t.dataset.i = i; t.draggable = true;
  t.setAttribute('aria-label', 'Página ' + n);
  t.append(lienzo(doc, vp1, n, .2, false), Object.assign(document.createElement('i'), {textContent: n}));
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
    ['rotate', n > 1 ? `Girar ${n} páginas a la derecha` : 'Girar a la derecha', rotar],
    ['rotatel', n > 1 ? `Girar ${n} páginas a la izquierda` : 'Girar a la izquierda', girarIzq],
    ['rotate180', 'Girar 180°', girar180],
    ['copy', n > 1 ? `Duplicar ${n} páginas` : 'Duplicar', duplicar],
    ['blank', 'Insertar página en blanco después', () => blanco(i)],
    ['plus', 'Insertar PDF aquí…', () => insertarAqui(i)],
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
// Las ediciones se ejecutan de una en una: cada una parte de los bytes más recientes (mantener Ctrl+R o pulsar dos veces un botón no pisa nada).
let colaEd = Promise.resolve();
async function editar(fn, ok, o = {}) {              // lo pendiente (caja, trazos, valores) se aplica ANTES de entrar en la cola: aplicar llama a editar y, dentro de la cola, se bloquearía a sí mismo
  const n = docN;
  if (!o.sinPend && !soloLectura && !(red.length && !o.redaccion)) {
    editar.err = '';
    if (!await aplicarTodo()) { editar.err = editar.err || 'No se pudo aplicar lo pendiente.'; return false; }
    cancelarColocar();
  }
  const p = colaEd.then(() => editarAhora(fn, ok, {...o, n, pendHecho: true})); colaEd = p.catch(() => {}); return p;
}
async function editarAhora(fn, ok, o) {
  editar.err = '';
  if (soloLectura) { editar.err = soloLectura; toast(soloLectura); return false; }   // cifrado y sin descifrar: pdf-lib lo guardaría dañado
  if (red.length && !o.redaccion && !o.sinPend) {       // las zonas de "Ocultar" van por página: otro cambio las descolocaría
    editar.err = 'Tienes zonas marcadas en «Ocultar». Aplica la redacción o quita las marcas antes de hacer otros cambios.';
    toast(editar.err); return false;
  }
  const otro = () => cargandoDoc || docN !== o.n;
  if (otro()) { editar.err = 'Se estaba abriendo otro documento: ese cambio no se aplicó.'; toast(editar.err); return false; }
  busy = true;
  try {
    const doc = await leerPdf(bytes);
    const r = await fn(doc);
    const out = r instanceof Uint8Array ? r : await doc.save({updateFieldAppearances: false});   // pdf-lib redibujaría TODOS los campos (con Helvetica): cada acción redibuja solo el suyo
    const deOtro = () => { if (otro()) throw aviso('Se abrió otro documento mientras tanto: ese cambio no se aplicó.'); };
    deOtro();
    const b0 = bytes; guardarUndo(b0);
    try {
      if (o.ligera && !formN && tool !== 'formulario' && await recargaLigera(out, o.ligera)) { /* solo se redibujan las páginas tocadas */ }
      else { deOtro(); await cargar(out); }
    } catch (e) { if (undo[undo.length - 1] === b0) { undo.pop(); undoMem -= b0.length; } throw e; }   // no cambió nada: que Deshacer no devuelva el mismo documento
    toast(ok, 'Deshacer', deshacer);
    return true;
  } catch (e) { editar.err = e.message; toast(e.completo ? e.message : 'No se pudo: ' + e.message); return false; }
  finally { busy = false; }
}
// Deshacer guarda copias completas del PDF: el tope es por memoria (no por número), así un PDF pequeño admite muchos pasos y uno enorme no llena la RAM.
const UNDO_MAX = 300 * 1048576;
function guardarUndo(b) {
  undo.push(b); undoMem += b.length;
  while (undo.length > 1 && (undoMem > UNDO_MAX || undo.length > 500)) undoMem -= undo.shift().length;
}
// Tras una edición que solo toca algunas páginas (trazo, texto, nota, firma): no se rehace el visor, solo esas páginas. false = hay que cargar todo.
async function recargaLigera(out, pags) {
  let doc; const de = bytes;
  try { doc = await pdfjsLib.getDocument({data: out.slice(), password: claveLect, isEvalSupported: false}).promise; } catch { return false; }
  if (bytes !== de || !pdf || doc.numPages !== pdf.numPages) { doc.destroy(); return false; }
  const prev = pdf, cs = [...document.querySelectorAll('#viewer canvas, #thumbs canvas')];
  doc._de = out; pdf = doc; bytes = out; seq++;
  for (const c of cs) c._doc = doc;
  for (const i of pags) for (const c of [$('p' + i)?.querySelector('canvas'), document.querySelector(`.thumb[data-i="${i}"] canvas`)]) c && redibujar(c);
  prev.destroy().catch(() => {});
  jsBytes = out; tc = {doc: null, p: []};
  titulo(); pintarSel();
  if (typeof boCambio === 'function') boCambio();
  if (!$('find').hidden) buscar(false);
  return true;
}
function deshacer() {
  if (red.length) { red.pop(); pintarRed(); pintarSel(); titulo(); return toast('Última zona quitada'); }
  if (pend.length) { pend.pop(); pintarPend(); pintarSel(); return toast('Último trazo quitado'); }
  if (fvPila.length && deshacerValor()) return;
  const b = undo.pop(); if (b) { undoMem -= b.length; cargar(b).then(() => toast('Cambio deshecho')); }
}

const MSG_CIF = 'Este PDF tiene contraseña o restricciones y no se puede cambiar sin quitárselas. Ábrelo de nuevo e introduce la contraseña si te la pide.';
async function leerPdf(b, o) {                        // carga con pdf-lib; un PDF cifrado nunca se abre «a la fuerza» (ignoreEncryption lo guardaría dañado)
  if (soloLectura && b === bytes) throw aviso(soloLectura);
  await cargarPL();
  try {
    const d = await PDFDocument.load(b, {...o, updateMetadata: false});
    // como hace pdf-lib al cargar para editar, pero sin cambiar el productor «Mi PDF» de lo que creó la app
    // /Info puede traer cualquier cosa (p. ej. /Producer /Foo): pdf-lib lanzaría al leerlo y el PDF no abriría
    for (const g of ['getTitle', 'getAuthor', 'getSubject', 'getKeywords', 'getCreator', 'getProducer', 'getCreationDate', 'getModificationDate']) { const leer = d[g]; d[g] = () => { try { return leer.call(d); } catch {} }; }
    if (!o || o.updateMetadata !== false) { if (d.getProducer() === 'Mi PDF') d.setModificationDate(new Date()); else d.updateInfoDict(); }
    return d;
  }
  catch (e) { throw /encrypt/i.test(e.message) ? aviso(MSG_CIF) : e; }
}
async function crearPdf() { await cargarPL(); return PDFDocument.create(); }
const hacer = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.userMsg || e.completo ? e.message : 'No se pudo: ' + e.message); } };   // para los botones que no pasan por editar()
const orden = () => [...sel].sort((a, b) => a - b);
// Girar: las elegidas (o la página actual si no hay ninguna). Solo cambia /Rotate: el CropBox y el contenido no se tocan.
const girar = (g, msg) => () => {
  const idx = sel.size ? orden() : [curPage];
  return editar(d => idx.forEach(i => { const p = d.getPage(i); p.setRotation(degrees((((p.getRotation().angle + g) % 360) + 360) % 360)); }), msg);
};
const rotar = girar(90, 'Páginas rotadas'), girarIzq = girar(-90, 'Páginas giradas a la izquierda'), girar180 = girar(180, 'Páginas giradas 180°');
function invertir() {
  const n = pdf.numPages; if (n < 2) return toast('Hace falta más de una página para invertir el orden.');
  sel = new Set([...sel].map(i => n - 1 - i));
  return editar(d => { const ps = d.getPages(); for (let k = ps.length - 1; k >= 0; k--) d.removePage(k); for (let k = ps.length - 1; k >= 0; k--) d.addPage(ps[k]); }, 'Orden de las páginas invertido');
}
// ---- formularios coherentes al borrar, copiar o unir páginas ----
// pdf-lib mueve las páginas pero no el formulario: tras borrar quedan campos sin página, y las páginas copiadas traen sus casillas sin darlas de alta
// en el /AcroForm del documento de destino (otros programas no las verían o duplicarían nombres). Estas tres funciones lo dejan consistente.
const esWidget = o => o instanceof PDFDict && String(o.get(N('Subtype'))) === '/Widget';
function widgetsDe(pg) {
  const an = pg.node.Annots(), out = []; if (!an) return out;
  for (let i = 0; i < an.size(); i++) { const r = an.get(i); if (r instanceof PDFRef && esWidget(pg.doc.context.lookup(r))) out.push(r); }
  return out;
}
function raizCampo(d, ref) {                          // el campo de más arriba al que pertenece un widget
  let r = ref;
  for (let n = 0; n < 40; n++) { const p = d.context.lookup(r, PDFDict)?.get(N('Parent')); if (!(p instanceof PDFRef) || !d.context.lookup(p, PDFDict)) break; r = p; }
  return r;
}
function limpiarCampos(d) {                           // quita del formulario lo que ya no tiene página; devuelve cuántos campos quitó
  const af = d.catalog.lookupMaybe(N('AcroForm'), PDFDict), fields = af && af.lookupMaybe(N('Fields'), PDFArray); if (!fields) return 0;
  const vivos = new Set();                            // widgets de las páginas que siguen en el árbol (d.getPages() guarda en caché las ya borradas)
  d.catalog.Pages().traverse(n => {
    if (String(n.get(N('Type'))) !== '/Page') return;
    const an = n.Annots(); if (!an) return;
    for (let i = 0; i < an.size(); i++) { const r = an.get(i); if (r instanceof PDFRef) vivos.add(r.tag); }
  });
  let quitados = 0;
  const viva = ref => {                               // poda los hijos muertos y dice si el nodo conserva algo
    const o = d.context.lookup(ref, PDFDict); if (!o) return false;
    const kids = o.lookupMaybe(N('Kids'), PDFArray);
    if (kids) { for (let i = kids.size() - 1; i >= 0; i--) { const k = kids.get(i); if (!(k instanceof PDFRef) || !viva(k)) kids.remove(i); } return kids.size() > 0; }
    return esWidget(o) ? vivos.has(ref.tag) : true;   // un campo sin widget propio (p. ej. oculto) se respeta
  };
  for (let i = fields.size() - 1; i >= 0; i--) { const r = fields.get(i); if (!(r instanceof PDFRef) || !viva(r)) { fields.remove(i); quitados++; } }
  return quitados;
}
function unirCampos(d, pags) {                        // da de alta los campos de las páginas copiadas; si el nombre ya existe, el nuevo pasa a nombre_2, nombre_3…
  const raices = new Map();
  for (const pg of pags) for (const w of widgetsDe(pg)) { const r = raizCampo(d, w); raices.set(r.tag, r); }
  if (!raices.size) return;
  let af = d.catalog.lookupMaybe(N('AcroForm'), PDFDict);
  if (!af) { af = d.context.obj({Fields: []}); d.catalog.set(N('AcroForm'), af); }
  let fields = af.lookupMaybe(N('Fields'), PDFArray); if (!fields) af.set(N('Fields'), fields = d.context.obj([]));
  const ya = new Set(), nombres = new Set();
  for (let i = 0; i < fields.size(); i++) { const r = fields.get(i); if (r instanceof PDFRef) ya.add(r.tag); const t = fields.lookup(i, PDFDict)?.lookup(N('T')); if (t) nombres.add(txt(t)); }
  for (const [tag, ref] of raices) {
    if (ya.has(tag)) continue;
    const o = d.context.lookup(ref, PDFDict), t = o.lookup(N('T'));
    if (t) { const orig = txt(t); let nm = orig, k = 2; while (nombres.has(nm)) nm = `${orig}_${k++}`; if (nm !== orig) o.set(N('T'), PDFHexString.fromText(nm)); nombres.add(nm); }
    fields.push(ref);
  }
}
function sinPaginaEnWidgets(doc) {                    // antes de copiar páginas: el /P de un widget arrastraría una copia de la página de origen
  for (const pg of doc.getPages()) for (const w of widgetsDe(pg)) doc.context.lookup(w, PDFDict).delete(N('P'));
}
function borrar() {
  if (sel.size >= pdf.numPages) return toast('Deja al menos una página en el documento');
  const idx = orden().reverse(), n = idx.length; sel = new Set();
  return editar(d => { idx.forEach(i => d.removePage(i)); limpiarCampos(d); limpiarDestinos(d); }, n === 1 ? 'Página borrada' : `${n} páginas borradas`);
}
function duplicar() {
  const idx = orden(), n = idx.length;
  sel = new Set(idx.map((i, k) => i + k + 1));        // quedan elegidas las copias
  return editar(async d => {
    const src = await leerPdf(bytes); sinPaginaEnWidgets(src);
    for (const i of [...idx].reverse()) { const [c] = await d.copyPages(src, [i]); d.insertPage(i + 1, c); unirCampos(d, [c]); }
  }, n === 1 ? 'Página duplicada' : `${n} páginas duplicadas`);
}
function blanco(i) {                                  // mismo tamaño y giro que la página de referencia
  sel = new Set([i + 1]);
  return editar(d => { const s = d.getPage(i), {width, height} = s.getSize(); d.insertPage(i + 1, [width, height]).setRotation(s.getRotation()); }, 'Página en blanco añadida');
}

// ---------- destinos con nombre ----------
// Un destino puede ser un array [página /Fit ...], un diccionario {D: array} o un NOMBRE que se busca en /Dests (PDF 1.1) y en el árbol /Names/Dests.
// Devuelve siempre el array explícito (o null si no se puede resolver).
function paginasVivas(d) {                            // [{ref, node}] de las páginas que siguen en el árbol (d.getPages() guarda en caché las ya borradas)
  const l = []; d.catalog.Pages().traverse((n, ref) => { if (String(n.get(N('Type'))) === '/Page') l.push({ref, node: n}); }); return l;
}
function destExplicito(doc, d) {
  const cx = doc.context; d = cx.lookup(d);
  const arr = v => { v = cx.lookup(v); if (v instanceof PDFDict) v = cx.lookup(v.get(N('D'))); return v instanceof PDFArray ? v : null; };
  if (d instanceof PDFDict || d instanceof PDFArray) return arr(d);
  let clave = null; try { if (d instanceof PDFName || d instanceof PDFString || d instanceof PDFHexString) clave = d.decodeText(); } catch {}
  if (clave == null) return null;
  const dd = doc.catalog.lookupMaybe(N('Dests'), PDFDict), v0 = dd && dd.get(PDFName.of(clave)), r0 = v0 && arr(v0); if (r0) return r0;
  const nm = doc.catalog.lookupMaybe(N('Names'), PDFDict), raiz = nm && nm.lookupMaybe(N('Dests'), PDFDict); if (!raiz) return null;
  let visitados = 0;
  const busca = (n, prof) => {
    if (!(n instanceof PDFDict) || prof > 24 || ++visitados > 5000) return null;
    const nombres = n.lookupMaybe(N('Names'), PDFArray);
    if (nombres) for (let i = 0; i + 1 < nombres.size(); i += 2) { let k = null; try { const o = cx.lookup(nombres.get(i)); k = o.decodeText ? o.decodeText() : null; } catch {} if (k === clave) return arr(nombres.get(i + 1)); }
    const kids = n.lookupMaybe(N('Kids'), PDFArray);
    if (kids) for (let i = 0; i < kids.size(); i++) { const r = busca(cx.lookupMaybe(kids.get(i), PDFDict), prof + 1); if (r) return r; }
    return null;
  };
  return busca(raiz, 0);
}
function destinoDe(o) {                               // el valor (sin resolver) del destino de un marcador o enlace: /Dest o /A /GoTo /D
  const x = o.get(N('Dest')); if (x) return x;
  const a = o.lookupMaybe(N('A'), PDFDict); return a && String(a.get(N('S'))) === '/GoTo' ? a.get(N('D')) : null;
}
// Antes de copiar páginas de otro documento: los enlaces con destino con nombre se reescriben con el array explícito (así repararEnlaces los redirige o los quita).
function resolverDestinos(doc) {
  for (const pg of doc.getPages()) {
    const an = pg.node.Annots(); if (!an) continue;
    for (let i = 0; i < an.size(); i++) {
      const a = doc.context.lookupMaybe(an.get(i), PDFDict); if (!a || String(a.get(N('Subtype'))) !== '/Link') continue;
      const dest = a.get(N('Dest')), acc = a.lookupMaybe(N('A'), PDFDict), goto_ = acc && String(acc.get(N('S'))) === '/GoTo' ? acc : null;
      if (dest && !(doc.context.lookup(dest) instanceof PDFArray)) { const e = destExplicito(doc, dest); e ? a.set(N('Dest'), e) : a.delete(N('Dest')); }
      if (goto_ && !(doc.context.lookup(goto_.get(N('D'))) instanceof PDFArray)) { const e = destExplicito(doc, goto_.get(N('D'))); e ? goto_.set(N('D'), e) : a.delete(N('A')); }
    }
  }
}
// Tras quitar páginas: se quita lo que apuntaba a ellas (/OpenAction, entradas de /Dests y de /Names/Dests, marcadores sin hijos); un marcador con hijos queda como título.
function limpiarDestinos(d) {
  const cx = d.context, vivas = new Set(paginasVivas(d).map(p => p.ref.tag));
  const vivo = x => { const e = x ? destExplicito(d, x) : null, r = e && e.get(0); return !!e && (!(r instanceof PDFRef) || vivas.has(r.tag)); };
  const oa = d.catalog.get(N('OpenAction')), oad = oa && cx.lookup(oa);
  if (oad instanceof PDFArray || (oad instanceof PDFDict && String(oad.get(N('S'))) === '/GoTo')) { if (!vivo(oad instanceof PDFArray ? oad : oad.get(N('D')))) d.catalog.delete(N('OpenAction')); }
  const dd = d.catalog.lookupMaybe(N('Dests'), PDFDict); if (dd) for (const [k, v] of [...dd.entries()]) if (!vivo(v)) dd.delete(k);
  const nm = d.catalog.lookupMaybe(N('Names'), PDFDict), raiz = nm && nm.lookupMaybe(N('Dests'), PDFDict);
  const poda = (n, prof) => {
    if (!(n instanceof PDFDict) || prof > 24) return;
    const nombres = n.lookupMaybe(N('Names'), PDFArray);
    if (nombres) for (let i = nombres.size() - 2; i >= 0; i -= 2) if (!vivo(nombres.get(i + 1))) { nombres.remove(i + 1); nombres.remove(i); }
    const kids = n.lookupMaybe(N('Kids'), PDFArray); if (kids) for (let i = 0; i < kids.size(); i++) poda(cx.lookupMaybe(kids.get(i), PDFDict), prof + 1);
  };
  poda(raiz, 0);
  for (const p of paginasVivas(d)) {                 // enlaces internos a páginas que ya no están
    const an = p.node.Annots(); if (!an) continue;
    for (let i = an.size() - 1; i >= 0; i--) {
      const a = cx.lookupMaybe(an.get(i), PDFDict); if (!a || String(a.get(N('Subtype'))) !== '/Link') continue;
      const x = destinoDe(a); if (x && !vivo(x)) an.remove(i);
    }
  }
  const out = d.catalog.lookupMaybe(N('Outlines'), PDFDict); if (!out) return;
  let n = 0;
  const hijos = padre => { const l = []; let r = padre.get(N('First')); while (r && n++ < 20000) { const o = cx.lookupMaybe(r, PDFDict); if (!o) break; l.push([r, o]); const s = o.get(N('Next')); if (!s || s === r) break; r = s; } return l; };
  const prune = (padre, prof) => {                    // devuelve cuántos descendientes visibles quedan
    if (prof > 30) return 0;
    const quedan = []; let total = 0;
    for (const [r, o] of hijos(padre)) {
      const sub = prune(o, prof + 1), dest = destinoDe(o);
      if (dest && !vivo(dest)) { if (!sub) continue; o.delete(N('Dest')); o.delete(N('A')); }
      quedan.push([r, o]); total += 1 + sub;
    }
    quedan.forEach(([r, o], k) => { k ? o.set(N('Prev'), quedan[k - 1][0]) : o.delete(N('Prev')); k < quedan.length - 1 ? o.set(N('Next'), quedan[k + 1][0]) : o.delete(N('Next')); });
    if (quedan.length) { padre.set(N('First'), quedan[0][0]); padre.set(N('Last'), quedan[quedan.length - 1][0]); const c = padre.get(N('Count')); padre.set(N('Count'), PDFNumber.of(padre !== out && c instanceof PDFNumber && c.asNumber() < 0 ? -total : total)); }
    else { padre.delete(N('First')); padre.delete(N('Last')); padre.delete(N('Count')); }
    return total;
  };
  prune(out, 0);
}
// pdf-lib copia el destino de un enlace interno como OTRA página suelta (con todo su contenido), no como la página nueva: el enlace no funciona y el archivo engorda.
// Aquí se redirige cada enlace a la página del documento que tiene el mismo contenido; si apunta a una página que no está, se quita el enlace.
function repararEnlaces(d) {
  const ps = paginasVivas(d), vivas = new Set(ps.map(p => p.ref.tag)), porCont = new Map(), clave = o => { const c = o instanceof PDFDict ? o.get(N('Contents')) : null; return c ? String(c) : null; };
  for (const p of ps) { const k = clave(p.node); if (k && !porCont.has(k)) porCont.set(k, p.ref); }
  const arregla = a => {                               // a = [pagina /Fit ...]; false = no se puede
    const r = a instanceof PDFArray ? a.get(0) : null; if (!(r instanceof PDFRef)) return a instanceof PDFArray;
    if (vivas.has(r.tag)) return true;
    const k = clave(d.context.lookup(r)), nueva = k && porCont.get(k); if (!nueva) return false;
    a.set(0, nueva); return true;
  };
  for (const p of ps) {
    const an = p.node.Annots(); if (!an) continue;
    for (let i = an.size() - 1; i >= 0; i--) {
      const a = d.context.lookupMaybe(an.get(i), PDFDict); if (!a || String(a.get(N('Subtype'))) !== '/Link') continue;
      const dest = a.lookup(N('Dest')), acc = a.lookupMaybe(N('A'), PDFDict), goto_ = acc && String(acc.get(N('S'))) === '/GoTo' ? acc.lookup(N('D')) : null;
      if ((dest instanceof PDFArray && !arregla(dest)) || (goto_ instanceof PDFArray && !arregla(goto_))) an.remove(i);
      else if ((dest && !(dest instanceof PDFArray)) || (goto_ && !(goto_ instanceof PDFArray))) an.remove(i);          // destino con nombre que ya no existe (los nombres no se copian)
    }
  }
}
async function subdoc(doc, idx, titulo, srcBytes = bytes) {
  if (!idx.length) throw aviso('No hay páginas que guardar.');            // titulo (opcional) = /Title del PDF nuevo (dividir por marcadores)
  let d;
  if (doc.catalog.has(N('AcroForm'))) {               // con formulario: se parte del documento entero (conserva el /AcroForm) y se quita lo demás
    d = await leerPdf(srcBytes); const quedan = new Set(idx); resolverDestinos(d);
    for (let i = d.getPageCount() - 1; i >= 0; i--) if (!quedan.has(i)) d.removePage(i);
    limpiarCampos(d); limpiarDestinos(d);              // lo que apuntaba a páginas que ya no están
  } else {
    d = await crearPdf(); resolverDestinos(doc);
    (await d.copyPages(doc, idx)).forEach(p => d.addPage(p));
  }
  repararEnlaces(d); limpiarHuerfanos(d);
  if (titulo) d.setTitle(titulo);
  return d.save({updateFieldAppearances: false});
}
const base = () => name.replace(/\.pdf$/i, '');
// Las copias que salen de un PDF protegido (extraer, dividir) llevan la misma protección: si no, serían una forma de saltársela.
async function conProteccion(data, c = cif) {
  if (!c || c.mantener === false) return data;
  const e = await api.qpdfEncrypt({data, abrir: c.abrir, owner: c.owner || crypto.randomUUID(), info: c.info, linearize: !!c.lineal});
  if (!e || !e.data) throw aviso(e && e.error || 'No se pudo proteger la copia. Quita la protección del documento («Quitar la protección») si quieres guardarla sin contraseña.');
  return new Uint8Array(e.data);
}
const avisoProt = uno => cif && cif.mantener !== false ? (uno ? (cif.abrir ? ' Lleva la misma contraseña.' : ' Lleva las mismas restricciones.') : (cif.abrir ? ' Llevan la misma contraseña.' : ' Llevan las mismas restricciones.')) : '';
// Extraer y dividir viven en organizar.js (se carga al usarlos).
let orgP = null;
const orgCargar = () => orgP ||= cargarScript('organizar.js').catch(e => { orgP = null; throw e; });
const orgHerr = nombre => hacer(async () => { if (!pdf) return; await orgCargar(); if (!await aplicarTodo()) return; globalThis[nombre](); });   // lo pendiente se escribe ANTES de fijar el documento
const extraer = orgHerr('extraerDialogo'), dividir = orgHerr('dividirDialogo'), borrarRango = orgHerr('borrarDialogo');
$('brot').onclick = rotar; $('bdel').onclick = borrar; $('bext').onclick = extraer; $('bsplit').onclick = dividir;
let unP = null;
const unirCargar = () => unP ||= cargarScript('unir.js').catch(e => { unP = null; throw e; });
const unirHerr = nombre => hacer(async (...a) => { if (pdf && !await aplicarTodo()) return; await orgCargar(); await unirCargar(); globalThis[nombre](...a); });   // organizar.js trae orgFijar
const unir = unirHerr('unirDialogo'), insertarAqui = unirHerr('insertarDialogo'), cuadricula = unirHerr('cuadriculaAbrir');
$('bmerge').onclick = unir; $('bgrid').onclick = cuadricula;
$('bundo').onclick = deshacer;

// ---------- guardar ----------
async function guardar(como) {                        // true si el archivo quedó guardado
  if (!bytes) return false;
  if (cargandoDoc) { toast('El documento todavía se está abriendo.'); return false; }
  const n = docN;
  if (red.length) { toast('Tienes zonas marcadas sin aplicar. Pulsa «Aplicar redacción» o quita las marcas antes de guardar.'); return false; }   // guardarlo así dejaría el texto a la vista
  if (!await aplicarTodo()) return false;
  if (sucio && jsListo && scripts && !await editar(d => ponerJS(d, scripts), 'Scripts aplicados al PDF')) return false;   // el JS editado se guarda con el archivo
  if (!como && !cambios()) { toast('No hay cambios que guardar'); return true; }
  const data = bytes;
  let salida = data;
  if (cif && cif.mantener === null) { const m = await preguntarProteccion(); if (m === null) return false; cif.mantener = m; if (!m) cifSucio = true; }
  if (cif && cif.mantener) {                          // se edita descifrado: la contraseña se pone al escribir el archivo
    const e = await api.qpdfEncrypt({data, abrir: cif.abrir, owner: cif.owner || crypto.randomUUID(), info: cif.info, linearize: !!cif.lineal});
    if (!e || !e.data) { toast(e && e.error || 'No se pudo proteger el PDF. Inténtalo otra vez o guárdalo sin contraseña.'); return false; }
    salida = new Uint8Array(e.data);
  }
  if (docN !== n) { toast('Se abrió otro documento y no se guardó nada.'); return false; }
  const r = await (como ? api.saveDocAs(salida, name) : api.saveDoc(salida, name));
  if (!r) return false;                               // canceló el diálogo
  if (r.error) { toast(r.error); return false; }
  if (docN !== n) { await api.setPath(rutaAbierta); toast('Guardado ' + r.name); return true; }   // se abrió otro con el cuadro de guardar a la vista: la ruta vuelve a ser la suya
  if (cif && cif.mantener === false) cif = null;
  cifSucio = false; name = r.name; savedBytes = data; titulo();
  toast('Guardado ' + r.name + (formAviso ? '. ' + formAviso : '')); formAviso = '';
  return true;
}
$('bsave').onclick = () => guardar(false);
$('bsaveas').onclick = () => guardar(true);
function preguntarProteccion() {                       // true = mantener, false = guardar sin contraseña, null = cancelar
  return new Promise(res => {
    let v = null;
    dialogo({titulo: 'Este PDF tenía contraseña', verbo: 'Guardar', ancho: 460, cuerpo: box => {
      const pw = !!(cif && cif.abrir);                // false = solo tenía restricciones de uso, se abría sin contraseña
      campos(box, `<p>${pw ? `Abriste «${esc(name)}» con su contraseña y lo has editado.` : `«${esc(name)}» tiene restricciones de uso (imprimir, copiar o editar) y lo has editado.`} ¿Cómo quieres guardarlo?</p>
        <fieldset class="fs"><legend class="sr">Protección al guardar</legend>
        <label class="rad"><input type="radio" name="pk" value="1" checked>${pw ? 'Mantener la contraseña (recomendado)' : 'Mantener las restricciones (recomendado)'}</label>
        <label class="rad"><input type="radio" name="pk" value="0">${pw ? 'Guardar sin contraseña' : 'Guardar sin restricciones'}</label></fieldset>
        <p class="note">${pw ? 'Con la contraseña, el archivo queda cifrado (AES-256) y conserva sus permisos de impresión, copia y edición.' : 'El archivo se abrirá sin contraseña y conservará sus permisos de impresión, copia y edición.'}</p>`);
    }, ok: () => { v = document.querySelector('input[name=pk]:checked').value === '1'; }});
    DT.addEventListener('close', () => res(v), {once: true});
  });
}
async function protegerPdf() {
  if (!pdf) return;
  if (soloLectura) return toast(soloLectura);
  dialogo({titulo: cif ? 'Cambiar la contraseña' : 'Proteger con contraseña', verbo: 'Proteger', ancho: 460, cuerpo: box => {
    campos(box, `<p>El PDF se cifra con AES-256 al guardarlo. Quien no tenga la contraseña no podrá abrirlo.</p>
      <label class="fld"><span>Contraseña para abrirlo</span><input type="password" id="pc-a" autocomplete="new-password" spellcheck="false"></label>
      <label class="fld"><span>Repite la contraseña</span><input type="password" id="pc-b" autocomplete="new-password" spellcheck="false"></label>
      <fieldset class="fs"><legend>Permisos (opcional)</legend>
        <label class="rad"><input type="checkbox" id="pc-p"> No permitir imprimir</label>
        <label class="rad"><input type="checkbox" id="pc-c"> No permitir copiar el texto</label>
        <label class="rad"><input type="checkbox" id="pc-m"> No permitir editarlo</label></fieldset>
      <p class="note">No olvides la contraseña: sin ella no hay forma de recuperar el contenido.</p>`);
  }, ok: () => {
    const a = $('pc-a').value; if (!a) return 'Escribe una contraseña.';
    if (a !== $('pc-b').value) return 'Las dos contraseñas no coinciden. Escríbelas otra vez.';
    cif = {abrir: a, owner: crypto.randomUUID(), mantener: true, info: {imprimir: $('pc-p').checked ? 'none' : 'full', copiar: !$('pc-c').checked, modificar: $('pc-m').checked ? 'none' : 'all'}};
    cifSucio = true; titulo(); pintarSel();
    toast('La contraseña se pondrá al guardar el archivo');
  }});
}
function quitarProteccion() {
  if (!pdf || !cif) return;
  const ant = cif, antS = cifSucio;
  cif = null; cifSucio = true; titulo(); pintarSel();
  toast('Al guardar, el PDF quedará sin contraseña', 'Deshacer', () => { cif = ant; cifSucio = antS; titulo(); pintarSel(); });
}
async function confirmarCambios() {                   // true si se puede seguir (guardó o descartó)
  // lo que se está aplicando (Ctrl+S con un trazo) ya no está ni pendiente ni escrito: se espera a la cola antes de mirar. Nunca llamar desde dentro de una edición.
  let cola; do { cola = colaEd; await cola; await new Promise(r => setTimeout(r)); } while (cola !== colaEd);
  await aplicarTodo();                                // si algo no se pudo escribir se pregunta igual: así se puede descartar
  if (!cambios()) return true;
  const r = await api.confirmUnsaved(name);
  if (r === 'cancel') return false;
  return r === 'save' ? guardar(false) : true;
}
api.onSaveAndClose(async () => { if (await guardar(false)) api.closeNow(); });

// ---------- anotar ----------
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
  }, msg, {ligera: [...new Set(items.map(it => it.i))], ...o});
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
async function aplicarTodo() {                        // caja de firma/imagen, trazos, campo movido y valores de formulario pendientes; true si todo quedó aplicado
  if (caja && !await aplicarCaja()) return false;
  if (!await aplicarPend()) return false;
  if (fpend && !await soltarMov()) return false;
  return aplicarVals();
}
async function aplicarPend() {                        // true si no quedó nada pendiente o se aplicó bien
  if (!pend.length) return true;
  const items = pend, n = items.length, de = docN; pend = []; pintarPend(); pintarSel();
  const ok = await aplicarItems(items, n === 1 ? 'Trazo añadido' : `${n} trazos añadidos`, {sinPend: true});
  if (!ok && docN === de) { pend = items; pintarPend(); pintarSel(); titulo(); }   // si ya es otro documento, esos trazos no son suyos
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
  if (tool === 'texto') { $('o-font').value = a.font; $('o-size').value = a.size; $('o-b').setAttribute('aria-pressed', a.b); $('o-i').setAttribute('aria-pressed', a.i); $('o-al').value = a.al; }
  $('find').style.top = $('hint').style.top = o.offsetTop + o.offsetHeight + 8 + 'px';   // buscar y pista van debajo de las opciones       // la pista va debajo de la barra de opciones, tenga una o dos filas
  const n = pend.length;
  $('o-apply').textContent = n ? `Aplicar ${n === 1 ? '1 trazo' : n + ' trazos'}` : 'Aplicar'; $('o-apply').disabled = !n; $('o-disc').disabled = !n;
  const r = red.length;
  $('o-rapply').textContent = r ? `Aplicar redacción (${r === 1 ? '1 zona' : r + ' zonas'})` : 'Aplicar redacción'; $('o-rapply').disabled = !r; $('o-rdisc').disabled = !r;
}
$('o-w').oninput = () => { A().width = +$('o-w').value; $('o-wv').textContent = A().width + ' pt'; saveCfg(); };
$('o-o').oninput = () => { A().opacity = +$('o-o').value; $('o-ov').textContent = A().opacity + '%'; saveCfg(); };
$('opts').querySelectorAll('[data-shape]').forEach(b => b.onclick = () => { A().shape = b.dataset.shape; saveCfg(); pintarOpts(); });
$('o-font').onchange = () => { A().font = $('o-font').value; saveCfg(); };
$('o-size').oninput = () => { const v = Math.round(+$('o-size').value); if (v >= 6 && v <= 96) { A().size = v; saveCfg(); } };
$('o-size').onchange = () => { const v = Math.min(96, Math.max(6, Math.round(+$('o-size').value) || A().size)); A().size = v; $('o-size').value = v; saveCfg(); };
$('o-b').onclick = () => { A().b = !A().b; $('o-b').setAttribute('aria-pressed', A().b); saveCfg(); };
$('o-i').onclick = () => { A().i = !A().i; $('o-i').setAttribute('aria-pressed', A().i); saveCfg(); };
$('o-al').onchange = () => { A().al = $('o-al').value; saveCfg(); };
$('o-apply').onclick = aplicarPend; $('o-disc').onclick = descartarPend;
let cpP = null;
const compararCargar = () => cpP ||= cargarScript('comparar-nucleo.js').then(() => cargarScript('comparar.js')).catch(e => { cpP = null; throw e; });
const compararCmd = libre => hacer(async () => { if (!libre && !pdf) return; if (!libre && !(await aplicarTodo())) return; await compararCargar(); await compararAbrir(libre); });
let boP = null;
const boCargar = () => boP ||= cargarScript('buscar-ocultar.js').catch(e => { boP = null; throw e; });
$('o-rbus').onclick = async () => { if (!pdf) return; try { await boCargar(); boAbrir(); } catch { toast('No se pudo abrir la búsqueda. Reinstala Mi PDF.'); } };
$('o-rapply').onclick = () => aplicarRed(); $('o-rdisc').onclick = () => { red = []; pintarRed(); pintarSel(); titulo(); toast('Marcas quitadas'); };
$('bsel').onclick = () => setTool(null);
for (const [k, v] of Object.entries(TOOLS)) $(v.btn).onclick = () => setTool(k);

// ---------- texto ----------
const TXT_CSS = {helv: 'Helvetica, Arial, sans-serif', times: '"Times New Roman", Times, serif', courier: '"Courier New", Courier, monospace', noto: '"Noto Sans MiPDF", "Noto Sans", sans-serif'};
// Fuente para un texto del usuario: estándar del PDF (sin incrustar) si todo es WinAnsi; si no, Noto Sans incrustada (la cursiva se inclina). -> {font, skew, cambio}
async function fuenteTipografia(d, t, o) {
  await cargarPL();
  const S = StandardFonts;
  if (o.font !== 'noto' && WINANSI.test(t)) {
    const n = o.font === 'times' ? [S.TimesRoman, S.TimesRomanBold, S.TimesRomanItalic, S.TimesRomanBoldItalic] : o.font === 'courier' ? [S.Courier, S.CourierBold, S.CourierOblique, S.CourierBoldOblique] : [S.Helvetica, S.HelveticaBold, S.HelveticaOblique, S.HelveticaBoldOblique];
    return {font: await d.embedFont(n[(o.b ? 1 : 0) + (o.i ? 2 : 0)]), skew: 0, cambio: false};
  }
  return {font: await fuenteTexto(d, t, o.b, true), skew: o.i ? 12 : 0, cambio: o.font !== 'noto'};
}
function ponerTexto({pg, c, i}, e) {
  if (pg.querySelector('.tin')) return;
  const k = c._k, r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, o = {...A()}, col = o.color;
  const inp = Object.assign(document.createElement('input'), {className: 'tin'});
  inp.setAttribute('aria-label', 'Texto que quieres añadir');
  inp.style.cssText = `left:${x}px;top:${y}px;font-size:${o.size * k}px;color:${col};font-family:${TXT_CSS[o.font]};font-weight:${o.b ? 700 : 400};font-style:${o.i ? 'italic' : 'normal'};text-align:${{l: 'left', c: 'center', r: 'right'}[o.al]};transform:translate(${{l: '0', c: '-50%', r: '-100%'}[o.al]},-100%)`;
  let hecho = false;
  const fin = async ok => {
    if (hecho) return; hecho = true;
    const t = inp.value; inp.remove();
    if (!ok || !t.trim()) return;
    const vp = (await pdf.getPage(i + 1)).getViewport({scale: 1}), [px, py] = vp.convertToPdfPoint(x / k, y / k);
    // rotate = giro de la página: el texto sale derecho en pantalla
    editar(async d => {
      const {font, skew, cambio} = await fuenteTipografia(d, t, o), ang = vp.rotation * Math.PI / 180, tw = font.widthOfTextAtSize(t, o.size), dx = o.al === 'c' ? tw / 2 : o.al === 'r' ? tw : 0;
      d.getPage(i).drawText(t, {x: px - Math.cos(ang) * dx, y: py - Math.sin(ang) * dx, size: o.size, font, color: rgbHex(col), rotate: degrees(vp.rotation), ySkew: degrees(skew)});
      if (cambio) toast('Esos caracteres no están en la fuente elegida: usé Noto Sans.');
    }, 'Texto añadido', {ligera: [i]});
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
function ponerNota({pg, c, i}, e) {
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
    }, 'Nota añadida', {ligera: [i]});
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
  }, 'Nota borrada', {ligera: [i]});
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
  cajaDonde = 'esta'; cajaRango = '';                               // cada colocación empieza en «solo esta página»: poner algo en todas es una decisión de cada vez
  const {c, i} = ctx, k = c._k, r = c.getBoundingClientRect(), pw = r.width / k, ph = r.height / k, cx = (e.clientX - r.left) / k, cy = (e.clientY - r.top) / k;
  let w, h;
  if (caja) { w = caja.w; h = caja.h; }                       // otro clic: la misma caja se muda de sitio
  else {
    w = SG_TIPOS[colocar.kind] ? SG_TIPOS[colocar.kind].w : Math.min(colocar.nat.w * .75, pw * .5);
    w = Math.max(30, Math.min(w, pw)); h = w * colocar.ratio;
    if (h > ph) { h = ph; w = h / colocar.ratio; }
  }
  caja = {i, x: Math.max(0, Math.min(cx - w / 2, pw - w)), y: Math.max(0, Math.min(cy - h / 2, ph - h)), w, h};
  pintarCaja(true); pintarSel();
}
let cajaDonde = 'esta', cajaRango = '';                    // en qué páginas se coloca la caja (se recuerda entre usos)
function pintarCaja(foco) {
  titulo();
  document.querySelectorAll('.caja').forEach(e => e.remove());
  const pg = caja && $('p' + caja.i); if (!pg) return;
  const b = document.createElement('div'); b.className = 'caja'; b.tabIndex = 0; b.setAttribute('role', 'group');
  b.setAttribute('aria-label', 'Caja para colocar. Arrastra para mover, flechas para ajustar, Intro para aplicar, Esc para cancelar');
  const pos = () => { const k = pg._ov._k; Object.assign(b.style, {left: caja.x * k + 'px', top: caja.y * k + 'px', width: caja.w * k + 'px', height: caja.h * k + 'px'}); };
  const img = Object.assign(new Image(), {src: colocar.url, alt: '', draggable: false});
  b.appendChild(img);
  const lim = () => { const k = pg._ov._k, cv = pg.querySelector('canvas'), W = parseFloat(cv.style.width) / k, H = parseFloat(cv.style.height) / k; caja.x = Math.max(0, Math.min(caja.x, W - caja.w)); caja.y = Math.max(0, Math.min(caja.y, H - caja.h)); };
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
  no.onclick = cancelarColocar; si.onclick = aplicarCaja;
  if (pdf.numPages > 1) {                                      // en qué páginas se coloca (misma posición relativa en todas)
    const dd = Object.assign(document.createElement('select'), {className: 'cdonde'}); dd.setAttribute('aria-label', 'En qué páginas colocarlo');
    dd.innerHTML = `<option value="esta">Solo esta página</option><option value="todas">Todas las páginas (${pdf.numPages})</option>${sel.size > 1 ? `<option value="sel">Las páginas elegidas (${sel.size})</option>` : ''}<option value="rango">Estas páginas…</option>`;
    if (cajaDonde === 'sel' && sel.size < 2) cajaDonde = 'esta'; dd.value = cajaDonde;
    const rg = Object.assign(document.createElement('input'), {type: 'text', className: 'crango', placeholder: '1-3, 5', value: cajaRango, hidden: cajaDonde !== 'rango'}); rg.setAttribute('aria-label', 'Páginas, por ejemplo 1-3, 5'); rg.autocomplete = 'off'; rg.spellcheck = false;
    dd.onchange = () => { cajaDonde = dd.value; rg.hidden = dd.value !== 'rango'; if (!rg.hidden) rg.focus(); }; rg.oninput = () => { cajaRango = rg.value; };
    rg.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); aplicarCaja(); } };
    bar.append(dd, rg);
  }
  bar.append(no, si); b.appendChild(bar);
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
  const B = caja, R = colocar, de = docN; if (!B || !R) return true;
  const msg0 = R.kind === 'imagen' ? 'Imagen añadida' : SG_TIPOS[R.kind] ? SG_TIPOS[R.kind].msg : 'Firma añadida', n = pdf.numPages;
  let lista = [B.i];
  if (n > 1 && cajaDonde !== 'esta') {
    lista = cajaDonde === 'todas' ? [...Array(n).keys()] : cajaDonde === 'sel' && sel.size > 1 ? orden() : rangos(cajaRango, n);
    if (!Array.isArray(lista)) { toast(lista.error || 'Escribe las páginas, por ejemplo 1-3, 5.'); const r = document.querySelector('.crango'); if (r) r.focus(); return false; }
  }
  const msg = lista.length > 1 ? `${msg0} en ${lista.length} páginas` : msg0;
  caja = null; pintarCaja();
  const ok = await editar(async d => {
    const vp0 = (await pdf.getPage(B.i + 1)).getViewport({scale: 1}), fx = B.x / vp0.width, fy = B.y / vp0.height;     // posición relativa a la página de referencia
    const im = R.tipo === 'jpg' ? await d.embedJpg(R.bytes) : await d.embedPng(R.bytes);
    for (const j of lista) {
      const vp = (await pdf.getPage(j + 1)).getViewport({scale: 1});
      let w = B.w, h = B.h; if (w > vp.width) { w = vp.width; h = w * (B.h / B.w); } if (h > vp.height) { h = vp.height; w = h * (B.w / B.h); }
      const x = Math.max(0, Math.min(fx * vp.width, vp.width - w)), y = Math.max(0, Math.min(fy * vp.height, vp.height - h));
      const [ox, oy] = vp.convertToPdfPoint(j === B.i ? B.x : x, (j === B.i ? B.y : y) + h);           // esquina inferior izquierda tal como se ve
      d.getPage(j).drawImage(im, {x: ox, y: oy, width: j === B.i ? B.w : w, height: j === B.i ? B.h : h, rotate: degrees(vp.rotation)});
    }
  }, msg, {sinPend: true, ligera: lista});
  if (ok) { if (colocar === R) liberar(); if (tool === 'firmar' || tool === 'imagen') setTool(null); }
  else if (docN === de && (tool === 'firmar' || tool === 'imagen')) { caja = B; pintarCaja(); }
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

// ---------- firmar (firma, iniciales, nombre y fecha) ----------
const FIRMAS = 'mipdf-firmas', INICIALES = 'mipdf-iniciales', NOMBRE = 'mipdf-nombre', MAXF = 5;
const leerFirmas = (clave = FIRMAS) => { try { return JSON.parse(localStorage.getItem(clave) || '[]').filter(u => typeof u === 'string' && u.startsWith('data:image/png;base64,')).slice(0, MAXF); } catch { return []; } };
const urlABytes = u => Uint8Array.from(atob(u.split(',')[1]), ch => ch.charCodeAt(0));
const FUENTES = ['Segoe Script', 'Lucida Handwriting', 'Ink Free', 'Brush Script MT'], FUENTES_NOMBRE = ['Segoe UI', 'Arial', 'Georgia', 'Times New Roman'];
const medidor = document.createElement('canvas').getContext('2d');
const hayFuente = f => ['monospace', 'serif'].some(g => { const t = 'Abc xyz 123'; medidor.font = `40px ${g}`; const w0 = medidor.measureText(t).width; medidor.font = `40px "${f}", ${g}`; return medidor.measureText(t).width !== w0; });
// Qué se puede colocar: modos = formas de crearlo (d dibujar, e escribir, i imagen, f fecha); w = ancho inicial de la caja en puntos
const SG_TIPOS = {
  firma: {t: 'Firma', usa: 'Usar firma', modos: ['d', 'e', 'i'], clave: FIRMAS, mias: 'Mis firmas', guarda: 'Guardarla para usarla otra vez (hasta 5)', w: 150, msg: 'Firma añadida'},
  iniciales: {t: 'Iniciales', usa: 'Usar iniciales', modos: ['d', 'e', 'i'], clave: INICIALES, mias: 'Mis iniciales', guarda: 'Guardarlas para usarlas otra vez (hasta 5)', w: 70, msg: 'Iniciales añadidas'},
  nombre: {t: 'Nombre', usa: 'Usar nombre', modos: ['e'], clave: null, w: 150, msg: 'Nombre añadido'},
  fecha: {t: 'Fecha', usa: 'Usar fecha', modos: ['f'], clave: null, w: 110, msg: 'Fecha añadida'}
};
const Sg = {modo: 'd', tipo: 'firma', trazos: [], fuente: 0, fuentes: [], an: null, res: null};
const PW = 460, PH = 150, PX = 2;                       // lienzo del pad (px CSS) y su factor de resolución
const pad = $('spad'), prev = $('sprev'), fprev = $('sfprev'), iprev = $('simgprev');
pad.width = PW * PX; pad.height = PH * PX; prev.width = PW * PX; prev.height = PH * PX; fprev.width = PW * PX; fprev.height = PH * PX; iprev.width = PW * PX; iprev.height = PH * PX;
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
  const x = prev.getContext('2d'), t = $('stext').value.trim(), f = Sg.fuentes[Sg.fuente] || 'cursive', fam = Sg.tipo === 'nombre' ? 'sans-serif' : 'cursive';
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, prev.width, prev.height);
  if (!t) return;
  let px = 120; x.font = `${px}px "${f}", ${fam}`;
  while (px > 24 && x.measureText(t).width > prev.width - 60) { px -= 4; x.font = `${px}px "${f}", ${fam}`; }
  x.fillStyle = tinta(); x.textBaseline = 'middle'; x.fillText(t, 30, prev.height / 2);
}
function recortarFirma(cv) {                                 // PNG transparente ajustado a la tinta
  const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const m = 8, o = document.createElement('canvas'); o.width = x1 - x0 + 1 + 2 * m; o.height = y1 - y0 + 1 + 2 * m;
  o.getContext('2d').drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, m, m, x1 - x0 + 1, y1 - y0 + 1);
  return o.toDataURL('image/png');
}
// Fecha: formatos y texto (dia = 'aaaa-mm-dd' del campo de fecha)
const FECHAS = [['dd/mm/aaaa', f => [f.getDate(), f.getMonth() + 1].map(n => String(n).padStart(2, '0')).concat(f.getFullYear()).join('/')],
  ['18 de diciembre de 2026', f => f.toLocaleDateString('es', {day: 'numeric', month: 'long', year: 'numeric'})],
  ['aaaa-mm-dd', f => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`]];
const diaElegido = () => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('sdia').value); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(); };
const textoFecha = () => FECHAS[+$('sfmt').value][1](diaElegido());
function lienzoFecha() {
  const t = textoFecha(), cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = 1400; cv.height = 200;
  let px = 110; x.font = `600 ${px}px "Segoe UI Variable Text","Segoe UI",sans-serif`;
  while (px > 30 && x.measureText(t).width > cv.width - 40) { px -= 4; x.font = `600 ${px}px "Segoe UI Variable Text","Segoe UI",sans-serif`; }
  x.fillStyle = tinta(); x.textBaseline = 'middle'; x.fillText(t, 20, cv.height / 2); return cv;
}
function pintarFecha() {
  const x = fprev.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, fprev.width, fprev.height);
  const t = textoFecha(); let px = 110; x.font = `600 ${px}px "Segoe UI Variable Text","Segoe UI",sans-serif`;
  while (px > 24 && x.measureText(t).width > fprev.width - 60) { px -= 4; x.font = `600 ${px}px "Segoe UI Variable Text","Segoe UI",sans-serif`; }
  x.fillStyle = tinta(); x.textBaseline = 'middle'; x.fillText(t, 30, fprev.height / 2);
}
async function usarImagen(url, kind) {                  // pasa a "colocar": el siguiente clic sobre una página crea la caja
  const nat = await dimsDe(url);
  liberar(); caja = null; pintarCaja();
  colocar = {kind, url, bytes: urlABytes(url), tipo: 'png', nat, ratio: nat.h / nat.w};
  $('dsign').close(); pintarSel();
}
function pintarMias() {
  const T = SG_TIPOS[Sg.tipo], l = T.clave ? leerFirmas(T.clave) : [], box = $('slist'); box.innerHTML = ''; $('smine').hidden = !l.length; $('smine-t').textContent = T.mias || '';
  l.forEach((u, k) => {
    const d = document.createElement('div'); d.className = 'sf';
    const b = Object.assign(document.createElement('button'), {className: 'sfb', type: 'button', title: 'Usar esta ' + (Sg.tipo === 'firma' ? 'firma' : 'imagen')}); b.setAttribute('aria-label', 'Usar la opción guardada ' + (k + 1));
    b.appendChild(Object.assign(new Image(), {src: u, alt: ''})); b.onclick = () => usarImagen(u, Sg.tipo);
    const x = Object.assign(document.createElement('button'), {className: 'sfx', type: 'button', title: 'Borrar esta', innerHTML: icono('close')}); x.setAttribute('aria-label', 'Borrar la opción guardada ' + (k + 1));
    x.onclick = () => { localStorage.setItem(T.clave, JSON.stringify(leerFirmas(T.clave).filter(v => v !== u))); pintarMias(); };
    d.append(b, x); box.appendChild(d);
  });
}
const inicialesDe = n => n.trim().split(/\s+/).filter(Boolean).map(p => p[0]).join('').toUpperCase().slice(0, 4);
function modoFirma(m) {
  Sg.modo = m;
  for (const [id, mm] of [['tab-d', 'd'], ['tab-e', 'e'], ['tab-i', 'i']]) { $(id).setAttribute('aria-selected', mm === m); $(id).tabIndex = mm === m ? 0 : -1; }
  $('pane-d').hidden = m !== 'd'; $('pane-e').hidden = m !== 'e'; $('pane-i').hidden = m !== 'i'; $('pane-f').hidden = m !== 'f'; $('serr').textContent = '';
  $('stinta-fila').hidden = m === 'i';
  if (m === 'e') { pintarEscrita(); $('stext').focus(); }
  if (m === 'f') pintarFecha();
  $('suse').disabled = m === 'i' && !Sg.res;                  // sin firma recortada no hay nada que usar
  if (m === 'i') pintarImg();
}
function cambiaTipo(t) {
  Sg.tipo = t; const T = SG_TIPOS[t], nom = localStorage.getItem(NOMBRE) || '';
  $('stit').textContent = T.t; $('suse').textContent = T.usa; $('stipo').value = t;
  for (const [id, mm] of [['tab-d', 'd'], ['tab-e', 'e'], ['tab-i', 'i']]) $(id).hidden = !T.modos.includes(mm);
  $('stabs').hidden = T.modos.length < 2;
  $('stabs').setAttribute('aria-label', t === 'iniciales' ? 'Cómo crear las iniciales' : 'Cómo crear la firma');
  $('sguarda').hidden = !T.clave; if (T.guarda) $('sguarda-t').textContent = T.guarda;
  const lista = (t === 'nombre' ? FUENTES_NOMBRE : FUENTES).filter(hayFuente); Sg.fuentes = lista.length ? lista : [t === 'nombre' ? 'sans-serif' : 'cursive']; Sg.fuente = 0;
  $('sfonts').innerHTML = '';
  Sg.fuentes.forEach((f, k) => {
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'ff', textContent: t === 'nombre' ? 'Nombre' : t === 'iniciales' ? 'AB' : 'Firma'}); b.style.fontFamily = `"${f}", ${t === 'nombre' ? 'sans-serif' : 'cursive'}`; b.title = f;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Letra ' + f);
    b.onclick = () => { Sg.fuente = k; [...$('sfonts').children].forEach((e, j) => e.setAttribute('aria-checked', j === k)); pintarEscrita(); };
    b.setAttribute('aria-checked', k === 0); $('sfonts').appendChild(b);
  });
  $('stext').value = t === 'iniciales' ? inicialesDe(nom) : t === 'nombre' ? nom : t === 'firma' ? nom : '';
  $('stext').placeholder = t === 'iniciales' ? 'Escribe tus iniciales' : 'Escribe tu nombre'; $('stext').setAttribute('aria-label', t === 'iniciales' ? 'Tus iniciales' : 'Tu nombre');
  pintarMias(); pintarPad(); modoFirma(T.modos.includes(Sg.modo) ? Sg.modo : T.modos[0]);
}
function abrirFirma(tipo) {
  $('suse').disabled = false; Sg.trazos = []; Sg.an = null; Sg.res = null; encR = null; $('ssave').checked = true; $('serr').textContent = '';
  $('simgctl').hidden = true; $('simgenc').hidden = true; $('simgprev').hidden = false; $('simgenc-ok').hidden = true; $('simgenc-btn').hidden = false; $('simgn').textContent = ''; $('simgayuda').hidden = false;
  $('sfmt').innerHTML = FECHAS.map(([n], k) => `<option value="${k}">${esc(n)}</option>`).join(''); const h = new Date(); $('sdia').value = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  swatches($('sink'), tinta, c => { cfg.ann.firmar.color = c; saveCfg(); pintarPad(); pintarEscrita(); pintarFecha(); });
  Sg.modo = 'd'; cambiaTipo(SG_TIPOS[tipo] ? tipo : 'firma');
  $('dsign').showModal();
}
$('dsign').addEventListener('close', () => { Sg.an = null; Sg.res = null; if (tool === 'firmar' && !colocar) setTool(null); });
$('stipo').onchange = () => cambiaTipo($('stipo').value);
$('tab-d').onclick = () => modoFirma('d'); $('tab-e').onclick = () => modoFirma('e'); $('tab-i').onclick = () => modoFirma('i');
$('stabs').onkeydown = e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
  const ms = SG_TIPOS[Sg.tipo].modos, k = (ms.indexOf(Sg.modo) + (e.key === 'ArrowRight' ? 1 : ms.length - 1)) % ms.length;
  modoFirma(ms[k]); $('tab-' + ms[k]).focus();
};
$('sclear').onclick = () => { Sg.trazos = []; pintarPad(); };
$('stext').oninput = pintarEscrita; $('sfmt').onchange = $('sdia').oninput = pintarFecha;
pad.onpointerdown = e => {
  e.preventDefault(); capt(pad, e.pointerId);
  const r = pad.getBoundingClientRect(), pt = ev => ({x: (ev.clientX - r.left) * PW / r.width, y: (ev.clientY - r.top) * PH / r.height}), s = [pt(e)];
  Sg.trazos.push(s); pintarPad(); $('serr').textContent = '';
  const mv = ev => { s.push(pt(ev)); pintarPad(); }, fin = () => { pad.removeEventListener('pointermove', mv); pad.removeEventListener('pointerup', fin); pad.removeEventListener('pointercancel', fin); };
  pad.addEventListener('pointermove', mv); pad.addEventListener('pointerup', fin); pad.addEventListener('pointercancel', fin);
};
// --- pestaña Imagen: foto o escaneo de la firma, con el fondo quitado ---
let fiP = null;
const firmaImgCargar = () => fiP ||= cargarScript('firmaimg.js').catch(e => { fiP = null; throw e; });
const tintaImg = () => document.querySelector('input[name=stinta]:checked').value;
let imgRaf = 0;
function pintarImg() {
  cancelAnimationFrame(imgRaf);
  imgRaf = requestAnimationFrame(() => {
    if (!Sg.an || Sg.modo !== 'i' || !$('simgenc').hidden) return;
    $('sthrv').textContent = $('sthr').value + ' %';
    const x = iprev.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, iprev.width, iprev.height);
    let r;
    try { r = Sg.res = fiQuitarFondo(Sg.an, +$('sthr').value, tintaImg()); }
    catch (e) { Sg.res = null; $('suse').disabled = true; $('serr').textContent = 'No pude quitar el fondo con ese ajuste: mueve el control o encuadra mejor el papel.'; return; }
    $('suse').disabled = !r;
    if (!r) { $('serr').textContent = 'No encuentro tinta con este ajuste. Prueba con el control más a la izquierda o con otra foto.'; return; }
    $('serr').textContent = '';
    const t = document.createElement('canvas'); t.width = r.w; t.height = r.h; t.getContext('2d').putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0);
    const k = Math.min((iprev.width - 40) / r.w, (iprev.height - 30) / r.h, 3); x.imageSmoothingQuality = 'high';
    x.drawImage(t, (iprev.width - r.w * k) / 2, (iprev.height - r.h * k) / 2, r.w * k, r.h * k); t.width = t.height = 0;
  });
}
// Encuadrar: se ve la foto entera con un cuadro; al pulsar «Listo» se vuelve a analizar solo lo de dentro
const enc = $('simgenc'); let encR = null, encK = 1, encO = [0, 0];
enc.width = iprev.width; enc.height = Math.round(iprev.width * 3 / 4);          // al encuadrar la foto se ve más grande (4:3)
function pintarEnc() {
  const S = Sg.an.src, x = enc.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, enc.width, enc.height);
  encK = Math.min((enc.width - 24) / S.w, (enc.height - 24) / S.h); encO = [(enc.width - S.w * encK) / 2, (enc.height - S.h * encK) / 2];
  const t = document.createElement('canvas'); t.width = S.w; t.height = S.h; t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(S.px), S.w, S.h), 0, 0);
  x.drawImage(t, encO[0], encO[1], S.w * encK, S.h * encK); t.width = t.height = 0;
  const X0 = encO[0] + encR.x0 * encK, Y0 = encO[1] + encR.y0 * encK, X1 = encO[0] + encR.x1 * encK, Y1 = encO[1] + encR.y1 * encK;
  x.fillStyle = '#000a'; x.fillRect(0, 0, enc.width, Y0); x.fillRect(0, Y1, enc.width, enc.height - Y1); x.fillRect(0, Y0, X0, Y1 - Y0); x.fillRect(X1, Y0, enc.width - X1, Y1 - Y0);
  x.strokeStyle = '#fff'; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(X0, Y0, X1 - X0, Y1 - Y0); x.setLineDash([]);
  x.fillStyle = '#2F6FEB'; x.strokeStyle = '#fff'; for (const [cx, cy] of [[X0, Y0], [X1, Y0], [X0, Y1], [X1, Y1]]) { x.beginPath(); x.rect(cx - 7, cy - 7, 14, 14); x.fill(); x.stroke(); }
}
function encuadrar(si) {
  if (!Sg.an) return;
  $('simgenc').hidden = !si; $('simgprev').hidden = si; $('simgenc-ok').hidden = !si; $('simgenc-btn').hidden = si; $('simgenc-t').hidden = false;
  if (si) { const S = Sg.an.src; encR = encR || {x0: 0, y0: 0, x1: S.w, y1: S.h}; pintarEnc(); enc.focus(); } else pintarImg();
}
enc.onpointerdown = e => {
  if (!encR) return; e.preventDefault(); capt(enc, e.pointerId);
  const S = Sg.an.src, b = enc.getBoundingClientRect(), f = enc.width / b.width, pt = ev => [((ev.clientX - b.left) * f - encO[0]) / encK, ((ev.clientY - b.top) * f - encO[1]) / encK];
  const [px, py] = pt(e), tol = 16 * f / encK, R = {...encR}, cerca = (a, c) => Math.abs(a - c) < tol;
  const ex = cerca(px, R.x0) ? 'x0' : cerca(px, R.x1) ? 'x1' : null, ey = cerca(py, R.y0) ? 'y0' : cerca(py, R.y1) ? 'y1' : null;
  const dentro = px > R.x0 && px < R.x1 && py > R.y0 && py < R.y1, modo = ex || ey ? 'borde' : dentro ? 'mover' : 'nuevo', cl = (v, m) => Math.min(m, Math.max(0, v));
  const mv = ev => {
    const [qx, qy] = pt(ev);
    if (modo === 'borde') { if (ex) encR[ex] = cl(qx, S.w); if (ey) encR[ey] = cl(qy, S.h); }
    else if (modo === 'mover') { const dx = Math.min(S.w - R.x1, Math.max(-R.x0, qx - px)), dy = Math.min(S.h - R.y1, Math.max(-R.y0, qy - py)); encR = {x0: R.x0 + dx, x1: R.x1 + dx, y0: R.y0 + dy, y1: R.y1 + dy}; }
    else encR = {x0: cl(px, S.w), y0: cl(py, S.h), x1: cl(qx, S.w), y1: cl(qy, S.h)};
    pintarEnc();
  };
  const fin = () => {
    enc.removeEventListener('pointermove', mv); enc.removeEventListener('pointerup', fin); enc.removeEventListener('pointercancel', fin);
    if (encR.x0 > encR.x1) [encR.x0, encR.x1] = [encR.x1, encR.x0]; if (encR.y0 > encR.y1) [encR.y0, encR.y1] = [encR.y1, encR.y0]; pintarEnc();
  };
  enc.addEventListener('pointermove', mv); enc.addEventListener('pointerup', fin); enc.addEventListener('pointercancel', fin);
};
enc.onkeydown = e => {                                   // teclado: flechas mueven el cuadro (Mayús = 10 px), Ctrl o Alt + flechas cambian el tamaño por la esquina de abajo a la derecha
  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); $('simgenc-ok').click(); return; }
  const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!d || !encR) return;
  e.preventDefault(); e.stopPropagation(); const S = Sg.an.src, p = e.shiftKey ? 10 : 1, R = encR, cl = (v, m) => Math.min(m, Math.max(0, v));
  if (e.ctrlKey || e.altKey) { R.x1 = Math.max(R.x0 + 24, cl(R.x1 + d[0] * p, S.w)); R.y1 = Math.max(R.y0 + 24, cl(R.y1 + d[1] * p, S.h)); }
  else {
    const llenoX = R.x0 <= 0 && R.x1 >= S.w, llenoY = R.y0 <= 0 && R.y1 >= S.h;   // con el cuadro del tamaño de la foto no hay a dónde moverlo: la flecha lo encoge desde el borde al que apunta
    if (llenoX && d[0]) { if (d[0] > 0) R.x1 = Math.max(R.x0 + 24, R.x1 - p); else R.x0 = Math.min(R.x1 - 24, R.x0 + p); }
    if (llenoY && d[1]) { if (d[1] > 0) R.y1 = Math.max(R.y0 + 24, R.y1 - p); else R.y0 = Math.min(R.y1 - 24, R.y0 + p); }
    if (!(llenoX && d[0]) && !(llenoY && d[1])) { const dx = Math.min(S.w - R.x1, Math.max(-R.x0, d[0] * p)), dy = Math.min(S.h - R.y1, Math.max(-R.y0, d[1] * p)); R.x0 += dx; R.x1 += dx; R.y0 += dy; R.y1 += dy; }
  }
  pintarEnc();
};
$('simgenc-btn').onclick = () => encuadrar(true);
$('simgenc-ok').onclick = () => {
  try {
    const an = fiEncuadrar(Sg.an, encR); Sg.an = an; $('sthr').value = 50;
    $('serr').textContent = ''; encuadrar(false);
  } catch (e) { $('serr').textContent = e.message || 'No pude encuadrar ese trozo.'; }
};
$('simgbtn').onclick = async () => {
  try {
    await firmaImgCargar();
    const r = await api.openFiles({filtro: 'imagen', multi: false}); if (!r) return;
    if (!r.files || !r.files.length) { $('serr').textContent = (r.errors && r.errors[0] || 'No se pudo usar esa imagen') + '.'; return; }
    $('serr').textContent = ''; $('simgn').textContent = 'Leyendo…';
    const f = r.files[0], an = await fiLeer(f.data);
    Sg.an = an; encR = null; $('simgn').textContent = f.name; $('simgn').title = f.name; $('simgayuda').hidden = true; $('simgctl').hidden = false; encuadrar(false);
    $('sthr').value = 50;
    pintarImg();
  } catch (e) { $('simgn').textContent = ''; $('serr').textContent = e.message || 'No se pudo leer esa imagen.'; }
};
$('sthr').oninput = pintarImg;
document.querySelectorAll('input[name=stinta]').forEach(i => i.onchange = pintarImg);
document.querySelectorAll('input[name=sfondo]').forEach(i => i.onchange = () => { iprev.className = 'sdamero' + (i.value === 'damero' ? '' : ' ' + i.value); });
$('scancel').onclick = () => $('dsign').close();
$('suse').onclick = async () => {
  const T = SG_TIPOS[Sg.tipo]; let url = null;
  if (Sg.modo === 'd') { if (Sg.trazos.length) url = recortarFirma(pad); }
  else if (Sg.modo === 'e') { if ($('stext').value.trim()) url = recortarFirma(prev); }
  else if (Sg.modo === 'f') url = recortarFirma(lienzoFecha());
  else if (Sg.modo === 'i') {
    if (!Sg.an) { $('serr').textContent = 'Elige primero una foto de tu firma.'; return; }
    if (Sg.res) { try { url = fiDataUrl(await fiPng(fiEscalar(Sg.res))); } catch { url = null; } }
  }
  if (!url) { $('serr').textContent = Sg.modo === 'd' ? 'Dibuja en el recuadro.' : Sg.modo === 'e' ? (Sg.tipo === 'iniciales' ? 'Escribe tus iniciales.' : 'Escribe tu nombre.') : Sg.modo === 'i' ? 'No queda nada de la firma con ese ajuste.' : 'No se pudo crear la imagen.'; return; }
  if (Sg.modo === 'e' && (Sg.tipo === 'nombre' || Sg.tipo === 'firma') && $('stext').value.trim()) localStorage.setItem(NOMBRE, $('stext').value.trim());
  if (T.clave && $('ssave').checked) {
    const l = leerFirmas(T.clave).filter(v => v !== url); l.unshift(url);
    try { localStorage.setItem(T.clave, JSON.stringify(l.slice(0, MAXF))); } catch { toast('No se pudo guardar para después: se usa solo esta vez.'); }
  }
  usarImagen(url, Sg.tipo);
};

// ---------- zoom y navegación ----------
let zt, zAncla = null;
function ponerZoom(s, ancla) {
  s = Math.min(4, Math.max(.25, s));
  if (Math.abs(s - scale) < .001) return;
  scale = s; $('zoomv').textContent = Math.round(scale * 100) + '%';
  if (ancla) zAncla = ancla;
  clearTimeout(zt);
  zt = setTimeout(() => { const a = zAncla || anclaActual(); zAncla = null; if (pdf) reescalar(a); }, 70);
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

// ---------- enlaces del PDF ----------
// Los <a> se colocan sobre las anotaciones Link de cada página. Los internos saltan a la página/posición; los externos piden confirmación
// (con la dirección a la vista) y el proceso principal solo deja abrir http, https y mailto.
async function capaEnlaces(c, p, vivo) {
  const pg = c.parentNode; if (!pg) return;
  const lista = (await p.getAnnotations()).filter(a => a.subtype === 'Link' && a.rect && (a.url || a.unsafeUrl || a.dest || a.action));
  if (!vivo() || !pg.isConnected) return;
  pg.querySelector('.lkl')?.remove(); if (!lista.length) return;
  const capa = Object.assign(document.createElement('div'), {className: 'lkl'}), vp = p.getViewport({scale: c._k});
  for (const a of lista) {
    const url = a.unsafeUrl || a.url, ext = !!url, web = ext && /^(https?:|mailto:)/i.test(url);
    if (ext && !web) continue;                          // file:, javascript:… no se ofrecen
    const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect), el = document.createElement('a');
    el.className = 'lk'; el.href = '#'; el.style.cssText = `left:${Math.min(x1, x2)}px;top:${Math.min(y1, y2)}px;width:${Math.abs(x2 - x1)}px;height:${Math.abs(y2 - y1)}px`;
    if (ext) { el.title = url; el.setAttribute('aria-label', 'Enlace a ' + url); el.classList.add('ext'); }
    else { el.title = 'Ir a otra parte del documento'; el.setAttribute('aria-label', 'Enlace interno: ir a otra parte del documento'); }
    el.onclick = ev => { ev.preventDefault(); ext ? abrirExterno(url) : irAEnlace(a); };
    capa.appendChild(el);
  }
  pg.appendChild(capa);
}
function irAEnlace(a) {
  const acc = {NextPage: () => irAPagina(curPage + 1), PrevPage: () => irAPagina(curPage - 1), FirstPage: () => irAPagina(0), LastPage: () => irAPagina(1e9)}[a.action];
  if (acc) return acc();
  if (a.dest) return irADestino(a.dest);
  toast('No sé abrir este tipo de enlace.');
}
async function irADestino(dest) {                     // nombre de destino o matriz [página, tipo, ...]; salta al sitio exacto
  try {
    const d = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    if (!Array.isArray(d)) throw 0;
    const i = d[0] && typeof d[0] === 'object' ? await pdf.getPageIndex(d[0]) : Number.isInteger(d[0]) ? d[0] : -1;
    const pg = $('p' + i); if (!pg) throw 0;
    const tipo = d[1] && d[1].name, y = tipo === 'XYZ' ? d[3] : tipo === 'FitH' || tipo === 'FitBH' ? d[2] : tipo === 'FitR' ? d[5] : null;
    const top = y == null ? 0 : (await pdf.getPage(i + 1)).getViewport({scale: 1}).convertToViewportPoint(0, y)[1] * scale;
    $('viewer').scrollTop = Math.max(0, pg.offsetTop + top - LECTURA);
    actualizarPagina();
  } catch { toast('Ese enlace apunta a un sitio que no está en este documento.'); }
}
function abrirExterno(url) {
  dialogo({titulo: 'Abrir enlace', verbo: 'Abrir en el navegador', ancho: 460, cuerpo: box => {
    const d = campos(box, '<p>Este PDF quiere abrir esta dirección:</p><p class="url"></p><p class="note">Ábrela solo si confías en quien te mandó el documento.</p>');
    d.querySelector('.url').textContent = url;
  }, ok: async () => { const r = await api.openExternal(url); return r && r.error ? r.error : undefined; }});
}

// ---------- marcadores (índice del PDF) ----------
let tabSide = 'pg';
function selTab(t, foco) {
  tabSide = t;
  for (const [id, k] of [['tab-pg', 'pg'], ['tab-mk', 'mk']]) { $(id).setAttribute('aria-selected', k === t); $(id).tabIndex = k === t ? 0 : -1; }
  $('thumbs').hidden = $('pghead').hidden = t !== 'pg'; $('outline').hidden = t !== 'mk';
  $('side').classList.toggle('conmk', t === 'mk');
  if (foco) $(t === 'pg' ? 'tab-pg' : 'tab-mk').focus();
}
$('tab-pg').onclick = () => selTab('pg'); $('tab-mk').onclick = () => selTab('mk');
document.querySelector('.stabs').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') { e.preventDefault(); selTab(e.key === 'ArrowLeft' || e.key === 'Home' ? 'pg' : 'mk', true); } };
function descartarMarcadores() { $('outline').replaceChildren(); }
function vacioMk() {
  const d = document.createElement('div'); d.className = 'mkvacio';
  d.append(Object.assign(document.createElement('b'), {textContent: 'Este PDF no tiene marcadores'}), Object.assign(document.createElement('p'), {textContent: 'Los marcadores son un índice que algunos documentos traen para saltar a un capítulo. Para moverte por este, usa las miniaturas de la pestaña Páginas.'}));
  return d;
}
async function pintarMarcadores(doc) {
  let items = null; try { items = await doc.getOutline(); } catch {}
  if (doc !== pdf) return;
  const box = $('outline'); box.replaceChildren();
  $('tab-mk').classList.toggle('con', !!(items && items.length));
  if (!items || !items.length) { box.appendChild(vacioMk()); if (tabSide === 'mk') selTab('pg'); return; }
  const arbol = (its, nivel) => {
    const ul = document.createElement('ul'); ul.className = 'mk-ul'; if (nivel > 1) ul.setAttribute('role', 'group');
    its.forEach((it, k) => {
      const li = document.createElement('li'), hijos = it.items && it.items.length, abierto = nivel === 1 ? true : (it.count == null || it.count >= 0) && nivel < 3;
      li.setAttribute('role', 'treeitem'); li.tabIndex = -1; li._it = it;
      li.setAttribute('aria-level', nivel); li.setAttribute('aria-setsize', its.length); li.setAttribute('aria-posinset', k + 1);
      const fila = document.createElement('div'); fila.className = 'mk-row'; fila.style.paddingLeft = 6 + (nivel - 1) * 14 + 'px';
      const tg = document.createElement('span'); tg.className = 'tg' + (hijos ? '' : ' vac'); tg.setAttribute('aria-hidden', 'true'); if (hijos) tg.innerHTML = icono('chev');
      const lb = Object.assign(document.createElement('span'), {className: 'lb', textContent: (it.title || '').trim() || '(sin título)'});
      if (it.bold) lb.style.fontWeight = '700'; if (it.italic) lb.style.fontStyle = 'italic';
      fila.append(tg, lb); li.appendChild(fila);
      if (hijos) { li.setAttribute('aria-expanded', abierto); const sub = arbol(it.items, nivel + 1); sub.hidden = !abierto; li.appendChild(sub); }
      fila.onclick = ev => { li.focus(); if (hijos && ev.target.closest('.tg')) alternarMk(li); else irAMarcador(it); };
      ul.appendChild(li);
    });
    return ul;
  };
  const raiz = arbol(items, 1); raiz.setAttribute('role', 'tree'); raiz.setAttribute('aria-label', 'Marcadores del documento'); raiz.firstElementChild.tabIndex = 0;
  box.appendChild(raiz);
}
function alternarMk(li, abrir) {
  const sub = li.querySelector(':scope > ul'); if (!sub) return;
  const a = abrir === undefined ? sub.hidden : abrir; sub.hidden = !a; li.setAttribute('aria-expanded', a);
}
function irAMarcador(it) {
  if (it.dest) irADestino(it.dest);
  else if (it.url && /^(https?:|mailto:)/i.test(it.url)) abrirExterno(it.url);
  else if (it.action) irAEnlace({action: it.action});
  else toast('Este marcador no lleva a ningún sitio.');
}
$('outline').addEventListener('keydown', e => {
  const li = e.target.closest && e.target.closest('li[role=treeitem]'); if (!li) return;
  const vis = [...$('outline').querySelectorAll('li[role=treeitem]')].filter(x => !x.parentElement.closest('ul[hidden]')), k = vis.indexOf(li);
  const ir = x => { if (!x) return; vis.forEach(v => v.tabIndex = -1); x.tabIndex = 0; x.focus(); };
  const hijos = !!li.querySelector(':scope > ul');
  if (e.key === 'ArrowDown') ir(vis[k + 1]);
  else if (e.key === 'ArrowUp') ir(vis[k - 1]);
  else if (e.key === 'Home') ir(vis[0]);
  else if (e.key === 'End') ir(vis[vis.length - 1]);
  else if (e.key === 'ArrowRight') { if (hijos && li.getAttribute('aria-expanded') === 'false') alternarMk(li, true); else if (hijos) ir(li.querySelector('li[role=treeitem]')); }
  else if (e.key === 'ArrowLeft') { if (hijos && li.getAttribute('aria-expanded') === 'true') alternarMk(li, false); else ir(li.parentElement.closest('li[role=treeitem]')); }
  else if (e.key === 'Enter' || e.key === ' ') irAMarcador(li._it);
  else return;
  e.preventDefault(); e.stopPropagation();
});

// ---------- imprimir ----------
// Las páginas se dibujan con pdf.js (con anotaciones y campos tal como están) a 150 o 200 ppp, de una en una, y se guardan como JPEG comprimido
// (no como lienzos) para no llenar la memoria con PDF largos. Cada tamaño de página tiene su @page; luego el proceso principal imprime.
function parseRango(t, n) {                           // "1-3, 5" -> [0, 1, 2, 4]; null si no es válido
  const out = new Set();
  for (const parte of t.split(/[,;]/).map(x => x.trim()).filter(Boolean)) {
    const m = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(parte); if (!m) return null;
    const a = +m[1], b = m[2] ? +m[2] : a; if (a < 1 || b < a || b > n) return null;
    for (let i = a; i <= b; i++) out.add(i - 1);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}
// ---- rangos de páginas (T0) ----
// rangosGrupos(texto, n) -> un grupo de índices (0..n-1) por cada trozo separado por coma; o {error}. rangos() los junta, ordenados y sin repetir.
// Entiende «1-3, 7, 10-», «-4», «pares», «impares» y «última» (con o sin tildes y mayúsculas); «3-última» también.
const sinTildes = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function rangosGrupos(texto, n) {
  const t = sinTildes(texto).replace(/[–—−]/g, '-').trim();
  if (!t) return {error: 'Escribe las páginas, por ejemplo 1-3, 7, 10-.'};
  const pag = v => v === 'ultima' ? n : +v;
  const fuera = v => ({error: v < 1 ? 'La página 0 no existe: empiezan en la 1.' : `La página ${v} no existe: el documento tiene ${n}.`});
  const grupos = [], seq = (a, b) => Array.from({length: b - a + 1}, (_, k) => a - 1 + k);
  for (const parte of t.split(/[,;]/).map(x => x.trim()).filter(Boolean)) {
    if (/^(pares|par|impares|impar)$/.test(parte)) {
      const par = parte[0] === 'p', l = seq(1, n).filter(i => par ? i % 2 === 1 : i % 2 === 0);
      if (!l.length) return {error: `No hay páginas ${par ? 'pares' : 'impares'}: el documento tiene ${n} ${n === 1 ? 'página' : 'páginas'}.`};
      grupos.push(l); continue;
    }
    const m = /^(\d+|ultima)?\s*(-)?\s*(\d+|ultima)?$/.exec(parte);
    if (!m || (!m[1] && !m[3]) || (!m[2] && m[3])) return {error: `No entiendo «${parte}». Usa números, rangos como 3-5, «pares», «impares» o «última».`};
    let a = m[1] ? pag(m[1]) : 1, b = m[2] ? (m[3] ? pag(m[3]) : n) : a;
    for (const v of [a, b]) if (v < 1 || v > n) return fuera(v);
    if (b < a) return {error: `El rango ${a}-${b} está al revés: pon primero la página menor.`};
    grupos.push(seq(a, b));
  }
  return grupos.length ? grupos : {error: 'Escribe las páginas, por ejemplo 1-3, 7, 10-.'};
}
function rangos(texto, n) {
  const g = rangosGrupos(texto, n); if (!Array.isArray(g)) return g;
  return [...new Set(g.flat())].sort((a, b) => a - b);
}
const rangoTexto = idx => {                            // [0,1,2,4] -> «1–3, 5»
  const out = []; let k = 0;
  while (k < idx.length) { let j = k; while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++; out.push(j > k ? `${idx[k] + 1}–${idx[j] + 1}` : `${idx[k] + 1}`); k = j + 1; }
  return out.join(', ');
};
rangos.fallos = (() => {                               // autoprueba (15 casos): console.assert avisa en la consola de desarrollo si algo se rompe
  const j = (t, n) => JSON.stringify(rangos(t, n)), casos = [
    ['1-3, 7, 10-', 12, '[0,1,2,6,9,10,11]'], ['-4', 12, '[0,1,2,3]'], ['pares', 6, '[1,3,5]'], ['impares', 6, '[0,2,4]'], ['última', 12, '[11]'],
    ['ULTIMA', 12, '[11]'], ['Pares', 5, '[1,3]'], ['3, 1, 3, 2', 5, '[0,1,2]'], ['2-4,4-6', 8, '[1,2,3,4,5]'], ['5', 5, '[4]'], ['3-última', 5, '[2,3,4]'],
    ['  1 - 2 ;  4 ', 5, '[0,1,3]'], ['14', 12, '{"error":"La página 14 no existe: el documento tiene 12."}'], ['0', 12, '{"error":"La página 0 no existe: empiezan en la 1."}'],
    ['5-3', 12, '{"error":"El rango 5-3 está al revés: pon primero la página menor."}'], ['pares', 1, '{"error":"No hay páginas pares: el documento tiene 1 página."}'], ['1, pares', 1, '{"error":"No hay páginas pares: el documento tiene 1 página."}'], ['impares', 1, '[0]'], ['', 12, '{"error":"Escribe las páginas, por ejemplo 1-3, 7, 10-."}']
  ];
  const mal = casos.filter(([t, n, ok]) => j(t, n) !== ok).map(c => c[0]);
  console.assert(!mal.length, 'rangos(): fallan estos casos:', mal);
  return mal;
})();
function limpiarImpresion() {
  const pa = $('printarea'); pa.querySelectorAll('img').forEach(im => URL.revokeObjectURL(im.src)); pa.replaceChildren();
  document.getElementById('printstyle')?.remove();
}
async function prepararImpresion(idx, dpi, progreso, abortado) {
  limpiarImpresion();
  const pa = $('printarea'), tam = new Map(), cv = document.createElement('canvas');
  try {
    for (const [k, i] of idx.entries()) {
      if (abortado()) throw aviso('Impresión cancelada.');
      progreso(`Preparando ${k + 1} de ${idx.length}…`);
      const p = await pdf.getPage(i + 1), b = p.getViewport({scale: 1}), s = Math.min(dpi / 72, 6000 / Math.max(b.width, b.height)), vp = p.getViewport({scale: s});
      cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff', annotationMode: pdfjsLib.AnnotationMode.ENABLE}).promise;
      p.cleanup();
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', idx.length > 120 ? .85 : .92)); if (!blob) throw new Error('no se pudo preparar la página ' + (i + 1));
      const clave = `${b.width.toFixed(1)}x${b.height.toFixed(1)}`; if (!tam.has(clave)) tam.set(clave, {n: tam.size, w: b.width, h: b.height});
      const t = tam.get(clave), d = document.createElement('div'), im = new Image(); d.className = 'pp s' + t.n; im.alt = ''; im.src = URL.createObjectURL(blob); d.appendChild(im); pa.appendChild(d);
      if (k % 8 === 7) await new Promise(r => setTimeout(r));   // deja respirar a la interfaz
    }
    cv.width = cv.height = 0;
    await Promise.all([...pa.querySelectorAll('img')].slice(0, 3).map(im => im.decode().catch(() => {})));
    const st = document.createElement('style'); st.id = 'printstyle';
    st.textContent = '@page{margin:0}' + [...tam.values()].map(t => `@page s${t.n}{size:${t.w}pt ${t.h}pt;margin:0}.pp.s${t.n}{page:s${t.n};width:${t.w}pt;height:${t.h}pt}`).join('');
    document.head.appendChild(st);
  } catch (e) { cv.width = cv.height = 0; limpiarImpresion(); throw e; }
}
async function imprimir() {
  if (!pdf) return;
  if (!await aplicarTodo()) return;                   // trazos, campos y firmas pendientes también salen en el papel
  const n = pdf.numPages; let abortar = false;
  dialogo({titulo: 'Imprimir', verbo: 'Imprimir', ancho: 440, cancelar: () => { abortar = true; }, cuerpo: box => {
    campos(box, `<fieldset class="fs"><legend>Páginas</legend>
      <label class="rad"><input type="radio" name="pr" value="all" checked>Todas (${n})</label>
      <label class="rad"><input type="radio" name="pr" value="act">Solo la página ${curPage + 1}</label>
      <label class="rad"><input type="radio" name="pr" value="rng">Rango <input type="text" id="pr-r" placeholder="1-3, 5" aria-label="Rango de páginas, por ejemplo 1-3, 5" autocomplete="off" spellcheck="false"></label></fieldset>
      <label class="fld"><span>Calidad</span><select id="pr-q"><option value="150">Normal (150 ppp)</option><option value="200">Alta (200 ppp, tarda más)</option></select></label>
      <p class="note">Después eliges la impresora y las copias en la ventana del sistema.</p>`);
    $('pr-r').oninput = () => { document.querySelector('input[name=pr][value=rng]').checked = true; };
  }, ok: async () => {
    const m = document.querySelector('input[name=pr]:checked').value;
    const idx = m === 'all' ? [...Array(n).keys()] : m === 'act' ? [curPage] : parseRango($('pr-r').value, n);
    if (!idx) return `Escribe páginas entre 1 y ${n}, por ejemplo 1-3, 5.`;
    abortar = false;
    try { await prepararImpresion(idx, +$('pr-q').value, t => { $('tok').textContent = t; }, () => abortar); }
    catch (e) { return e.userMsg === 'Impresión cancelada.' ? false : 'No se pudo preparar la impresión: ' + e.message; }
    $('tok').textContent = 'Imprimiendo…';
    const r = await api.print(); limpiarImpresion();
    if (r && r.error) return r.error;
    if (r && r.cancelado) return false;
    toast(idx.length === 1 ? 'Página enviada a imprimir' : `${idx.length} páginas enviadas a imprimir`);
  }});
}
$('bprint').onclick = imprimir;

// ---------- buscar (Ctrl+F) ----------
const S = {matches: [], cur: -1};
let bt = 0, tc = {doc: null, p: []};
// Mismo largo que el original (los rectángulos de resalte dependen de las posiciones): quita tildes y/o mayúsculas según las opciones de búsqueda
const fold = (s, o = cfg.busca) => { let r = ''; for (let i = 0; i < s.length; i++) { let c = s[i]; if (o.tildes) c = c.normalize('NFD')[0]; if (!o.caso) c = c.toLowerCase()[0]; r += c; } return r; };
const LETRA = /[\p{L}\p{N}_]/u;

function textoPagina(doc, n) {                        // texto y medidas de cada página, guardados mientras sea el mismo documento
  if (tc.doc !== doc) tc = {doc, p: []};            // clave = el documento de pdf.js: al recargarse se destruye y sus promesas no resolverían
  return tc.p[n] ??= doc.getPage(n).then(async p => { const c = await p.getTextContent(); return {vp: p.getViewport({scale: 1}), items: c.items.filter(it => it.str !== undefined), styles: c.styles}; });   // styles: dice si la letra es vertical
}
const medir = (() => { const x = document.createElement('canvas').getContext('2d'); x.font = '100px Arial, Helvetica, sans-serif'; return str => x.measureText(str).width; })();
function rectas(t, s, e) {                            // rectángulos (a escala 1) de las letras s..e de la página
  const out = []; let st = 0;
  for (const it of t.items) {
    const L = it.str.length, a = Math.max(s, st), b = Math.min(e, st + L), fs = Math.hypot(it.transform[0], it.transform[1]);
    if (L && b > a && fs && (it.cx || t.tapar)) { out.push(cajaReal(t, it, a - st, b - st, fs)); st += L; if (st >= e) break; continue; }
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
// ---------- dónde está de verdad cada letra ----------
// getTextContent solo da el ancho de cada trozo; repartirlo midiendo con otra letra dejaba a la vista parte de lo que se quería ocultar.
// Aquí se rehace la cuenta de pdf.js al dibujar (ancho de cada signo de la fuente, espaciados, escala, TJ, matrices) sobre su lista de operaciones.
// Lo que no se pueda emparejar con seguridad se queda sin medida, y al ocultar se tapa el trozo entero (rectasTapar).
// La lista de operaciones se pide a un segundo documento de pdf.js que no decodifica imágenes (en un escaneo eran gigas):
// nace al medir, se suelta al poco de dejar de usarse (también si se cancela) y al cambiar de documento.
let lector = null;                                   // {de: documento, doc: promesa del segundo, usos, reloj}
function soltarLector() { const m = lector; if (!m) return; lector = null; clearTimeout(m.reloj); m.doc.then(d => d.destroy()).catch(() => {}); }
async function conLector(de, fn) {
  if (lector?.de !== de) {
    soltarLector();
    lector = {de, usos: 0, doc: Promise.resolve(de._de?.slice() || de.getData()).then(data => pdfjsLib.getDocument({data, password: claveLect, isEvalSupported: false, maxImageSize: 1, disableFontFace: true}).promise)};
  }
  const m = lector; clearTimeout(m.reloj); m.usos++;
  try { return await fn(await m.doc); }
  catch (e) { if (m === lector) soltarLector(); throw e; }
  finally { if (!--m.usos && m === lector) m.reloj = setTimeout(soltarLector, 1500); }
}
async function medidas(doc, n, t) {                  // deja en cada trozo it.cx = [[desde, hasta] de cada letra, a lo largo del renglón]
  return t.med ||= (async () => {
    let g = [];
    try {
      await conLector(doc, async d => { const p = await d.getPage(n); g = await glifos(p, await p.getOperatorList({annotationMode: pdfjsLib.AnnotationMode.DISABLE})); p.cleanup(); });
    } catch { t.med = null; }                         // no se pudo: sin medida (se tapa entero) y se vuelve a intentar la próxima vez
    for (const it of t.items) casar(it, g);
  })();
}
async function glifos(page, ol) {                    // todos los signos de la página: {u: texto, a: [x, y] donde empieza, b: donde acaba}, en coordenadas del PDF
  const O = pdfjsLib.OPS, mul = pdfjsLib.Util.transform, en = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], out = [], pila = [], fuentes = new Map();
  let g = {ctm: [1, 0, 0, 1, 0, 0], tm: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lx: 0, ly: 0, ld: 0, tc: 0, tw: 0, th: 1, rise: 0, fs: 0, dir: 1, f: null, modo: 0};
  const fuente = id => fuentes.get(id) || fuentes.set(id, new Promise(ok => { const no = setTimeout(ok, 2000, null); try { page.commonObjs.get(id, f => { clearTimeout(no); ok(f); }); } catch { ok(null); } })).get(id);
  const letra = async (id, tam) => { g.f = await fuente(id); g.fs = Math.abs(tam); g.dir = tam < 0 ? -1 : 1; };
  const mover = (x, y) => { g.x = g.lx += x; g.y = g.ly += y; };
  for (let k = 0; k < ol.fnArray.length; k++) {
    const fn = ol.fnArray[k], a = ol.argsArray[k];
    if (fn === O.save) pila.push({...g});
    else if (fn === O.restore || fn === O.paintFormXObjectEnd) g = pila.pop() || g;
    else if (fn === O.transform) g.ctm = mul(g.ctm, a);
    else if (fn === O.paintFormXObjectBegin) { pila.push({...g}); if (a && a[0]) g.ctm = mul(g.ctm, a[0]); }
    else if (fn === O.setGState) { for (const [c, v] of a[0]) if (c === 'Font') await letra(v[0], v[1]); }
    else if (fn === O.beginText) { g.tm = [1, 0, 0, 1, 0, 0]; g.x = g.y = g.lx = g.ly = 0; }
    else if (fn === O.setFont) await letra(a[0], a[1]);
    else if (fn === O.setTextMatrix) { g.tm = [...a]; g.x = g.y = g.lx = g.ly = 0; }
    else if (fn === O.moveText) mover(a[0], a[1]);
    else if (fn === O.setLeadingMoveText) { g.ld = a[1]; mover(a[0], a[1]); }
    else if (fn === O.setLeading) g.ld = -a[0];
    else if (fn === O.nextLine) mover(0, g.ld);
    else if (fn === O.setCharSpacing) g.tc = a[0];
    else if (fn === O.setWordSpacing) g.tw = a[0];
    else if (fn === O.setHScale) g.th = a[0] / 100;
    else if (fn === O.setTextRise) g.rise = a[0];
    else if (fn === O.setTextRenderingMode) g.modo = a[0];
    else if (fn === O.showText && g.fs) {
      const fm = g.f?.fontMatrix || [.001], vertical = !!(g.f?.vertical || fm[1]), em = fm[0], h = g.th * g.dir, m = mul(g.ctm, g.tm), alLargo = Math.hypot(m[2], m[3]);
      let x = 0;
      for (const c of a[0]) {
        if (typeof c === 'number') { x += (vertical ? 1 : -1) * c * g.fs / 1000; if (vertical) out.extra = (out.extra || 0) + Math.abs(c) * g.fs / 1000 * alLargo; continue; }
        if (!c) continue;
        const w = c.width * g.fs * em;
        if (g.f && !vertical) out.push({u: c.unicode, oculto: g.modo % 4 === 3, a: en(m, g.x + x * h, g.y + g.rise), b: en(m, g.x + (x + w) * h, g.y + g.rise)});
        x += w + ((c.isSpace ? g.tw : 0) + g.tc) * g.dir;
        if (vertical) out.extra = (out.extra || 0) + (Math.abs(g.tc) + (c.isSpace ? Math.abs(g.tw) : 0)) * alLargo;
      }
      g.x += x * h;
    }
  }
  return out;
}
const liso = s => s.normalize('NFKC').replace(/\s+/g, '');
function casar(it, todos) {                           // los signos que caen en este trozo; si dicen exactamente lo mismo, cada letra recibe su sitio
  it.cx = null; it.hueco = null; it.extra = todos.extra || 0;        // lo que los espaciados pueden alargar un texto vertical
  const [a, b, , , ox, oy] = it.transform, largo = Math.hypot(a, b), alto = Math.hypot(it.transform[2], it.transform[3]);
  if (!it.str.trim() || !largo || !alto) return;
  const dx = a / largo, dy = b / largo, mios = [];
  for (const g of todos) {
    const u0 = (g.a[0] - ox) * dx + (g.a[1] - oy) * dy, u1 = (g.b[0] - ox) * dx + (g.b[1] - oy) * dy, v = (g.a[1] - oy) * dx - (g.a[0] - ox) * dy, c = (u0 + u1) / 2;
    if (Math.abs(v) < alto * .3 && c > -alto * .1 && c < it.width + alto * .1) mios.push({s: liso(g.u || ''), oculto: g.oculto, u0: Math.min(u0, u1), u1: Math.max(u0, u1)});
  }
  if (!mios.length) return;
  mios.sort((p, q) => p.u0 - q.u0);
  it.hueco = [Math.min(0, mios[0].u0), Math.max(it.width, ...mios.map(m => m.u1))];       // para tapar el trozo entero, con lo que de verdad ocupa
  let dicho = ''; const de = [];                                                          // de[i] = signo al que pertenece la letra i de «dicho»
  for (const m of mios) { dicho += m.s; for (let i = 0; i < m.s.length; i++) de.push(m); }
  if (dicho !== liso(it.str)) return;
  const cx = []; let i = 0, fin = 0;
  for (const letra of it.str) {
    const n = liso(letra).length, suyos = de.slice(i, i + n); i += n;
    const c = n && suyos.length ? [Math.min(...suyos.map(m => m.u0)), Math.max(...suyos.map(m => m.u1))] : [fin, null];
    for (let k = 0; k < letra.length; k++) cx.push(c);
    if (c[1] !== null) fin = c[1];
  }
  for (let k = cx.length - 1, ini = it.width; k >= 0; k--) { if (cx[k][1] === null) cx[k] = [cx[k][0], Math.max(cx[k][0], ini)]; else ini = cx[k][0]; }   // los espacios llegan hasta la letra siguiente
  // texto invisible (la capa de OCR de un escaneo): lo que se ve es la imagen y las posiciones son aproximadas; cada letra vale por su palabra entera
  if (mios.some(m => m.oculto)) for (const m of it.str.matchAll(/\S+/g)) { const p = cx.slice(m.index, m.index + m[0].length), w = [Math.min(...p.map(c => c[0])), Math.max(...p.map(c => c[1]))]; cx.fill(w, m.index, m.index + m[0].length); }
  it.cx = cx;
}
function cajaReal(t, it, a, b, largo) {              // rectángulo de las letras a..b de un trozo; sin medida (solo al ocultar), el trozo entero
  const vertical = t.styles?.[it.fontName]?.vertical, alto = Math.hypot(it.transform[2], it.transform[3]) || largo;
  let u0, u1, v0 = -.2, v1 = 1;
  if (it.cx && !vertical) { const l = it.cx.slice(a, b); u0 = Math.min(...l.map(c => c[0])); u1 = Math.max(...l.map(c => c[1])); }
  else if (vertical) { u0 = -alto; u1 = alto; v0 = -(Math.max(it.height || it.width, [...it.str].length * alto) + (it.extra || 0)) / alto - .2; }   // pdf.js se queda corto si la fuente no trae medidas verticales
  else { [u0, u1] = it.hueco || [0, it.width]; u0 -= alto * .25; u1 += alto * .25; }
  const m = pdfjsLib.Util.transform(t.vp.transform, it.transform), xs = [], ys = [];
  for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const x = u / largo; xs.push(m[0] * x + m[2] * v + m[4]); ys.push(m[1] * x + m[3] * v + m[5]); }
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, em: alto * t.vp.scale};
}
const rectasTapar = (t, s, e) => rectas({...t, tapar: true}, s, e);       // para ocultar: nunca de menos
function trozo(t, a, b) {                             // texto de las letras a..b de la página; pdf.js parte las líneas en trozos sin espacio: se añade uno donde acaba una línea
  let r = '', st = 0;
  for (const it of t.items) {
    const L = it.str.length, x = Math.max(a, st), y = Math.min(b, st + L);
    if (y > x) r += it.str.slice(x - st, y - st); if (it.hasEOL && st + L >= a && st + L <= b && !/\s$/.test(it.str)) r += ' ';
    st += L; if (st >= b) break;
  }
  return r.replace(/\s+/g, ' ');
}
// el resalte sale al momento con el cálculo aproximado y se ajusta a la letra real después, empezando por la página que se ve
async function afinar(doc, out, my) {
  const porPag = new Map(); for (const m of out) (porPag.get(m.page) || porPag.set(m.page, []).get(m.page)).push(m);
  const orden = [...porPag.keys()].sort((a, b) => Math.abs(a - curPage) - Math.abs(b - curPage));
  try {
    for (const [k, i] of orden.entries()) {
      const t = await textoPagina(doc, i + 1); await medidas(doc, i + 1, t);
      if (my !== bt) return;
      for (const m of porPag.get(i)) m.rects = rectas(t, m.de, m.a);
      if (k === 0 || k === 3 || k === orden.length - 1) pintarResaltes();
    }
  } catch {}                                          // el documento cambió: cargar() repite la búsqueda
}
async function buscar(saltar) {
  const q = $('fq').value, my = ++bt;
  if (!q.trim() || !pdf) { S.matches = []; S.cur = -1; S.sinTexto = false; pintarResaltes(); pintarConteo(); pintarResultados(); return; }
  const doc = pdf, o = {...cfg.busca}, fq = fold(q.trim(), o), out = []; let hayTexto = false;
  try {
    for (let n = 1; n <= doc.numPages && out.length < 5000; n++) {
      const t = await textoPagina(doc, n);
      if (my !== bt) return;
      if (t.items.length) hayTexto = true;
      const orig = t.items.map(it => it.str).join(''), f = fold(orig, o);
      for (let at = f.indexOf(fq); at >= 0 && out.length < 5000; at = f.indexOf(fq, at + fq.length)) {
        const fin = at + fq.length;
        if (o.palabra && ((at > 0 && LETRA.test(orig[at - 1])) || (fin < orig.length && LETRA.test(orig[fin])))) continue;   // solo palabras completas
        const a0 = Math.max(0, at - 34), b0 = Math.min(orig.length, fin + 50);
        out.push({page: n - 1, de: at, a: fin, rects: rectas(t, at, fin), ctx: [(a0 > 0 ? '…' : '') + trozo(t, a0, at), trozo(t, at, fin).trim(), trozo(t, fin, b0) + (b0 < orig.length ? '…' : '')]});
      }
    }
  } catch { return; }                                 // el documento cambió durante la búsqueda: cargar() la repite
  S.matches = out; S.sinTexto = !hayTexto;
  S.cur = !out.length ? -1 : saltar ? Math.max(0, out.findIndex(m => m.page >= curPage)) : Math.min(Math.max(S.cur, 0), out.length - 1);
  pintarResaltes(); pintarConteo(); pintarResultados();
  if (saltar) irAResalte();
  afinar(doc, out, my);
}
// panel con todas las coincidencias: página y un trozo del texto alrededor; pulsar una salta a ella
const MAXRES = 400;
function pintarResultados() {
  const ul = $('fresl'); ul.replaceChildren();
  const n = S.matches.length; $('fresn').textContent = n > MAXRES ? `Se muestran las primeras ${MAXRES} de ${n >= 5000 ? '5000+' : n}. Afina la búsqueda para ver el resto.` : '';
  if ($('fres').hidden) return;
  const fr = document.createDocumentFragment();
  S.matches.slice(0, MAXRES).forEach((m, k) => {
    const li = document.createElement('li'), b = document.createElement('button'), cx = document.createElement('span');
    b.type = 'button'; b.className = 'fr'; b.dataset.k = k; if (k === S.cur) b.setAttribute('aria-current', 'true');
    cx.className = 'cx'; cx.append(m.ctx[0], Object.assign(document.createElement('mark'), {textContent: m.ctx[1]}), m.ctx[2]);
    b.append(Object.assign(document.createElement('span'), {className: 'pn', textContent: 'Pág. ' + (m.page + 1)}), cx);
    b.setAttribute('aria-label', `Página ${m.page + 1}: ${m.ctx.join('')}`);
    b.onclick = () => { S.cur = k; marcarActual(); };
    li.appendChild(b); fr.appendChild(li);
  });
  ul.appendChild(fr);
}
function marcarActual() {
  document.querySelectorAll('.mk.cur').forEach(e => e.classList.remove('cur'));
  document.querySelectorAll(`.mk[data-k="${S.cur}"]`).forEach(e => e.classList.add('cur'));
  document.querySelectorAll('.fr[aria-current]').forEach(e => e.removeAttribute('aria-current'));
  const r = document.querySelector(`.fr[data-k="${S.cur}"]`); if (r) { r.setAttribute('aria-current', 'true'); if (!$('fres').hidden && document.activeElement !== r) r.scrollIntoView({block: 'nearest'}); }
  pintarConteo(); irAResalte();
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
  S.cur = (S.cur + d + n) % n; marcarActual();
}
for (const [id, k] of [['fcase', 'caso'], ['fword', 'palabra'], ['faccent', 'tildes']]) {
  $(id).setAttribute('aria-pressed', !!cfg.busca[k]);
  $(id).onclick = () => { cfg.busca[k] = !cfg.busca[k]; $(id).setAttribute('aria-pressed', cfg.busca[k]); saveCfg(); buscar(true); $('fq').focus(); };
}
$('flist').onclick = () => { const a = $('fres').hidden; $('fres').hidden = !a; $('flist').setAttribute('aria-expanded', a); pintarResultados(); };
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
  bt++; S.matches = []; S.cur = -1; pintarResaltes(); $('fres').hidden = true; $('flist').setAttribute('aria-expanded', 'false'); $('fresl').replaceChildren();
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
  const b = bytes;
  try { const d = await leerPdf(b); if (b !== bytes) return; scripts = leerJS(d); } catch { scripts = []; }
  jsListo = true; sucio = false; pintarJS(); titulo();
}
async function abrirJS() {                       // «Ver JavaScript» (menú Herramientas → Avanzado)
  if (!pdf) return;
  if (tool === 'formulario') setTool(null);
  $('jsp').classList.add('open');
  if (!jsListo) { $('jslist').innerHTML = '<p class="vacio">Leyendo el PDF…</p>'; await cargarJS(); }
  $('bjsx').focus();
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
}
$('bjsx').onclick = () => $('jsp').classList.remove('open');
$('jsadd').onclick = () => {
  if (!jsListo || !scripts) return;
  scripts.push({name: 'script' + (scripts.length + 1), code: '// Se ejecuta al abrir el PDF en Acrobat u otro lector\napp.alert("Hola");'});
  pintarJS(); marcar(); $('jslist').scrollTop = 1e6;
};
$('jsapply').onclick = () => jsListo && scripts && editar(d => ponerJS(d, scripts), 'Scripts aplicados al PDF');
$('jsclear').onclick = () => editar(d => quitarTodoJS(d), 'JavaScript quitado del PDF');

// ---------- herramientas de documento (menú Herramientas) ----------
// Cada acción abre el mismo <dialog> (#dtool) con sus opciones. dialogo({titulo, verbo, cuerpo(box), ok}):
// ok() devuelve undefined/true = cerrar, un texto = mostrar ese error, {info} = mostrar un aviso, false = seguir abierto sin mensaje.
const DT = $('dtool');
let dtOk = null, dtBusy = false, prevTok = 0;
let dtOpener = null;                                  // lo que tenía el foco al abrir el diálogo: al cerrarlo con Esc o Cancelar vuelve a él
let dtAbort = null;                                   // función que interrumpe una acción larga (imprimir); null = no se puede cancelar mientras trabaja
function dialogo({titulo, verbo, cuerpo, ok, peligro, ancho, cancelar}) {
  dtAbort = cancelar || null;
  if (!DT.open) { const a = document.activeElement; dtOpener = a && a !== document.body && !DT.contains(a) ? a : dtOpener; }
  $('ttit').textContent = titulo; $('tok').textContent = verbo; $('tok').classList.toggle('bad', !!peligro);
  DT.style.width = ancho ? ancho + 'px' : '';
  const b = $('tbody'); b.innerHTML = ''; b.className = ''; $('terr').textContent = ''; $('terr').className = '';
  cuerpo(b); dtOk = ok; DT.showModal();
  b.querySelector('input:not([type=radio]):not([type=checkbox]):not([type=range]),select,textarea')?.focus();
}
$('tform').onsubmit = async e => {
  e.preventDefault(); if (dtBusy || !dtOk) return;
  dtBusy = true; const lbl = $('tok').textContent, er = $('terr'); $('tok').disabled = true; $('tcancel').disabled = !dtAbort; er.textContent = ''; er.className = '';
  let r; try { r = await dtOk(); } catch (x) { r = x.userMsg || x.completo ? x.message : 'No se pudo: ' + x.message; }
  dtBusy = false; $('tcancel').disabled = false; $('tok').disabled = false; $('tok').textContent = r && r.verbo || lbl;
  if (r && r.ok) dtOk = r.ok;                          // sigue abierto con otra acción (p. ej. «Listo» al acabar el OCR)
  if (typeof r === 'string') er.textContent = r; else if (r && r.info) { er.textContent = r.info; er.className = 'info'; } else if (r !== false) DT.close();
};
$('tcancel').onclick = () => { if (dtBusy) dtAbort && dtAbort(); else DT.close(); };
DT.addEventListener('cancel', e => { if (dtBusy) { e.preventDefault(); dtAbort && dtAbort(); } });
DT.addEventListener('close', () => {
  if (DT.open) return; dtOk = null; prevTok++; $('tbody').innerHTML = '';
  const o = dtOpener; dtOpener = null;
  if (o && o.isConnected && !o.closest('[hidden]') && (!document.activeElement || document.activeElement === document.body)) setTimeout(() => { if (!document.querySelector('dialog[open]') && (!document.activeElement || document.activeElement === document.body)) try { o.focus({preventScroll: true}); } catch {} });
});   // si ya se abrió otro diálogo, este aviso es del anterior

// ---- tarea (T0): barra «Página X de N» con Cancelar para los trabajos largos ----
// tarea({titulo, total, paso(i, ctl), cancelar, unidad}) llama a paso(0..total-1) de uno en uno; la barra sale si tarda más de 250 ms.
// Cancelar o Esc paran antes del paso siguiente (y llaman a cancelar() por si hay un hilo que terminar). Devuelve {cancelado, hechos, error}.
// Sirve también encima de otro diálogo. Para no dejar nada a medias, cada paso ha de dejar su resultado entero (o nada).
const DTA = $('dtarea');
async function tarea({titulo, total, paso, cancelar, unidad = 'Página'}) {
  let parar = false, fin = false, hechos = 0, error = null;
  const alParar = () => { if (parar) return; parar = true; $('taest').textContent = 'Cancelando…'; try { cancelar && cancelar(); } catch {} };
  $('tatit').textContent = titulo; $('tabar').value = 0; $('taest').textContent = total ? `${unidad} 1 de ${total}` : ''; $('tacan').disabled = false;
  DTA.oncancel = e => { e.preventDefault(); alParar(); }; $('tacan').onclick = alParar;
  const mostrar = setTimeout(() => { if (!fin && !DTA.open) { DTA.showModal(); $('tacan').focus(); } }, 250);
  let t0 = performance.now();
  try {
    for (let i = 0; i < total && !parar; i++) {
      if (DTA.open && !parar) { $('taest').textContent = `${unidad} ${i + 1} de ${total}`; $('tabar').value = Math.round(i / total * 1000); }
      try { await paso(i, {parado: () => parar}); } catch (e) { error = e; break; }
      hechos++;
      if (performance.now() - t0 > 40) { await new Promise(r => setTimeout(r)); t0 = performance.now(); }   // deja respirar a la interfaz (y atender Cancelar)
    }
  } finally { fin = true; clearTimeout(mostrar); if (DTA.open) DTA.close(); }
  return {cancelado: parar, hechos, error};
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const aviso = m => Object.assign(new Error(m), {userMsg: m, completo: true});
const num = (id, a, b, def) => { const t = $(id).value.trim(), v = t === '' ? NaN : +t; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def; };
const mm = p => p * 25.4 / 72, pt = x => x * 72 / 25.4;
const fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024).toLocaleString('es') + ' KB' : (n / 1048576).toLocaleString('es', {maximumFractionDigits: 1}) + ' MB';
const enDoc = async (fn, msg) => (await editar(fn, msg)) ? undefined : (editar.err || 'No se pudo aplicar. Inténtalo otra vez.');
// Texto con Unicode: Helvetica estándar (sin incrustar nada) mientras todo el texto sea WinAnsi; si no, Noto Sans (latín, griego, cirílico…) incrustada solo con los glifos usados.
// fontkit (760 KB) y las fuentes se cargan la primera vez que hacen falta.
const SOPORTA = /^[\t\n\r\u0020-\u007E\u00A0-\u024F\u0259\u02B0-\u036F\u0370-\u03FF\u0400-\u052F\u1E00-\u1EFF\u2010-\u2027\u2030-\u205E\u20A0-\u20BF\u2116\u2122\u2190-\u2193\u2212\u2215\u221E\u2248\u2260\u2264\u2265\u25CF\u2713]*$/;   // lo que trae la fuente Noto incluida
let fkP = null; const fuenteBytes = {};
async function fuenteTexto(d, texto, negrita, noto) {      // noto = true: siempre Noto Sans (el texto invisible del OCR), aunque todo sea WinAnsi
  await cargarPL();
  const t = String(texto ?? '');
  if (!noto && WINANSI.test(t)) return d.embedFont(negrita ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  if (!SOPORTA.test(t)) { const mal = [...new Set([...t].filter(c => !SOPORTA.test(c)))].slice(0, 5).join(' '); throw aviso('Hay caracteres que Mi PDF no sabe escribir en un PDF: ' + mal + '. Usa letras latinas, griegas o cirílicas, números y signos comunes.'); }
  fkP ||= cargarScript('lib/fontkit.umd.min.js').catch(e => { fkP = null; throw e; });
  await fkP; d.registerFontkit(fontkit);
  const nom = negrita ? 'NotoSans-Bold.ttf' : 'NotoSans-Regular.ttf';
  if (!fuenteBytes[nom]) { const r = await api.libBytes(nom); if (!r || !r.data) throw aviso(r && r.error || 'No se pudo cargar la fuente. Reinstala Mi PDF.'); fuenteBytes[nom] = new Uint8Array(r.data); }
  return d.embedFont(fuenteBytes[nom], {subset: true});
}
const textoDeCampo = f => f instanceof PDFTextField ? (f.getText() || '') : (f instanceof PDFDropdown || f instanceof PDFOptionList) ? [...f.getOptions(), ...f.getSelected()].join('\n') : '';
const fuenteDe = (d, f, extra) => fuenteTexto(d, textoDeCampo(f) + (extra || ''));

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
  const srcP = leerPdf(bytes, {updateMetadata: false}); srcP.catch(() => {});
  let t = 0;
  const run = async () => {
    const my = ++prevTok;
    try {
      const idx = getIdx(), i = idx.length ? idx[0] : curPage, src = await srcP, d = await crearPdf();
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

// --- recortar páginas (CropBox) ---
// No borra nada: solo cambia la parte que se ve y se imprime (el contenido recortado sigue dentro del archivo; para quitarlo de verdad, «Ocultar información»).
// Los márgenes se miden desde los bordes tal como se VEN (con el giro de la página) y se pasan al lado que les toca en el PDF.
function recortarPagina(pg, m) {                      // m = márgenes en pt: {t, b, l, r}; null = volver al tamaño original
  const mb = pg.getMediaBox();
  if (!m) { pg.setCropBox(mb.x, mb.y, mb.width, mb.height); return true; }
  const c = pg.getCropBox(), rot = ((pg.getRotation().angle % 360) + 360) % 360;
  const s = rot === 0 ? {L: m.l, R: m.r, B: m.b, T: m.t} : rot === 90 ? {B: m.l, T: m.r, L: m.t, R: m.b} : rot === 180 ? {R: m.l, L: m.r, T: m.b, B: m.t} : {T: m.l, B: m.r, R: m.t, L: m.b};
  const w = c.width - s.L - s.R, h = c.height - s.B - s.T;
  if (w < 10 || h < 10) return false;                 // quedaría una página sin nada
  pg.setCropBox(c.x + s.L, c.y + s.B, w, h); return true;
}
function recortar() {
  if (!pdf) return;
  let getIdx = () => [], k = 1, W = 1, H = 1;       // k = píxeles de la vista previa por punto
  const M = {t: 0, b: 0, l: 0, r: 0};                 // márgenes en pt, de la vista
  let porPag = null;                                  // márgenes detectados página por página (modo «cada página la suya»); null = vale M para todas
  const ids = ['t', 'b', 'l', 'r'], inp = x => $('cr-' + x);
  const ponCaja = (forzar) => {
    const el = $('cr-box'); if (!el) return;
    el.style.cssText = `left:${M.l * k}px;top:${M.t * k}px;right:${M.r * k}px;bottom:${M.b * k}px`;
    for (const x of ids) if (forzar || document.activeElement !== inp(x)) inp(x).value = (mm(M[x])).toFixed(1).replace(/\.0$/, '');
  };
  dialogo({titulo: 'Recortar páginas', verbo: 'Recortar', ancho: 760, cuerpo: box => {
    box.classList.add('cols'); box.style.gridTemplateColumns = 'minmax(0,1fr) 300px';
    const izq = campos(box, `<p>Arrastra sobre la página para elegir lo que se queda, o escribe los márgenes que quieres quitar.</p>
      <div class="two"><label class="fld"><span>Arriba (mm)</span><input type="number" id="cr-t" min="0" step="any"></label><label class="fld"><span>Abajo (mm)</span><input type="number" id="cr-b" min="0" step="any"></label></div>
      <div class="two"><label class="fld"><span>Izquierda (mm)</span><input type="number" id="cr-l" min="0" step="any"></label><label class="fld"><span>Derecha (mm)</span><input type="number" id="cr-r" min="0" step="any"></label></div>
      <div class="srow" style="padding:0"><button class="btn" id="cr-auto" type="button"><i data-i="scan"></i>Detectar márgenes</button><span class="note" id="cr-autoc" aria-live="polite"></span></div>
      <label class="fld" id="cr-modof"${pdf.numPages > 1 ? '' : ' hidden'}><span>Al detectar en varias páginas</span><select id="cr-modo"><option value="union">La misma caja para todas (la unión)</option><option value="cada">Cada página la suya</option></select></label>
      <label class="rad"><input type="checkbox" id="cr-q"> Quitar el recorte (volver al tamaño original)</label>
      <p class="note">El contenido recortado no se borra: solo deja de verse. Los márgenes se aplican igual a cada página elegida.</p>`);
    getIdx = ambito(izq, {actual: true});
    const w = document.createElement('div'); w.className = 'crw'; w.innerHTML = '<div class="crp" id="cr-p"><canvas id="cr-c" aria-label="Vista de la página para elegir el recorte"></canvas><div id="cr-box"></div></div><small id="cr-cap" aria-live="polite"></small>';
    box.appendChild(w);
    (async () => {
      const p = await pdf.getPage(curPage + 1), b = p.getViewport({scale: 1}); W = b.width; H = b.height;
      const mw = 290, mh = 380; k = Math.min(mw / W, mh / H); const vp = p.getViewport({scale: k}), c = $('cr-c'); if (!c) return;
      c.width = Math.ceil(vp.width * devicePixelRatio); c.height = Math.ceil(vp.height * devicePixelRatio); c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
      await p.render({canvasContext: c.getContext('2d'), viewport: p.getViewport({scale: k * devicePixelRatio}), background: '#fff'}).promise; p.cleanup();
      $('cr-cap').textContent = `Página ${curPage + 1}`; ponCaja(true);
    })().catch(() => {});
    for (const x of ids) inp(x).oninput = () => { const v = Math.max(0, pt(+inp(x).value || 0)); M[x] = v; porPag = null; ponCaja(); };
    $('cr-auto').onclick = async () => {                // mide la tinta de cada página a 50 ppp (marcas.js) y deja 3 mm de holgura
      const b = $('cr-auto'), idx = getIdx(), cap = $('cr-autoc'); b.disabled = true;
      try {
        await marcasCargar(); const res = new Map();
        for (let k = 0; k < idx.length; k++) { cap.textContent = idx.length > 1 ? `Midiendo ${k + 1} de ${idx.length}…` : 'Midiendo…'; const m = await mkDetectarMargenes(idx[k], 3); if (m) res.set(idx[k], m); await new Promise(r => setTimeout(r)); }
        if (!res.size) { cap.textContent = 'Las páginas están en blanco: no hay nada que detectar.'; return; }
        const l = [...res.values()], uni = {t: Math.min(...l.map(m => m.t)), b: Math.min(...l.map(m => m.b)), l: Math.min(...l.map(m => m.l)), r: Math.min(...l.map(m => m.r))};
        Object.assign(M, uni); porPag = idx.length > 1 && $('cr-modo').value === 'cada' ? res : null; $('cr-q').checked = false; ponCaja(true);
        cap.textContent = res.size < idx.length ? `Listo (${idx.length - res.size} en blanco, sin cambios).` : 'Listo. Puedes ajustar los márgenes a mano.';
      } catch (e) { cap.textContent = 'No se pudo medir: ' + (e.message || e); } finally { b.disabled = false; }
    };
    $('cr-p').onpointerdown = e => {                  // arrastrar = el rectángulo que se queda
      if (e.button) return; e.preventDefault();
      const r = $('cr-c').getBoundingClientRect(), pos = ev => ({x: Math.min(W, Math.max(0, (ev.clientX - r.left) / k)), y: Math.min(H, Math.max(0, (ev.clientY - r.top) / k))}), a = pos(e);
      $('cr-p').setPointerCapture(e.pointerId);
      const mover = ev => { const q = pos(ev); porPag = null; M.l = Math.min(a.x, q.x); M.r = W - Math.max(a.x, q.x); M.t = Math.min(a.y, q.y); M.b = H - Math.max(a.y, q.y); ponCaja(); };
      const fin = () => { $('cr-p').removeEventListener('pointermove', mover); $('cr-p').removeEventListener('pointerup', fin); $('cr-p').removeEventListener('pointercancel', fin); };
      $('cr-p').addEventListener('pointermove', mover); $('cr-p').addEventListener('pointerup', fin); $('cr-p').addEventListener('pointercancel', fin);
    };
  }, ok: () => {
    const idx = getIdx(), quitar = $('cr-q').checked;
    if (!quitar && !ids.some(x => M[x] > .5)) return 'Arrastra sobre la página o escribe algún margen para recortar.';
    if (!quitar && (M.l + M.r > W - 10 || M.t + M.b > H - 10)) return 'Con esos márgenes no quedaría página. Reduce alguno.';
    return enDoc(d => {
      let mal = 0;
      for (const i of idx) if (!recortarPagina(d.getPage(i), quitar ? null : (porPag && porPag.get(i)) || M)) mal++;
      if (mal === idx.length) throw aviso('Con esos márgenes no queda nada de la página. Reduce alguno.');
    }, quitar ? 'Recorte quitado' : idx.length === 1 ? 'Página recortada' : `${idx.length} páginas recortadas`);
  }});
}

// --- ajustar páginas a A4 o Carta ---
// Reescala el contenido (y las anotaciones y campos) para que quepa en el papel, centrado y sin deformarlo. Si la página es apaisada, el papel también.
function ajustarPagina(d, pg, tam) {
  const c = pg.getCropBox(), rot = ((pg.getRotation().angle % 360) + 360) % 360, gira = rot % 180 !== 0;
  let [tw, th] = PAGINAS[tam]; const apaisada = gira ? c.height > c.width : c.width > c.height;
  if (apaisada) [tw, th] = [th, tw];                  // tamaño tal como se ve
  const [Tu, Hu] = gira ? [th, tw] : [tw, th];        // el mismo, en el espacio sin girar del PDF
  const s = Math.min(Tu / c.width, Hu / c.height), tx = (Tu - c.width * s) / 2 - c.x * s, ty = (Hu - c.height * s) / 2 - c.y * s;
  pg.node.normalize();
  const ctx = d.context, pre = ctx.register(ctx.stream(`q ${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${tx.toFixed(4)} ${ty.toFixed(4)} cm`)), post = ctx.register(ctx.stream('Q'));
  pg.node.wrapContentStreams(pre, post);
  const par = (arr, fn) => { for (let i = 0; i + 1 < arr.size(); i += 2) { const x = arr.lookup(i, PDFNumber).asNumber(), y = arr.lookup(i + 1, PDFNumber).asNumber(); arr.set(i, PDFNumber.of(x * s + tx)); arr.set(i + 1, PDFNumber.of(y * s + ty)); } };
  const an = pg.node.Annots();
  if (an) for (let i = 0; i < an.size(); i++) {
    const a = an.lookup(i, PDFDict); if (!a) continue;
    for (const k of ['Rect', 'QuadPoints', 'Vertices', 'L', 'CL']) { const v = a.lookupMaybe(N(k), PDFArray); if (v) par(v); }
    const ink = a.lookupMaybe(N('InkList'), PDFArray); if (ink) for (let j = 0; j < ink.size(); j++) { const l = ink.lookupMaybe(j, PDFArray); if (l) par(l); }
  }
  pg.setMediaBox(0, 0, Tu, Hu); pg.setCropBox(0, 0, Tu, Hu);
  for (const k of ['TrimBox', 'BleedBox', 'ArtBox']) pg.node.delete(N(k));
}
function ajustarAPapel() {
  if (!pdf) return;
  let refresca = () => {}, getIdx = () => [];
  const dibujar = async (d, idx) => { const t = $('aj-t').value; for (const i of idx) ajustarPagina(d, d.getPage(i), t); };
  dialogo({titulo: 'Ajustar a A4 o Carta', verbo: 'Ajustar páginas', ancho: 700, cuerpo: box => {
    box.classList.add('cols');
    const f = campos(box, `<p>Cambia el tamaño del papel y reduce o amplía el contenido para que quepa, sin deformarlo y centrado. Las páginas apaisadas siguen apaisadas.</p>
      <label class="fld"><span>Tamaño de papel</span><select id="aj-t"><option value="a4">A4 (210 × 297 mm)</option><option value="carta">Carta (216 × 279 mm)</option></select></label>`);
    getIdx = ambito(f, {actual: true, cambio: () => refresca()});
    refresca = previa(box, () => getIdx(), dibujar);
    f.addEventListener('input', () => refresca());
  }, ok: () => enDoc(async d => { const idx = getIdx(), t = $('aj-t').value; for (const i of idx) ajustarPagina(d, d.getPage(i), t); }, 'Páginas ajustadas')});
}

// --- 1 y 2. marca de agua y números de página: viven en marcas.js (se carga al usarlos) ---
let mkP = null;
const marcasCargar = () => mkP ||= cargarPL().then(() => cargarScript('marcas.js')).catch(e => { mkP = null; throw e; });
const marcasHerr = nombre => hacer(async () => { await marcasCargar(); const e = await globalThis[nombre](); if (typeof e === 'string') toast(e); });
const marcaAgua = marcasHerr('marcaAguaUI'), numeros = marcasHerr('numerosUI'), quitarMarcasMarca = marcasHerr('quitarMarcasMiPdf');

// --- 3. propiedades del documento ---
function ponerInfo(d, k, v) { const info = d.getInfoDict(); if (v) info.set(N(k), PDFHexString.fromText(v)); else info.delete(N(k)); }
async function propiedades() {
  if (!pdf) return;
  let src;
  try { src = await leerPdf(bytes, {updateMetadata: false}); } catch (e) { return toast(e.userMsg || 'No se pudieron leer las propiedades: ' + e.message); }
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

// --- 4 y 5. imágenes a PDF y PDF a imágenes: viven en imagenes.js (se carga al usarlas) ---
const PAGINAS = {a4: [595.28, 841.89], carta: [612, 792]};
let imgP = null;
const imgCargar = () => imgP ||= cargarPL().then(() => cargarScript('imagenes.js')).catch(e => { imgP = null; throw e; });
const imagenesAPdf = anadir => hacer(async () => { if (anadir && !pdf) return; await imgCargar(); if (anadir && !await aplicarTodo()) return; imgsAPdf(anadir); });
const exportarPng = hacer(async () => { if (!pdf) return; await imgCargar(); if (!await aplicarTodo()) return; pdfAImagenes(); });

// --- 6. formularios: rellenar sobre la página (como Acrobat Reader) y editar campos ---
// Los controles son HTML propio colocado con el rect de cada widget (page.getAnnotations()), no la AnnotationLayer de pdf.js:
// esa capa necesita el CSS y los servicios de pdf_viewer (enlaces, descargas, almacén de anotaciones), pinta su propio estado y no sirve para el editor.
// Con controles propios hay UNA fuente de verdad para el valor (fv) y las mismas cajas sirven para rellenar y para mover/redimensionar.
// En modo rellenar el lienzo se dibuja con annotationMode ENABLE_FORMS (sin widgets): los controles HTML ocupan su sitio.
// Los valores escritos viven en fv hasta que aplicarTodo() los escribe con pdf-lib (antes de otra edición, al guardar o al cerrar).
const WINANSI = /^[\n\r\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;      // lo que admite Helvetica estándar
const TIPOS = {
  texto: {n: 'Texto', c: 'Texto', ic: 'ftext', w: 160, h: 22}, multi: {n: 'Texto de varias líneas', c: 'Varias líneas', ic: 'fmulti', w: 200, h: 70},
  casilla: {n: 'Casilla', c: 'Casilla', ic: 'fcheck', w: 16, h: 16}, radio: {n: 'Botón de opción', c: 'Opciones', ic: 'fradio', w: 16, h: 16},
  desplegable: {n: 'Desplegable', c: 'Desplegable', ic: 'fdrop', w: 140, h: 22}, lista: {n: 'Lista', c: 'Lista', ic: 'flist', w: 140, h: 64},
  fecha: {n: 'Fecha', c: 'Fecha', ic: 'calendar', w: 100, h: 22}, firma: {n: 'Firma', c: 'Firma', ic: 'sign', w: 180, h: 50}, boton: {n: 'Botón', c: 'Botón', ic: 'rect', w: 80, h: 24}
};
const PALETA_F = ['texto', 'multi', 'casilla', 'radio', 'desplegable', 'lista', 'fecha', 'firma'];
const nodo = (tag, p = {}, ...kids) => { const e = document.createElement(tag), {dp, ...r} = p; Object.assign(e, r); if (dp) e.dataset.p = dp; e.append(...kids); return e; };
const tipoDe = a => {
  if (a.fieldType === 'Tx') return a.multiLine ? 'multi' : /dd\/mm\/aaaa/i.test(a.alternativeText || '') ? 'fecha' : 'texto';
  if (a.fieldType === 'Btn') return a.checkBox ? 'casilla' : a.radioButton ? 'radio' : 'boton';
  if (a.fieldType === 'Ch') return a.combo ? 'desplegable' : 'lista';
  return a.fieldType === 'Sig' ? 'firma' : null;
};
const hexDe = c => c && c.length >= 3 ? '#' + [...c].slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('') : null;
const rgbDe = hx => [1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16));
const esVacio = v => v === false || v == null || v === '' || (Array.isArray(v) && !v.length);
const valor = n => fv.has(n) ? fv.get(n) : fini.get(n);
const mismoValor = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const modoForms = () => formN > 0 && tool !== 'formulario';          // true = el lienzo no dibuja los campos (los pone HTML)

// ----- valores escritos -----
function valorIni(a) {
  const t = tipoDe(a), v = a.fieldValue;
  if (t === 'casilla' || t === 'radio') { const e = fbsel.get(a.fieldName); return e != null ? e : v && v !== 'Off' ? '/' + v : ''; }   // estado elegido ('/Casado') o '' = ninguno
  if (t === 'lista') return [].concat(v ?? []).map(String).filter(Boolean);
  if (t === 'desplegable') return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
  return Array.isArray(v) ? v.join('\n') : String(v ?? '');
}
function ponerValor(n, v) {
  mismoValor(v, fini.get(n)) ? fv.delete(n) : fv.set(n, v);
  titulo(); pintarSel();
}
function recordar(n, antes) { fvPila.push({n, antes}); if (fvPila.length > 200) fvPila.shift(); pintarSel(); }
function sincro(n, salvo) { for (const c of fctl.get(n) || []) if (c.el !== salvo) c.poner(valor(n)); }
function deshacerValor() {
  const u = fvPila.pop(); if (!u) return false;
  ponerValor(u.n, u.antes); sincro(u.n); toast('Último campo restaurado'); return true;
}
let winAvisado = false;
function avisoWin() { if (winAvisado) return; winAvisado = true; toast('Ese carácter no se puede guardar en el PDF. Usa letras latinas, griegas o cirílicas, números y signos comunes.'); }

// ----- geometría -----
function rectVista(a, vp1) { const [x1, y1, x2, y2] = vp1.convertToViewportRectangle(a.rect); return {l: Math.min(x1, x2), t: Math.min(y1, y2), r: Math.max(x1, x2), b: Math.max(y1, y2)}; }
function rectPdf(vp1, r) { const [x1, y1] = vp1.convertToPdfPoint(r.l, r.t), [x2, y2] = vp1.convertToPdfPoint(r.r, r.b); return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]; }

// ----- lectura de los widgets del documento cargado -----
async function formInfo(doc) {
  try {
    const f = await doc.getFieldObjects(); if (!f) return {n: 0, js: false};
    const todos = Object.values(f).flat();
    return {n: Object.values(f).filter(g => g.some(x => ['text', 'checkbox', 'radiobutton', 'combobox', 'listbox', 'signature'].includes(x.type) && !x.hidden)).length,   // campos (no widgets) con algún widget visible
      js: todos.some(x => x.actions && ['Calculate', 'Format', 'Keystroke', 'Validate'].some(k => x.actions[k] && x.actions[k].length))};
  } catch { return {n: 0, js: false}; }
}
async function cargarWidgets(doc, my) {
  const pgs = [...$('viewer').children], campos = new Map(), ini = new Map(), grp = new Map();
  if (formN || tool === 'formulario') {
    for (let i = 0; i < pgs.length; i++) {
      const p = await doc.getPage(i + 1), an = (await p.getAnnotations()).filter(a => a.subtype === 'Widget' && tipoDe(a));
      if (doc !== pdf || my !== seq) return;
      pgs[i]._w = an; pgs[i]._vp1 = p.getViewport({scale: 1});
      for (const a of an) {
        campos.set(a.id, {a, i}); grp.set(a.fieldName, (grp.get(a.fieldName) || 0) + 1);
      }
    }
  } else pgs.forEach(pg => { pg._w = []; });
  fcampos = campos; fgrp = grp;
  await leerForm(doc, my); if (doc !== pdf || my !== seq) return;           // antes de los valores iniciales: el estado de casillas y radios sale de aquí
  for (const {a} of campos.values()) {
    const v = valorIni(a);
    if (!ini.has(a.fieldName) || (!esVacio(v) && esVacio(ini.get(a.fieldName)))) ini.set(a.fieldName, v);
  }
  fini = ini;
  for (const [n, v] of [...fv]) if (!ini.has(n) || mismoValor(v, ini.get(n))) fv.delete(n);        // un campo que ya no existe, o un valor que ya es el del PDF
  if (fSelPend) {
    const m = [...campos].filter(([, v]) => v.a.fieldName === fSelPend).pop(); fSelPend = null;
    if (m) { fSel = m[0]; fFocoPend = true; }
  }
  if (fSel && !campos.has(fSel)) fSel = null;
  repintarForm(); pintarProps(); pintarFormBar();
}
function repintarForm() {
  fctl = new Map();
  for (const pg of $('viewer').children) pintarFormPag(pg);
  resaltarSel();
  if (fFocoPend && fSel) { fFocoPend = false; cajaDe(fSel)?.focus({preventScroll: true}); }
}
const btnInfo = a => fbtn.get(a.id) || {on: '/' + (a.checkBox ? a.exportValue : a.buttonValue), lab: String((a.checkBox ? a.exportValue : a.buttonValue) ?? '')};   // sin lectura de pdf-lib: lo que dice pdf.js
const btnLab = a => btnInfo(a).lab;
function etqEstado(n) {                                                      // PDFName -> texto legible: UTF-8 si lo es, si no latin1 (los PDF antiguos escriben los bytes sueltos)
  const b = [...n.asString().slice(1).matchAll(/#([0-9A-Fa-f]{2})|([^#])/g)].map(m => m[1] ? parseInt(m[1], 16) : m[2].charCodeAt(0));
  try { return new TextDecoder('utf-8', {fatal: true}).decode(new Uint8Array(b)); } catch { return String.fromCharCode(...b); }
}
async function leerForm(doc, my) {                                          // lo que pdf.js no da fiable: estado de casillas y radios (con los PDFName crudos, la misma fuente con la que se escribe) y, en el editor, el tamaño de letra real
  fbtn = new Map(); fbsel = new Map(); fextra = new Map(); fdup = new Set();
  const hayBtn = [...fcampos.values()].some(v => { const t = tipoDe(v.a); return t === 'casilla' || t === 'radio'; }), edit = tool === 'formulario';
  if (!fcampos.size || (!hayBtn && !edit)) return;
  try {
    const d = await leerPdf(bytes, {updateMetadata: false});
    for (const f of d.getForm().getFields()) {
      const ws = f.acroField.getWidgets(), ref = w => { const r = d.context.getObjectRef(w.dict); return r && r.objectNumber + 'R' + (r.generationNumber || ''); };
      if (f instanceof PDFCheckBox || f instanceof PDFRadioGroup) {
        const chk = f instanceof PDFCheckBox, ons = ws.map((w, i) => onDeW(w, i, chk)); let labs = []; try { labs = chk ? [] : f.getOptions(); } catch {}
        const V = f.acroField.getValue().asString(); let sel = ons.some(o => o.asString() === V) ? V : '';
        if (!sel) { const k = ws.findIndex((w, i) => { const as = w.getAppearanceState(); return as && as.asString() !== '/Off' && as.asString() === ons[i].asString(); }); if (k >= 0) sel = ons[k].asString(); }
        fbsel.set(f.getName(), sel); if (new Set(ons.map(o => o.asString())).size < ons.length) fdup.add(f.getName());
        ws.forEach((w, i) => { const id = ref(w); if (id) fbtn.set(id, {on: ons[i].asString(), lab: labs[i] != null ? labs[i] : etqEstado(ons[i])}); });
      }
      if (edit) { const fs = fsActual(f) || 0; for (const w of ws) { const id = ref(w); if (id) fextra.set(id, {fs}); } }
    }
  } catch {}
}
const fsReal = a => fextra.get(a.id)?.fs || 0;
const cajaDe = id => [...document.querySelectorAll('.fb')].find(b => b.dataset.id === id);
function pintarFormPag(pg) {
  pg.querySelector('.fl')?.remove();
  const ws = pg._w; if (!ws || !ws.length) return;
  const k = pg._ov._k, vp1 = pg._vp1, edit = tool === 'formulario', capa = nodo('div', {className: 'fl'});
  for (const a of ws) {
    if (!edit && (a.hidden || (a.annotationFlags & 34))) continue;        // Hidden (2) y NoView (32)
    const r = rectVista(a, vp1), g = {l: r.l * k, t: r.t * k, w: (r.r - r.l) * k, h: (r.b - r.t) * k};
    const el = edit ? cajaEdicion(a, g) : ctlRelleno(a, g, k);
    if (el) capa.appendChild(el);
  }
  pg.appendChild(capa);
}

// ----- modo rellenar: un control por widget -----
function ctlRelleno(a, g, k) {
  const t = tipoDe(a), n = a.fieldName, ro = !!a.readOnly, cb = t === 'casilla' || t === 'radio';
  if (t === 'boton') return null;
  let el, poner;
  const dap = a.defaultAppearanceData || {}, fsz = dap.fontSize > 0 ? dap.fontSize : t === 'multi' ? 11 : Math.min(13, Math.max(6, g.h / k * .6));
  if (t === 'firma') {
    el = nodo('div', {className: 'fc sg', textContent: 'Firma'}); el.setAttribute('aria-hidden', 'true');
  } else if (t === 'texto' || t === 'multi' || t === 'fecha') {
    el = nodo(t === 'multi' ? 'textarea' : 'input', {className: 'fc'}); if (t !== 'multi') el.type = a.password ? 'password' : 'text';
    el.spellcheck = false; if (a.maxLen) el.maxLength = a.maxLen; if (t === 'fecha') el.placeholder = 'dd/mm/aaaa';
    el.style.textAlign = ['left', 'center', 'right'][a.textAlignment] || 'left';
    poner = v => { el.value = v ?? ''; el.classList.toggle('vacio', esVacio(v)); el.classList.toggle('mal', !SOPORTA.test(el.value)); };
    el.onfocus = () => { el._antes = valor(n); };
    el.oninput = () => {
      const mal = !SOPORTA.test(el.value); el.classList.toggle('mal', mal); el.setAttribute('aria-invalid', mal); if (mal) avisoWin();
      el.classList.toggle('vacio', !el.value); ponerValor(n, el.value); sincro(n, el);
    };
    el.onchange = () => { if (!mismoValor(el._antes, valor(n))) { recordar(n, el._antes); el._antes = valor(n); } };
  } else if (t === 'casilla') {
    const on = btnInfo(a).on;                                               // el valor es el estado marcado ('/Casado'): dos casillas con el mismo nombre y distinto valor no se marcan a la vez
    el = nodo('input', {className: 'fc cb', type: 'checkbox'});
    poner = v => { el.checked = v === on; el.classList.toggle('vacio', !el.checked); };
    el.onchange = () => { const antes = valor(n); ponerValor(n, el.checked ? on : ''); recordar(n, antes); sincro(n, el); el.classList.toggle('vacio', !el.checked); };
  } else if (t === 'radio') {
    const on = btnInfo(a).on;
    el = nodo('input', {className: 'fc rd', type: 'radio', name: 'r:' + n + (fdup.has(n) ? ':' + a.id : ''), value: on});   // estados repetidos (RadiosInUnison): sin grupo nativo, o solo uno se vería marcado
    poner = v => { el.checked = v === on; el.classList.toggle('vacio', !v); };
    el.onchange = () => { if (!el.checked) return; const antes = valor(n); ponerValor(n, on); recordar(n, antes); sincro(n, el); };
  } else {                                                                  // desplegable o lista
    const multi = !!a.multiSelect; el = nodo('select', {className: 'fc', multiple: multi});
    if (t === 'lista') el.size = Math.max(2, Math.floor(g.h / (fsz * k * 1.45)));
    else if (!(a.options || []).some(o => o.exportValue === '')) el.appendChild(new Option('', ''));
    for (const o of a.options || []) el.appendChild(new Option(o.displayValue ?? o.exportValue, o.exportValue));
    poner = v => {
      const arr = [].concat(v ?? []).map(String); el.selectedIndex = -1;
      for (const op of el.options) op.selected = arr.includes(op.value);
      if (t === 'desplegable' && !arr.length) el.selectedIndex = 0;
      el.classList.toggle('vacio', esVacio(v));
    };
    el.onchange = () => {
      const antes = valor(n), v = t === 'lista' ? [...el.selectedOptions].map(o => o.value) : el.value;
      ponerValor(n, v); recordar(n, antes); sincro(n, el); el.classList.toggle('vacio', esVacio(v));
    };
  }
  Object.assign(el.style, {left: g.l + 'px', top: g.t + 'px', width: g.w + 'px', height: g.h + 'px'});
  el.autocomplete = 'off';
  if (t !== 'firma') {
    const bc = hexDe(a.borderColor), bw = a.borderStyle?.width ?? 1;
    el.style.border = bc && bw > 0 ? `${Math.max(1, bw * k)}px solid ${bc}` : cb ? '1px solid #7a8394' : '0';
    el.style.setProperty('--bg', hexDe(a.backgroundColor) || (cb ? '#fff' : 'transparent'));
    el.style.fontSize = fsz * k + 'px'; if (dap.fontColor) el.style.color = hexDe(dap.fontColor);
    el.setAttribute('aria-label', (a.alternativeText || n) + (cb && fgrp.get(n) > 1 ? ': ' + btnLab(a) : ''));
    if (a.required) el.setAttribute('aria-required', 'true');
    if (ro) { el.disabled = true; el.classList.add('ro'); }
    (fctl.get(n) ?? fctl.set(n, []).get(n)).push({el, poner}); poner(valor(n));
  }
  return el;
}

// ----- editor: cajas seleccionables -----
const esOculto = a => !!(a.hidden || (a.annotationFlags & 34));
const nombreCaja = a => a.fieldName + ((tipoDe(a) === 'radio' || tipoDe(a) === 'casilla') && fgrp.get(a.fieldName) > 1 ? ' · ' + btnLab(a) : '');   // cada botón de un grupo con su valor
function cajaEdicion(a, g) {
  const t = tipoDe(a), oc = esOculto(a), b = nodo('div', {className: 'fb t-' + t + (oc ? ' oc' : ''), tabIndex: 0});
  b.dataset.id = a.id; b.setAttribute('role', 'button');
  b.setAttribute('aria-label', `Campo ${nombreCaja(a)}, ${TIPOS[t].n}${oc ? ', oculto' : ''}. Flechas para mover, Supr para borrar, Ctrl+D para duplicar`);
  Object.assign(b.style, {left: g.l + 'px', top: g.t + 'px', width: g.w + 'px', height: g.h + 'px'});
  b.appendChild(nodo('span', {className: 'fbl', textContent: nombreCaja(a) + (oc ? ' (oculto)' : '')}));
  b.onpointerdown = e => arrastrarCaja(b, a, e, '');
  b.onfocus = () => seleccionarCampo(a.id);
  b.onkeydown = e => teclasCampo(a, e);
  return b;
}
function seleccionarCampo(id, foco) {
  if (fpend && fpend.id !== id) soltarMov();
  const cambio = fSel !== id; fSel = id;
  if (cambio) { resaltarSel(); pintarProps(); }
  if (foco && id) cajaDe(id)?.focus({preventScroll: true});
}
function resaltarSel() {
  document.querySelectorAll('.fb').forEach(b => {
    const on = b.dataset.id === fSel; b.classList.toggle('sel', on); b.querySelectorAll('.fh').forEach(x => x.remove());
    const peq = b.offsetWidth < 48 || b.offsetHeight < 48; b.classList.toggle('peq', peq);      // campo pequeño: solo las 4 esquinas y asas menores, para que no tapen el campo
    if (on) for (const d of peq ? ['nw', 'ne', 'se', 'sw'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) { const s = nodo('span', {className: 'fh ' + d}); s.onpointerdown = e => arrastrarCaja(b, fcampos.get(fSel).a, e, d); b.appendChild(s); }
  });
}
const MINF = 6;
function arrastrarCaja(b, a, e, modo) {                                      // modo '' = mover; 'nw'... = asa que se arrastra
  if (busy || e.button) return;
  e.preventDefault(); e.stopPropagation();
  seleccionarCampo(a.id, true);
  const el = e.currentTarget, pg = b.closest('.page'), k = pg._ov._k, vp1 = pg._vp1, r0 = rectVista(a, vp1), W = vp1.width, H = vp1.height, sx = e.clientX, sy = e.clientY;
  let r = r0, movido = false; capt(el, e.pointerId);
  const lim = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const calc = ev => {
    const dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k;
    if (!modo) { const w = r0.r - r0.l, h = r0.b - r0.t, l = lim(r0.l + dx, 0, W - w), t = lim(r0.t + dy, 0, H - h); return {l, t, r: l + w, b: t + h}; }
    let {l, t, r: rr, b: bb} = r0;
    if (modo.includes('w')) l = lim(r0.l + dx, 0, rr - MINF); if (modo.includes('e')) rr = lim(r0.r + dx, l + MINF, W);
    if (modo.includes('n')) t = lim(r0.t + dy, 0, bb - MINF); if (modo.includes('s')) bb = lim(r0.b + dy, t + MINF, H);
    return {l, t, r: rr, b: bb};
  };
  const pinta = () => Object.assign(b.style, {left: r.l * k + 'px', top: r.t * k + 'px', width: (r.r - r.l) * k + 'px', height: (r.b - r.t) * k + 'px'});
  const mv = ev => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 3) movido = true; if (movido) { r = calc(ev); pinta(); } };
  const fin = ev => {
    el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', ca);
    if (ev && movido) cambiarGeom(a.id, r, !!modo); else { r = r0; pinta(); }
  };
  const up = ev => fin(ev), ca = () => fin(null);
  el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', ca);
}
function teclasCampo(a, e) {
  const c = e.ctrlKey || e.metaKey;
  if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); borrarCampo(a.id); return; }
  if (c && e.key.toLowerCase() === 'd') { e.preventDefault(); e.stopPropagation(); duplicarCampo(); return; }
  const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!d || busy) return;
  e.preventDefault(); e.stopPropagation();
  const s = e.shiftKey ? 10 : 1;
  moverTecla(a.id, d[0] * s, d[1] * s);
}
function moverTecla(id, dx, dy) {                                           // se ve al momento y se escribe en el PDF medio segundo después de la última tecla
  const info = fcampos.get(id); if (!info) return;
  const pg = $('p' + info.i), vp1 = pg._vp1, k = pg._ov._k, r0 = rectVista(info.a, vp1);
  if (!fpend || fpend.id !== id) fpend = {id, dx: 0, dy: 0};
  fpend.dx = Math.min(Math.max(fpend.dx + dx, -r0.l), vp1.width - r0.r); fpend.dy = Math.min(Math.max(fpend.dy + dy, -r0.t), vp1.height - r0.b);
  const b = cajaDe(id); if (b) { b.style.left = (r0.l + fpend.dx) * k + 'px'; b.style.top = (r0.t + fpend.dy) * k + 'px'; }
  clearTimeout(fpend.t); fpend.t = setTimeout(soltarMov, 500); titulo();
}
async function soltarMov() {
  const m = fpend; if (!m) return true;
  clearTimeout(m.t);
  if (busy) { m.t = setTimeout(soltarMov, 300); return false; }
  fpend = null;
  const info = fcampos.get(m.id); if (!info) return true;
  if (!m.dx && !m.dy) { titulo(); return true; }
  const r0 = rectVista(info.a, $('p' + info.i)._vp1);
  const ok = await cambiarGeom(m.id, {l: r0.l + m.dx, t: r0.t + m.dy, r: r0.r + m.dx, b: r0.b + m.dy}, false);
  if (!ok) titulo();
  return ok;
}

// ----- edición de campos en el PDF (bajo nivel sobre el widget) -----
function widgetPorId(d, id) {
  const m = /^(\d+)R(\d*)$/.exec(String(id)); if (!m) return null;
  const ref = PDFRef.of(+m[1], +(m[2] || 0)), w = d.context.lookup(ref);
  return w instanceof PDFDict ? {ref, w} : null;
}
const campoDeWidget = (form, w) => form.getFields().find(f => f.acroField.getWidgets().some(x => x.dict === w)) || null;
function fsActual(f) {                                                      // tamaño de letra del /DA (el del widget manda sobre el del campo); 0 = automático
  for (const dd of [...f.acroField.getWidgets().map(w => w.dict), f.acroField.dict]) { const da = dd.get(N('DA')), m = da && da.decodeText && /([\d.]+)\s+Tf/.exec(da.decodeText()); if (m) return +m[1]; }
  return null;
}
function tamLetra(f, fs) {
  for (const dd of [...f.acroField.getWidgets().map(w => w.dict), f.acroField.dict]) { const da = dd.get(N('DA')); if (da && da.decodeText) dd.set(N('DA'), PDFString.of(da.decodeText().replace(/[\d.]+(\s+Tf)/, fs + '$1'))); }
}
function fuenteDR(d, font) {                                                 // el /DA de los campos nuevos pide la fuente por nombre (/Helvetica): tiene que estar en /AcroForm /DR /Font
  const af = d.getForm().acroForm.dict;
  let dr = af.lookupMaybe(N('DR'), PDFDict); if (!dr) af.set(N('DR'), dr = d.context.obj({}));
  let fo = dr.lookupMaybe(N('Font'), PDFDict); if (!fo) dr.set(N('Font'), fo = d.context.obj({}));
  if (!fo.has(N(font.name))) fo.set(N(font.name), font.ref);
}
function actualizarAp(f, font) {                                             // redibuja SOLO este campo; pdf-lib reescribe el /DA (fuente y tamaño): se deja como estaba
  const dicts = [...f.acroField.getWidgets().map(w => w.dict), f.acroField.dict], das = dicts.map(dd => dd.get(N('DA')));
  f.defaultUpdateAppearances(font); fuenteDR(f.doc, font);
  dicts.forEach((dd, i) => { if (das[i]) dd.set(N('DA'), das[i]); });
}
// Casillas y radios: el valor es el NOMBRE DEL ESTADO tal como está en el PDF ('/Casado', '/Visa#20Cuotas'), no un sí/no: así dos casillas con el mismo nombre
// y distinto valor no se confunden y los nombres raros funcionan (se lee y se escribe con los mismos PDFName de pdf-lib, no con lo que decodifica pdf.js). /V y /AS se escriben a mano.
const onDeW = (w, i, chk) => w.getOnValue() || N(chk ? 'Yes' : String(i));       // estado "marcado" de un widget (sin dibujo propio: el de por defecto)
function apRadio(d, w, on) {                                                 // círculo (y punto si está marcado) para un radio sin apariencia: pdf-lib no lo dibuja
  const c = d.context, r = w.getRectangle(), W = Math.max(1, r.width), H = Math.max(1, r.height), k = .5523, cx = W / 2, cy = H / 2, rx = W / 2 - .5, ry = H / 2 - .5;
  const oval = (rx, ry) => `${cx + rx} ${cy} m ${cx + rx} ${cy + ry * k} ${cx + rx * k} ${cy + ry} ${cx} ${cy + ry} c ${cx - rx * k} ${cy + ry} ${cx - rx} ${cy + ry * k} ${cx - rx} ${cy} c ${cx - rx} ${cy - ry * k} ${cx - rx * k} ${cy - ry} ${cx} ${cy - ry} c ${cx + rx * k} ${cy - ry} ${cx + rx} ${cy - ry * k} ${cx + rx} ${cy} c`;
  const mk = txt => c.register(c.stream(txt, {Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], Resources: c.obj({})}));
  const base = `q 1 g 0 G 1 w ${oval(rx, ry)} B Q `, ap = c.obj({}), n = c.obj({});
  n.set(N('Off'), mk(base)); n.set(on, mk(base + `q 0 g ${oval(rx * .45, ry * .45)} f Q`)); ap.set(N('N'), n); w.dict.set(N('AP'), ap);
}
function escribirBtn(f, font, est) {                                          // est = estado a marcar o '' para ninguno
  const chk = f instanceof PDFCheckBox, ws = f.acroField.getWidgets(), ons = ws.map((w, i) => onDeW(w, i, chk));
  const k = est ? ons.findIndex(o => o.asString() === est) : -1;
  if (est && k < 0) throw new Error('estado desconocido');
  const sel = k < 0 ? N('Off') : ons[k];
  f.acroField.dict.set(N('V'), sel);
  ws.forEach((w, i) => w.dict.set(N('AS'), k >= 0 && ons[i].asString() === sel.asString() ? ons[i] : N('Off')));
  if (ws.some(w => !w.getOnValue())) { if (chk) actualizarAp(f, font); else ws.forEach((w, i) => { if (!w.getOnValue()) apRadio(f.doc, w, ons[i]); }); }   // sin dibujo propio: pdf-lib lo crea para casillas, para radios se dibuja aquí
}
function escribirCh(f, font, vals) {                                          // desplegable o lista: vals = valores de EXPORTACIÓN; el dibujo usa el texto visible
  const ac = f.acroField, ctx = f.doc.context, ops = ac.getOptions(), por = v => ops.find(o => o.value.decodeText() === v);
  if (!vals.length) { f.clear(); actualizarAp(f, font); return; }
  const exp = vals.map(v => por(v)?.value ?? PDFHexString.fromText(v)), dis = vals.map(v => { const o = por(v); return o ? o.display || o.value : PDFHexString.fromText(v); });
  const poner = xs => ac.dict.set(N('V'), xs.length === 1 ? xs[0] : ctx.obj(xs));
  poner(dis); actualizarAp(f, font); poner(exp);                              // se dibuja con el texto visible y se guarda el valor de exportación
  const idx = ops.map((o, i) => vals.includes(o.value.decodeText()) ? i : -1).filter(i => i >= 0);
  idx.length ? ac.dict.set(N('I'), ctx.obj(idx)) : ac.dict.delete(N('I'));
}
const sinCampo = () => new Error('no encuentro ese campo dentro del PDF. Recarga el documento e inténtalo otra vez');
async function cambiarGeom(id, r, redim) {
  const info = fcampos.get(id); if (!info) return false;
  fFocoPend = true;
  const rect = rectPdf($('p' + info.i)._vp1, r), t = tipoDe(info.a);
  return editar(async d => {
    const loc = widgetPorId(d, id); if (!loc) throw sinCampo();
    loc.w.set(N('Rect'), d.context.obj(rect));
    if (redim && t !== 'firma' && t !== 'boton') { const f = campoDeWidget(d.getForm(), loc.w); if (f) actualizarAp(f, await fuenteDe(d, f)); }   // el dibujo se rehace a su nuevo tamaño
  }, redim ? 'Campo redimensionado' : 'Campo movido');
}
function borrarCampo(id) {
  if (!fcampos.has(id)) return;
  fSel = null;
  return editar(d => {
    const form = d.getForm(), loc = widgetPorId(d, id), f = loc && campoDeWidget(form, loc.w); if (!f) throw sinCampo();
    const ws = f.acroField.getWidgets();
    if (ws.length <= 1) form.removeField(f);
    else {                                                                   // un botón de un grupo: se quita solo ese
      const k = ws.findIndex(x => x.dict === loc.w), dict = f.acroField.dict, chk = f instanceof PDFCheckBox;
      const ons = ws.map((w, i) => onDeW(w, i, chk)), opt = dict.lookupMaybe(N('Opt'), PDFArray), V = dict.get(N('V'));
      const eraElegido = V instanceof PDFName && V.asString() === ons[k].asString() && ons.every((o, i) => i === k || o.asString() !== V.asString());
      f.acroField.removeWidget(k);
      if (opt && opt.size() === ws.length) opt.remove(k);                    // /Opt va por posición: si no se quita, pdf-lib ya no encuentra el botón elegido
      if (eraElegido) dict.set(N('V'), N('Off'));
      if (!chk && ons.every((o, i) => o.asString() === '/' + i)) for (let j = k + 1; j < ws.length; j++) renombrarExport(ws[j].dict, f, ons[j], N(String(j - 1)));   // estados 0,1,2…: se cierra el hueco para que el siguiente botón nuevo no repita nombre
      for (const p of d.getPages()) { const an = p.node.lookupMaybe(N('Annots'), PDFArray); for (let q = an ? an.size() - 1 : -1; q >= 0; q--) if (an.get(q) === loc.ref) an.remove(q); }
      d.context.delete(loc.ref);
    }
  }, 'Campo borrado');
}
const usados = () => new Set([...fini.keys(), ...[...fcampos.values()].map(v => v.a.fieldName)]);
function nombreLibre(base) { const u = usados(); let n = 1; while (u.has(base + n)) n++; return base + n; }
function validarNombre(v, a) {
  const t = v.trim(); if (!t) return 'Escribe un nombre para el campo.';
  if (/[.\\]/.test(t)) return 'El nombre no puede llevar puntos ni barras. Usa letras, números o guiones bajos.';
  const pre = a.fieldName.includes('.') ? a.fieldName.slice(0, a.fieldName.lastIndexOf('.') + 1) : '';
  if (pre + t !== a.fieldName && usados().has(pre + t)) return `Ya hay un campo llamado «${t}»; elige otro nombre.`;
  return '';
}
async function crearCampo(d, s) {                                           // s = {tipo, nombre, i, rect (PDF), rot, ...opciones}
  const form = d.getForm(), pg = d.getPage(s.i), font = await d.embedFont(StandardFonts.Helvetica), [x1, y1, x2, y2] = s.rect; fuenteDR(d, font);
  const col = c => c ? rgb(c[0] / 255, c[1] / 255, c[2] / 255) : undefined, bc = s.bc === undefined ? [90, 100, 115] : s.bc;
  // pdf-lib da (x, y, ancho, alto) en la orientación PROPIA del campo (girado alrededor de (x, y)) y le suma el borde: se pasa del rect que queremos en la página a eso
  const rot = ((s.rot || 0) % 360 + 360) % 360, bw = bc ? 1 : 0, l = bw / 2, giro = rot % 180 !== 0, fw = Math.max(1, (giro ? y2 - y1 : x2 - x1) - bw), fh = Math.max(1, (giro ? x2 - x1 : y2 - y1) - bw);
  const [ax, ay] = rot === 0 ? [x1 + l, y1 + l] : rot === 90 ? [x2 - l, y1 + l] : rot === 180 ? [x2 - l, y2 - l] : [x1 + l, y2 - l];
  const o = {x: ax, y: ay, width: fw, height: fh, font, textColor: rgb(0, 0, 0), borderColor: col(bc), backgroundColor: col(s.bg), borderWidth: bw, rotate: degrees(rot)};
  let f;
  if (s.tipo === 'texto' || s.tipo === 'multi' || s.tipo === 'fecha') {
    f = form.createTextField(s.nombre);
    if (s.tipo === 'multi') f.enableMultiline();
    if (s.tipo === 'fecha') f.setMaxLength(10);
    else if (s.maxLen) f.setMaxLength(s.maxLen);
    if (s.valor) f.setText(s.valor);
    f.addToPage(pg, o);
    if (s.align) f.setAlignment(s.align);
    if (s.tipo === 'fecha') f.acroField.getWidgets().forEach(w => w.dict.set(N('TU'), PDFHexString.fromText('Fecha (dd/mm/aaaa)')));   // pdf.js solo lee el /TU del widget
  } else if (s.tipo === 'casilla') {
    f = form.createCheckBox(s.nombre); f.addToPage(pg, o); if (s.valor) f.check();
  } else if (s.tipo === 'radio') {
    f = s.grupo ? form.getRadioGroup(s.nombre) : form.createRadioGroup(s.nombre); f.addOptionToPage(s.opcion, pg, o);
  } else if (s.tipo === 'desplegable' || s.tipo === 'lista') {
    f = s.tipo === 'lista' ? form.createOptionList(s.nombre) : form.createDropdown(s.nombre);
    f.addOptions(s.opciones && s.opciones.length ? s.opciones : ['Opción 1', 'Opción 2', 'Opción 3']);
    if (s.valor && [].concat(s.valor).length) f.select(s.valor);
    f.addToPage(pg, o);
    if (s.align) f.acroField.dict.set(N('Q'), PDFLib.PDFNumber.of(s.align));
  } else if (s.tipo === 'firma') {
    const cx = d.context, ref = cx.register(cx.obj({Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFHexString.fromText(s.nombre), Rect: [x1, y1, x2, y2], F: 4, P: pg.ref}));
    pg.node.addAnnot(ref); form.acroForm.addField(ref); return;
  } else throw new Error('tipo de campo desconocido');
  if (f.setFontSize) { f.setFontSize(s.fs || 0); actualizarAp(f, font, s.fs || 0); }          // 0 = tamaño automático
  if (s.ro) f.enableReadOnly(); if (s.req) f.enableRequired();
}
function nuevoCampo(tipo, i, l, t, w, h) {                                  // en puntos de vista (escala 1)
  const pg = $('p' + i), vp1 = pg._vp1, rect = rectPdf(vp1, {l, t, r: l + w, b: t + h}), nombre = nombreLibre({texto: 'Texto', multi: 'Texto', casilla: 'Casilla', radio: 'Opciones', desplegable: 'Desplegable', lista: 'Lista', fecha: 'Fecha', firma: 'Firma'}[tipo]);
  fSelPend = nombre;
  return editar(d => crearCampo(d, {tipo, nombre, i, rect, rot: vp1.rotation, opcion: 'Opcion1'}), 'Campo creado').then(ok => { if (!ok) fSelPend = null; return ok; });
}
function crearArrastrando(ctx, e) {
  e.preventDefault(); seleccionarCampo(null);
  const a = vistaDe(ctx, e), live = ctx.ov.querySelector('.live'), K = ctx.c._k, tp = TIPOS[fTipo], vp1 = ctx.pg._vp1;
  let b = a;
  const caja = () => ({l: Math.min(a.x, b.x), t: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y)});
  gesto(ctx, e, ev => { b = vistaDe(ctx, ev); const c = caja(); live.replaceChildren(svgEl('rect', {x: c.l * K, y: c.t * K, width: c.w * K, height: c.h * K, fill: '#2F6FEB22', stroke: '#2F6FEB', 'stroke-width': 1.5, 'stroke-dasharray': '5 3'})); }, ev => {
    live.replaceChildren(); if (!ev) return;
    b = vistaDe(ctx, ev); let {l, t, w, h} = caja();
    if (w * K < 8 || h * K < 8) { w = tp.w; h = tp.h; l = a.x; t = a.y; }   // un clic suelto crea el tamaño normal
    w = Math.min(w, vp1.width); h = Math.min(h, vp1.height); l = Math.min(Math.max(l, 0), vp1.width - w); t = Math.min(Math.max(t, 0), vp1.height - h);
    nuevoCampo(fTipo, ctx.i, l, t, w, h);
  });
}
function especDe(a, i) {                                                     // datos para crear una copia de un campo
  const t = tipoDe(a), vp1 = $('p' + i)._vp1;
  return {tipo: t, i, rot: vp1.rotation, align: a.textAlignment || 0, fs: fsReal(a), maxLen: a.maxLen || 0, ro: !!a.readOnly, req: !!a.required,
    bc: a.borderColor ? [...a.borderColor] : null, bg: a.backgroundColor ? [...a.backgroundColor] : undefined, opciones: (a.options || []).map(o => o.displayValue ?? o.exportValue), valor: t === 'texto' || t === 'multi' || t === 'fecha' ? '' : undefined};
}
function duplicarCampo() {
  const info = fSel && fcampos.get(fSel); if (!info || busy) return;
  const {a, i} = info, t = tipoDe(a), pg = $('p' + i), vp1 = pg._vp1, r = rectVista(a, vp1), w = r.r - r.l, h = r.b - r.t;
  if (t === 'boton') return toast('Los botones no se pueden duplicar');
  const dy = t === 'radio' ? h + 8 : 12, dx = t === 'radio' ? 0 : 12;
  const l = Math.min(Math.max(r.l + dx, 0), vp1.width - w), tp = Math.min(Math.max(r.t + dy, 0), vp1.height - h);
  const s = Object.assign(especDe(a, i), {rect: rectPdf(vp1, {l, t: tp, r: l + w, b: tp + h})});
  if (t === 'radio') {
    const ops = [...fcampos.values()].filter(v => v.a.fieldName === a.fieldName).map(v => btnLab(v.a)); let n = ops.length + 1;
    while (ops.includes('Opcion' + n)) n++;
    Object.assign(s, {nombre: a.fieldName, grupo: true, opcion: 'Opcion' + n}); fSelPend = a.fieldName;
  } else { s.nombre = nombreLibre(a.fieldName.replace(/\d+$/, '').replace(/_$/, '') + '_'); fSelPend = s.nombre; }
  fFocoPend = true;
  return editar(d => crearCampo(d, s), t === 'radio' ? 'Botón añadido al grupo' : 'Campo duplicado').then(ok => { if (!ok) fSelPend = null; return ok; });
}
function renombrarExport(w, f, viejo, nuevo) {                              // viejo y nuevo son PDFName
  const ap = w.lookupMaybe(N('AP'), PDFDict);
  for (const k of ['N', 'D']) { const dd = ap && ap.lookupMaybe(N(k), PDFDict); if (dd && dd.has(viejo)) { const v = dd.get(viejo); dd.delete(viejo); dd.set(nuevo, v); } }
  for (const dict of [w, f.acroField.dict]) for (const k of ['AS', 'V']) { const x = dict.get(N(k)); if (x instanceof PDFName && x.asString() === viejo.asString()) dict.set(N(k), nuevo); }
}
const REDIBUJA = new Set(['valor', 'opciones', 'fs', 'align', 'max', 'multi', 'borde', 'fondo', 'export']);   // el resto (nombre, obligatorio, solo lectura) no toca el dibujo del campo
function cambiarProp(id, clave, v) {                                         // una propiedad del campo seleccionado; una sola edición (se puede deshacer)
  const info = fcampos.get(id); if (!info) return false;
  const t = tipoDe(info.a);
  return editar(async d => {
    const form = d.getForm(), loc = widgetPorId(d, id), f = loc && campoDeWidget(form, loc.w); if (!f) throw sinCampo();
    const font = await fuenteDe(d, f, clave === 'valor' ? [].concat(v).join('\n') : ''), ws = f.acroField.getWidgets(), k = ws.findIndex(x => x.dict === loc.w), aw = ws[k], dict = f.acroField.dict;
    let redibuja = REDIBUJA.has(clave);
    switch (clave) {
      case 'nombre': f.acroField.setPartialName(v.trim()); break;
      case 'valor':
        if (t === 'casilla') { escribirBtn(f, font, v ? onDeW(aw, k, true).asString() : ''); redibuja = false; }
        else if (t === 'radio') { escribirBtn(f, font, v); redibuja = false; }
        else if (t === 'desplegable' || t === 'lista') { escribirCh(f, font, v ? [v] : []); redibuja = false; }
        else { v ? (f.setText(v), dict.set(N('DV'), PDFHexString.fromText(v))) : (f.setText(undefined), dict.delete(N('DV'))); }
        break;
      case 'opciones': {                                                     // las opciones que ya existían conservan su valor de exportación
        const ac = f.acroField, ops = ac.getOptions(), sel = ac.getValues().map(x => x.decodeText());
        ac.setOptions(v.map(x => ops.find(o => (o.display || o.value).decodeText() === x) || {value: PDFHexString.fromText(x), display: PDFHexString.fromText(x)}));
        const nuevas = ac.getOptions(); escribirCh(f, font, sel.filter(x => nuevas.some(o => o.value.decodeText() === x))); redibuja = false; break;
      }
      case 'export': {
        const opt = t === 'radio' ? dict.lookupMaybe(N('Opt'), PDFArray) : null;
        if (opt && opt.size() === ws.length) opt.set(k, PDFHexString.fromText(v)); else renombrarExport(aw.dict, f, onDeW(aw, k, t === 'casilla'), N(v));
        break;
      }
      case 'req': v ? f.enableRequired() : f.disableRequired(); break;
      case 'ro': v ? f.enableReadOnly() : f.disableReadOnly(); break;
      case 'fs': f.setFontSize(v || 0); tamLetra(f, v || 0); break;           // también el /DA propio de cada widget
      case 'align': dict.set(N('Q'), PDFLib.PDFNumber.of(v)); break;
      case 'max': v ? f.setMaxLength(v) : f.removeMaxLength(); break;
      case 'multi': v ? f.enableMultiline() : f.disableMultiline(); break;
      case 'borde': { aw.getOrCreateAppearanceCharacteristics().setBorderColor(v ? rgbDe(v).map(x => x / 255) : []); aw.getOrCreateBorderStyle().setWidth(v ? 1 : 0); break; }
      case 'fondo': aw.getOrCreateAppearanceCharacteristics().setBackgroundColor(v ? rgbDe(v).map(x => x / 255) : []); break;
    }
    if (redibuja && t !== 'firma' && t !== 'boton') actualizarAp(f, font, clave === 'fs' ? v || 0 : undefined);
  }, 'Campo actualizado');
}

// ----- panel del editor -----
function pintarPaleta() {
  const box = $('fpal'); box.replaceChildren();
  for (const k of PALETA_F) {
    const b = nodo('button', {type: 'button', className: 'pal', innerHTML: icono(TIPOS[k].ic)}); b.append(TIPOS[k].c);
    b.setAttribute('aria-pressed', k === fTipo); b.title = 'Crear: ' + TIPOS[k].n;
    b.onclick = () => { fTipo = k; pintarPaleta(); pintarSel(); };
    box.appendChild(b);
  }
}
function fila(etq, ctl, nota) { const l = nodo('label', {className: 'fld'}, nodo('span', {textContent: etq}), ctl); if (nota) l.appendChild(nodo('small', {textContent: nota})); return l; }
const filaChk = (etq, ctl) => nodo('label', {className: 'rad'}, ctl, etq);
function pintarProps() {
  const box = $('fprops'); if (!box) return;
  const act = document.activeElement, foco = act && box.contains(act) ? act.dataset.p : null;
  box.replaceChildren();
  const vis = new Set([...fcampos.values()].filter(v => tipoDe(v.a) !== 'boton' && !esOculto(v.a)).map(v => v.a.fieldName)).size, ocu = new Set([...fcampos.values()].map(v => v.a.fieldName)).size - vis;   // mismo criterio que la barra superior
  const n = fcampos.size;
  $('fpn').textContent = (vis === 1 ? '1 campo' : vis + ' campos') + (ocu > 0 ? ` · ${ocu} oculto${ocu > 1 ? 's' : ''}` : '');   // campos, no widgets: un grupo de radio es un campo
  const info = fSel && fcampos.get(fSel);
  if (!info) {
    box.appendChild(nodo('p', {className: 'note', textContent: n ? 'Haz clic en un campo de la página para cambiarlo, o elige un tipo y arrastra para crear uno nuevo.' : 'Este PDF no tiene campos todavía. Elige un tipo arriba y arrastra sobre la página para crear el primero.'}));
    if (n) {
      const ul = nodo('ul', {className: 'flist'});
      for (const [id, v] of fcampos) {
        const b = nodo('button', {type: 'button', className: 'btn', innerHTML: icono(TIPOS[tipoDe(v.a)].ic)}); b.append(nodo('span', {textContent: nombreCaja(v.a)}), nodo('small', {textContent: ` · pág. ${v.i + 1}${esOculto(v.a) ? ' · oculto' : ''}`}));
        b.onclick = () => { seleccionarCampo(id, true); cajaDe(id)?.scrollIntoView({block: 'center'}); };
        ul.appendChild(nodo('li', {}, b));
      }
      box.appendChild(ul);
    }
    return;
  }
  const {a} = info, t = tipoDe(a), nombre = a.fieldName, parte = nombre.split('.').pop(), texto = t === 'texto' || t === 'multi' || t === 'fecha', cj = t === 'desplegable' || t === 'lista';
  const cambia = (c, v) => cambiarProp(fSel, c, v);
  const ini = valorIni(a), err = nodo('small', {className: 'ferr', role: 'alert'});
  const nom = nodo('input', {type: 'text', value: parte, dp: 'nombre', autocomplete: 'off', spellcheck: false});
  nom.onchange = () => { const e = validarNombre(nom.value, a); err.textContent = e; nom.setAttribute('aria-invalid', !!e); if (!e && nom.value.trim() !== parte) cambia('nombre', nom.value); };
  box.append(fila('Nombre', nom), err, fila('Tipo', nodo('input', {type: 'text', value: TIPOS[t].n, readOnly: true, tabIndex: -1})));
  if (texto) {
    const v = nodo(t === 'multi' ? 'textarea' : 'input', {value: String(ini), dp: 'valor'}); if (t !== 'multi') v.type = 'text';
    v.onchange = () => cambia('valor', v.value); box.appendChild(fila('Valor por defecto', v));
  }
  if (t === 'casilla') {
    const c = nodo('input', {type: 'checkbox', checked: ini === btnInfo(a).on, dp: 'valor'}); c.onchange = () => cambia('valor', c.checked); box.appendChild(filaChk('Marcada por defecto', c));
  }
  if (t === 'casilla' || t === 'radio') {
    const actual = btnLab(a), x = nodo('input', {type: 'text', value: actual ?? '', dp: 'export', autocomplete: 'off'}), e2 = nodo('small', {className: 'ferr', role: 'alert'});
    x.onchange = () => {
      const otros = [...fcampos.values()].filter(q => q.a.fieldName === nombre && q.a.id !== a.id).map(q => btnLab(q.a)), val = x.value.trim();
      const e = !val ? 'Escribe un valor.' : /[\s/#()<>[\]{}%]/.test(val) ? 'Usa solo letras, números y guiones, sin espacios.' : otros.includes(val) ? `Ya hay otro botón con el valor «${val}».` : '';
      e2.textContent = e; x.setAttribute('aria-invalid', !!e); if (!e && val !== actual) cambia('export', val);
    };
    box.append(fila(t === 'casilla' ? 'Valor de exportación' : 'Valor de este botón', x, 'Es lo que se guarda cuando está marcada.'), e2);
  }
  if (t === 'radio') {
    const ops = [...fcampos.values()].filter(q => q.a.fieldName === nombre).map(q => q.a), s = nodo('select', {dp: 'valor'});
    s.append(new Option('Ninguno', '')); for (const o of ops) s.append(new Option(btnLab(o), btnInfo(o).on));
    s.value = ini; s.onchange = () => cambia('valor', s.value); box.appendChild(fila('Marcado por defecto', s));
    const mas = nodo('button', {type: 'button', className: 'btn', innerHTML: icono('plus')}); mas.append('Añadir otro botón al grupo'); mas.onclick = duplicarCampo; box.appendChild(mas);
  }
  if (cj) {
    const ta = nodo('textarea', {value: (a.options || []).map(o => o.displayValue ?? o.exportValue).join('\n'), dp: 'opciones'}), e3 = nodo('small', {className: 'ferr', role: 'alert'});
    ta.onchange = () => {
      const l = [...new Set(ta.value.split('\n').map(x => x.trim()).filter(Boolean))], e = l.length ? '' : 'Escribe al menos una opción.';
      e3.textContent = e; ta.setAttribute('aria-invalid', !!e); if (!e) cambia('opciones', l);
    };
    box.append(fila('Opciones', ta, 'Una por línea.'), e3);
    const s = nodo('select', {dp: 'valor'}); s.append(new Option('Ninguna', '')); for (const o of a.options || []) s.append(new Option(o.displayValue ?? o.exportValue, o.exportValue));
    s.value = [].concat(ini)[0] ?? ''; s.onchange = () => cambia('valor', s.value); box.appendChild(fila('Valor por defecto', s));
  }
  if (t !== 'boton') {
    const req = nodo('input', {type: 'checkbox', checked: !!a.required, dp: 'req'}), ro = nodo('input', {type: 'checkbox', checked: !!a.readOnly, dp: 'ro'});
    req.onchange = () => cambia('req', req.checked); ro.onchange = () => cambia('ro', ro.checked);
    box.append(filaChk('Obligatorio', req), filaChk('Solo lectura', ro));
  }
  if (texto || cj) {
    const fs = nodo('input', {type: 'number', min: 0, max: 96, value: fsReal(a) || '', placeholder: 'Auto', dp: 'fs'});
    fs.onchange = () => cambia('fs', Math.min(96, Math.max(0, Math.round(+fs.value) || 0)));
    const al = nodo('select', {dp: 'align'}); al.append(new Option('Izquierda', 0), new Option('Centro', 1), new Option('Derecha', 2)); al.value = a.textAlignment || 0; al.onchange = () => cambia('align', +al.value);
    box.append(nodo('div', {className: 'two'}, fila('Tamaño de letra', fs, 'Vacío = automático'), fila('Alineación', al)));
  }
  if (texto && t !== 'fecha') {
    const mx = nodo('input', {type: 'number', min: 0, max: 5000, value: a.maxLen || '', placeholder: 'Sin límite', dp: 'max'});
    mx.onchange = () => cambia('max', Math.max(0, Math.round(+mx.value) || 0));
    const mu = nodo('input', {type: 'checkbox', checked: t === 'multi', dp: 'multi'}); mu.onchange = () => cambia('multi', mu.checked);
    box.append(fila('Máximo de caracteres', mx), filaChk('Varias líneas', mu));
  }
  if (t !== 'boton' && t !== 'firma') for (const [c, etq, def, tiene, sin] of [['borde', 'Borde', '#5A6473', hexDe(a.borderColor), 'Sin borde'], ['fondo', 'Fondo', '#FFFFFF', hexDe(a.backgroundColor), 'Sin fondo']]) {
    const col = nodo('input', {type: 'color', value: (tiene || def).toLowerCase(), dp: c, disabled: !tiene}), no = nodo('input', {type: 'checkbox', checked: !tiene, dp: c + 'x'});
    col.onchange = () => cambia(c, col.value); no.onchange = () => cambia(c, no.checked ? null : col.value);
    box.appendChild(nodo('div', {className: 'fld'}, nodo('span', {textContent: etq}), nodo('div', {className: 'fcol'}, col, filaChk(sin, no))));
  }
  const dup = nodo('button', {type: 'button', className: 'btn', innerHTML: icono('copy')}), del = nodo('button', {type: 'button', className: 'btn danger', innerHTML: icono('trash')});
  dup.append('Duplicar'); dup.title = 'Duplicar (Ctrl+D)'; del.append('Borrar'); del.title = 'Borrar (Supr)'; dup.onclick = duplicarCampo; del.onclick = () => borrarCampo(fSel);
  box.appendChild(nodo('div', {className: 'facc'}, dup, del));
  if (foco) { const x = box.querySelector(`[data-p="${foco}"]`); if (x && !x.disabled) x.focus(); }
}
function entrarEditorForm() { aplicarTodo().then(ok => { if (ok && tool === 'formulario') cambioModoForm(); else if (!ok) setTool(null); }); }
function cambioModoForm() {                                                  // el lienzo se dibuja distinto en cada modo: se recarga
  if (!pdf) return;
  if (modoForms() !== modoCanvas) cargar(bytes, {ancla: anclaActual()}).catch(() => {});
  else cargarWidgets(pdf, seq).catch(() => {});
}
function pintarFormBar() {
  $('formbar').hidden = !(formN && tool !== 'formulario');
  $('fbn').replaceChildren(nodo('span', {className: 't', textContent: 'Formulario · '}), formN === 1 ? '1 campo' : `${formN} campos`);
  $('fpxfa').hidden = !formXfa;
}
function aplicarFhl() { document.body.classList.toggle('fhl', !!cfg.fhl); $('bfhl').classList.toggle('on', !!cfg.fhl); $('bfhl').setAttribute('aria-pressed', !!cfg.fhl); }
$('bfhl').onclick = () => { cfg.fhl = !cfg.fhl; saveCfg(); aplicarFhl(); };
$('bfclr').onclick = () => borrarFormulario();
$('fpx').onclick = $('fpdone').onclick = () => setTool(null);
aplicarFhl(); pintarPaleta();

let formAvisos = null;
async function revisarForm() {                                               // XFA y JavaScript del formulario: avisos una vez por documento
  const doc = pdf; formXfa = false;
  if (formN) try { formXfa = (await leerPdf(bytes, {updateMetadata: false})).catalog.lookupMaybe(N('AcroForm'), PDFDict)?.has(N('XFA')) || false; } catch {}   // getForm() de pdf-lib borra el /XFA al guardar
  if (doc !== pdf) return;
  pintarFormBar();
  if (avisadoForm) return;
  const m = []; if (formXfa) m.push('Este formulario es de tipo XFA; se guardará como formulario normal.'); if (formJS) m.push('Este formulario usa cálculos automáticos que Mi PDF no ejecuta; revisa los totales.');
  if (!m.length) return;
  avisadoForm = true; toast(m[0]); if (m[1]) setTimeout(() => toast(m[1]), 5300);
}

// ----- escribir los valores en el PDF -----
async function aplicarVals() {                                               // true si no quedó nada sin escribir
  if (!fv.size) return true;
  const items = [...fv], fallos = [], hechos = new Set(), porNombre = new Map();
  for (const [id, v] of fcampos) if (!porNombre.has(v.a.fieldName)) porNombre.set(v.a.fieldName, id);
  const ok = await editar(async d => {
    const form = d.getForm(), font = await d.embedFont(StandardFonts.Helvetica), todos = form.getFields(), deWidget = new Map();   // font: casillas y radios; los textos eligen la suya (Unicode)
    for (const f of todos) for (const w of f.acroField.getWidgets()) deWidget.set(w.dict, f);
    for (const [n, v] of items) {
      try {
        const loc = widgetPorId(d, porNombre.get(n)), f = (loc && deWidget.get(loc.w)) || form.getFieldMaybe(n); if (!f) throw new Error('sin campo');   // el campo se busca por su widget, no por el texto del nombre
        if (f instanceof PDFTextField) {
          const t = String(v); f.setText(t || undefined); actualizarAp(f, await fuenteTexto(d, t));
        } else if (f instanceof PDFCheckBox || f instanceof PDFRadioGroup) escribirBtn(f, font, String(v || ''));
        else if (f instanceof PDFDropdown || f instanceof PDFOptionList) { const sel = [].concat(v).filter(Boolean).map(String); escribirCh(f, await fuenteDe(d, f, sel.join('\n')), sel); }
        else continue;
        hechos.add(n);
      } catch (e) { if (e && e.userMsg) throw e; fallos.push(n); }              // un carácter imposible se avisa tal cual; lo demás se cuenta como fallo del campo
    }
    if (fallos.length && !hechos.size) throw Object.assign(new Error('No se pudo guardar ' + fallos.map(x => '«' + x + '»').join(', ') + ' en este PDF. Tu elección sigue en pantalla: vuelve a elegirla o quítala con Ctrl+Z.'), {completo: true});
    return d.save({updateFieldAppearances: false});                          // la apariencia se hizo campo a campo: uno roto no frena a los demás
  }, 'Formulario rellenado', {sinPend: true});
  if (!ok) return false;
  for (const n of hechos) fv.delete(n);                                      // lo que falló se queda: la elección no se pierde ni se guarda a medias sin avisar
  fvPila = fvPila.filter(u => !hechos.has(u.n)); titulo(); pintarSel();
  formAviso = '';
  if (fallos.length) { toast('No se pudo guardar ' + fallos.map(x => '«' + x + '»').join(', ') + ' en este PDF. El resto sí. Tu elección sigue en pantalla: vuelve a elegirla o quítala con Ctrl+Z.'); return false; }
  return true;
}
function borrarFormulario() {
  if (!formN) return toast('Este PDF no tiene campos para rellenar');
  dialogo({titulo: 'Borrar formulario', verbo: 'Borrar todo', peligro: true, ancho: 440, cuerpo: box => {
    campos(box, '<p>Se vaciarán todos los campos: texto, casillas, opciones y listas. Los campos de solo lectura no se tocan.</p><p class="note">Puedes deshacerlo con Ctrl+Z.</p>');
  }, ok: async () => {
    fv = new Map(); fvPila = [];
    return enDoc(async d => {
      const form = d.getForm(), font = await d.embedFont(StandardFonts.Helvetica);
      for (const f of form.getFields()) {
        try {
          if (f.isReadOnly()) continue;
          if (f instanceof PDFCheckBox || f instanceof PDFRadioGroup) { escribirBtn(f, font, ''); continue; }
          if (f instanceof PDFTextField) f.setText(undefined); else if (f instanceof PDFDropdown || f instanceof PDFOptionList) f.clear(); else continue;
          actualizarAp(f, font);
        } catch {}
      }
    }, 'Formulario borrado');
  }});
}
function aplanarFormulario() {
  if (!formN) return toast('Este PDF no tiene campos para rellenar');
  dialogo({titulo: 'Aplanar formulario', verbo: 'Aplanar', ancho: 460, cuerpo: box => {
    campos(box, '<p>Los campos pasan a ser texto fijo en la página: ya no se podrán rellenar ni cambiar.</p><p class="note">Puedes deshacerlo con Ctrl+Z mientras no cierres el documento.</p>');
  }, ok: () => enDoc(async d0 => {
    const r = await aplanarForm(bytes, d0);
    if (r.nivel === 'perdido') throw new Error('no se pudieron aplanar los campos de este PDF');
    if (r.malos.length) setTimeout(() => toast('Estos campos no se pudieron aplanar y se quitaron: ' + r.malos.join(', ') + '.'), 400);
    return r.d.save({updateFieldAppearances: false});
  }, 'Formulario aplanado')});
}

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
  for (const it of red) { if (it.nota) continue; const ov = $('p' + it.i)?._ov; if (ov) ov.querySelector('.red').appendChild(svgRed(it, ov._k)); }
  if (typeof boZonas === 'function') boZonas();
}
function marcarRed(ctx, e) {
  e.preventDefault();
  const a = vistaDe(ctx, e), live = ctx.ov.querySelector('.live'), K = ctx.c._k; let b = a;
  gesto(ctx, e, ev => { b = vistaDe(ctx, ev); live.replaceChildren(svgRed({a, b}, K, .55)); }, ev => {
    live.replaceChildren(); if (!ev || busy || !ctx.pg.isConnected) return;   // la página se rehízo a mitad del arrastre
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
// byte -> carácter 1 a 1 (U+0000..U+00FF). TextDecoder('latin1') NO sirve: en WHATWG es windows-1252 y 27 bytes (0x80, 0x82-0x8C, 0x8E, 0x91-0x9C, 0x9E, 0x9F) no vuelven igual al reescribir.
const bytesATexto = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return s; };
const textoStream = o => {                              // null si no se puede leer: entonces no se poda nada (mejor conservar de más que perder contenido)
  try { const u = o instanceof PDFRawStream ? decodePDFRawStream(o).decode() : o.getUnencodedContents(); return bytesATexto(u); } catch { return null; }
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
      const r0 = ver(o.dict); if (r0) return {t: r0, ref};
      // solo streams que pueden llevar texto visible: Forms (incluye las apariencias de anotaciones) y patrones de mosaico. No el contenido de las
      // páginas (es lo que se conserva), ni fuentes, ICC, XMP ni imágenes (sus tablas llevan licencias y nombres que coinciden por azar).
      if (String(o.dict.get(N('Subtype'))) !== '/Form' && !o.dict.has(N('PatternType'))) continue;
      const s = textoStream(o) ?? '', up = s.toUpperCase();
      const r = terminos.find(t => s.includes(t) || up.includes(h8(t)) || up.includes(h16(t)));
      if (r) return {t: r, ref};
      const ops = new Set(); operandos(s, ops);          // también literales con escapes () y hex, ya decodificados
      const b = crudos.find(t => ops.has(t) || s.includes(t) || up.includes(h8(t)));
      if (b) return {t: b, crudo: true, ref};
    } else { const r = ver(o); if (r) return {t: r, ref}; }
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
  const repetidos = [], cubierto = limpiaTxt(porPag.filter((_, i) => pgs.includes(i)).join('\n'));
  for (let i = 0; i < total; i++) if (!pgs.includes(i) && repetidos.length < 20) {       // un campo o nota de una página conservada que repite algo de lo tapado
    const p = await pdf.getPage(i + 1);
    for (const a of await p.getAnnotations()) for (const v of [a.fieldValue, a.contents, a.contentsObj && a.contentsObj.str].flat()) if (typeof v === 'string' && limpiaTxt(v).length >= 3 && cubierto.includes(limpiaTxt(v))) repetidos.push({t: v.trim(), pagina: i + 1, donde: a.subtype === 'Widget' ? 'en un campo' : 'en una nota'});
  }
  for (const t of lineas) { const k = porPag.findIndex((s, i) => !pgs.includes(i) && s.includes(t)); if (k >= 0) repetidos.push({t, pagina: k + 1}); }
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
  const d1 = await leerPdf(bytesDoc), malos = [];
  try {
    const form = d1.getForm();
    quitarOcultos(d1, form);
    for (const f of form.getFields()) { try { if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(await fuenteDe(d1, f)); } catch { malos.push(f.getName()); try { form.removeField(f); } catch {} } }
    form.flatten({updateFieldAppearances: false});
    return {d: d1, nivel: malos.length ? 'parcial' : 'ok', malos};
  } catch {}
  const d2 = await leerPdf(bytesDoc);
  d2.getPages().forEach(quitarWidgets);
  return {d: d2, nivel: 'perdido', malos: []};
}
// Textos que quedan tapados (para comprobar que el OCR no los reescribe): lo buscado y, en zonas dibujadas a mano, las cadenas que caen dentro de la zona.
const limpiaTxt = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toLowerCase();   // sin tildes ni espacios: el OCR puede partir una palabra distinto
async function textosOcultos(marcas, pgs) {
  const out = [], porClave = new Map();
  for (const m of marcas) if (m.t && limpiaTxt(m.t).length >= 3) { const k = m.i + '\u0000' + m.t; (porClave.get(k) || porClave.set(k, {i: m.i, t: m.t, ids: new Set()}).get(k)).ids.add(m.id); }
  for (const c of porClave.values()) {             // si el mismo texto sale más veces de las que se marcaron, el resto sigue a la vista y el OCR lo leerá: no se puede comprobar
    const tx = limpiaTxt((await textoPagina(pdf, c.i + 1)).items.map(x => x.str).join('')), q = limpiaTxt(c.t);
    let veces = 0; for (let at = tx.indexOf(q); at >= 0; at = tx.indexOf(q, at + q.length)) veces++;
    if (veces <= c.ids.size) out.push({i: c.i, t: c.t});
  }
  for (const i of pgs) {
    const zs = marcas.filter(m => m.i === i && !m.t); if (!zs.length) continue;
    const t = await textoPagina(pdf, i + 1);
    for (const it of t.items) {
      const fs = Math.hypot(it.transform[0], it.transform[1]), s = it.str.trim(); if (!fs || s.replace(/\s/g, '').length < 3) continue;
      const m = pdfjsLib.Util.transform(t.vp.transform, it.transform), x0 = m[4], x1 = m[4] + it.width, y0 = m[5] - fs, y1 = m[5];
      if (zs.some(z => x0 >= Math.min(z.a.x, z.b.x) - 1 && x1 <= Math.max(z.a.x, z.b.x) + 1 && y0 >= Math.min(z.a.y, z.b.y) - 1 && y1 <= Math.max(z.a.y, z.b.y) + 1)) out.push({i, t: s});
    }
  }
  return out;
}
function dondeEsta(fuga, nd) {                        // «(página 6, en un sello)»: la página y el objeto del archivo NUEVO por donde llega hasta lo que se encontró (nunca una página tapada: esas son solo imagen)
  const alcanza = (ini, meta) => {                     // ¿se llega a meta desde ini sin subir a la página ni al padre?
    const vistos = new Set(), pila = [ini];
    while (pila.length) {
      const o = pila.pop();
      if (o instanceof PDFRef) { if (o === meta || String(o) === String(meta)) return true; if (vistos.has(o)) continue; vistos.add(o); pila.push(nd.context.lookup(o)); }
      else if (o instanceof PDFDict) { for (const [k, v] of o.entries()) if (!['Parent', 'P', 'Prev', 'Next', 'Dest'].includes(k.decodeText())) pila.push(v); }
      else if (o instanceof PDFArray) pila.push(...o.asArray());
      else if (o instanceof PDFStream) pila.push(o.dict);
    }
    return false;
  };
  const nom = s => ({Widget: 'un campo', Stamp: 'un sello', FreeText: 'un texto libre', Text: 'una nota', Link: 'un enlace', Highlight: 'un resaltado', Popup: 'una nota emergente'})[s] || 'una anotación' + (s ? ' (' + s + ')' : '');
  try {
    const pgs = nd.getPages();
    for (let i = 0; i < pgs.length; i++) {
      const nodo = pgs[i].node, an = nodo.lookupMaybe(N('Annots'), PDFArray);
      if (an) for (let k = 0; k < an.size(); k++) { if (alcanza(an.get(k), fuga.ref)) { const d = an.lookupMaybe(k, PDFDict); return `la página ${i + 1}, en ${nom(d && d.has(N('Subtype')) ? String(d.get(N('Subtype'))).slice(1) : '')}`; } }
      const c = nodo.get(N('Contents')); if (c && alcanza(c, fuga.ref)) return `la página ${i + 1}, en el contenido de la página`;
      const r = nodo.get(N('Resources')); if (r && alcanza(r, fuga.ref)) {
        const xo = nodo.Resources() && nodo.Resources().lookupMaybe(N('XObject'), PDFDict);
        if (xo) for (const [k, v] of xo.entries()) if (/^FlatWidget/.test(k.decodeText()) && alcanza(v, fuga.ref)) return `la página ${i + 1}, en un campo aplanado`;
        return `la página ${i + 1}, en un recurso de la página (una imagen, un formulario o una capa)`;
      }
    }
    const campos = nd.catalog.get(N('AcroForm')); if (campos && alcanza(campos, fuga.ref)) return 'un campo de formulario';
  } catch {}
  return '';
}
async function aplicarRed() {
  const pgs = [...new Set(red.map(m => m.i))].sort((a, b) => a - b);
  if (!pgs.length) return;
  const de = docN;                                      // las zonas son de ESTE documento: si llega otro con el cuadro abierto, no se aplican al nuevo
  const perd = [], meta = [], extra = []; let rep = [];
  try {                                                 // qué se pierde en este documento concreto (se prueba todo sobre una copia)
    const src = await leerPdf(bytes, {updateMetadata: false}), cat = src.catalog, nm = cat.lookupMaybe(N('Names'), PDFDict);
    for (const [k, t] of [['Outlines', 'marcadores'], ['PageLabels', 'etiquetas de página'], ['Metadata', 'metadatos XMP'], ['OCProperties', 'capas (las que estaban ocultas pasarán a verse)'], ['AcroForm', 'campos de formulario (se aplanan: quedan como texto fijo)']]) if (cat.has(N(k))) perd.push(t);
    if (nm && nm.has(N('EmbeddedFiles'))) perd.push('archivos adjuntos');
    for (const [t, v] of [['Título', src.getTitle()], ['Autor', src.getAuthor()], ['Asunto', src.getSubject()], ['Palabras clave', src.getKeywords()]]) if (v) meta.push(`${t}: «${v.length > 60 ? v.slice(0, 60) + '…' : v}»`);
    if (cat.has(N('AcroForm'))) {
      const r = await aplanarForm(bytes, await leerPdf(bytes));
      if (r.nivel === 'perdido') extra.push('No se pueden aplanar los campos de este PDF: los valores de los campos de las páginas no tapadas se perderán.');
      else if (r.malos.length) extra.push('Estos campos no se pueden aplanar y se perderán: ' + r.malos.join(', ') + '.');
    }
    rep = (await terminosTapados(pgs, src.getPageCount(), src)).repetidos;
  } catch {}
  dialogo({titulo: 'Ocultar información', verbo: 'Aplicar redacción', peligro: true, cuerpo: box => {
    campos(box, `<p class="warn"><b>Las páginas marcadas se convertirán en imagen:</b> el texto de esas páginas dejará de poder seleccionarse o buscarse. No se puede deshacer después de guardar.</p>
      <p id="r-n"></p><p class="note" id="r-p"></p><p class="note" id="r-m"></p><p class="note" id="r-x"></p><p class="note" id="r-r"></p>
      <label class="rad"><input type="checkbox" id="r-meta">Quitar también los datos del archivo (título, autor, asunto, palabras clave, XMP)</label>
      <label class="rad"><input type="checkbox" id="r-ocr">Volver a hacer buscable el resto de la página (OCR)</label>
      <p class="note" id="r-ocrn">Con el OCR, el texto que no tapaste se podrá buscar y copiar otra vez. Se reconoce sobre la imagen ya tapada, así que lo oculto no vuelve. Tarda unos segundos por página y puede equivocar alguna letra.</p>`);
    const ocultosT = red.map(z => z.t).filter(Boolean), nm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
    $('r-meta').checked = ocultosT.some(t => meta.some(m => nm(m).includes(nm(t))));      // si un dato ocultado sale en los datos del archivo, se propone quitarlos
    $('r-n').textContent = `${red.length === 1 ? '1 zona' : red.length + ' zonas'} en ${pgs.length === 1 ? 'la página' : 'las páginas'} ${pgs.map(i => i + 1).join(', ')}.`;
    $('r-p').textContent = 'También se quitan las anotaciones de esas páginas. En el documento se pierde: ' + (perd.length ? perd.join(', ') : 'nada más que las anotaciones') + '. El JavaScript del PDF se conserva.';
    $('r-m').textContent = meta.length ? 'Se conservan estos datos del archivo; revísalos por si dicen algo privado. ' + meta.join(' · ') : '';
    $('r-x').textContent = extra.join(' ');
    const pp = [...new Set(rep.filter(r => !r.donde).map(r => r.pagina))], rep0 = rep.find(r => !r.donde);
    const con = rep.filter(r => r.donde);          // lo que se repite en un campo o nota de una página que no se tapa
    $('r-r').textContent = (pp.length ? `Parte del texto tapado aparece también en ${pp.length === 1 ? 'la página' : 'las páginas'} ${pp.slice(0, 5).join(', ')} (por ejemplo «${rep0.t.slice(0, 40)}»). Si debe ocultarse, tapa también esa parte.` : '')
      + (con.length ? (pp.length ? ' ' : '') + con.slice(0, 3).map(r => `«${r.t.slice(0, 40)}» también aparece en la página ${r.pagina} (${r.donde}), que no se tapa.`).join(' ') : '');
  }, ok: async () => {
    const marcas = red.slice(), n = pgs.length, sinMeta = $('r-meta').checked, conOcr = $('r-ocr').checked;
    let avisoF = '', abortar = false, aviso0 = '';
    if (conOcr) { await ocrCargar(); $('tcancel').disabled = false; dtAbort = () => { abortar = true; api.ocrCancel(); }; }
    const ocultos = conOcr ? await textosOcultos(marcas, pgs) : [];
    if (docN !== de) return 'Se abrió otro documento: estas zonas eran del anterior. No se ocultó nada.';
    const hecho = await editar(async d0 => {
      const total = d0.getPageCount(), nd = await crearPdf(), limpias = [...Array(total).keys()].filter(i => !pgs.includes(i));
      const js = leerJS(d0);
      const infoV = [['Title', d0.getTitle()], ['Author', d0.getAuthor()], ['Subject', d0.getSubject()], ['Keywords', d0.getKeywords()]];
      const T = await terminosTapados(pgs, total, d0);   // antes de aplanar: lee las páginas tal como están
      if (!sinMeta) for (const [f, v] of infoV) if (v) ponerInfo(nd, f, v);   // «Quitar también los datos del archivo»: no se copian el título, autor, asunto ni palabras clave
      const fo = await aplanarForm(bytes, d0), d = fo.d;   // un widget arrastraría su /Parent y con él los /Kids (y el valor) de la página tapada
      if (fo.nivel === 'perdido') avisoF = ' Los valores de los campos de las páginas no tapadas se han perdido.';
      else if (fo.malos.length) avisoF = ' Estos campos no se pudieron aplanar y se quitaron: ' + fo.malos.join(', ') + '.';
      limpias.forEach(i => { sinSaltos(d.getPage(i)); limpiarAnotaciones(d.getPage(i)); });
      const copias = await nd.copyPages(d, limpias); let c = 0;
      let pdfF; try { pdfF = await abrirPdfjs(await d.save()); } catch { throw aviso('No pude preparar las páginas que vas a tapar (los campos del formulario no se dejaron aplanar). No apliqué nada.'); }   // las páginas tapadas se dibujan desde el documento con los campos ya aplanados: sus valores son contenido de la página y se quedan; lo privado ya va tapado en negro
      const ocrRes = []; let hechas = 0;
      if (conOcr) { const ini = await api.ocrInit(OCR_IDIOMAS.some(x => x[0] === cfg.ocrLang) ? cfg.ocrLang : 'spa'); if (ini.error) throw aviso(ini.error); }
      try {
      for (let i = 0; i < total; i++) {
        if (!pgs.includes(i)) { nd.addPage(copias[c++]); continue; }
        const p = await pdfF.getPage(i + 1), b = p.getViewport({scale: 1}), s = Math.min(200 / 72, 6000 / Math.max(b.width, b.height)), vp = p.getViewport({scale: s});
        const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await p.render({canvasContext: cx, viewport: vp, background: '#fff', annotationMode: pdfjsLib.AnnotationMode.DISABLE}).promise;   // sin anotaciones ni campos: su apariencia (un nombre en un campo, un sello) no puede quedar pegada en la imagen
        cx.fillStyle = '#000';
        for (const m of marcas) if (m.i === i) cx.fillRect(Math.min(m.a.x, m.b.x) * s, Math.min(m.a.y, m.b.y) * s, Math.abs(m.b.x - m.a.x) * s, Math.abs(m.b.y - m.a.y) * s);
        if (conOcr) {                                   // el OCR lee la imagen YA tapada: lo oculto no puede volver a salir
          $('tok').textContent = `Reconociendo ${++hechas} de ${n}…`;
          const png = await new Promise(r => cv.toBlob(r, 'image/png')); if (!png) throw new Error('no se pudo preparar la página ' + (i + 1));
          const rr = await api.ocrPage(new Uint8Array(await png.arrayBuffer()));
          if (abortar || rr.cancelado) throw aviso('Cancelaste el reconocimiento. No cambié nada.');
          if (rr.error) throw aviso(rr.error);
          if (!rr.timeout) { const pal = ocrPalabras(vp, rr.lineas); if (pal.length) ocrRes.push({i, pal}); }
          else aviso0 = ' El reconocimiento de la página ' + (i + 1) + ' tardó demasiado: esa página queda sin texto.';
        }
        const jpg = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); if (!jpg) throw new Error('no se pudo crear la imagen de la página ' + (i + 1));
        const g = geom(d.getPage(i)), np = nd.addPage([g.w, g.h]), [x, y] = aPdf(g, 0, 0);
        np.setMediaBox(g.x0, g.y0, g.w, g.h); np.setRotation(degrees(g.r));
        np.drawImage(await nd.embedJpg(new Uint8Array(await jpg.arrayBuffer())), {x, y, width: g.W, height: g.H, rotate: degrees(g.r)}); cv.width = cv.height = 0;
      }
      } finally { if (pdfF) pdfF.destroy(); if (conOcr) await api.ocrEnd().catch(() => {}); }
      if (ocrRes.length) await ocrAplicar(nd, ocrRes);   // texto invisible de lo que NO se tapó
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
      if (fuga) throw new Error(`el texto ${fuga.crudo ? 'de una página tapada' : '«' + fuga.t.slice(0, 40) + '» de una página tapada'} seguiría dentro del archivo${dondeEsta(fuga, nd) ? ', en ' + dondeEsta(fuga, nd) : ' (en un formulario, una anotación, una capa o un recurso compartido)'}. No apliqué nada. ${pista}`);
      const out = await nd.save({updateFieldAppearances: false});
      const chk = await pdfjsLib.getDocument({data: out.slice(), isEvalSupported: false}).promise;   // comprobación: esas páginas ya no tienen texto
      try {
        if (chk.numPages !== total) throw new Error('el resultado no tiene las mismas páginas');
        for (const i of pgs) {
          const tx = (await (await chk.getPage(i + 1)).getTextContent()).items.map(t => t.str).join(' ');
          if (!conOcr) { if (tx.trim()) throw new Error(`el texto de la página ${i + 1} seguía en el archivo, así que no apliqué nada`); continue; }
          const plano = limpiaTxt(tx);
          const h = ocultos.find(o => o.i === i && plano.includes(limpiaTxt(o.t)));
          if (h) throw new Error(`el reconocimiento volvió a escribir «${h.t.slice(0, 30)}» en la página ${i + 1}, así que no apliqué nada`);
        }
      } finally { chk.destroy(); }
      red = [];                                       // ya verificado: cargar() no debe volver a pintar las marcas
      return out;
    }, n === 1 ? 'Información oculta en 1 página' : `Información oculta en ${n} páginas`, {redaccion: true});
    if (!hecho) { if (!red.length && docN === de) red = marcas; return editar.err || 'No se pudo aplicar la redacción.'; }
    pintarRed(); pintarSel(); titulo(); if (tool === 'ocultar') setTool(null);
    avisoF += aviso0;
    if (avisoF) toast((n === 1 ? 'Información oculta en 1 página.' : `Información oculta en ${n} páginas.`) + avisoF, 'Deshacer', deshacer);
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
let cmpP = null;
let ofP = null;
const oficinaCargar = () => ofP ||= cargarScript('oficina.js').catch(e => { ofP = null; throw e; });
const oficinaCmd = hacer(async () => { await oficinaCargar(); await oficinaDialogo(); });
const convertirCargar = () => cvP ||= extraerCargar().then(() => cargarScript('tablas.js')).then(() => cargarScript('texto-md.js')).then(() => cargarScript('convertir.js')).catch(e => { cvP = null; throw e; });
let cvP = null;
let wdP = null;
const wordCargar = () => wdP ||= convertirCargar().then(() => cargarScript('word-nucleo.js')).then(() => cargarScript('word.js')).catch(e => { wdP = null; throw e; });
let paP = null;
const pdfaCargar = () => paP ||= convertirCargar().then(() => cargarScript('pdfa.js')).catch(e => { paP = null; throw e; });
const pdfaCmd = hacer(async () => { if (!pdf) return; await pdfaCargar(); if (!await aplicarTodo()) return; await pdfaDialogo(); });
const wordCmd = hacer(async () => { if (!pdf) return; await wordCargar(); if (!await aplicarTodo()) return; await wordDialogo(); });
let xlP = null;
const excelCargar = () => xlP ||= convertirCargar().then(() => cargarScript('excel-nucleo.js')).then(() => cargarScript('excel.js')).catch(e => { xlP = null; throw e; });
const excelCmd = hacer(async () => { if (!pdf) return; await excelCargar(); if (!await aplicarTodo()) return; await excelDialogo(); });
const convertirCmd = nombre => hacer(async () => { if (!pdf) return; await convertirCargar(); if (!await aplicarTodo()) return; globalThis[nombre](); });
const comprimirCargar = () => cmpP ||= extraerCargar().then(() => cargarScript('comprimir.js')).catch(e => { cmpP = null; throw e; });
const comprimir = hacer(async () => { if (!pdf) return; await comprimirCargar(); comprimirDialogo(); });
async function reparar() {                             // elige un archivo (puede no abrirse) y lo repara; no hace falta tener un documento abierto
  if (!await confirmarCambios()) return;
  const r = await api.openFiles({filtro: 'pdf', multi: false}); if (!r) return;
  if (!r.files.length) return toast(r.errors[0] || 'No se pudo leer ese archivo.');
  await comprimirCargar(); repararDialogo(r.files[0], false);
}
const repararCmd = hacer(reparar);
const ofrecerReparar = hacer(async f => { await comprimirCargar(); repararDialogo(f, true); });

// --- menú Herramientas: paleta con búsqueda ---
// Una sola lista con TODAS las acciones y herramientas. El campo de arriba la filtra (sin importar tildes ni mayúsculas); flechas y Intro la manejan.
// Para añadir una: entrada en CMD. g = sección, k = atajo que se muestra, kw = otras palabras que la encuentran,
// edita = no se puede con un PDF en solo lectura, libre = no necesita PDF abierto, ok()/no = condición y motivo si no se cumple.
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const usarTool = t => () => tool !== t && setTool(t);
const CMD = [
  {g: 'Archivo', ic: 'printer', t: 'Imprimir', d: 'Imprime todo el documento, la página actual o un rango.', k: 'Ctrl+P', f: () => imprimir(), kw: 'impresora papel'},
  {g: 'Archivo', ic: 'compare', t: 'Comparar con otro PDF…', d: 'Pon el documento abierto junto a otra versión y mira qué cambió: palabras, páginas añadidas, borradas o movidas.', f: compararCmd(false), kw: 'diferencias versiones cambios diff comparar revisar'},
  {g: 'Archivo', ic: 'compare', t: 'Comparar dos PDF…', d: 'Elige dos archivos y compáralos sin abrirlos.', f: compararCmd(true), libre: true, kw: 'diferencias versiones cambios diff'},
  {g: 'Archivo', ic: 'info', t: 'Propiedades', d: 'Título, autor y datos del archivo.', k: 'Ctrl+D', f: () => propiedades(), edita: true, kw: 'metadatos autor titulo'},
  {g: 'Anotar', ic: 'hl', t: 'Resaltar', d: 'Marca texto con color de resaltador.', k: 'H', f: usarTool('resaltar'), edita: true},
  {g: 'Anotar', ic: 'pen', t: 'Dibujar a mano', d: 'Traza a mano alzada sobre la página.', k: 'D', f: usarTool('dibujar'), edita: true, kw: 'lapiz boligrafo'},
  {g: 'Anotar', ic: 'shapes', t: 'Formas', d: 'Rectángulo, elipse, línea o flecha.', k: 'R', f: usarTool('forma'), edita: true, kw: 'rectangulo elipse flecha linea'},
  {g: 'Anotar', ic: 'text', t: 'Añadir texto', d: 'Escribe texto en cualquier sitio de la página.', k: 'T', f: usarTool('texto'), edita: true},
  {g: 'Anotar', ic: 'note', t: 'Nota adhesiva', d: 'Deja un comentario en la página.', k: 'N', f: usarTool('nota'), edita: true, kw: 'comentario'},
  {g: 'Anotar', ic: 'sign', t: 'Firmar', d: 'Dibuja, escribe o sube una foto de tu firma y colócala donde quieras.', k: 'S', f: usarTool('firmar'), edita: true, kw: 'firma electronica imagen foto fondo'},
  {g: 'Anotar', ic: 'sign', t: 'Poner mis iniciales', d: 'Colócalas en una página o en todas.', f: () => { firmaTipo = 'iniciales'; if (tool === 'firmar') { firmaTipo = 'firma'; abrirFirma('iniciales'); } else setTool('firmar'); }, edita: true, kw: 'rubrica'},
  {g: 'Anotar', ic: 'sign', t: 'Poner mi nombre', d: 'Tu nombre en letra clara.', f: () => { firmaTipo = 'nombre'; if (tool === 'firmar') { firmaTipo = 'firma'; abrirFirma('nombre'); } else setTool('firmar'); }, edita: true},
  {g: 'Anotar', ic: 'calendar', t: 'Poner la fecha', d: 'Una fecha en el formato que elijas.', f: () => { firmaTipo = 'fecha'; if (tool === 'firmar') { firmaTipo = 'firma'; abrirFirma('fecha'); } else setTool('firmar'); }, edita: true, kw: 'sello de fecha hoy'},
  {g: 'Anotar', ic: 'image', t: 'Insertar imagen', d: 'Pon un PNG o JPG sobre la página.', k: 'I', f: usarTool('imagen'), edita: true, kw: 'foto'},
  {g: 'Anotar', ic: 'redact', t: 'Ocultar información', d: 'Tapa datos privados de verdad: el texto de debajo desaparece.', k: 'O', f: usarTool('ocultar'), edita: true, kw: 'redactar censurar tachar'},
  {g: 'Anotar', ic: 'redact', t: 'Buscar qué ocultar…', d: 'Busca palabras o datos (correos, teléfonos, DNI, IBAN…) y los marca para ocultarlos.', f: hacer(async () => { setTool('ocultar'); if (tool !== 'ocultar') return; await boCargar(); boAbrir(); }), edita: true, kw: 'redactar censurar buscar datos correo telefono dni iban tarjeta privados'},
  {g: 'Formularios', ic: 'form', t: 'Editar formulario', d: 'Crea campos nuevos o cambia los que ya tiene el PDF.', k: 'F', f: usarTool('formulario'), edita: true, kw: 'campos'},
  {g: 'Formularios', ic: 'trash', t: 'Borrar formulario', d: 'Vacía todos los campos que has rellenado.', f: () => borrarFormulario(), edita: true, ok: () => formN > 0, no: 'Este PDF no tiene campos para rellenar.'},
  {g: 'Formularios', ic: 'check', t: 'Aplanar formulario', d: 'Convierte los campos en texto fijo.', f: () => aplanarFormulario(), edita: true, ok: () => formN > 0, no: 'Este PDF no tiene campos para rellenar.'},
  {g: 'Proteger', ic: 'lock', t: 'Proteger con contraseña', d: 'Cifra el PDF (AES-256) con una contraseña y permisos opcionales.', f: () => protegerPdf(), edita: true, kw: 'cifrar clave password seguridad permisos'},
  {g: 'Proteger', ic: 'unlock', t: 'Quitar la protección', d: 'Guarda este PDF sin contraseña ni restricciones.', f: () => quitarProteccion(), edita: true, ok: () => !!cif, no: 'Este PDF no tiene contraseña.', kw: 'descifrar clave password'},
  {g: 'Organizar', ic: 'plus', t: 'Unir PDF…', d: 'Junta varios PDF en uno: ordénalos, elige páginas y crea marcadores.', f: () => unir(), libre: true, edita: true, kw: 'juntar combinar fusionar merge'},
  {g: 'Organizar', ic: 'plus', t: 'Insertar PDF…', d: 'Mete las páginas de otro PDF antes o después de una página.', f: () => insertarAqui(curPage), edita: true, kw: 'insertar anadir paginas de otro pdf'},
  {g: 'Organizar', ic: 'grid', t: 'Organizar páginas (cuadrícula)', d: 'Ver todas las páginas en una cuadrícula grande para ordenarlas.', f: () => cuadricula(), kw: 'miniaturas ordenar mover vista cuadricula'},
  {g: 'Organizar', ic: 'scissors', t: 'Dividir PDF…', d: 'Parte el PDF por rangos, cada N páginas, por marcadores o en pares e impares.', f: () => dividir(), edita: true, kw: 'separar partir cortar dividir rangos'},
  {g: 'Organizar', ic: 'extract', t: 'Extraer páginas…', d: 'Guarda unas páginas (por ejemplo 2, 5-9) como un PDF nuevo.', f: () => extraer(), edita: true, kw: 'sacar copiar rango paginas'},
  {g: 'Organizar', ic: 'trash', t: 'Borrar páginas…', d: 'Quita páginas por rango o las que estén en blanco.', f: () => borrarRango(), edita: true, kw: 'eliminar quitar rango blanco vacias'},
  {g: 'Organizar', ic: 'rotate', t: 'Girar a la derecha', d: 'Gira 90° las páginas elegidas (o la actual).', k: 'Ctrl+R', f: () => rotar(), edita: true, kw: 'rotar'},
  {g: 'Organizar', ic: 'rotatel', t: 'Girar a la izquierda', d: 'Gira 90° a la izquierda las páginas elegidas (o la actual).', k: 'Ctrl+Mayús+R', f: () => girarIzq(), edita: true, kw: 'rotar'},
  {g: 'Organizar', ic: 'rotate180', t: 'Girar 180°', d: 'Da la vuelta a las páginas elegidas (o la actual).', f: () => girar180(), edita: true, kw: 'rotar al reves'},
  {g: 'Organizar', ic: 'reverse', t: 'Invertir el orden de las páginas', d: 'La última página pasa a ser la primera.', f: () => invertir(), edita: true, kw: 'reves ordenar al revez'},
  {g: 'Modificar el documento', ic: 'crop', t: 'Recortar páginas', d: 'Quita márgenes arrastrando un cuadro sobre la página.', f: () => recortar(), edita: true, kw: 'cortar margenes recorte cropbox'},
  {g: 'Modificar el documento', ic: 'expand', t: 'Ajustar a A4 o Carta', d: 'Cambia el tamaño del papel y reescala el contenido.', f: () => ajustarAPapel(), edita: true, kw: 'tamaño papel escalar letter'},
  {g: 'Modificar el documento', ic: 'stamp', t: 'Marca de agua', d: 'Pon un texto o una imagen sobre las páginas, como «Borrador» o tu logotipo.', f: () => marcaAgua(), edita: true, kw: 'texto imagen sello borrador confidencial logo mosaico'},
  {g: 'Modificar el documento', ic: 'stamp', t: 'Quitar marcas de agua de Mi PDF', d: 'Quita las marcas de agua que pusiste con Mi PDF.', f: () => quitarMarcasMarca(), edita: true, kw: 'borrar eliminar sello borrador'},
  {g: 'Modificar el documento', ic: 'hash', t: 'Números de página y pie', d: 'Numera las páginas o añade un encabezado.', f: () => numeros(), edita: true, kw: 'encabezado pie paginacion'},
  {g: 'Modificar el documento', ic: 'bolt', t: 'Comprimir PDF', d: 'Reduce el tamaño del archivo: baja la resolución de las imágenes y quita lo que sobra.', f: () => comprimir(), edita: true, kw: 'optimizar comprimir reducir tamaño peso linealizar'},
  {g: 'Modificar el documento', ic: 'bolt', t: 'Reparar PDF…', d: 'Intenta recuperar un PDF dañado que no se abre bien.', f: () => repararCmd(), libre: true, kw: 'dañado roto corrupto recuperar arreglar'},
  {g: 'Texto', ic: 'scan', t: 'Reconocer texto (OCR)', d: 'Hace buscable y seleccionable el texto de un PDF escaneado, sin salir de tu computadora.', f: () => ocrAbrir(), edita: true, kw: 'ocr escaneado escaner reconocer texto imagen buscar copiar'},
  {g: 'Texto', ic: 'notext', t: 'Quitar texto', d: 'Borra solo las letras de las páginas y deja imágenes, sellos, logotipos y dibujos.', f: () => extraerHerr('quitarTextoDialogo')(), edita: true, kw: 'borrar eliminar texto letras limpiar sin texto marca de agua'},
  {g: 'Convertir', ic: 'mdfile', t: 'Word, Excel o HTML a PDF…', d: 'Convierte archivos .docx, .xlsx o .html en PDF, sin Office y sin Internet.', f: () => oficinaCmd(), libre: true, kw: 'word excel docx xlsx html htm pagina web documento hoja de calculo office convertir a pdf doc xls'},
  {g: 'Convertir', ic: 'pptx', t: 'PowerPoint a PDF', d: '', f: () => {}, libre: true, ok: () => false, no: 'Sin PowerPoint no se puede convertir bien. Ábrelo en PowerPoint, Google Slides o la app de tu móvil y expórtalo a PDF.', kw: 'pptx ppt presentacion diapositivas convertir a pdf'},
  {g: 'Convertir', ic: 'mdfile', t: 'PDF a Markdown o texto', d: 'Saca el texto con títulos, listas, tablas y enlaces en un archivo .md o .txt, o cópialo. Sin IA.', f: convertirCmd('convertirTextoDialogo'), kw: 'markdown md texto txt convertir exportar extraer tablas titulos pdf a texto'},
  {g: 'Convertir', ic: 'archivo', t: 'PDF a PDF/A (archivar, beta)', d: 'Crea una copia PDF/A-2b para archivar, comprobada por Mi PDF, con un informe de lo que cambia. Está en beta.', f: () => pdfaCmd(), kw: 'pdfa pdf/a archivo archivar conservar juzgado administracion convertir'},
  {g: 'Convertir', ic: 'docx', t: 'PDF a Word (beta)', d: 'Crea un .docx para editar, con títulos, listas, tablas e imágenes. Está en beta.', f: () => wordCmd(), kw: 'word docx documento convertir exportar editar texto'},
  {g: 'Convertir', ic: 'xlsx', t: 'PDF a Excel (beta)', d: 'Saca las tablas a un archivo .xlsx con números y fechas de verdad. Las revisas antes de guardar.', f: () => excelCmd(), kw: 'excel xlsx hoja de calculo tablas convertir exportar celdas numeros'},
  {g: 'Convertir', ic: 'pptx', t: 'PDF a PowerPoint', d: 'Crea una presentación .pptx con una diapositiva por página: idéntica (imagen) o con texto editable (beta).', f: convertirCmd('convertirPptxDialogo'), kw: 'powerpoint pptx presentacion diapositivas convertir exportar'},
  {g: 'Imágenes', ic: 'images', t: 'Extraer imágenes', d: 'Saca las fotos, logotipos y sellos que son imágenes dentro del PDF.', f: () => extraerHerr('imagenesDialogo')(), kw: 'extraer imagenes fotos logo sello guardar jpg png'},
  {g: 'Imágenes', ic: 'crop', t: 'Recortar zona como imagen', d: 'Guarda un logotipo, sello o dibujo como PNG transparente, sin texto.', f: () => extraerHerr('zonaDialogo')(), kw: 'recortar zona logo sello marca de agua dibujo vectorial png transparente captura'},
  {g: 'Imágenes', ic: 'download', t: 'Exportar páginas sin texto', d: 'Guarda páginas como PNG sin letras y con fondo transparente.', f: () => extraerHerr('paginaSinTextoDialogo')(), kw: 'png sin texto transparente fondo'},
  {g: 'Imágenes', ic: 'download', t: 'Exportar como imágenes', d: 'Guarda páginas como imágenes JPG o PNG, a la resolución que elijas.', f: exportarPng, kw: 'png jpg jpeg guardar paginas convertir imagen'},
  {g: 'Imágenes', ic: 'images', t: 'Crear PDF desde imágenes', d: 'Junta fotos o capturas (JPG, PNG, WEBP, BMP, GIF) en un PDF nuevo.', f: imagenesAPdf(false), libre: true, kw: 'fotos jpg png'},
  {g: 'Imágenes', ic: 'imgplus', t: 'Añadir imágenes como páginas', d: 'Pon cada imagen en una página nueva, al final.', f: imagenesAPdf(true), edita: true},
  {g: 'Avanzado', ic: 'code', t: 'Ver JavaScript', d: 'Mira, cambia o quita el código que lleva el PDF por dentro.', f: () => abrirJS(), edita: true, kw: 'js scripts codigo'}
];
let hVis = [], hAct = -1;
function pintarHerr(q = '') {
  const lista = $('hlist'); lista.replaceChildren(); hVis = [];
  const w = norm(q).split(/\s+/).filter(Boolean); let grupo = null, box = null;
  for (const it of CMD) {
    if (!w.every(x => norm(`${it.t} ${it.d} ${it.kw || ''} ${it.g}`).includes(x))) continue;
    if (it.g !== grupo) {
      grupo = it.g; box = document.createElement('div'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', grupo);
      box.appendChild(Object.assign(document.createElement('h3'), {textContent: grupo, 'aria-hidden': 'true'})); lista.appendChild(box);
    }
    const puede = it.libre || !!pdf, ro = puede && it.edita && !!soloLectura, extra = puede && !ro && it.ok && !it.ok(), dis = !puede || ro || extra;
    const o = document.createElement('div'), s = document.createElement('span'), b = document.createElement('b');
    o.className = 'ho'; o.id = 'ho' + hVis.length; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', 'false'); if (dis) o.setAttribute('aria-disabled', 'true');
    o.innerHTML = icono(it.ic); b.textContent = it.t;
    if (it.k) b.appendChild(Object.assign(document.createElement('kbd'), {textContent: it.k}));
    s.append(b, Object.assign(document.createElement('small'), {textContent: !puede ? 'Abre antes un PDF.' : ro ? 'Este PDF está en solo lectura.' : extra ? it.no : it.d}));
    o.appendChild(s);
    const k = hVis.length; o.onmousemove = () => { if (hAct !== k) marcarH(k); }; o.onclick = () => activarH(k);
    box.appendChild(o); hVis.push({it, el: o, dis});
  }
  $('hvacio').hidden = hVis.length > 0;
  marcarH(hVis.findIndex(v => !v.dis));
}
function marcarH(k) {
  hAct = k;
  hVis.forEach((v, j) => v.el.setAttribute('aria-selected', j === k));
  if (k >= 0) { hVis[k].el.scrollIntoView({block: 'nearest'}); $('hq').setAttribute('aria-activedescendant', hVis[k].el.id); } else $('hq').removeAttribute('aria-activedescendant');
}
function activarH(k) {
  const v = hVis[k]; if (!v || v.dis) return;
  cerrarHerr(false); v.it.f();
}
function pasoH(d) {
  if (!hVis.length) return;
  let k = hAct; for (let n = 0; n < hVis.length; n++) { k = (k + d + hVis.length) % hVis.length; if (!hVis[k].dis) return marcarH(k); }
}
function abrirHerr() {
  const m = $('herr'); $('hq').value = ''; pintarHerr();
  m.hidden = false; $('bherr').setAttribute('aria-expanded', 'true');
  const r = $('bherr').getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = r.bottom + 6 + 'px';
  $('hq').focus();
}
function cerrarHerr(foco = true) {
  const m = $('herr'); if (m.hidden) return;
  m.hidden = true; $('bherr').setAttribute('aria-expanded', 'false'); if (foco) $('bherr').focus();
}
$('bherr').onclick = () => $('herr').hidden ? abrirHerr() : cerrarHerr();
$('hq').oninput = () => pintarHerr($('hq').value);
$('herr').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarHerr(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); pasoH(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); pasoH(-1); }
  else if (e.key === 'Home' && e.target !== $('hq')) { e.preventDefault(); pasoH(1); }
  else if (e.key === 'Enter') { e.preventDefault(); activarH(hAct); }
  else if (e.key === 'Tab') { e.preventDefault(); cerrarHerr(); }
});
document.addEventListener('pointerdown', e => { if (!$('herr').hidden && !$('herr').contains(e.target) && !$('bherr').contains(e.target)) cerrarHerr(false); }, true);
addEventListener('blur', () => cerrarHerr(false));

// ---------- PDF con contraseña ----------
const dec1 = new TextDecoder('latin1'), reEnc = /\/Encrypt\s*(?:\d+\s+\d+\s+R|<<)/;
const esCifrado = b => reEnc.test(dec1.decode(b.subarray(Math.max(0, b.length - 16384)))) || reEnc.test(dec1.decode(b.subarray(0, 4096)));   // /Encrypt en el trailer (al final; al principio si está linealizado)
const DC = $('dclave');
function pedirClave(nombre, incorrecta) {              // texto de la contraseña, o null si cancela
  return new Promise(res => {
    $('clinfo').textContent = `«${nombre}» está protegido. Escribe la contraseña para abrirlo.`;
    const pw = $('clpw'); pw.value = ''; pw.type = 'password'; pw.setAttribute('aria-invalid', !!incorrecta);
    $('clver').setAttribute('aria-pressed', 'false'); $('clver').setAttribute('aria-label', 'Mostrar la contraseña'); $('clver').title = 'Mostrar la contraseña';
    $('clerr').textContent = incorrecta ? 'La contraseña no es correcta. Revisa las mayúsculas e inténtalo otra vez.' : '';
    let hecho = false; const fin = v => { if (hecho) return; hecho = true; if (DC.open) DC.close(); res(v); };
    $('clform').onsubmit = e => { e.preventDefault(); if (!pw.value) { $('clerr').textContent = 'Escribe la contraseña.'; pw.setAttribute('aria-invalid', 'true'); pw.focus(); return; } fin(pw.value); };
    $('clno').onclick = () => fin(null); DC.oncancel = () => fin(null);
    if (pedirClave.fin) pedirClave.fin(null); pedirClave.fin = fin;
    DC.showModal(); pw.focus();
  });
}
$('clver').onclick = () => {
  const ver = $('clpw').type === 'password'; $('clpw').type = ver ? 'text' : 'password';
  $('clver').setAttribute('aria-pressed', ver); $('clver').setAttribute('aria-label', ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'); $('clver').title = ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña';
};
const RO_MSG = 'Este PDF está protegido con contraseña: puedes leerlo, buscar en él e imprimirlo, pero no editarlo ni guardarlo con cambios.';
async function pdfjsAbre(data, clave) {                // true | false (contraseña mala) ; lanza otros errores
  try { const d = await pdfjsLib.getDocument({data: data.slice(), password: clave, isEvalSupported: false}).promise; d.destroy(); return true; }
  catch (e) { if (e && e.name === 'PasswordException') return false; throw e; }
}
// Quita la protección para poder editar: primero prueba sin contraseña (PDF con solo restricciones), luego pide la contraseña las veces que haga falta.
// Devuelve {data, cif, ro, clave} o null si cancela. Si qpdf no está disponible, abre en solo lectura (nunca se escribe un PDF cifrado con pdf-lib).
async function descifrar(f) {
  let pw = '', intento = 0;
  for (;;) {
    const r = await api.qpdfDecrypt({data: f.data, password: pw});
    if (r && r.error === 'clave') { const p = await pedirClave(f.name, intento++ > 0); if (p === null) return null; pw = p; continue; }
    if (r && r.data) {
      let c = null, aviso = '';
      if (r.info) {
        c = {abrir: pw, info: r.info, mantener: null};
        if (r.rol === 'owner' && pw) {                  // se abrió con la contraseña de propietario: esa es la de propietario, y la de apertura original no se conoce
          c.owner = pw;
          if (r.abrirOrig !== undefined) c.abrir = r.abrirOrig;
          else aviso = 'Lo abriste con la contraseña de propietario. Si lo guardas con contraseña, esa misma servirá para abrirlo; usa «Cambiar la contraseña» si quieres otra para abrirlo.';
        }
      }
      return {data: new Uint8Array(r.data), cif: c, ro: '', clave: undefined, aviso};
    }
    break;                                             // qpdf no disponible o falló: solo lectura con pdf.js
  }
  let clave;
  for (;;) {
    if (await pdfjsAbre(f.data, clave)) return {data: f.data, cif: null, ro: RO_MSG, clave};
    const p = await pedirClave(f.name, clave !== undefined); if (p === null) return null; clave = p;
  }
}
function pintarAviso() {
  $('ro').hidden = !soloLectura; $('ro').textContent = soloLectura; document.body.classList.toggle('ro', !!soloLectura);
}

// ---------- OCR: aviso de PDF escaneado y carga perezosa de la pantalla ----------
// ocr-ui.js (diálogo, render a 300 ppp, capa de texto) y el motor del proceso principal solo se cargan al usar el OCR.
const ocrNo = new Set();                                 // documentos cuyo aviso se descartó (solo esta sesión)
let ocrP = null;
const ocrCargar = () => ocrP ||= cargarScript('ocr-ui.js').catch(e => { ocrP = null; throw e; });
const ocrAbrir = hacer(async () => { await ocrCargar(); ocrDialogo(); });
// Mientras el diálogo del OCR está abierto no se abre otro documento (el texto reconocido iría al equivocado): se deja en cola y se abre al cerrarlo.
let ocrAbierto = false, ocrCola = null;
const ocrEspera = fn => { if (!ocrAbierto) return false; ocrCola = fn; toast('Se abrirá al cerrar el diálogo que tienes abierto.'); return true; };
// Extraer imágenes, recortar una zona y «Quitar texto»: contenido.js (tokenizador y quitarTextoDoc) + extraer-ui.js (diálogos), también perezosos.
let extP = null;
const extraerCargar = () => extP ||= cargarScript('contenido.js').then(() => cargarScript('extraer-ui.js')).then(cargarPL).catch(e => { extP = null; throw e; });
const extraerHerr = nombre => hacer(async () => { if (!pdf) return; await extraerCargar(); if (!await aplicarTodo()) return; globalThis[nombre](); });   // lo pendiente (trazos, campos) se escribe ANTES: los diálogos fijan el documento ya definitivo
const ocrCaracteres = t => t.items.map(it => it.str).join('').replace(/\s/g, '').length;
// ¿Es una página escaneada? Sin texto (<8 caracteres) y con alguna imagen; o con poco texto (<40: un pie, un sello, «Página 1 de 3») y una imagen que cubre casi toda la página.
async function ocrEscaneada(doc, i) {
  const car = ocrCaracteres(await textoPagina(doc, i));
  if (car >= 40) return false;
  const O = pdfjsLib.OPS, p = await doc.getPage(i);
  try {
    const ol = await p.getOperatorList(), area = p.view[2] - p.view[0] || 1, alto = p.view[3] - p.view[1] || 1, pila = [];
    let m = [1, 0, 0, 1, 0, 0], hay = false, cubre = false;
    const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
    const img = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject, O.paintJpegXObject].filter(x => x !== undefined));
    ol.fnArray.forEach((f, k) => {
      if (f === O.save) pila.push(m); else if (f === O.restore) { if (pila.length) m = pila.pop(); }
      else if (f === O.transform) m = mul(ol.argsArray[k], m);
      else if (img.has(f)) { hay = true; if (Math.abs(m[0] * m[3] - m[1] * m[2]) >= .6 * area * alto) cubre = true; }   // la imagen es el cuadrado unidad bajo la matriz actual
    });
    return car < 8 ? hay : cubre;
  } finally { p.cleanup(); }
}
async function ocrDetectar(doc, my) {                    // muestra el aviso si alguna página (de una muestra de hasta 20) parece escaneada
  const av = $('ocrb'); av.hidden = true;
  if (soloLectura || ocrNo.has(name)) return;
  const n = doc.numPages, paso = Math.max(1, Math.ceil(n / 20));
  for (let i = 1; i <= n; i += paso) {
    await new Promise(r => setTimeout(r, 40));           // sin competir con el dibujo de las páginas
    if (my !== seq) return;
    let ok = false;
    try { ok = await ocrEscaneada(doc, i); } catch { return; }
    if (my !== seq) return;
    if (ok) { av.hidden = false; return; }
  }
}
$('ocrgo').onclick = ocrAbrir;
$('ocrno').onclick = () => { ocrNo.add(name); $('ocrb').hidden = true; };

// ---------- vista de lectura y pantalla completa ----------
const VISTAS = [['normal', 'Normal'], ['oscuro', 'Papel oscuro'], ['sepia', 'Sepia'], ['contraste', 'Alto contraste'], ['gris', 'Escala de grises']];
function aplicarVista() {
  document.body.dataset.vista = cfg.vista; $('s-vista').value = cfg.vista;
  $('bvista').classList.toggle('on', cfg.vista !== 'normal');
}
function ponerVista(v) { cfg.vista = v; saveCfg(); aplicarVista(); }
function cerrarVMenu(foco) { if ($('vmenu').hidden) return; $('vmenu').hidden = true; $('bvista').setAttribute('aria-expanded', 'false'); if (foco) $('bvista').focus(); }
$('bvista').onclick = () => {
  const m = $('vmenu'); if (!m.hidden) return cerrarVMenu(true);
  m.replaceChildren(...VISTAS.map(([k, t]) => { const b = Object.assign(document.createElement('button'), {type: 'button', textContent: t}); b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', k === cfg.vista); b.dataset.v = k; b.onclick = () => { ponerVista(k); cerrarVMenu(true); }; return b; }), Object.assign(document.createElement('p'), {className: 'vnota', textContent: 'Papel oscuro invierte también las imágenes y las firmas. Solo cambia cómo lo ves: el archivo no se modifica.'}));
  m.hidden = false; $('bvista').setAttribute('aria-expanded', 'true'); (m.querySelector('[aria-checked=true]') || m.firstChild).focus();
};
$('vmenu').addEventListener('keydown', e => {
  const bs = [...$('vmenu').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarVMenu(true); }
  else if (e.key === 'Tab') cerrarVMenu(false);
});
document.addEventListener('pointerdown', e => { if (!$('vmenu').hidden && !$('vmenu').contains(e.target) && !$('bvista').contains(e.target)) cerrarVMenu(false); }, true);
$('s-vista').addEventListener('change', aplicarVista);
aplicarVista();
api.onFullscreen(on => { document.body.classList.toggle('fs', on); if (on) toast('Pantalla completa. Pulsa F11 o Esc para salir.'); });

// ---------- recordar página y zoom de cada archivo ----------
const LS_POS = 'mipdf-pos', LS_MINI = 'mipdf-mini';
const lsObj = k => { try { const o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const lsSet = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch {} };       // cuota llena: no es grave
let rutaAbierta = null, posT = 0;
function guardarPos() {
  if (!rutaAbierta || !pdf) return;
  const o = lsObj(LS_POS); o[rutaAbierta] = {p: curPage, z: Math.round(scale * 100), t: Date.now()};
  const claves = Object.keys(o); if (claves.length > 60) for (const k of claves.sort((x, y) => o[x].t - o[y].t).slice(0, claves.length - 60)) delete o[k];
  lsSet(LS_POS, o);
}
const guardarPosPronto = () => { clearTimeout(posT); posT = setTimeout(guardarPos, 600); };
$('viewer').addEventListener('scroll', guardarPosPronto); new MutationObserver(guardarPosPronto).observe($('zoomv'), {childList: true});
addEventListener('beforeunload', guardarPos);
async function guardarMini(ruta, doc) {               // miniatura de la primera página para «Recientes»; no se guarda la de PDF con contraseña
  try {
    const p = await doc.getPage(1), b = p.getViewport({scale: 1}), vp = p.getViewport({scale: Math.min(80 / b.width, 106 / b.height)});
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await p.render({canvasContext: c.getContext('2d'), viewport: vp, background: '#fff'}).promise; p.cleanup();
    if (doc !== pdf) return;
    const m = lsObj(LS_MINI); m[ruta] = c.toDataURL('image/jpeg', .7);
    const rec = (await api.recents()).map(r => r.path.toLowerCase()); for (const k of Object.keys(m)) if (!rec.includes(k.toLowerCase())) delete m[k];
    lsSet(LS_MINI, m); c.width = c.height = 0; pintarRecientes();
  } catch {}
}

// ---------- abrir ----------
// Las aperturas van de una en una. Si dos se pisaban, la que perdía seguía como si hubiera ganado y dejaba SU ruta y SU contraseña puestas
// sobre el documento de la otra: Ctrl+S escribía un PDF dentro de otro.
let turno = Promise.resolve(), cargandoDoc = 0, docN = 0, cuenta = 0;   // docN: cambia con cada documento nuevo, no al recargar o editar el mismo; cuenta solo sube: ningún número se repite
function enTurno(fn) { const p = turno.then(fn); turno = p.catch(() => {}); return p; }   // nada que esté dentro de un turno puede pedir otro
function nuevo(data, nombre) {                        // si abrir tarda, se dice (un PDF grande puede tardar en leerse)
  const av = $('abriendo'), t = setTimeout(() => { av.textContent = 'Abriendo «' + nombre + '»…'; av.hidden = false; }, 250);
  cargandoDoc++;
  return cargar(data, {nombre, ancla: 'inicio', nuevo: true}).finally(() => { cargandoDoc--; clearTimeout(t); av.hidden = true; });
}
const abrirFichero = f => enTurno(() => abrirFicheroYa(f));
async function abrirFicheroYa(f) {                    // f = {name, data, path|null}
  if (ocrEspera(() => abrirFichero(f))) return;
  if (!await confirmarCambios()) return;
  guardarPos();
  const prev = {soloLectura, claveLect};
  try {
    let datos = f.data; soloLectura = ''; claveLect = undefined;
    let nuevoCif = null, descifrado = false, avisoClave = '';
    const descif = async () => {
      const r = await descifrar(f); if (!r) return false;     // false = canceló la contraseña
      datos = r.data; soloLectura = r.ro; claveLect = r.clave; nuevoCif = r.cif; descifrado = true; avisoClave = r.aviso || ''; return true;
    };
    if (esCifrado(f.data) && !await descif()) { ({soloLectura, claveLect} = prev); return; }
    const pos = f.path ? lsObj(LS_POS)[f.path] : null, z0 = scale;
    if (pos && pos.z) { scale = Math.min(4, Math.max(.25, pos.z / 100)); $('zoomv').textContent = Math.round(scale * 100) + '%'; }
    const alZoom = () => { scale = z0; $('zoomv').textContent = Math.round(scale * 100) + '%'; };
    try { await nuevo(datos, f.name); }
    catch (e) {
      if (descifrado || !e || e.name !== 'PasswordException') { alZoom(); throw e; }
      // el aviso «/Encrypt» no se vio a simple vista (PDF raro) pero pdf.js sí pide contraseña: se pasa por el mismo camino
      if (!await descif()) { ({soloLectura, claveLect} = prev); alZoom(); return; }
      try { await nuevo(datos, f.name); } catch (e2) { alZoom(); throw e2; }
    }
    cif = nuevoCif; cifSucio = false; rutaAbierta = f.path || null; titulo(); pintarSel();
    if (avisoClave) toast(avisoClave);
    if (pos && pos.p > 0) irAPagina(pos.p);
    if (f.path && !nuevoCif && !claveLect) guardarMini(f.path, pdf);
  } catch (e) {
    ({soloLectura, claveLect} = prev);
    if (!e || /password|encrypt/i.test(e.message) || e.name === 'PasswordException') return toast('No se pudo abrir «' + f.name + '»: está protegido con contraseña.');
    if (f.data && f.data.length > 8) return ofrecerReparar(f);              // no es de contraseña: se ofrece repararlo
    return toast('No se pudo abrir «' + f.name + '»: el archivo no es un PDF válido o está dañado.');
  }
  await api.setPath(f.path); pintarRecientes();
}
const abrirImagen = f => enTurno(() => abrirImagenYa(f));
async function abrirImagenYa(f) {
  if (ocrEspera(() => abrirImagen(f))) return;                       // una foto o captura abierta como documento: PDF nuevo de una página, sin ruta (se guarda con «Guardar como»)
  if (!await confirmarCambios()) return;
  try {
    await imgCargar(); const d = await PDFDocument.create();
    await imPagina(d, {name: f.name, data: f.data, rot: 0}, {tam: 'fit', ori: 'auto', m: 0});
    const out = await d.save(), prev = {soloLectura, claveLect};
    soloLectura = ''; claveLect = undefined;
    try { await nuevo(out, f.name.replace(/\.\w+$/, '') + '.pdf'); } catch (e) { ({soloLectura, claveLect} = prev); throw e; }
    cif = null; cifSucio = false; rutaAbierta = null; sucio = false; savedBytes = null; titulo(); pintarSel();   // sin guardar: tiene que pedir dónde
    await api.setPath(null); toast('Imagen convertida en PDF. Guárdalo con «Guardar como».');
  } catch (e) { toast('No se pudo abrir la imagen: ' + (e.userMsg || e.message)); }
}
async function abrirRuta(p) {
  const f = await api.read(p);
  if (f.error) { toast(f.error); pintarRecientes(); return; }
  abrirFichero(f);
}
async function abrirArchivo() {
  const f = await api.open(); if (!f) return;
  if (f.error) return toast(f.error);
  f.imagen ? abrirImagen(f) : abrirFichero(f);
}
$('bopen').onclick = $('bopen2').onclick = abrirArchivo;

const tieneArchivos = e => [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragover', e => { if (!tieneArchivos(e)) return; e.preventDefault(); document.body.classList.add('over'); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
document.addEventListener('drop', async e => {
  if (!tieneArchivos(e)) return;
  e.preventDefault(); document.body.classList.remove('over');
  const f = e.dataTransfer.files[0];
  if (!f) return;
  if (/\.(png|jpe?g)$/i.test(f.name)) { const data = new Uint8Array(await f.arrayBuffer()), tipo = tipoImagen(data); return tipo ? abrirImagen({name: f.name, data, type: tipo}) : toast('«' + f.name + '» no es un PNG ni un JPG válido.'); }
  if (!/\.pdf$/i.test(f.name)) return toast('Solo se pueden abrir PDF o imágenes PNG y JPG. Suelta un archivo .pdf, .png o .jpg');
  const p = api.pathFor(f);
  if (p) abrirRuta(p);
  else f.arrayBuffer().then(b => abrirFichero({name: f.name, data: new Uint8Array(b), path: null}));
});

let recLista = [];
function pintarRecientes() { api.recents().then(l => { recLista = l; filtrarRecientes(); }); }
function filtrarRecientes() {
  const q = norm($('recq').value.trim()), ul = $('reclist'), m = lsObj(LS_MINI), mini = p => m[p] || m[Object.keys(m).find(k => k.toLowerCase() === p.toLowerCase())];
  $('recent').hidden = !recLista.length; $('recq').hidden = recLista.length < 4;
  const vis = recLista.filter(r => !q || norm(r.name).includes(q) || norm(r.dir).includes(q));
  ul.replaceChildren(); $('recn').hidden = !recLista.length || !!vis.length;
  for (const r of vis) {
    const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), x = document.createElement('button'), im = mini(r.path);
    b.type = 'button'; b.className = 'rec'; b.title = r.path;
    if (im) b.appendChild(Object.assign(new Image(), {className: 'mini', src: im, alt: ''})); else b.insertAdjacentHTML('afterbegin', '<span class="ico">' + icono('file') + '</span>');
    s.append(Object.assign(document.createElement('b'), {textContent: r.name}), Object.assign(document.createElement('small'), {textContent: r.dir}));
    b.appendChild(s); b.onclick = () => abrirRuta(r.path);
    x.type = 'button'; x.className = 'btn ic recx'; x.innerHTML = icono('close'); x.title = 'Quitar de la lista'; x.setAttribute('aria-label', 'Quitar «' + r.name + '» de la lista de recientes');
    x.onclick = async () => { await api.recentsRemove(r.path); const mm = lsObj(LS_MINI); for (const k of Object.keys(mm)) if (k.toLowerCase() === r.path.toLowerCase()) delete mm[k]; lsSet(LS_MINI, mm); const pp = lsObj(LS_POS); for (const k of Object.keys(pp)) if (k.toLowerCase() === r.path.toLowerCase()) delete pp[k]; lsSet(LS_POS, pp); pintarRecientes(); toast('Quitado de recientes. El archivo no se ha borrado.'); };
    li.append(b, x); ul.appendChild(li);
  }
}
$('recq').oninput = filtrarRecientes;
api.onOpenRequest(abrirRuta);

// ---------- atajos ----------
const ATAJOS = [
  ['Archivo', [['Abrir un PDF', 'Ctrl+O'], ['Guardar', 'Ctrl+S'], ['Guardar como…', 'Ctrl+Mayús+S'], ['Imprimir', 'Ctrl+P'], ['Deshacer', 'Ctrl+Z']]],
  ['Comparar PDF', [['Abrir la comparación', 'Ctrl+Mayús+M'], ['Cambio siguiente', 'F7'], ['Cambio anterior', 'Mayús+F7'], ['Cerrar', 'Esc']]],
  ['Buscar', [['Buscar en el documento', 'Ctrl+F'], ['Siguiente coincidencia', 'Enter'], ['Coincidencia anterior', 'Mayús+Enter'], ['Cerrar la búsqueda', 'Esc'], ['Ver todos los resultados', 'Botón de la lista']]],
  ['Vista', [['Pantalla completa', 'F11 (salir: F11 o Esc)'], ['Papel oscuro, sepia, contraste', 'Botón del ojo, abajo'], ['Acercar / alejar', 'Ctrl+rueda'], ['Acercar', 'Ctrl++'], ['Alejar', 'Ctrl+-'], ['Página completa', 'Ctrl+0'], ['Tamaño real (100%)', 'Ctrl+1'], ['Ajustar al ancho', 'Ctrl+2']]],
  ['Páginas', [['Elegir varias', 'Ctrl o Mayús+clic'], ['Elegir todas', 'Ctrl+A'], ['Borrar las elegidas', 'Supr'], ['Menú de la página', 'Clic derecho'], ['Mover la página elegida', 'Alt+↑ / ↓'], ['Girar a la derecha / izquierda', 'Ctrl+R / Ctrl+Mayús+R'], ['Ir a una página', 'Escribe su número']]],
  ['Herramientas', [['Seleccionar (sin herramienta)', 'V'], ['Resaltar', 'H'], ['Dibujar a mano', 'D'], ['Formas', 'R'], ['Texto', 'T'], ['Nota', 'N'], ['Firmar', 'S'], ['Imagen', 'I'], ['Ocultar información', 'O'], ['Editar formulario', 'F'], ['Aplicar trazos o caja', 'Intro'], ['Cancelar / volver a Seleccionar', 'Esc'], ['Forma proporcionada o a 45°', 'Mayús']]],
  ['Formularios', [['Pasar al campo siguiente / anterior', 'Tab / Mayús+Tab'], ['Mover el campo elegido 1 pt', '← ↑ → ↓'], ['Mover 10 pt', 'Mayús+flechas'], ['Borrar el campo elegido', 'Supr'], ['Duplicar el campo elegido', 'Ctrl+D'], ['Quitar la selección del campo', 'Esc']]],
  ['Documento', [['Menú Herramientas (escribe para buscar)', 'Ctrl+K'], ['Propiedades del documento', 'Ctrl+D'], ['Marcadores y páginas', 'Pestañas de la izquierda']]],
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
  if (e.key === 'F11') { e.preventDefault(); api.fullscreen(); return; }
  if (e.key === 'Escape' && document.body.classList.contains('fs') && $('find').hidden && $('herr').hidden && $('vmenu').hidden && !tool && !caja && !pend.length) { api.fullscreen(false); return; }
  if (c && k === 'f') { e.preventDefault(); abrirBusqueda(); return; }
  if (c && k === 's') { e.preventDefault(); guardar(e.shiftKey); return; }
  if (c && k === 'p') { e.preventDefault(); imprimir(); return; }
  if (c && e.shiftKey && k === 'm' && pdf) { e.preventDefault(); compararCmd(false)(); return; }
  if (e.key === 'F3' && !$('find').hidden) { e.preventDefault(); paso(e.shiftKey ? -1 : 1); return; }
  if (c && k === 'k') { e.preventDefault(); $('herr').hidden ? abrirHerr() : cerrarHerr(); return; }
  if (c && k === 'd' && pdf) { e.preventDefault(); if (tool === 'formulario' && fSel && !typing) duplicarCampo(); else propiedades(); return; }
  if (typing) return;
  if (c && k === 'o') { e.preventDefault(); abrirArchivo(); }
  else if (c && k === 'r' && pdf) { e.preventDefault(); if (!e.repeat) e.shiftKey ? girarIzq() : rotar(); }
  else if (c && k === 'z') deshacer();
  else if (c && k === 'a' && pdf) { e.preventDefault(); sel = new Set([...Array(pdf.numPages).keys()]); pintarSel(); }
  else if (c && k === '0') { e.preventDefault(); ajustar('pagina'); }
  else if (c && k === '1') { e.preventDefault(); ponerZoom(1, {i: curPage, f: 0}); }
  else if (c && k === '2') { e.preventDefault(); ajustar('ancho'); }
  else if (c && (k === '+' || k === '=')) { e.preventDefault(); ponerZoom(scale + .1); }
  else if (c && (k === '-' || k === '_')) { e.preventDefault(); ponerZoom(scale - .1); }
  else if (e.key === 'Delete' && tool === 'formulario') { if (fSel) borrarCampo(fSel); }
  else if (e.key === 'Delete' && sel.size) borrar();
  else if (e.key === '?') { e.preventDefault(); $('dkeys').showModal(); }
  else if (e.key === 'Enter' && !e.target.closest?.('button') && (caja || pend.length)) { e.preventDefault(); caja ? aplicarCaja() : aplicarPend(); }
  else if (!c && !e.altKey && pdf && /^[vhdrtnsiof]$/.test(k)) { e.preventDefault(); k === 'v' ? setTool(null) : setTool(Object.keys(TOOLS).find(t => TOOLS[t].key === k)); }
  else if (e.key === 'Escape') {
    if (gestoAct) gestoAct();
    else if (cerrarPop()) { /* cerrada */ }
    else if (caja) cancelarColocar();
    else if (pend.length) descartarPend();
    else if (tool === 'formulario' && fSel) seleccionarCampo(null);
    else if (tool) setTool(null);
    else if (!$('find').hidden) cerrarBusqueda();
  }
});

// ---------- actualizaciones ----------
// La cabecera solo muestra el botón cuando hay una versión nueva; buscar a mano está en Ajustes.
let up = {state: 'idle'}, upManual = false;      // la búsqueda automática al abrir solo avisa si hay versión nueva
function pintarUp() {
  const s = up.state, nueva = s === 'available' || s === 'downloading' || s === 'ready';
  const txt = s === 'available' ? `Descargar ${up.version}` : s === 'downloading' ? `Descargando ${up.percent}%` : s === 'ready' ? 'Reiniciar e instalar' : 'Actualizar';
  $('bupd').hidden = !nueva; $('updt').textContent = txt; $('bupd').disabled = s === 'downloading';
  $('supd').lastChild.textContent = nueva ? txt : s === 'checking' ? 'Buscando…' : 'Buscar actualizaciones';
  $('supd').disabled = s === 'checking' || s === 'downloading';
  $('supds').textContent = s === 'none' ? 'Tienes la versión más reciente.' : s === 'error' ? up.msg : s === 'available' ? `Hay una versión nueva: ${up.version}.` : s === 'ready' ? 'Lista para instalar al reiniciar.' : '';
}
async function accionUp() {
  if (up.state === 'available') api.updateDownload();
  else if (up.state === 'ready') { if (await confirmarCambios()) api.updateInstall(); }   // el aviso va antes: no frena la instalación
  else { upManual = true; api.updateCheck(cfg.repo); }
}
$('bupd').onclick = $('supd').onclick = accionUp;
api.onUpdate(s => {
  const antes = up.state; up = s; pintarUp();
  if (s.state === 'none' && upManual) toast('Ya tienes la versión más reciente');
  if (s.state === 'error' && (upManual || antes === 'downloading')) toast(s.msg);
  if (s.state === 'available') toast(`Hay una versión nueva: ${s.version}`, 'Ver', () => $('bupd').focus());
  if (s.state === 'none' || s.state === 'error') upManual = false;
  if (s.state === 'none' || s.state === 'error') setTimeout(() => { up = {state: 'idle'}; pintarUp(); }, 6000);
});
if (cfg.auto) setTimeout(() => api.updateCheck(cfg.repo), 4000);     // sin prisa: que no compita con abrir el documento
pintarUp(); pintarSel(); pintarRecientes();
api.startupFile().then(p => p && abrirRuta(p));
