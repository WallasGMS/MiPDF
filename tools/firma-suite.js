// Banco de pruebas permanente de «firma desde foto» (firmaimg.js). No va empaquetado.
//   node tools/firma-suite.js [caso ...]      (sin argumentos: todos los casos)
//   FIRMA_SEMILLAS=0,1,2,3 node tools/firma-suite.js     (varias semillas; FIRMA_SEMILLA=n es una sola)
//   FIRMA_VOLCAR=carpeta  guarda el resultado de cada caso como .pgm
// Genera con Python (Pillow + numpy) fotos JPEG (calidad 0,78) con las recetas de la revisión de Opus: franjas de mesa de madera, caída de luz radial, sombra proyectada, grano gaussiano
// σ 3–14 y tinta de 3 a 11 px. Abre Mi PDF en Electron (carpeta de datos y puerto libre propios), ejecuta fiLeer + fiQuitarFondo con el control en 50 y compara con la verdad
// (la máscara de tinta dibujada, reducida a la resolución de análisis). La semilla cambia el ruido Y la colocación y el tamaño de la firma (semilla 0 = colocación de referencia).
// Casos: mesa, mesa2, limpia, clara, gris, fina, acentos (puntos de la i de 1,2× y 1,5× el grosor del bolígrafo y un acento de 3 px), borde (la firma sale por el borde de la foto),
// justa (foto recortada justo a la firma, las puntas tocan el marco), rayado (papel de cuaderno con líneas azules y margen rojo), cafe (cerco de café sobre la firma),
// calida (luz cálida muy oscura multiplicada también sobre la tinta). Las fotos con puntos de i también en mesa2, fina, cafe y calida. En fina (bolígrafo de 3 px) los dos puntos miden 1,5x:
// uno de 1,2x (3,6 px de 4000) vale lo mismo que el grano de esa foto y ningún método lo distingue sin llenarla de falsos puntos.
// Métricas (todas con la máscara alfa > 128 del resultado):
//   IoU estricto = intersección / unión con la verdad (cobertura ≥ 50 %), sin tolerancia, con el mejor desplazamiento de ±1 px. Es lo que decide; cada caso tiene su mínimo.
//   (IoU con tolerancia de 1 px solo se imprime; casi siempre da 1,000 y no distingue.)
//   comp   = trozos (8 vecinos) del resultado frente a los de la verdad (cobertura ≥ 20 %): un trazo roto en rayitas o un punto perdido cambian la cuenta.
//   perdida = % de píxeles de verdad sin ningún píxel del resultado a menos de 1 px.
//   sueltos = píxeles del resultado (alfa ≥ 32) a más de 2 px de la verdad.
//   recorte = diferencia máxima (px) entre el recorte obtenido y el esperado (caja de la verdad + 6 px de margen).
//   rasgos  = % de cada rasgo fino (subrayado, puntos de la i, acento) que sobrevive.
// Sale con código 1 si algún caso falla. Barrido del control 20–100 sin excepciones y con tiempo por paso.
'use strict';
const fs = require('fs'), os = require('os'), net = require('net'), path = require('path'), { spawn, spawnSync, execSync } = require('child_process');
const RAIZ = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-firma-suite-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const puertoLibre = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

