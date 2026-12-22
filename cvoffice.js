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
  const p = cvPartes[i]; if (!p.hd && !p.ft) return false;
  const hojas = [];
  for (let k = 0; k < n; k++) {
    const pag = document.createElement('div'); pag.style.cssText = `position:relative; overflow:hidden; width:${p.w}pt; height:${p.h - 1}pt; ${k < n - 1 ? 'break-after:page;' : ''}`;
    for (const [el, pos] of [[p.hd, `top:${p.dh}pt`], [p.ft, `bottom:${p.df}pt`]]) {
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
  if (hayCampos) datos = await zip.generateAsync({ type: 'uint8array' });
  const raiz = document.getElementById('raiz'); raiz.replaceChildren();
  const cuerpo = document.createElement('div'), estilos = document.createElement('div'); raiz.append(estilos, cuerpo);
  try {
    await docx.renderAsync(datos, cuerpo, estilos, { className: 'docx', inWrapper: true, breakPages: true,
      ignoreLastRenderedPageBreak: true,       // las páginas las reparte Chromium; aquí solo cortan las secciones y los saltos de página explícitos
      renderAltChunks: false,                  // contenido HTML incrustado en el .docx: no se interpreta
      experimental: false, trimXmlDeclaration: true, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true });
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
  cvPartes = []; let previa = null;
  for (const s of secs) {
    const st = s.style, W = acota(pt(st.width) || 595.3, 72, 3000), H = acota(pt(st.minHeight) || 841.9, 72, 3000);
    const mt = acota(pt(st.paddingTop), 0, H / 3), mr = acota(pt(st.paddingRight), 0, W / 3), mb = acota(pt(st.paddingBottom), 0, H / 3), ml = acota(pt(st.paddingLeft), 0, W / 3);
    const hd = s.querySelector(':scope > header'), ft = s.querySelector(':scope > footer');
    // altura del encabezado y del pie, y su distancia al borde: si no caben en el margen, el texto se aparta (como en Word)
    const medir = (el, lado) => { if (!el) return [0, 0]; const dist = Math.max(0, (lado === 'marginTop' ? mt : mb) + pt(getComputedStyle(el)[lado])); el.style.margin = '0'; el.style.minHeight = '0'; return [dist, el.getBoundingClientRect().height * .75]; };
    const [dh, ah] = medir(hd, 'marginTop'), [df, af] = medir(ft, 'marginBottom');
    const m = [acota(Math.max(mt, dh + ah), 0, H * .4), mr, acota(Math.max(mb, df + af), 0, H * .4), ml];
    const caja = document.createElement('section'); caja.className = 'docx cvs'; caja.style.width = (W - ml - mr) + 'pt';
    caja.append(...[...s.children].filter(e => e !== hd && e !== ft));
    const clave = JSON.stringify([W, H, m, dh, df, hd && hd.outerHTML, ft && ft.outerHTML]);
    if (previa && previa.clave === clave) { caja.style.breakBefore = 'page'; previa.nodos.push(caja); }
    else cvPartes.push(previa = { clave, w: W, h: H, m, dh, df, hd, ft, nodos: [caja] });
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
