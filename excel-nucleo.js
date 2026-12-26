// PDF a Excel (T11): de las tablas detectadas (tablas.js) a un libro .xlsx con tipos de verdad. Puro (sin DOM ni pdf.js): lo usan excel.js y tools/excel-prueba.js.
// Regla de oro: ante la duda, TEXTO. Un número o una fecha solo se convierte si su columna deja claro qué significa; si no, se queda como está y se avisa.
(function (G) {
  const TAB = G.TAB || (typeof require === 'function' ? require('./tablas.js') : null);
  const XN = {};
  const agrupa = (vals, tol) => { const s = [...vals].sort((a, b) => a - b), out = []; let c = []; for (const v of s) { if (c.length && v - c[c.length - 1] > tol) { out.push(c); c = []; } c.push(v); } if (c.length) out.push(c); return out.map(x => x.reduce((a, b) => a + b, 0) / x.length); };

  // ---------- 1. tablas de una página ----------
  // m = {w, h, frags, segs} (MDX.modelo). -> [{pag, x0, y0, x1, y1, conLineas, lim, filas: [[{t, span, rs}]], titulo}]
  XN.pagina = (m, pag) => {
    const frags = m.frags.map((f, id) => ({...f, id}));
    const {tablas, usados} = TAB.detectar(frags, m.segs, m.w, true);
    const libres = frags.filter(f => !usados.has(f.id) && f.t.trim());
    const buenas = tablas.filter(t => t.filas.length * t.filas[0].length > 1 && !indice(t, XN.tituloDe(libres, t)));
    const porId = new Map(frags.map(f => [f.id, f]));
    return buenas.map(t => ({negrita: (i => i.length > 0 && i.every(id => porId.get(id) && porId.get(id).b))(t.filas[0].flatMap(c => c.ids || [])), sueltas: XN.sueltas(frags, t, buenas, XN.tituloDe(libres, t)), pag, pw: m.w, ph: m.h, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, conLineas: t.conLineas, lim: [...t.lim], filas: t.filas.map(f => Object.assign(f.map(c => ({t: c.t, span: c.span, rs: c.rs || 1})), {salto: f.salto, debil: f.debil || 0, junta: f.junta, negrita: (i => i.length > 0 && i.every(id => porId.get(id) && porId.get(id).b))(f.flatMap(c => c.ids || []))})), titulo: XN.tituloDe(libres, t)}));
  };
  // «Índice»: dos columnas, la segunda con números de página que solo crecen
  const indice = (t, titulo) => /^(índice|indice|contenidos?|tabla de contenidos?|sumario)$/i.test(titulo) && t.filas[0].length === 2
    && t.filas.every((f, i) => /^\d{1,4}$/.test(f[1].t) && (!i || +f[1].t >= +t.filas[i - 1][1].t));
  // líneas de texto pegadas a la tabla (a los lados, encima o debajo, encadenadas) que no quedan en ninguna: se avisa antes de guardar
  XN.sueltas = (frags, t, cajas, titulo) => {
    const dentro = f => cajas.some(c => { const x = (f.x0 + f.x1) / 2, y = f.y - f.s * .3; return x > c.x0 - 3 && x < c.x1 + 3 && y > c.y0 - 2 && y < c.y1 + 2; });
    const libres = frags.filter(f => f.t.trim() && !dentro(f) && f.x1 > t.x0 - 40 && f.x0 < t.x1 + 40).sort((a, b) => a.y - b.y || a.x0 - b.x0), lineas = [];
    for (const f of libres) { const u = lineas[lineas.length - 1]; if (u && f.y - u.y < 2) u.f.push(f); else lineas.push({y: f.y, s: f.s, f: [f]}); }
    let n = lineas.filter(l => l.y >= t.y0 && l.y <= t.y1 + 1).length, borde = t.y1;
    for (const l of lineas.filter(l => l.y > t.y1 + 1)) { if (l.y - borde > l.s * 2.4) break; borde = l.y; n++; }
    borde = t.y0 + 8;
    for (const l of lineas.filter(l => l.y < t.y0).reverse()) { if (borde - l.y > l.s * 2.6) break; borde = l.y; if (TAB.celdaTexto(l.f).replace(/:$/, '') !== titulo) n++; }
    return n;
  };
  // la línea suelta justo encima de la tabla, si es corta: sirve de nombre de hoja
  XN.tituloDe = (libres, t) => {
    const arriba = libres.filter(f => f.y < t.y0 + 2 && f.y > t.y0 - f.s * 3.5 && f.x1 > t.x0 - 20 && f.x0 < t.x1 + 20);
    if (!arriba.length) return '';
    const y = Math.max(...arriba.map(f => f.y)), linea = arriba.filter(f => Math.abs(f.y - y) < 2).sort((a, b) => a.x0 - b.x0);
    const txt = TAB.celdaTexto(linea);
    return txt.length <= 50 && !/[.,;]$/.test(txt) ? txt.replace(/:$/, '') : '';
  };

  // ---------- 2. tabla dibujada o corregida a mano: recuadro + bordes de columna ----------
  // Las filas salen de las líneas de texto; una línea suelta pegada a la anterior se une a ella. Un trozo de texto que cruza un borde se parte por el espacio más cercano.
  XN.manual = (frags, r, lim) => {
    const L = [...lim].sort((a, b) => a - b), n = L.length - 1;
    const trozos = [];
    for (const f of frags) {
      if (!f.t.trim()) continue;
      const cy = f.y - f.s * .3; if (cy < r.y0 || cy > r.y1 || (f.x0 + f.x1) / 2 < L[0] - 1 || f.x0 > L[n] || f.x1 < L[0]) continue;
      trozos.push(...TAB.partir(f, L.slice(1, -1)));
    }
    const bases = agrupa(trozos.map(f => f.y), 3), filas = bases.map(y => ({y, y0: y, c: Array.from({length: n}, () => [])}));
    for (const f of trozos) {
      const fi = filas.reduce((m, x) => Math.abs(x.y - f.y) < Math.abs(m.y - f.y) ? x : m);
      const cx = (f.x0 + f.x1) / 2; let k = 0; while (k < n - 1 && cx >= L[k + 1]) k++;
      fi.c[k].push(f); fi.s = Math.max(fi.s || 0, f.s);
    }
    for (let i = 1; i < filas.length; i++) {
      const llenas = filas[i].c.map((c, k) => c.length ? k : -1).filter(k => k >= 0);
      if (llenas.length === 1 && llenas[0] > 0 && !TAB.esDato(TAB.celdaTexto(filas[i].c[llenas[0]])) && !TAB.esDato(TAB.celdaTexto(filas[i - 1].c[llenas[0]])) && filas[i].y - filas[i - 1].y <= filas[i].s * 1.35 && filas[i - 1].c[llenas[0]].length) {
        const k = llenas[0], hueco = filas[i].y - filas[i - 1].y;
        if (!TAB.unionClara(TAB.celdaTexto(filas[i - 1].c[k]), TAB.celdaTexto(filas[i].c[k]), hueco, filas[i + 1] ? filas[i + 1].y - filas[i].y : hueco)) filas[i - 1].debil = (filas[i - 1].debil || 0) + 1;
        filas[i - 1].c[llenas[0]].push(...filas[i].c[llenas[0]]); filas[i - 1].y = filas[i].y; filas.splice(i, 1); i--; }
    }
    const saltos = TAB.saltos(filas.map(f => [f.y0, f.y]));
    return filas.map((f, i) => Object.assign(f.c.map(c => ({t: TAB.celdaTexto(c), span: 1, rs: 1})), {salto: saltos[i], debil: f.debil || 0}));
  };
  // bordes de columna de los trozos de un recuadro (huecos verticales que ningún texto cruza)
  XN.columnas = (frags, r) => {
    const f = frags.filter(x => x.t.trim() && x.y - x.s * .3 >= r.y0 && x.y - x.s * .3 <= r.y1 && x.x1 > r.x0 && x.x0 < r.x1).sort((a, b) => a.x0 - b.x0);
    const tramos = [];
    for (const x of f) { const u = tramos[tramos.length - 1]; if (u && x.x0 < u.x1 + x.s * .8) u.x1 = Math.max(u.x1, x.x1); else tramos.push({x0: x.x0, x1: x.x1}); }
    return [r.x0, ...tramos.slice(1).map((t, i) => (tramos[i].x1 + t.x0) / 2), r.x1];
  };

  // ---------- 3. tablas que siguen en la página siguiente ----------
  const textoFila = f => f.map(c => c.t.toLowerCase().replace(/\s+/g, ' ').trim()).join('\u0001');
  // ¿la de la página siguiente trae su propia cabecera? Texto en la primera fila sobre una columna de cifras o fechas, o en negrita
  const cabeceraPropia = (a, t) => {
    if (textoFila(t.filas[0]) === textoFila(a.filas[0]) || t.filas.length < 2 || !XN.cabeceras(t.filas)) return false;
    return t.negrita || t.filas[0].some((c, k) => c.t && t.filas.slice(1).filter(f => f[k] && f[k].t && parece(f[k].t)).length > (t.filas.length - 1) / 2);
  };
  XN.unir = tablas => {
    const out = [];
    for (const t of tablas) {
      const a = out[out.length - 1], n = t.filas[0].length;
      const misma = a && !t.aparte && t.pag === a.ultima + 1 && a.filas[0].length === n && a.lim.every((x, i) => Math.abs(x - t.lim[i]) < (t.conLineas && a.conLineas ? 4 : 30));
      const repetida = misma && textoFila(t.filas[0]) === textoFila(a.filas[0]) && t.filas[0].some(c => /\p{L}/u.test(c.t));
      const seguida = misma && a.uy1 > a.ph * .7 && t.y0 < t.ph * .25 && !t.titulo && !cabeceraPropia(a, t);
      // solo la primera tabla de su página puede continuar la última de la anterior
      if (misma && (repetida || seguida) && !out.some(q => q !== a && q.ultima === t.pag)) {
        let k = repetida ? 1 : 0;                        // cabeceras de varias filas: se quitan todas las que coincidan
        while (k && k < 4 && k < t.filas.length && k < a.filas.length && textoFila(t.filas[k]) === textoFila(a.filas[k]) && t.filas[k].every(c => !c.t || !parece(c.t) || /^(19|20)\d\d$/.test(c.t))) k++;
        if (!repetida) {                                 // unión sin cabecera repetida: sus cifras no sirven de prueba a las otras
          a.cortes.push(a.filas.length);
          const cifras = f => f.filas.slice(XN.cabeceras(f.filas)).flatMap(r => r.map((c, i) => c.t && parece(c.t) ? i : -1));
          const antes = new Set(cifras(a));
          if (!cifras(t).some(i => i >= 0 && antes.has(i))) a.dudas.push({pag: t.pag, uid: t.uid});
        }
        a.filas.push(...t.filas.slice(k)); a.ultima = t.pag; a.uy1 = t.y1; a.partes.push(t); a.sueltas = (a.sueltas || 0) + (t.sueltas || 0); if (repetida) a.repetidas++;
      } else out.push({...t, filas: [...t.filas], ultima: t.pag, uy1: t.y1, repetidas: 0, partes: [t], cortes: [], dudas: []});
    }
    return out;
  };

  // ---------- 4. números y fechas ----------
  const CUR = '(?:US\\$|\\$|€|Q\\.?|GTQ|USD|EUR)';
  const RE_NUM = new RegExp(`^(\\()?\\s*([-−+])?\\s*(${CUR})?\\s*([-−+])?\\s*(\\d(?:[\\d.,\\u00a0\\u202f ]*\\d)?)\\s*([-−])?\\s*(%)?\\s*(${CUR})?\\s*(\\))?$`);
  // -> null (no es un número) | {neg, paren, cur, antes, pct, txt: cifras con separadores, dec: ','|'.'|null (lo que demuestra), dudoso: sep|null}
  XN.leerNumero = s => {
    const m = RE_NUM.exec(String(s).trim()); if (!m) return null;
    const [, par1, sg1, cur1, sg2, cuerpo, sg3, pct, cur2, par2] = m;
    if (!!par1 !== !!par2 || (cur1 && cur2) || [sg1, sg2, sg3].filter(Boolean).length > 1) return null;
    const signo = sg1 || sg2 || sg3;
    const txt = cuerpo.replace(/[\u00a0\u202f]/g, ' ');
    const r = {neg: !!par1 || signo === '-' || signo === '−', mas: signo === '+', paren: !!par1, cur: cur1 || cur2 || '', antes: !!cur1, pct: !!pct, txt, dec: null, dudoso: null, grupo: null};
    const seps = txt.replace(/\d/g, '');
    if (!seps) return r;
    const tipos = [...new Set(seps)];
    if (tipos.includes(' ')) {                             // miles con espacio: solo con decimales o moneda (si no, puede ser un teléfono)
      const x = /^(\d{1,3}(?: \d{3})+)(?:([.,])(\d+))?$/.exec(txt); if (!x || !(x[2] || r.cur)) return null;
      r.grupo = ' '; r.dec = x[2] || null; return r;
    }
    if (tipos.length === 2) {
      const dec = seps[seps.length - 1], gr = dec === '.' ? ',' : '.';
      if (seps.split(dec).length !== 2) return null;
      const [ent, fr] = txt.split(dec);
      if (!new RegExp(`^\\d{1,3}(\\${gr}\\d{3})+$`).test(ent) || !/^\d+$/.test(fr)) return null;
      r.dec = dec; r.grupo = gr; return r;
    }
    const sep = tipos[0], partes = txt.split(sep);
    if (partes.length > 2) {                               // 1.234.567: miles; 1.2.3 o 192.168.0.1: no es un número
      if (!/^\d{1,3}$/.test(partes[0]) || partes[0] === '0' || !partes.slice(1).every(p => p.length === 3)) return null;
      r.grupo = sep; r.dec = sep === '.' ? ',' : '.'; return r;
    }
    const [ent, fr] = partes;
    if (fr.length !== 3 || ent.length > 3 || /^0/.test(ent)) { if (ent.length > 1 && /^0/.test(ent)) return null; r.dec = sep; return r; }
    r.dudoso = sep; return r;                              // «1.234»: ¿mil doscientos treinta y cuatro o uno coma dos?
  };
  // Convierte con el separador decimal ya decidido -> {v, fmt} | null (se queda como texto)
  XN.aNumero = (r, dec) => {
    const gr = dec === '.' ? ',' : '.';
    let t = r.txt.replace(/ /g, '');
    if (r.grupo === dec) return null;
    const grupos = t.includes(gr);
    if (grupos) { const ent = t.split(dec)[0]; if (!new RegExp(`^\\d{1,3}(\\${gr}\\d{3})+$`).test(ent)) return null; }
    t = t.split(gr).join('').replace(dec, '.');
    const [ent, fr = ''] = t.split('.');
    if ((ent + fr).replace(/^0+/, '').length > 15) return null;            // Excel solo guarda 15 cifras
    let v = Number(t); if (!isFinite(v)) return null;
    const d = Math.min(fr.length, 10), base = (grupos || r.grupo === ' ' || r.cur ? '#,##0' : '0') + (d ? '.' + '0'.repeat(d) : '');
    let fmt = base;
    if (r.pct) { v = +(v / 100).toFixed(d + 2); fmt = base + '%'; }
    else if (r.cur) { const c = `"${r.cur}"`, hueco = /[€]|EUR|USD|GTQ/.test(r.cur) && !r.antes ? ' ' : ''; fmt = r.antes ? c + base : base + hueco + c; }
    if (r.paren) fmt = `${fmt};(${fmt})`;
    if (r.neg && v) v = -v;
    return {v, fmt: fmt === '0' ? 'General' : fmt};
  };

  const MESES = {ene: 1, enero: 1, jan: 1, january: 1, feb: 2, febrero: 2, february: 2, mar: 3, marzo: 3, march: 3, abr: 4, abril: 4, apr: 4, april: 4, may: 5, mayo: 5, jun: 6, junio: 6, june: 6, jul: 7, julio: 7, july: 7, ago: 8, agosto: 8, aug: 8, august: 8, sep: 9, sept: 9, set: 9, septiembre: 9, september: 9, oct: 10, octubre: 10, october: 10, nov: 11, noviembre: 11, november: 11, dic: 12, diciembre: 12, dec: 12, december: 12};
  // -> null | {a, b, y, hh, mm, ss, orden: 'ymd'|'dmy'|'mdy'|null (ambiguo), sep, nombre}
  XN.leerFecha = s => {
    s = String(s).trim();
    let m = /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (m) {
      const [, p, sep, q, t, hh, mm, ss] = m, hora = hh === undefined ? null : [+hh, +mm, +(ss || 0)];
      if (hora && (hora[0] > 23 || hora[1] > 59 || hora[2] > 59)) return null;
      if (p.length === 4) return t.length <= 2 ? {orden: 'ymd', y: +p, mes: +q, dia: +t, sep, hora, largo: true} : null;
      if (p.length > 2 || !(t.length === 4 || (t.length === 2 && sep !== '.'))) return null;
      const y = t.length === 4 ? +t : +t < 30 ? 2000 + +t : 1900 + +t, a = +p, b = +q;
      if (a < 1 || b < 1 || a > 31 || b > 31 || (a > 12 && b > 12)) return null;
      return {orden: a > 12 ? 'dmy' : b > 12 ? 'mdy' : null, a, b, y, sep, hora, largo: t.length === 4, igual: a === b};
    }
    m = /^(\d{1,2})(?:[ -]|\s+de\s+)([a-záéíóú]+)\.?(?:[ -]|\s+de\s+|\s+del\s+)(\d{4}|\d{2})$/i.exec(s);
    if (m && MESES[m[2].toLowerCase()]) return {orden: 'ymd', y: m[3].length === 4 ? +m[3] : +m[3] < 30 ? 2000 + +m[3] : 1900 + +m[3], mes: MESES[m[2].toLowerCase()], dia: +m[1], nombre: true};
    m = /^([a-z]+)\.?\s+(\d{1,2}),\s*(\d{4})$/i.exec(s);
    if (m && MESES[m[1].toLowerCase()]) return {orden: 'ymd', y: +m[3], mes: MESES[m[1].toLowerCase()], dia: +m[2], nombre: true};
    return null;
  };
  XN.aFecha = (r, orden) => {
    let {y, mes, dia} = r;
    if (r.orden !== 'ymd') { if (r.orden && r.orden !== orden) return null; if (!orden && !r.igual) return null; const dm = orden !== 'mdy'; dia = dm ? r.a : r.b; mes = dm ? r.b : r.a; }
    const [h, mi, se] = r.hora || [0, 0, 0], d = new Date(Date.UTC(y, mes - 1, dia, h, mi, se));
    if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia || d < Date.UTC(1900, 2, 1) || y > 9999) return null;
    let fmt = r.nombre ? 'd-mmm-yyyy' : r.orden === 'ymd' ? 'yyyy-mm-dd' : (orden === 'mdy' ? ['mm', 'dd'] : ['dd', 'mm']).concat('yyyy').join(r.sep === '.' ? '.' : r.sep === '-' ? '-' : '/');
    if (r.hora) fmt += r.hora[2] ? ' hh:mm:ss' : ' hh:mm';
    return {v: d, fmt};
  };

  // Cabeceras cuyas columnas son identificadores: sus enteros no son cantidades
  const RE_CODIGO = /(?<!\p{L})(c[óo]d(igo)?s?|c[óo]digos?|codes?|ids?|cels?|documentos?|nro|boletas?|pasaportes?|p[óo]lizas?|tel[ée]fonos?|dpi|nit|dni|cui|nif|tel[ée]fono|tel|celular|m[óo]vil|phone|whatsapp|contacto|cuenta|account|iban|tarjeta|c\.?p|postal|zip|sku|isbn|ean|serie|referencia|reference|ref|factura|folio|expediente|carn[ée]|matr[íi]cula|placa|n[úu]m(ero)? de (?!unidades|empleados|personas|horas|d[íi]as)|n\.?[ºo°])(?!\p{L})/iu;

  const RE_VERSION = /(?<!\p{L})(versi[óo]n|version|cap[íi]tulos?|chapter|secci[óo]n|section|apartado|numeral|inciso)(?!\p{L})/iu;   // «1.10» no es un decimal
  const RE_OTRA_MONEDA = /^\(?-?\s*(£|¥|S\/\.?|R\$|MX\$|MXN)\s*-?\d[\d.,]*\)?$|^-?\d[\d.,]*\s*(£|¥|MXN)$/;

  // Filas de cabecera: la primera si es toda de texto (y la segunda también cuando la primera agrupa columnas)
  const parece = t => !!(XN.leerNumero(t) || XN.leerFecha(t));
  XN.cabeceras = filas => {
    const esCab = f => f.some(c => c.t) && f.every(c => !c.t || !parece(c.t) || /^(19|20)\d\d$/.test(c.t));
    if (filas.length < 2 || !esCab(filas[0]) || filas[0].every(c => /^(19|20)\d\d$/.test(c.t))) return 0;
    return filas.length > 2 && (filas[0].some(c => c.span > 1) || filas[0].some(c => c.rs > 1)) && esCab(filas[1]) ? 2 : 1;
  };

  // opciones: {numeros: 'auto'|'punto'|'coma'|'texto', fechas: 'auto'|'dmy'|'mdy'|'texto'}
  // -> {filas: [[{t, v, fmt, tipo: 'num'|'fecha'|'texto'|'vacia', span, rs}]], cab, avisos: [texto]}
  XN.tipar = (tabla, op = {}) => {
    const cab = XN.cabeceras(tabla.filas), n = Math.max(...tabla.filas.map(f => f.length)), avisos = [];
    const filas = tabla.filas.map(f => f.map(c => ({t: c.t, v: c.t || null, tipo: c.t ? 'texto' : 'vacia', fmt: null, span: c.span, rs: c.rs || 1})));
    // Tramos: en una tabla sin líneas, una fila con un solo rótulo puede separar dos tablas. La prueba del formato de un tramo no vale para otro.
    const tramo = []; let tr = 0;
    let conDatos = false;                                 // una fila sin datos en negrita tras filas con datos puede ser otra cabecera, haya o no hueco
    tabla.filas.forEach((f, r) => { const llenas = f.filter(c => c.t), sin = TAB.sinDatos(llenas.map(c => c.t)), otra = f.negrita && sin && conDatos; if (r >= cab && !sin) conDatos = true; if (otra || f.salto || (tabla.cortes || []).includes(r) || (!tabla.conLineas && n > 1 && llenas.length === 1 && !parece(llenas[0].t))) tr++; tramo.push(tr); });
    for (let k = 0; k < n; k++) {
      const titulo = tabla.filas.slice(0, cab).map(f => f[k] ? f[k].t : '').join(' ').trim(), nombre = titulo ? `«${titulo.slice(0, 30)}»` : `${k + 1}`;
      const todas = filas.slice(cab).map(f => f[k]).filter(c => c && c.t && c.span === 1), cuantas = q => q === 1 ? '1 valor' : q + ' valores';
      const codigo = RE_CODIGO.test(titulo) || todas.some(c => /^0\d+$/.test(c.t));
      let dudosas = 0, malas = 0, ejF = '', mezcla = false, ajenas = 0, dudosos = 0, ej = '', largos = 0, codigos = 0, otros = 0, conMas = 0;
      for (let g = 0; g <= tr; g++) {
      const celdas = filas.slice(cab).filter((f, r) => tramo[r + cab] === g).map(f => f[k]).filter(c => c && c.t && c.span === 1);
      const fechas = celdas.map(c => [c, XN.leerFecha(c.t)]).filter(x => x[1]);
      const nums = celdas.filter(c => !XN.leerFecha(c.t)).map(c => [c, XN.leerNumero(c.t)]).filter(x => x[1]);
      // fechas
      if (fechas.length && op.fechas !== 'texto') {
        const vistos = new Set(fechas.map(x => x[1].orden).filter(o => o === 'dmy' || o === 'mdy'));
        const orden = op.fechas === 'dmy' || op.fechas === 'mdy' ? op.fechas : vistos.size === 1 ? [...vistos][0] : null;
        for (const [c, r] of fechas) {
          const x = XN.aFecha(r, orden);
          if (x) { c.v = x.v; c.fmt = x.fmt; c.tipo = 'fecha'; } else if (!orden && r.orden !== 'ymd' && !(vistos.size < 2 && r.orden)) { dudosas++; ejF ||= c.t; mezcla ||= vistos.size > 1; } else malas++;
        }
      }
      ajenas += celdas.filter(c => RE_OTRA_MONEDA.test(c.t)).length;
      // números
      if (nums.length && op.numeros !== 'texto') {
        const vistos = new Set(nums.map(x => x[1].dec).filter(Boolean));
        const dec = op.numeros === 'punto' ? '.' : op.numeros === 'coma' ? ',' : vistos.size === 1 ? [...vistos][0] : null;
        const simple = r => !r.dec && !r.dudoso && !r.grupo && !r.cur && !r.pct && !r.paren;
        for (const [c, r] of nums) {
          if (RE_VERSION.test(titulo) && !r.cur && !r.pct) { codigos++; continue; }
          if (simple(r) && (codigo || /^0\d/.test(r.txt))) { codigos++; continue; }
          if (simple(r) && r.mas) { conMas++; continue; }               // «+502…», «+8»: se queda como está escrito
          if (simple(r) && r.txt.length > 11) { largos++; continue; }
          if (r.dudoso && !dec) { dudosos++; ej ||= c.t; continue; }
          if (!dec && vistos.size > 1) { otros++; continue; }
          const x = XN.aNumero(r, dec || r.dec || '.');
          if (x) { c.v = x.v; c.fmt = x.fmt; c.tipo = 'num'; } else if (r.txt.replace(/\D/g, '').length > 15) largos++; else otros++;
        }
      }
      }
      if (dudosas) avisos.push(`Columna ${nombre}: ${cuantas(dudosas)} como ${ejF} pueden ser día/mes o mes/día${mezcla ? ' (en la columna hay de los dos)' : ''}: como texto. Si sabes el orden, elígelo en «Fechas».`);
      if (malas) avisos.push(`Columna ${nombre}: ${cuantas(malas)} con forma de fecha no válida (o anterior a 1900), como texto.`);
      if (ajenas) avisos.push(`Columna ${nombre}: ${cuantas(ajenas)} en una moneda que no se convierte (£, S/, R$, MXN…), como texto.`);
      if (dudosos) avisos.push(`Columna ${nombre}: ${cuantas(dudosos)} como ${ej} pueden ser miles o decimales: como texto. Elige «Punto» o «Coma» en «Decimales».`);
      if (conMas) avisos.push(`Columna ${nombre}: ${cuantas(conMas)} con «+» delante, como texto.`);
      if (codigos) avisos.push(`Columna ${nombre}: parece un código, teléfono, identificador o numeración; como texto, para no perder ceros ni cifras (${cuantas(codigos)}).`);
      if (largos) avisos.push(`Columna ${nombre}: ${cuantas(largos)} con demasiadas cifras, como texto (Excel redondearía).`);
      if (otros) avisos.push(`Columna ${nombre}: como texto lo que no encaja con el resto de la columna (${cuantas(otros)}).`);
    }
    for (const f of filas) for (const c of f) {
      if (c.tipo === 'texto' && /^[=+\-@\t\r]/.test(c.v)) c.fmt = '@';          // nunca es una fórmula: texto, y sigue siéndolo si se edita
    }
    const rotas = filas.flat().filter(c => /\ufffd/.test(c.t)).length;
    if (rotas) avisos.unshift(`${rotas === 1 ? '1 celda tiene' : rotas + ' celdas tienen'} letras que el PDF no permite leer (se ven como «\ufffd»): compáralas con el original.`);
    if (tabla.sueltas) avisos.unshift(`${tabla.sueltas === 1 ? '1 línea junto a la tabla no se incluye' : tabla.sueltas + ' líneas junto a la tabla no se incluyen'}: compruébalo en la página.`);
    // filas con una sola celda que no parecen una sección ni un total: trozos de una celda de varias líneas, o un IBAN o número partido
    const solas = tabla.conLineas || n < 2 ? 0 : tabla.filas.filter((f, r) => {
      const k = f.findIndex(c => c.t); if (r < cab || k < 0 || f.filter(c => c.t).length !== 1 || f[k].span > 1) return false;
      const dato = TAB.esDato(f[k].t), total = r === tabla.filas.length - 1 && dato && /[.,]\d{2}\D*$|[$€£Q]/.test(f[k].t);
      return !total && (dato || k > 0 || !!f.junta);
    }).length;
    if (solas) avisos.unshift(solas === 1 ? '1 fila tiene una sola celda: revísala.' : `${solas} filas tienen una sola celda: revísalas.`);
    const unidas = tabla.filas.reduce((a, f) => a + (f.debil || 0), 0);
    if (unidas) avisos.unshift(`${unidas === 1 ? 'Se unió 1 línea' : `Se unieron ${unidas} líneas`} a la fila de arriba como texto partido: revísalas.`);
    for (const d of tabla.dudas || []) avisos.unshift(`La página ${d.pag} se ha unido a la anterior porque tiene las mismas columnas. Si es otra tabla, sepárala.`);
    return {filas, cab, avisos};
  };

  // ---------- 5. libro ----------
  XN.nombreHoja = (s, usados) => {
    let b = String(s || '').replace(/[\u0000-\u001f]/g, '').replace(/[\[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').slice(0, 31).trim() || 'Tabla';
    if (/^(history|historial)$/i.test(b)) b += ' 1';
    let n = b;
    for (let k = 2; usados.has(n.toLowerCase()); k++) { const suf = ` (${k})`; n = b.slice(0, 31 - suf.length).trim() + suf; }
    usados.add(n.toLowerCase()); return n;
  };
  const limpio = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '').slice(0, 32767);
  // tablas = [{nombre, tipada}] ; modo 'hojas' (una por tabla) | 'una' (todas en una hoja, separadas por una fila en blanco)
  XN.libro = async (ExcelJS, tablas, modo) => {
    const wb = new ExcelJS.Workbook(), usados = new Set(); wb.creator = 'Mi PDF'; wb.lastModifiedBy = 'Mi PDF';
    let ws = null, fila = 0; const anchos = [];
    const ajusta = () => { if (ws) anchos.forEach((a, i) => { ws.getColumn(i + 1).width = Math.min(60, Math.max(8, a + 2)); }); };
    for (const {nombre, tipada} of tablas) {
      if (modo !== 'una' || !ws) { ajusta(); anchos.length = 0; ws = wb.addWorksheet(XN.nombreHoja(modo === 'una' ? 'Tablas' : nombre, usados)); fila = 0; }
      if (modo === 'una') { if (fila) fila++; if (tablas.length > 1) { const c = ws.getCell(++fila, 1); c.value = limpio(nombre); c.font = {bold: true, size: 12}; } }
      const base = fila;
      tipada.filas.forEach((f, r) => f.forEach((x, k) => {
        if (!x.span) return;
        const c = ws.getCell(base + r + 1, k + 1);
        if (x.tipo !== 'vacia') { c.value = typeof x.v === 'string' ? limpio(x.v) : x.v; if (x.fmt) c.numFmt = x.fmt; }
        if (r < tipada.cab) c.font = {bold: true};
        const largo = x.tipo === 'fecha' ? (x.fmt || '').length : String(x.t).length;
        if (x.span === 1) anchos[k] = Math.max(anchos[k] || 0, largo);
        if (typeof x.v === 'string' && x.v.length > 60) c.alignment = {wrapText: true, vertical: 'top'};
        if (x.span > 1 || x.rs > 1) { try { ws.mergeCells(base + r + 1, k + 1, base + r + x.rs, k + x.span); } catch {} c.alignment = {vertical: 'middle', horizontal: r < tipada.cab ? 'center' : undefined, wrapText: true}; }
      }));
      fila = base + tipada.filas.length;
      if (modo !== 'una' && tipada.cab) ws.views = [{state: 'frozen', ySplit: tipada.cab}];
    }
    ajusta();
    return new Uint8Array(await wb.xlsx.writeBuffer());
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = XN; else G.XN = XN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
