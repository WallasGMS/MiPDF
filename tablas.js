'use strict';
// Detector de tablas compartido (T9 «PDF a Markdown» y, después, T11 «PDF a Excel» y T12 «PDF a Word»). Puro: no toca el DOM ni pdf.js, así que se prueba con Node.
// Entrada (en puntos, origen arriba a la izquierda, y hacia abajo):
//   frags: [{id, t, x0, x1, y, s}]   trozos de texto; y = línea base, s = tamaño de letra
//   segs:  [{x0, y0, x1, y1}]        trazos rectos del dibujo de la página (líneas y bordes de rectángulos)
// Salida: {tablas: [{x0, y0, x1, y1, conLineas, cols: [x…], rows: [y…], filas: [[{t, ids, span}]]}], usados: Set(id)}
//   «filas» tiene una entrada por fila y una celda por columna; una celda combinada con la de su derecha lleva span > 1 y las cubiertas, span 0.
(function (G) {
  const TAB = {};
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const agrupa = (vals, tol) => {                         // valores -> posiciones representativas (media de cada racimo)
    const s = [...vals].sort((a, b) => a - b), out = []; let cur = [];
    for (const v of s) { if (cur.length && v - cur[cur.length - 1] > tol) { out.push(cur); cur = []; } cur.push(v); }
    if (cur.length) out.push(cur);
    return out.map(c => c.reduce((a, b) => a + b, 0) / c.length);
  };
  const celdaTexto = fr => {                              // trozos de una celda -> texto en orden de lectura
    const f = [...fr].sort((a, b) => (Math.abs(a.y - b.y) > Math.max(2, a.s * .5) ? a.y - b.y : a.x0 - b.x0));
    let t = '', prev = null;
    for (const x of f) {
      if (prev) t += Math.abs(x.y - prev.y) > Math.max(2, x.s * .5) ? ' ' : (x.x0 - prev.x1 > x.s * .15 ? ' ' : '');
      t += x.t; prev = x;
    }
    return t.replace(/\s+/g, ' ').trim();
  };

  // ---------- tablas con líneas ----------
  function conLineas(frags, segs) {
    const H = [], V = [];
    for (const s of segs) {
      const w = Math.abs(s.x1 - s.x0), h = Math.abs(s.y1 - s.y0);
      if (h <= 1.6 && w >= 8) H.push({y: (s.y0 + s.y1) / 2, x0: Math.min(s.x0, s.x1), x1: Math.max(s.x0, s.x1)});
      else if (w <= 1.6 && h >= 8) V.push({x: (s.x0 + s.x1) / 2, y0: Math.min(s.y0, s.y1), y1: Math.max(s.y0, s.y1)});
    }
    const n = H.length + V.length, padre = Array.from({length: n}, (_, i) => i);
    const raiz = i => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
    const T = 2.5;
    for (let i = 0; i < H.length; i++) for (let j = 0; j < V.length; j++) {
      const h = H[i], v = V[j];
      if (v.x >= h.x0 - T && v.x <= h.x1 + T && h.y >= v.y0 - T && h.y <= v.y1 + T) padre[raiz(i)] = raiz(H.length + j);
    }
    const comp = new Map();
    for (let i = 0; i < n; i++) { const r = raiz(i); if (!comp.has(r)) comp.set(r, {H: [], V: []}); (i < H.length ? comp.get(r).H.push(H[i]) : comp.get(r).V.push(V[i - H.length])); }
    const out = [];
    for (const {H: hs, V: vs} of comp.values()) {
      const ys = agrupa(hs.map(l => l.y), 2.5), xs = agrupa(vs.map(l => l.x), 2.5);
      if (ys.length < 2 || xs.length < 2) continue;       // una caja sola no es una tabla
      const x0 = Math.min(...hs.map(l => l.x0), ...vs.map(l => l.x)), x1 = Math.max(...hs.map(l => l.x1), ...vs.map(l => l.x));
      const y0 = Math.min(...vs.map(l => l.y0), ...hs.map(l => l.y)), y1 = Math.max(...vs.map(l => l.y1), ...hs.map(l => l.y));
      out.push({x0, y0, x1, y1, ys, xs, vs, hs});
    }
    const tablas = [];
    for (const c of out) {
      const R = c.ys.length - 1, C = c.xs.length - 1;
      const cubre = (x, ya, yb) => c.vs.some(v => Math.abs(v.x - x) <= 3 && v.y0 <= ya + 3 && v.y1 >= yb - 3);   // ¿hay una línea vertical en x que cubra esta fila?
      const celdas = Array.from({length: R}, () => Array.from({length: C}, () => ({fr: [], span: 1})));
      for (let r = 0; r < R; r++) for (let k = 0; k < C - 1; k++) if (celdas[r][k].span >= 1 && !cubre(c.xs[k + 1], c.ys[r], c.ys[r + 1])) {
        // combinada con la derecha: la celda que sigue queda cubierta (span 0) y esta suma su ancho
        let d = k; while (d < C - 1 && !cubre(c.xs[d + 1], c.ys[r], c.ys[r + 1])) d++;
        celdas[r][k].span = d - k + 1; for (let q = k + 1; q <= d; q++) celdas[r][q].span = 0; k = d - 1;
      }
      const buscar = (v, arr) => { for (let i = 0; i < arr.length - 1; i++) if (v >= arr[i] - 1 && v < arr[i + 1] + 1) return i; return -1; };
      const dentro = [];
      for (const f of frags) {
        const cx = (f.x0 + f.x1) / 2, cy = f.y - f.s * .3, k = buscar(cx, c.xs), r = buscar(cy, c.ys);
        if (k < 0 || r < 0) continue;
        let kk = k; while (kk > 0 && celdas[r][kk].span === 0) kk--;
        celdas[r][kk].fr.push(f); dentro.push(f.id);
      }
      if (!dentro.length) continue;
      tablas.push({x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, conLineas: true, cols: c.xs, rows: c.ys, ids: dentro,
        filas: celdas.map(f => f.map(z => ({t: celdaTexto(z.fr), ids: z.fr.map(q => q.id), span: z.span})))});
    }
    return tablas;
  }

  // ---------- tablas sin líneas: filas con varias celdas cuyas columnas se alinean ----------
  function sinLineas(frags, libres, ancho) {
    const f = frags.filter(x => libres.has(x.id) && x.t.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0), filas = [];
    for (const x of f) {                                  // filas por línea base
      const u = filas[filas.length - 1];
      if (u && Math.abs(x.y - u.y) <= Math.max(1.5, x.s * .35)) { u.f.push(x); u.s = Math.max(u.s, x.s); } else filas.push({y: x.y, s: x.s, f: [x]});
    }
    for (const r of filas) {                              // celdas: trozos separados por un hueco ancho
      r.f.sort((a, b) => a.x0 - b.x0); r.celdas = [];
      for (const x of r.f) { const u = r.celdas[r.celdas.length - 1]; if (u && x.x0 - u.x1 < r.s * 1.3) { u.f.push(x); u.x1 = Math.max(u.x1, x.x1); } else r.celdas.push({x0: x.x0, x1: x.x1, f: [x]}); }
      r.n = r.celdas.length;
    }
    const tablas = [];
    let i = 0;
    while (i < filas.length) {
      if (filas[i].n < 2) { i++; continue; }
      let j = i; while (j + 1 < filas.length && filas[j + 1].n >= 2 && filas[j + 1].y - filas[j].y <= Math.max(filas[j].s, filas[j + 1].s) * 3) j++;
      const bloque = filas.slice(i, j + 1); i = j + 1;
      // columnas: racimos por solapamiento horizontal
      const cols = [];
      for (const c of bloque.flatMap(r => r.celdas).sort((a, b) => a.x0 - b.x0)) {
        const u = cols[cols.length - 1];
        if (u && c.x0 < u.x1 + 1) u.x1 = Math.max(u.x1, c.x1); else cols.push({x0: c.x0, x1: c.x1});
      }
      let ok = cols.length >= 2 && (bloque.length >= 3 || (bloque.length === 2 && cols.length >= 3));
      const asign = bloque.map(r => { const v = new Array(cols.length).fill(null); for (const c of r.celdas) { const k = cols.findIndex(q => c.x0 < q.x1 + 1 && c.x1 > q.x0 - 1); if (k < 0 || v[k]) { ok = false; break; } v[k] = c; } return v; });
      if (!ok) continue;
      const lens = bloque.flatMap(r => r.celdas.map(c => celdaTexto(c.f).length)), medL = med(lens);
      const palabras = bloque.flatMap(r => r.celdas.map(c => celdaTexto(c.f).split(' ').length));
      if (medL > 34 || med(palabras) > 5) continue;       // celdas largas = texto en columnas, no una tabla
      if (cols.some(c => c.x1 - c.x0 > ancho * .5)) continue;
      const llenas = asign.reduce((a, v) => a + v.filter(Boolean).length, 0) / (asign.length * cols.length);
      if (llenas < .6) continue;                          // demasiados huecos: no se fía
      const y0 = bloque[0].y - bloque[0].s, y1 = bloque[bloque.length - 1].y + bloque[bloque.length - 1].s * .3;
      tablas.push({x0: cols[0].x0, y0, x1: cols[cols.length - 1].x1, y1, conLineas: false, cols: cols.map(c => c.x0), rows: bloque.map(r => r.y),
        ids: bloque.flatMap(r => r.f.map(x => x.id)),
        filas: asign.map(v => v.map(c => ({t: c ? celdaTexto(c.f) : '', ids: c ? c.f.map(x => x.id) : [], span: 1})))});
    }
    return tablas;
  }

  TAB.detectar = (frags, segs, ancho) => {
    const usados = new Set(), res = [];
    for (const t of conLineas(frags, segs || [])) { res.push(t); for (const id of t.ids) usados.add(id); }
    const libres = new Set(frags.filter(x => !usados.has(x.id)).map(x => x.id));
    for (const t of sinLineas(frags, libres, ancho || 600)) {
      // no solapar con las de líneas
      if (res.some(q => t.x0 < q.x1 && t.x1 > q.x0 && t.y0 < q.y1 && t.y1 > q.y0)) continue;
      res.push(t); for (const id of t.ids) usados.add(id);
    }
    res.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    return {tablas: res, usados};
  };
  TAB.celdaTexto = celdaTexto;

  if (typeof module !== 'undefined' && module.exports) module.exports = TAB; else G.TAB = TAB;
})(typeof globalThis !== 'undefined' ? globalThis : this);
