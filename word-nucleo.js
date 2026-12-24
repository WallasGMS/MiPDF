'use strict';
// PDF a Word (T12, beta): del modelo de página (texto-md.js) a un .docx escrito a mano con JSZip, como el .pptx: así controlamos cada carácter que entra,
// las secciones, los marcos de posición fija y los encabezados. Puro (sin DOM): lo usan word.js y tools/word-prueba.js.
// Regla de oro: el texto se copia tal cual. Nada se pierde, se repite ni se corrige sin decirlo.
(function (G) {
  const MDX = G.MDX || (typeof require === 'function' ? require('./texto-md.js') : null);
  const WN = {};
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const tw = pt => Math.round(pt * 20), emu = pt => Math.round(pt * 12700);
  // un carácter que XML no admite se ve como «�» (no se borra)
  const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\ufffd')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const enlaceValido = u => { try { if (u.length > 2079 || /%(?![0-9a-f]{2})/i.test(u)) return null; return ['http:', 'https:', 'mailto:'].includes(new URL(u).protocol) ? u : null; } catch { return null; } };
  const mediana = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const FUENTE = {serif: 'Times New Roman', mono: 'Courier New'};

  // ---------- 1. qué hay en cada página ----------
  // modelos = [MDX.modelo(page, lib, {todo: true}) + n]
  WN.preparar = modelos => modelos.map(m => {
    const dentro = f => { const cx = (f.x0 + f.x1) / 2, cy = f.y - f.s * .3; return f.rot || (cx > -1 && cx < m.w + 1 && cy > -1 && cy < m.h + 1); };
    const vis = m.frags.filter(f => f.t.trim() && dentro(f));
    const entera = r => (Math.min(r.x1, m.w) - Math.max(r.x0, 0)) * (Math.min(r.y1, m.h) - Math.max(r.y0, 0)) > m.w * m.h * .85;
    const conTexto = vis.length > 0;
    return {...m, frags: vis.filter(f => !f.rot), girados: vis.filter(f => f.rot), fuera: m.frags.filter(f => f.t.trim()).length - vis.length,
      fondo: conTexto && m.imgs.some(entera), imgs: conTexto ? m.imgs.filter(r => !entera(r)) : m.imgs, anotados: vis.filter(f => f.anot).length};
  });

  // avisos de lo que puede cambiar (se ven antes de guardar)
  WN.avisos = (pags, an, modo) => {
    const L = [], en = f => { const q = pags.filter(f).map(p => p.n); return q.length ? (q.length === 1 ? 'la página ' + q[0] : 'las páginas ' + q.slice(0, 8).join(', ') + (q.length > 8 ? '…' : '')) : ''; };
    const di = (donde, t) => { if (donde) L.push(t.replace('#', donde)); };
    const tablas = an ? an.flatMap(p => p.bloques.filter(b => b.tipo === 'tabla')) : [];
    if (pags.some(p => p.frags.concat(p.girados).some(f => f.t.includes('\ufffd')))) L.push('Hay letras que el PDF no permite leer (salen como «\ufffd»): compáralas con el original.');
    if (modo === 'editable') {
      const paginasDe = q => q.slice(0, 8).map(p => p.n).join(', ') + (q.length > 8 ? '…' : '');
      const lat = an.filter(p => p.lateral), col = an.filter(p => p.columnas && !p.lateral && !p.dudoso), dudo = an.filter(p => p.dudoso);
      if (col.length) L.push(`Texto en columnas (página ${paginasDe(col)}): en Word queda una columna detrás de otra. Revisa el orden.`);
      if (lat.length) L.push(`Recuadro o columna lateral (página ${paginasDe(lat)}): su texto va al final de la página.`);
      if (dudo.length) L.push(`Ojo: en la página ${paginasDe(dudo)} el orden del texto puede estar mezclado (columnas o recuadros que no se reconocen bien). Compárala con el PDF.`);
      const dud = tablas.filter(t => !t.conLineas).length; if (dud) L.push(`${dud === 1 ? '1 tabla sin líneas' : dud + ' tablas sin líneas'}: revisa sus filas y columnas.`);
      if (tablas.length) L.push('En las tablas el texto se copia tal cual; los anchos y bordes pueden cambiar.');
      di(en(p => p.segs.length > 0), 'Recuadros, fondos y dibujos de # no se copian.');
    }
    di(en(p => p.girados.length), modo === 'editable' ? 'El texto girado de # va al final de su página, sin girar.' : 'El texto girado de # queda sin girar.');
    di(en(p => p.anotados), 'Los campos de formulario y notas de texto de # pasan como texto normal (no como campos).');
    di(en(p => p.fondo), 'La imagen de página completa (escaneo o fondo) de # no se copia.');
    di(en(p => p.fuera), 'Hay texto fuera de la parte visible en #: no se copia.');
    const ocultos = pags.flatMap(p => p.frags.filter(f => f.oculto).map(f => ({n: p.n, t: f.t.trim()})));
    if (ocultos.length) L.unshift(`Hay texto que en el PDF no se veía (invisible, del color del fondo o tapado) y en Word SÍ se ve, en la página ${[...new Set(ocultos.map(o => o.n))].slice(0, 8).join(', ')}: ${ocultos.slice(0, 3).map(o => `«${o.t.slice(0, 40)}»`).join(', ')}${ocultos.length > 3 ? '…' : ''}. Puede ser algo que alguien creyó tachado.`);
    L.push('Los diseños complejos (columnas, cuadros, formularios) pueden cambiar.');
    return L;
  };

  // ---------- 2. piezas del .docx ----------
  function paquete() {
    const P = {rels: [], media: [], cabeceras: [], nums: [], enlaces: new Map(), nimg: 0, emitido: [], unidas: [], guardadas: [], palabras: null, separados: new Set(), pag: 0};
    P.rel = (tipo, destino, fuera) => { const id = 'rId' + (P.rels.length + 1); P.rels.push(`<Relationship Id="${id}" Type="${REL}${tipo}" Target="${xml(destino)}"${fuera ? ' TargetMode="External"' : ''}/>`); return id; };
    P.enlace = url => { if (!P.enlaces.has(url)) P.enlaces.set(url, P.rel('hyperlink', url, true)); return P.enlaces.get(url); };
    P.imagen = im => {                                    // la misma imagen (mismos bytes) entra una sola vez en el zip
      const igual = P.media.find(m => m.data.length === im.data.length && m.data.every((v, i) => v === im.data[i]));
      if (igual) return igual.rid;
      const nombre = `media/imagen${P.media.length + 1}.${im.ext === 'jpg' ? 'jpeg' : im.ext}`, rid = P.rel('image', nombre);
      P.media.push({nombre, data: im.data, rid}); return rid;
    };
    return P;
  }
  const rPr = (r, extra = '') => `<w:rPr>${extra}<w:rFonts w:ascii="${FUENTE[r.fam] || 'Arial'}" w:hAnsi="${FUENTE[r.fam] || 'Arial'}" w:cs="${FUENTE[r.fam] || 'Arial'}"/>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.c && !r.url ? `<w:color w:val="${r.c}"/>` : ''}<w:sz w:val="${Math.round(Math.max(2, Math.min(400, r.s || 11)) * 2)}"/>${r.va ? `<w:vertAlign w:val="${r.va}"/>` : ''}</w:rPr>`;
  const t = s => `<w:t xml:space="preserve">${xml(s)}</w:t>`;
  // trozos [{t, b, i, s, c, fam, url}] -> XML; los contiguos iguales se juntan y los enlaces se agrupan
  const conTab = s => s.split('\t').map(x => x ? t(x) : '').join('<w:tab/>');
  function runs(P, trozos) {
    const g = [];
    for (const r of trozos) { const u = g[g.length - 1], url = r.url && enlaceValido(r.url) || null; if (u && u.b === r.b && u.i === r.i && u.url === url && u.c === r.c && u.fam === r.fam && u.va === r.va && Math.round(u.s * 2) === Math.round(r.s * 2)) u.t += r.t; else g.push({...r, url}); P.emitido.push(r.t); }
    let out = '';
    for (let k = 0; k < g.length;) {
      const url = g[k].url; let j = k, dentro = '';
      while (j < g.length && g[j].url === url) { dentro += `<w:r>${rPr(g[j], url ? '<w:rStyle w:val="Hipervnculo"/>' : '')}${conTab(g[j].t)}</w:r>`; j++; }
      out += url ? `<w:hyperlink r:id="${P.enlace(url)}">${dentro}</w:hyperlink>` : dentro;
      k = j;
    }
    return out;
  }
  const unidos = (P, frags, sinTab) => {                  // espacios y guiones de fin de línea, como en Markdown
    const rs = MDX.unir(frags, false, P.palabras, sinTab);
    if (rs.separados) P.separados.add(P.pag);
    P.unidas.push(...rs.unidas); P.guardadas.push(...rs.guardadas);
    if (rs.length) { rs[0].t = rs[0].t.replace(/^\s+/, ''); rs[rs.length - 1].t = rs[rs.length - 1].t.replace(/\s+$/, ''); }
    return rs.filter(r => r.t);
  };
  const par = (cuerpo, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${cuerpo}</w:p>`;
  function dibujo(P, rid, w, h, nombre, rot, ancla) {
    const id = ++P.nimg, girada = rot === 90 || rot === 270, cx = emu(girada ? h : w), cy = emu(girada ? w : h);
    const g = `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${xml(nombre)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm${rot ? ` rot="${rot * 60000}"` : ''}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    const comun = `<wp:docPr id="${id}" name="${xml(nombre)}"/><wp:cNvGraphicFramePr/>`;
    if (!ancla) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(w)}" cy="${emu(h)}"/>${comun}${g}</wp:inline></w:drawing></w:r>`;
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(ancla.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(ancla.y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(w)}" cy="${emu(h)}"/><wp:wrapNone/>${comun}${g}</wp:anchor></w:drawing></w:r>`;
  }
  // tamaño de página de Word: hasta 22 pulgadas por lado; una mayor se encoge entera
  const escala = p => Math.min(1, 1584 / Math.max(p.w, p.h));
  const seccion = (p, m, refs) => `<w:sectPr>${refs}<w:type w:val="nextPage"/><w:pgSz w:w="${tw(Math.max(36, p.w * escala(p)))}" w:h="${tw(Math.max(36, p.h * escala(p)))}"${p.w > p.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(m.t)}" w:right="${tw(m.r)}" w:bottom="${tw(m.b)}" w:left="${tw(m.l)}" w:header="${tw(m.h)}" w:footer="${tw(m.f)}" w:gutter="0"/></w:sectPr>`;

  // ---------- 3. modo «Editable» ----------
  const alineacion = (b, L, R) => {
    const lineas = []; for (const f of b.frags || []) { if (f.nl || !lineas.length) lineas.push({x0: f.x0, x1: f.x1}); else { const u = lineas[lineas.length - 1]; u.x1 = Math.max(u.x1, f.x1); } }
    const centro = (L + R) / 2, ancho = R - L, s = b.s || 11;
    if (lineas.every(l => Math.abs((l.x0 + l.x1) / 2 - centro) < s && l.x1 - l.x0 < ancho * .85 && l.x0 > L + s * 1.5)) return 'center';
    if (lineas.every(l => Math.abs(l.x1 - R) < s * .6 && l.x0 > L + ancho * .35)) return 'right';
    if (lineas.length >= 3 && lineas.slice(0, -1).every(l => Math.abs(l.x1 - b.x1) < s * .25) && b.x1 > R - s) return 'both';
    return '';
  };
  // Saltos de línea que el autor puso a propósito: la línea anterior acaba tan lejos del margen que la palabra siguiente cabía
  function renglones(frags) {
    const lineas = []; for (const f of frags) { if (f.nl || !lineas.length) lineas.push([f]); else lineas[lineas.length - 1].push(f); }
    const grupos = [[...(lineas[0] || [])]];
    for (let i = 1; i < lineas.length; i++) {
      const ant = lineas[i - 1], fin = Math.max(...ant.map(f => f.x1)), R = ant[ant.length - 1].R || 0, f = lineas[i][0], txt = f.t.trim(), palabra = (f.x1 - f.x0) * (txt.split(/\s+/)[0].length + 1) / Math.max(1, f.t.length);
      // una línea con textos separados (firmas, nota al margen) conserva su salto
      if (MDX.separada(ant) || MDX.separada(lineas[i]) || (!/\p{L}[-\u00AD]$/u.test(ant[ant.length - 1].t.trimEnd()) && fin + palabra < R - f.s)) grupos.push([...lineas[i]]); else grupos[grupos.length - 1].push(...lineas[i]);
    }
    return grupos;
  }
  const parrafo = (P, b, e) => renglones(b.frags).map(g => runs(P, unidos(P, g).map(r => ({...r, s: r.s * e})))).filter(Boolean).join('<w:r><w:br/></w:r>');
  function numerar(P, b, lista) {                         // listas de Word con la MISMA marca que en el PDF
    const orig = b.orig, nivel = lista.nivel, num = /^(\(?)(\d+|[a-zA-Z])([.)])$/.exec(orig);
    const valor = num ? (/\d/.test(num[2]) ? +num[2] : num[2].toLowerCase().charCodeAt(0) - 96) : 0;
    const fmt = !num ? 'bullet' : /\d/.test(num[2]) ? 'decimal' : num[2] === num[2].toLowerCase() ? 'lowerLetter' : 'upperLetter';
    const texto = num ? `${num[1]}%${nivel + 1}${num[3]}` : orig, clave = nivel + fmt + texto;
    let n = lista.abiertas.get(nivel);
    if (!n || n.clave !== clave || (num && valor !== n.sig)) { n = {clave, id: P.nums.length + 1, nivel, fmt, texto, inicio: valor || 1}; P.nums.push(n); lista.abiertas.set(nivel, n); }
    n.sig = valor + 1; P.emitido.push(orig);
    return `<w:numPr><w:ilvl w:val="${nivel}"/><w:numId w:val="${n.id}"/></w:numPr>`;
  }
  function tabla(P, b, ancho) {
    const lim = b.lim, C = lim.length - 1, total = lim[C] - lim[0], k = Math.min(1, ancho / total);
    const cols = Array.from({length: C}, (_, i) => Math.max(200, tw((lim[i + 1] - lim[i]) * k)));
    const abiertas = new Array(C).fill(null);             // celdas combinadas hacia abajo: {faltan, span}
    const borde = b.conLineas ? 'single' : 'dotted', bordes = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(n => `<w:${n} w:val="${borde}" w:sz="4" w:space="0" w:color="808080"/>`).join('');
    let out = `<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a, v) => a + v, 0)}" w:type="dxa"/><w:tblBorders>${bordes}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    const celda = (c, span, vm, frags, texto) => {
      const w = cols.slice(c, c + span).reduce((a, v) => a + v, 0);
      let cuerpo = '';
      if (texto) {                                        // el texto de la celda va tal cual lo compone el detector; el estilo, del primer trozo
        const f = frags[0] || {s: 10}, todos = k2 => frags.length && frags.every(q => q[k2]);
        const x = frags.find(q => q.url);
        cuerpo = runs(P, [{t: texto, b: todos('b'), i: todos('i'), s: Math.min(f.s, 28), c: f.c, fam: f.fam, url: x && x.url}]);
      }
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${vm}</w:tcPr>${par(cuerpo, '<w:spacing w:before="0" w:after="0"/>')}</w:tc>`;
    };
    b.filas.forEach((f, r) => {
      let tr = '';
      for (let c = 0; c < C;) {
        const a = abiertas[c];
        if (a && a.faltan > 0) { a.faltan--; tr += celda(c, a.span, '<w:vMerge/>', [], ''); c += a.span; continue; }
        const span = Math.max(1, (b.spans[r] && b.spans[r][c]) || 1), rs = (b.rs[r] && b.rs[r][c]) || 1;
        if (rs > 1) abiertas[c] = {faltan: rs - 1, span};
        tr += celda(c, span, rs > 1 ? '<w:vMerge w:val="restart"/>' : '', (b.celdas[r] && b.celdas[r][c]) || [], f[c]); c += span;
      }
      out += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${tr}</w:tr>`;
    });
    return out + '</w:tbl>';
  }
  // cabecera o pie de una página: sus líneas, con el texto exacto de ESA página
  function parte(P, tipo, lineas, p) {
    if (!lineas.length) { P.vacias ||= {}; if (P.vacias[tipo]) return P.vacias[tipo]; }
    const n = P.cabeceras.filter(c => c.tipo === tipo).length + 1, nombre = `${tipo}${n}.xml`, propios = paquete();
    propios.emitido = P.emitido; propios.palabras = P.palabras; propios.unidas = P.unidas; propios.guardadas = P.guardadas;
    const cuerpo = lineas.map(l => { const c = (l.x0 + l.x1) / 2, jc = Math.abs(c - p.w / 2) < p.w * .08 ? 'center' : c > p.w * .6 ? 'right' : ''; return par(runs(propios, unidos(P, l.f, true)), `<w:spacing w:before="0" w:after="0"/>${jc ? `<w:jc w:val="${jc}"/>` : ''}`); }).join('') || par('');
    const raiz = tipo === 'header' ? 'w:hdr' : 'w:ftr', rid = P.rel(tipo, nombre);
    P.cabeceras.push({tipo, nombre, rid, xml: `${XML}<${raiz} ${NS}>${cuerpo}</${raiz}>`, rels: propios.rels});
    if (!lineas.length) P.vacias[tipo] = rid;
    return rid;
  }

  // imagenes = [{pag, ext, data, x0, y0, x1, y1 | null (sin sitio: al final de la página)}]
  WN.editable = async (JSZip, pags, imagenes = []) => {
    const P = paquete();
    const entrada = pags.map(p => ({...p, imgs: p.imgs.filter(r => r.archivo)}));
    const an = MDX.analizar(entrada, {porPaginas: true});
    P.palabras = an.palabras;                              // un guion de fin de línea solo se quita con prueba
    const hayCab = an.some(p => p.fuera.some(l => l.y < p.h / 2)), hayPie = an.some(p => p.fuera.some(l => l.y >= p.h / 2));
    let cuerpo = '';
    const porPagina = [];
    for (const [k, a] of an.entries()) {
      const p = pags[k], e = escala(p), inicio = P.emitido.length; P.pag = p.n;
      const cab = a.fuera.filter(l => l.y < a.h / 2), pie = a.fuera.filter(l => l.y >= a.h / 2);
      const cajas = a.bloques.filter(b => b.tipo !== 'img');
      const L = cajas.length ? Math.max(18, Math.min(...cajas.map(b => b.x0))) : 72, R = cajas.length ? Math.min(a.w - 18, Math.max(...cajas.map(b => b.x1))) : a.w - 72;
      const margen = {l: Math.min(L, a.w / 3) * e, r: Math.max(18, Math.min(a.w - R - 4, L)) * e, t: Math.max(18, Math.min(a.h / 3, a.bloques.length ? a.bloques[0].y0 - 2 : 72)) * e, b: 24 * e,
        h: (cab.length ? Math.max(8, cab[0].y - cab[0].s) : 18) * e, f: (pie.length ? Math.max(8, a.h - pie[pie.length - 1].y - 4) : 18) * e};
      const ancho = a.w * e - margen.l - margen.r;
      const refs = (hayCab ? `<w:headerReference w:type="default" r:id="${parte(P, 'header', cab, p)}"/>` : '') + (hayPie ? `<w:footerReference w:type="default" r:id="${parte(P, 'footer', pie, p)}"/>` : '');
      const lista = {abiertas: new Map(), nivel: 0}; let bases = [], prevY = null, xml2 = '', ultimoTabla = false;
      const imgPag = imagenes.filter(i => i.pag === p.n), usadas = new Set();
      const imagen = (im, w, h, rot) => { const f = Math.min(1, ancho / w, (a.h * e * .9) / h); return par(dibujo(P, P.imagen(im), w * f, h * f, `Imagen de la página ${p.n}`, rot), '<w:spacing w:before="0" w:after="0"/>'); };
      for (const b of a.bloques) {
        const antes = prevY === null ? 0 : Math.max(0, Math.min(72, b.y0 - prevY - (b.s || 10) * .25));
        const esp = `<w:spacing w:before="${tw(antes * e)}" w:after="0"/>`;
        ultimoTabla = false;
        if (b.tipo === 'li') {
          while (bases.length && b.x0 < bases[bases.length - 1] - 2) bases.pop(); if (!bases.length || b.x0 > bases[bases.length - 1] + 6) bases.push(b.x0);
          lista.nivel = Math.min(8, bases.length - 1);
          const np = numerar(P, b, lista), sangria = Math.max(0, b.xt - L) * e, marca = Math.max(9, b.xt - b.x0) * e;
          xml2 += par(parrafo(P, b, e), `<w:pStyle w:val="Prrafodelista"/>${np}${esp}<w:ind w:left="${tw(sangria)}" w:hanging="${tw(Math.min(marca, sangria || marca))}"/>`);
        } else {
          bases = []; lista.abiertas.clear();
          if (b.tipo === 'h' || b.tipo === 'p') {
            const jc = alineacion(b, L, R), sang = !jc && b.x0 - L > 6 ? `<w:ind w:left="${tw((b.x0 - L) * e)}"/>` : '';
            const trozos = b.tipo === 'h' ? runs(P, unidos(P, b.frags).map(r => ({...r, s: r.s * e}))) : parrafo(P, b, e);
            if (trozos) xml2 += par(trozos, `${b.tipo === 'h' ? `<w:pStyle w:val="Ttulo${Math.min(3, b.nivel)}"/>` : ''}${esp}${sang}${jc ? `<w:jc w:val="${jc}"/>` : ''}`);
          } else if (b.tipo === 'tabla') { if (prevY !== null) xml2 += par('', `<w:spacing w:before="0" w:after="0" w:line="${tw(Math.max(2, antes * e))}" w:lineRule="exact"/>`); xml2 += tabla(P, b, ancho); ultimoTabla = true; }
          else {
            const q = imgPag.find(i => !usadas.has(i) && i.x0 !== null && Math.abs(i.x0 - b.x0) < 1 && Math.abs(i.y0 - b.y0) < 1);
            if (q) { usadas.add(q); xml2 += imagen(q, (b.x1 - b.x0) * e, (b.y1 - b.y0) * e, q.rot); }
          }
        }
        prevY = b.y1;
      }
      for (const q of imgPag) if (!usadas.has(q)) xml2 += imagen(q, q.w * e, q.h * e, 0);
      if (p.girados.length) for (const l of MDX.lineas(p.girados.map(f => ({...f, x0: f.gx0 ?? f.x0})))) xml2 += par(runs(P, unidos(P, l.f)), '<w:spacing w:before="60" w:after="0"/>');
      const sec = seccion(p, margen, refs);
      // la sección se cierra en el último párrafo de la página (una tabla no puede llevarla: se añade uno mínimo)
      if (k < an.length - 1) {
        const i = xml2.lastIndexOf('<w:p>');
        if (!ultimoTabla && xml2.endsWith('</w:p>') && i >= 0) { const ult = xml2.slice(i); xml2 = xml2.slice(0, i) + (ult.startsWith('<w:p><w:pPr>') ? ult.replace('</w:pPr>', sec + '</w:pPr>') : ult.replace('<w:p>', `<w:p><w:pPr>${sec}</w:pPr>`)); }
        else xml2 += par('', `<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sec}`);
      } else { if (ultimoTabla || !xml2) xml2 += par(''); xml2 += sec; }
      cuerpo += xml2;
      porPagina.push(P.emitido.slice(inicio).join(' '));
    }
    return {bytes: await empaqueta(JSZip, P, cuerpo), an, texto: porPagina, unidas: P.unidas, guardadas: P.guardadas, separados: [...P.separados]};
  };

  // ---------- 4. modo «Igual que el PDF» ----------
  // fondos[k] = {data, ext} | null: la página sin su texto, como imagen detrás; el texto va en marcos de posición fija
  WN.igual = async (JSZip, pags, fondos = []) => {
    const P = paquete(); let cuerpo = ''; const porPagina = [];
    for (const [k, p] of pags.entries()) {
      const e = escala(p), inicio = P.emitido.length;
      let marcos = '';
      const todos = p.frags.concat(p.girados.map(f => ({...f, x0: f.gx0 ?? f.x0}))).map((f, id) => ({...f, id}));
      for (const l of MDX.lineas(todos)) for (const q of MDX.trozos(l)) {
        const s = mediana(q.f.map(f => f.s)), y = l.y - s * .92;
        marcos += par(runs(P, unidos(P, q.f).map(r => ({...r, s: r.s * e}))), `<w:framePr w:wrap="none" w:vAnchor="page" w:hAnchor="page" w:x="${tw(Math.max(0, q.x0) * e)}" w:y="${tw(Math.max(0, y) * e)}"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>`);
      }
      const f = fondos[k];
      const fondo = f ? dibujo(P, P.imagen(f), p.w * e, p.h * e, `Fondo de la página ${p.n}`, 0, {x: 0, y: 0}) : '';
      const sec = seccion(p, {l: 0, r: 0, t: 0, b: 0, h: 0, f: 0}, '');
      cuerpo += marcos + par(fondo, `<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${k < pags.length - 1 ? sec : ''}`) + (k < pags.length - 1 ? '' : sec);
      porPagina.push(P.emitido.slice(inicio).join(' '));
    }
    return {bytes: await empaqueta(JSZip, P, cuerpo), texto: porPagina, unidas: P.unidas, guardadas: P.guardadas};
  };

  // ---------- 5. paquete ----------
  async function empaqueta(JSZip, P, cuerpo) {
    const z = new JSZip(), f = (n, d, o = {}) => z.file(n, d, {createFolders: false, ...o});
    const W = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    const ov = (n, tipo) => `<Override PartName="${n}" ContentType="${tipo}"/>`;
    f('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${ov('/word/document.xml', W + 'document.main+xml')}${ov('/word/styles.xml', W + 'styles+xml')}${ov('/word/numbering.xml', W + 'numbering+xml')}${ov('/word/settings.xml', W + 'settings+xml')}${P.cabeceras.map(c => ov('/word/' + c.nombre, W + c.tipo + '+xml')).join('')}${ov('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}${ov('/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml')}</Types>`);
    f('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}extended-properties" Target="docProps/app.xml"/></Relationships>`);
    const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');       // sin título, rutas ni nombres de usuario
    f('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Mi PDF</dc:creator><cp:lastModifiedBy>Mi PDF</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created></cp:coreProperties>`);
    f('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mi PDF</Application></Properties>`);
    P.rel('styles', 'styles.xml'); P.rel('numbering', 'numbering.xml'); P.rel('settings', 'settings.xml');
    f('word/document.xml', `${XML}<w:document ${NS}><w:body>${cuerpo}</w:body></w:document>`);
    const rels = l => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.join('')}</Relationships>`;
    f('word/_rels/document.xml.rels', rels(P.rels));
    const estilo = (id, nombre, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    f('word/styles.xml', `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3].map(n => estilo('Ttulo' + n, 'heading ' + n, `<w:keepNext/><w:outlineLvl w:val="${n - 1}"/>`, `<w:b/><w:sz w:val="${40 - n * 6}"/>`)).join('')}${estilo('Prrafodelista', 'List Paragraph', '', '')}<w:style w:type="character" w:styleId="Hipervnculo"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`);
    const nivel = (n, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="${i === n.nivel ? n.inicio : 1}"/><w:numFmt w:val="${i === n.nivel ? n.fmt : 'bullet'}"/><w:lvlText w:val="${i === n.nivel ? xml(n.texto) : '•'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
    f('word/numbering.xml', `${XML}<w:numbering ${NS}>${P.nums.map(n => `<w:abstractNum w:abstractNumId="${n.id}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({length: n.nivel + 1}, (_, i) => nivel(n, i)).join('')}</w:abstractNum>`).join('')}${P.nums.map(n => `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.id}"/></w:num>`).join('')}</w:numbering>`);
    f('word/settings.xml', `${XML}<w:settings ${NS}><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    for (const c of P.cabeceras) { f('word/' + c.nombre, c.xml); if (c.rels.length) f(`word/_rels/${c.nombre}.rels`, rels(c.rels)); }
    for (const m of P.media) f('word/' + m.nombre, m.data, {compression: 'STORE'});
    return z.generateAsync({type: 'uint8array', compression: 'DEFLATE', compressionOptions: {level: 6}, mimeType: W + 'document'});
  }

  // ---------- 6. ¿está todo el texto? ----------
  // Cuenta las letras (sin espacios ni guiones) de lo que había y de lo que se escribió, por página. [] = todo está y nada de más.
  const cuenta = textos => { const m = new Map(); for (const s of textos) for (const c of String(s).replace(/[\s\u00AD-]/g, '')) m.set(c, (m.get(c) || 0) + 1); return m; };
  WN.falta = (pags, escrito) => pags.map((p, k) => {
    const a = cuenta(p.frags.concat(p.girados).map(f => f.t)), b = cuenta([escrito[k] || '']);
    let menos = 0, mas = 0;
    for (const [c, n] of a) menos += Math.max(0, n - (b.get(c) || 0));
    for (const [c, n] of b) mas += Math.max(0, n - (a.get(c) || 0));
    return menos || mas ? {pag: p.n, menos, mas} : null;
  }).filter(Boolean);

  if (typeof module !== 'undefined' && module.exports) module.exports = WN; else G.WN = WN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