// ---------- criterios por caso ----------
// estricto = IoU estricto mínimo (la línea base de cada caso); comp = [mínimo, máximo] de diferencia de trozos frente a la verdad (por defecto [-1, +2]).
const CASOS = {
  mesa:    { estricto: .80, sueltos: 0, recorte: 2, perdida: 3 },
  mesa2:   { estricto: .72, perdida: 1.5, sueltos: 5, recorte: 4, subrayado: true, rasgos: true },
  limpia:  { estricto: .80, sueltos: 0, recorte: 3 },
  clara:   { estricto: .66, sueltos: 20, recorte: 4 },
  gris:    { estricto: .78, sueltos: 0, recorte: 3 },
  fina:    { estricto: .60, perdida: 3, sueltos: 20, recorte: 4, rasgos: true },
  acentos: { estricto: .68, sueltos: 0, recorte: 3, rasgos: true },
  borde:   { estricto: .75, perdida: 5, sueltos: 0, recorte: 3 },
  justa:   { estricto: .72, perdida: 5, sueltos: 0, recorte: 3 },
  rayado:  { estricto: .75, sueltos: 8, recorte: 3 },
  cafe:    { estricto: .70, perdida: 3, sueltos: 10, recorte: 4, rasgos: true },
  calida:  { estricto: .65, perdida: 4, sueltos: 10, recorte: 4, rasgos: true },
  'mesa-opus':  { estricto: .76, tol: .90, perdida: 3, sueltos: 0, recorte: 2, azul: true },       // receta exacta de Opus: papel #f4efe4, mesa arriba 7 % y a la izquierda 5 % con 60 vetas, tinta rgb(38,52,128) de 11 px, grano 7, JPEG 0,8
  'mesa-desc': { estricto: .76, tol: .90, perdida: 3, sueltos: 0, recorte: 2, azul: true },
  'mesa-peq': { estricto: .6, tol: .85, perdida: 5, sueltos: 0, recorte: 3, azul: true },       // la misma receta en una foto de 1200×900 (sin reducir)
  'mesa-opus6': { estricto: .76, tol: .90, perdida: 3, sueltos: 0, recorte: 2, azul: true },       // lo mismo con EXIF 6 (la foto se guarda girada)
  // Fotos fijas de Opus (tools/fixtures/firma-opus: JPEG del navegador + verdad .gt.png, 4000×3000 en orientación visual). No dependen de la semilla: se miden una vez.
  'opus-mesa':    { fijo: 'mesa',    estricto: .85, tol: .98, perdida: 1, sueltos: 0, recorte: 3 },      // IoU medido: .90 (EXIF 6)
  'opus-mesaB':   { fijo: 'mesaB',   estricto: .85, tol: .98, perdida: 1, sueltos: 0, recorte: 3 },      // .90 (sin EXIF)
  'opus-mesaC':   { fijo: 'mesaC',   estricto: .84, tol: .98, perdida: 1, sueltos: 0, recorte: 3 },      // .89 (sin luz ni sombra)
  'opus-mesa2':   { fijo: 'mesa2',   estricto: .82, tol: .98, perdida: 1, sueltos: 0, recorte: 3 },      // .87 (bandas oscuras a la derecha y abajo)
  'opus-rayado':  { fijo: 'rayado',  estricto: .80, tol: .98, perdida: 1, sueltos: 30, recorte: 3, comp: [-1, 8] },   // .86; el margen rojo ya no sale (antes 811 px); quedan unas rebabas de 1 px donde una raya azul toca la firma (7 trozos sueltos de 1 px, alfa débil)
  'opus-fina':    { fijo: 'fina',    estricto: .62, tol: .95, perdida: 1, sueltos: 0, recorte: 3 },      // .67 (bolígrafo de 3 px, punto de la i incluido)
  'opus-acentos': { fijo: 'acentos', estricto: .78, tol: .98, perdida: 1, sueltos: 0, recorte: 3 },      // .83 (6 trozos = 6 de la verdad: puntos y acento)
  'opus-cuad':    { fijo: 'cuad',    estricto: .83, tol: .98, perdida: 1, sueltos: 3, recorte: 3 },      // .88 (papel cuadriculado)
  'opus-persp':   { fijo: 'persp',   estricto: .84, tol: .98, perdida: 1, sueltos: 0, recorte: 3 }       // .89 (papel inclinado sobre la mesa)
};
const FIJOS = path.join(__dirname, 'fixtures', 'firma-opus');

