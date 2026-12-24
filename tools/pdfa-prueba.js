'use strict';
// «PDF a PDF/A-2b» (T13) sin app: node tools/pdfa-prueba.js <carpeta del equipo de pruebas> [carpeta donde dejar los convertidos]
// Convierte todos los PDF de la carpeta (las páginas que hay que convertir en imagen reciben aquí una imagen de relleno) y vuelve a comprobar cada salida.
// Además, casos malos que DEBEN fallar: sobre un archivo bueno se estropea cada requisito, uno a uno.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const RAIZ = path.join(__dirname, '..');
const L = require(path.join(RAIZ, 'lib', 'pdf-lib.min.js')), fontkit = require(path.join(RAIZ, 'lib', 'fontkit.umd.min.js')), PDFA = require(path.join(RAIZ, 'pdfa.js'));
const nomPdf = s => s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const csOps = new Function('nomPdf', fs.readFileSync(path.join(RAIZ, 'contenido.js'), 'utf8') + ';return csOps')(nomPdf);
const fuente = fs.readFileSync(path.join(RAIZ, 'lib', 'fonts', 'NotoSans-Regular.ttf'));
for (const k of ['warn', 'log']) { const f = console[k]; console[k] = (...a) => { if (!/Trying to parse invalid object|Invalid object ref|Removing XFA/i.test(a.join(' '))) f(...a); }; }
const dir = process.argv[2], sal = process.argv[3]; if (!dir) { console.error('Uso: node tools/pdfa-prueba.js <carpeta del equipo de pruebas> [salida]'); process.exit(2); }
if (sal) fs.mkdirSync(sal, {recursive: true});
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.log('FALLO: ' + m); } };
const BLANCO = zlib.deflateSync(Buffer.from([255, 255, 255]));   // imagen de relleno de 1×1
const base = {csOps, fontkit, fuente};

async function convertir(bytes) {
  let op = {...base, imagenes: new Map()}, r = await PDFA.convertir(L, bytes, op), firmado = 0;
  if (r.firmas && !r.ok && !r.pendientes.length) { firmado = r.firmas; op.quitarFirmas = true; r = await PDFA.convertir(L, bytes, op); }
  for (let v = 0; v < 2 && !r.ok; v++) {
    if (r.pendientes.some(h => h.via === 'no' || !h.pag)) break;
    const d = await L.PDFDocument.load(bytes, {updateMetadata: false});
    for (const h of r.pendientes) { const prev = op.imagenes.get(h.pag), b = d.getPage(h.pag - 1).getCropBox(); op.imagenes.set(h.pag, {flate: BLANCO, ancho: 1, alto: 1, caja: {x: b.x, y: b.y, w: b.width, h: b.height}, anots: h.via === 'anot' || !!(prev && prev.anots), textos: [{s: 'texto de la página ñ €', m: [10, 0, 0, 10, 50, 50], w: 100}]}); }
    r = await PDFA.convertir(L, bytes, op);
  }
  return {...r, firmado, raster: op.imagenes.size};
}

