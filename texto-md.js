'use strict';
// PDF a Markdown / texto (T9), sin IA: heurísticas sobre el texto posicionado que da pdf.js. Puro (sin DOM): lo usan convertir.js y las pruebas de Node.
// Modelo de página (puntos, origen arriba a la izquierda, y hacia abajo):
//   {n, w, h, frags: [{t, x0, x1, y, s, b, i}], segs: [{x0, y0, x1, y1}], enlaces: [{x0, y0, x1, y1, url}], imgs: [{x0, y0, x1, y1, archivo?}]}
//   y = línea base, s = tamaño de letra, b/i = negrita/cursiva (por el nombre de la fuente).
// MDX.analizar(paginas, opts) -> [{n, w, h, bloques: [{tipo, nivel?, x0, y0, x1, y1, frags, …}]}]
//   tipos: 'h' (nivel 1-4), 'p', 'li' (marca: 'b' | número | letra, nivel), 'tabla' (filas), 'img' (archivo)
// MDX.aMarkdown(analisis, opts) y MDX.aTexto(analisis, opts) -> texto. MDX.textoPagina(pag) -> texto plano de una página (notas de PowerPoint).
(function (G) {
  const MDX = {};
  const LETRA = /\p{L}/u, MIN = /^\p{Ll}/u;
  const mediana = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const FIN_FRASE = /[.!?:;»”"…)\]]\s*$/;

  // ---------- 1. líneas ----------
  function lineas(frags) {
    const f = frags.filter(x => x.t && x.t.trim()).slice().sort((a, b) => a.y - b.y || a.x0 - b.x0), out = [];
    for (const x of f) {
      const u = out[out.length - 1];
      if (u && Math.abs(x.y - u.y) <= Math.max(1.5, Math.min(x.s, u.sz) * .4)) { u.f.push(x); u.sz = Math.max(u.sz, x.s); u.y = (u.y * (u.f.length - 1) + x.y) / u.f.length; }
      else out.push({y: x.y, sz: x.s, f: [x]});
    }
    // superíndices y subíndices (marca de nota al pie): una «línea» de letra mucho menor, pegada a otra línea, se une a ella
    for (let i = 0; i < out.length; i++) {
      const l = out[i], nb = [out[i + 1], out[i - 1]].filter(Boolean);
      for (const v of nb) {
        // Chromium (y otros) suben la marca con letra del 83 % de la línea: hasta 85 % vale si es muy corta (una o dos cifras, *, †)
        const marca = l.f.map(x => x.t).join('').trim().length <= 3 ? .85 : .75;
        if (l.f.every(x => x.s <= v.sz * marca) && Math.abs(l.y - v.y) <= v.sz * .9 && v.f.some(x => l.f[0].x0 >= x.x0 - 1 && l.f[0].x0 <= x.x1 + x.s * .6 && x.s > l.f[0].s)) {
          v.f.push(...l.f); v.y = v.y; out.splice(i, 1); i--; break;
        }
      }
    }
    for (const l of out) {
      l.f.sort((a, b) => a.x0 - b.x0);
      let pes = 0, tam = 0, b = 0, it = 0;
      for (const x of l.f) { const n = x.t.length; pes += n; tam += x.s * n; if (x.b) b += n; if (x.i) it += n; }
      l.s = tam / (pes || 1); l.b = b / (pes || 1); l.i = it / (pes || 1);
      l.x0 = l.f[0].x0; l.x1 = Math.max(...l.f.map(x => x.x1));
    }
    return out;
  }
  const textoLinea = l => l.f.map(x => x.t).join(' ').replace(/\s+/g, ' ').trim();
  const trozos = l => {                                  // segmentos separados por un hueco ancho
    const s = [];
    for (const x of l.f) { const u = s[s.length - 1]; if (u && x.x0 - u.x1 < l.s * 1.5) { u.f.push(x); u.x1 = Math.max(u.x1, x.x1); } else s.push({x0: x.x0, x1: x.x1, f: [x]}); }
    return s;
  };
  const dePartes = (fs, base) => { const l = {y: base.y, f: fs}; let pes = 0, tam = 0, b = 0, it = 0; for (const x of fs) { const n = x.t.length; pes += n; tam += x.s * n; if (x.b) b += n; if (x.i) it += n; } l.s = tam / (pes || 1); l.b = b / (pes || 1); l.i = it / (pes || 1); l.x0 = fs[0].x0; l.x1 = Math.max(...fs.map(x => x.x1)); return l; };

  // ---------- 2. columnas ----------
  // Devuelve una lista de «elementos de flujo» en orden de lectura: {y, lineas:[...]}; una banda a dos columnas es un solo elemento (izquierda entera y luego derecha).
  function flujo(ls, w) {
    if (ls.length < 6) return ls.map(l => ({y: l.y, lineas: [l]}));
    const info = ls.map(l => ({l, t: trozos(l)}));
    // candidatos: centros de los huecos anchos entre trozos; gana el que más líneas tienen hueco en esa posición
    const cand = new Set();
    for (const q of info) for (let k = 0; k + 1 < q.t.length; k++) {
      const a = q.t[k].x1, b = q.t[k + 1].x0;
      if (b - a >= Math.max(10, q.l.s * 1.1)) { const c = (a + b) / 2; if (c > w * .25 && c < w * .75) cand.add(Math.round(c)); }
    }
    let mejor = null;
    for (const c of cand) {
      let n = 0;
      for (const q of info) for (let k = 0; k + 1 < q.t.length; k++) if (q.t[k].x1 + 3 <= c && q.t[k + 1].x0 - 3 >= c) { n++; break; }
      if (!mejor || n > mejor.n) mejor = {c, n};
    }
    if (!mejor || mejor.n < 4) return ls.map(l => ({y: l.y, lineas: [l]}));
    const c = mejor.c;
    const clase = q => {
      const izq = q.t.filter(z => z.x1 <= c + 2), der = q.t.filter(z => z.x0 >= c - 2);
      if (izq.length + der.length < q.t.length) return 'cruza';
      return izq.length && der.length ? 'split' : izq.length ? 'izq' : 'der';
    };
    const cl = info.map(clase), out = [];
    let i = 0;
    while (i < ls.length) {
      if (cl[i] === 'cruza') { out.push({y: ls[i].y, lineas: [ls[i]]}); i++; continue; }
      let j = i; while (j + 1 < ls.length && cl[j + 1] !== 'cruza') j++;
      let ini = i, fin = j; while (ini <= fin && cl[ini] !== 'split') ini++; while (fin >= ini && cl[fin] !== 'split') fin--;
      let splits = 0; for (let k = ini; k <= fin; k++) if (cl[k] === 'split') splits++;
      if (splits >= 3) {
        for (let k = i; k < ini; k++) out.push({y: ls[k].y, lineas: [ls[k]]});
        const L = [], R = [];
        for (let k = ini; k <= fin; k++) {
          const q = info[k], izq = q.t.filter(z => z.x1 <= c + 2).flatMap(z => z.f), der = q.t.filter(z => z.x0 >= c - 2).flatMap(z => z.f);
          if (izq.length) L.push(dePartes(izq, ls[k])); if (der.length) R.push(dePartes(der, ls[k]));
        }
        out.push({y: ls[ini].y, lineas: [...L, ...R], banda: true, partir: L.length});
        for (let k = fin + 1; k <= j; k++) out.push({y: ls[k].y, lineas: [ls[k]]});
      } else for (let k = i; k <= j; k++) out.push({y: ls[k].y, lineas: [ls[k]]});
      i = j + 1;
    }
    return out;
  }

  // ---------- 3. tamaños de letra: cuerpo y títulos ----------
  function tamanos(paginasLineas) {
    const peso = new Map();
    for (const ls of paginasLineas) for (const l of ls) { const k = Math.round(l.s * 2) / 2; peso.set(k, (peso.get(k) || 0) + textoLinea(l).length); }
    let cuerpo = 0, mx = -1; for (const [k, v] of peso) if (v > mx) { mx = v; cuerpo = k; }
    const mayores = [...peso.keys()].filter(k => k >= cuerpo * 1.15).sort((a, b) => a - b);
    if (!mayores.length) return {cuerpo, nivel: () => 0};
    // k-means en una dimensión (k = 1..4) sobre los tamaños mayores que el cuerpo
    const K = Math.min(4, mayores.length); let cent = Array.from({length: K}, (_, i) => mayores[Math.round(i * (mayores.length - 1) / Math.max(1, K - 1))]);
    for (let it = 0; it < 20; it++) {
      const gr = cent.map(() => []);
      for (const v of mayores) { let b = 0; for (let k = 1; k < K; k++) if (Math.abs(v - cent[k]) < Math.abs(v - cent[b])) b = k; gr[b].push(v); }
      const nuevo = gr.map((g, k) => g.length ? g.reduce((a, b2) => a + b2, 0) / g.length : cent[k]);
      if (nuevo.every((v, k) => Math.abs(v - cent[k]) < .01)) break; cent = nuevo;
    }
    cent = [...new Set(cent.map(v => Math.round(v * 10) / 10))].sort((a, b) => b - a);
    return {cuerpo, nivel: s => {
      if (s < cuerpo * 1.12) return 0;
      let b = 0; for (let k = 1; k < cent.length; k++) if (Math.abs(s - cent[k]) < Math.abs(s - cent[b])) b = k;
      return b + 1;
    }};
  }

  // ---------- 4. encabezados y pies repetidos ----------
  const clavePie = t => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
  function repetidos(pags, lsPag, cuerpo) {
    const n = pags.length, quitar = pags.map(() => new Set());
    if (n < 2) return quitar;
    const cuenta = new Map();
    lsPag.forEach((ls, p) => {
      const vistas = new Set();
      for (const l of ls) {
        const enZona = l.y < pags[p].h * .1 || l.y > pags[p].h * .9;
        if (!enZona || l.s > cuerpo * 1.15) continue;
        const k = clavePie(textoLinea(l)); if (k) vistas.add(k);
      }
      for (const k of vistas) cuenta.set(k, (cuenta.get(k) || 0) + 1);
    });
    const minimo = Math.max(2, Math.ceil(n * .5));
    lsPag.forEach((ls, p) => { for (const l of ls) { const enZona = l.y < pags[p].h * .1 || l.y > pags[p].h * .9; if (enZona && l.s <= cuerpo * 1.15 && (cuenta.get(clavePie(textoLinea(l))) || 0) >= minimo) quitar[p].add(l); } });
    return quitar;
  }

  // ---------- 5. bloques ----------
  const MARCA = /^(?:([•·▪●◦‣∙■□◆◇➢➤➔►▸○*]|[–—-](?=\s))|(\d{1,3}[.)])|(\(?[a-zA-Z][.)]))\s+(?=\S)/;
  function marcaDe(texto) {
    const m = MARCA.exec(texto + ' '); if (!m) return null;
    if (m[1]) return {tipo: 'b', largo: m[0].length};
    if (m[2]) return {tipo: 'n', valor: parseInt(m[2], 10), largo: m[0].length};
    const v = m[3].replace(/[().]/g, '');
    if (!/^[a-z]$/i.test(v)) return null;                // «Hola)» no es una marca
    return {tipo: 'l', valor: v, largo: m[0].length};
  }

  // frags de una línea con la marca (•, «1.», «a)») quitada
  function sinMarca(l, largo) {
    let falta = largo; const fs = [];
    for (const x of l.f) {
      if (falta <= 0) { fs.push(x); continue; }
      const tn = x.t.replace(/\s+/g, ' ').trim();
      if (falta >= tn.length) { falta -= tn.length + 1; continue; }
      fs.push({...x, t: tn.slice(falta)}); falta = 0;
    }
    return fs;
  }

  function bloquesPagina(pag, ls, ctx, opts) {
    const bl = [];
    const yAnt = {v: null};
    const flu = flujo(ls, pag.w);
    // tablas y flujo en orden vertical
    const elems = flu.map(e => ({y: e.y, e}));
    for (const t of ctx.tablas) elems.push({y: t.y0 + 1e-3, t});
    for (const im of ctx.imgs) elems.push({y: im.y0, im});
    elems.sort((a, b) => a.y - b.y);
    let pdist = ctx.dist;                                // distancia normal entre líneas del cuerpo
    for (const el of elems) {
      if (el.t) {
        const t = el.t;
        bl.push({tipo: 'tabla', x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, filas: t.filas.map(f => f.map(c => c.t)), spans: t.filas.map(f => f.map(c => c.span)), conLineas: t.conLineas,
          lim: t.lim, rs: t.filas.map(f => f.map(c => c.rs || 1)), ids: t.filas.map(f => f.map(c => c.ids))}); yAnt.v = null; continue;
      }
      if (el.im) { bl.push({tipo: 'img', x0: el.im.x0, y0: el.im.y0, x1: el.im.x1, y1: el.im.y1, archivo: el.im.archivo || null}); yAnt.v = null; continue; }
      for (const l of el.e.lineas) {
        const texto = textoLinea(l), niv = ctx.nivel(l.s);
        const prev = bl[bl.length - 1];
        const gap = yAnt.v === null ? Infinity : l.y - yAnt.v;
        const nuevaLinea = fs => fs.map((x, k) => k === 0 ? {...x, nl: true} : x);
        if (niv && texto.length <= 160 && !(opts.soloTitulosCortos && /[.]$/.test(texto) && texto.length > 80)) {
          if (prev && prev.tipo === 'h' && prev.nivel === niv && gap < l.s * 1.7) { prev.frags.push(...nuevaLinea(l.f)); prev.y1 = l.y; }
          else bl.push({tipo: 'h', nivel: niv, x0: l.x0, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: l.f.map(x => ({...x})), s: l.s});
          yAnt.v = l.y; continue;
        }
        const mc = marcaDe(texto);
        if (mc && l.f.length) {
          const fs = sinMarca(l, mc.largo);
          if (fs.length) {
            const xt = fs[0].x0;
            bl.push({tipo: 'li', orig: texto.slice(0, mc.largo).trim(), marca: mc.tipo === 'b' ? 'b' : mc.valor, mtipo: mc.tipo, x0: l.x0, xt, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: fs, s: l.s});
            yAnt.v = l.y; continue;
          }
        }
        // ¿continúa el bloque anterior?
        const normal = pdist || l.s * 1.5;
        const sigue = prev && (prev.tipo === 'p' || prev.tipo === 'li') && Math.abs(prev.s - l.s) < 1 && gap <= normal * 1.35 &&
          (prev.tipo === 'li' ? l.x0 >= prev.xt - l.s * .8 : l.x0 - (prev.xl === undefined ? prev.x0 : prev.xl) < l.s * 1.6);
        if (sigue) { prev.frags.push(...nuevaLinea(l.f)); prev.y1 = l.y; prev.x1 = Math.max(prev.x1, l.x1); prev.xl = l.x0; }
        else bl.push({tipo: 'p', x0: l.x0, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: l.f.map(x => ({...x})), s: l.s, xl: l.x0});
        yAnt.v = l.y;
      }
    }
    return bl;
  }

  // opts.porPaginas (PDF a Word): no se unen párrafos entre páginas y cada página devuelve sus líneas de encabezado y pie ('fuera')
  MDX.analizar = (paginas, opts = {}) => {
    const o = {encabezados: true, tablas: true, enlaces: true, ...opts};
    const lsPag = paginas.map(p => {
      const f = p.frags.filter(x => x.t && x.t.trim()).map((x, k) => ({...x, id: k}));
      for (const x of f) if (o.enlaces && p.enlaces) { const cx = (x.x0 + x.x1) / 2, cy = x.y - x.s * .3; const e = p.enlaces.find(q => cx >= q.x0 && cx <= q.x1 && cy >= q.y0 && cy <= q.y1); if (e) x.url = e.url; }
      return {f};
    });
    // tablas por página
    const tabs = paginas.map((p, k) => {
      if (!o.tablas || typeof TAB === 'undefined') return {tablas: [], usados: new Set()};
      return TAB.detectar(lsPag[k].f, p.segs || [], p.w);
    });
    const lineasPag = paginas.map((p, k) => lineas(lsPag[k].f.filter(x => !tabs[k].usados.has(x.id))));
    const tm = tamanos(lineasPag), cuerpo = tm.cuerpo;
    const quitar = o.encabezados ? repetidos(paginas, lineasPag, cuerpo) : paginas.map(() => new Set());
    // distancia normal entre líneas del cuerpo (mediana de las separaciones menores de 2,5 veces el tamaño)
    const ds = [];
    lineasPag.forEach((ls, k) => { const q = ls.filter(l => !quitar[k].has(l) && Math.abs(l.s - cuerpo) < 1); for (let i = 1; i < q.length; i++) { const d = q[i].y - q[i - 1].y; if (d > 0 && d < q[i].s * 2.6) ds.push(d); } });
    const dist = mediana(ds) || cuerpo * 1.4;
    const res = paginas.map((p, k) => {
      const ls = lineasPag[k].filter(l => !quitar[k].has(l));
      const ctx = {tablas: tabs[k].tablas, imgs: p.imgs || [], nivel: tm.nivel, dist};
      const res1 = {n: p.n, w: p.w, h: p.h, bloques: bloquesPagina(p, ls, ctx, o)};
      if (o.porPaginas) {
        res1.fuera = lineasPag[k].filter(l => quitar[k].has(l)); res1.columnas = flujo(ls, p.w).some(e => e.banda);
        const porId = new Map(lsPag[k].f.map(f => [f.id, f]));
        for (const b of res1.bloques) if (b.tipo === 'tabla') b.celdas = b.ids.map(f => f.map(c => c.map(id => porId.get(id))));
      }
      return res1;
    });
    // unir un párrafo cortado por el salto de página
    for (let k = 1; k < res.length && !o.porPaginas; k++) {
      const a = res[k - 1].bloques, b = res[k].bloques; const u = a[a.length - 1], v = b[0];
      if (u && v && u.tipo === 'p' && v.tipo === 'p' && !FIN_FRASE.test(u.frags[u.frags.length - 1].t) && MIN.test(v.frags[0].t.trim()) && Math.abs(u.s - v.s) < 1) {
        v.frags[0].nl = true; u.frags.push(...v.frags); u.y1 = v.y1; b.shift(); u.sigPag = true;
      }
    }
    res.tamanos = {cuerpo, dist};
    return res;
  };

  // ---------- 6. texto de un párrafo ----------
  function unir(frags, md) {
    // devuelve [{t, b, i, url}] ya con los espacios y los guiones de fin de línea resueltos
    const out = []; let acum = '';
    for (const x of frags) {
      let t = x.t.replace(/\u00AD/g, '');
      const prev = out[out.length - 1];
      if (prev) {
        if (x.nl) {
          if (/\p{L}-$/u.test(acum) && MIN.test(t.trimStart()) && !/\s$/.test(acum)) { out.guiones = (out.guiones || 0) + 1; prev.t = prev.t.replace(/-$/, ''); acum = acum.replace(/-$/, ''); t = t.trimStart(); }
          else if (!/\s$/.test(acum) && !/^\s/.test(t)) t = ' ' + t;
        } else if (x.x0 - prev.x1 > x.s * .15 && !/\s$/.test(acum) && !/^\s/.test(t)) t = ' ' + t;
      }
      acum += t; out.push({t, b: !!x.b, i: !!x.i, url: x.url || null, x1: x.x1, s: x.s, c: x.c, fam: x.fam});
    }
    return out;
  }
  MDX.destino = r => String(r).replace(/[ ()<>\[\]\\"']/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));   // sin espacios ni paréntesis: vale en cualquier lector de Markdown
  const esc = (t, tabla) => { t = t.replace(/\\/g, '\\\\').replace(/([*_`\[\]<>])/g, '\\$1'); return tabla ? t.replace(/\|/g, '\\|') : t; };
  function inline(frags, md, titulo) {
    const rs = unir(frags, md);
    if (!md) return rs.map(r => r.t).join('').replace(/\s+/g, ' ').trim();
    // fusionar trozos contiguos con el mismo estilo
    const g = [];
    for (const r of rs) { const u = g[g.length - 1]; if (u && u.b === r.b && u.i === r.i && u.url === r.url) u.t += r.t; else g.push({...r}); }
    let s = '';
    for (let k = 0; k < g.length;) {
      const url = g[k].url; let j = k; while (j < g.length && g[j].url === url) j++;
      let parte = '';
      for (let q = k; q < j; q++) {
        const r = g[q], lead = /^\s*/.exec(r.t)[0], trail = /\s*$/.exec(r.t.slice(lead.length))[0], core = r.t.slice(lead.length, r.t.length - trail.length);
        if (!core) { parte += r.t; continue; }
        const m = titulo ? '' : (r.b && r.i ? '***' : r.b ? '**' : r.i ? '*' : '');
        parte += lead + m + esc(core) + m + trail;
      }
      if (url) { const lead = /^\s*/.exec(parte)[0], trail = /\s*$/.exec(parte.slice(lead.length))[0]; s += lead + '[' + parte.trim() + '](' + url.replace(/\)/g, '%29').replace(/\s/g, '%20') + ')' + trail; }
      else s += parte;
      k = j;
    }
    return s.replace(/\*\*\*\*|\*\* \*\*/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  // ---------- 7. salida ----------
  function textoBloque(b, md) { return inline(b.frags, md, b.tipo === 'h'); }
  MDX.aMarkdown = (an, opts = {}) => {
    const out = []; let lista = null;                    // lista = {x0, n}
    const cierra = () => { lista = null; };
    an.forEach((p, k) => {
      if (opts.separarPaginas && k > 0) { out.push('---'); cierra(); }
      let bases = null;
      for (const b of p.bloques) {
        if (b.tipo === 'li') {
          if (!bases) bases = [];
          const nivel = (() => { while (bases.length && b.x0 < bases[bases.length - 1] - 2) bases.pop(); if (!bases.length || b.x0 > bases[bases.length - 1] + 6) bases.push(b.x0); return bases.length - 1; })();
          const t = textoBloque(b, true), sangria = '    '.repeat(nivel);
          const marca = b.mtipo === 'n' ? b.marca + '. ' : b.mtipo === 'l' ? '- ' + b.marca + ') ' : '- ';
          const linea = sangria + marca + t;
          if (lista && lista.m === b.mtipo) out[out.length - 1] += '\n' + linea; else out.push(linea);
          lista = {x0: b.x0, m: b.mtipo}; continue;
        }
        cierra(); bases = null;
        if (b.tipo === 'h') out.push('#'.repeat(Math.min(6, b.nivel)) + ' ' + textoBloque(b, true));
        else if (b.tipo === 'p') { let t = textoBloque(b, true); if (/^(#{1,6}\s|>|\+\s|-\s|\d{1,3}[.)]\s)/.test(t)) t = '\\' + t; if (t) out.push(t); }
        else if (b.tipo === 'tabla') out.push(tablaMd(b));
        else if (b.tipo === 'img') out.push(`![${opts.altImagen || 'Imagen'}](${b.archivo ? MDX.destino(opts.carpetaImg ? opts.carpetaImg + '/' + b.archivo : b.archivo) : ''})`.replace('()', '(imagen-no-guardada)'));
      }
    });
    return out.filter(Boolean).join('\n\n') + '\n';
  };
  function tablaMd(b) {
    const filas = b.filas.filter(f => f.some(c => c)), n = Math.max(...filas.map(f => f.length));
    if (!filas.length) return '';
    const cel = c => esc(String(c || ''), true).replace(/\s+/g, ' ');
    const lin = f => '| ' + Array.from({length: n}, (_, i) => cel(f[i])).join(' | ') + ' |';
    return [lin(filas[0]), '| ' + Array(n).fill('---').join(' | ') + ' |', ...filas.slice(1).map(lin)].join('\n');
  }
  MDX.aTexto = (an, opts = {}) => {
    const out = [];
    an.forEach((p, k) => {
      if (opts.separarPaginas && k > 0) out.push('----------');
      let bases = null, lista = null;
      for (const b of p.bloques) {
        if (b.tipo === 'li') {
          if (!bases) bases = [];
          const nivel = (() => { while (bases.length && b.x0 < bases[bases.length - 1] - 2) bases.pop(); if (!bases.length || b.x0 > bases[bases.length - 1] + 6) bases.push(b.x0); return bases.length - 1; })();
          const m = b.mtipo === 'b' ? '-' : b.mtipo === 'n' ? b.marca + '.' : b.marca + ')';
          const l = '    '.repeat(nivel) + m + ' ' + textoBloque(b, false);
          if (lista === b.mtipo) out[out.length - 1] += '\n' + l; else out.push(l);       // otra clase de lista: línea en blanco entre las dos
          lista = b.mtipo; continue;
        }
        lista = null; bases = null;
        if (b.tipo === 'h' || b.tipo === 'p') { const t = textoBloque(b, false); if (t) out.push(t); }
        else if (b.tipo === 'tabla') out.push(b.filas.map(f => f.join('\t')).join('\n'));
      }
    });
    return out.join('\n\n') + '\n';
  };
  MDX.textoPagina = pag => {                              // texto plano de una página en orden de lectura (notas de PowerPoint)
    const an = MDX.analizar([pag], {encabezados: false});
    return MDX.aTexto(an, {}).trim();
  };
  MDX.inline = inline; MDX.unir = unir; MDX.lineas = lineas; MDX.trozos = trozos;


  // ---------- 8. modelo de página desde pdf.js (el mismo código en la app y en las pruebas de Node) ----------
  const EN_NEGRITA = /bold|black|heavy|semibold|demi|negrita|extrabold/i, EN_CURSIVA = /italic|oblique|cursiva|slanted/i;
  MDX.modelo = async (page, lib, op = {}) => {
    const vp = page.getViewport({scale: 1}), tc = await page.getTextContent();
    const OPS = lib.OPS, ol = op.sinTrazos ? {fnArray: [], argsArray: []} : await page.getOperatorList();
    const nombres = new Map();
    const fuente = id => {
      if (nombres.has(id)) return nombres.get(id);
      let r = {b: false, i: false, fam: ''};
      try {
        const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null, nm = String((f && (f.name || f.loadedName)) || '');
        r = {b: EN_NEGRITA.test(nm) || !!(f && f.bold), i: EN_CURSIVA.test(nm) || !!(f && f.italic),
          fam: /courier|mono|consol/i.test(nm) ? 'mono' : /times|roman|georgia|garamond|(?<!sans[- ]?)serif/i.test(nm) ? 'serif' : ''};
      } catch {}
      nombres.set(id, r); return r;
    };
    const frags = [];
    for (const it of tc.items) {
      if (it.str === undefined || !it.str.trim()) continue;
      const m = lib.Util.transform(vp.transform, it.transform);
      const rot = Math.abs(m[1]) > Math.abs(m[0]) * .2 || m[0] <= 0;             // texto girado (marcas de agua en diagonal, rótulos laterales): no es texto de lectura
      const s = Math.hypot(m[2], m[3]) || Math.hypot(m[0], m[1]);
      if ((rot || s < 3) && !op.todo) continue;                                   // «todo» (PDF a Word): nada se descarta
      const f = fuente(it.fontName);
      frags.push({t: it.str.replace(/\u0000/g, '\ufffd'), x0: m[4], x1: m[4] + it.width * (vp.scale || 1), y: m[5], s, b: f.b, i: f.i, fam: f.fam, ...(rot ? {rot: true} : {})});
    }
    // trazos rectos e imágenes
    const segs = [], imgs = [];
    let ctm = vp.transform.slice(); const pila = [];
    const por = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    const pt = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
    let trazo = [];                                       // pares de puntos [[x,y],[x,y]] ya en espacio de página
    const delgado = r => Math.min(r.x1 - r.x0, r.y1 - r.y0) <= 1.6;
    const traza = ops => {
      const [lista, co] = ops; let k = 0, cur = null, ini = null; const out = [];
      for (const o of lista) {
        if (o === OPS.moveTo) { cur = ini = pt(co[k], co[k + 1]); k += 2; }
        else if (o === OPS.lineTo) { const q = pt(co[k], co[k + 1]); k += 2; if (cur) out.push({l: [cur, q]}); cur = q; }
        else if (o === OPS.curveTo) { cur = pt(co[k + 4], co[k + 5]); k += 6; }
        else if (o === OPS.curveTo2 || o === OPS.curveTo3) { cur = pt(co[k + 2], co[k + 3]); k += 4; }
        else if (o === OPS.closePath) { if (cur && ini) { out.push({l: [cur, ini]}); cur = ini; } }
        else if (o === OPS.rectangle) {
          const x = co[k], y = co[k + 1], w = co[k + 2], h = co[k + 3]; k += 4;
          const a = pt(x, y), b = pt(x + w, y), c2 = pt(x + w, y + h), d = pt(x, y + h);
          out.push({rect: {x0: Math.min(a[0], c2[0]), x1: Math.max(a[0], c2[0]), y0: Math.min(a[1], c2[1]), y1: Math.max(a[1], c2[1])}, l: [a, b, c2, d]});
        }
      }
      return out;
    };
    const pinta = (trazar, rellenar) => {
      for (const e of trazo) {
        if (e.rect) {
          const r = e.rect;
          if (trazar) { segs.push({x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y0}, {x0: r.x0, y0: r.y1, x1: r.x1, y1: r.y1}, {x0: r.x0, y0: r.y0, x1: r.x0, y1: r.y1}, {x0: r.x1, y0: r.y0, x1: r.x1, y1: r.y1}); }
          else if (rellenar && delgado(r)) segs.push({x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1});
        } else if (trazar) segs.push({x0: e.l[0][0], y0: e.l[0][1], x1: e.l[1][0], y1: e.l[1][1]});
      }
    };
    const PINTA = new Map([[OPS.stroke, [1, 0]], [OPS.closeStroke, [1, 0]], [OPS.fill, [0, 1]], [OPS.eoFill, [0, 1]], [OPS.fillStroke, [1, 1]], [OPS.eoFillStroke, [1, 1]], [OPS.closeFillStroke, [1, 1]], [OPS.closeEOFillStroke, [1, 1]]]);
    for (let i = 0; i < ol.fnArray.length; i++) {
      const fn = ol.fnArray[i], a = ol.argsArray[i];
      if (fn === OPS.save) pila.push(ctm.slice()); else if (fn === OPS.restore) { if (pila.length) ctm = pila.pop(); }
      else if (fn === OPS.transform) ctm = por(ctm, a);
      else if (fn === OPS.constructPath) trazo = trazo.concat(traza(a));
      else if (PINTA.has(fn)) { pinta(...PINTA.get(fn)); trazo = []; }
      else if (fn === OPS.endPath) trazo = [];
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject) {
        const c = [pt(0, 0), pt(1, 0), pt(0, 1), pt(1, 1)], xs = c.map(q => q[0]), ys = c.map(q => q[1]);
        const r = {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), id: typeof (a && a[0]) === 'string' ? a[0] : i};
        const giro = Math.round(Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]) / (Math.PI / 2)) * 90; if (giro) r.rot = (giro + 360) % 360;
        if (r.x1 - r.x0 >= 12 && r.y1 - r.y0 >= 12) imgs.push(r);
      }
    }
    const enlaces = [];
    try {
      const notas = await page.getAnnotations({intent: 'display'});
      if (op.todo) for (const an of notas) {             // campos rellenos y cuadros de texto: no están en el texto de la página y se perderían
        if (an.hidden || (an.annotationFlags & 2) || !an.rect) continue;
        let t = '';
        if (an.subtype === 'FreeText') t = (an.contentsObj && an.contentsObj.str) || an.contents || '';
        else if (an.subtype === 'Widget') t = an.checkBox ? (an.fieldValue && an.fieldValue !== 'Off' ? '\u2612' : '\u2610') : an.radioButton ? (an.fieldValue === an.buttonValue ? '\u2612' : '\u2610')
          : an.fieldType === 'Tx' && !(an.fieldFlags & 8192) ? String(an.fieldValue || '') : an.fieldType === 'Ch' ? [].concat(an.fieldValue || []).join(', ') : '';
        const r = vp.convertToViewportRectangle(an.rect), x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]), h = Math.abs(r[3] - r[1]), lineas = String(t).split(/\r\n|\r|\n/);
        const s = Math.max(6, Math.min(12, h / lineas.length * .7));
        lineas.forEach((l, k) => { if (l.trim()) frags.push({t: l, x0: x0 + 2, x1: Math.max(r[0], r[2]), y: y0 + Math.min(h, s * 1.2 * (k + 1)), s, b: false, i: false, fam: '', anot: true}); });
      }
      for (const an of notas) {
        const url = an.url || an.unsafeUrl; if (an.subtype !== 'Link' || !url || !/^(https?:|mailto:)/i.test(url)) continue;
        const r = vp.convertToViewportRectangle(an.rect); enlaces.push({x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]), url});
      }
    } catch {}
    return {w: vp.width, h: vp.height, frags, segs, imgs, enlaces};
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MDX; else G.MDX = MDX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