// ---------- generador de fotos ----------
const PY = String.raw`
import numpy as np, json, sys, math, os, zlib
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; W, H = 4000, 3000
SEM = int(os.environ.get('FIRMA_SEMILLA', '0'))
YS = {'mesa2': 2150}
FIJ = json.loads(os.environ.get('FIRMA_FIJ', '{}'))
PUNTOS = ('acentos', 'mesa2', 'fina', 'cafe', 'calida')       # casos con i: palo + punto de 1,2x y 1,5x el grosor
def primitivas(caso, ancho):
    ys = YS.get(caso, 1500); t = np.linspace(0, 1, 900); L = []; D = []; R = {}
    main = [(700 + 2600 * a, ys + 260 * math.sin(a * 14) + 120 * math.sin(a * 31 + 1)) for a in t]
    flor = [(900 + 1800 * a, ys + 360 + 40 * math.sin(a * 6)) for a in t]
    L.append((main, ancho)); L.append((flor, ancho))
    for p in (main[0], main[-1], flor[0], flor[-1]): D.append((p[0], p[1], ancho))
    if caso == 'mesa2':
        L.append(([(800, ys + 470), (2800, ys + 470)], ancho)); R['subrayado'] = (800, ys + 470 - ancho, 2800, ys + 470 + ancho)
    if caso in PUNTOS:
        for k, x in enumerate((1400, 2000)):
            d = ancho * (1.2 + .3 * k) if ancho >= 4 else ancho * 1.5       # con un bolígrafo de 3 px un punto de 1,2x (3,6 px de 4000) queda al nivel del grano (verificado: no se distingue de él); ahí los dos miden 1,5x
            L.append(([(x, ys + 60), (x, ys + 220)], ancho)); D.append((x, ys - 60, d))
            R['punto%d' % k] = (x - d / 2 - 3, ys - 60 - d / 2 - 3, x + d / 2 + 3, ys - 60 + d / 2 + 3)
    if caso == 'acentos':
        L.append(([(2650, ys - 70), (2700, ys - 105)], 3)); R['acento'] = (2645, ys - 110, 2705, ys - 65)       # acento agudo fino, 50 px de largo
    return ys, L, D, R
def colocar(caso, ys, L, D, R):                    # semilla 0 = colocación de referencia; las demás cambian tamaño y posición
    rg = np.random.default_rng(SEM * 7919 + zlib.crc32(caso.encode()) % 1000 + 3)
    s, dx, dy = 1.0, 0.0, 0.0
    if SEM: s = rg.uniform(.8, 1.15); dx = rg.uniform(-320, 320); dy = rg.uniform(-260, 260)
    P = lambda x, y: (2000 + s * (x - 2000), ys + s * (y - ys))
    pts = [p for l, w in L for p in l] + [(x, y) for x, y, d in D]
    xs = [P(*p)[0] for p in pts]; yv = [P(*p)[1] for p in pts]
    cl = lambda v, a, b: max(a, min(b, v))
    if caso == 'borde': dx = 4000 + (rg.uniform(120, 450) if SEM else 250) - max(xs)      # la firma se sale por la derecha
    else: dx = cl(dx, 330 - min(xs), 3660 - max(xs))
    dy = cl(dy, 260 - min(yv), 2780 - max(yv))
    T = lambda x, y: (P(x, y)[0] + dx, P(x, y)[1] + dy)
    L2 = [([T(*p) for p in l], w) for l, w in L]; D2 = [(*T(x, y), d) for x, y, d in D]
    R2 = {k: (*T(b[0], b[1]), *T(b[2], b[3])) for k, b in R.items()}
    return L2, D2, R2
def dibujar(caso, ancho):
    ys, L, D, R = primitivas(caso, ancho); L, D, R = colocar(caso, ys, L, D, R)
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for pts, w in L: d.line(pts, fill=255, width=w, joint='curve')
    for x, y, dd in D: d.ellipse((x - dd / 2, y - dd / 2, x + dd / 2, y + dd / 2), fill=255)
    return m, R
def foto(caso, par):
    ancho, papel, tinta, ruido, mesa, luz, sombra, exif = par[:8]; calidad = par[8] if len(par) > 8 else 78; esc = par[9] if len(par) > 9 else 1
    m, rasgos = dibujar(caso, ancho)
    rng = np.random.default_rng(SEM * 977 + zlib.crc32(caso.encode()) % 1000 + 7)
    img = np.empty((H, W, 3), np.float32); img[:] = papel
    def veta(x0, y0, x1, y1, base, vena, marcas=None):
        img[y0:y1, x0:x1] = base
        n = marcas or int((x1 - x0) * (y1 - y0) / 240 * .5)
        xs = rng.integers(x0, max(x0 + 1, x1 - 40), n); ys = rng.integers(y0, max(y0 + 1, y1 - 3), n)
        for x, y in zip(xs, ys): img[y:y + 3, x:x + 40] = vena
    if mesa == 'dos':   # mesa a la vista por arriba y por la derecha (5 % y 7 %)
        veta(0, 0, W, int(H * .05), (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14)); veta(W - int(W * .07), 0, W, H, (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14))
    if mesa == 'opus':   # receta de Opus: mesa arriba (7 %) y a la izquierda (5 %), 60 vetas de 40x3 px en cada franja
        veta(0, 0, W, int(H * .07), (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14), 60); veta(0, 0, int(W * .05), H, (0x5a, 0x3b, 0x22), (0x3d, 0x26, 0x14), 60)
    if mesa == 'oscura':   # banda oscura por abajo y por la izquierda (6 %)
        veta(0, H - int(H * .06), W, H, (34, 29, 27), (14, 11, 9)); veta(0, 0, int(W * .06), H, (34, 29, 27), (14, 11, 9))
    if caso == 'rayado':   # papel de cuaderno: líneas azules cada 96 px (fase según la semilla) y margen rojo
        a = .75; azul = np.array((120, 150, 215), np.float32); rojo = np.array((200, 70, 70), np.float32)
        for y in range(130 + (SEM * 37) % 90, H - 20, 96): img[y:y + 3, :] = img[y:y + 3, :] * (1 - a) + azul * a
        x = 480 + (SEM * 53) % 120; img[:, x:x + 5] = img[:, x:x + 5] * (1 - a) + rojo * a
    if caso == 'cafe':     # cerco de café que cruza la firma
        mm = np.asarray(m); ys_, xs_ = np.nonzero(mm[::8, ::8]); cx = xs_.mean() * 8 + rng.integers(-150, 150); cy = ys_.mean() * 8 + rng.integers(-100, 100)
        anillo = Image.new('L', (W, H), 0); ImageDraw.Draw(anillo).ellipse((cx - 560, cy - 530, cx + 560, cy + 530), outline=255, width=46)
        r = (np.asarray(anillo.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255 * .55)[..., None]
        img = img * (1 - r) + np.array((110, 75, 40), np.float32) * r
    mm = np.asarray(m.filter(ImageFilter.GaussianBlur(1.0)), np.float32)[..., None] / 255
    img = img * (1 - mm) + np.array(tinta, np.float32) * mm
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rad = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) / math.sqrt(2)
    if luz == 'calida':    # luz cálida muy oscura MULTIPLICADA sobre todo, tinta incluida
        img = img * ((.18 + .32 * (1 - rad ** 1.5))[..., None] * np.array((1.0, .62, .38), np.float32))
    elif luz == 'desc':    # luz descentrada: lo más claro abajo a la derecha, la mesa (arriba e izquierda) en lo más oscuro
        r2 = np.sqrt(((xx - .8 * W) / (.8 * W)) ** 2 + ((yy - .8 * H) / (.8 * H)) ** 2) / math.sqrt(2); a = (.65 * np.clip(r2, 0, 1) ** 1.5)[..., None]; img = img * (1 - a) + np.array((60, 50, 40), np.float32) * a
    elif luz:
        a = (.45 * rad ** 2)[..., None]; img = img * (1 - a) + np.array((60, 50, 40), np.float32) * a
    if sombra:
        s = (sombra * np.clip(1 - (xx + .3 * yy) / (.55 * W), 0, 1) ** 1.3)[..., None]; img = img * (1 - s)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)); img = np.asarray(im, np.float32)
    img = img + rng.normal(0, ruido, (H, W, 1)).astype(np.float32) + rng.normal(0, ruido * .3, (H, W, 3)).astype(np.float32)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    ox = oy = 0
    if esc != 1:           # foto más pequeña (la máscara y los rasgos se reducen igual)
        tam = (int(W * esc), int(H * esc)); im = im.resize(tam, Image.LANCZOS); m = m.resize(tam, Image.BOX).point(lambda v: 255 if v >= 128 else 0); rasgos = {k: tuple(v * esc for v in b) for k, b in rasgos.items()}
    if caso == 'justa':    # recorte justo a la firma: las puntas tocan el marco por los cuatro lados
        x0, y0, x1, y1 = m.getbbox(); im = im.crop((x0, y0, x1, y1)); m = m.crop((x0, y0, x1, y1)); ox, oy = x0, y0
    ex = Image.Exif()
    if exif: im = im.rotate(90, expand=True); ex[0x0112] = 6
    im.save(out + '/' + caso + '.jpg', quality=calidad, exif=ex)
    m.save(out + '/' + caso + '.mask.png'); open(out + '/' + caso + '.mask.bin', 'wb').write(m.tobytes())
    json.dump({'W': m.size[0], 'H': m.size[1], 'rasgos': {k: [b[0] - ox, b[1] - oy, b[2] - ox, b[3] - oy] for k, b in rasgos.items()}}, open(out + '/' + caso + '.json', 'w'))
# ancho, papel, tinta, ruido, mesa, luz, sombra, exif
P = {
 'mesa':    (11, (236, 233, 224), (30, 50, 160), 10, 'dos', True, .42, True),
 'mesa2':   (6, (232, 230, 222), (20, 20, 25), 14, 'oscura', True, .30, False),
 'limpia':  (10, (248, 247, 244), (25, 40, 120), 3, None, False, 0, False),
 'clara':   (6, (240, 239, 236), (150, 150, 158), 7, None, True, 0, False),
 'gris':    (10, (205, 205, 205), (40, 40, 52), 6, None, False, 0, False),
 'fina':    (3, (236, 233, 224), (60, 70, 120), 14, None, True, .35, False),
 'acentos': (6, (238, 236, 230), (30, 40, 110), 10, None, True, 0, False),
 'borde':   (10, (240, 238, 232), (25, 40, 120), 6, None, True, 0, False),
 'justa':   (8, (236, 234, 226), (30, 50, 150), 8, None, True, .25, False),
 'rayado':  (7, (244, 243, 238), (20, 35, 110), 6, None, False, 0, False),
 'cafe':    (8, (238, 235, 226), (25, 45, 130), 8, None, True, 0, False),
 'calida':  (8, (236, 233, 224), (30, 50, 150), 5, None, 'calida', 0, False),
 'mesa-opus':  (11, (244, 239, 228), (38, 52, 128), 7, 'opus', True, .42, False, 80),
 'mesa-desc': (11, (244, 239, 228), (38, 52, 128), 7, 'opus', 'desc', .42, False, 80),
 'mesa-peq': (11, (244, 239, 228), (38, 52, 128), 7, 'opus', True, .42, False, 80, .3),
 'mesa-opus6': (11, (244, 239, 228), (38, 52, 128), 7, 'opus', True, .42, True, 80)}
def fijo(caso, nombre):                # foto fija de Opus: la verdad es el PNG (blanco = tinta) en orientación visual
    g = np.array(Image.open(os.path.join(os.environ['FIRMA_FIJOS'], nombre + '.gt.png')).convert('L'))
    h, w = g.shape; ((g > 127) * 255).astype(np.uint8).tofile(os.path.join(out, caso + '.mask.bin'))
    json.dump({'W': int(w), 'H': int(h), 'rasgos': {}}, open(os.path.join(out, caso + '.json'), 'w'))
for c in sys.argv[2:]:
    if c in FIJ: fijo(c, FIJ[c])
    else: foto(c, P[c])
`;

