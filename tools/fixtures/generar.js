'use strict';
// Equipo de pruebas común (PLAN-1.6.md): genera PDF y archivos de prueba SINTÉTICOS con pdf-lib (no usa archivos de nadie). No se empaqueta con la app.
// Uso: node tools/fixtures/generar.js <carpeta de salida>     (p. ej. node tools/fixtures/generar.js C:\temp\fixtures)
// Hace falta Node 18+. Las imágenes JPEG/WEBP (escaneado.pdf, fotos/) usan Python con Pillow si está instalado; sin él se omiten y se avisa.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { Worker } = require('worker_threads'), { spawnSync } = require('child_process');
const RAIZ = path.join(__dirname, '..', '..');
const PL = require(path.join(RAIZ, 'lib', 'pdf-lib.min.js'));
const fontkit = require(path.join(RAIZ, 'lib', 'fontkit.umd.min.js'));
const { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFString, PDFHexString, PDFArray } = PL;
const out = path.resolve(process.argv[2] || path.join(process.cwd(), 'fixtures'));
fs.mkdirSync(path.join(out, 'fotos'), { recursive: true });
const A4 = [595.28, 841.89], CARTA = [612, 792];
const guardar = (n, d) => { fs.writeFileSync(path.join(out, n), d); console.log('  ' + n + '  ' + (d.length / 1024).toFixed(0) + ' KB'); };

// ---------- piezas ----------
async function nuevo() { const d = await PDFDocument.create(); d.registerFontkit(fontkit); return d; }
const LOREM = ['El zorro marrón salta sobre el perro perezoso.', 'La rápida liebre cruza el campo antes del amanecer.', 'Un texto de prueba con acentos: canción, año, pingüino.', 'Los números 1234567890 también cuentan para las búsquedas.'];
async function paginaTexto(d, f, fb, k, opts = {}) {
  const p = d.addPage(opts.tam || A4), { width: W, height: H } = p.getSize();
  p.drawText(opts.titulo || `Capítulo ${k}: tema de la página ${k}`, { x: 56, y: H - 80, size: 22, font: fb });
  p.drawText('Subtítulo de la sección', { x: 56, y: H - 112, size: 15, font: fb, color: rgb(.2, .2, .4) });
  let y = H - 145;
  for (const l of (opts.lineas || LOREM)) { p.drawText(l, { x: 56, y, size: 11, font: f }); y -= 17; }
  y -= 8;
  for (const it of ['Primer punto de la lista', 'Segundo punto de la lista', 'Tercer punto de la lista']) { p.drawText('•', { x: 62, y, size: 11, font: f }); p.drawText(it, { x: 78, y, size: 11, font: f }); y -= 16; }
  y -= 14;
  const cols = [56, 190, 330], filas = [['Nombre', 'Cantidad', 'Precio'], ['Tornillo', '120', '0,05'], ['Tuerca', '80', '0,03'], ['Arandela', '200', '0,01']];
  filas.forEach((fi, r) => { fi.forEach((c, j) => p.drawText(c, { x: cols[j] + 4, y: y - 14 - r * 20, size: 10, font: r ? f : fb })); });
  for (let r = 0; r <= filas.length; r++) p.drawLine({ start: { x: 56, y: y - r * 20 }, end: { x: 460, y: y - r * 20 }, thickness: .6 });
  for (const x of [...cols, 460]) p.drawLine({ start: { x, y }, end: { x, y: y - filas.length * 20 }, thickness: .6 });
  p.drawText(`Página ${k}`, { x: W / 2 - 22, y: 30, size: 10, font: f });
  return p;
}
async function simple(n, opts = {}) {
  const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
  for (let k = 1; k <= n; k++) await paginaTexto(d, f, fb, k, opts.pag ? opts.pag(k) : {});
  return { d, f, fb };
}
function qpdf(args, files, outs) {
  return new Promise(res => {
    const w = new Worker(path.join(RAIZ, 'qpdf-worker.js'), { workerData: { args, files, outs } });
    w.once('message', res); w.once('error', e => res({ code: -1, log: String(e), out: {} }));
  });
}
function py(codigo, args) {                                   // Python con Pillow, solo para JPEG/WEBP
  const r = spawnSync('python', ['-c', codigo, ...args], { encoding: 'utf8' });
  return r.status === 0;
}
// zip sin comprimir (suficiente para .docx y .xlsx de prueba)
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(arch) {
  const locales = [], centrales = []; let pos = 0;
  for (const [n, txt] of Object.entries(arch)) {
    const nb = Buffer.from(n), d = Buffer.from(txt), c = crc32(d), h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nb.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt32LE(c, 16); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(nb.length, 28); e.writeUInt32LE(pos, 42);
    locales.push(h, nb, d); centrales.push(e, nb); pos += 30 + nb.length + d.length;
  }
  const cd = Buffer.concat(centrales), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(Object.keys(arch).length, 8); fin.writeUInt16LE(Object.keys(arch).length, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...locales, cd, fin]);
}

