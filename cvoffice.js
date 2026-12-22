'use strict';
// Dentro de la ventana oculta de T10 (cvoffice.html): convierte un .docx (docx-preview) o un .xlsx (ExcelJS) en HTML preparado para imprimir con
// printToPDF (lo llama office-main.js). Sin red; todo viene de lib/. window.cvConvertir(base64, opciones, tipo) -> {avisos:[texto]} | {error}.
const cvCargar = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar ' + src)); document.head.appendChild(s); });
const cvBytes = b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const cvEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cvFrames = () => { void document.body.offsetHeight; return new Promise(r => setTimeout(r)); };   // sin requestAnimationFrame: en una ventana oculta puede tardar segundos

// ---------- partes ----------
// El documento se imprime por partes: cada una con su tamaño de papel y márgenes. office-main.js llama a cvCuerpo(i), imprime, y después a
// cvCapa(i, páginas, primera, total) para dibujar encabezado y pie (con su número) en una capa aparte.
let cvPartes = [];                                    // {w, h, m:[arriba, der, abajo, izq] (pt), nodos:[], hd, ft, dh, df}
const cvPagina = (w, h, m) => { let e = document.getElementById('cv-pagina'); if (!e) { e = document.createElement('style'); e.id = 'cv-pagina'; document.head.append(e); } e.textContent = `@page { size: ${w.toFixed(2)}pt ${h.toFixed(2)}pt; margin: ${m.map(v => v.toFixed(2) + 'pt').join(' ')}; }`; };
// Todas las partes quedan en la página: las anteriores, invisibles y sin ocupar sitio (así las listas numeradas siguen contando); las siguientes, sin dibujar.
window.cvCuerpo = async i => {
  const p = cvPartes[i], raiz = document.getElementById('raiz');
  if (!i) raiz.replaceChildren(...cvPartes.map(x => { const d = document.createElement('div'); d.append(...x.nodos); return d; }));
  [...raiz.children].forEach((d, k) => { d.style.cssText = k === i ? '' : k < i ? 'position:absolute; width:0; height:0; overflow:hidden; visibility:hidden;' : 'display:none'; });
  document.body.style.background = '#fff'; cvPagina(p.w, p.h, p.m);
  await cvFrames(); if (p.ajustar) p.ajustar(); await cvFrames(); return true;
};
window.cvCapa = async (i, n, primera, total) => {
  const p = cvPartes[i]; if (![p.normal, p.par, p.portada].some(j => j && (j.hd || j.ft))) return false;
  const hojas = [];
  for (let k = 0; k < n; k++) {
    const pag = document.createElement('div'); pag.style.cssText = `position:relative; overflow:hidden; width:${p.w}pt; height:${p.h - 1}pt; ${k < n - 1 ? 'break-after:page;' : ''}`;
    const j = (k === 0 && p.portada) || (p.par && (primera + k) % 2 === 0 && p.par) || p.normal;    // portada, página par o la de siempre
    for (const [el, pos] of [[j.hd, `top:${j.dh}pt`], [j.ft, `bottom:${j.df}pt`]]) {
      if (!el) continue;
      const caja = document.createElement('section'); caja.className = 'docx'; caja.style.cssText = `position:absolute; ${pos}; left:${p.m[3]}pt; width:${p.w - p.m[1] - p.m[3]}pt; margin:0; padding:0; min-height:0; background:none; box-shadow:none;`;
      const copia = el.cloneNode(true); copia.style.margin = '0'; copia.style.minHeight = '0'; caja.append(copia); pag.append(caja);
      const w = document.createTreeWalker(copia, NodeFilter.SHOW_TEXT);
      for (let t; (t = w.nextNode());) if (t.nodeValue.includes('@@')) t.nodeValue = t.nodeValue.split('@@PAGINA@@').join(String(primera + k)).split('@@TOTAL@@').join(String(total));
    }
    hojas.push(pag);
  }
  document.getElementById('raiz').replaceChildren(...hojas); document.body.style.background = 'transparent'; cvPagina(p.w, p.h, [0, 0, 0, 0]);
  await cvFrames(); return true;
};

