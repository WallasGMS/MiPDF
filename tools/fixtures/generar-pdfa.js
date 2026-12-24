'use strict';
// Equipo de pruebas de «PDF a PDF/A» (T13): cosas que la norma prohíbe. Lo llama generar.js (o: node tools/fixtures/generar-pdfa.js <carpeta>).
const fs = require('fs'), path = require('path');
const L = require(path.join(__dirname, '..', '..', 'lib', 'pdf-lib.min.js')), fontkit = require(path.join(__dirname, '..', '..', 'lib', 'fontkit.umd.min.js'));
module.exports = async function generarPdfa(out, guardar) {
  guardar('pdfa-ocultos.pdf', await require('./pdfa-ocultos').ocultos());
  const nuevo = async () => { const d = await L.PDFDocument.create(); d.registerFontkit(fontkit); return {d, f: await d.embedFont(fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'fonts', 'NotoSans-Regular.ttf')), {subset: true}), N: s => L.PDFName.of(s)}; };
  { // con letra incrustada y todo lo que hay que quitar: JavaScript, AA, adjunto, acción Launch, XMP ajeno, transparencia (se queda), título y autor
    const {d, f, N} = await nuevo(), cx = d.context, p = d.addPage([595, 842]);
    d.setTitle('Acta de la asamblea & «anexos» <2026>'); d.setAuthor('Secretaría'); d.setSubject('Prueba'); d.setKeywords(['acta', 'archivo']);
    p.drawText('Acta con cosas que PDF/A no admite.', {x: 60, y: 780, size: 16, font: f});
    p.drawRectangle({x: 60, y: 600, width: 200, height: 100, color: L.rgb(.9, .2, .1), opacity: .4});
    p.drawText('Texto sobre un rectángulo transparente', {x: 70, y: 645, size: 12, font: f});
    d.catalog.set(N('OpenAction'), cx.obj({S: 'JavaScript', JS: L.PDFString.of('app.alert("hola")')}));
    d.catalog.set(N('AA'), cx.obj({WC: {S: 'JavaScript', JS: L.PDFString.of('1')}}));
    p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Link', Rect: [60, 560, 200, 575], Border: [0, 0, 0], A: {S: 'Launch', F: L.PDFString.of('calc.exe')}})));
    p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Link', Rect: [60, 530, 200, 545], Border: [0, 0, 0], A: {S: 'URI', URI: L.PDFString.of('https://ejemplo.invalid/')}})));
    await d.attach(new TextEncoder().encode('ADJUNTO-SECRETO'), 'notas.txt', {mimeType: 'text/plain'});
    guardar('pdfa-prohibido.pdf', await d.save()); }
  { // formulario relleno sin apariencias propias (NeedAppearances) y firma digital simulada
    const {d, f, N} = await nuevo(), cx = d.context, p = d.addPage([595, 842]);
    p.drawText('Formulario firmado', {x: 60, y: 780, size: 16, font: f});
    const form = d.getForm(), t = form.createTextField('nombre'); t.setText('Ana López'); t.addToPage(p, {x: 60, y: 700, width: 220, height: 22});
    const c = form.createCheckBox('acepto'); c.addToPage(p, {x: 60, y: 660, width: 14, height: 14}); c.check();
    form.acroForm.dict.set(N('NeedAppearances'), L.PDFBool.True);
    const firma = cx.register(cx.obj({Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: L.PDFString.of('firma'), Rect: [0, 0, 0, 0], F: 132, V: cx.register(cx.obj({Type: 'Sig', Filter: 'Adobe.PPKLite', Contents: L.PDFHexString.of('00'), ByteRange: [0, 0, 0, 0]}))}));
    p.node.addAnnot(firma); form.acroForm.addField(firma);
    guardar('pdfa-firmado.pdf', await d.save()); }
  { // texto muy denso sin incrustar (no debe dar falsa alarma al pasar a imagen) y un comentario que se perderá como texto
    const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.TimesRoman), p = d.addPage([595, 842]);
    for (let i = 0; i < 135; i++) p.drawText('mmmm wwww 0123456789 lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam', {x: 20, y: 825 - i * 6, size: 6, font: f});
    p.node.addAnnot(d.context.register(d.context.obj({Type: 'Annot', Subtype: 'Text', Rect: [560, 800, 580, 820], F: 4, Contents: L.PDFString.of('Comentario que se perderá')})));
    guardar('pdfa-denso.pdf', await d.save()); }
  { // CMYK y una nota sin apariencia: esas páginas solo pueden pasar como imagen
    const {d, f} = await nuevo(), cx = d.context;
    let p = d.addPage([595, 842]); p.drawText('Página con color CMYK', {x: 60, y: 780, size: 16, font: f}); p.drawRectangle({x: 60, y: 600, width: 200, height: 100, color: L.cmyk(.1, .8, .9, 0)});
    p = d.addPage([595, 842]); p.drawText('Página con una nota sin apariencia', {x: 60, y: 780, size: 16, font: f});
    p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Text', Rect: [300, 700, 320, 720], Contents: L.PDFString.of('Revisar'), F: 4})));
    p = d.addPage([595, 842]); p.drawText('Página correcta', {x: 60, y: 780, size: 16, font: f});
    guardar('pdfa-cmyk.pdf', await d.save()); }
};
if (require.main === module) module.exports(path.resolve(process.argv[2] || '.'), (n, d) => fs.writeFileSync(path.join(path.resolve(process.argv[2] || '.'), n), d));
