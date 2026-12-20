'use strict';
// Firma a partir de una foto o un escaneo (T6). Se carga al abrir la pestaña «Imagen» del diálogo de firma (firmaImgCargar en app.js).
// Cómo se quita el fondo (todo local, sin dependencias):
//  1. La foto se reduce a 1400 px de lado largo (más que de sobra: la firma sale a unos 1000 px).
//  2. «Papel» en cada punto = máximo de la luminosidad en bloques, ensanchado y suavizado (la tinta es más oscura que el papel, así que el máximo la salta).
//     Eso sigue sombras y luz desigual. Se acota por abajo con la luminosidad del papel que se ve en los bordes de la foto.
//  3. Oscuridad d = 1 − luminosidad / papel (0 = papel, 1 = negro): una sombra suave baja luminosidad y papel a la vez y casi no cuenta.
//  4. Opacidad = smoothstep de d alrededor del umbral (el control deslizante): los bordes de la tinta quedan suaves (alfa con antialias), sin escalones.
//  5. Se tiran las motas sueltas (componentes muy pequeños) y se recorta a la tinta.
//  6. Todos los píxeles llevan el MISMO color de tinta (la media de la tinta, o negro o azul) y lo que varía es el alfa: sin el color del papel mezclado
//     en los bordes no puede haber halo claro ni sobre fondo oscuro. El PNG se escribe sin premultiplicar.

const FI_LADO = 1400, FI_SALIDA = 1000;
const FI_AZUL = [31, 63, 191];

async function fiLeer(bytes) {
  let bmp;
  try { bmp = await createImageBitmap(new Blob([bytes]), {imageOrientation: 'from-image'}); }            // la foto del móvil sale derecha (EXIF)
  catch { throw new Error('No se pudo leer esa imagen. Usa un JPG, PNG o WEBP.'); }
  const k = Math.min(1, FI_LADO / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', {willReadFrequently: true}); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.imageSmoothingQuality = 'high'; cx.drawImage(bmp, 0, 0, w, h); bmp.close();
  const px = cx.getImageData(0, 0, w, h).data; cv.width = cv.height = 0;
  return fiAnalizar(px, w, h);
}
// Vuelve a analizar solo un rectángulo de la foto (r = {x0, y0, x1, y1} en píxeles de an.src): «Encuadra solo el papel»
function fiEncuadrar(an, r) {
  const S = an.src, x0 = Math.max(0, Math.floor(r.x0)), y0 = Math.max(0, Math.floor(r.y0)), x1 = Math.min(S.w, Math.ceil(r.x1)), y1 = Math.min(S.h, Math.ceil(r.y1)), w = x1 - x0, h = y1 - y0;
  if (w < 24 || h < 24) throw new Error('El cuadro es demasiado pequeño.');
  if (w === S.w && h === S.h) return fiAnalizar(S.px, S.w, S.h);
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) px.set(S.px.subarray(((y + y0) * S.w + x0) * 4, ((y + y0) * S.w + x0 + w) * 4), y * w * 4);
  const out = fiAnalizar(px, w, h); out.src = S; return out;
}

