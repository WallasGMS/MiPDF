// Banco de pruebas permanente de «firma desde foto» (firmaimg.js). No va empaquetado.
//   node tools/firma-suite.js [caso ...]      (sin argumentos: todos los casos)
// Genera con Python (Pillow + numpy) fotos de 4000×3000 en JPEG (calidad 0,78) con las recetas de la revisión de Opus: franjas de mesa de madera (#5a3b22, vetas de 40×3 px #3d2614),
// caída de luz radial hasta rgba(60,50,40,.45), sombra proyectada de hasta .42, grano gaussiano σ 7–14 y tinta de 3, 6, 10 y 11 px. Abre Mi PDF en Electron (carpeta de datos propia,
// puerto propio), ejecuta fiLeer + fiQuitarFondo con el control en 50 y compara con la verdad (la máscara de tinta dibujada, reducida a la resolución de análisis).
// Métricas (todas con la máscara alfa > 128 del resultado):
//   IoU   = intersección / unión con la verdad (cobertura ≥ 50 %) con 1 px de tolerancia (un píxel cuenta si hay otro de la otra máscara a ≤ 1 px; intersección = media de las dos coincidencias).
//   perdida = % de píxeles de verdad (cobertura ≥ 50 %) sin ningún píxel del resultado a menos de 1 px.
//   sueltos = píxeles del resultado (alfa ≥ 32) a más de 2 px de la verdad.
//   recorte = diferencia máxima (px) entre el recorte obtenido y el esperado (caja de la verdad + 6 px de margen).
// Sale con código 1 si algún caso falla. Barrido del control 20–100 sin excepciones y con tiempo por paso.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync, execSync } = require('child_process');
const RAIZ = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-firma-suite-')), PUERTO = 9391;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- criterios por caso ----------
const CASOS = {
  mesa:    { iou: .92, sueltos: 0, recorte: 2, perdida: 3 },
  mesa2:   { iou: .88, perdida: 1, sueltos: 0, recorte: 3, subrayado: true },
  limpia:  { iou: .95, sueltos: 0, recorte: 3 },
  clara:   { iou: .92, sueltos: 20, recorte: 4 },
  gris:    { iou: .93, sueltos: 0, recorte: 3 },
  fina:    { iou: .70, perdida: 3, sueltos: 20, recorte: 4 },
  acentos: { iou: .85, sueltos: 0, recorte: 3, rasgos: true }
};