// ---------- Electron + CDP ----------
async function arrancar(PUERTO) {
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
  return { aw: an.w, ah: an.h, leer: Math.round(t1 - t0), quitar: Math.round(t2 - t1), maxPaso: Math.round(maxMs), fallo, res: r ? { w: r.w, h: r.h, x0: r.x0, y0: r.y0, a: btoa(s), col: [r.rgba[0], r.rgba[1], r.rgba[2]] } : null };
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
function trozos(g, w, h) {                   // número de trozos (8 vecinos) de una máscara
  const vis = new Uint8Array(w * h), pila = []; let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (!g[s] || vis[s]) continue; n++; vis[s] = 1; pila.push(s);
    while (pila.length) { const p = pila.pop(), x = p % w, y = (p - x) / w; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (g[q] && !vis[q]) { vis[q] = 1; pila.push(q); } } }
  }
  return n;
}
function medir(caso, r, J) {
  const { W, H, rasgos } = J, bin = fs.readFileSync(path.join(TMP, caso + '.mask.bin')), { aw, ah } = r, T = reducir(bin, W, H, aw, ah);
  const res = new Uint8Array(aw * ah), vis = new Uint8Array(aw * ah);       // resultado a tamaño del análisis
  if (r.res) { const a = Buffer.from(r.res.a, 'base64'); for (let y = 0; y < r.res.h; y++) for (let x = 0; x < r.res.w; x++) { const X = x + r.res.x0, Y = y + r.res.y0; if (X >= 0 && Y >= 0 && X < aw && Y < ah) { const v = a[y * r.res.w + x]; if (v > 128) res[Y * aw + X] = 1; if (v >= 32) vis[Y * aw + X] = 1; } } }
  const cerca = (g, x, y, rad) => { for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < aw && Y < ah && g[Y * aw + X]) return true; } return false; };
  const t20 = new Uint8Array(aw * ah), t50 = new Uint8Array(aw * ah); let n50 = 0;
  for (let i = 0; i < T.length; i++) { if (T[i] >= 51) t20[i] = 1; if (T[i] >= 128) { t50[i] = 1; n50++; } }
  let estricto = 0;
  for (let sy = -1; sy <= 1; sy++) for (let sx = -1; sx <= 1; sx++) {          // IoU estricto: sin tolerancia, mejor desplazamiento de ±1 px
    let inter = 0, uni = 0;
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) { const a = t50[y * aw + x], X = x + sx, Y = y + sy, b = X >= 0 && Y >= 0 && X < aw && Y < ah ? res[Y * aw + X] : 0; if (a && b) inter++; if (a || b) uni++; }
    estricto = Math.max(estricto, uni ? inter / uni : 0);
  }
  let perdidos = 0, sueltos = 0, okT = 0, okR = 0, nRv = 0;
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) { if (t50[y * aw + x]) { if (cerca(res, x, y, 1)) okT++; else perdidos++; } if (res[y * aw + x]) { nRv++; if (cerca(t50, x, y, 1)) okR++; } if (vis[y * aw + x] && !cerca(t20, x, y, 2)) sueltos++; }
  const inter = (okT + okR) / 2, tolerante = (n50 + nRv - inter) ? inter / (n50 + nRv - inter) : 0;
  // recorte esperado: caja de la verdad (cobertura ≥ 10 %) + 6 px (el recorte puede salirse de la foto: el margen es transparente)
  let bx0 = aw, by0 = ah, bx1 = -1, by1 = -1; for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) if (T[y * aw + x] >= 26) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const e = { x0: bx0 - 6, y0: by0 - 6, w: bx1 - bx0 + 13, h: by1 - by0 + 13 };
  const rec = r.res ? Math.max(Math.abs(r.res.x0 - e.x0), Math.abs(r.res.y0 - e.y0), Math.abs(r.res.w - e.w), Math.abs(r.res.h - e.h)) : 999;
  const ra = {}, k = aw / W;        // rasgos finos: % de la verdad (cobertura ≥ 20 %) de la caja del rasgo con algún píxel del resultado a ≤ 1 px
  for (const [nom, b] of Object.entries(rasgos)) {
    let n = 0, p = 0; for (let y = Math.max(0, Math.floor(b[1] * k) - 2); y <= Math.min(ah - 1, Math.ceil(b[3] * k) + 2); y++) for (let x = Math.max(0, Math.floor(b[0] * k) - 2); x <= Math.min(aw - 1, Math.ceil(b[2] * k) + 2); x++) if (t20[y * aw + x]) { n++; if (!cerca(res, x, y, 1)) p++; }
    ra[nom] = n ? 1 - p / n : 0;
  }
  return { estricto, tolerante, perdida: n50 ? perdidos / n50 * 100 : 100, sueltos, recorte: rec, rasgos: ra, trozosR: trozos(res, aw, ah), trozosT: trozos(t20, aw, ah), tam: r.res ? `${r.res.w}×${r.res.h} (esperado ${e.w}×${e.h})` : '—' };
}