function fiAnalizar(px, w, h) {
  const n = w * h, lum = new Float32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 4) lum[i] = .299 * px[o] + .587 * px[o + 1] + .114 * px[o + 2];
  // papel: máximo por bloques -> máximo en vecindad -> desenfoque -> ampliación bilineal
  const b = Math.max(2, Math.round(Math.max(w, h) / 240)), sw = Math.ceil(w / b), sh = Math.ceil(h / b);
  let pq = new Float32Array(sw * sh).fill(0);
  for (let y = 0; y < h; y++) { const r = Math.floor(y / b) * sw; for (let x = 0; x < w; x++) { const j = r + Math.floor(x / b), v = lum[y * w + x]; if (v > pq[j]) pq[j] = v; } }
  const maxSep = (src, rad) => {
    const t = new Float32Array(src.length), o = new Float32Array(src.length);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 0; for (let k = Math.max(0, x - rad); k <= Math.min(sw - 1, x + rad); k++) m = Math.max(m, src[y * sw + k]); t[y * sw + x] = m; }
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 0; for (let k = Math.max(0, y - rad); k <= Math.min(sh - 1, y + rad); k++) m = Math.max(m, t[k * sw + x]); o[y * sw + x] = m; }
    return o;
  };
  const minSep = (src, rad) => {
    const t = new Float32Array(src.length), o = new Float32Array(src.length);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 1e9; for (let k = Math.max(0, x - rad); k <= Math.min(sw - 1, x + rad); k++) m = Math.min(m, src[y * sw + k]); t[y * sw + x] = m; }
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 1e9; for (let k = Math.max(0, y - rad); k <= Math.min(sh - 1, y + rad); k++) m = Math.min(m, t[k * sw + x]); o[y * sw + x] = m; }
    return o;
  };
  const boxSep = (src, rad) => {
    const t = new Float32Array(src.length), o = new Float32Array(src.length);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0, c = 0; for (let k = Math.max(0, x - rad); k <= Math.min(sw - 1, x + rad); k++) { s += src[y * sw + k]; c++; } t[y * sw + x] = s / c; }
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0, c = 0; for (let k = Math.max(0, y - rad); k <= Math.min(sh - 1, y + rad); k++) { s += t[k * sw + x]; c++; } o[y * sw + x] = s / c; }
    return o;
  };
  pq = boxSep(minSep(maxSep(pq, 2), 2), 1);                    // cierre (máximo y luego mínimo): quita los trazos finos pero conserva el borde de una sombra
  // luminosidad del papel que se ve en los bordes (mediana de un marco del 4 %)
  const marco = []; const mx = Math.max(1, Math.round(w * .04)), my = Math.max(1, Math.round(h * .04));
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < mx || y < my || x >= w - mx || y >= h - my) marco.push(lum[y * w + x]);
  marco.sort((a, c) => a - c); const papel = marco.length ? marco[Math.floor(marco.length * .6)] : 230;
  const dn = new Uint8Array(n), piso = Math.max(30, papel * .45);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + .5) / b - .5)), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + .5) / b - .5)), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const p = (pq[y0 * sw + x0] * (1 - tx) + pq[y0 * sw + x1] * tx) * (1 - ty) + (pq[y1 * sw + x0] * (1 - tx) + pq[y1 * sw + x1] * tx) * ty;
      const d = 1 - lum[y * w + x] / Math.max(p, piso);
      dn[y * w + x] = d <= 0 ? 0 : d >= 1 ? 255 : Math.round(d * 255);
    }
  }
  // umbral automático (Otsu sobre las oscuridades por encima del ruido)
  const hist = new Float64Array(256); let tot = 0; for (let i = 0; i < n; i++) if (dn[i] > 10) { hist[dn[i]]++; tot++; }
  let auto = .15, fondo = 30;
  if (tot > 50) {
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, mejor = -1, umbral = 60;
    for (let t = 10; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > mejor) { mejor = v; umbral = t; } }
    auto = Math.min(.3, Math.max(.06, umbral / 255 * .72));
    // Tres clases: papel, algo intermedio (rayas de un cuaderno, el cerco de una taza) y tinta. Si por encima de ese primer corte hay otro corte muy claro (las dos clases se separan >= 70 de 255
    // y explican >= 78 % de la varianza) y la clase oscura es poca cosa (<= 1,2 % de la foto: tinta, no mesa), el umbral va entre lo intermedio y la tinta.
    let T2 = 0, S2 = 0, Q2 = 0; for (let t = umbral + 1; t < 256; t++) { T2 += hist[t]; S2 += t * hist[t]; Q2 += t * t * hist[t]; }
    if (T2 > 200) {
      let wB2 = 0, sB2 = 0, mej = -1, u2 = umbral + 1;
      for (let t = umbral + 1; t < 256; t++) { wB2 += hist[t]; if (!wB2) continue; const wF2 = T2 - wB2; if (!wF2) break; sB2 += t * hist[t]; const mB2 = sB2 / wB2, mF2 = (S2 - sB2) / wF2, v = wB2 * wF2 * (mB2 - mF2) ** 2; if (v > mej) { mej = v; u2 = t; } }
      let wb = 0, sb = 0; for (let t = umbral + 1; t <= u2; t++) { wb += hist[t]; sb += t * hist[t]; }
      const wf = T2 - wb;
      if (wb && wf) { const mb = sb / wb, mf = (S2 - sb) / wf, varT = Q2 / T2 - (S2 / T2) ** 2, razon = varT > 0 ? wb * wf * (mb - mf) ** 2 / (T2 * T2) / varT : 0;
        if (razon >= .78 && mf - mb >= 70 && wf >= 100 && wf <= n * .012) auto = Math.min(.7, u2 / 255 * .9); }
    }
  }
  // Ruido de la foto (grano): mediana y desviación robusta (MAD) de TODAS las oscuridades. El umbral automático nunca baja de mediana + 3,2 σ: por debajo, el grano se confundiría con tinta
  { const todo = new Float64Array(256); for (let i = 0; i < n; i++) todo[dn[i]]++;
    const cuantil = q => { let s = 0; for (let v = 0; v < 256; v++) { s += todo[v]; if (s >= q * n) return v; } return 255; };
    const med = cuantil(.5), dev = new Float64Array(256); for (let v = 0; v < 256; v++) dev[Math.abs(v - med)] += todo[v];
    let s = 0, mad = 0; for (let v = 0; v < 256; v++) { s += dev[v]; if (s >= n * .5) { mad = v; break; } }
    const piso = Math.min(.45, (med + 3.2 * 1.4826 * mad) / 255);
    if (piso > auto) auto = piso;
    fondo = Math.round(med + 1.2 * 1.4826 * mad); }       // nivel del grano: por debajo de esto no hay nada
  return {w, h, px, dn, auto, fondo, src: {px, w, h}};
}