// ---------- generador de fotos ----------
const PY = String.raw`
import numpy as np, json, sys, math
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; W, H = 4000, 3000
def trazos(caso):
    t = np.linspace(0, 1, 900)
    ys = {'mesa2': 2150}.get(caso, 1500)
    main = [(700 + 2600 * a, ys + 260 * math.sin(a * 14) + 120 * math.sin(a * 31 + 1)) for a in t]
    flor = [(900 + 1800 * a, ys + 360 + 40 * math.sin(a * 6)) for a in t]
    return main, flor
def dibujar(caso, ancho):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); rasgos = {}
    main, flor = trazos(caso)
    d.line(main, fill=255, width=ancho, joint='curve'); d.line(flor, fill=255, width=ancho, joint='curve')
    for p in (main[0], main[-1], flor[0], flor[-1]): d.ellipse((p[0] - ancho / 2, p[1] - ancho / 2, p[0] + ancho / 2, p[1] + ancho / 2), fill=255)
    if caso == 'mesa2':
        y = H - 180 - 200; d.line([(800, y), (2800, y)], fill=255, width=ancho); rasgos['subrayado'] = [800, y - ancho, 2800, y + ancho]
    if caso == 'acentos':
        for k, x in enumerate((1400, 2000)):
            d.line([(x, 1560), (x, 1720)], fill=255, width=ancho)                       # palo de la i
            d.ellipse((x - 9, 1440 - 9, x + 9, 1440 + 9), fill=255); rasgos['punto%d' % k] = [x - 12, 1428, x + 12, 1452]
        d.line([(2650, 1430), (2700, 1395)], fill=255, width=3); rasgos['acento'] = [2645, 1390, 2705, 1435]   # acento agudo fino, 50 px de largo
    return m, rasgos
def foto(caso, par):
    ancho, papel, tinta, ruido, mesa, luz, sombra, exif = par
    m, rasgos = dibujar(caso, ancho)
    rng = np.random.default_rng(int(__import__('os').environ.get('FIRMA_SEMILLA', '0')) * 977 + __import__('zlib').crc32(caso.encode()) % 1000 + 7)
    img = np.empty((H, W, 3), np.float32); img[:] = papel
    def veta(x0, y0, x1, y1, base, vena):
        img[y0:y1, x0:x1] = base; r = ImageDraw.Draw(Image.new('L', (1, 1)))
        n = int((x1 - x0) * (y1 - y0) / 240 * .5)
        xs = rng.integers(x0, max(x0 + 1, x1 - 40), n); ys = rng.integers(y0, max(y0 + 1, y1 - 3), n)
        for x, y in zip(xs, ys): img[y:y + 3, x:x + 40] = vena
    if mesa == 'dos':   # mesa a la vista por arriba y por la derecha (5 % y 7 %)
        veta(0, 0, W, int(H * .05), (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14)); veta(W - int(W * .07), 0, W, H, (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14))
    if mesa == 'oscura':   # banda oscura por abajo y por la izquierda (6 %)
        veta(0, H - int(H * .06), W, H, (34, 29, 27), (14, 11, 9)); veta(0, 0, int(W * .06), H, (34, 29, 27), (14, 11, 9))
    mm = np.asarray(m.filter(ImageFilter.GaussianBlur(1.0)), np.float32)[..., None] / 255
    img = img * (1 - mm) + np.array(tinta, np.float32) * mm
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if luz:
        r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) / math.sqrt(2); a = (.45 * r ** 2)[..., None]
        img = img * (1 - a) + np.array((60, 50, 40), np.float32) * a
    if sombra:
        s = (sombra * np.clip(1 - (xx + .3 * yy) / (.55 * W), 0, 1) ** 1.3)[..., None]; img = img * (1 - s)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)); img = np.asarray(im, np.float32)
    img = img + rng.normal(0, ruido, (H, W, 1)).astype(np.float32) + rng.normal(0, ruido * .3, (H, W, 3)).astype(np.float32)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    ex = Image.Exif()
    if exif: im = im.rotate(90, expand=True); ex[0x0112] = 6
    im.save(out + '/' + caso + '.jpg', quality=78, exif=ex)
    m.save(out + '/' + caso + '.mask.png'); open(out + '/' + caso + '.mask.bin', 'wb').write(m.tobytes())
    json.dump(rasgos, open(out + '/' + caso + '.json', 'w'))
# ancho, papel, tinta, ruido, mesa, luz, sombra, exif
P = {
 'mesa':    (11, (236, 233, 224), (30, 50, 160), 10, 'dos', True, .42, True),
 'mesa2':   (6, (232, 230, 222), (20, 20, 25), 14, 'oscura', True, .30, False),
 'limpia':  (10, (248, 247, 244), (25, 40, 120), 3, None, False, 0, False),
 'clara':   (6, (240, 239, 236), (150, 150, 158), 7, None, True, 0, False),
 'gris':    (10, (205, 205, 205), (40, 40, 52), 6, None, False, 0, False),
 'fina':    (3, (236, 233, 224), (60, 70, 120), 14, None, True, .35, False),
 'acentos': (6, (238, 236, 230), (30, 40, 110), 10, None, True, 0, False)}
for c in sys.argv[2:]: foto(c, P[c])
`;

// ---------- Electron + CDP ----------
async function arrancar() {
  const ud = path.join(TMP, 'ud');
  const ch = spawn(path.join(RAIZ, 'node_modules', 'electron', 'dist', 'electron.exe'), [RAIZ, `--user-data-dir=${ud}`, `--remote-debugging-port=${PUERTO}`, '--disable-backgrounding-occluded-windows'], { stdio: 'ignore' });
  let tgt; for (let i = 0; i < 200 && !tgt; i++) { await sleep(100); try { tgt = (await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json()).find(t => t.type === 'page'); } catch {} }
  if (!tgt) throw new Error('Electron no arrancó');
  const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(); ws.onmessage = m => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } };
  const ev = expr => new Promise((ok, no) => { const i = ++id; pend.set(i, j => j.result && j.result.exceptionDetails ? no(new Error(JSON.stringify(j.result.exceptionDetails).slice(0, 400))) : ok(j.result.result.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); });
  return { ev, kill() { try { ws.close(); } catch {} try { execSync(`taskkill /PID ${ch.pid} /T /F`, { stdio: 'ignore' }); } catch {} } };
}
const EN_PAGINA = `(async (b64, pos) => {
  await firmaImgCargar(); const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  const t0 = performance.now(), an = await fiLeer(u), t1 = performance.now(); window.__an = an;
  const r = fiQuitarFondo(an, 50, 'original'), t2 = performance.now(); let s = '';
  if (r) { const A = new Uint8Array(r.w * r.h); for (let i = 0; i < A.length; i++) A[i] = r.rgba[i * 4 + 3]; for (let i = 0; i < A.length; i += 30000) s += String.fromCharCode.apply(null, A.subarray(i, i + 30000)); }
  const barrido = []; let fallo = null, maxMs = 0;
  for (let p = 20; p <= 100; p += 10) { try { const a = performance.now(); fiQuitarFondo(an, p, 'original'); const d = performance.now() - a; maxMs = Math.max(maxMs, d); barrido.push(Math.round(d)); } catch (e) { fallo = p + ': ' + e.message; } }
  return { aw: an.w, ah: an.h, leer: Math.round(t1 - t0), quitar: Math.round(t2 - t1), maxPaso: Math.round(maxMs), fallo, res: r ? { w: r.w, h: r.h, x0: r.x0, y0: r.y0, a: btoa(s) } : null };
})`;

