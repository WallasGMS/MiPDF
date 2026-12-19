'use strict';
// Trabajo de píxeles de «Comprimir PDF» fuera del hilo de la interfaz: decodifica, reduce y vuelve a codificar una imagen.
// Mensaje de entrada: {id, jpeg?: Uint8Array (JPEG tal cual, sin canal alfa), bitmap?: ImageBitmap, raw?: {kind, data} (kind 2 = RGB, 3 = RGBA), w, h, nw, nh, q, prev?: {cw, ch}}
// Respuesta: {id, jpeg, alfa|null (gris, Flate), nw, nh, prev?: {antes, despues: ImageBitmap}} o {id, error}
const lienzo = (w, h) => new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
function reducir(fuente, sw, sh, nw, nh) {            // en pasos de ½ (sin aliasing) y un último ajuste exacto
  let cur = fuente, cw = sw, ch = sh;
  while (cw / 2 >= nw && ch / 2 >= nh) {
    const w2 = Math.max(nw, Math.ceil(cw / 2)), h2 = Math.max(nh, Math.ceil(ch / 2)), c = lienzo(w2, h2), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, cw, ch, 0, 0, w2, h2);
    if (cur instanceof OffscreenCanvas && cur !== fuente) cur.width = cur.height = 1;
    cur = c; cw = w2; ch = h2;
  }
  if (cw === nw && ch === nh && cur !== fuente) return cur;
  const c = lienzo(nw, nh), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
  if (cur instanceof OffscreenCanvas && cur !== fuente) cur.width = cur.height = 1;
  return c;
}
async function deflate(u8) {
  const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
onmessage = async ({ data: m }) => {
  const r = { id: m.id };
  try {
    let color, alfaPlano = null, fuenteBmp = m.bitmap || null;
    if (m.jpeg) fuenteBmp = await createImageBitmap(new Blob([m.jpeg], { type: 'image/jpeg' }), { imageOrientation: 'none' });   // el PDF ignora la orientación EXIF
    if (fuenteBmp && m.alfaBmp) {                      // bitmap con transparencia: se pasa a píxeles para separar el color del alfa
      const c0 = lienzo(fuenteBmp.width, fuenteBmp.height), x0 = c0.getContext('2d'); x0.drawImage(fuenteBmp, 0, 0);
      m.raw = {kind: 3, data: x0.getImageData(0, 0, c0.width, c0.height).data}; m.w = c0.width; m.h = c0.height; fuenteBmp.close(); fuenteBmp = null;
    }
    const sw = fuenteBmp ? fuenteBmp.width : m.w, sh = fuenteBmp ? fuenteBmp.height : m.h;
    if (fuenteBmp) color = fuenteBmp;
    else {                                             // píxeles ya decodificados (RGB o RGBA): se pasa a lienzo sin alfa y se separa el alfa
      const px = new Uint8ClampedArray(sw * sh * 4), s = m.raw.data, n = sw * sh; let hayAlfa = false;
      if (m.raw.kind === 3) { px.set(s.subarray(0, n * 4)); for (let q = 3; q < n * 4; q += 4) if (px[q] !== 255) { hayAlfa = true; break; } }
      else for (let q = 0, o = 0; q < n; q++, o += 4) { px[o] = s[q * 3]; px[o + 1] = s[q * 3 + 1]; px[o + 2] = s[q * 3 + 2]; px[o + 3] = 255; }
      if (hayAlfa) { alfaPlano = new Uint8ClampedArray(n * 4); for (let q = 0; q < n * 4; q += 4) { alfaPlano[q] = alfaPlano[q + 1] = alfaPlano[q + 2] = px[q + 3]; alfaPlano[q + 3] = 255; px[q + 3] = 255; } }
      color = lienzo(sw, sh); color.getContext('2d').putImageData(new ImageData(px, sw, sh), 0, 0);
    }
    const nw = Math.min(m.nw, sw), nh = Math.min(m.nh, sh);
    const fin = reducir(color, sw, sh, nw, nh);
    const blob = await fin.convertToBlob({ type: 'image/jpeg', quality: m.q });
    r.jpeg = new Uint8Array(await blob.arrayBuffer()); r.nw = nw; r.nh = nh; r.alfa = null;
    if (m.prev) {                                      // recorte del centro, antes y después, al tamaño de la imagen nueva
      const cw = Math.min(m.prev.cw, nw), ch = Math.min(m.prev.ch, nh), x0 = Math.floor((nw - cw) / 2), y0 = Math.floor((nh - ch) / 2), k = sw / nw;
      const a = lienzo(cw, ch), ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(color, x0 * k, y0 * (sh / nh), cw * k, ch * (sh / nh), 0, 0, cw, ch);
      const b = lienzo(cw, ch); b.getContext('2d').drawImage(await createImageBitmap(blob), x0, y0, cw, ch, 0, 0, cw, ch);
      r.prev = { antes: a.transferToImageBitmap(), despues: b.transferToImageBitmap() };
    }
    if (alfaPlano) {
      const ac = lienzo(sw, sh); ac.getContext('2d').putImageData(new ImageData(alfaPlano, sw, sh), 0, 0);
      const af = reducir(ac, sw, sh, nw, nh), id = af.getContext('2d').getImageData(0, 0, nw, nh).data, g = new Uint8Array(nw * nh);
      for (let q = 0; q < g.length; q++) g[q] = id[q * 4];
      r.alfa = await deflate(g);
    }
    if (fuenteBmp && fuenteBmp.close) fuenteBmp.close();
  } catch (e) { r.error = String(e && e.message || e); }
  const t = [];
  if (r.jpeg) t.push(r.jpeg.buffer); if (r.alfa) t.push(r.alfa.buffer); if (r.prev) t.push(r.prev.antes, r.prev.despues);
  postMessage(r, t);
};
