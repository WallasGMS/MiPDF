'use strict';
// PDF con campos y anotaciones OCULTOS que llevan datos (T13): la copia PDF/A no puede enseñarlos ni conservarlos por dentro. Lo usan pdfa-prueba y generar-pdfa.
const fs = require('fs'), path = require('path');
const L = require(path.join(__dirname, '..', '..', 'lib', 'pdf-lib.min.js')), fontkit = require(path.join(__dirname, '..', '..', 'lib', 'fontkit.umd.min.js'));
const SECRETOS = ['SALARIO 9999', 'NOVIEW 7777', 'NOTA-OCULTA-5555', 'CASILLA-4444', 'HIJO-3333'];
async function ocultos() {
  const d = await L.PDFDocument.create(); d.registerFontkit(fontkit);
  const f = await d.embedFont(fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'fonts', 'NotoSans-Regular.ttf')), {subset: true}), N = s => L.PDFName.of(s), cx = d.context, p = d.addPage([595, 842]);
  p.drawText('Ficha con datos que no se ven', {x: 60, y: 780, size: 16, font: f});
  const form = d.getForm();
  const campo = (nombre, valor, y, flags) => { const t = form.createTextField(nombre); t.setText(valor); t.addToPage(p, {x: 60, y, width: 220, height: 22, font: f}); t.updateAppearances(f); for (const w of t.acroField.getWidgets()) w.dict.set(N('F'), cx.obj(flags)); return t; };
  campo('visible', 'Ana Visible', 700, 4); campo('salario', SECRETOS[0], 660, 2); campo('noview', SECRETOS[1], 620, 36); const c = campo('oculto6', SECRETOS[3], 580, 6);
  // un campo con dos casillas, una visible y otra oculta: se quita la oculta y el valor sigue en la visible
  const doble = campo('doble', 'Dato a la vista', 540, 4); doble.addToPage(p, {x: 300, y: 540, width: 150, height: 22, font: f}); doble.acroField.getWidgets()[1].dict.set(N('F'), cx.obj(6));
  // campo hijo oculto dentro de un grupo, y un orden de cálculo que lo señala
  const hijo = campo('grupo.hijo', SECRETOS[4], 500, 2);
  form.acroForm.dict.set(N('CO'), cx.obj([c.ref, hijo.ref]));
  // una nota oculta pero con marca de imprimir, con su texto
  p.node.addAnnot(cx.register(cx.obj({Type: 'Annot', Subtype: 'Square', Rect: [300, 700, 400, 730], F: 6, Contents: L.PDFString.of(SECRETOS[2])})));
  return d.save({updateFieldAppearances: false});
}
// ¿queda alguno de los datos en cualquier parte del archivo, también dentro de los flujos comprimidos? (literal, hexadecimal, UTF-16 o por glifos)
async function restos(bytes) {
  const d = await L.PDFDocument.load(bytes, {updateMetadata: false}), trozos = [Buffer.from(bytes).toString('latin1')], hallados = [];
  for (const [, o] of d.context.enumerateIndirectObjects()) {
    trozos.push(String(o));
    if (o instanceof L.PDFRawStream) try { trozos.push(Buffer.from(L.decodePDFRawStream(o).decode()).toString('latin1')); } catch {}
  }
  const todo = trozos.join('\n'), hex = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''), u16 = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  for (const s of SECRETOS) if (todo.includes(s) || todo.toLowerCase().includes(hex(s)) || todo.toLowerCase().includes(u16(s))) hallados.push(s);
  return hallados;
}
module.exports = {ocultos, restos, SECRETOS};