// ---------- fuentes ----------
// Sin acceso a la lista de fuentes del sistema (sandbox): una fuente está instalada si, usada con un genérico de reserva, cambia el ancho del texto.
const cvFuentes = (() => {
  let cv = null; const cache = new Map();
  const ancho = (fam, base) => { cv ||= document.createElement('canvas').getContext('2d'); cv.font = `72px ${fam ? '"' + fam.replace(/"/g, '') + '", ' : ''}${base}`; return cv.measureText('mmmmmmmmmmlliWÁñ中あ').width; };
  const instalada = nombre => {
    if (cache.has(nombre)) return cache.get(nombre);
    const r = ['monospace', 'serif', 'sans-serif'].some(b => Math.abs(ancho(nombre, b) - ancho('', b)) > .01);
    cache.set(nombre, r); return r;
  };
  // Reserva parecida cuando la fuente no está: (serif | sans | mono) por el nombre
  const reserva = nombre => /courier|consolas|mono|lucida console|menlo|typewriter/i.test(nombre) ? '"Courier New", Consolas, monospace'
    : /times|cambria|georgia|garamond|palatino|book|serif(?!.*sans)|minion|baskerville|century|constantia|rockwell|didot|song|ming|mincho/i.test(nombre) ? '"Times New Roman", Georgia, serif'
    : '"Segoe UI", Arial, Helvetica, sans-serif';
  const equiv = { calibri: 'Carlito, "Segoe UI", Arial', cambria: 'Caladea, "Times New Roman", Georgia', helvetica: 'Arial', 'times': '"Times New Roman"', 'segoe ui': 'Arial' };
  return { instalada, reserva, equiv };
})();