// Umbral para la posición del control (0..100): el 50 es el automático y cada 25 puntos lo duplica o lo divide por dos (reparto uniforme)
const fiUmbral = (an, pos) => Math.min(.85, Math.max(.02, an.auto * 2 ** ((pos - 50) / 40)));

// pos = 0..100 (cuánto fondo quitar). Devuelve {rgba, w, h} recortado a la tinta, o null si no queda nada.
function fiQuitarFondo(an, pos, tinta) {
  const {w, h, px, dn} = an, n = w * h, t = fiUmbral(an, pos), ancho = .12, a = new Uint8Array(n);
  const lo = (t - ancho / 2) * 255, hi = (t + ancho / 2) * 255, inv = 1 / (hi - lo);
  for (let i = 0; i < n; i++) { const v = (dn[i] - lo) * inv; a[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * v * (3 - 2 * v) * 255); }
  // Tres etapas. 1) Se etiquetan solo los puntos FIRMES (alfa >= 200): los puntos débiles (grano, vetas, el halo de una sombra) no pueden unir la firma con el borde de la foto ni dos
  // trozos entre sí. 2) Cada trozo crece hacia los puntos débiles de alrededor; si los frentes de dos trozos se tocan antes de ~2 anchos de bolígrafo, se unen por ese puente
  // (un trazo fino y flojo sale a rayitas). 3) Se decide por grupo de trozos unidos y se queda la tinta de los grupos que valen, con 3 px de crecimiento.
  const FIRME = 200, BAJO = 6, CRECE = 3;
  const B = an.buf || (an.buf = {etq: new Int32Array(n), pila: new Int32Array(n), dueno: new Int32Array(n), prof: new Uint8Array(n), padre: new Int32Array(n), puente: new Uint8Array(n), libre: new Uint8Array(n)});   // memoria que se reutiliza entre llamadas del control
  const etq = B.etq.fill(0), pila = B.pila, areas = [0], picos = [0], cajas = [null], contacto = [0], perim = [0], banda = [0]; let id = 0;
  const mx8 = Math.round(w * .08), my8 = Math.round(h * .08);
  for (let s = 0; s < n; s++) {
    if (a[s] < FIRME || etq[s]) continue;
    id++; let sp = 0, cnt = 0, pico = 0, cont = 0, per = 0, ban = 0, bx0 = w, bx1 = 0, by0 = h, by1 = 0; pila[sp++] = s; etq[s] = id;
    while (sp) {
      const p = pila[--sp]; cnt++; if (a[p] > pico) pico = a[p];
      const x = p % w, y = (p - x) / w;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) cont++;                         // píxeles del trozo que están sobre el marco de la foto
      if (x < mx8 || y < my8 || x >= w - mx8 || y >= h - my8) ban++;                          // píxeles dentro del 8 % del marco
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || a[p - 1] < FIRME || a[p + 1] < FIRME || a[p - w] < FIRME || a[p + w] < FIRME) per++;    // píxeles del contorno
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {                  // 8 vecinos: un trazo fino va en diagonal
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X; if (a[q] >= FIRME && !etq[q]) { etq[q] = id; pila[sp++] = q; }
      }
    }
    areas.push(cnt); picos.push(pico); cajas.push({bx0, bx1, by0, by1}); contacto.push(cont); perim.push(per); banda.push(ban);
  }
  const np = areas.length, lado = Math.min(w, h);
  // Qué no es firma. La mesa o el papel de al lado: un trozo que toca el marco y o bien se pega a él un buen trecho (>= 15 % del lado) y es grueso, o es una losa (llena su caja). Una firma que solo cruza
  // el borde de la foto toca unos pocos píxeles y es fina, así que se queda. Las rayas de un cuaderno: trozos largos y rectos (más de 30 veces más largos que gruesos y de más del 60 % de la foto y rectos: su caja no pasa de 6 px de grueso; una floritura curva sí la pasa).
  const toca = c => c.bx0 === 0 || c.by0 === 0 || c.bx1 === w - 1 || c.by1 === h - 1;
  const losa = k => { const c = cajas[k]; return areas[k] >= Math.max(60, n * 5e-4) && areas[k] >= .35 * (c.bx1 - c.bx0 + 1) * (c.by1 - c.by0 + 1); };
  const grueso = k => { const c = cajas[k]; return areas[k] >= 12 * Math.max(c.bx1 - c.bx0 + 1, c.by1 - c.by0 + 1); };       // grosor medio >= 12 px: la mesa mide decenas; un trazo, unos pocos
  const tabla = k => toca(cajas[k]) && (contacto[k] >= Math.max(20, .15 * lado) && (grueso(k) || banda[k] >= .8 * areas[k]) || losa(k));       // (una mesa oscura bajo una luz que cae se queda en una L fina pegada al borde del papel: casi todo en el 8 % del marco)
  const raya = k => { const c = cajas[k], bw = c.bx1 - c.bx0 + 1, bh = c.by1 - c.by0 + 1; return Math.min(bw, bh) <= 6 && Math.max(bw, bh) > 30 * Math.min(bw, bh) && (bw > w * .6 || bh > h * .6); };
  const esTabla = new Uint8Array(np); for (let k = 1; k < np; k++) esTabla[k] = tabla(k) ? 1 : 0;
  // rayas partidas: una raya larga (de un cuaderno, el margen rojo) sale a trozos si es floja; se mide a lo largo de la fila o la columna entera: más del 60 % de la foto con tinta firme
  const colN = new Int32Array(w), filN = new Int32Array(h), colA = new Int32Array(w).fill(h), colZ = new Int32Array(w).fill(-1), filA = new Int32Array(h).fill(w), filZ = new Int32Array(h).fill(-1);
  for (let i = 0; i < n; i++) { const e = etq[i]; if (e && !esTabla[e]) { const x = i % w, y = (i - x) / w; colN[x]++; filN[y]++; if (y < colA[x]) colA[x] = y; if (y > colZ[x]) colZ[x] = y; if (x < filA[y]) filA[y] = x; if (x > filZ[y]) filZ[y] = x; } }
  // una columna (o fila) es raya si su tinta firme llega de un extremo al otro de la foto (>= 90 %) y cubre >= 35 % (con una de las vecinas: una raya torcida se reparte entre dos). Un subrayado de la firma cubre la mitad de la foto, no la cruza entera.
  const enRaya = (n0, a0, z0, k, L) => { for (let d = -1; d <= 1; d++) { const q = k + d; if (q >= 0 && q < n0.length && z0[q] - a0[q] >= .9 * L && n0[q] >= .35 * L) return true; } return false; };
  const rl = new Int32Array(np);
  for (let i = 0; i < n; i++) { const e = etq[i]; if (e && !esTabla[e]) { const x = i % w, y = (i - x) / w; if (enRaya(colN, colA, colZ, x, h) || enRaya(filN, filA, filZ, y, w)) rl[e]++; } }
  const raya2 = k => areas[k] >= 6 && rl[k] >= .8 * areas[k];
  // rayas rotas por la luz o el JPEG: trozos finos y rectos alineados en una misma columna (o fila), de los que al menos uno llega al marco; si juntos cubren > 40 % de la foto son una raya (el margen de un cuaderno), no una firma
  const rotas = new Uint8Array(np);
  for (const vert of [true, false]) {
    const L = vert ? h : w, fin = [];
    for (let k = 1; k < np; k++) {
      if (!areas[k]) continue; const c = cajas[k], bw = c.bx1 - c.bx0 + 1, bh = c.by1 - c.by0 + 1, gr = vert ? bw : bh, la = vert ? bh : bw;
      if (gr <= 6 && la >= 10 * gr && la >= 12) fin.push({k, pos: vert ? (c.bx0 + c.bx1) / 2 : (c.by0 + c.by1) / 2, la, lo: vert ? c.by0 : c.bx0, hi: vert ? c.by1 : c.bx1, marco: vert ? c.by0 <= 2 || c.by1 >= h - 3 : c.bx0 <= 2 || c.bx1 >= w - 3});
    }
    fin.sort((a, b) => a.pos - b.pos);
    for (let i = 0; i < fin.length;) {
      let j = i + 1; while (j < fin.length && fin[j].pos - fin[j - 1].pos <= 3) j++;
      const g = fin.slice(i, j), iv = g.map(f => [f.lo, f.hi]).sort((a, b) => a[0] - b[0]); let tot = 0, marco = false, fin0 = -1; for (const [a, b] of iv) { const a2 = Math.max(a, fin0 + 1); if (b >= a2) tot += b - a2 + 1; fin0 = Math.max(fin0, b); } for (const f of g) marco = marco || f.marco;
      if (marco && tot > .4 * L) {
        for (const f of g) rotas[f.k] = 1;
        let o0 = 1e9, o1 = -1; for (const f of g) { const c = cajas[f.k]; o0 = Math.min(o0, vert ? c.bx0 : c.by0); o1 = Math.max(o1, vert ? c.bx1 : c.by1); }
        for (let k = 1; k < np; k++) { if (!areas[k]) continue; const c = cajas[k], a0 = vert ? c.bx0 : c.by0, a1 = vert ? c.bx1 : c.by1; if (a1 - a0 < 6 && a0 >= o0 - 2 && a1 <= o1 + 2) rotas[k] = 1; }       // los restos diminutos de la misma raya
      }
      i = j;
    }
  }
  const raya3 = k => rotas[k] === 1;
  let mayor = 0; for (let k = 1; k < np; k++) if (!esTabla[k] && !raya(k) && !raya2(k) && !raya3(k) && areas[k] > mayor) mayor = areas[k];       // (con bucle: un Math.max(...) con miles de trozos desborda la pila)
  const sinTabla = mayor >= Math.max(40, n * 5e-5);             // si no queda ningún trozo grande, lo que toca el marco no se descarta por pegarse a él (firma recortada justa): solo si es una losa
  const fuera = new Uint8Array(np);
  for (let k = 1; k < np; k++) fuera[k] = raya(k) || raya2(k) || raya3(k) || (sinTabla ? esTabla[k] : toca(cajas[k]) && losa(k)) ? 1 : 0;
  if (sinTabla) {                                               // todo lo firme a menos de 4 px de la mesa descartada (grano, rayitas del borde del papel) tampoco es firma
    const cerca = new Uint8Array(n); let qa = 0, qb = 0;
    for (let i = 0; i < n; i++) { const e = etq[i]; if (e && esTabla[e]) { cerca[i] = 1; pila[qb++] = i; } }
    if (qb) {
      for (let r = 0; r < 4; r++) { const fin = qb; for (; qa < fin; qa++) { const p = pila[qa], x = p % w; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < n - w ? p + w : -1]) if (q >= 0 && !cerca[q]) { cerca[q] = 1; pila[qb++] = q; } } }
      const caen = new Uint8Array(np); for (let i = 0; i < n; i++) { const e = etq[i]; if (e && cerca[i] && !fuera[e]) caen[e] = 1; }
      for (let k = 1; k < np; k++) if (caen[k]) fuera[k] = 1;
    }
  }
  // ancho del bolígrafo: 2 · área / contorno de los trozos firmes (un trazo de L × g tiene unos 2L píxeles de contorno)
  let sA = 0, sP = 0; for (let k = 1; k < np; k++) if (!fuera[k]) { sA += areas[k]; sP += perim[k]; }
  const pw = sP ? Math.max(1, 2 * sA / sP) : 2;
  // (los puentes solo se tienden con un bolígrafo fino, ancho <= 2,6 px: con uno grueso el trazo no sale a rayitas y el grano se uniría con el grano)
  // 2) crecimiento desde todos los trozos a la vez (cola por anchura); union-find entre los trozos que se tocan
  const raiz = new Int32Array(np); for (let k = 0; k < np; k++) raiz[k] = k;
  const busca = k => { while (raiz[k] !== k) { raiz[k] = raiz[raiz[k]]; k = raiz[k]; } return k; };
  const FINO = pw <= 2.6, FUSION = FINO ? Math.max(CRECE, Math.ceil(pw)) : CRECE, dueno = B.dueno.fill(0), prof = B.prof.fill(0), padre = B.padre.fill(-1), puente = B.puente.fill(0), libre = B.libre.fill(0);
  const puenteMin = Math.max(8, an.fondo);        // por los huecos de un trazo flojo se pasa por puntos bastante más débiles que los que cuentan como tinta
  let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) { const e = etq[i]; if (e) { dueno[i] = e; if (!fuera[e]) pila[qt++] = i; } }
  const marca = p => { while (p >= 0 && !puente[p]) { puente[p] = 1; p = padre[p]; } };
  const fuente = p => { while (!etq[p]) p = padre[p]; return p; };
  const extremo = (i, A) => {                                   // ¿cae i en la punta de su trazo? (en la punta hay la mitad de tinta de A alrededor que en medio del trazo; dos trazos paralelos se tocan por el costado)
    const x = i % w, y = (i - x) / w, R = Math.ceil(2 * pw) + 1; let c = 0;
    for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(w - 1, x + R); xx++) if (etq[yy * w + xx] === A) c++;
    return c <= .65 * (2 * R + 1) * pw;
  };
  const toque = (p, q, A) => {                                  // el frente de A llega a un punto de otro trozo B: se unen y el camino entre los dos queda como puente
    const B = dueno[q]; if (B === A || fuera[A] || fuera[B] || areas[A] < 3 || areas[B] < 3 || !FINO) return;
    const ra = busca(A), rb = busca(B); if (ra === rb) return;       // un solo puente por unión: dos trazos paralelos y cercanos no se rellenan
    if ((libre[p] || libre[q]) && (areas[A] < 12 || areas[B] < 12 || !extremo(fuente(p), A) || !extremo(fuente(q), B))) return;     // por el hueco solo se une punta con punta de trozos grandes
    raiz[ra] = rb; if (!etq[p] || !etq[q]) { marca(p); marca(q); }
  };
  const HUECO = FINO ? Math.ceil(pw) : 0;                       // entre dos trozos grandes de un trazo fino se tiende puente por el hueco aunque ahí no se vea nada (el trazo cae entre dos filas de píxeles)
  const mira = (p, q, A) => { if (dueno[q]) { toque(p, q, A); return; } if (prof[p] >= FUSION || (dn[q] < puenteMin && !(areas[A] >= 12 && prof[p] < HUECO))) return; if (libre[p] || dn[q] < puenteMin) libre[q] = 1; dueno[q] = A; prof[q] = prof[p] + 1; padre[q] = p; pila[qt++] = q; };
  while (qh < qt) {
    const p = pila[qh++], x = p % w, A = dueno[p];
    if (x > 0) mira(p, p - 1, A); if (x < w - 1) mira(p, p + 1, A); if (p >= w) mira(p, p - w, A); if (p < n - w) mira(p, p + w, A);
  }
  // 3) estadísticas por grupo
  const gA = new Float64Array(np), gP = new Float64Array(np), gC = []; for (let k = 0; k < np; k++) gC.push(null);
  for (let k = 1; k < np; k++) { if (fuera[k]) continue; const r = busca(k), c = cajas[k]; gA[r] += areas[k]; if (picos[k] > gP[r]) gP[r] = picos[k]; const g = gC[r]; gC[r] = g ? {bx0: Math.min(g.bx0, c.bx0), bx1: Math.max(g.bx1, c.bx1), by0: Math.min(g.by0, c.by0), by1: Math.max(g.by1, c.by1)} : {...c}; }
  let mayorG = 0; for (let k = 1; k < np; k++) if (gC[k] && gA[k] > mayorG) mayorG = gA[k];
  const minimo = Math.max(4, Math.round(.5 * pw * pw)), grande = Math.max(minimo, mayorG * .02, n * 2e-5);
  const esGrande = k => { const c = gC[k]; return gA[k] >= grande && Math.max(c.bx1 - c.bx0, c.by1 - c.by0) >= w * .03; };   // grande = mucha tinta Y largo: una mancha de grano en una esquina oscura no lo es
  let gx0 = w, gy0 = h, gx1 = -1, gy1 = -1;                     // caja de los grupos grandes
  for (let k = 1; k < np; k++) if (gC[k] && esGrande(k)) { const c = gC[k]; gx0 = Math.min(gx0, c.bx0); gy0 = Math.min(gy0, c.by0); gx1 = Math.max(gx1, c.bx1); gy1 = Math.max(gy1, c.by1); }
  const gw = gx1 - gx0 + 1, gh = gy1 - gy0 + 1, cx0 = gx0 - .1 * gw, cx1 = gx1 + .1 * gw, cy0 = gy0 - .3 * gh, cy1 = gy1 + .3 * gh;
  const juntoALaMesa = c => {                                   // grano dentro o pegado a la mesa o al borde del papel (a <= 4 px de un trozo descartado): no es un punto de la i
    for (let y = Math.max(0, c.by0 - 4); y <= Math.min(h - 1, c.by1 + 4); y++) for (let x = Math.max(0, c.bx0 - 4); x <= Math.min(w - 1, c.bx1 + 4); x++) { const e = etq[y * w + x]; if (e && fuera[e] && !raya(e)) return true; }
    return false;
  };
  // un grupo pequeño (punto de una i, acento) solo se queda si cae dentro de esa caja ampliada (0,1 del ancho a los lados, 0,3 del alto arriba y abajo): el grano suelto, no
  const queda = new Uint8Array(np);
  for (let k = 1; k < np; k++) {
    if (!gC[k]) continue;
    if (esGrande(k)) { queda[k] = 1; continue; }
    if (gA[k] < minimo && !(gA[k] >= 3 && gP[k] >= 250)) continue;                   // (un punto de i con un bolígrafo fino son 3 píxeles, pero muy oscuros: por encima del techo de la rampa)
    const c = gC[k], bw = c.bx1 - c.bx0 + 1, bh = c.by1 - c.by0 + 1, mx = (c.bx0 + c.bx1) / 2, my = (c.by0 + c.by1) / 2;
    if (mx < cx0 || mx > cx1 || my < cy0 || my > cy1) continue;
    const compacto = Math.max(bw, bh) <= 2 * Math.min(bw, bh) + 2, corto = Math.max(bw, bh) <= w * .05;     // compacto = punto; corto = acento o trozo de un trazo fino
    if ((compacto || corto) && !juntoALaMesa(c)) queda[k] = 1;
  }
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const d = dueno[i]; if (!d || fuera[d] || !queda[busca(d)]) continue; if (puente[i]) o[i] = Math.max(a[i], 200); else if (prof[i] <= CRECE && a[i] >= BAJO) o[i] = a[i]; }
  a.set(o);
  let x0 = w, y0 = h, x1 = -1, y1 = -1, sr = 0, sg = 0, sb = 0, c = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (a[i] < 10) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (a[i] > 230) { const o = i * 4; sr += px[o]; sg += px[o + 1]; sb += px[o + 2]; c++; }
  }
  if (x1 < 0) return null;
  const col = tinta === 'negro' ? [16, 18, 24] : tinta === 'azul' ? FI_AZUL : c ? [Math.round(sr / c), Math.round(sg / c), Math.round(sb / c)] : [16, 18, 24];
  const m = 6, W = x1 - x0 + 1 + 2 * m, H = y1 - y0 + 1 + 2 * m, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = x - m + x0, sy = y - m + y0, o = (y * W + x) * 4;
    out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2];
    out[o + 3] = sx >= 0 && sy >= 0 && sx < w && sy < h ? a[sy * w + sx] : 0;
  }
  return {rgba: out, w: W, h: H, x0: x0 - m, y0: y0 - m};
}