// ---------- métricas ----------
function reducir(bin, W, H, aw, ah) {        // cobertura 0..255 de la máscara de tinta a la resolución de análisis (promedio por casillas)
  const out = new Uint8Array(aw * ah), kx = W / aw, ky = H / ah;
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    const xa = Math.floor(x * kx), xb = Math.max(xa + 1, Math.floor((x + 1) * kx)), ya = Math.floor(y * ky), yb = Math.max(ya + 1, Math.floor((y + 1) * ky)); let s = 0, c = 0;
    for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) { s += bin[yy * W + xx]; c++; }
    out[y * aw + x] = s / c;
  }
  return out;
}
function medir(caso, r, rasgos) {
  const W = 4000, H = 3000, bin = fs.readFileSync(path.join(TMP, caso + '.mask.bin')), { aw, ah } = r, T = reducir(bin, W, H, aw, ah);
  const res = new Uint8Array(aw * ah), vis = new Uint8Array(aw * ah);       // resultado a tamaño del análisis
  if (r.res) { const a = Buffer.from(r.res.a, 'base64'); for (let y = 0; y < r.res.h; y++) for (let x = 0; x < r.res.w; x++) { const X = x + r.res.x0, Y = y + r.res.y0; if (X >= 0 && Y >= 0 && X < aw && Y < ah) { const v = a[y * r.res.w + x]; if (v > 128) res[Y * aw + X] = 1; if (v >= 32) vis[Y * aw + X] = 1; } } }
  const cerca = (g, x, y, rad) => { for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < aw && Y < ah && g[Y * aw + X]) return true; } return false; };
  const t20 = new Uint8Array(aw * ah), t50 = new Uint8Array(aw * ah); let n20 = 0, n50 = 0, nR = 0;
  for (let i = 0; i < T.length; i++) { if (T[i] >= 51) { t20[i] = 1; n20++; } if (T[i] >= 128) { t50[i] = 1; n50++; } if (res[i]) nR++; }
  let mejor = 0, estricto = 0;
  for (let sy = -1; sy <= 1; sy++) for (let sx = -1; sx <= 1; sx++) {          // IoU estricto (sin tolerancia, mejor desplazamiento de ±1 px): solo informativo
    let inter = 0, uni = 0;
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) { const a = t50[y * aw + x], X = x + sx, Y = y + sy, b = X >= 0 && Y >= 0 && X < aw && Y < ah ? res[Y * aw + X] : 0; if (a && b) inter++; if (a || b) uni++; }
    estricto = Math.max(estricto, uni ? inter / uni : 0);
  }
  let perdidos = 0, sueltos = 0, okT = 0, okR = 0, nRv = 0; const perdidoEn = (x0, y0, x1, y1) => { let n = 0, p = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (t50[y * aw + x]) { n++; if (!cerca(res, x, y, 1)) p++; } return { n, p }; };
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) { if (t50[y * aw + x]) { if (cerca(res, x, y, 1)) okT++; else perdidos++; } if (res[y * aw + x]) { nRv++; if (cerca(t50, x, y, 1)) okR++; } if (vis[y * aw + x] && !cerca(t20, x, y, 2)) sueltos++; }
  { const inter = (okT + okR) / 2, uni = n50 + nRv - inter; mejor = uni ? inter / uni : 0; }
  // recorte esperado: caja de la verdad (cobertura ≥ 10 %) + 6 px
  let bx0 = aw, by0 = ah, bx1 = -1, by1 = -1; for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) if (T[y * aw + x] >= 26) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const e = { x0: bx0 - 6, y0: by0 - 6, w: bx1 - bx0 + 13, h: by1 - by0 + 13 };
  const rec = r.res ? Math.max(Math.abs(r.res.x0 - e.x0), Math.abs(r.res.y0 - e.y0), Math.abs(r.res.w - e.w), Math.abs(r.res.h - e.h)) : 999;
  const ra = {}, k = aw / W;
  for (const [nom, b] of Object.entries(rasgos)) { const q = perdidoEn(Math.max(0, Math.floor(b[0] * k) - 2), Math.max(0, Math.floor(b[1] * k) - 2), Math.min(aw - 1, Math.ceil(b[2] * k) + 2), Math.min(ah - 1, Math.ceil(b[3] * k) + 2)); ra[nom] = q.n ? 1 - q.p / q.n : 0; }
  return { iou: mejor, estricto, perdida: n50 ? perdidos / n50 * 100 : 100, sueltos, recorte: rec, rasgos: ra, tam: r.res ? `${r.res.w}×${r.res.h} (esperado ${e.w}×${e.h})` : '—' };
}