(async () => {
  console.log('Generando en ' + out);
  // texto.pdf
  { const { d } = await simple(10); d.setTitle('Texto de prueba'); guardar('texto.pdf', await d.save()); }

  // grande.pdf: 300 páginas
  { const { d } = await simple(300); guardar('grande.pdf', await d.save()); }

  // mixto.pdf: A4 + Carta + apaisada
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
    await paginaTexto(d, f, fb, 1); await paginaTexto(d, f, fb, 2, { tam: CARTA }); await paginaTexto(d, f, fb, 3, { tam: [A4[1], A4[0]] }); guardar('mixto.pdf', await d.save()); }

  // girado.pdf: /Rotate 90 y 270 con CropBox desplazado
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
    for (const [k, r] of [[1, 0], [2, 90], [3, 270], [4, 180]]) { const p = await paginaTexto(d, f, fb, k); p.setCropBox(40, 60, A4[0] - 90, A4[1] - 140); p.setRotation(degrees(r)); }
    guardar('girado.pdf', await d.save()); }

  // unicode.pdf
  { const d = await nuevo(), f = await d.embedFont(fs.readFileSync(path.join(RAIZ, 'lib', 'fonts', 'NotoSans-Regular.ttf')), { subset: true }), p = d.addPage(A4);
    ['Ñandú, ç, ü, ¿Qué tal? ¡Hola!', 'Ελληνικά: Καλημέρα κόσμε', 'Русский: Привет, мир', 'Mezcla: año 2026 — «comillas» € £'].forEach((l, i) => p.drawText(l, { x: 56, y: 760 - i * 28, size: 16, font: f }));
    guardar('unicode.pdf', await d.save()); }

  // form.pdf: texto, casilla, lista y radio (2 páginas)
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), form = d.getForm();
    for (let pg = 1; pg <= 2; pg++) {
      const p = d.addPage(A4); p.drawText('Formulario de prueba, página ' + pg, { x: 56, y: 780, size: 16, font: f });
      p.drawText('Nombre:', { x: 56, y: 740, size: 11, font: f }); form.createTextField('nombre' + pg).addToPage(p, { x: 120, y: 732, width: 200, height: 20 });
      p.drawText('Acepto:', { x: 56, y: 700, size: 11, font: f }); form.createCheckBox('acepto' + pg).addToPage(p, { x: 120, y: 696, width: 16, height: 16 });
      p.drawText('País:', { x: 56, y: 660, size: 11, font: f }); const dd = form.createDropdown('pais' + pg); dd.addOptions(['España', 'México', 'Chile']); dd.addToPage(p, { x: 120, y: 652, width: 150, height: 20 });
      const rg = form.createRadioGroup('tipo' + pg); rg.addOptionToPage('a', p, { x: 120, y: 612, width: 16, height: 16 }); rg.addOptionToPage('b', p, { x: 180, y: 612, width: 16, height: 16 });
    }
    guardar('form.pdf', await d.save()); }

  // js.pdf
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage(A4); p.drawText('PDF con JavaScript', { x: 56, y: 780, size: 16, font: f });
    const js = d.context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert("hola");') }); d.catalog.set(PDFName.of('OpenAction'), js);
    guardar('js.pdf', await d.save()); }

  // marcadores.pdf: 12 páginas, 3 marcadores de primer nivel (págs. 1, 5 y 9) con hijos, y enlaces internos entre páginas
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
    for (let k = 1; k <= 12; k++) await paginaTexto(d, f, fb, k, { titulo: `Parte ${Math.ceil(k / 4)}, página ${k}` });
    const ps = d.getPages(), ctx = d.context;
    const mk = (titulo, i) => ctx.obj({ Title: PDFHexString.fromText(titulo), Dest: [ps[i].ref, 'Fit'] });
    const marcas = [['Introducción', 0, [['Contexto', 1]]], ['Capítulo uno', 4, [['Sección 1.1', 5], ['Sección 1.2', 6]]], ['Capítulo dos', 8, []]];
    const raiz = ctx.nextRef(); const refs = marcas.map(() => ctx.nextRef());
    marcas.forEach(([t, i, hijos], k) => {
      const o = ctx.obj({ Title: PDFHexString.fromText(t), Parent: raiz, Dest: [ps[i].ref, 'Fit'] });
      if (k > 0) o.set(PDFName.of('Prev'), refs[k - 1]); if (k < marcas.length - 1) o.set(PDFName.of('Next'), refs[k + 1]);
      if (hijos.length) { const hr = hijos.map(() => ctx.nextRef()); hijos.forEach(([ht, hi], j) => { const h = ctx.obj({ Title: PDFHexString.fromText(ht), Parent: refs[k], Dest: [ps[hi].ref, 'Fit'] }); if (j) h.set(PDFName.of('Prev'), hr[j - 1]); if (j < hijos.length - 1) h.set(PDFName.of('Next'), hr[j + 1]); ctx.assign(hr[j], h); });
        o.set(PDFName.of('First'), hr[0]); o.set(PDFName.of('Last'), hr[hr.length - 1]); o.set(PDFName.of('Count'), ctx.obj(hijos.length)); }
      ctx.assign(refs[k], o);
    });
    ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[2], Count: 3 })); d.catalog.set(PDFName.of('Outlines'), raiz);
    // enlaces: la página k lleva un enlace «ir a la página k+1» (la 4 apunta fuera de su parte, a la 5)
    ps.forEach((p, k) => { if (k + 1 >= ps.length) return; const a = ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [56, 90, 300, 110], Border: [0, 0, 0], Dest: [ps[k + 1].ref, 'Fit'] }); p.node.set(PDFName.of('Annots'), ctx.obj([ctx.register(a)])); p.drawText('Ir a la página siguiente', { x: 58, y: 95, size: 10, font: f, color: rgb(0, 0, 1) }); });
    guardar('marcadores.pdf', await d.save()); }

  // destinos.pdf: 6 páginas; marcadores y enlaces con destinos explícitos y con NOMBRE (diccionario /Dests y árbol /Names con Kids), /OpenAction a la página 6
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
    for (let k = 1; k <= 6; k++) await paginaTexto(d, f, fb, k, { titulo: `Destinos, página ${k}` });
    const ps = d.getPages(), ctx = d.context, N = PDFName.of, dest = i => ctx.obj([ps[i].ref, 'Fit']);
    ctx.assign; d.catalog.set(N('Dests'), ctx.obj({ d2: dest(1), d4: dest(3) }));
    const hoja1 = ctx.register(ctx.obj({ Names: [PDFString.of('n3'), ctx.obj({ D: dest(2) }), PDFString.of('n5'), dest(4)], Limits: [PDFString.of('n3'), PDFString.of('n5')] }));
    const hoja2 = ctx.register(ctx.obj({ Names: [PDFString.of('n6'), ctx.obj({ D: dest(5) })], Limits: [PDFString.of('n6'), PDFString.of('n6')] }));
    d.catalog.set(N('Names'), ctx.obj({ Dests: { Kids: [hoja1, hoja2] } }));
    const items = [['Explícito a la 2', { Dest: dest(1) }], ['Nombrado d2 (diccionario)', { Dest: PDFString.of('d2') }], ['Nombrado n3 (árbol)', { Dest: PDFHexString.fromText('n3') }],
      ['Nombrado n5 vía acción', { A: { S: 'GoTo', D: PDFString.of('n5') } }], ['Nombrado n6 (segunda hoja)', { Dest: PDFString.of('n6') }], ['Nombrado d4 como nombre', { Dest: N('d4') }]];
    const raiz = ctx.nextRef(), refs = items.map(() => ctx.nextRef());
    items.forEach(([t, o], k) => { const it = ctx.obj({ Title: PDFHexString.fromText(t), Parent: raiz, ...o }); if (k) it.set(N('Prev'), refs[k - 1]); if (k < items.length - 1) it.set(N('Next'), refs[k + 1]); ctx.assign(refs[k], it); });
    ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[items.length - 1], Count: items.length })); d.catalog.set(N('Outlines'), raiz);
    // enlaces con destino nombrado: la página 1 -> n3 (3.ª) y d2 (2.ª, por acción)
    ps[0].node.set(N('Annots'), ctx.obj([ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [56, 90, 300, 110], Border: [0, 0, 0], Dest: PDFString.of('n3') })),
      ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [56, 120, 300, 140], Border: [0, 0, 0], A: { S: 'GoTo', D: PDFString.of('d2') } }))]));
    d.catalog.set(N('OpenAction'), dest(5));
    guardar('destinos.pdf', await d.save()); }

  // anotado.pdf: nota, resaltado, enlace y texto libre
  { const { d } = await simple(2), ps = d.getPages(), ctx = d.context;
    const an = [
      { Type: 'Annot', Subtype: 'Text', Rect: [300, 700, 320, 720], Contents: PDFHexString.fromText('Una nota'), Name: 'Note' },
      { Type: 'Annot', Subtype: 'Highlight', Rect: [56, 690, 300, 705], QuadPoints: [56, 705, 300, 705, 56, 690, 300, 690], C: [1, 1, 0] },
      { Type: 'Annot', Subtype: 'Link', Rect: [56, 600, 200, 620], Border: [0, 0, 0], A: { S: 'URI', URI: PDFString.of('https://example.com') } },
      { Type: 'Annot', Subtype: 'FreeText', Rect: [56, 500, 260, 540], Contents: PDFHexString.fromText('Texto libre'), DA: PDFString.of('/Helv 12 Tf 0 g') }
    ];
    ps[0].node.set(PDFName.of('Annots'), ctx.obj(an.map(a => ctx.register(ctx.obj(a)))));
    guardar('anotado.pdf', await d.save()); }

  // v1.pdf / v2.pdf: palabra cambiada, párrafo añadido, página borrada y página movida
  { const base = k => ({ titulo: `Informe, sección ${k}`, lineas: [`Este es el contenido único de la sección ${k}.`, 'Texto común que no cambia entre versiones.', `Identificador de sección: S-${k}-${k * 7}.`] });
    const mk = async (ks, cambia) => { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
      for (const k of ks) { const o = base(k); if (cambia && k === 2) o.lineas[0] = 'Este es el contenido único de la sección 2 revisado.'; if (cambia && k === 3) o.lineas.push('Párrafo nuevo que solo existe en la segunda versión del documento.'); await paginaTexto(d, f, fb, k, o); } return d.save(); };
    guardar('v1.pdf', await mk([1, 2, 3, 4, 5, 6])); guardar('v2.pdf', await mk([1, 2, 3, 6, 4], true)); }

  // cropA.pdf / cropB.pdf (T8): mismo contenido, pero la segunda tiene el CropBox desplazado 30 pt; superpuestos no deben dar diferencias
  for (const [n, cx] of [['cropA.pdf', 0], ['cropB.pdf', 30]]) {
    const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([600, 800]);
    p.drawText('Contrato de ejemplo', { x: 80, y: 700, size: 22, font: f }); p.drawText('Este texto es igual en las dos versiones.', { x: 80, y: 660, size: 12, font: f });
    p.drawRectangle({ x: 80, y: 500, width: 200, height: 100, borderColor: rgb(0, 0, 0), borderWidth: 2 });
    p.setCropBox(cx, 0, 570, 800);
    guardar(n, await d.save());
  }
  // comp100a.pdf / comp100b.pdf (T8): 100 páginas con ~100 palabras cada una; en la segunda cambian 5 palabras sueltas, se borra la 40 y se añade una al final
  { const palabras = (i, extra) => Array.from({ length: 8 }, (_, l) => `Línea ${l + 1} de la página ${i}: ` + Array.from({ length: 10 }, (_, k) => 'palabra' + ((i * 7919 + l * 131 + k * 31) % 997)).join(' ') + (extra && l === 3 ? ' ' + extra : ''));
    const mk = async (ks, cambios) => { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica);
      for (const k of ks) { const p = d.addPage(A4); palabras(k, cambios && cambios[k]).forEach((t, l) => p.drawText(t, { x: 40, y: 790 - l * 20, size: 7.5, font: f })); } return d.save(); };
    const todas = Array.from({ length: 100 }, (_, i) => i + 1);
    guardar('comp100a.pdf', await mk(todas));
    guardar('comp100b.pdf', await mk([...todas.filter(k => k !== 40), 101], { 10: 'CAMBIO10', 25: 'CAMBIO25', 50: 'CAMBIO50', 75: 'CAMBIO75', 90: 'CAMBIO90' })); }

  // md.pdf (T9): título, subtítulos, negrita/cursiva, listas, enlace, texto en dos columnas, tabla con líneas y sin líneas, imagen, encabezado y pie repetidos,
  // guion de fin de línea y un párrafo que sigue en la página siguiente
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold), fi = await d.embedFont(StandardFonts.HelveticaOblique);
    const W = A4[0], H = A4[1], TOTAL = 3;
    const marco = (p, k) => { p.drawText('Informe anual 2026 - Confidencial', { x: 56, y: H - 30, size: 9, font: f, color: rgb(.4, .4, .4) }); p.drawText(`Página ${k} de ${TOTAL}`, { x: W / 2 - 30, y: 28, size: 9, font: f, color: rgb(.4, .4, .4) }); };
    const lin = (p, x, y, partes, size = 11) => { let cx = x; for (const [t, ft] of partes) { p.drawText(t, { x: cx, y, size, font: ft }); cx += ft.widthOfTextAtSize(t, size); } return cx; };
    // PNG de 120 x 80 hecho a mano
    const png = (() => { const w = 120, h = 80, raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = x * 2; raw[o + 1] = y * 3; raw[o + 2] = 160; } }
      const ch = (t, dat) => { const b = Buffer.alloc(12 + dat.length); b.writeUInt32BE(dat.length, 0); b.write(t, 4); dat.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), dat])), 8 + dat.length); return b; };
      const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ihdr), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); })();
    // página 1
    let p = d.addPage(A4); marco(p, 1);
    p.drawText('Informe de pruebas', { x: 56, y: H - 90, size: 24, font: fb });
    p.drawText('Introducción', { x: 56, y: H - 130, size: 16, font: fb });
    const par1 = ['Este documento sirve para probar la conversión a Markdown. El texto de un pá-', 'rrafo continúa en la línea siguiente y las palabras partidas se vuelven a unir.', 'Una tercera línea cierra el primer párrafo de la página.'];
    par1.forEach((l, k) => p.drawText(l, { x: 56, y: H - 158 - k * 15, size: 11, font: f }));
    const y2 = H - 158 - 3 * 15 - 12;
    lin(p, 56, y2, [['Esto es ', f], ['negrita', fb], [' y esto es ', f], ['cursiva', fi], ['.', f]]);
    const y3 = y2 - 28; const xe = lin(p, 56, y3, [['Visita ', f]]); p.drawText('mipdf.example', { x: xe, y: y3, size: 11, font: f, color: rgb(0, 0, .8) });
    const wl = f.widthOfTextAtSize('mipdf.example', 11);
    p.node.addAnnot(d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [xe, y3 - 3, xe + wl, y3 + 11], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://mipdf.example/ayuda') } })));
    p.drawText('Apartado con lista', { x: 56, y: y3 - 40, size: 16, font: fb });
    let yl = y3 - 68;
    for (const [m, t] of [['•', 'Primer elemento con viñeta'], ['•', 'Segundo elemento con viñeta'], ['-', 'Tercero con guion'], ['1.', 'Primer paso numerado'], ['2.', 'Segundo paso numerado'], ['a)', 'Opción con letra'], ['b)', 'Otra opción con letra']]) {
      p.drawText(m, { x: 62, y: yl, size: 11, font: f }); p.drawText(t, { x: 80, y: yl, size: 11, font: f }); yl -= 16;
    }
    // página 2: dos columnas + tabla con líneas
    p = d.addPage(A4); marco(p, 2);
    p.drawText('Dos columnas', { x: 56, y: H - 80, size: 16, font: fb });
    const izq = ['La columna izquierda empieza aquí y', 'sigue durante varias líneas seguidas', 'sin mezclarse con la columna de la', 'derecha, aunque estén a la misma', 'altura en la página.', 'Termina con esta línea de cierre.'];
    const der = ['La columna derecha cuenta otra cosa', 'distinta: debe leerse después de la', 'izquierda completa y no línea a', 'línea mezclada con ella.', 'Aquí acaba el texto de la columna', 'derecha de la prueba.'];
    izq.forEach((l, k) => p.drawText(l, { x: 56, y: H - 110 - k * 15, size: 11, font: f })); der.forEach((l, k) => p.drawText(l, { x: 320, y: H - 110 - k * 15, size: 11, font: f }));
    p.drawText('Tabla con líneas', { x: 56, y: H - 250, size: 16, font: fb });
    const datos = [['Producto', 'Unidades', 'Precio'], ['Lápiz', '10', '1,20'], ['Cuaderno', '5', '3,50'], ['Goma', '8', '0,75']], x0 = 56, yt = H - 270;
    datos.forEach((fi2, r) => { fi2.forEach((c, j) => p.drawText(c, { x: x0 + 6 + j * 120, y: yt - 15 - r * 22, size: 11, font: r ? f : fb })); p.drawLine({ start: { x: x0, y: yt - r * 22 }, end: { x: x0 + 360, y: yt - r * 22 }, thickness: .7 }); });
    p.drawLine({ start: { x: x0, y: yt - 88 }, end: { x: x0 + 360, y: yt - 88 }, thickness: .7 }); for (let j = 0; j <= 3; j++) p.drawLine({ start: { x: x0 + j * 120, y: yt }, end: { x: x0 + j * 120, y: yt - 88 }, thickness: .7 });
    p.drawText('Un párrafo que empieza al final de esta página y sigue en la', { x: 56, y: 120, size: 11, font: f });
    // página 3: sigue el párrafo, tabla sin líneas e imagen
    p = d.addPage(A4); marco(p, 3);
    p.drawText('siguiente, sin punto final en medio, para comprobar que se une.', { x: 56, y: H - 80, size: 11, font: f });
    p.drawText('Tabla sin líneas', { x: 56, y: H - 130, size: 16, font: fb });
    [['Mes', 'Ventas', 'Gastos'], ['Enero', '1.200', '800'], ['Febrero', '1.450', '910'], ['Marzo', '1.100', '700']].forEach((fi2, r) => fi2.forEach((c, j) => p.drawText(c, { x: 56 + j * 110, y: H - 160 - r * 18, size: 11, font: r ? f : fb })));
    p.drawText('Imagen', { x: 56, y: H - 250, size: 16, font: fb });
    p.drawImage(await d.embedPng(png), { x: 56, y: H - 390, width: 180, height: 120 });
    p.drawText('Pie de la imagen.', { x: 56, y: H - 410, size: 11, font: f });
    d.setTitle('Prueba de Markdown');
    guardar('md.pdf', await d.save()); }

  // ancha.pdf / alta.pdf (T9): páginas extremas (14400 x 100 pt y 100 x 14400 pt) para el tamaño de diapositiva de PowerPoint (1–56 pulgadas por lado)
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([14400, 100]); p.drawText('Pagina muy ancha: un cartel de 200 pulgadas', { x: 200, y: 40, size: 24, font: f }); guardar('ancha.pdf', await d.save()); }
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([100, 14400]); p.drawText('Muy alta', { x: 10, y: 14000, size: 14, font: f }); guardar('alta.pdf', await d.save()); }

  // tabla.pdf: con líneas, sin líneas y con celdas combinadas
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold), p = d.addPage(A4);
    const datos = [['Producto', 'Unidades', 'Precio', 'Total'], ['Lápiz', '10', '1,20', '12,00'], ['Cuaderno', '5', '3,50', '17,50'], ['Goma', '8', '0,75', '6,00']];
    p.drawText('Tabla con líneas', { x: 56, y: 790, size: 13, font: fb });
    datos.forEach((fi, r) => { fi.forEach((c, j) => p.drawText(c, { x: 60 + j * 100, y: 765 - r * 22, size: 11, font: r ? f : fb })); p.drawLine({ start: { x: 56, y: 775 - r * 22 }, end: { x: 456, y: 775 - r * 22 }, thickness: .7 }); });
    for (let j = 0; j <= 4; j++) p.drawLine({ start: { x: 56 + j * 100, y: 775 }, end: { x: 56 + j * 100, y: 775 - 4 * 22 }, thickness: .7 });
    p.drawLine({ start: { x: 56, y: 775 - 4 * 22 }, end: { x: 456, y: 775 - 4 * 22 }, thickness: .7 });
    p.drawText('Tabla sin líneas', { x: 56, y: 600, size: 13, font: fb });
    datos.forEach((fi, r) => fi.forEach((c, j) => p.drawText(c, { x: 60 + j * 100, y: 575 - r * 20, size: 11, font: r ? f : fb })));
    p.drawText('Tabla con celdas combinadas', { x: 56, y: 440, size: 13, font: fb });
    p.drawRectangle({ x: 56, y: 340, width: 300, height: 80, borderWidth: .7, borderColor: rgb(0, 0, 0) }); p.drawLine({ start: { x: 56, y: 380 }, end: { x: 356, y: 380 }, thickness: .7 }); p.drawLine({ start: { x: 206, y: 340 }, end: { x: 206, y: 380 }, thickness: .7 });
    p.drawText('Encabezado combinado (2 columnas)', { x: 62, y: 395, size: 11, font: fb }); p.drawText('Izquierda', { x: 62, y: 355, size: 11, font: f }); p.drawText('Derecha', { x: 212, y: 355, size: 11, font: f });
    guardar('tabla.pdf', await d.save()); }

  // campos-sin-form.pdf: 15 campos «impresos» (líneas, recuadros y casillas) sin AcroForm
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold), p = d.addPage(A4);
    p.drawText('Solicitud (formulario impreso)', { x: 56, y: 790, size: 16, font: fb });
    const lin = ['Nombre', 'Apellidos', 'Dirección', 'Ciudad', 'Teléfono', 'Correo', 'Profesión', 'Empresa'];
    lin.forEach((t, i) => { p.drawText(t + ':', { x: 56, y: 745 - i * 32, size: 11, font: f }); p.drawLine({ start: { x: 150, y: 743 - i * 32 }, end: { x: 400, y: 743 - i * 32 }, thickness: .7 }); });
    ['Código', 'Fecha', 'Importe'].forEach((t, i) => { p.drawText(t + ':', { x: 56, y: 470 - i * 40, size: 11, font: f }); p.drawRectangle({ x: 150, y: 462 - i * 40, width: 160, height: 22, borderWidth: .7, borderColor: rgb(0, 0, 0) }); });
    ['Acepto las condiciones', 'Deseo recibir noticias', 'Soy mayor de edad', 'Soy socio'].forEach((t, i) => { p.drawRectangle({ x: 56, y: 330 - i * 28, width: 11, height: 11, borderWidth: .7, borderColor: rgb(0, 0, 0) }); p.drawText(t, { x: 76, y: 332 - i * 28, size: 11, font: f }); });
    guardar('campos-sin-form.pdf', await d.save()); }

  // danado.pdf: texto.pdf al que se le cortó el final (tabla xref y trailer) y con la xref estropeada; danado-corte.pdf: cortado al 80 % (se pierde la estructura: no se puede recuperar)
  { const b = fs.readFileSync(path.join(out, 'texto.pdf')); const x = b.lastIndexOf('xref\n');
    guardar('danado.pdf', Buffer.concat([b.subarray(0, x > 0 ? x : Math.floor(b.length * .9)), Buffer.from('startxref\n99999999\n')]));
    guardar('danado-corte.pdf', Buffer.from(b.subarray(0, Math.floor(b.length * .8)))); }

  // danado-parcial.pdf: 12 páginas con la xref rota y el contenido de las páginas 4 y 9 estropeado (qpdf reconstruye el resto)
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
    for (let k = 1; k <= 12; k++) await paginaTexto(d, f, fb, k, { titulo: `Página ${k} de un documento dañado` });
    const ctx = d.context;                              // las páginas 4 y 9 pasan a tener un flujo comprimido; luego se le estropea la cabecera zlib
    for (const k of [3, 8]) d.getPage(k).node.set(PDFName.of('Contents'), ctx.register(ctx.flateStream(Buffer.from('BT /F1 12 Tf 50 700 Td (contenido) Tj ET '.repeat(40)))));
    const b = Buffer.from(await d.save({ useObjectStreams: false })); let pos = b.length;
    for (let hechos = 0; hechos < 2 && (pos = b.lastIndexOf(Buffer.from([0x0a, 0x78, 0x9c]), pos - 1)) >= 0; hechos++) { b[pos + 1] = 0; b[pos + 2] = 0; }   // los dos últimos flujos son los nuevos
    guardar('danado-parcial.pdf', Buffer.concat([b.subarray(0, b.lastIndexOf('startxref')), Buffer.from('startxref\n99999999\n%%EOF\n')])); }

  // enblanco.pdf: una hoja en blanco a propósito y otra con texto (unirlo no debe decir que está dañado)
  { const d = await nuevo(); d.addPage([300, 300]); const p = d.addPage([300, 300]); p.drawText('hola', { x: 50, y: 150 }); guardar('enblanco.pdf', Buffer.from(await d.save())); }

  // buscar-ocultar.pdf (T7): 10 páginas, 25 coincidencias de 4 búsquedas (Juan Pérez ×8, Calle Mayor 12 ×6, ACME-77 ×6, Lucía Gómez ×5; dos de «Juan Pérez» van en mayúsculas y una partida en dos líneas)
  // y palabras parecidas que NO deben salir con «Palabra completa» (Juan Pérezoso, Juanita Pérez, Calle Mayor 123, Calle Mayor 12B, ACME-770). Datos del archivo y una nota en la página 2 con el mismo nombre.
  { const T1 = 'Juan Pérez', T2 = 'Calle Mayor 12', T3 = 'ACME-77', T4 = 'Lucía Gómez';
    const pags = [
      [`Cliente: ${T1}, con domicilio en otra ciudad.`, `Comercial asignada: ${T4}.`],
      [`El contrato lo firma ${T1} el día acordado.`, `Dirección de envío: ${T2}, planta baja.`, `Referencia interna ${T3} para el pedido.`],
      [`Esta página no menciona al cliente: sale ${T4} en copia.`, 'Parecidos que no cuentan: Juan Pérezoso, Calle Mayor 123 y ACME-770.'],
      [`Factura a nombre de ${T1}.`, `Código de proyecto ${T3} aprobado.`],
      [`Se acuerda pagar a Juan`, `Pérez el día quince.`, `Entrega en ${T2}.`],
      [`Almacén en ${T2} (no en Calle Mayor 12B).`, `Proyecto ${T3} y Juanita Pérez no son lo mismo.`],
      [`FIRMADO: ${T1.toUpperCase()}`, `Testigo: ${T4}.`],
      [`Recogida en ${T2}.`, `Pedido ${T3} listo.`, `Contacto: ${T4}.`],
      [`Cliente ${T1} confirma la entrega en ${T2}.`, `Cuenta del proyecto ${T3}.`],
      [`${T1.toUpperCase()} y ${T1} aparecen aquí.`, `${T4} revisa ${T3} en ${T2}.`]
    ];
    const { d, f } = await simple(10, { pag: k => ({ titulo: `Informe ${k}`, lineas: pags[k - 1] }) });
    d.setTitle('Contrato de Juan Pérez'); d.setAuthor('Lucía Gómez'); d.setSubject('Pedido ACME-77'); d.setKeywords(['cliente', 'ACME-77']);
    const ctx = d.context, p2 = d.getPage(1);
    p2.node.set(PDFName.of('Annots'), ctx.obj([ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [400, 700, 420, 720], Contents: PDFHexString.fromText('Nota sobre Juan Pérez y ACME-77'), F: 4 }))]));
    guardar('buscar-ocultar.pdf', Buffer.from(await d.save({ useObjectStreams: false }))); }

  // patrones.pdf (T7): datos con forma conocida. Deben salir: 2 correos, 3 teléfonos, 2 DNI/NIE, 1 IBAN, 1 tarjeta, 3 fechas, 3 importes; y nada de lo que parece pero no es.
  { const { d } = await simple(1, { pag: () => ({ titulo: 'Ficha de datos', lineas: [
      'Correo: ana.lopez@ejemplo.com y soporte@empresa.es.',
      'Teléfonos: +34 612 345 678, 612345678 y 91 234 56 78.',
      'Documentos: 12345678Z y X1234567L.',
      'IBAN ES91 2100 0418 4502 0005 1332 domiciliado.',
      'Tarjeta 4111 1111 1111 1111 caduca pronto.',
      'Fechas: 15/03/2024, 2024-03-15 y 3 de marzo de 2024.',
      'Importes: 1.234,56 € y € 99,90 y 250 EUR en total.',
      'No son datos: pedido 20240315001, versión v1.2.3, fecha 32/13/2024, IBAN ES00 1234 5678 9012 3456 7890, tarjeta 4111 1111 1111 1112.'
    ] }) });
    guardar('patrones.pdf', Buffer.from(await d.save())); }

  // formfill.pdf (T7): una página con «Codigo Secreto 999» en el texto, el campo ciudad = «Madrid Centro» y una casilla marcada. Tapar solo «Secreto 999»: «Madrid Centro» y la marca deben seguir a la vista.
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([400, 300]), form = d.getForm();
    p.drawText('Codigo Secreto 999', { x: 30, y: 250, size: 16, font: f });
    const tf = form.createTextField('ciudad'); tf.setText('Madrid Centro'); tf.addToPage(p, { x: 30, y: 180, width: 220, height: 30, font: f });
    const cb = form.createCheckBox('acepto'); cb.check(); cb.addToPage(p, { x: 30, y: 120, width: 30, height: 30 });
    guardar('formfill.pdf', Buffer.from(await d.save())); }
  // formfuga.pdf (T7): «Secreto 999» en el texto de la pág. 1 y como valor de un campo de la pág. 2. Tapar la 1 NO se rechaza (un valor visible en una página conservada cuenta como texto repetido): el diálogo avisa «también aparece en la página 2 (en un campo), que no se tapa».
  { const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), form = d.getForm();
    d.addPage([400, 300]).drawText('Codigo Secreto 999', { x: 30, y: 250, size: 16, font: f });
    const p2 = d.addPage([400, 300]); p2.drawText('Segunda pagina', { x: 30, y: 250, size: 16, font: f });
    const tf = form.createTextField('codigo'); tf.setText('Secreto 999'); tf.addToPage(p2, { x: 30, y: 180, width: 220, height: 30, font: f });
    guardar('formfuga.pdf', Buffer.from(await d.save())); }
  // fuga.pdf (T7): 6 páginas; en la 3 hay un nombre en el texto, en un campo de formulario, en una nota y en un FreeText con apariencia, y un sello sin texto buscable.
  // fuga-sello6.pdf: igual, y un sello en la página 6 cuya apariencia dice el nombre (tapar la 3 debe rechazarse diciendo «página 6, en un sello»).
  for (const con6 of [false, true]) {
    const d = await nuevo(), f = await d.embedFont(StandardFonts.Helvetica), ctx = d.context;
    for (let i = 1; i <= 6; i++) d.addPage([400, 400]).drawText(`Pagina ${i}. ${i === 3 ? 'Cliente: Juan Perez firma aqui.' : 'Texto sin datos.'}`, { x: 30, y: 350, size: 12, font: f });
    const p3 = d.getPage(2), tf = d.getForm().createTextField('nombre'); tf.setText('Juan Perez'); tf.addToPage(p3, { x: 30, y: 250, width: 200, height: 30, font: f });
    const mk = (sub, rect, txt, extra = {}) => ctx.register(ctx.obj({ Type: 'Annot', Subtype: sub, Rect: rect, F: 4, AP: { N: ctx.register(ctx.flateStream(Buffer.from(`BT /F1 14 Tf 4 8 Td (${txt}) Tj ET`), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, rect[2] - rect[0], rect[3] - rect[1]], Resources: { Font: { F1: f.ref } } })) }, ...extra }));
    const an = p3.node.lookup(PDFName.of('Annots'));
    an.push(mk('FreeText', [30, 180, 250, 210], 'Juan Perez (freetext)', { Contents: PDFHexString.fromText('Juan Perez'), DA: PDFString.of('/F1 14 Tf') }));
    an.push(mk('Stamp', [30, 120, 250, 150], 'Sello Juan Perez'));
    an.push(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [300, 300, 320, 320], Contents: PDFHexString.fromText('Nota: Juan Perez'), F: 4 })));
    if (con6) d.getPage(5).node.set(PDFName.of('Annots'), ctx.obj([mk('Stamp', [30, 200, 300, 240], 'Cliente Juan Perez', { Contents: PDFHexString.fromText('sello') })]));
    guardar(con6 ? 'fuga-sello6.pdf' : 'fuga.pdf', Buffer.from(await d.save()));
  }

  // cortado.pdf: texto.pdf linealizado (la estructura va al principio) y cortado al 60 %: una descarga a medias que sí se puede recuperar en parte
  { const r = await qpdf(['--linearize', '--object-streams=disable', '--', '/in.pdf', '/out.pdf'], { 'in.pdf': new Uint8Array(fs.readFileSync(path.join(out, 'texto.pdf'))) }, ['out.pdf']);
    if (r.out['out.pdf']) { const b = Buffer.from(r.out['out.pdf']); guardar('cortado.pdf', b.subarray(0, Math.floor(b.length * .6))); } else console.log('  cortado.pdf: no se pudo (' + r.log + ')'); }

  // cifrados (con qpdf wasm): clave.pdf (AES-256, apertura «1234») y restringido.pdf (solo de propietario)
  { const b = new Uint8Array(fs.readFileSync(path.join(out, 'texto.pdf')));
    let r = await qpdf(['--encrypt', '--user-password=1234', '--owner-password=dueno1234', '--bits=256', '--', '/in.pdf', '/out.pdf'], { 'in.pdf': b }, ['out.pdf']); if (r.out['out.pdf']) guardar('clave.pdf', Buffer.from(r.out['out.pdf'])); else console.log('  clave.pdf: no se pudo (' + r.log + ')');
    r = await qpdf(['--encrypt', '--user-password=', '--owner-password=dueno1234', '--bits=256', '--print=none', '--extract=n', '--modify=none', '--', '/in.pdf', '/out.pdf'], { 'in.pdf': b }, ['out.pdf']); if (r.out['out.pdf']) guardar('restringido.pdf', Buffer.from(r.out['out.pdf'])); else console.log('  restringido.pdf: no se pudo (' + r.log + ')'); }

  // doc.docx, hoja.xlsx, pagina.html (mínimos)
  guardar('doc.docx', zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Documento de prueba</w:t></w:r></w:p><w:p><w:r><w:t>Segundo párrafo con acentos: canción.</w:t></w:r></w:p></w:body></w:document>'
  }));
  guardar('hoja.xlsx', zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Hoja1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>1234.56</v></c><c r="B1"><v>2</v></c></row></sheetData></worksheet>'
  }));
  guardar('pagina.html', Buffer.from('<!doctype html><html lang="es"><meta charset="utf-8"><title>Página</title><h1>Página de prueba</h1><p>Texto con acentos: canción.</p><table border="1"><tr><td>a</td><td>b</td></tr></table>'));

  // Word, Excel y HTML de prueba (T10): informe.docx, largo.docx, libro.xlsx, muchas.xlsx, grafico.xlsx, roto/cifrado/truncado, web/web.html…
  await require('./generar-office')(out, guardar);

  // PDF a Excel (T11): xl-*.pdf y excel-verdad.json (la verdad celda a celda)
  await require('./generar-excel')(out, guardar); await require('./generar-word')(out, guardar); await require('./generar-pdfa')(out, guardar);

  // imágenes con Pillow: escaneado.pdf (5 páginas JPEG a 300 ppp) y fotos/
  const PIL = `
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
out = sys.argv[1]
def fuente(n):
    for f in ('arial.ttf', 'DejaVuSans.ttf'):
        try: return ImageFont.truetype(f, n)
        except Exception: pass
    return ImageFont.load_default()
for k in range(1, 6):
    im = Image.new('L', (2480, 3508), 250); d = ImageDraw.Draw(im)
    d.text((300, 300), 'Documento escaneado, pagina %d' % k, fill=20, font=fuente(90))
    for i in range(18): d.text((300, 520 + i * 120), 'Linea %d de texto escaneado de prueba con palabras.' % (i + 1), fill=40, font=fuente(56))
    im.save(os.path.join(out, 'esc%d.jpg' % k), quality=95, dpi=(300, 300))
for o in (3, 6, 8):
    im = Image.new('RGB', (1200, 1600), (200, 220, 255)); d = ImageDraw.Draw(im); d.text((100, 100), 'ARRIBA (orientacion EXIF %d)' % o, fill=(0, 0, 0), font=fuente(70)); d.rectangle((50, 50, 1150, 1550), outline=(255, 0, 0), width=8); d.rectangle((60, 160, 460, 560), fill=(220, 30, 30)); d.rectangle((740, 1240, 1140, 1540), fill=(30, 60, 220))
    ex = Image.Exif(); ex[0x0112] = o; im.save(os.path.join(out, 'fotos', 'foto-exif%d.jpg' % o), exif=ex, quality=90)
im = Image.new('RGBA', (600, 400), (0, 0, 0, 0)); d = ImageDraw.Draw(im); d.ellipse((50, 50, 550, 350), fill=(255, 0, 0, 160)); im.save(os.path.join(out, 'fotos', 'alfa.png'))

# firma en papel: escaneo limpio (PNG) y foto de móvil con sombra, luz desigual, ruido y orientación EXIF 6 (el trazo es azul oscuro)
import math, random
def trazo(d, k):
    pts = []
    for t in range(0, 401):
        u = t / 400.0
        x = 60 + u * 1000 + 40 * math.sin(u * 22)
        y = 200 + 90 * math.sin(u * 9 + .5) * (1 - u * .4) + 60 * math.cos(u * 31) * u
        pts.append((x * k, y * k))
    d.line(pts, fill=(20, 40, 150), width=int(9 * k), joint='curve')
    d.line([(80 * k, 330 * k), (700 * k, 300 * k), (1000 * k, 345 * k)], fill=(20, 40, 150), width=int(5 * k), joint='curve')
    d.ellipse((540 * k, 70 * k, 556 * k, 86 * k), fill=(20, 40, 150))
k = 3
big = Image.new('RGB', (1200 * k, 420 * k), (255, 255, 255)); trazo(ImageDraw.Draw(big), k)
esc = big.resize((1200, 420), Image.LANCZOS); esc.save(os.path.join(out, 'fotos', 'firma-escaneo.png'))
foto = Image.new('RGB', (1200, 420), (236, 233, 224)); fd = ImageDraw.Draw(foto)
tmp = Image.new('RGB', (1200 * k, 420 * k), (236, 233, 224)); trazo(ImageDraw.Draw(tmp), k); foto = tmp.resize((1200, 420), Image.LANCZOS)
px = foto.load(); random.seed(7)
for y in range(420):
    for x in range(1200):
        r, g, b = px[x, y]
        luz = 0.62 + 0.38 * (x / 1200.0) - 0.18 * math.exp(-((y - 380) ** 2) / 4000.0) - (0.25 if (x > 300 and x < 520 and y > 250) else 0) * (1 - abs(x - 410) / 110.0 if abs(x - 410) < 110 else 0)
        n = random.randint(-7, 7)
        px[x, y] = (max(0, min(255, int(r * luz) + n)), max(0, min(255, int(g * luz) + n)), max(0, min(255, int(b * luz) + n)))
foto = foto.filter(ImageFilter.GaussianBlur(0.8)).rotate(90, expand=True)
ex2 = Image.Exif(); ex2[0x0112] = 6; foto.save(os.path.join(out, 'fotos', 'firma-foto.jpg'), exif=ex2, quality=88)

# firma sobre papel con la mesa a la vista (borde oscuro en dos lados), y firma con bolígrafo fino y papel con mucho grano (muchas motas con el control a la izquierda)
def trazo2(d, k, ancho, col):
    pts = [((60 + u * 1000 + 40 * math.sin(u * 22)) * k, (200 + 90 * math.sin(u * 9 + .5) * (1 - u * .4) + 60 * math.cos(u * 31) * u) * k) for u in [t / 400.0 for t in range(401)]]
    d.line(pts, fill=col, width=max(1, int(ancho * k)), joint='curve')
def foto2(nombre, mesa, ancho, grano, col, sombra=0.22):
    k = 2; W, H = 1300, 560
    im = Image.new('RGB', (W * k, H * k), (60, 42, 30) if mesa else (236, 233, 224)); d = ImageDraw.Draw(im)
    if mesa: d.rectangle((120 * k, 0, W * k, 470 * k), fill=(238, 235, 226))
    else: d.rectangle((0, 0, W * k, H * k), fill=(236, 233, 224))
    ox = 120 if mesa else 0
    t2 = Image.new('RGBA', (1200 * k, 420 * k), (0, 0, 0, 0)); trazo2(ImageDraw.Draw(t2), k, ancho, col + (255,)); im.paste(t2, ((ox + 20) * k, 30 * k), t2)
    im = im.resize((W, H), Image.LANCZOS); px = im.load(); random.seed(11)
    for y in range(H):
        for x in range(W):
            r, g, b = px[x, y]
            luz = 0.70 + 0.30 * (x / float(W)) - (sombra if (x > 400 and x < 640 and y > 300 and y < 420) else 0)
            n = random.randint(-grano, grano)
            px[x, y] = (max(0, min(255, int(r * luz) + n)), max(0, min(255, int(g * luz) + n)), max(0, min(255, int(b * luz) + n)))
    im = im.filter(ImageFilter.GaussianBlur(0.9)).rotate(90, expand=True)
    ex2 = Image.Exif(); ex2[0x0112] = 6; im.save(os.path.join(out, 'fotos', nombre), exif=ex2, quality=88)
ref = Image.new('RGB', (2400, 840), (255, 255, 255)); rt = Image.new('RGBA', (2400, 840), (0, 0, 0, 0)); trazo2(ImageDraw.Draw(rt), 2, 9, (20, 40, 150, 255)); ref.paste(rt, (0, 0), rt)
ref.resize((1200, 420), Image.LANCZOS).save(os.path.join(out, 'fotos', 'firma-ref.png'))   # lo mismo que firma-mesa, sin mesa ni sombras: referencia para medir
foto2('firma-mesa.jpg', True, 9, 7, (20, 40, 150))
# bolígrafo fino de verdad: trazo de 3 px en una foto de 4000 px de ancho con mucho grano y sombra suave (como un móvil con poca luz)
def foto3(nombre):
    W, H = 4000, 1720; k = W / 1300.0
    im = Image.new('RGB', (W, H), (236, 233, 224)); t2 = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    pts = [((60 + u * 1000 + 40 * math.sin(u * 22)) * k, (200 + 90 * math.sin(u * 9 + .5) * (1 - u * .4) + 60 * math.cos(u * 31) * u) * k) for u in [t / 600.0 for t in range(601)]]
    ImageDraw.Draw(t2).line(pts, fill=(60, 70, 120, 255), width=3, joint='curve'); im.paste(t2, (60, 60), t2)
    grad = Image.linear_gradient('L').rotate(90).resize((W, H)); grad = grad.point(lambda v: 170 + v // 3).convert('RGB')
    im = ImageChops.multiply(im, grad); im = ImageChops.multiply(im, Image.new('RGB', (W, H), (255, 255, 255)))
    ru = Image.effect_noise((W, H), 28).convert('RGB'); im = ImageChops.add(im, ru, scale=1.0, offset=-128)
    im = im.filter(ImageFilter.GaussianBlur(1.1)).rotate(90, expand=True)
    ex2 = Image.Exif(); ex2[0x0112] = 6; im.save(os.path.join(out, 'fotos', nombre), exif=ex2, quality=85)
foto3('firma-fina.jpg')
ref3 = Image.new('RGB', (4000, 1720), (255, 255, 255)); t3 = Image.new('RGBA', (4000, 1720), (0, 0, 0, 0))
k3 = 4000 / 1300.0; ImageDraw.Draw(t3).line([((60 + u * 1000 + 40 * math.sin(u * 22)) * k3, (200 + 90 * math.sin(u * 9 + .5) * (1 - u * .4) + 60 * math.cos(u * 31) * u) * k3) for u in [t / 600.0 for t in range(601)]], fill=(60, 70, 120, 255), width=3, joint='curve'); ref3.paste(t3, (60, 60), t3)
ref3.save(os.path.join(out, 'fotos', 'firma-fina-ref.png'))
try: Image.new('RGB', (800, 600), (30, 160, 90)).save(os.path.join(out, 'fotos', 'imagen.webp'))
except Exception as e: print('webp no disponible', e)
`;
  if (py(PIL, [out])) {
    const d = await nuevo();
    for (let k = 1; k <= 5; k++) { const jpg = await d.embedJpg(fs.readFileSync(path.join(out, `esc${k}.jpg`))); fs.unlinkSync(path.join(out, `esc${k}.jpg`)); const p = d.addPage([595.28, 841.89]); p.drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 }); }
    guardar('escaneado.pdf', await d.save());
  } else console.log('  (sin Python/Pillow: escaneado.pdf y fotos/ omitidos)');
  // imagenes.pdf (marcadores.pdf + un campo de formulario + páginas con fotos JPEG, CMYK y PNG con transparencia, una foto repetida) y, con --grande, escaneado-100.pdf (100 páginas)
  const PIL2 = `
import sys, os, random
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; grande = len(sys.argv) > 2
random.seed(7)
def foto(w, h):
    im = Image.linear_gradient('L').resize((w, h)).convert('RGB'); d = ImageDraw.Draw(im)
    for i in range(60):
        x0, y0 = random.randint(0, w - 2), random.randint(0, h - 2); d.ellipse((x0, y0, random.randint(x0 + 1, w), random.randint(y0 + 1, h)), outline=(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)), width=6)
    ruido = Image.effect_noise((w, h), 18).convert('RGB')
    return Image.blend(im, ruido, .25)
foto(3000, 2000).save(os.path.join(out, 'tmp-foto.jpg'), quality=92, dpi=(300, 300))
foto(1500, 1000).convert('CMYK').save(os.path.join(out, 'tmp-cmyk.jpg'), quality=90)
a = foto(2000, 1500).convert('RGBA'); m = Image.radial_gradient('L').resize((2000, 1500)); a.putalpha(m.point(lambda v: 255 - v)); a.save(os.path.join(out, 'tmp-alfa.png'))
if grande:
    for k in range(100):
        im = Image.effect_noise((2480, 3508), 12).point(lambda v: 150 + v // 3).convert('RGB'); d = ImageDraw.Draw(im)
        for i in range(20): d.text((300, 300 + i * 120), 'Pagina %d, linea %d de un escaneo de prueba con ruido' % (k + 1, i + 1), fill=(10, 10, 10))
        im.save(os.path.join(out, 'tmp-g%03d.jpg' % k), quality=85, dpi=(300, 300))
`;
  if (py(PIL2, process.argv.includes('--grande') ? [out, 'g'] : [out])) {
    const T = f => path.join(out, f), leer = f => fs.readFileSync(T(f));
    const d = await PDFDocument.load(fs.readFileSync(T('marcadores.pdf'))), f = await d.embedFont(StandardFonts.Helvetica);
    const foto = await d.embedJpg(leer('tmp-foto.jpg')), cmyk = await d.embedJpg(leer('tmp-cmyk.jpg')), alfa = await d.embedPng(leer('tmp-alfa.png'));
    const pag = (titulo, fn) => { const p = d.addPage(A4); p.drawText(titulo, { x: 56, y: 800, size: 14, font: f }); fn(p); return p; };
    pag('Foto grande, a 7 cm de ancho: sobra resolución', p => p.drawImage(foto, { x: 56, y: 500, width: 198, height: 132 }));
    pag('La misma foto repetida, a ancho de página', p => p.drawImage(foto, { x: 20, y: 300, width: 555, height: 370 }));
    pag('Foto CMYK', p => p.drawImage(cmyk, { x: 56, y: 400, width: 400, height: 267 }));
    pag('PNG con transparencia', p => p.drawImage(alfa, { x: 56, y: 300, width: 400, height: 300 }));
    const campo = d.getForm().createTextField('comentario'); campo.addToPage(d.getPages()[d.getPageCount() - 1], { x: 56, y: 200, width: 200, height: 20 }); campo.setText('Texto del campo');
    guardar('imagenes.pdf', await d.save());
    if (process.argv.includes('--grande')) {
      const g = await nuevo();
      for (let k = 0; k < 100; k++) { const im = await g.embedJpg(leer('tmp-g' + String(k).padStart(3, '0') + '.jpg')), p = g.addPage([595.28, 841.89]); p.drawImage(im, { x: 0, y: 0, width: 595.28, height: 841.89 }); }
      guardar('escaneado-100.pdf', await g.save());
    }
    for (const n of fs.readdirSync(out)) if (n.startsWith('tmp-')) fs.unlinkSync(T(n));
  }
  console.log('Listo.');
})().catch(e => { console.error('Error al generar:', e); process.exit(1); });