(async () => {
  // perfil ICC: forma
  const icc = PDFA.icc(), dv = new DataView(icc.buffer);
  ok(dv.getUint32(0) === icc.length && Buffer.from(icc.subarray(36, 40)).toString() === 'acsp' && Buffer.from(icc.subarray(12, 24)).toString() === 'mntrRGB XYZ ' && icc[8] === 2 && dv.getUint32(128) === 9 && icc.length % 4 === 0, 'perfil ICC v2 sRGB bien formado (' + icc.length + ' bytes)');
  if (sal) fs.writeFileSync(path.join(sal, 'srgb.icc'), icc);

  const resumen = [], originales = new Map();
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.pdf')).sort()) {
    const bytes = fs.readFileSync(path.join(dir, f)); let r, t0 = Date.now();
    try { r = await convertir(bytes); } catch (e) { resumen.push(`${f}: no se abre o no se convierte (${e.message.slice(0, 80)})`); continue; }
    const antes = await PDFA.comprobar(L, bytes, csOps); originales.set(path.resolve(dir, f), antes.ok ? 'PASS' : 'FAIL'); ok(!antes.ok, `${f}: el original no debe pasar por PDF/A`);
    resumen.push(`${f}: ${r.ok ? 'PDF/A' : 'NO'}${r.raster ? `, ${r.raster} pág. en imagen` : ''}${r.firmado ? ', firmado' : ''}${r.ok ? '' : ' — ' + [...new Set(r.pendientes.map(h => h.regla + ': ' + h.msg))].slice(0, 3).join('; ')} (${Date.now() - t0} ms)`);
    if (r.ok) {
      const v = await PDFA.comprobar(L, r.bytes, csOps); ok(v.ok, `${f}: la salida vuelve a comprobarse bien: ${v.hallazgos.slice(0, 3).map(h => h.msg)}`);
      const d = await L.PDFDocument.load(r.bytes, {updateMetadata: false}), o = await L.PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true});
      ok(d.getPageCount() === o.getPageCount(), `${f}: mismas páginas`);
      if (f === 'pdfa-prohibido.pdf') { const t = Buffer.from(r.bytes).toString('latin1'); ok(!/app\.alert|ADJUNTO|calc\.exe|\/JavaScript|\/Launch|\/EmbeddedFile/.test(t) && /ejemplo\.invalid/.test(t) && d.getTitle() === o.getTitle() && d.getAuthor() === 'Secretaría', 'prohibido: nada de lo quitado sigue dentro; enlace web, título y autor se conservan'); }
      if (f === 'pdfa-firmado.pdf') ok(r.firmado === 1 && d.getForm().getFields().length === 3 && d.getForm().getTextField('nombre').getText() === 'Ana López', 'firmado: se pide confirmación y el formulario sigue');
      if (sal) fs.writeFileSync(path.join(sal, f), r.bytes);
    } else ok(!r.bytes, `${f}: sin PDF/A no hay archivo`);
  }
  console.log(resumen.join('\n'));

  // ---------- ronda 23 ----------
  const buenos23 = {};
  const guarda = (nombre, b) => { if (sal) fs.writeFileSync(path.join(sal, nombre), b); };
  {   // lo oculto no se ve ni queda dentro del archivo
    const {ocultos, restos} = require('./fixtures/pdfa-ocultos'), b = await ocultos(), antes = await restos(b), r = await convertir(b);
    ok(antes.length === 5 && r.ok && !r.raster, 'ocultos: el original los lleva y la copia sale sin pasar a imagen: ' + antes.length + ' ' + r.pendientes.map(h => h.msg));
    const quedan = await restos(r.bytes), d = await L.PDFDocument.load(r.bytes), campos = d.getForm().getFields().map(x => x.getName()).sort();
    ok(!quedan.length, 'ocultos: ni un dato oculto en ningún objeto: ' + quedan);
    ok(campos.join() === 'doble,visible' && d.getForm().getTextField('doble').getText() === 'Dato a la vista' && d.getPage(0).node.Annots().size() === 2, 'ocultos: quedan los campos visibles: ' + campos);
    ok(r.cambios.some(c => /ocultos .*se borró/.test(c)), 'ocultos: el informe lo cuenta: ' + r.cambios.join(' | '));
    guarda('r23-ocultos.pdf', r.bytes);
  }
  {   // una anotación en una capa apagada tampoco se ve: fuera
    const d = await L.PDFDocument.create(), cx = d.context, p = d.addPage([200, 200]);
    const g = cx.register(cx.obj({Type: 'OCG', Name: L.PDFString.of('x')})), m = cx.register(cx.obj({Type: 'OCMD', OCGs: [g]}));
    d.catalog.set(L.PDFName.of('OCProperties'), cx.obj({OCGs: [g], D: {Name: L.PDFString.of('a'), Order: [g], OFF: [g]}}));
    for (const oc of [g, m]) p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Square', Rect: [1, 1, 20, 20], F: 4, OC: oc, Contents: L.PDFString.of('CAPA-APAGADA')})));
    const r = await convertir(await d.save()); ok(r.ok && !(await L.PDFDocument.load(r.bytes)).getPage(0).node.Annots().size(), 'capa apagada (directa y por OCMD): la anotación se quita');
  }
  const nuevoDoc = async () => { const d = await L.PDFDocument.create(); d.registerFontkit(fontkit); const f = await d.embedFont(fuente, {subset: true}), p = d.addPage([400, 400]); p.drawText('Texto bueno', {x: 30, y: 300, size: 14, font: f}); return {d, f, p, cx: d.context, N: s => L.PDFName.of(s)}; };
  {   // recursos, tamaño y giro heredados del árbol de páginas
    const {d, p, N} = await nuevoDoc(), padre = d.context.lookup(p.node.get(N('Parent')));
    await d.flush(); for (const k of ['Resources', 'MediaBox']) { padre.set(N(k), p.node.get(N(k))); p.node.delete(N(k)); }
    padre.set(N('Rotate'), d.context.obj(90));
    const b = await d.save({useObjectStreams: false}), v = await PDFA.comprobar(L, b, csOps), r = await convertir(b);
    ok(v.hallazgos.some(h => /hereda/.test(h.msg) || h.regla === 'contenido'), 'heredados: el original se rechaza por ello');
    const n = r.ok && (await L.PDFDocument.load(r.bytes)).getPage(0).node;
    ok(r.ok && !r.raster && ['Resources', 'MediaBox', 'Rotate'].every(k => n.get(N(k))), 'heredados: se copian a la página: ' + r.pendientes.map(h => h.msg));
    guarda('r23-heredados.pdf', r.bytes);
  }
  {   // formulario XObject que usa la letra de la página
    const {d, cx, p, N} = await nuevoDoc(); await d.flush(); const k = p.node.Resources().lookup(N('Font')).keys()[0];
    p.node.setXObject(N('Her'), cx.register(cx.flateStream(`BT ${k} 9 Tf 10 10 Td <0001> Tj ET`, {Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100]})));
    p.node.addContentStream(cx.register(cx.flateStream('/Her Do')));
    const r = await convertir(await d.save()); ok(r.ok && !r.raster, 'formulario sin recursos propios: se le copian: ' + r.pendientes.map(h => h.msg)); guarda('r23-formulario.pdf', r.bytes);
  }
  const perfil = (cx, b, n) => cx.register(cx.flateStream(b, {N: n}));
  const conICC = async (bytesIcc, n) => { const {d, cx, p, N} = await nuevoDoc(); await d.flush(); p.node.Resources().set(N('ColorSpace'), cx.obj({CS1: ['ICCBased', perfil(cx, bytesIcc, n)]})); p.node.addContentStream(cx.register(cx.flateStream(`/CS1 cs ${Array(n).fill('.5').join(' ')} sc 10 10 50 50 re f`))); return d.save(); };
  const icc2 = PDFA.icc(), lab = Uint8Array.from(icc2); lab.set(Buffer.from('Lab '), 16);
  for (const [nombre, b, n] of [['Lab', lab, 3], ['cortado', icc2.subarray(0, 200), 3], ['sin firma', Uint8Array.from(icc2, (v, i) => i === 36 ? 0 : v), 3], ['N equivocado', icc2, 1]]) {
    const r = await convertir(await conICC(b, n)); ok(r.raster === 1, `perfil ICC ${nombre}: no se da por bueno (pasa a imagen): ${r.raster}`);
  }
  { const r = await convertir(await conICC(icc2, 3)); ok(r.ok && !r.raster, 'perfil ICC RGB bueno: pasa tal cual'); guarda('r23-icc.pdf', r.bytes); }
  {   // fuente sin /Type: se completa
    const {d, cx, N} = await nuevoDoc(); await d.flush(); for (const [, o] of cx.enumerateIndirectObjects()) if (o.get && String(o.get(N('Type'))) === '/Font') o.delete(N('Type'));
    const r = await convertir(await d.save()); ok(r.ok && !r.raster && r.cambios.some(c => /sin \/Type/.test(c)), 'fuente sin /Type: se completa: ' + r.pendientes.map(h => h.msg)); guarda('r23-sintipo.pdf', r.bytes);
  }
  const type3 = async (ancho, d1) => { const {d, cx, p, N} = await nuevoDoc(); await d.flush();
    const glifo = cx.register(cx.flateStream(`${d1} 0 0 0 ${d1 === 750 ? 750 : d1} 750 d1 0 0 700 700 re f`));
    p.node.setFontDictionary(N('T3'), cx.register(cx.obj({Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 750, 750], FontMatrix: [.001, 0, 0, .001, 0, 0], CharProcs: {cuadro: glifo}, Encoding: {Type: 'Encoding', Differences: [65, 'cuadro']}, FirstChar: 65, LastChar: 65, Widths: [ancho], Resources: {}})));
    p.node.addContentStream(cx.register(cx.flateStream('BT /T3 20 Tf 30 30 Td (A) Tj ET'))); return d.save(); };
  { const bien = await convertir(await type3(750, 750)), mal = await convertir(await type3(300, 750)); ok(bien.ok && !bien.raster && mal.raster === 1, `Type 3: ancho bueno pasa (${bien.raster}), falso no (${mal.raster}) ${bien.pendientes.map(h => h.msg)}`); guarda('r23-type3.pdf', bien.bytes); }
  for (const [nombre, contenido] of [['entero enorme', '10 10 99999999999 5 re f'], ['entero enorme en TJ', 'BT [99999999999] TJ ET'], ['espacio de color inexistente', '/Nada cs 1 sc'], ['texto sin fuente', 'BT 10 10 Td (hola) Tj ET']]) {
    const {d, cx, p} = await nuevoDoc(); p.node.addContentStream(cx.register(cx.flateStream(contenido)));
    const r = await convertir(await d.save()); ok(r.raster === 1, `${nombre}: no se da por bueno (${r.raster}, ${r.ok})`);
  }
  {   // XFA: se quita y se dice; adjuntos y scripts contados; comentarios perdidos al pasar a imagen
    const {d, cx, p, N} = await nuevoDoc(); const form = d.getForm(), t = form.createTextField('a'); t.addToPage(p, {x: 10, y: 10, width: 50, height: 20});
    form.acroForm.dict.set(N('XFA'), L.PDFString.of('<xdp/>'));
    d.catalog.set(N('Names'), cx.obj({JavaScript: {Names: [L.PDFString.of('a'), cx.register(cx.obj({S: 'JavaScript', JS: L.PDFString.of('1')})), L.PDFString.of('b'), cx.register(cx.obj({S: 'JavaScript', JS: L.PDFString.of('2')}))]}}));
    for (const n of ['u', 'd', 't']) await d.attach(new Uint8Array([1]), n + '.bin');
    p.drawRectangle({x: 200, y: 200, width: 20, height: 20, color: L.cmyk(0, 1, 0, 0)});
    p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Text', Rect: [300, 300, 320, 320], F: 4, Contents: L.PDFString.of('Revisar esto')})));
    const r = await convertir(await d.save({updateFieldAppearances: false})), c = r.cambios.join(' | ');
    ok(r.ok && /XFA/.test(c) && /2 scripts/.test(c) && /3 archivos adjuntos/.test(c) && /1 comentario/.test(c), 'informe: XFA, scripts, adjuntos y comentarios: ' + c); guarda('r23-informe.pdf', r.bytes);
  }
  for (const [nombre, contenido] of [['imagen en línea de 3 bits', 'BI /W 1 /H 1 /CS /G /BPC 3 ID a EI'], ['cadena enorme en el contenido', '/P <</x (' + 'a'.repeat(33000) + ')>> DP']]) {
    const {d, cx, p} = await nuevoDoc(); p.node.addContentStream(cx.register(cx.flateStream(contenido)));
    const r = await convertir(await d.save()); ok(r.raster === 1, `${nombre}: no se da por bueno (${r.raster}, ${r.ok})`);
  }
  {   // cajas de página fuera de los límites, y CIDToGIDMap con un nombre raro
    const {d, cx, p, N} = await nuevoDoc(); p.node.set(N('BleedBox'), cx.obj([0, 0, 20000, 20000])); const r = await convertir(await d.save());
    ok(r.ok && !(await L.PDFDocument.load(r.bytes)).getPage(0).node.get(N('BleedBox')), 'caja de imprenta enorme: se quita'); guarda('r23-caja.pdf', r.bytes);
    p.node.set(N('CropBox'), cx.obj([0, 0, 2, 2])); const m = await convertir(await d.save()); ok(!m.ok, 'recorte de 2 puntos: no se da por bueno');
    const x = await nuevoDoc(); await x.d.flush(); for (const [, o] of x.cx.enumerateIndirectObjects()) if (o.get && String(o.get(x.N('Subtype'))) === '/CIDFontType2') o.set(x.N('CIDToGIDMap'), x.N('Raro'));
    const n = await convertir(await x.d.save()); ok(n.raster === 1, `CIDToGIDMap raro: no se da por bueno (${n.raster}, ${n.ok})`);
  }
  { const d = await L.PDFDocument.create(), p = d.addPage([300, 300]); p.drawText('x', {font: await d.embedFont(L.StandardFonts.Helvetica)});
    const v = await PDFA.comprobar(L, await d.save(), csOps), m = v.hallazgos.filter(h => h.regla === 'fuentes' || h.regla === 'anchos'); ok(m.length === 1 && m[0].regla === 'fuentes', 'fuente sin incrustar: un solo mensaje: ' + m.map(h => h.msg)); }

  // ---------- casos malos que DEBEN fallar ----------
  const d0 = await L.PDFDocument.create(); d0.registerFontkit(fontkit);
  const noto = await d0.embedFont(fuente, {subset: true}), p0 = d0.addPage([400, 400]); p0.drawText('Texto bueno con letra incrustada', {x: 30, y: 300, size: 14, font: noto}); d0.setTitle('Prueba');
  const base0 = await convertir(await d0.save()); ok(base0.ok && !base0.raster, 'el documento de partida es PDF/A sin imágenes: ' + base0.pendientes.map(h => h.msg));
  const N = s => L.PDFName.of(s); let nmalo = 0; if (sal) { fs.rmSync(path.join(sal, 'malos'), {recursive: true, force: true}); fs.mkdirSync(path.join(sal, 'malos')); }
  // soloNosotros: Mi PDF es a propósito más estricto que veraPDF (Info = XMP, todo recurso nombrado existe, nada de JavaScript guardado en /Names)
  const estrictos = [];
  const roto = async (regla, nombre, fn, guardar, soloNosotros) => {
    const d = await L.PDFDocument.load(base0.bytes, {updateMetadata: false}); await fn(d, d.context, d.getPage(0));
    d.context.header = L.PDFHeader.forVersion(1, 7);
    let b = await d.save({useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false}); if (guardar) b = guardar(b);
    const v = await PDFA.comprobar(L, b, csOps);
    if (sal) { fs.writeFileSync(path.join(sal, 'malos', `${++nmalo}-${regla}.pdf`), b); if (soloNosotros) estrictos.push(`${nmalo}-${regla}.pdf`); }
    ok(!v.ok && v.hallazgos.some(h => h.regla === regla), `caso malo «${nombre}» debe fallar en ${regla}: ${v.hallazgos.map(h => h.regla + ' ' + h.msg).join('; ') || 'PASA'}`);
  };
  const conContenido = (s, res) => (d, cx, p) => { p.node.addContentStream(cx.register(cx.flateStream(s))); if (res) res(d, cx, p); };
  const xobj = (d, cx, p, dict, datos) => p.node.setXObject(N('Malo'), cx.register(cx.flateStream(datos || new Uint8Array(3), {Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', ...dict})));
  const anot = (d, cx, p, o) => p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Rect: [10, 10, 50, 30], ...o})));
  await roto('intencion', 'sin perfil de salida', d => d.catalog.delete(N('OutputIntents')));
  await roto('metadatos', 'sin XMP', d => d.catalog.delete(N('Metadata')));
  await roto('metadatos', 'título distinto en Info', d => d.setTitle('Otro'), null, true);
  await roto('acciones', 'JavaScript al abrir', (d, cx) => d.catalog.set(N('OpenAction'), cx.obj({S: 'JavaScript', JS: L.PDFString.of('app.alert(1)')})));
  await roto('acciones', 'acción Launch escondida en Next', (d, cx, p) => anot(d, cx, p, {Subtype: 'Link', F: 4, A: {S: 'GoTo', Next: {S: 'Launch'}}}));
  await roto('acciones', 'AA en la página', (d, cx, p) => p.node.set(N('AA'), cx.obj({})));
  await roto('acciones', 'JavaScript en /Names', (d, cx) => d.catalog.set(N('Names'), cx.obj({JavaScript: {Names: [L.PDFString.of('a'), {S: 'JavaScript', JS: L.PDFString.of('1')}]}})), null, true);
  await roto('adjuntos', 'archivo adjunto', d => d.attach(new Uint8Array([1, 2, 3]), 'x.bin'));
  await roto('formularios', 'NeedAppearances', (d, cx) => d.catalog.set(N('AcroForm'), cx.obj({Fields: [], NeedAppearances: true})));
  await roto('formularios', 'XFA', (d, cx) => d.catalog.set(N('AcroForm'), cx.obj({Fields: [], XFA: L.PDFString.of('x')})));
  await roto('anotaciones', 'anotación sin apariencia', (d, cx, p) => anot(d, cx, p, {Subtype: 'Square', F: 4}));
  await roto('anotaciones', 'anotación sin marca Print', (d, cx, p) => anot(d, cx, p, {Subtype: 'Link'}));
  await roto('anotaciones', 'anotación de sonido', (d, cx, p) => anot(d, cx, p, {Subtype: 'Sound', F: 4}));
  await roto('fuentes', 'Helvetica sin incrustar', async (d, cx, p) => { p.drawText('hola', {font: await d.embedFont(L.StandardFonts.Helvetica)}); await d.flush(); });
  await roto('anchos', 'anchos falseados', (d, cx) => { for (const [, o] of cx.enumerateIndirectObjects()) if (o.get && String(o.get(N('Subtype'))) === '/CIDFontType2') o.set(N('W'), cx.obj([0, 500, 100])); });
  await roto('notdef', 'carácter .notdef', (d, cx, p) => { const f = p.node.Resources().lookup(N('Font')), k = f.keys()[0]; p.node.addContentStream(cx.register(cx.flateStream(`BT ${k} 12 Tf 10 10 Td <0000> Tj ET`))); });
  await roto('color', 'CMYK en el contenido', conContenido('0 0 0 1 k 10 10 20 20 re f'));
  await roto('color', 'imagen CMYK', (d, cx, p) => { xobj(d, cx, p, {ColorSpace: 'DeviceCMYK'}, new Uint8Array(4)); conContenido('/Malo Do')(d, cx, p); });
  await roto('imagenes', 'interpolación', (d, cx, p) => { xobj(d, cx, p, {Interpolate: true}); conContenido('/Malo Do')(d, cx, p); });
  await roto('contenido', 'operador inventado', conContenido('1 2 zz'));
  await roto('contenido', 'recurso que no existe', conContenido('/NoEsta Do'), null, true);
  await roto('contenido', 'formulario que usa recursos heredados de la página', (d, cx, p) => { const f = p.node.Resources().lookup(N('Font')), k = f.keys()[0]; p.node.setXObject(N('Her'), cx.register(cx.flateStream(`BT ${k} 9 Tf <0001> Tj ET`, {Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100]}))); conContenido('/Her Do')(d, cx, p); });
  await roto('estado', 'función de transferencia', (d, cx, p) => { p.node.setExtGState(N('G9'), cx.obj({TR: 'Identity'})); conContenido('/G9 gs')(d, cx, p); });
  await roto('transparencia', 'modo de fusión inventado', (d, cx, p) => { p.node.setExtGState(N('G9'), cx.obj({BM: 'Raro'})); conContenido('/G9 gs')(d, cx, p); });
  await roto('xobjects', 'XObject PostScript', (d, cx, p) => { p.node.setXObject(N('Ps'), cx.register(cx.flateStream('x', {Type: 'XObject', Subtype: 'PS'}))); conContenido('/Ps Do')(d, cx, p); });
  await roto('filtros', 'datos LZW', (d, cx, p) => { p.node.setXObject(N('Lz'), cx.register(L.PDFRawStream.of(cx.obj({Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], Filter: ['LZWDecode', 'FlateDecode'], Length: 1}), new Uint8Array(1)))); conContenido('/Lz Do')(d, cx, p); });
  await roto('limites', 'nombre de 200 bytes', (d, cx) => d.catalog.set(N('x'.repeat(200)), cx.obj(1)));
  await roto('limites', 'página enorme', d => d.getPage(0).setSize(20000, 100));
  await roto('capas', 'capas con cambio automático', (d, cx) => d.catalog.set(N('OCProperties'), cx.obj({OCGs: [], D: {AS: []}})));
  await roto('documento', 'requisitos del documento', (d, cx) => d.catalog.set(N('Requirements'), cx.obj([{Type: 'Requirement', S: 'EnableJavaScripts'}])));
  await roto('documento', 'presentaciones alternativas', (d, cx) => d.catalog.set(N('Names'), cx.obj({AlternatePresentations: {Names: []}})));
  await roto('documento', 'pasos de presentación', (d, cx, p) => p.node.set(N('PresSteps'), cx.obj({})));
  await roto('firmas', 'permiso no admitido', (d, cx) => d.catalog.set(N('Perms'), cx.obj({Otro: {}})));
  await roto('cid', 'sin CIDToGIDMap', (d, cx) => { for (const [, o] of cx.enumerateIndirectObjects()) if (o.get && String(o.get(N('Subtype'))) === '/CIDFontType2') o.delete(N('CIDToGIDMap')); });
  // fuente TrueType sencilla (un byte por letra): bien declarada pasa; sin codificación, no
  const sencilla = codif => (d, cx, p) => {
    const b = new Uint8Array(fuente), t = PDFA.sfnt(b), W = []; for (let c = 65; c <= 67; c++) W.push(Math.round(t.ancho(t.gid('3,1', c))));
    const fd = cx.register(cx.obj({Type: 'FontDescriptor', FontName: 'NotoSans', Flags: 32, FontBBox: [-600, -300, 1500, 1100], ItalicAngle: 0, Ascent: 1069, Descent: -293, CapHeight: 714, StemV: 80, FontFile2: cx.register(cx.flateStream(b, {Length1: b.length}))}));
    p.node.setFontDictionary(N('S1'), cx.register(cx.obj({Type: 'Font', Subtype: 'TrueType', BaseFont: 'NotoSans', FirstChar: 65, LastChar: 67, Widths: W, FontDescriptor: fd, ...(codif ? {Encoding: codif} : {})})));
    p.node.addContentStream(cx.register(cx.flateStream('BT /S1 12 Tf 10 10 Td (ABC) Tj ET')));
  };
  { const d = await L.PDFDocument.load(base0.bytes, {updateMetadata: false}); sencilla('WinAnsiEncoding')(d, d.context, d.getPage(0)); d.context.header = L.PDFHeader.forVersion(1, 7);
    const b = await d.save({useObjectStreams: false}), v = await PDFA.comprobar(L, b, csOps); ok(v.ok, 'TrueType sencilla bien declarada: ' + v.hallazgos.map(h => h.msg)); if (sal) fs.writeFileSync(path.join(sal, 'truetype-sencilla.pdf'), b); }
  await roto('codificacion', 'TrueType sin codificación', sencilla(null));
  await roto('limites', 'cadena hexadecimal impar', (d, cx) => d.catalog.set(N('Raro'), L.PDFHexString.of('ABC')));
  await roto('limites', 'cadena hexadecimal impar en el contenido', (d, cx, p) => { const f = p.node.Resources().lookup(N('Font')), k = f.keys()[0]; p.node.addContentStream(cx.register(cx.flateStream(`BT ${k} 12 Tf 10 10 Td <001> Tj ET`))); });
  await roto('limites', 'número enorme', (d, cx) => d.catalog.set(N('Raro'), cx.obj(9999999999)));
  await roto('capas', 'capas con nombres repetidos', (d, cx) => d.catalog.set(N('OCProperties'), cx.obj({OCGs: [], D: {Name: L.PDFString.of('a')}, Configs: [{Name: L.PDFString.of('a')}]})));
  await roto('formularios', 'campo con acción', (d, cx) => d.catalog.set(N('AcroForm'), cx.obj({Fields: [cx.register(cx.obj({FT: 'Tx', T: L.PDFString.of('c'), A: {S: 'URI', URI: L.PDFString.of('https://ejemplo.invalid')}}))]})), null, true);
  await roto('limites', 'nombre de fuente que no es UTF-8', (d, cx) => { for (const [, o] of cx.enumerateIndirectObjects()) if (o.get && String(o.get(N('Type'))) === '/Font') o.set(N('BaseFont'), L.PDFName.of('A\u00e9B')); });
  await roto('estructura', 'sin /ID', (d, cx) => { delete cx.trailerInfo.ID; });
  await roto('estructura', 'basura tras %%EOF', () => {}, b => Buffer.concat([Buffer.from(b), Buffer.from('basura')]));
  // contraste opcional con veraPDF (no se empaqueta ni está en el repo): VERAPDF=<ruta de verapdf.bat> y una carpeta de salida. Todo en una sola llamada: arrancar Java es lento.
  if (process.env.VERAPDF && sal) {
    const lista = d => fs.readdirSync(d).filter(x => x.endsWith('.pdf')).map(x => path.join(d, x));
    const todos = [...lista(sal), ...lista(path.join(sal, 'malos'))];
    const r = require('child_process').spawnSync(`"${process.env.VERAPDF}" --flavour 2b --format text "${path.resolve(sal)}" "${path.resolve(sal, 'malos')}" "${path.resolve(dir)}"`, {shell: true, encoding: 'utf8', maxBuffer: 1 << 26});
    const veredicto = new Map([...r.stdout.matchAll(/^(PASS|FAIL) (.+?) 2b\r?$/gm)].map(m => [path.resolve(m[2]), m[1]]));
    const discrepa = todos.filter(f => veredicto.get(path.resolve(f)) !== (path.dirname(f) === path.resolve(sal) || estrictos.includes(path.basename(f)) ? 'PASS' : 'FAIL'));
    for (const [f, v] of originales) if (veredicto.get(f) && veredicto.get(f) !== v) discrepa.push(f);
    console.log(`veraPDF sobre los originales: ${[...originales.keys()].filter(f => veredicto.get(f)).length} con veredicto`);
    ok(!discrepa.length, 'veraPDF coincide en todo; discrepa en: ' + discrepa.map(f => path.basename(f) + ' (' + veredicto.get(path.resolve(f)) + ')').join(', '));
    console.log(`veraPDF: ${lista(sal).length} buenos y ${nmalo} malos contrastados, ${discrepa.length} discrepancias (${estrictos.length} casos en los que Mi PDF es más estricto a propósito)`);
  } else console.log('veraPDF: NO ejecutado (define VERAPDF=<ruta de verapdf.bat> y da una carpeta de salida)');
  console.log(`${n - mal} de ${n} comprobaciones bien`);
})().catch(e => { console.error(e); process.exit(1); });
