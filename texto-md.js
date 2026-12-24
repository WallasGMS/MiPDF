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
      const grande = l.f.reduce((m, x) => x.s > m.s ? x : m, l.f[0]);   // letra pequeña subida o bajada: superíndice o subíndice
      for (const x of l.f) { const d = x.y - grande.y; if (x.s <= grande.s * .85 && (d < -grande.s * .15 || d > grande.s * .08)) { x.va = d < 0 ? 'superscript' : 'subscript'; x.sb = grande.s; } else delete x.va; }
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
  // Orden de lectura. Se buscan franjas verticales vacías con texto a los dos lados que se solapen en altura (no hace falta que compartan línea base):
  // cada lado se lee entero, uno detrás de otro (tres columnas: se repite dentro de cada lado). Un recuadro estrecho junto al texto principal va al final.
  // items = trozos de texto y objetos {caja, x0, x1, y0, y1}. -> [{y, l: línea} | {y, obj}] en orden de lectura; info.columnas si hubo reordenación.
  function ordenar(items, info = {}) {
    const out = []; let col = 0;
    const plano = its => {
      const ls = lineas(its.filter(x => !x.caja)); col++;
      const Rc = Math.max(...ls.map(l => l.x1));
      for (const l of ls) {                               // margen derecho de SU columna (para saber si la palabra siguiente cabía)
        l.Rc = Rc;
        const xs = ls.filter(o => Math.abs(o.s - l.s) < 1).map(o => o.x1).sort((a, b) => a - b);
        l.R = xs[Math.min(xs.length - 1, Math.floor(xs.length * (xs.length >= 8 ? .93 : 1)))]; l.col = col;
        for (const f of l.f) f.R = l.R;
      }
      if (ls.filter(l => Math.abs(l.x1 - l.R) < l.s * .5).length >= Math.max(3, ls.length * .5)) for (const l of ls) {      // columna justificada
        const h = l.f.slice(1).map((f, i) => f.x0 - l.f[i].x1).filter(g => g > l.s * .3);
        if (h.length >= 2 && l.x1 >= l.R - l.s * .5 && Math.max(...h) < Math.min(...h) * 1.3) for (const f of l.f) f.just = true;
      }
      out.push(...[...ls.map(l => ({y: l.y, l})), ...its.filter(x => x.caja).map(b => ({y: b.y0 + 1e-3, obj: b}))].sort((a, b) => a.y - b.y));
    };
    const region = (its, nivel) => {
      const texto = its.filter(x => !x.caja);
      if (texto.length < 6 || nivel > 3) return plano(its);
      const segs = [];
      for (const l of lineas(texto)) { let u = null; for (const f of l.f) { if (u && f.x0 - u.x1 < l.s * .9) { u.f.push(f); u.x1 = Math.max(u.x1, f.x1); } else segs.push(u = {x0: f.x0, x1: f.x1, y: l.y, s: l.s, f: [f]}); } }
      const s = mediana(segs.map(q => q.s));
      for (const b of its.filter(x => x.caja)) segs.push({x0: b.x0, x1: b.x1, y: (b.y0 + b.y1) / 2, s: 0, f: [b], caja: true});
      segs.sort((a, b) => a.y - b.y || a.x0 - b.x0);
      const minX = Math.min(...segs.map(q => q.x0)), maxX = Math.max(...segs.map(q => q.x1)), total = maxX - minX;
      const lado = (q, c) => q.x1 <= c + 1 ? 'i' : q.x0 >= c - 1 ? 'd' : 'x';
      const valida = banda => {                           // ¿los dos lados de esta franja son columnas de texto?
        const L = banda.i.filter(q => !q.caja), R = banda.d.filter(q => !q.caja);
        if (L.length < 3 || R.length < 3 || mediana(L.map(q => q.x1 - q.x0)) < s * 7 || mediana(R.map(q => q.x1 - q.x0)) < s * 7) return 0;
        const solape = Math.min(L[L.length - 1].y, R[R.length - 1].y) - Math.max(L[0].y, R[0].y);
        const hueco = Math.min(...banda.d.map(q => q.x0)) - Math.max(...banda.i.map(q => q.x1));
        return solape >= s * 1.8 && hueco >= Math.max(7, s * .8) ? Math.min(L.length, R.length) : 0;
      };
      const partir = c => {
        const partes = []; let b = null;
        for (const q of segs) { const k = lado(q, c); if (k === 'x') { partes.push({cruza: q}); b = null; } else { if (!b) partes.push(b = {i: [], d: []}); b[k].push(q); } }
        for (const p of partes) if (p.i) p.n = valida(p);
        return partes;
      };
      let mejor = null;
      for (const c of new Set(segs.filter(q => !q.caja && q.x0 > minX + s * 6).map(q => Math.round(q.x0 - 2)))) {
        const partes = partir(c), n = partes.reduce((a, p) => a + (p.n || 0), 0);
        if (n && (!mejor || n > mejor.n)) mejor = {n, partes};
      }
      if (!mejor) return plano(its);
      let seguido = []; const aparte = [], hayAncho = mejor.partes.some(p => p.cruza && !p.cruza.caja && p.cruza.x1 - p.cruza.x0 > total * .6);
      const vacia = () => { if (seguido.length) plano(seguido); seguido = []; };
      for (const p of mejor.partes) {
        if (p.cruza) { seguido.push(...p.cruza.f); continue; }
        if (!p.n) { seguido.push(...p.i.flatMap(q => q.f), ...p.d.flatMap(q => q.f)); continue; }
        const ancho = g => Math.max(...g.map(q => q.x1)) - Math.min(...g.map(q => q.x0)), wi = ancho(p.i), wd = ancho(p.d);
        info.columnas = true;
        const principal = mediana((wi > wd ? p.i : p.d).filter(q => !q.caja).map(q => q.x1 - q.x0));   // tres columnas iguales no son un recuadro
        if (hayAncho && Math.min(wi, wd) < total * .4 && Math.max(wi, wd) > total * .5 && Math.min(wi, wd) < principal * .65) {      // recuadro lateral: el texto principal sigue seguido
          seguido.push(...(wi > wd ? p.i : p.d).flatMap(q => q.f)); aparte.push((wi > wd ? p.d : p.i).flatMap(q => q.f)); info.lateral = true; continue;
        }
        vacia(); region(p.i.flatMap(q => q.f), nivel + 1); region(p.d.flatMap(q => q.f), nivel + 1);
      }
      vacia(); for (const a of aparte) region(a, nivel + 1);
    };
    // un recuadro con borde (tabla de una sola columna) al lado del texto, con el texto rodeándolo: va al final, sin partir los párrafos
    const texto = items.filter(x => !x.caja), ancho = texto.length ? Math.max(...texto.map(x => x.x1)) - Math.min(...texto.map(x => x.x0)) : 0;
    const flota = items.filter(b => b.tabla && b.tabla.filas.every(f => f.length === 1) && b.x1 - b.x0 < ancho * .5 &&
      texto.filter(f => f.y > b.y0 && f.y < b.y1 && (f.x1 <= b.x0 + 1 || f.x0 >= b.x1 - 1)).length >= 3);
    if (flota.length) info.columnas = info.lateral = true;
    region(items.filter(x => !flota.includes(x)), 0);
    for (const b of flota) out.push({y: b.y0, obj: b});
    return out;
  }
  // ¿queda dudoso el orden? líneas seguidas que saltan de lado casi a la misma altura, o varias líneas con un hueco enorme en medio
  function ordenDudoso(es) {
    let saltos = 0, huecos = 0, a = null;
    for (const e of es) {
      const l = e.l; if (!l) { a = null; continue; }
      if (a && Math.abs(a.y - l.y) < l.s * .9 && (l.x0 > a.x1 + l.s || a.x0 > l.x1 + l.s)) saltos++;
      if (l.f.some((f, i) => i && f.x0 - l.f[i - 1].x1 > l.s * 2.5 && f.x0 - l.f[0].x0 > l.s * 8 && l.f[i - 1].x1 - l.f[0].x0 > l.s * 8)) huecos++;
      a = l;
    }
    // un canal estrecho que se repite en 4 líneas seguidas: dos columnas muy juntas leídas como una
    let canal = [], mezcla = false;
    for (const e of es) {
      const l = e.l; if (!l) { canal = []; continue; }
      const h = l.f.slice(1).map((f, i) => ({a: l.f[i].x1, b: f.x0, n: 1})).filter(g => g.b - g.a >= Math.max(5, l.s * .6) && g.b - g.a < l.s * 2.5 && g.a - l.x0 > l.s * 8 && l.x1 - g.b > l.s * 8);
      canal = h.map(g => { const p = canal.find(c => Math.min(c.b, g.b) - Math.max(c.a, g.a) > 2); return p ? {a: Math.max(p.a, g.a), b: Math.min(p.b, g.b), n: p.n + 1} : g; });
      if (canal.some(c => c.n >= 4)) mezcla = true;
    }
    return mezcla || saltos >= 2 || huecos >= 3;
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

  function bloquesPagina(pag, entradas, ctx) {
    const bl = [], opts = ctx.opts;
    const yAnt = {v: null};
    const pdist = ctx.dist;                              // distancia normal entre líneas del cuerpo
    // ¿la primera palabra de esta línea cabía al final de la anterior? Entonces el salto fue a propósito
    const cabia = (a, l, R = a.R) => { const f = l.f[0], palabra = f.t.trim().split(/\s+/)[0].length + 1; return a.x1 + (f.x1 - f.x0) * palabra / Math.max(1, f.t.length) < R - l.s; };
    for (const el of entradas) {
      if (el.obj && el.obj.tabla) {
        const t = el.obj.tabla;
        bl.push({tipo: 'tabla', x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, filas: t.filas.map(f => f.map(c => c.t)), spans: t.filas.map(f => f.map(c => c.span)), conLineas: t.conLineas,
          lim: t.lim, rs: t.filas.map(f => f.map(c => c.rs || 1)), ids: t.filas.map(f => f.map(c => c.ids))}); yAnt.v = null; continue;
      }
      if (el.obj) { const im = el.obj.img; bl.push({tipo: 'img', x0: im.x0, y0: im.y0, x1: im.x1, y1: im.y1, archivo: im.archivo || null}); yAnt.v = null; continue; }
      {
        const l = el.l;
        const texto = textoLinea(l), niv = ctx.nivel(l.s);
        const prev = bl[bl.length - 1];
        const gap = yAnt.v === null ? Infinity : l.y - yAnt.v;
        const nuevaLinea = fs => fs.map((x, k) => k === 0 ? {...x, nl: true} : x);
        if (niv && texto.length <= 160 && !(opts.soloTitulosCortos && /[.]$/.test(texto) && texto.length > 80)) {
          // dos líneas grandes son el mismo título solo si la primera no tenía sitio para seguir (y la segunda no es un apartado numerado)
          if (prev && prev.tipo === 'h' && prev.nivel === niv && gap > 0 && gap < l.s * 1.7 && prev.col === l.col && !/^\d{1,3}[.)]\s/.test(texto) && !cabia(prev.ult, l, l.Rc)) { prev.frags.push(...nuevaLinea(l.f)); prev.y1 = l.y; prev.ult = l; }
          else bl.push({tipo: 'h', nivel: niv, x0: l.x0, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: l.f.map(x => ({...x})), s: l.s, col: l.col, ult: l});
          yAnt.v = l.y; continue;
        }
        const mc = marcaDe(texto);
        if (mc && l.f.length) {
          const fs = sinMarca(l, mc.largo);
          if (fs.length) {
            const xt = fs[0].x0;
            bl.push({tipo: 'li', col: l.col, ult: l, orig: texto.slice(0, mc.largo).trim(), marca: mc.tipo === 'b' ? 'b' : mc.valor, mtipo: mc.tipo, x0: l.x0, xt, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: fs, s: l.s});
            yAnt.v = l.y; continue;
          }
        }
        // ¿continúa el bloque anterior?
        const normal = pdist || l.s * 1.5;
        const sigue = prev && (prev.tipo === 'p' || prev.tipo === 'li') && Math.abs(prev.s - l.s) < 1 && gap <= normal * 1.35 && gap > 0 && prev.col === l.col &&
          !(/[.!?:]["»”)]?$/.test(textoLinea(prev.ult)) && cabia(prev.ult, l)) &&
          (prev.tipo === 'li' ? l.x0 >= prev.xt - l.s * .8 : l.x0 - (prev.xl === undefined ? prev.x0 : prev.xl) < l.s * 1.6);
        if (sigue) { prev.frags.push(...nuevaLinea(l.f)); prev.y1 = l.y; prev.x1 = Math.max(prev.x1, l.x1); prev.xl = l.x0; prev.ult = l; }
        else bl.push({tipo: 'p', x0: l.x0, y0: l.y - l.s, x1: l.x1, y1: l.y, frags: l.f.map(x => ({...x})), s: l.s, xl: l.x0, col: l.col, ult: l});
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
    const infos = paginas.map(() => ({}));
    const ordenPag = paginas.map((p, k) => ordenar([...lsPag[k].f.filter(x => !tabs[k].usados.has(x.id)),
      ...tabs[k].tablas.map(t => ({caja: true, tabla: t, x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1})),
      ...(p.imgs || []).map(im => ({caja: true, img: im, x0: im.x0, x1: im.x1, y0: im.y0, y1: im.y1}))], infos[k]));
    const lineasPag = ordenPag.map(es => es.filter(e => e.l).map(e => e.l));
    const tm = tamanos(lineasPag), cuerpo = tm.cuerpo;
    const quitar = o.encabezados ? repetidos(paginas, lineasPag, cuerpo) : paginas.map(() => new Set());
    // distancia normal entre líneas del cuerpo (mediana de las separaciones menores de 2,5 veces el tamaño)
    const ds = [];
    lineasPag.forEach((ls, k) => { const q = ls.filter(l => !quitar[k].has(l) && Math.abs(l.s - cuerpo) < 1); for (let i = 1; i < q.length; i++) { const d = q[i].y - q[i - 1].y; if (d > 0 && d < q[i].s * 2.6) ds.push(d); } });
    const dist = mediana(ds) || cuerpo * 1.4;
    const res = paginas.map((p, k) => {
      const es = ordenPag[k].filter(e => !e.l || !quitar[k].has(e.l));
      const ctx = {opts: o, nivel: tm.nivel, dist};
      const res1 = {n: p.n, w: p.w, h: p.h, bloques: bloquesPagina(p, es, ctx), columnas: !!infos[k].columnas, lateral: !!infos[k].lateral, dudoso: ordenDudoso(es)};
      if (o.porPaginas) {
        res1.fuera = lineasPag[k].filter(l => quitar[k].has(l));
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
    res.palabras = palabrasDe(paginas);
    return res;
  };

  // ---------- 6. texto de un párrafo ----------
  // conservar = Set de palabras del documento (PDF a Word): un guion de fin de línea solo se quita si la palabra unida aparece entera en otro sitio
  // En la misma línea, un hueco de más de 2,5 letras separa textos distintos (firmas, nota al margen): tabulador (en Markdown, espacios anchos), nunca una sola frase.
  // No cuenta: texto justificado, el número de página de un índice, ni encabezados y pies (sinTab).
  const SEPARADO = (prev, x) => !x.nl && !x.just && x.x0 - prev.x1 > Math.min(x.s, prev.s || x.s) * 2.5 && !/^\s*(\d{1,4}|[ivxl]+)\s*$/i.test(x.t);
  const separada = linea => linea.some((f, i) => i && SEPARADO(linea[i - 1], f));
  function unir(frags, md, conservar, sinTab) {
    // devuelve [{t, b, i, url}] ya con los espacios y los guiones de fin de línea resueltos
    const out = []; let acum = '', blando = false, antes = null; out.unidas = []; out.guardadas = []; out.separados = 0;
    for (const x of frags) {
      let t = x.t.replace(/\u00AD/g, '');
      const prev = out[out.length - 1];
      if (prev) {
        if (x.nl) {
          const partida = /\p{L}-$/u.test(acum) && MIN.test(t.trimStart()) && !/\s$/.test(acum);
          if (partida || (blando && MIN.test(t.trimStart()))) {
            const palabra = /[\p{L}-]*$/u.exec(acum.replace(/-$/, ''))[0] + /^[\p{L}]*/u.exec(t.trimStart())[0];
            t = t.trimStart();
            const silaba = /^(\p{L}{1,2}|[cs]i[óo]n(es)?|mente|mientos?|dad(es)?)(?![\p{L}-])/u.test(t);   // «-ción», «-do», «-mente»: partición de sílaba segura
            if (partida && !blando && conservar && !silaba && !conservar.has(palabra.toLowerCase())) { const r = /[\p{L}-]*-$/u.exec(acum)[0] + /^[\p{L}]*/u.exec(t)[0]; out.guardadas.push(r); }
            else { if (partida) { prev.t = prev.t.replace(/-$/, ''); acum = acum.replace(/-$/, ''); } out.unidas.push(palabra); out.guiones = (out.guiones || 0) + 1; }
          } else if (!/\S-$/.test(acum) && !/\s$/.test(acum) && !/^\s/.test(t)) t = ' ' + t;   // «AB-/12»: guion pegado, sin espacio
        } else if (!sinTab && SEPARADO(antes, x)) { prev.t = prev.t.replace(/\s+$/, ''); acum = acum.replace(/\s+$/, ''); t = (md ? ' \u2003\u2003 ' : '\t') + t.replace(/^\s+/, ''); out.separados++; }
        else if (x.x0 - prev.x1 > Math.min(x.s, prev.s || x.s) * .15 && !/\s$/.test(acum) && !/^\s/.test(t)) t = ' ' + t;
      }
      antes = x;
      blando = /\u00AD\s*$/.test(x.t);
      acum += t; out.push({t, b: !!x.b, i: !!x.i, url: x.url || null, x1: x.x1, s: x.va ? x.sb : x.s, c: x.c, fam: x.fam, va: x.va});
    }
    return out;
  }
  // palabras que el documento escribe enteras: la prueba para quitar un guion de fin de línea
  const palabrasDe = paginas => new Set(paginas.flatMap(p => p.frags.flatMap(f => f.t.replace(/\u00AD/g, '').toLowerCase().match(/\p{L}+/gu) || [])));
  MDX.palabrasDe = palabrasDe;
  MDX.destino = r => String(r).replace(/[ ()<>\[\]\\"']/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));   // sin espacios ni paréntesis: vale en cualquier lector de Markdown
  const esc = (t, tabla) => { t = t.replace(/\\/g, '\\\\').replace(/([*_`\[\]<>])/g, '\\$1'); return tabla ? t.replace(/\|/g, '\\|') : t; };
  let doc = {};                                          // {palabras, unidas, guardadas} del documento que se está escribiendo
  // líneas de un párrafo: las que llevan textos separados conservan su salto
  const porLineas = frags => {
    const ls = []; for (const f of frags) { if (f.nl || !ls.length) ls.push([f]); else ls[ls.length - 1].push(f); }
    const out = [];
    for (const [i, l] of ls.entries()) if (i && !separada(l) && !separada(ls[i - 1])) out[out.length - 1].push(...l); else out.push([...l]);
    return out;
  };
  function inline(frags, md, titulo) {
    return porLineas(frags).map(g => trozo(g, md, titulo)).filter(Boolean).join(md && !titulo ? '\\\n' : '\n');
  }
  function trozo(frags, md, titulo) {
    const rs = unir(frags, md, doc.palabras);
    if (doc.unidas) { doc.unidas.push(...rs.unidas); doc.guardadas.push(...rs.guardadas); }
    if (!md) return rs.map(r => r.t).join('').replace(/[^\S\t]+/g, ' ').trim();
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
    doc = {palabras: an.palabras, unidas: an.unidas = [], guardadas: an.guardadas = []};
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
    doc = {palabras: an.palabras, unidas: an.unidas = [], guardadas: an.guardadas = []};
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
  MDX.inline = inline; MDX.separada = separada; MDX.porLineas = porLineas; MDX.unir = unir; MDX.lineas = lineas; MDX.trozos = trozos;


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
    // negrita «falsa»: el mismo texto dibujado dos veces casi en el mismo sitio. Se queda uno, en negrita
    const puestos = new Map();
    for (let i = 0; i < frags.length; i++) {
      const f = frags[i], cerca = (puestos.get(f.t) || []).find(g => Math.abs(g.x0 - f.x0) < Math.max(.8, f.s * .12) && Math.abs(g.y - f.y) < Math.max(.8, f.s * .12));
      if (cerca) { cerca.b = true; frags.splice(i, 1); i--; } else (puestos.get(f.t) || puestos.set(f.t, []).get(f.t)).push(f);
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
