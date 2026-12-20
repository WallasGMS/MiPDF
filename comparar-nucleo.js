'use strict';
// Núcleo puro de «Comparar PDF» (T8): sin DOM ni pdf.js, así que se prueba en Node (tools/comparar-prueba.js) y se carga en la app junto a comparar.js.
//   tokenizar  → palabras y signos con su posición en el texto de la página
//   myers      → diferencia mínima entre dos listas de números (Myers, O(ND)); devuelve qué elementos se borran de A y se añaden en B
//   alinear    → emparejar las páginas de los dos PDF: en orden (programación dinámica), las que cambiaron mucho en su hueco y las movidas
//   filas      → el orden en que se muestran (una fila = una página del anterior y/o una del nuevo)
//   hunks      → de las marcas de Myers a grupos de cambios seguidos
(function (G) {
  const CMP = {};

  CMP.clave = t => t.normalize('NFKC').replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '');
  // letras (con marcas y caracteres invisibles que no parten una palabra: guion blando, espacios de ancho cero); el chino, japonés y coreano van de letra en letra
  const CJK = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}`, INV = String.raw`\u00AD\u200B-\u200D\u2060\uFEFF`;
  const RE_TOK = new RegExp(String.raw`[${CJK}][\p{M}${INV}]*|(?:(?![${CJK}])[\p{L}\p{N}\p{M}${INV}])+(?:['’][\p{L}]+)?|[^\s\p{L}\p{N}\p{M}${INV}]`, 'gu');
  // raw = texto de la página; cortes = posiciones donde acaba una palabra aunque no haya espacio (fin de línea, hueco grande entre dos trozos)
  CMP.tokenizar = (raw, cortes) => {
    const out = [], cs = cortes ? [...new Set(cortes)].sort((a, b) => a - b) : [], corte = new Set(cs); let ci = 0, m;
    const poner = (s, e) => { const t = raw.slice(s, e), k = CMP.clave(t); if (k) out.push({t, k, s, e}); };
    RE_TOK.lastIndex = 0;
    while ((m = RE_TOK.exec(raw))) {
      let s = m.index; const fin = s + m[0].length;
      while (ci < cs.length && cs[ci] <= s) ci++;
      for (let k = ci; k < cs.length && cs[k] < fin; k++) { poner(s, cs[k]); s = cs[k]; }
      poner(s, fin);
    }
    // palabra partida con guion al final de la línea («docu-» / «mento»): una sola palabra que abarca las dos líneas
    for (let i = 1; i < out.length - 1; i++) {
      const h = out[i], a = out[i - 1], b = out[i + 1];
      if (h.t !== '-' || a.e !== h.s || !/\p{L}$/u.test(a.t) || !/^\p{Ll}/u.test(b.t)) continue;
      if (!(corte.has(h.e) || /^[ \t]*\n/.test(raw.slice(h.e, b.s)))) continue;
      out.splice(i - 1, 3, {t: raw.slice(a.s, b.e), k: a.k + b.k, s: a.s, e: b.e, unida: true}); i--;
    }
    return out;
  };
  CMP.esPalabra = k => /[\p{L}\p{N}]/u.test(k);

  // Myers sobre listas de enteros. Devuelve {delA: Uint8Array (1 = se borra), insB: Uint8Array (1 = se añade), parcial}. Si hay más de maxD diferencias, lo de en medio se da por reemplazado entero.
  CMP.myers = (a, b, maxD = 2000) => {
    const n = a.length, m = b.length, delA = new Uint8Array(n), insB = new Uint8Array(m);
    let pre = 0; while (pre < n && pre < m && a[pre] === b[pre]) pre++;
    let suf = 0; while (suf < n - pre && suf < m - pre && a[n - 1 - suf] === b[m - 1 - suf]) suf++;
    const N = n - pre - suf, M = m - pre - suf;
    const todo = () => { for (let i = 0; i < N; i++) delA[pre + i] = 1; for (let j = 0; j < M; j++) insB[pre + j] = 1; return {delA, insB, parcial: true}; };
    if (!N || !M) { for (let i = 0; i < N; i++) delA[pre + i] = 1; for (let j = 0; j < M; j++) insB[pre + j] = 1; return {delA, insB, parcial: false}; }
    const max = Math.min(N + M, maxD), off = max + 1, V = new Int32Array(2 * max + 3), trace = []; let D = -1;
    for (let d = 0; d <= max && D < 0; d++) {
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < N && y < M && a[pre + x] === b[pre + y]) { x++; y++; }
        V[off + k] = x;
        if (x >= N && y >= M) { D = d; break; }
      }
      if (D < 0) trace.push(V.slice(off - d, off + d + 1));
    }
    if (D < 0) return todo();
    let x = N, y = M;
    for (let d = D; d >= 1; d--) {
      const P = trace[d - 1], k = x - y, base = d - 1;
      const prevk = (k === -d || (k !== d && P[k - 1 + base] < P[k + 1 + base])) ? k + 1 : k - 1;
      const px = P[prevk + base], py = px - prevk, mx = prevk === k + 1 ? px : px + 1, my = prevk === k + 1 ? py + 1 : py;
      while (x > mx && y > my) { x--; y--; }
      if (prevk === k + 1) insB[pre + py] = 1; else delA[pre + px] = 1;
      x = px; y = py;
    }
    return {delA, insB, parcial: false};
  };

  // grupos de cambios seguidos: [{a0, a1, b0, b1}] (rangos [a0, a1) de A y [b0, b1) de B)
  CMP.hunks = (delA, insB) => {
    const out = [], n = delA.length, m = insB.length; let i = 0, j = 0;
    while (i < n || j < m) {
      if ((i < n && delA[i]) || (j < m && insB[j])) {
        const a0 = i, b0 = j;
        while ((i < n && delA[i]) || (j < m && insB[j])) { if (i < n && delA[i]) i++; if (j < m && insB[j]) j++; }
        out.push({a0, a1: i, b0, b1: j});
      } else { i++; j++; }
    }
    return out;
  };

  // ---- parecido entre páginas: Dice con peso (las palabras que salen en todas las páginas pesan poco; una cifra suelta de una sola, mucho) ----
  CMP.pesos = listas => {                        // listas = por página, las claves de sus palabras → función peso(clave)
    const df = new Map(), P = listas.length || 1;
    for (const l of listas) for (const k of new Set(l)) df.set(k, (df.get(k) || 0) + 1);
    return k => { const v = Math.log(1 + P / (df.get(k) || 1)); return v * v; };     // al cuadrado: lo poco común decide mucho más que la plantilla repetida
  };
  CMP.bolsa = (claves, peso) => {
    const m = new Map(); let w = 0;
    for (const k0 of claves) { if (!CMP.esPalabra(k0)) continue; const k = k0.toLowerCase(); m.set(k, (m.get(k) || 0) + 1); w += peso(k); }
    return {m, w, n: claves.length};
  };
  CMP.parecido = (A, B, peso) => {
    if (!A.w && !B.w) return A.n || B.n ? 0 : .9;                   // dos páginas sin texto: se emparejan si caen en el mismo sitio
    if (!A.w || !B.w) return 0;
    const [c, g] = A.m.size <= B.m.size ? [A.m, B.m] : [B.m, A.m]; let I = 0;
    for (const [k, v] of c) { const u = g.get(k); if (u) I += peso(k) * Math.min(u, v); }
    return (2 * I / (A.w + B.w) + I / Math.min(A.w, B.w)) / 2;       // media de Dice (lo mucho que cambió) y de contención (a una página con un párrafo añadido no se le castiga el doble)
  };

  // emparejar en orden maximizando la suma de (parecido − tau) de las parejas con parecido > tau (como un LCS ponderado)
  CMP.dp = (is, js, sim, tau) => {
    const n = is.length, m = js.length; if (!n || !m) return [];
    const W = m + 1, S = new Float64Array((n + 1) * W), dir = new Uint8Array((n + 1) * W);        // dir: 1 = vino de arriba, 2 = de la izquierda, 3 = diagonal
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      let best = S[(i - 1) * W + j], d = 1;
      if (S[i * W + j - 1] > best) { best = S[i * W + j - 1]; d = 2; }
      const s = sim(is[i - 1], js[j - 1]);
      if (s > tau && S[(i - 1) * W + j - 1] + (s - tau) > best + 1e-12) { best = S[(i - 1) * W + j - 1] + s - tau; d = 3; }       // cada pareja suma lo que pasa de tau: dos parejas flojas no ganan a una buena
      S[i * W + j] = best; dir[i * W + j] = d;
    }
    const out = []; let i = n, j = m;
    while (i > 0 && j > 0) { const d = dir[i * W + j]; if (d === 3) { out.push([is[i - 1], js[j - 1]]); i--; j--; } else if (d === 1) i--; else j--; }
    return out.reverse();
  };

  // sim(i, j) = parecido de la página i del anterior y la j del nuevo; larga(lado, i) = tiene bastante texto para dar una página por movida
  CMP.alinear = (nA, nB, sim, larga) => {
    const rango = n => Array.from({length: n}, (_, i) => i), EXACTA = .999;
    // 1) las páginas idénticas mandan: se emparejan en orden (anclas); páginas parecidas por plantilla (solo cambia una cifra) no pueden competir con ellas
    const anclas = CMP.dp(rango(nA), rango(nB), sim, EXACTA - .01).map(([a, b]) => ({a, b}));
    const usA = new Set(anclas.map(p => p.a)), usB = new Set(anclas.map(p => p.b)), movidas = [], mA = new Set(), mB = new Set();
    const moverSi = (umbral) => {
      const libA = rango(nA).filter(i => !usA.has(i) && !mA.has(i) && larga('a', i)).slice(0, 400), libB = rango(nB).filter(j => !usB.has(j) && !mB.has(j) && larga('b', j)).slice(0, 400), cand = [];
      for (const a of libA) for (const b of libB) { const s = sim(a, b); if (s >= umbral) cand.push({a, b, s}); }
      cand.sort((x, y) => y.s - x.s || x.a - y.a);
      for (const c of cand) if (!mA.has(c.a) && !mB.has(c.b)) { mA.add(c.a); mB.add(c.b); movidas.push({a: c.a, b: c.b}); }
    };
    moverSi(EXACTA);                                  // 2) idénticas pero en otro sitio = movidas
    // 3) lo que queda entre dos anclas: páginas cambiadas (se aceptan con menos parecido); cada pareja suma lo que pasa de .5
    const extra = []; let pa = -1, pb = -1;
    for (const p of [...anclas, {a: nA, b: nB}]) {
      const ia = [], jb = []; for (let i = pa + 1; i < p.a; i++) if (!mA.has(i)) ia.push(i); for (let j = pb + 1; j < p.b; j++) if (!mB.has(j)) jb.push(j);
      for (const [a, b] of CMP.dp(ia, jb, sim, .5)) extra.push({a, b});
      pa = p.a; pb = p.b;
    }
    const todos = anclas.concat(extra).sort((x, y) => x.a - y.a);
    for (const p of extra) { usA.add(p.a); usB.add(p.b); }
    moverSi(.85);                                     // 4) movidas y además retocadas
    // 5) páginas muy reescritas: lo que sigue sin pareja en un hueco se empareja en orden con muy poco parecido (una sola frente a una sola, siempre que ambas tengan texto)
    const hueco = [...todos].sort((x, y) => x.a - y.a); pa = -1; pb = -1; const extra2 = [];
    for (const p of [...hueco, {a: nA, b: nB}]) {
      const ia = [], jb = []; for (let i = pa + 1; i < p.a; i++) if (!usA.has(i) && !mA.has(i)) ia.push(i); for (let j = pb + 1; j < p.b; j++) if (!usB.has(j) && !mB.has(j)) jb.push(j);
      let par = CMP.dp(ia, jb, sim, .1);
      if (!par.length && ia.length === 1 && jb.length === 1 && larga('a', ia[0]) && larga('b', jb[0])) par = [[ia[0], jb[0]]];
      for (const [a, b] of par) extra2.push(sim(a, b) < .2 ? {a, b, rees: true} : {a, b});
      pa = p.a; pb = p.b;
    }
    for (const p of extra2) { usA.add(p.a); usB.add(p.b); todos.push(p); }
    todos.sort((x, y) => x.a - y.a);
    return {pares: todos, movidas: movidas.sort((x, y) => x.b - y.b),
      borradas: rango(nA).filter(i => !usA.has(i) && !mA.has(i)), nuevas: rango(nB).filter(j => !usB.has(j) && !mB.has(j))};
  };

  // filas en orden de lectura: {t: 'par' | 'movida' (destino) | 'movida-origen' | 'borrada' | 'nueva', a, b}; a = página del anterior o null, b = del nuevo o null
  CMP.filas = (al, nA, nB) => {
    const movA = new Map(al.movidas.map(m => [m.a, m.b])), movB = new Map(al.movidas.map(m => [m.b, m.a])), filas = []; let i = 0, j = 0;
    const hasta = (ia, jb) => {
      for (; i < ia; i++) filas.push(movA.has(i) ? {t: 'movida-origen', a: i, b: null, haciaB: movA.get(i)} : {t: 'borrada', a: i, b: null});
      for (; j < jb; j++) filas.push(movB.has(j) ? {t: 'movida', a: movB.get(j), b: j} : {t: 'nueva', a: null, b: j});
    };
    for (const p of al.pares) { hasta(p.a, p.b); filas.push(p.rees ? {t: 'par', a: p.a, b: p.b, rees: true} : {t: 'par', a: p.a, b: p.b}); i = p.a + 1; j = p.b + 1; }
    hasta(nA, nB);
    return filas;
  };

  // marco común (superpuesto): ver comparar.js
  CMP.marco = (pa, pb) => {
  if (!pa || !pb) { const p = pa || pb; return {w: p ? p.w : 1, h: p ? p.h : 1, ax: 0, ay: 0, bx: 0, by: 0}; }
  if (!pa.v || !pb.v || pa.rot || pb.rot) return {w: Math.max(pa.w, pb.w), h: Math.max(pa.h, pb.h), ax: 0, ay: 0, bx: 0, by: 0};
  const x0 = Math.min(pa.v[0], pb.v[0]), top = Math.max(pa.v[3], pb.v[3]), x1 = Math.max(pa.v[2], pb.v[2]), y0 = Math.min(pa.v[1], pb.v[1]);
  return {w: x1 - x0, h: top - y0, ax: pa.v[0] - x0, ay: top - pa.v[3], bx: pb.v[0] - x0, by: top - pb.v[3]};
};

  // protección del informe: lo protegido sigue protegido. {cif, distinta, bloqueado}: bloqueado = hay un PDF protegido y no hay forma de proteger la copia
  CMP.cifInforme = (A, B) => {
    const cif = B.cif || A.cif || null;
    return {cif, distinta: !!(A.cif && B.cif && A.cif.abrir !== B.cif.abrir), bloqueado: !!((A.prot || B.prot) && !cif)};
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CMP; else G.CMP = CMP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
