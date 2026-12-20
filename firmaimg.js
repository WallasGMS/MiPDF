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
  let auto = .15;
  if (tot > 50) {
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, mejor = -1, umbral = 60;
    for (let t = 10; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > mejor) { mejor = v; umbral = t; } }
    auto = Math.min(.3, Math.max(.06, umbral / 255 * .72));
  }
  // Ruido de la foto (grano): mediana y desviación robusta (MAD) de TODAS las oscuridades. El umbral automático nunca baja de mediana + 3,2 σ: por debajo, el grano se confundiría con tinta
  { const todo = new Float64Array(256); for (let i = 0; i < n; i++) todo[dn[i]]++;
    const cuantil = q => { let s = 0; for (let v = 0; v < 256; v++) { s += todo[v]; if (s >= q * n) return v; } return 255; };
    const med = cuantil(.5), dev = new Float64Array(256); for (let v = 0; v < 256; v++) dev[Math.abs(v - med)] += todo[v];
    let s = 0, mad = 0; for (let v = 0; v < 256; v++) { s += dev[v]; if (s >= n * .5) { mad = v; break; } }
    const piso = Math.min(.45, (med + 3.2 * 1.4826 * mad) / 255);
    if (piso > auto) auto = piso; }
  return {w, h, px, dn, auto, src: {px, w, h}};
}

// Umbral para la posición del control (0..100): el 50 es el automático y cada 25 puntos lo duplica o lo divide por dos (reparto uniforme)
const fiUmbral = (an, pos) => Math.min(.85, Math.max(.02, an.auto * 2 ** ((pos - 50) / 40)));

// pos = 0..100 (cuánto fondo quitar). Devuelve {rgba, w, h} recortado a la tinta, o null si no queda nada.
function fiQuitarFondo(an, pos, tinta) {
  const {w, h, px, dn} = an, n = w * h, t = fiUmbral(an, pos), ancho = .12, a = new Uint8Array(n);
  const lo = (t - ancho / 2) * 255, hi = (t + ancho / 2) * 255, inv = 1 / (hi - lo);
  for (let i = 0; i < n; i++) { const v = (dn[i] - lo) * inv; a[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * v * (3 - 2 * v) * 255); }
  // Histéresis: se etiquetan los trozos con la máscara baja (alfa >= 6) y se conserva todo trozo que contenga algún punto firme (alfa >= 200).
  // Así un trazo fino y desigual no se rompe en pedazos que se tiran, y el grano o el borde de una sombra (que nunca llegan a firmes) sí se van.
  const BAJO = 6, FIRME = 200;
  const etq = new Int32Array(n), pila = new Int32Array(n), areas = [0], sumas = [0], picos = [0], firmes = [0], cajas = [null]; let id = 0;
  for (let s = 0; s < n; s++) {
    if (a[s] < BAJO || etq[s]) continue;
    id++; let sp = 0, cnt = 0, suma = 0, pico = 0, fir = 0, bx0 = w, bx1 = 0, by0 = h, by1 = 0; pila[sp++] = s; etq[s] = id;
    while (sp) {
      const p = pila[--sp]; cnt++; suma += a[p]; if (a[p] > pico) pico = a[p]; if (a[p] >= FIRME) fir++;
      const x = p % w, y = (p - x) / w;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      if (x > 0 && a[p - 1] >= BAJO && !etq[p - 1]) { etq[p - 1] = id; pila[sp++] = p - 1; }
      if (x < w - 1 && a[p + 1] >= BAJO && !etq[p + 1]) { etq[p + 1] = id; pila[sp++] = p + 1; }
      if (y > 0 && a[p - w] >= BAJO && !etq[p - w]) { etq[p - w] = id; pila[sp++] = p - w; }
      if (y < h - 1 && a[p + w] >= BAJO && !etq[p + w]) { etq[p + w] = id; pila[sp++] = p + w; }
    }
    areas.push(cnt); sumas.push(suma); picos.push(pico); firmes.push(fir); cajas.push({bx0, bx1, by0, by1});
  }
  let mayor = 0, kMayor = 0; for (let k = 1; k < areas.length; k++) if (firmes[k] && areas[k] > mayor) { mayor = areas[k]; kMayor = k; }       // (con bucle: un Math.max(...) con miles de trozos desborda la pila)
  const mediaMayor = kMayor ? sumas[kMayor] / areas[kMayor] : 255, minimo = Math.max(8, Math.round(n * 6e-6), Math.round(mayor * .004));
  // sin ningún punto firme: grano, sombra o borde. Con alguno: se queda salvo que sea una mota muy pequeña (los puntos de las íes y los acentos, compactos y firmes, se quedan)
  const fuera = e => {
    if (!firmes[e]) return true;
    if (areas[e] >= Math.max(minimo, mayor * .02)) return false;
    const c = cajas[e], compacto = c.bx1 - c.bx0 < 3 * Math.sqrt(areas[e]) + 2 && c.by1 - c.by0 < 3 * Math.sqrt(areas[e]) + 2;
    return !(compacto && picos[e] >= 230 && sumas[e] / areas[e] >= mediaMayor * .8 && firmes[e] >= 5);   // al menos 5 puntos firmes: la mota de 2×2 px no cuenta, el punto de una i sí
  };
  // el borde de la mesa o del papel: un trozo grande que toca el borde de la foto no es firma
  const borde = e => { const c = cajas[e]; return (c.bx0 === 0 || c.by0 === 0 || c.bx1 === w - 1 || c.by1 === h - 1) && (areas[e] > n * .005 || c.bx1 - c.bx0 + 1 > w * .35 || c.by1 - c.by0 + 1 > h * .35); };
  let quedan = 0, quitaBorde = false;
  for (let k = 1; k < areas.length; k++) if (!fuera(k)) { if (borde(k)) quitaBorde = true; else quedan++; }
  const sinBorde = quitaBorde && quedan > 0;                    // si fuera lo único que hay, se deja (firma recortada justa)
  for (let i = 0; i < n; i++) { const e = etq[i]; if (!e || fuera(e) || (sinBorde && borde(e))) a[i] = 0; }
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