// Reduce (si hace falta) a FI_SALIDA px de ancho conservando el alfa sin premultiplicar: se promedia el alfa y el color ya es uniforme.
function fiEscalar(r) {
  const k = Math.min(1, FI_SALIDA / Math.max(r.w, r.h)); if (k >= 1) return r;
  const W = Math.max(1, Math.round(r.w * k)), H = Math.max(1, Math.round(r.h * k)), out = new Uint8ClampedArray(W * H * 4), col = [r.rgba[0], r.rgba[1], r.rgba[2]];
  for (let y = 0; y < H; y++) {
    const ya = Math.floor(y / k), yb = Math.min(r.h, Math.max(ya + 1, Math.ceil((y + 1) / k)));
    for (let x = 0; x < W; x++) {
      const xa = Math.floor(x / k), xb = Math.min(r.w, Math.max(xa + 1, Math.ceil((x + 1) / k))); let s = 0, c = 0;
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) { s += r.rgba[(yy * r.w + xx) * 4 + 3]; c++; }
      const o = (y * W + x) * 4; out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = Math.round(s / c);
    }
  }
  return {rgba: out, w: W, h: H};
}

// PNG RGBA sin premultiplicar (el lienzo premultiplica y desgasta los colores de los bordes casi transparentes)
const FI_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const fiCrc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = FI_CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const fiTrozo = (tipo, datos) => {
  const o = new Uint8Array(12 + datos.length), v = new DataView(o.buffer);
  v.setUint32(0, datos.length); for (let i = 0; i < 4; i++) o[4 + i] = tipo.charCodeAt(i);
  o.set(datos, 8); v.setUint32(8 + datos.length, fiCrc(o.subarray(4, 8 + datos.length))); return o;
};
async function fiPng(r) {
  const {w, h, rgba} = r, fila = w * 4, raw = new Uint8Array((fila + 1) * h);
  for (let y = 0; y < h; y++) { const o = y * (fila + 1); raw[o] = 1; for (let x = 0; x < fila; x++) raw[o + 1 + x] = (rgba[y * fila + x] - (x >= 4 ? rgba[y * fila + x - 4] : 0)) & 255; }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, w); v.setUint32(4, h); ih[8] = 8; ih[9] = 6;
  const partes = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), fiTrozo('IHDR', ih), fiTrozo('IDAT', z), fiTrozo('IEND', new Uint8Array(0))];
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}
const fiDataUrl = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return 'data:image/png;base64,' + btoa(s); };