(async () => {
  const pedidos = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASOS);
  fs.writeFileSync(path.join(TMP, 'gen.py'), PY);
  let t = Date.now(); const g = spawnSync('python', ['-I', path.join(TMP, 'gen.py'), TMP, ...pedidos], { stdio: 'inherit' }); if (g.status) throw new Error('el generador falló');
  console.log(`fotos generadas en ${((Date.now() - t) / 1000).toFixed(0)} s`);
  const app = await arrancar(); const filas = []; let fallos = 0;
  try {
    for (let i = 0; i < 100; i++) { try { if (await app.ev(`typeof firmaImgCargar === 'function' && document.readyState === 'complete'`)) break; } catch {} await sleep(300); }
    for (const caso of pedidos) {
      const c = CASOS[caso], b64 = fs.readFileSync(path.join(TMP, caso + '.jpg')).toString('base64'), rasgos = JSON.parse(fs.readFileSync(path.join(TMP, caso + '.json'), 'utf8'));
      const r = await app.ev(`${EN_PAGINA}(${JSON.stringify(b64)})`), m = medir(caso, r, rasgos), mal = [];
      if (process.env.FIRMA_VOLCAR && r.res) { const A = Buffer.from(r.res.a, 'base64'); fs.writeFileSync(path.join(process.env.FIRMA_VOLCAR, caso + '.pgm'), Buffer.concat([Buffer.from(`P5\n${r.res.w} ${r.res.h}\n255\n`), A])); }
      if (c.iou && m.iou < c.iou) mal.push(`IoU ${m.iou.toFixed(3)} < ${c.iou}`);
      if (c.perdida !== undefined && m.perdida > c.perdida) mal.push(`pierde ${m.perdida.toFixed(1)} % > ${c.perdida} %`);
      if (c.sueltos !== undefined && m.sueltos > c.sueltos) mal.push(`${m.sueltos} sueltos > ${c.sueltos}`);
      if (c.recorte !== undefined && m.recorte > c.recorte) mal.push(`recorte ±${m.recorte} > ${c.recorte}`);
      if (c.subrayado && !(m.rasgos.subrayado >= .9)) mal.push(`subrayado ${(m.rasgos.subrayado * 100).toFixed(0)} % < 90 %`);
      if (c.rasgos) for (const [k, v] of Object.entries(m.rasgos)) if (v < .6) mal.push(`${k} ${(v * 100).toFixed(0)} % < 60 %`);
      if (r.fallo) mal.push('barrido: ' + r.fallo);
      if (r.maxPaso > 150) mal.push(`paso del control ${r.maxPaso} ms > 150 ms`);
      if (mal.length) fallos++;
      filas.push({ caso, ok: !mal.length, iou: m.iou.toFixed(3), estricto: m.estricto.toFixed(2), perdida: m.perdida.toFixed(1) + ' %', sueltos: m.sueltos, recorte: m.recorte, rasgos: Object.entries(m.rasgos).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' '), ms: `${r.leer}+${r.quitar} (paso máx ${r.maxPaso})`, analisis: `${r.aw}×${r.ah}`, crop: m.tam, mal: mal.join('; ') });
    }
  } finally { app.kill(); fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log('\ncaso      resultado  IoU    (estr.) pierde   sueltos  recorte  rasgos                         ms (leer+quitar)              análisis   recorte obtenido');
  for (const f of filas) console.log(`${f.caso.padEnd(9)} ${(f.ok ? 'PASA' : 'FALLA').padEnd(9)} ${f.iou}  (${f.estricto})  ${f.perdida.padEnd(8)} ${String(f.sueltos).padEnd(8)} ±${String(f.recorte).padEnd(6)} ${f.rasgos.padEnd(30)} ${f.ms.padEnd(29)} ${f.analisis.padEnd(10)} ${f.crop}${f.mal ? '\n          → ' + f.mal : ''}`);
  console.log(`\n${filas.length - fallos} de ${filas.length} casos pasan`);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} process.exit(2); });