// ---------- Word ----------
const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', CLASES = ['default', 'first', 'even'];
const hijos = (e, n) => [...e.children].filter(c => c.localName === n);
const tipoDe = e => e.getAttributeNS(WNS, 'type') || e.getAttributeNS(WNS, 'val');
// Deja document.xml como docx-preview lo necesita y devuelve las secciones de Word:
//  - una sección sin encabezado o pie propio hereda el de la anterior (como en Word);
//  - la marca de nota al pie sin «superíndice» propio (docx-preview ya la sube: con él repetía el número);
//  - las secciones «continuas» que no cambian nada del diseño se unen (si no, empezaban en página nueva);
//  - un marcador cvsecN en el primer párrafo de cada sección, para saber cuál es su primera página.
function cvPrepara(xml) {
  const d = new DOMParser().parseFromString(xml, 'application/xml'), body = d.getElementsByTagNameNS(WNS, 'body')[0];
  if (!body || d.getElementsByTagName('parsererror').length) return null;
  const deParrafo = p => { const pr = hijos(p, 'pPr')[0]; return pr && hijos(pr, 'sectPr')[0]; };
  const secciones = () => [...body.children].map(c => c.localName === 'sectPr' ? c : c.localName === 'p' ? deParrafo(c) : null).filter(Boolean);
  for (const tag of ['footnoteReference', 'endnoteReference']) for (const ref of [...d.getElementsByTagNameNS(WNS, tag)]) for (const pr of hijos(ref.parentNode, 'rPr')) for (const v of hijos(pr, 'vertAlign')) v.remove();
  const previo = {};
  for (const s of secciones()) for (const k of ['headerReference', 'footerReference']) for (const t of CLASES) {
    const propio = hijos(s, k).find(x => tipoDe(x) === t);
    if (propio) previo[k + t] = propio; else if (previo[k + t]) s.prepend(previo[k + t].cloneNode(true));
  }
  const diseno = s => ['pgSz', 'pgMar', 'cols', 'titlePg', 'pgBorders', 'vAlign'].map(n => hijos(s, n).map(e => e.outerHTML).join('')).join('|') + ['headerReference', 'footerReference'].map(k => hijos(s, k).map(e => e.outerHTML).sort().join('')).join('|');
  const lista = secciones();
  for (let i = lista.length - 2; i >= 0; i--) {
    const a = lista[i], b = lista.slice(i + 1).find(x => x.isConnected), tb = b && hijos(b, 'type')[0];
    if (!tb || tipoDe(tb) !== 'continuous' || diseno(a) !== diseno(b)) continue;
    const ta = hijos(a, 'type')[0]; if (ta) tb.replaceWith(ta); else tb.remove();
    a.remove();
  }
  let j = 0, marcada = false;
  for (const c of [...body.children]) {
    const p = c.localName === 'p' ? c : c.getElementsByTagNameNS(WNS, 'p')[0];
    if (!marcada && p) {
      const m = d.createElementNS(WNS, 'w:bookmarkStart'); m.setAttributeNS(WNS, 'w:id', String(900000 + j)); m.setAttributeNS(WNS, 'w:name', 'cvsec' + j);
      const pr = hijos(p, 'pPr')[0]; if (pr) pr.after(m); else p.prepend(m);
      marcada = true;
    }
    if (c.localName === 'p' && deParrafo(c)) { j++; marcada = false; }
  }
  return { d, secciones: secciones().map(s => ({ portada: hijos(s, 'titlePg').some(t => !/^(0|false|off)$/.test(t.getAttributeNS(WNS, 'val') || '')) })) };
}
// document.xml en el que el encabezado y pie «de siempre» son los de la clase pedida: así docx-preview los dibuja ('first' solo en secciones con portada)
function cvVariante(d, clase, secciones) {
  const c = d.cloneNode(true), body = c.getElementsByTagNameNS(WNS, 'body')[0];
  const sects = [...body.children].map(x => x.localName === 'sectPr' ? x : x.localName === 'p' ? hijos(x, 'pPr').flatMap(pr => hijos(pr, 'sectPr'))[0] : null).filter(Boolean);
  sects.forEach((s, i) => {
    for (const k of ['headerReference', 'footerReference']) {
      const usa = clase === 'first' && !secciones[i].portada ? 'default' : clase, refs = hijos(s, k), elegida = refs.find(x => tipoDe(x) === usa);
      for (const x of refs) if (x !== elegida) x.remove();
      if (elegida) elegida.setAttributeNS(WNS, 'w:type', 'default');
    }
    for (const t of hijos(s, 'titlePg')) t.remove();
  });
  return new XMLSerializer().serializeToString(c);
}
async function cvWord(datos, op) {            // datos se reemplaza si hay campos de página
  const avisos = [];
  await cvCargar('lib/jszip.min.js'); await cvCargar('lib/docx-preview.min.js');
  let zip;
  try { zip = await JSZip.loadAsync(datos); } catch { return { error: 'No se puede leer el .docx: el archivo está dañado o no es un documento de Word.' }; }
  const doc = zip.file('word/document.xml');
  if (!doc) return { error: 'No se puede leer el .docx: no tiene contenido de Word (¿está dañado?).' };
  // fuentes usadas
  const txt = {}; for (const n of Object.keys(zip.files)) if (/^word\/(document|styles|header\d*|footer\d*|footnotes|endnotes|fontTable|theme\/theme\d)\.xml$/.test(n)) txt[n] = await zip.file(n).async('string');
  const usadas = new Set();
  for (const [n, x] of Object.entries(txt)) { if (/fontTable|theme/.test(n)) continue; for (const m of x.matchAll(/w:(?:ascii|hAnsi|cs|eastAsia)="([^"]+)"/g)) usadas.add(m[1]); }
  const tema = txt['word/theme/theme1.xml'] || '', mayor = /<a:majorFont>\s*<a:latin typeface="([^"]*)"/.exec(tema), menor = /<a:minorFont>\s*<a:latin typeface="([^"]*)"/.exec(tema);
  if (/asciiTheme|hAnsiTheme/.test(Object.values(txt).join(' '))) { if (mayor && mayor[1]) usadas.add(mayor[1]); if (menor && menor[1]) usadas.add(menor[1]); }
  // imágenes remotas (relaciones externas): no se cargan nunca
  let remotas = 0;
  for (const n of Object.keys(zip.files)) if (/^word\/(_rels\/.*\.rels)$/.test(n)) { const x = await zip.file(n).async('string'); remotas += (x.match(/Type="[^"]*\/image"[^>]*TargetMode="External"|TargetMode="External"[^>]*Type="[^"]*\/image"/g) || []).length; }
  if (remotas) avisos.push(`El documento enlaza ${remotas === 1 ? '1 imagen' : remotas + ' imágenes'} de Internet. No se descargan (Mi PDF no usa la red al convertir), así que no salen en el PDF.`);

  // Número de página y total: docx-preview deja el resultado guardado de los campos («1» en todas). Se cambia por marcadores que rellena cvCapa.
  let hayCampos = false;
  for (const n of Object.keys(txt)) if (/^word\/(header|footer)\d*\.xml$/.test(n) && /PAGE/.test(txt[n])) {
    const marca = k => k === 'PAGE' ? '@@PAGINA@@' : '@@TOTAL@@';
    const x = txt[n]
      .replace(/(<w:instrText[^>]*>\s*(PAGE|NUMPAGES|SECTIONPAGES)\b[^<]*<\/w:instrText>[\s\S]*?<w:fldChar[^>]*w:fldCharType="separate"[^>]*\/>[\s\S]*?<w:t(?: [^>]*)?>)([^<]*)(<\/w:t>)/g, (m, a1, k, v, c) => a1 + marca(k) + c)
      .replace(/(<w:fldSimple[^>]*w:instr="\s*(PAGE|NUMPAGES|SECTIONPAGES)\b[^"]*"[^>]*>[\s\S]*?<w:t(?: [^>]*)?>)([^<]*)(<\/w:t>)/g, (m, a1, k, v, c) => a1 + marca(k) + c);
    if (x !== txt[n]) { zip.file(n, x); hayCampos = true; }
  }
  const prep = cvPrepara(txt['word/document.xml']), ajustes = zip.file('word/settings.xml');
  let paresImpares = false;
  if (ajustes) { const x = await ajustes.async('string'), sin = x.replace(/<w:evenAndOddHeaders\b[^>]*\/>/, () => { paresImpares = true; return ''; }); if (paresImpares) zip.file('word/settings.xml', sin); }
  const conPortada = !!prep && prep.secciones.some(x => x.portada);
  const extras = [];                                    // documentos aparte solo para sacar los encabezados de portada y de páginas pares
  if (prep) {
    for (const clase of [conPortada && 'first', paresImpares && 'even'].filter(Boolean)) { zip.file('word/document.xml', cvVariante(prep.d, clase, prep.secciones)); extras.push([clase, await zip.generateAsync({ type: 'uint8array' })]); }
    zip.file('word/document.xml', cvVariante(prep.d, 'default', prep.secciones));
  }
  if (prep || hayCampos || paresImpares) datos = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
  const raiz = document.getElementById('raiz'); raiz.replaceChildren();
  const cuerpo = document.createElement('div'), estilos = document.createElement('div'); raiz.append(estilos, cuerpo);
  const otras = {};                                     // {first|even: [sección dibujada…]}
  const dibuja = (bytes, donde, est) => docx.renderAsync(bytes, donde, est, { className: 'docx', inWrapper: true, breakPages: true,
    ignoreLastRenderedPageBreak: true,       // las páginas las reparte Chromium; aquí solo cortan las secciones y los saltos de página explícitos
    renderAltChunks: false,                  // contenido HTML incrustado en el .docx: no se interpreta
    experimental: false, trimXmlDeclaration: true, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true });
  try {
    await dibuja(datos, cuerpo, estilos);
    for (const [clase, bytes] of extras) { const donde = document.createElement('div'); raiz.append(donde); await dibuja(bytes, donde, document.createElement('div')); otras[clase] = [...donde.querySelectorAll('section.docx')]; }
  } catch { return { error: 'No se puede leer el .docx: está dañado o usa algo que Mi PDF no entiende. Ábrelo en Word y vuelve a guardarlo.' }; }
  // fuentes que faltan -> reserva parecida, y aviso
  const faltan = [...usadas].filter(f => f && !/^(Symbol|Wingdings\s?\d?|Webdings|Marlett)$/i.test(f) && !cvFuentes.instalada(f));
  for (const st of estilos.querySelectorAll('style')) {
    let t = st.textContent;
    for (const f of faltan) for (const q of [f, `"${f}"`, `'${f}'`]) for (const sep of [': ', ':']) t = t.split(`font-family${sep}${q};`).join(`font-family: ${q}, ${cvFuentes.reserva(f)};`);
    st.textContent = t;
  }
  for (const el of cuerpo.querySelectorAll('[style*="font-family"]')) { const t = el.style.fontFamily, f = faltan.find(x => t.includes(x)); if (f) el.style.fontFamily = t + ', ' + cvFuentes.reserva(f); }
  if (faltan.length) avisos.push(`Este documento usa ${faltan.slice(0, 4).map(f => '«' + f + '»').join(', ')}${faltan.length > 4 ? ' y ' + (faltan.length - 4) + ' más' : ''}, que no ${faltan.length === 1 ? 'está instalada' : 'están instaladas'}: se ha usado una parecida y el texto puede ocupar otro espacio.`);
  for (const im of cuerpo.querySelectorAll('img')) if (!/^(data|blob):/i.test(im.getAttribute('src') || '')) { im.removeAttribute('src'); im.alt = ''; im.style.visibility = 'hidden'; }
  const secs = [...cuerpo.querySelectorAll('section.docx')];
  if (!secs.length) return { error: 'El documento está vacío.' };
  const estilo = document.createElement('style');
  estilo.textContent = `section.docx, .docx-wrapper { background:none !important; box-shadow:none !important; }
    .docx-wrapper { display:block !important; padding:0 !important; }
    section.docx.cvs { display:block; padding:0 !important; margin:0 !important; min-height:0 !important; }
    section.docx.cvs > article { margin:0; } img { max-width:100%; }`;
  document.head.append(...estilos.children, estilo);
  await cvFrames(); if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const pt = v => { const n = parseFloat(v); return isNaN(n) ? 0 : /px$/.test(v) ? n * .75 : /in$/.test(v) ? n * 72 : /cm$/.test(v) ? n * 72 / 2.54 : /mm$/.test(v) ? n * 72 / 25.4 : n; };
  const acota = (v, a, b) => Math.min(b, Math.max(a, v));
  cvPartes = []; let previa = null, actual = 0;
  for (const [n, s] of secs.entries()) {
    const st = s.style, W = acota(pt(st.width) || 595.3, 72, 3000), H = acota(pt(st.minHeight) || 841.9, 72, 3000);
    const mt = acota(pt(st.paddingTop), 0, H / 3), mr = acota(pt(st.paddingRight), 0, W / 3), mb = acota(pt(st.paddingBottom), 0, H / 3), ml = acota(pt(st.paddingLeft), 0, W / 3);
    // ¿empieza aquí una sección de Word? (los saltos de página explícitos también cortan en docx-preview)
    let empieza = false; for (const m of s.querySelectorAll('[id^="cvsec"]')) { actual = +m.id.slice(5); empieza = true; }
    // altura del encabezado y del pie, y su distancia al borde: si no caben en el margen, el texto se aparta (como en Word)
    const medir = (el, lado) => { if (!el) return [0, 0]; const dist = Math.max(0, (lado === 'marginTop' ? mt : mb) + pt(getComputedStyle(el)[lado])); el.style.margin = '0'; el.style.minHeight = '0'; return [dist, el.getBoundingClientRect().height * .75]; };
    const juego = sec => { const hd = sec && sec.querySelector(':scope > header'), ft = sec && sec.querySelector(':scope > footer'); const [dh, ah] = medir(hd, 'marginTop'), [df, af] = medir(ft, 'marginBottom'); return { hd, ft, dh, df, ah, af }; };
    const normal = juego(s), par = otras.even && juego(otras.even[n]);
    const portada = empieza && prep && prep.secciones[actual] && prep.secciones[actual].portada && otras.first ? juego(otras.first[n]) : null;
    const todos = [normal, par, portada].filter(Boolean);
    const m = [acota(Math.max(mt, ...todos.map(j => j.dh + j.ah)), 0, H * .4), mr, acota(Math.max(mb, ...todos.map(j => j.df + j.af)), 0, H * .4), ml];
    const caja = document.createElement('section'); caja.className = 'docx cvs'; caja.style.width = (W - ml - mr) + 'pt';
    caja.append(...[...s.children].filter(e => e !== normal.hd && e !== normal.ft));
    const clave = JSON.stringify([W, H, m, ...[normal, par].map(j => j && [j.dh, j.df, j.hd && j.hd.outerHTML, j.ft && j.ft.outerHTML])]);
    if (previa && !portada && previa.clave === clave) { caja.style.breakBefore = 'page'; previa.nodos.push(caja); }
    else cvPartes.push(previa = { clave, w: W, h: H, m, normal, par, portada, nodos: [caja] });
    if (cvPartes.length > 200) return { error: 'El documento tiene demasiadas secciones distintas y no se puede convertir.' };
  }
  raiz.replaceChildren(); raiz.className = 'docx-wrapper';        // ahí reinicia docx-preview los contadores de las listas
  return { avisos, partes: cvPartes.length };
}

window.cvConvertir = async (b64, op, tipo) => {
  try {
    const datos = cvBytes(b64);
    if (tipo === 'docx') return await cvWord(datos, op);
    if (tipo === 'xlsx') { await cvCargar('cvoffice-fmt.js'); await cvCargar('cvoffice-excel.js'); return await window.cvExcel(datos, op); }
    return { error: 'Tipo no permitido.' };
  } catch { return { error: 'No se pudo convertir: el archivo está dañado o es demasiado complejo.' }; }
};
