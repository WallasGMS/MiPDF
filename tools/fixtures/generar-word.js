'use strict';
// Equipo de pruebas de «PDF a Word» (T12): PDF SINTÉTICOS con columnas, listas, encabezados y pies, tamaños y giros, imágenes repetidas, enlaces y campos.
// Lo llama generar.js (o: node tools/fixtures/generar-word.js <carpeta>).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const PL = require(path.join(__dirname, '..', '..', 'lib', 'pdf-lib.min.js'));
const fontkit = require(path.join(__dirname, '..', '..', 'lib', 'fontkit.umd.min.js'));
const {PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFString} = PL;

function png(w, h, color) {                              // PNG liso mínimo, sin dependencias
  const crc = b => { let c, x = 0xffffffff; for (const v of b) { c = (x ^ v) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; x = c ^ (x >>> 8); } return (x ^ 0xffffffff) >>> 0; };
  const trozo = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const fila = Buffer.concat([Buffer.from([0]), Buffer.from(Array(w).fill(color).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(fila)))), trozo('IEND', Buffer.alloc(0))]);
}

// palabras inventadas, todas distintas: pal(0), pal(1)… Las pruebas de ORDEN esperan leerlas en esta sucesión
const SIL = ['ba', 'ce', 'di', 'fo', 'gu', 'la', 'me', 'ni', 'po', 'ru'];
const pal = i => SIL[Math.floor(i / 100) % 10] + SIL[Math.floor(i / 10) % 10] + SIL[i % 10];
async function generarWord(out, guardar) {
  const nuevo = async () => { const d = await PDFDocument.create(); d.registerFontkit(fontkit); return {d, f: await d.embedFont(StandardFonts.Helvetica), fb: await d.embedFont(StandardFonts.HelveticaBold), t: await d.embedFont(StandardFonts.TimesRoman)}; };
  const T = (p, s, x, y, size, font, extra) => p.drawText(s, {x, y, size, font, ...extra});

  { // títulos, párrafos con guion al final, listas, encabezado y pie repetidos con número de página
    const k = await nuevo();
    for (let n = 1; n <= 3; n++) {
      const p = k.d.addPage([595, 842]);
      T(p, 'Informe anual de la cooperativa', 60, 810, 9, k.f); T(p, `Página ${n} de 3`, 270, 28, 9, k.f);
      T(p, `Capítulo ${n}. Resultados`, 60, 750, 20, k.fb); T(p, 'Resumen del año', 60, 715, 14, k.fb);
      let y = 690; for (const l of ['La cooperativa reunió a sus socios para explicar la situa-', 'ción económica del año, con cifras sin redondear: 1.234,50', 'y 03/04/2025, además del código 00123.']) { T(p, l, 60, y, 11, k.f); y -= 14; }
      y -= 12; for (const [i, l] of ['Primer acuerdo', 'Segundo acuerdo', 'Tercer acuerdo'].entries()) { T(p, `${i + 1}.`, 66, y, 11, k.f); T(p, l, 84, y, 11, k.f); y -= 15; }
      y -= 10; for (const l of ['Manzanas', 'Peras']) { T(p, '•', 66, y, 11, k.f); T(p, l, 84, y, 11, k.f); y -= 15; }
      y -= 10; for (const [m, l] of [['a)', 'revisar cuentas'], ['b)', 'firmar el acta']]) { T(p, m, 66, y, 11, k.f); T(p, l, 84, y, 11, k.f); y -= 15; }
      y -= 16; T(p, 'Texto en color', 60, y, 11, k.f, {color: rgb(.8, 0, 0)}); T(p, 'Texto con serifa: canción, pingüino, ¿qué tal?', 60, y - 16, 12, k.t);
    }
    guardar('word-informe.pdf', await k.d.save()); }

  { // dos columnas
    const k = await nuevo(), p = k.d.addPage([612, 792]);
    T(p, 'Boletín', 60, 740, 18, k.fb);
    for (let i = 0; i < 18; i++) { T(p, `izquierda ${i + 1}: texto de la primera columna`, 50, 700 - i * 14, 10, k.f); T(p, `derecha ${i + 1}: texto de la segunda columna`, 330, 700 - i * 14, 10, k.f); }
    guardar('word-columnas.pdf', await k.d.save()); }

  { // tamaños distintos, página girada, CropBox desplazado, página vacía, texto girado y fuera de la parte visible
    const k = await nuevo();
    let p = k.d.addPage([420, 595]); T(p, 'Página pequeña A5', 40, 540, 14, k.fb); T(p, 'BORRADOR', 120, 200, 40, k.fb, {rotate: degrees(45), color: rgb(.7, .7, .7)});
    p = k.d.addPage([595, 842]); p.setRotation(degrees(90)); T(p, 'Página girada noventa grados', 100, 100, 14, k.fb, {rotate: degrees(90)}); T(p, 'Con una segunda línea', 125, 100, 11, k.f, {rotate: degrees(90)});
    p = k.d.addPage([700, 900]); p.setCropBox(50, 60, 500, 700); T(p, 'Dentro del recorte', 90, 720, 14, k.f); T(p, 'Escondido fuera del recorte', 90, 850, 12, k.f);
    k.d.addPage([595, 842]);
    p = k.d.addPage([842, 595]); T(p, 'Última página apaisada', 60, 520, 16, k.fb);
    guardar('word-paginas.pdf', await k.d.save()); }

  { // la misma imagen dos veces, enlaces buenos y malos, campo de formulario y cuadro de texto, letras de otros alfabetos
    const k = await nuevo(), p = k.d.addPage([595, 842]), img = await k.d.embedPng(png(60, 40, [30, 120, 200]));
    const uni = await k.d.embedFont(fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'fonts', 'NotoSans-Regular.ttf')), {subset: true});
    T(p, 'Objetos', 60, 790, 18, k.fb);
    p.drawImage(img, {x: 60, y: 660, width: 150, height: 100}); T(p, 'Entre las dos imágenes.', 60, 630, 11, k.f); p.drawImage(img, {x: 60, y: 500, width: 150, height: 100});
    T(p, 'Ελληνικά, русский, Ấn tượng, 100 € ✓', 60, 470, 11, uni);
    const enlaces = [['Sitio de ejemplo', 'https://ejemplo.invalid/a?b=1&c=2', 440], ['Correo de ejemplo', 'mailto:nadie@ejemplo.invalid', 420], ['Enlace peligroso', 'javascript:alert(1)', 400], ['Archivo local', 'file:///C:/secreto.txt', 380]];
    const anots = [];
    for (const [texto, url, y] of enlaces) { T(p, texto, 60, y, 11, k.f); anots.push(k.d.context.register(k.d.context.obj({Type: 'Annot', Subtype: 'Link', Rect: [58, y - 3, 62 + k.f.widthOfTextAtSize(texto, 11), y + 11], Border: [0, 0, 0], A: {Type: 'Action', S: 'URI', URI: PDFString.of(url)}}))); }
    for (const a of anots) p.node.addAnnot(a);
    T(p, 'Nombre:', 60, 340, 11, k.f);
    const form = k.d.getForm(), campo = form.createTextField('nombre'); campo.setText('Ana <López> & "hijos"'); campo.addToPage(p, {x: 120, y: 332, width: 200, height: 20});
    const marca = form.createCheckBox('acepto'); marca.addToPage(p, {x: 60, y: 300, width: 14, height: 14}); marca.check();
    guardar('word-objetos.pdf', await k.d.save()); }

  { // ORDEN de lectura: columnas desfasadas, a distinto interlineado, a la par, tres, recuadros laterales y texto que cruza
    const caso = async (nombre, dibuja) => {
      const k = await nuevo(), p = k.d.addPage([595, 842]); let i = 0;
      const col = (x, y, ancho, n, {s = 10, il = 12, font = k.t, justo = false} = {}) => {       // n líneas seguidas de texto a partir de y
        for (let l = 0; l < n; l++, y -= il) {
          const linea = [pal(i++)];
          while (font.widthOfTextAtSize([...linea, pal(i)].join(' '), s) <= ancho) linea.push(pal(i++));
          if (!justo) T(p, linea.join(' '), x, y, s, font);
          else { const libre = (ancho - linea.reduce((a, w) => a + font.widthOfTextAtSize(w, s), 0)) / Math.max(1, linea.length - 1); let cx = x; for (const w of linea) { T(p, w, cx, y, s, font); cx += font.widthOfTextAtSize(w, s) + libre; } }
        }
      };
      await dibuja(col, k, p); guardar(`word-orden-${nombre}.pdf`, await k.d.save());
    };
    await caso('desfase', col => { col(60, 750, 220, 30); col(315, 745, 220, 30); });
    await caso('parcial', col => { col(60, 750, 220, 30); col(315, 750, 220, 26, {il: 13.5}); });
    await caso('par', (col, k, p) => { T(p, 'Un título que cruza las dos columnas de la página entera', 60, 790, 16, k.fb); col(60, 750, 225, 34, {justo: true}); col(310, 750, 225, 34, {justo: true}); });
    await caso('canal', col => { col(60, 750, 232, 25, {font: undefined}); col(304, 750, 232, 25); });
    await caso('tres', col => { col(45, 750, 155, 28); col(220, 750, 155, 28); col(395, 750, 155, 28); });
    await caso('lateral', col => { col(50, 750, 330, 8); col(50, 654, 330, 22); col(415, 700, 130, 12, {s: 9, il: 11}); });
    await caso('lateral-izq', col => { col(230, 750, 320, 30); col(50, 690, 140, 12, {s: 9, il: 11.3}); });
    await caso('mezcla', col => { col(60, 780, 475, 5); col(60, 700, 225, 20); col(310, 700, 225, 20); col(60, 430, 475, 5); });
    await caso('parrafos', col => { col(60, 750, 225, 7); col(60, 650, 225, 9); col(60, 520, 225, 4); col(310, 750, 225, 12); col(310, 590, 225, 11); });
    await caso('tres-titulo', (col, k, p) => { T(p, 'Un título que cruza las tres columnas de toda la página entera sin dejar hueco a los lados', 45, 790, 13, k.fb); col(45, 750, 155, 28); col(220, 750, 155, 28); col(395, 750, 155, 28); });
    await caso('corta', col => { col(60, 750, 225, 30); col(310, 750, 225, 5); });
  }

  { // textos separados en la misma línea (firmas de 1 y 2 líneas, nota al margen) y lo contrario: un índice y un párrafo justificado
    const k = await nuevo(), p = k.d.addPage([595, 842]);
    T(p, 'El presente escrito se firma en la sede.', 60, 780, 11, k.f);
    T(p, 'Ana Ruiz Soto', 60, 730, 11, k.f); T(p, 'Luis Mora Paz', 360, 730, 11, k.f); T(p, 'Directora general', 60, 716, 11, k.f); T(p, 'Gerente de compras', 360, 716, 11, k.f);
    T(p, 'Carmen Gil', 60, 660, 11, k.f); T(p, 'Pedro Sanz', 380, 660, 11, k.f);
    T(p, 'El cuerpo de la carta sigue con su texto normal', 60, 600, 11, k.f); T(p, 'Nota: urgente', 440, 600, 9, k.f); T(p, 'hasta el final de la segunda línea del párrafo.', 60, 586, 11, k.f);
    guardar('word-firmas.pdf', await k.d.save()); }
  { const k = await nuevo(), p = k.d.addPage([595, 842]);
    T(p, 'Índice', 60, 780, 18, k.fb);
    [['Introducción', '3'], ['Resultados del año', '12'], ['Anexos y tablas', '147'], ['Prólogo', 'iv']].forEach(([a, b], i) => { T(p, a, 60, 740 - i * 15, 11, k.f); T(p, b, 500, 740 - i * 15, 11, k.f); });
    const lineas = ['uno dos tres cuatro cinco seis', 'siete ocho nueve diez once doce', 'trece catorce quince veinte mil', 'treinta cuarenta y algo más aún', 'fin.'];
    lineas.forEach((l, i) => { const ws = l.split(' '), y = 640 - i * 14; if (i === 4) return T(p, l, 60, y, 11, k.f);
      const libre = (300 - ws.reduce((a, w) => a + k.f.widthOfTextAtSize(w, 11), 0)) / (ws.length - 1); let x = 60; for (const w of ws) { T(p, w, x, y, 11, k.f); x += k.f.widthOfTextAtSize(w, 11) + libre; } });
    guardar('word-indice.pdf', await k.d.save()); }
  { // guiones: códigos y teléfonos partidos, y un compuesto
    const k = await nuevo(), p = k.d.addPage([595, 842]);
    ['El código de la pieza pedida al almacén central es AB-', '12 y el teléfono de la oficina de reclamaciones es 555-', '200 según consta en la ficha, con la referencia X-', '/200 anotada al pie por el tratado franco-', 'alemán de cooperación.'].forEach((l, i) => T(p, l.replace(/^\//, ''), 60, 740 - i * 14, 11, k.f));
    guardar('word-codigos.pdf', await k.d.save()); }

  { // dos columnas con un canal de 8 pt: si no se separan, hay que decir que puede estar mezclado
    const k = await nuevo(), p = k.d.addPage([595, 842]), palabras = ['casa', 'monte', 'rio', 'barca', 'puente', 'campo', 'sol', 'luna', 'nube', 'piedra'];
    let n = 0; const linea = ancho => { const l = []; while (k.t.widthOfTextAtSize([...l, palabras[(n + 1) % 10]].join(' '), 10) <= ancho) l.push(palabras[++n % 10]); return l.join(' '); };
    for (let i = 0; i < 30; i++) { const a = linea(225); T(p, a, 60, 750 - i * 12, 10, k.t); T(p, linea(225), 60 + k.t.widthOfTextAtSize(a, 10) + 8, 750 - i * 12, 10, k.t); }
    guardar('word-canal8.pdf', await k.d.save()); }
  { // texto tapado: palabras cortas en medio de una línea, texto griego, y una raya de formulario (que NO es texto tapado)
    const k = await nuevo(), p = k.d.addPage([595, 842]), uni = await k.d.embedFont(fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'fonts', 'NotoSans-Regular.ttf')), {subset: true});
    const tapa = (antes, palabra, resto, y) => { T(p, antes + palabra + resto, 60, y, 11, k.f); p.drawRectangle({x: 60 + k.f.widthOfTextAtSize(antes, 11) - 1, y: y - 3, width: k.f.widthOfTextAtSize(palabra, 11) + 2, height: 14, color: rgb(0, 0, 0)}); };
    tapa('El testigo principal, de nombre ', 'Juan', ', declaró ayer ante la comisión reunida.', 760); tapa('La clave que abre el archivo general es ', 'AB1', ' y no otra distinta de esa.', 720);
    T(p, 'Ελληνικά κρυφό κείμενο', 60, 680, 11, uni); p.drawRectangle({x: 55, y: 675, width: 260, height: 18, color: rgb(0, 0, 0)});
    T(p, 'Nombre: ______________________________', 60, 640, 11, k.f);
    guardar('word-tapado.pdf', await k.d.save()); }

  { // imágenes que se repiten en varias páginas (logo), y otra solo en la segunda
    const k = await nuevo(), logo = await k.d.embedPng(png(60, 30, [20, 90, 160])), otra = await k.d.embedPng(png(40, 40, [200, 40, 40]));
    for (let n = 1; n <= 3; n++) {
      const p = k.d.addPage([595, 842]); p.drawImage(logo, {x: 60, y: 760, width: 90, height: 45}); T(p, `Hoja ${n} con su logo.`, 60, 700, 12, k.f);
      if (n === 2) { p.drawImage(otra, {x: 60, y: 560, width: 80, height: 80}); p.drawImage(logo, {x: 60, y: 420, width: 90, height: 45}); }
    }
    guardar('word-logo.pdf', await k.d.save()); }

  { // fidelidad: título y apartado, guiones, superíndice, negrita falsa, texto que no se veía, dirección mal formada
    const k = await nuevo(), p = k.d.addPage([595, 842]);
    T(p, 'Informe de ventas de papelería', 60, 780, 18, k.fb); T(p, '1. Resumen', 60, 756, 18, k.fb);
    T(p, 'El acuerdo entre las dos partes fue un tratado franco-', 60, 710, 11, k.f); T(p, 'alemán firmado sin prisa, y después llegó la informa-', 60, 696, 11, k.f); T(p, 'ción que faltaba.', 60, 682, 11, k.f);
    T(p, 'Superficie de 40 m', 60, 640, 11, k.f); T(p, '2', 60 + k.f.widthOfTextAtSize('Superficie de 40 m', 11), 645, 7, k.f);
    T(p, 'Negrita dibujada dos veces', 60, 600, 11, k.f); T(p, 'Negrita dibujada dos veces', 60.3, 600, 11, k.f);
    T(p, 'secreto en blanco que nadie ve', 60, 560, 11, k.f, {color: rgb(1, 1, 1)});
    T(p, 'clave tapada con una caja', 60, 520, 11, k.f); p.drawRectangle({x: 55, y: 514, width: 200, height: 20, color: rgb(0, 0, 0)});
    T(p, 'Dirección rota', 60, 480, 11, k.f);
    p.node.addAnnot(k.d.context.register(k.d.context.obj({Type: 'Annot', Subtype: 'Link', Rect: [58, 477, 140, 492], Border: [0, 0, 0], A: {Type: 'Action', S: 'URI', URI: PDFString.of('https://ejemplo.invalid/%ZZ')}})));
    p.drawRectangle({x: 55, y: 400, width: 300, height: 20, color: rgb(.1, .1, .4)}); T(p, 'Cabecera clara sobre azul.', 66, 406, 11, k.f, {color: rgb(1, 1, 1)});
    guardar('word-fiel.pdf', await k.d.save()); }

  { // capa de OCR: texto invisible encima de una imagen con «tinta» (aquí, rayas). No debe avisar de texto oculto
    const k = await nuevo(), p = k.d.addPage([595, 842]), w = 300, h = 20;
    const rayas = png(w, h, [0, 0, 0]);                  // se rehace con columnas alternas
    const crudo = Buffer.concat(Array(h).fill(Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({length: w}, (_, x) => (x >> 1) % 2 ? [20, 20, 20] : [250, 250, 250]).flat())])));
    const idat = zlib.deflateSync(crudo), i = rayas.indexOf('IDAT'), largo = Buffer.alloc(4); largo.writeUInt32BE(idat.length);
    const crc = b => { let c, x = 0xffffffff; for (const v of b) { c = (x ^ v) & 255; for (let n = 0; n < 8; n++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; x = c ^ (x >>> 8); } return (x ^ 0xffffffff) >>> 0; };
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([Buffer.from('IDAT'), idat])));
    const img = await k.d.embedPng(Buffer.concat([rayas.subarray(0, i - 4), largo, Buffer.from('IDAT'), idat, c, rayas.subarray(rayas.indexOf('IEND') - 4)]));
    p.drawImage(img, {x: 55, y: 695, width: 300, height: 20}); T(p, 'palabras reconocidas del escaneo', 60, 700, 11, k.f, {opacity: 0});
    guardar('word-capa-ocr.pdf', await k.d.save()); }

  { // 30 páginas con de todo un poco, para medir el tiempo
    const k = await nuevo(), img = await k.d.embedPng(png(40, 30, [200, 90, 30]));
    for (let n = 1; n <= 30; n++) {
      const p = k.d.addPage([595, 842]); T(p, `Sección ${n}`, 60, 780, 18, k.fb);
      for (let i = 0; i < 30; i++) T(p, `Línea ${i + 1} de la sección ${n}: el texto se copia sin cambios.`, 60, 750 - i * 15, 11, k.f);
      p.drawImage(img, {x: 60, y: 200, width: 80, height: 60});
      const y = 180; [['Mes', 'Ventas'], ['Enero', '1.200'], ['Febrero', '980']].forEach((f, r) => f.forEach((c, j) => T(p, c, 64 + j * 100, y - 14 - r * 18, 10, k.f)));
      for (let r = 0; r <= 3; r++) p.drawLine({start: {x: 60, y: y - r * 18}, end: {x: 260, y: y - r * 18}, thickness: .6});
      for (const x of [60, 160, 260]) p.drawLine({start: {x, y}, end: {x, y: y - 54}, thickness: .6});
    }
    guardar('word-30.pdf', await k.d.save()); }

  // marcos de página (ronda 25): el marco no es una tabla, y ningún texto puede salir dos veces
  for (const [nombre, v] of Object.entries({marco: {marco: 1, tablas: 1}, 'sin-tabla': {marco: 1, tablas: 0}, parcial: {parcial: 1, tablas: 1}, banda: {marco: 1, banda: 1, tablas: 1}, doble: {marco: 2, tablas: 1}, 'dos-tablas': {marco: 1, tablas: 2}})) {
    const k = await nuevo(), p = k.d.addPage([595, 842]), linea = (x0, y0, x1, y1) => p.drawLine({start: {x: x0, y: y0}, end: {x: x1, y: y1}, thickness: .8});
    const caja = (x, y, width, height) => p.drawRectangle({x, y, width, height, borderWidth: 1, borderColor: rgb(0, 0, 0)});
    const tabla = (y, D) => { for (let j = 0; j <= D.length; j++) linea(60, y - 20 * j, 400, y - 20 * j); for (const x of [60, 200, 300, 400]) linea(x, y, x, y - 20 * D.length); D.forEach((r, j) => r.forEach((s, i) => T(p, s, [66, 206, 306][i], y - 14 - 20 * j, 11, k.f))); };
    T(p, 'Informe de seguimiento', 60, 780, 18, k.f);
    ['Este informe resume la actividad del trimestre en la zona norte.', 'Las visitas se hicieron en las fechas previstas y sin incidencias.', 'La siguiente revision se hara en abril.'].forEach((s, i) => T(p, s, 60, 745 - 16 * i, 11, k.f));
    if (v.tablas) tabla(680, [['Zona', 'Visitas', 'Horas'], ['Norte', '14', '62'], ['Sur', '9', '41'], ['Centro', '21', '88']]);
    if (v.tablas > 1) tabla(530, [['Equipo', 'Altas', 'Bajas'], ['Rojo', '7', '2'], ['Verde', '5', '3']]);
    T(p, 'Fin del informe trimestral.', 60, 420, 11, k.f);
    if (v.marco) caja(30, 30, 535, 790);
    if (v.marco === 2) caja(36, 36, 523, 778);
    if (v.parcial) caja(50, 540, 495, 215);
    if (v.banda) linea(30, 770, 565, 770);
    guardar(`word-marco-${nombre}.pdf`, await k.d.save()); }

  { // tablas reales que NO deben perderse: una sola fila, una sola columna, celdas con mucho texto y un recuadro de aviso
    const k = await nuevo(), p = k.d.addPage([595, 842]), linea = (x0, y0, x1, y1) => p.drawLine({start: {x: x0, y: y0}, end: {x: x1, y: y1}, thickness: .8});
    const rejilla = (ys, xs) => { for (const y of ys) linea(xs[0], y, xs[xs.length - 1], y); for (const x of xs) linea(x, ys[0], x, ys[ys.length - 1]); };
    T(p, 'Cuatro tablas de verdad', 60, 790, 16, k.fb);
    rejilla([760, 740], [60, 200, 340, 480]); ['Lunes', 'Martes', 'Jueves'].forEach((s, i) => T(p, s, 66 + 140 * i, 746, 11, k.f));
    rejilla([710, 690, 670, 650, 630], [60, 300]); ['Primero', 'Segundo', 'Tercero', 'Cuarto'].forEach((s, i) => T(p, s, 66, 696 - 20 * i, 11, k.f));
    rejilla([600, 540, 480], [60, 300, 535]); [0, 1].forEach(j => [0, 1].forEach(i => ['una celda con bastante texto repartido', `en varias lineas, la numero ${j}${i} del cuadro`].forEach((s, q) => T(p, s, 66 + 240 * i, 586 - 60 * j - 14 * q, 10, k.f))));
    rejilla([440, 400], [60, 535]); T(p, 'Aviso: este recuadro es una tabla de una sola celda.', 66, 415, 11, k.f);
    guardar('word-tablas-reales.pdf', await k.d.save()); }

  { // una tablita o unas casillas DENTRO de una celda (ronda 26): la tabla de fuera es de verdad y no puede deshacerse
    const k = await nuevo(), p = k.d.addPage([595, 842]), linea = (x0, y0, x1, y1) => p.drawLine({start: {x: x0, y: y0}, end: {x: x1, y: y1}, thickness: .8});
    const rejilla = (ys, xs, D, s = 10) => { for (const y of ys) linea(xs[0], y, xs[xs.length - 1], y); for (const x of xs) linea(x, ys[0], x, ys[ys.length - 1]); D.forEach((r, j) => r.forEach((t, i) => t && T(p, t, xs[i] + 5, ys[j + 1] + 5, s, k.f))); };
    rejilla(Array.from({length: 14}, (_, i) => 790 - 22 * i), [50, 150, 350, 440, 545], [['Codigo', 'Pieza', 'Precio', 'Estado'], ...Array.from({length: 12}, (_, i) => [`R${i + 1}`, `Recambio ${i + 1}`, `${i + 3},50`, i === 4 ? '' : 'Bien'])]);
    rejilla([676, 662], [450, 480, 510], [['A', '7']], 8);
    rejilla([440, 414, 388, 362], [60, 200, 480], [['Nombre', 'Ana Prueba'], ['NIF', ''], ['Ciudad', 'Lugo']]);
    rejilla([410, 392], Array.from({length: 10}, (_, i) => 210 + 18 * i), [[...'00000000T']], 9);
    guardar('word-tablas-anidadas.pdf', await k.d.save());
    // ¿manda la trama de fuera o la de dentro? (ronda 27). Coordenadas desde arriba.
    const Z = [['Zona', 'Visitas'], ['Norte', '14'], ['Sur', '9']], E = [['Equipo', 'Altas'], ['Rojo', '7'], ['Verde', '5']];
    const hoja = async (nombre, fn) => { const q = await nuevo(), g = q.d.addPage([595, 842]), l = (a, b, c, d) => g.drawLine({start: {x: a, y: 842 - b}, end: {x: c, y: 842 - d}, thickness: .8});
      fn((xs, ys, D) => { for (const y of ys) l(xs[0], y, xs[xs.length - 1], y); for (const x of xs) l(x, ys[0], x, ys[ys.length - 1]); D.forEach((r, j) => r.forEach((s, i) => s && T(g, s, xs[i] + 4, 842 - ys[j] - 14, 10, q.f))); });
      guardar(nombre, await q.d.save()); };
    const mini = (rej, x, y, D) => rej([x, x + 90, x + 180], [y, y + 20, y + 40, y + 60], D);
    await hoja('word-anidada-pagina.pdf', r => { r([35, 150, 440, 560], [35, 200], [['ACME', 'Procedimiento', 'PC-04']]); r([35, 560], [200, 580], []); r([35, 300, 560], [580, 800], [['Elaborado', 'Aprobado']]); mini(r, 60, 300, Z); });
    await hoja('word-anidada-cuadrantes.pdf', r => { r([35, 297, 560], [40, 420, 800], [['Primero', 'Segundo'], ['Tercero', 'Cuarto']]); mini(r, 50, 80, Z); mini(r, 310, 80, E); mini(r, 50, 460, E); mini(r, 310, 460, Z); });
    await hoja('word-anidada-ficha.pdf', r => { r([50, 150, 545], [80, 105, 130, 450, 475, 500], [['Cliente', 'Muebles'], ['Fecha', 'Marzo'], ['Lineas', ''], ['Total', '32,80'], ['Pago', 'Contado']]); mini(r, 165, 145, Z); });
    await hoja('word-anidada-triple.pdf', r => { r([40, 140, 555], [70, 95, 400, 425, 450, 475], [['Proyecto', 'Norte'], ['Detalle', ''], ['Fecha', 'Marzo'], ['Coste', '300'], ['Estado', 'Abierto']]); r([150, 250, 540], [105, 130, 250, 275], [['Fase', 'Uno'], ['Horas', ''], ['Jefe', 'Marta']]); mini(r, 260, 140, E); }); }
};
module.exports = Object.assign(generarWord, {pal});
if (require.main === module) generarWord(path.resolve(process.argv[2] || '.'), (n, d) => fs.writeFileSync(path.join(path.resolve(process.argv[2] || '.'), n), d));
