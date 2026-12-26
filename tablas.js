'use strict';
// Detector de tablas compartido (T9 «PDF a Markdown» y, después, T11 «PDF a Excel» y T12 «PDF a Word»). Puro: no toca el DOM ni pdf.js, así que se prueba con Node.
// Entrada (en puntos, origen arriba a la izquierda, y hacia abajo):
//   frags: [{id, t, x0, x1, y, s}]   trozos de texto; y = línea base, s = tamaño de letra
//   segs:  [{x0, y0, x1, y1}]        trazos rectos del dibujo de la página (líneas y bordes de rectángulos)
// Salida: {tablas: [{x0, y0, x1, y1, conLineas, cols: [x…], lim: [bordes de columna, uno más que columnas], rows: [y…], filas: [[{t, ids, span, rs?}]]}], usados: Set(id)}
//   «filas» tiene una entrada por fila y una celda por columna; una celda combinada con la de su derecha lleva span > 1 y las cubiertas, span 0.
//   Una celda combinada hacia abajo lleva rs > 1 y las que cubre, span 0.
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

  // Un trozo que cruza el borde de dos columnas (pdf.js junta textos pegados de celdas vecinas) se parte por el espacio más cercano al borde.
  // La posición de cada letra se estima repartiendo el ancho por igual, así que se admite un margen de unas letras.
  const partir = (f, bordes) => {
    const ancho = (f.x1 - f.x0) / Math.max(1, f.t.length), out = []; let t = f.t, x0 = f.x0;
    for (const b of bordes) {
      if (b <= x0 + ancho * 1.5 || b >= f.x1 - ancho * 1.5) continue;
      const k = (b - x0) / ancho, esp = [...t.matchAll(/\s+/g)].map(m => m.index).sort((a, c) => Math.abs(a - k) - Math.abs(c - k))[0];
      if (esp === undefined || Math.abs(esp - k) > Math.max(4, t.length * .2)) continue;
      const izq = t.slice(0, esp).trim(), resto = t.slice(esp).replace(/^\s+/, ''), corte = Math.min(b, f.x1);
      if (izq) out.push({...f, t: izq, x0, x1: corte - 1});
      x0 = corte + 1; t = resto;
    }
    if (t.trim()) out.push(x0 === f.x0 ? f : {...f, t: t.trim(), x0});
    return out;
  };
  TAB.partir = partir;

  // ---------- tablas con líneas ----------
  function conLineas(frags, segs, ancho, todas) {   // todas: también las anidadas, con su texto (Excel: cada una es una hoja que se elige)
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
    const tablas = [], tomados = new Set();             // cada trozo de texto va como mucho a UNA tabla: ningún texto puede salir dos veces
    // Una trama que encierra otra con texto no es una tabla (es un marco de página, o un recuadro alrededor de tablas); tampoco un
    // marco alto y casi tan ancho como la página, de una columna y pocas franjas. Su texto se queda como texto corriente.
    const conTexto = c => frags.some(f => { const x = (f.x0 + f.x1) / 2, y = f.y - f.s * .3; return f.t.trim() && x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1; });
    const area = c => (c.x1 - c.x0) * (c.y1 - c.y0);
    // ¿Quién manda, la trama de fuera o las de dentro? La que tenga más celdas con texto propio: un marco (de página, de cuadrantes, con cabecera y pie)
    // apenas tiene (una fila suelta de casillas cuenta como un solo dato); una tabla con una tablita, un NIF en casillas o un «Sí/No» en una celda, sí. En empate, la de fuera.
    const dentroDe = (a, b) => b !== a && b.x0 >= a.x0 - 2.5 && b.x1 <= a.x1 + 2.5 && b.y0 >= a.y0 - 2.5 && b.y1 <= a.y1 + 2.5;
    const llenas = (c, menos) => { const cel = new Set(), quita = new Set(); for (const f of frags) { const x = (f.x0 + f.x1) / 2, y = f.y - f.s * .3; if (!f.t.trim() || x <= c.x0 || x >= c.x1 || y <= c.y0 || y >= c.y1) continue;
      const k = c.xs.findIndex((v, i) => x < c.xs[i + 1]) + ',' + c.ys.findIndex((v, i) => y < c.ys[i + 1]); cel.add(k); if (menos.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)) quita.add(k); } return [...cel].filter(k => !quita.has(k)).length; };
    const envuelve = a => { const bs = out.filter(b => dentroDe(a, b) && (b.xs.length + b.ys.length >= 5 || area(b) >= area(a) * .25) && conTexto(b)), fuera = bs.filter(b => !bs.some(c => dentroDe(c, b)));
      return bs.length > 0 && llenas(a, bs) < fuera.reduce((n, b) => n + (b.ys.length > 2 ? llenas(b, []) : 1), 0); };
    const marco = c => c.xs.length === 2 && c.ys.length <= 4 && c.x1 - c.x0 >= ancho * .7 && c.y1 - c.y0 >= ancho * .6;
    for (const c of todas ? out : out.filter(c => !envuelve(c) && !marco(c)).sort((a, b) => area(b) - area(a))) {
      const R = c.ys.length - 1, C = c.xs.length - 1;
      const cubre = (x, ya, yb) => c.vs.some(v => Math.abs(v.x - x) <= 3 && v.y0 <= ya + 3 && v.y1 >= yb - 3);   // ¿hay una línea vertical en x que cubra esta fila?
      // filas sin línea entre ellas (solo marco, cabecera y columnas): si en una franja hay varias líneas de texto alineadas en varias columnas, son filas
      const buscar = (v, arr) => { for (let i = 0; i < arr.length - 1; i++) if (v >= arr[i] - 1 && v < arr[i + 1] + 1) return i; return -1; };
      const centro = f => [(f.x0 + f.x1) / 2, f.y - f.s * .3];
      // primero se parten los trozos que cruzan una línea vertical (solo en las filas donde esa línea existe)
      const propios = frags.filter(f => !tomados.has(f.id)).flatMap(f => { const [, cy] = centro(f), r = buscar(cy, c.ys); return r < 0 || f.x1 < c.xs[0] || f.x0 > c.xs[C] ? [] : partir(f, c.xs.slice(1, -1).filter(x => cubre(x, c.ys[r], c.ys[r + 1]))); })
        .filter(f => buscar(centro(f)[0], c.xs) >= 0);
      const ys = [c.ys[0]], sueltas = new Set();            // sueltas: bordes puestos por el texto, no por una línea
      for (let r = 0; r < R; r++) {
        const en = propios.filter(f => buscar(centro(f)[1], c.ys) === r), bases = agrupa(en.map(f => f.y), 2);
        const porBase = bases.map(y => new Set(en.filter(f => Math.abs(f.y - y) <= 2).map(f => buscar(centro(f)[0], c.xs))).size);
        if (bases.length >= 3 && porBase.every(n => n >= Math.max(2, Math.ceil(C / 2)))) for (let i = 1; i < bases.length; i++) { const corte = (bases[i - 1] + bases[i]) / 2 - en[0].s * .3; sueltas.add(ys.length); ys.push(corte); }
        ys.push(c.ys[r + 1]);
      }
      const F = ys.length - 1;
      const celdas = Array.from({length: F}, () => Array.from({length: C}, () => ({fr: [], span: 1, rs: 1})));
      for (let r = 0; r < F; r++) for (let k = 0; k < C - 1; k++) if (celdas[r][k].span >= 1 && !cubre(c.xs[k + 1], ys[r], ys[r + 1])) {
        // combinada con la derecha: la celda que sigue queda cubierta (span 0) y esta suma su ancho
        let d = k; while (d < C - 1 && !cubre(c.xs[d + 1], ys[r], ys[r + 1])) d++;
        celdas[r][k].span = d - k + 1; for (let q = k + 1; q <= d; q++) celdas[r][q].span = 0; k = d - 1;
      }
      // combinada hacia abajo: falta la línea horizontal entre dos filas en esa columna (y en las demás sí está)
      const hay = (y, xa, xb) => c.hs.some(h => Math.abs(h.y - y) <= 3 && h.x0 <= xa + 3 && h.x1 >= xb - 3);
      for (let k = 0; k < C; k++) for (let r = 1, arriba = 0; r < F; r++) {
        const z = celdas[r][k], a = celdas[arriba][k];
        if (!sueltas.has(r) && z.span === a.span && z.span > 0 && !hay(ys[r], c.xs[k], c.xs[k + z.span])) { a.rs++; z.span = 0; z.bajo = arriba; } else arriba = r;
      }
      const dentro = [];
      for (const f of propios) {
        const [cx, cy] = centro(f), k = buscar(cx, c.xs); let r = buscar(cy, ys);
        if (k < 0 || r < 0) continue;
        if (celdas[r][k].bajo !== undefined) r = celdas[r][k].bajo;
        let kk = k; while (kk > 0 && celdas[r][kk].span === 0) kk--;
        celdas[r][kk].fr.push(f); dentro.push(f.id);
      }
      if (!dentro.length) continue;
      if (!todas) for (const id of dentro) tomados.add(id);
      tablas.push({x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, conLineas: true, cols: c.xs, lim: c.xs, rows: ys, ids: dentro,
        filas: celdas.map(f => f.map(z => ({t: celdaTexto(z.fr), ids: z.fr.map(q => q.id), span: z.span, ...(z.rs > 1 ? {rs: z.rs} : {})})))});
    }
    return tablas;
  }

  const MARCA = /^([•·‣▪◦\-–—*]|\d{1,3}[.)]|[a-z][)])$/i;          // viñeta o número de lista: va con su texto, no es una columna

  const CORTADA = /(?:(?<![\p{L}\d])(?:de|del|la|el|los|las|y|e|o|u|con|para|por|en|al|of|the|and|for)|[,\-/(&])$/u;   // la frase no puede acabar ahí

  // ¿es un número, un importe o una fecha? Una línea suelta así es un dato de su propia fila: nunca se pega a la de arriba
  const MONEDA = '(?:US\\$|\\$|€|£|¥|Q\\.?|GTQ|USD|EUR|S/\\.?|R\\$|MX\\$|MXN)?';
  const NUMERO = new RegExp(`^[\\s(+\\-−]*${MONEDA}[\\s(+\\-−]*\\d[\\d.,\\s]*[-−]?\\s*%?\\s*${MONEDA}\\s*\\)?$`);
  const FECHA = /^(\d{1,4}([/.-])\d{1,2}\2\d{1,4}|\d{1,2}([ -]|\s+de\s+)\p{L}{3,}\.?([ -]|\s+de(l)?\s+)\d{2,4}|\p{L}{3,}\.?\s+\d{1,2},\s*\d{4})(\s+\d{1,2}:\d{2}(:\d{2})?)?$/u;
  const esDato = t => NUMERO.test(t.trim()) || FECHA.test(t.trim());
  const SIN_VALOR = /^([-—–]+|n\/?[ad]\.?)$/i, NOTA = /^(\*|nota\b|obs\.|observaci[óo]n)/i;
  TAB.esDato = esDato;
  // ¿fila sin ningún dato? (los años sueltos valen como cabecera)
  TAB.sinDatos = textos => textos.every(t => /^(19|20)\d\d$/.test(t) || !(esDato(t) || SIN_VALOR.test(t)));
  // ¿la unión de dos líneas es clara? La frase quedaba cortada, sigue un paréntesis, o la línea va visiblemente más pegada que la que viene después
  TAB.unionClara = (antes, despues, hueco, siguiente) => CORTADA.test(antes) || despues.startsWith('(') || hueco < siguiente * .85;
  // filas que van tras un hueco claramente mayor que el paso normal de ESTA tabla: ys = [[primera línea base, última]]
  TAB.saltos = ys => { const h = ys.slice(1).map((y, i) => y[0] - ys[i][1]), paso = med(h); return ys.map((y, i) => i > 0 && paso > 0 && h[i - 1] > paso * 1.45); };

  // ---------- tablas sin líneas: filas con varias celdas cuyas columnas se alinean ----------
  function sinLineas(frags, libres, ancho) {
    const f = frags.filter(x => libres.has(x.id) && x.t.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0), filas = [];
    for (const x of f) {                                  // filas por línea base
      const u = filas[filas.length - 1];
      if (u && Math.abs(x.y - u.y) <= Math.max(1.5, x.s * .35)) { u.f.push(x); u.s = Math.max(u.s, x.s); } else filas.push({y: x.y, s: x.s, f: [x]});
    }
    for (const r of filas) {                              // celdas: trozos separados por un hueco ancho
      r.f.sort((a, b) => a.x0 - b.x0); r.celdas = [];
      for (const x of r.f) { const u = r.celdas[r.celdas.length - 1]; if (u && x.x0 - u.x1 < r.s * (u.f.length === 1 && MARCA.test(u.f[0].t.trim()) ? 2.5 : .9)) { u.f.push(x); u.x1 = Math.max(u.x1, x.x1); } else r.celdas.push({x0: x.x0, x1: x.x1, f: [x]}); }
      r.n = r.celdas.length;
    }
    // una línea suelta pegada a la fila de arriba y dentro del ancho de una sola de sus celdas es texto partido: se une.
    // En la primera columna una línea suelta puede ser una sección o un total: allí se exige además una señal de que la frase continúa.
    const pasos = filas.slice(1).map((r, k) => [filas[k], r]).filter(([a, b]) => a.n >= 2 && b.n >= 2 && b.y - a.y < b.s * 4).map(([a, b]) => b.y - a.y), paso = med(pasos);
    // La minúscula inicial solo vale como señal si el resto de la primera columna empieza en mayúscula
    const primeras = filas.filter(r => r.n >= 2).map(r => celdaTexto(r.celdas[0].f)).filter(t => /^\p{L}/u.test(t)), mayus = primeras.length > 1 && primeras.filter(t => /^\p{Lu}/u.test(t)).length >= primeras.length * .8;
    const sigue = (antes, despues, hueco) => CORTADA.test(antes) || despues.startsWith('(') || (mayus && /^\p{Ll}/u.test(despues)) || (paso > 0 && hueco < paso * .8);
    for (let k = 1; k < filas.length; k++) {
      const a = filas[k - 1], b = filas[k]; if (a.n < 2 || b.n !== 1 || b.y - (a.fin || a.y) > b.s * 1.35) continue;
      const c = b.celdas[0], d = a.celdas.findIndex(q => c.x0 >= q.x0 - 2 && c.x0 <= q.x0 + 3 && c.x1 < (a.celdas[a.celdas.indexOf(q) + 1] || {x0: Infinity}).x0);
      if (d < 0 || esDato(celdaTexto(c.f)) || esDato(celdaTexto(a.celdas[d].f))) continue;   // ni un dato se pega, ni nada se pega a un dato
      if (d === 0 && !sigue(celdaTexto(a.celdas[0].f), celdaTexto(c.f), b.y - (a.fin || a.y))) continue;
      const hueco = b.y - (a.fin || a.y); let m = k + 1;          // más líneas del mismo texto partido no cuentan como «lo que viene después»
      while (filas[m] && filas[m].n === 1 && Math.abs(filas[m].y - filas[m - 1].y - hueco) < 1) m++;
      const siguiente = filas[m] ? filas[m].y - filas[m - 1].y : filas[k - 2] ? a.y - (filas[k - 2].fin || filas[k - 2].y) : hueco;
      if (!TAB.unionClara(celdaTexto(a.celdas[d].f), celdaTexto(c.f), hueco, siguiente)) a.debil = (a.debil || 0) + 1;
      const q = a.celdas[d]; q.f.push(...c.f); q.x1 = Math.max(q.x1, c.x1); a.f.push(...c.f); a.fin = b.y; filas.splice(k, 1); k--;
    }
    const tablas = [];
    let i = 0;
    while (i < filas.length) {
      if (filas[i].n < 2) { i++; continue; }
      // una o dos filas de una sola celda (sección, nota) no cortan la tabla si lo de arriba y lo de abajo comparten columnas
      const cerca = k => k < filas.length && filas[k].y - (filas[k - 1].fin || filas[k - 1].y) <= Math.max(filas[k - 1].s, filas[k].s) * 3;
      let j = i;
      const suelto = r => celdaTexto(r.celdas[0].f);
      for (;;) {
        let k = j + 1, rotulos = 0; while (cerca(k) && filas[k].n === 1 && (esDato(suelto(filas[k])) || rotulos++ < 2)) k++;
        if (!cerca(k) || filas[k].n < 2) break;
        if (k > j + 1) {
          const rotulo = filas.slice(j + 1, k).some(r => !esDato(suelto(r)));   // un número suelto (IBAN partido…) no es un título
          const arriba = filas.slice(i, j + 1).flatMap(r => r.celdas), x0 = Math.min(...arriba.map(q => q.x0)), x1 = Math.max(...arriba.map(q => q.x1)), s = filas[k].s;
          // Ante la duda, no unir: lo que sigue parece una cabecera (ni un solo dato), o la línea suelta es un párrafo o cruza varias columnas
          if (rotulo && TAB.sinDatos(filas[k].celdas.map(c => celdaTexto(c.f)))) break;
          const modelo = filas.slice(i, j + 1).reduce((m, r) => r.n > m.n ? r : m);
          if (filas.slice(j + 1, k).some(r => { const t = suelto(r), c = r.celdas[0]; if (esDato(t) || NOTA.test(t)) return false; const p = t.split(/\s+/).length; return p >= 8 || (p >= 4 && t.endsWith('.')) || modelo.celdas.filter(q => c.x0 < q.x1 && c.x1 > q.x0).length >= 2; })) break;
          const igual = filas.slice(i, j + 1).some(r => r.n === filas[k].n && Math.abs(r.celdas[0].x0 - filas[k].celdas[0].x0) < s * 2);   // cabecera a la izquierda, cifras a la derecha
          if ((!igual && filas[k].celdas.filter(c => arriba.some(q => c.x0 < q.x1 + s && c.x1 > q.x0 - s)).length < 2) || filas.slice(j + 1, k).some(r => r.celdas[0].x0 < x0 - s * 2 || r.celdas[0].x0 > x1)) break;
        }
        j = k;
      }
      // un total final con solo el importe: entra si cae justo bajo una columna de cifras
      while (cerca(j + 1) && filas[j + 1].n === 1 && esDato(suelto(filas[j + 1]))) {
        const c = filas[j + 1].celdas[0], s = filas[j + 1].s;
        if (filas[j + 1].y - (filas[j].fin || filas[j].y) > s * 2.4 || !filas.slice(i, j + 1).some(r => r.celdas.some(q => esDato(celdaTexto(q.f)) && (Math.abs(q.x1 - c.x1) < s || Math.abs(q.x0 - c.x0) < s)))) break;
        j++;
      }
      // una fila sin datos tras filas con datos y un hueco mayor que el normal es la cabecera de otra tabla: aquí se corta
      const saltos = TAB.saltos(filas.slice(i, j + 1).map(r => [r.y, r.fin || r.y]));
      for (let r = 1, datos = false; i + r <= j; r++) {
        datos ||= !TAB.sinDatos(filas[i + r - 1].celdas.map(c => celdaTexto(c.f)));
        if (saltos[r] && datos && filas[i + r].n >= 2 && TAB.sinDatos(filas[i + r].celdas.map(c => celdaTexto(c.f)))) { j = i + r - 1; break; }
      }
      const bloque = filas.slice(i, j + 1), multi = bloque.filter(r => r.n >= 2); i = j + 1;
      // líneas más juntas que el paso normal (una celda de varias líneas suele dejarlas así)
      const huecos = bloque.slice(1).map((r, k) => r.y - (bloque[k].fin || bloque[k].y)), normal = med(multi.length > 1 ? huecos : []);
      // columnas: racimos por solapamiento horizontal de las filas con más celdas (un título que abarca varias no las junta)
      const maxN = Math.max(...multi.map(r => r.n)), cols = [];
      for (const c of multi.filter(r => r.n === maxN).flatMap(r => r.celdas).sort((a, b) => a.x0 - b.x0)) {
        const u = cols[cols.length - 1];
        if (u && c.x0 < u.x1 + 1) u.x1 = Math.max(u.x1, c.x1); else cols.push({x0: c.x0, x1: c.x1});
      }
      const toca = (c, q) => c.x0 < q.x1 + 1 && c.x1 > q.x0 - 1;
      // cabecera a la izquierda y cifras a la derecha no se solapan: dos «columnas» vecinas que nunca coinciden en una fila son la misma
      for (let k = 0; k + 1 < cols.length; k++) if (!multi.some(r => r.celdas.some(c => toca(c, cols[k])) && r.celdas.some(c => toca(c, cols[k + 1]) && !toca(c, cols[k])))) { cols[k].x1 = Math.max(cols[k].x1, cols[k + 1].x1); cols.splice(k + 1, 1); k--; }
      for (const c of multi.filter(r => r.n !== maxN).flatMap(r => r.celdas)) {           // columnas que las filas completas no tenían, o más anchas
        const t = cols.filter(q => toca(c, q));
        if (!t.length) { cols.push({x0: c.x0, x1: c.x1}); cols.sort((a, b) => a.x0 - b.x0); }
        else if (t.length === 1) { t[0].x0 = Math.min(t[0].x0, c.x0); t[0].x1 = Math.max(t[0].x1, c.x1); }
      }
      let ok = cols.length >= 2 && (multi.length >= 3 || (multi.length === 2 && cols.length >= 3));
      const asign = bloque.map(r => {
        const v = new Array(cols.length).fill(null), sp = new Array(cols.length).fill(1);
        for (const c of r.celdas) {
          const ks = cols.map((q, k) => toca(c, q) ? k : -1).filter(k => k >= 0);
          if (!ks.length && r.n === 1) ks.push(Math.max(0, cols.findIndex(q => c.x0 < q.x1)));
          if (!ks.length || ks.some(k => v[k] || !sp[k])) { ok = false; break; }
          v[ks[0]] = c; sp[ks[0]] = ks.length; for (const k of ks.slice(1)) sp[k] = 0;
        }
        return {v, sp};
      });
      const completas = asign.filter((a, k) => bloque[k].n >= 2);
      if (!ok || completas.filter(a => a.sp.some(x => x !== 1)).length > multi.length / 3) continue;
      // índice de capítulos: texto, puntos de relleno y número de página
      if (multi.filter(r => /(\.\s?){5,}/.test(r.f.map(x => x.t).join(' '))).length > multi.length / 2) continue;
      const lens = multi.flatMap(r => r.celdas.map(c => celdaTexto(c.f).length)), medL = med(lens);
      const palabras = multi.flatMap(r => r.celdas.map(c => celdaTexto(c.f).split(' ').length));
      if (medL > 34 || med(palabras) > 5) continue;       // celdas largas = texto en columnas, no una tabla
      // columnas estrechas de prosa: ni un dato, y muchas «celdas» que empiezan a mitad de frase
      const textos = multi.flatMap(r => r.celdas.map(c => celdaTexto(c.f)));
      if (med(palabras) >= 3 && !textos.some(t => /\d/.test(t)) && textos.filter(t => /^\p{Ll}/u.test(t)).length > textos.length * .4) continue;
      if (cols.some(c => c.x1 - c.x0 > ancho * .5)) continue;
      const llenas = completas.reduce((a, q) => a + q.sp.reduce((n, x, k) => n + (q.v[k] ? x : 0), 0), 0) / (completas.length * cols.length);
      if (llenas < .6) continue;                          // demasiados huecos: no se fía
      const y0 = bloque[0].y - bloque[0].s, u = bloque[bloque.length - 1], y1 = (u.fin || u.y) + u.s * .3;
      const lim = [cols[0].x0 - 3, ...cols.slice(1).map((c, k) => (cols[k].x1 + c.x0) / 2), cols[cols.length - 1].x1 + 3];
      tablas.push({x0: cols[0].x0, y0, x1: cols[cols.length - 1].x1, y1, conLineas: false, cols: cols.map(c => c.x0), lim, rows: bloque.map(r => r.y),
        ids: bloque.flatMap(r => r.f.map(x => x.id)),
        filas: asign.map((q, r) => Object.assign(q.v.map((c, k) => ({t: c ? celdaTexto(c.f) : '', ids: c ? c.f.map(x => x.id) : [], span: q.sp[k]})), {salto: saltos[r], debil: bloque[r].debil || 0, junta: normal > 0 && (huecos[r - 1] < normal * .85 || huecos[r] < normal * .85)}))});
    }
    return tablas;
  }

  TAB.detectar = (frags, segs, ancho, todas) => {
    const usados = new Set(), res = [];
    for (const t of conLineas(frags, segs || [], ancho || 600, todas)) { res.push(t); for (const id of t.ids) usados.add(id); }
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