(async () => {
  const pedidos = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASOS), semillas = (process.env.FIRMA_SEMILLAS || process.env.FIRMA_SEMILLA || '0').split(',').map(s => s.trim());
  fs.writeFileSync(path.join(TMP, 'gen.py'), PY);
  const app = await arrancar(await puertoLibre()); const filas = []; let fallos = 0;
  try {
    for (let i = 0; i < 100; i++) { try { if (await app.ev(`typeof firmaImgCargar === 'function' && document.readyState === 'complete'`)) break; } catch {} await sleep(300); }
    for (const sem of semillas) {
      const t = Date.now(); const g = spawnSync('python', ['-I', path.join(TMP, 'gen.py'), TMP, ...pedidos], { stdio: 'inherit', env: { ...process.env, FIRMA_SEMILLA: sem, FIRMA_FIJOS: FIJOS, FIRMA_FIJ: JSON.stringify(Object.fromEntries(Object.entries(CASOS).filter(([, v]) => v.fijo).map(([k, v]) => [k, v.fijo]))) } }); if (g.status) throw new Error('el generador falló');
      console.log(`semilla ${sem}: fotos generadas en ${((Date.now() - t) / 1000).toFixed(0)} s`);
      for (const caso of pedidos) {
        if (CASOS[caso].fijo && sem !== semillas[0]) continue;          // las fotos fijas no cambian con la semilla
        const c = CASOS[caso], b64 = fs.readFileSync(CASOS[caso].fijo ? path.join(FIJOS, CASOS[caso].fijo + '.jpg') : path.join(TMP, caso + '.jpg')).toString('base64'), J = JSON.parse(fs.readFileSync(path.join(TMP, caso + '.json'), 'utf8'));
        const r = await app.ev(`${EN_PAGINA}(${JSON.stringify(b64)})`), m = medir(caso, r, J), mal = [];
        const pasos = [r.maxPaso]; for (let k = 0; k < 2; k++) pasos.push((await app.ev(`${EN_PAGINA}(${JSON.stringify(b64)})`)).maxPaso); r.maxPaso = pasos.sort((x, y) => x - y)[1];      // tiempo: mediana de 3 ejecuciones
        if (process.env.FIRMA_VOLCAR && r.res) { const A = Buffer.from(r.res.a, 'base64'); fs.writeFileSync(path.join(process.env.FIRMA_VOLCAR, `${caso}-${sem}.pgm`), Buffer.concat([Buffer.from(`P5\n# x0=${r.res.x0} y0=${r.res.y0}\n${r.res.w} ${r.res.h}\n255\n`), A])); }
        if (m.estricto < c.estricto) mal.push(`IoU estricto ${m.estricto.toFixed(2)} < ${c.estricto}`);
        const [cmin, cmax] = c.comp || [-1, 2], dc = m.trozosR - m.trozosT;
        if (dc < cmin || dc > cmax) mal.push(`${m.trozosR} trozos frente a ${m.trozosT} de la verdad`);
        if (c.perdida !== undefined && m.perdida > c.perdida) mal.push(`pierde ${m.perdida.toFixed(1)} % > ${c.perdida} %`);
        if (c.sueltos !== undefined && m.sueltos > c.sueltos) mal.push(`${m.sueltos} sueltos > ${c.sueltos}`);
        if (c.recorte !== undefined && m.recorte > c.recorte) mal.push(`recorte ±${m.recorte} > ${c.recorte}`);
        if (c.subrayado && !(m.rasgos.subrayado >= .9)) mal.push(`subrayado ${(m.rasgos.subrayado * 100).toFixed(0)} % < 90 %`);
        if (c.rasgos) for (const [k, v] of Object.entries(m.rasgos)) if (v < .6) mal.push(`${k} ${(v * 100).toFixed(0)} % < 60 %`);
        if (c.tol && m.tolerante < c.tol) mal.push(`IoU ${m.tolerante.toFixed(3)} < ${c.tol}`);
        if (c.azul && !(r.res && r.res.col[2] > r.res.col[0] + 40)) mal.push('la tinta no sale azul: ' + (r.res ? r.res.col.join(',') : 'sin resultado'));
        if (r.fallo) mal.push('barrido: ' + r.fallo);
        if (r.maxPaso > 200) mal.push(`paso del control ${r.maxPaso} ms (mediana de 3) > 200 ms`);
        if (mal.length) fallos++;
        filas.push({ sem, caso, ok: !mal.length, estricto: m.estricto.toFixed(2), min: c.estricto, tol: m.tolerante.toFixed(3), comp: `${m.trozosR}/${m.trozosT}`, perdida: m.perdida.toFixed(1) + ' %', sueltos: m.sueltos, recorte: m.recorte, rasgos: Object.entries(m.rasgos).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' '), ms: `${r.leer}+${r.quitar} (máx ${r.maxPaso})`, crop: m.tam, mal: mal.join('; ') });
      }
    }
  } finally { app.kill(); fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log('\nsem caso      resultado  IoU estr. (mín)  tol.   trozos  pierde   sueltos  recorte  rasgos                         ms (leer+quitar)       recorte obtenido');
  for (const f of filas) console.log(`${String(f.sem).padEnd(3)} ${f.caso.padEnd(9)} ${(f.ok ? 'PASA' : 'FALLA').padEnd(9)} ${f.estricto} (${f.min})`.padEnd(46) + `${f.tol}  ${f.comp.padEnd(7)} ${f.perdida.padEnd(8)} ${String(f.sueltos).padEnd(8)} ±${String(f.recorte).padEnd(6)} ${f.rasgos.padEnd(30)} ${f.ms.padEnd(22)} ${f.crop}${f.mal ? '\n          → ' + f.mal : ''}`);
  console.log(`\n${filas.length - fallos} de ${filas.length} pruebas pasan (${pedidos.length} casos × ${semillas.length} semillas)`);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} process.exit(2); });
