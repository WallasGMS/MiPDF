'use strict';
// Equipo de pruebas de T10 (Word, Excel y HTML a PDF): archivos SINTÉTICOS, con casos difíciles. Lo llama generar.js (o: node tools/fixtures/generar-office.js <carpeta>).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const RAIZ = path.join(__dirname, '..', '..');

const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(arch) {                                  // zip con deflate (los .docx de verdad van comprimidos)
  const locales = [], centrales = []; let pos = 0;
  for (const [n, v] of Object.entries(arch)) {
    const nb = Buffer.from(n), d = Buffer.isBuffer(v) ? v : Buffer.from(v), c = crc32(d), z = zlib.deflateRawSync(d), h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(c, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nb.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt16LE(8, 10); e.writeUInt32LE(c, 16); e.writeUInt32LE(z.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(nb.length, 28); e.writeUInt32LE(pos, 42);
    locales.push(h, nb, z); centrales.push(e, nb); pos += 30 + nb.length + z.length;
  }
  const cd = Buffer.concat(centrales), fin = Buffer.alloc(22), n = Object.keys(arch).length;
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(n, 8); fin.writeUInt16LE(n, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...locales, cd, fin]);
}
const png = (w, h, f) => {                            // PNG RGB a mano; f(x, y) -> [r, g, b]
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = f(x, y), o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; }
  const ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), d])), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]);
};
const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const p = (t, o = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.num ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${o.num}"/></w:numPr>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}${o.sect || ''}</w:pPr>${o.pre || ''}${t === null ? '' : `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.font ? `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:eastAsia="${o.font}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`}${o.post || ''}</w:p>`;
const celda = (t, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${o.w || 2400}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.vm ? `<w:vMerge${o.vm === 'r' ? ' w:val="restart"' : ''}/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${p(t, { b: o.b, jc: o.jc })}</w:tc>`;
const fila = (cs, h) => `<w:tr>${h ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cs.join('')}</w:tr>`;
const tabla = (filas, cols) => `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="444444"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${cols.map(c => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${filas.join('')}</w:tbl>`;
const dibujo = (rid, cx, cy, id) => `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Imagen ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="img${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const dibujoRemoto = (rid, cx, cy, id) => dibujo(rid, cx, cy, id).replace(`r:embed="${rid}"`, `r:link="${rid}"`);
const campo = (cod, v) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${cod} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${v}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const sect = (w, h, orient, m = 1440, extra = '') => `<w:sectPr>${extra}<w:pgSz w:w="${w}" w:h="${h}"${orient ? ` w:orient="${orient}"` : ''}/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>`;
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:color w:val="1F3864"/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/></w:pPr><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:color w:val="2F5496"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
const NUMERACION = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
const CT = (extra = '') => `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>${extra}</Types>`;
const REL = (n, t, x) => `<Relationship Id="${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${t}" Target="${x}"/>`;
const RELS_DOC = (extra = '') => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${REL('rId1', 'styles', 'styles.xml')}${REL('rId2', 'numbering', 'numbering.xml')}${REL('rId3', 'header', 'header1.xml')}${REL('rId4', 'footer', 'footer1.xml')}${extra}</Relationships>`;
const RELS_RAIZ = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${REL('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`;
const CABECERA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${W}>${p('Mi Empresa S.A. — Confidencial', { jc: 'right', sz: 18, color: '666666' })}</w:hdr>`;
const PIE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">Página </w:t></w:r>${campo('PAGE', '1')}<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve"> de </w:t></w:r>${campo('NUMPAGES', '3')}</w:p></w:ftr>`;
const ref = `<w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/>`;
const LOREM = 'La conversión de documentos debe conservar el texto seleccionable, los acentos (canción, año, pingüino) y el orden de lectura. Este párrafo es de relleno y se repite para ocupar varias páginas y comprobar los saltos de página, las viudas y huérfanas y el interlineado.';

function docx(cuerpo, { sectFinal, rels = '', media = {}, ct = '' } = {}) {
  return zip({
    '[Content_Types].xml': CT(ct), '_rels/.rels': RELS_RAIZ,
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${cuerpo}${sectFinal || sect(11906, 16838, '', 1440, ref)}</w:body></w:document>`,
    'word/styles.xml': ESTILOS, 'word/numbering.xml': NUMERACION, 'word/header1.xml': CABECERA, 'word/footer1.xml': PIE,
    'word/_rels/document.xml.rels': RELS_DOC(rels), ...media
  });
}

module.exports = async function generarOffice(out, guardar) {
  const imagen = png(200, 100, (x, y) => [x * 255 / 200 | 0, y * 255 / 100 | 0, 160]);
  const IMG = { 'word/media/image1.png': imagen };
  const IMGREL = REL('rId10', 'image', 'media/image1.png');
  // informe.docx: títulos, negrita/cursiva, viñetas y numeración, tabla con celdas combinadas, imagen, salto de página, sección horizontal, encabezado y pie, otros alfabetos, fuente que no existe e imagen remota
  const informe = [
    p('Informe anual 2026', { style: 'Heading1' }),
    p('Resumen ejecutivo', { style: 'Heading2' }),
    p(LOREM), p('Texto en negrita', { b: true }), p('Texto en cursiva y color', { i: true, color: 'C00000' }),
    p('Primer punto de la lista', { num: 1 }), p('Segundo punto de la lista', { num: 1 }), p('Tercer punto', { num: 1 }),
    p('Primer paso numerado', { num: 2 }), p('Segundo paso numerado', { num: 2 }),
    p('Tabla de resultados', { style: 'Heading2' }),
    tabla([
      fila([celda('Trimestre', { b: true, fill: 'D9E2F3', w: 1800 }), celda('Región', { b: true, fill: 'D9E2F3', w: 1800 }), celda('Ventas', { b: true, fill: 'D9E2F3', w: 1800, jc: 'right' }), celda('Notas', { b: true, fill: 'D9E2F3', w: 3000 })], true),
      fila([celda('T1', { w: 1800, vm: 'r' }), celda('Norte', { w: 1800 }), celda('1.234,56 €', { w: 1800, jc: 'right' }), celda('Subida del 5 %', { w: 3000 })]),
      fila([celda('', { w: 1800, vm: 'c' }), celda('Sur', { w: 1800 }), celda('987,00 €', { w: 1800, jc: 'right' }), celda('Combinada (dos columnas)', { w: 3000 })]),
      fila([celda('Total del año (celda combinada en horizontal)', { w: 3600, span: 2, b: true }), celda('2.221,56 €', { w: 1800, jc: 'right', b: true }), celda('', { w: 3000 })])
    ], [1800, 1800, 1800, 3000]),
    p('Imagen en línea:', { pre: '' }), `<w:p>${dibujo('rId10', 1905000, 952500, 1)}</w:p>`,
    p('Imagen remota (no se debe descargar):'), `<w:p>${dibujoRemoto('rId11', 952500, 476250, 2)}</w:p>`,
    p('Texto en otros alfabetos', { style: 'Heading2' }),
    p('Русский: Привет, мир. Ελληνικά: Καλημέρα κόσμε. 日本語: こんにちは世界。 中文: 你好，世界。 العربية: مرحبا بالعالم'),
    p('Fuente que no existe en el equipo: texto de ejemplo.', { font: 'Fuente Inexistente XYZ' }), p('Fuente monoespaciada: código 0123456789', { font: 'Consolas' }),
    `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`,
    p('Segunda parte (tras un salto de página)', { style: 'Heading1' }), p(LOREM), p(LOREM),
    `<w:p><w:pPr>${sect(11906, 16838, '', 1440, ref)}</w:pPr></w:p>`,
    p('Sección horizontal', { style: 'Heading1' }), p('Esta sección está en horizontal (A4 apaisado) con una tabla ancha.'),
    tabla([fila(Array.from({ length: 8 }, (_, i) => celda('Col ' + (i + 1), { w: 1700, b: true, fill: 'E2EFD9' })), true), fila(Array.from({ length: 8 }, (_, i) => celda(String((i + 1) * 111), { w: 1700, jc: 'right' })))], Array(8).fill(1700))
  ].join('');
  guardar('informe.docx', docx(informe, { sectFinal: sect(16838, 11906, 'landscape', 1440, ref), media: IMG, rels: IMGREL + `<Relationship Id="rId11" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="https://example.invalid/remota.png" TargetMode="External"/>` }));

  // largo.docx: 24 páginas aprox. con títulos, encabezado y pie (medida de velocidad: 20 páginas en < 5 s)
  { const c = []; for (let i = 1; i <= 24; i++) { c.push(p('Capítulo ' + i, { style: 'Heading1' })); for (let k = 0; k < 7; k++) c.push(p(LOREM + ' ' + LOREM)); if (i % 3 === 0) c.push(tabla([fila([celda('A', { w: 3000, b: true }), celda('B', { w: 3000, b: true })], true), fila([celda('uno', { w: 3000 }), celda('dos', { w: 3000 })])], [3000, 3000])); }
    guardar('largo.docx', docx(c.join(''))); }

  // portada.docx: portada distinta y pares/impares; la 2.ª sección no trae encabezados (hereda). continuo.docx: secciones continuas. nota.docx: nota al pie con superíndice
  { const parte = (tag, t) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} ${W}>${p(t)}</w:${tag}>`;
    const ct = (n, t) => `<Override PartName="/word/${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`;
    const rel = (id, n, t) => REL(id, t, n + '.xml');
    const refs = `<w:headerReference w:type="default" r:id="rId3"/><w:headerReference w:type="first" r:id="rId21"/><w:headerReference w:type="even" r:id="rId22"/><w:footerReference w:type="default" r:id="rId4"/>`;
    const relleno = n => Array.from({ length: n }, () => p(LOREM + ' ' + LOREM)).join('');
    guardar('portada.docx', docx(relleno(30) + `<w:p><w:pPr>${sect(11906, 16838, '', 1440, refs + '<w:titlePg/>')}</w:pPr></w:p>` + p('Segunda sección') + relleno(10), {
      sectFinal: sect(11906, 16838, '', 1440, ''), ct: ct('header2', 'header') + ct('header3', 'header') + ct('settings', 'settings'), rels: rel('rId21', 'header2', 'header') + rel('rId22', 'header3', 'header') + rel('rId23', 'settings', 'settings'),
      media: { 'word/header2.xml': parte('hdr', 'CABECERA-PORTADA'), 'word/header3.xml': parte('hdr', 'CABECERA-PAR'), 'word/settings.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${W}><w:evenAndOddHeaders/></w:settings>` } }));
    const cont = `<w:p><w:pPr>${sect(11906, 16838, '', 1440, ref)}</w:pPr><w:r><w:t>Antes del salto continuo.</w:t></w:r></w:p>`;
    guardar('continuo.docx', docx(cont + p('Después del salto continuo.'), { sectFinal: sect(11906, 16838, '', 1440, '<w:type w:val="continuous"/>') }));
    const nota = `<w:p><w:r><w:t>Texto con nota</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="1"/></w:r><w:r><w:t xml:space="preserve"> y sigue.</w:t></w:r></w:p>`;
    guardar('nota.docx', docx(nota, { ct: ct('footnotes', 'footnotes'), rels: rel('rId30', 'footnotes', 'footnotes'), media: { 'word/footnotes.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${W}><w:footnote w:id="1"><w:p><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> La explicación.</w:t></w:r></w:p></w:footnote></w:footnotes>` } })); }

  // roto.docx (zip válido sin word/document.xml), cifrado.docx (contenedor OLE como el de Word con contraseña), viejo.doc (OLE)
  guardar('roto.docx', zip({ '[Content_Types].xml': CT(), '_rels/.rels': RELS_RAIZ, 'word/otra.xml': '<x/>' }));
  const ole = Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.from('EncryptionInfo EncryptedPackage'.padEnd(1024, '\0'))]);
  guardar('cifrado.docx', ole); guardar('viejo.doc', ole); guardar('viejo.xls', ole);
  guardar('truncado.docx', docx(p('Texto')).subarray(0, 300));

  // ---- Excel (con ExcelJS, el mismo del programa) ----
  const ExcelJS = require(path.join(RAIZ, 'lib', 'exceljs.min.js'));
  const fino = { style: 'thin', color: { argb: 'FF444444' } }, caja = { top: fino, left: fino, bottom: fino, right: fino };
  { const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Ventas'), g = wb.addWorksheet('Gastos'), img = wb.addWorksheet('Con imagen'), oc = wb.addWorksheet('Oculta'), ru = wb.addWorksheet('Ruso y chino');
    ws.columns = [{ width: 14 }, { width: 18 }, { width: 16 }, { width: 14 }, { width: 12 }];
    ws.mergeCells('A1:E1'); ws.getCell('A1').value = 'Ventas por región — 2026'; ws.getCell('A1').font = { name: 'Cambria', size: 16, bold: true, color: { argb: 'FF1F3864' } }; ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }; ws.getRow(1).height = 30;
    ws.getRow(2).values = ['Región', 'Producto', 'Importe', 'Fecha', 'Margen']; ws.getRow(2).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5496' } }; c.border = caja; c.alignment = { horizontal: 'center' }; });
    const datos = [['Norte', 'Lápices', 1234.56, new Date(Date.UTC(2026, 0, 15)), 0.125], ['Sur', 'Cuadernos', 987, new Date(Date.UTC(2026, 1, 3)), 0.08], ['Este', 'Gomas', -45.5, new Date(Date.UTC(2026, 2, 20)), -0.02], ['Oeste', 'Reglas (texto largo que se corta si no cabe en la celda)', 12345678.9, new Date(Date.UTC(2026, 11, 31)), 0.3333]];
    datos.forEach((d, i) => { const r = ws.getRow(3 + i); r.values = d; r.eachCell(c => { c.border = caja; }); r.getCell(3).numFmt = '#,##0.00 "€"'; r.getCell(4).numFmt = 'dd/mm/yyyy'; r.getCell(5).numFmt = '0.0%'; if (i % 2) r.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF1DD' } }; }); });
    ws.getCell('B7').value = 'Total'; ws.getCell('B7').font = { bold: true }; ws.getCell('C7').value = { formula: 'SUM(C3:C6)', result: 1234.56 + 987 - 45.5 + 12345678.9 }; ws.getCell('C7').numFmt = '#,##0.00 "€"'; ws.getCell('C7').font = { bold: true }; ws.getCell('C7').border = caja;
    ws.getCell('B8').value = 'Sin resultado guardado'; ws.getCell('C8').value = { formula: 'C3*2' };
    ws.getCell('B9').value = 'Error'; ws.getCell('C9').value = { error: '#DIV/0!' };
    ws.getCell('B10').value = 'Texto con ajuste de línea dentro de una celda estrecha que debe crecer en alto'; ws.getCell('B10').alignment = { wrapText: true, vertical: 'top' }; ws.getRow(10).height = 48;
    ws.getCell('A12').value = { richText: [{ text: 'Rico: ', font: { bold: true } }, { text: 'cursiva roja', font: { italic: true, color: { argb: 'FFC00000' } } }] };
    ws.getCell('A13').value = { text: 'Enlace de ejemplo', hyperlink: 'https://example.invalid/' };
    ws.getCell('A14').value = true; ws.getCell('A15').value = 1e-7; ws.getCell('A15').numFmt = '0.00E+00'; ws.getCell('A16').value = 0.5; ws.getCell('A16').numFmt = '# ?/?';
    ws.pageSetup = { orientation: 'portrait', fitToPage: false, paperSize: 9, margins: { left: .7, right: .7, top: .75, bottom: .75, header: .3, footer: .3 } };
    // Gastos: ancha (40 columnas) y con filas de sobra
    for (let c = 1; c <= 40; c++) { g.getColumn(c).width = 11; g.getCell(1, c).value = 'Mes ' + c; g.getCell(1, c).font = { bold: true }; g.getCell(1, c).border = caja; }
    for (let r = 2; r <= 70; r++) for (let c = 1; c <= 40; c++) { const x = g.getCell(r, c); x.value = (r * c * 17.31) % 1000; x.numFmt = '#,##0.00'; x.border = caja; }
    g.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    img.getCell('A1').value = 'Hoja con una imagen'; const id = wb.addImage({ buffer: imagen, extension: 'png' }); img.addImage(id, { tl: { col: 1, row: 2 }, ext: { width: 200, height: 100 } }); img.getCell('A20').value = 'Debajo de la imagen';
    oc.getCell('A1').value = 'Esta hoja está oculta'; oc.state = 'hidden';
    ru.getCell('A1').value = 'Привет, мир'; ru.getCell('A2').value = '你好，世界'; ru.getCell('A3').value = 'こんにちは'; ru.getCell('B1').value = 'ñandú, canción, ÁÉÍÓÚ'; ru.getColumn(1).width = 30;
    wb.definedNames; fs.writeFileSync(path.join(out, 'libro.xlsx'), Buffer.from(await wb.xlsx.writeBuffer())); console.log('  libro.xlsx'); }
  { const wb = new ExcelJS.Workbook(); for (let s = 1; s <= 30; s++) { const ws = wb.addWorksheet('Hoja ' + s); ws.getCell('A1').value = 'Contenido de la hoja ' + s; for (let r = 2; r <= 12; r++) { ws.getCell(r, 1).value = 'Fila ' + r; ws.getCell(r, 2).value = r * s; } } fs.writeFileSync(path.join(out, 'muchas.xlsx'), Buffer.from(await wb.xlsx.writeBuffer())); console.log('  muchas.xlsx'); }
  { const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Grafico'); ws.getCell('A1').value = 'Datos del gráfico'; for (let i = 2; i <= 6; i++) { ws.getCell(i, 1).value = 'x' + i; ws.getCell(i, 2).value = i * 3; }
    const buf = await wb.xlsx.writeBuffer(); const JSZip = require(path.join(RAIZ, 'lib', 'jszip.min.js')); const z = await JSZip.loadAsync(buf);
    z.file('xl/charts/chart1.xml', '<?xml version="1.0"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"/>');
    z.file('xl/drawings/drawing1.xml', '<?xml version="1.0"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"><xdr:twoCellAnchor><xdr:graphicFrame/></xdr:twoCellAnchor></xdr:wsDr>');
    fs.writeFileSync(path.join(out, 'grafico.xlsx'), await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })); console.log('  grafico.xlsx'); }

  // fechas.xlsx: cada formato integrado de Excel (sin escribir su código, como hace Excel con los de su región) sobre 45355,5 = 4/3/2024 12:00
  { const ids = [5, 6, 7, 8, 200, 14, 15, 16, 17, 18, 19, 20, 21, 22, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47], JSZip = require(path.join(RAIZ, 'lib', 'jszip.min.js'));
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Integrados'); ws.getColumn(1).width = 8; ws.getColumn(2).width = 24; ws.getCell('A1').value = 'x';
    const z = await JSZip.loadAsync(await wb.xlsx.writeBuffer());
    let st = await z.file('xl/styles.xml').async('string');
    st = st.replace(/<cellXfs[\s\S]*<\/cellXfs>/, `<cellXfs count="${ids.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${ids.map(i => `<xf numFmtId="${i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs>`);
    // id 200: un formato PROPIO «mm-dd-yy», que no se debe reordenar como el 14
    st = st.replace(/<numFmts[\s\S]*?<\/numFmts>|<numFmts[^>]*\/>/, '').replace('<fonts', () => '<numFmts count="1"><numFmt numFmtId="200" formatCode="mm-dd-yy"/></numFmts><fonts');
    z.file('xl/styles.xml', st);
    const hoja = (await z.file('xl/worksheets/sheet1.xml').async('string')).replace(/<sheetData[\s\S]*<\/sheetData>/, `<sheetData>${ids.map((id, k) => `<row r="${k + 1}"><c r="A${k + 1}" t="inlineStr"><is><t>id${id}:</t></is></c><c r="B${k + 1}" s="${k + 1}"><v>45355.5</v></c></row>`).join('')}</sheetData>`);
    z.file('xl/worksheets/sheet1.xml', hoja);
    fs.writeFileSync(path.join(out, 'fechas.xlsx'), await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })); console.log('  fechas.xlsx'); }

  // ---- HTML ----
  fs.mkdirSync(path.join(out, 'web', 'img'), { recursive: true });
  fs.writeFileSync(path.join(out, 'web', 'img', 'logo.png'), png(160, 80, (x, y) => [200, x * 255 / 160 | 0, y * 255 / 80 | 0]));
  fs.writeFileSync(path.join(out, 'web', 'estilo.css'), 'h1 { color: #1F3864; border-bottom: 2px solid #2F5496; } .caja { background: #FFF2CC; padding: 8px; border: 1px solid #BF9000; }');
  fs.writeFileSync(path.join(out, 'web', 'web.html'), `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Página con recursos</title>
<link rel="stylesheet" href="estilo.css"><link rel="stylesheet" href="https://example.invalid/remoto.css">
<style>@media print { .noprint { display: none } } table { border-collapse: collapse } td, th { border: 1px solid #444; padding: 4px 8px }</style>
<script>document.title = 'cambiado por JavaScript'; document.write('<p>ESTO SOLO SALE SI SE EJECUTA JAVASCRIPT</p>'); fetch('https://example.invalid/espia');</script></head>
<body><h1>Página de prueba con recursos</h1><div class="caja">Caja con estilo de un archivo local (estilo.css).</div>
<p>Imagen local: <img src="img/logo.png" width="160" alt="logo local"></p>
<p>Imagen remota (se debe bloquear): <img src="https://example.invalid/foto.jpg" width="160" height="80" alt="remota"></p>
<p>Fuera de la carpeta (se debe ignorar): <img src="../informe.docx" alt="fuera"></p>
<iframe src="https://example.invalid/marco" width="200" height="50"></iframe>
<table><tr><th>Producto</th><th>Importe</th></tr><tr><td>Lápices</td><td>1.234,56 €</td></tr><tr><td>Cuadernos</td><td>987,00 €</td></tr></table>
<p>Otros alfabetos: Привет, мир · 你好，世界 · こんにちは · ñandú, canción.</p><p class="noprint">Esto no se imprime.</p>
<p><a href="https://example.invalid/enlace">Un enlace externo (no se sigue)</a></p><div style="break-before:page">Segunda página (salto de CSS)</div></body></html>`);
  console.log('  web/web.html (+ estilo.css, img/logo.png)');
};
if (require.main === module) { const out = path.resolve(process.argv[2] || 'fixtures'); fs.mkdirSync(out, { recursive: true }); module.exports(out, (n, d) => { fs.writeFileSync(path.join(out, n), d); console.log('  ' + n + '  ' + (d.length / 1024).toFixed(0) + ' KB'); }); }
module.exports.helpers = { docx, p, tabla, fila, celda, sect, ref, zip, png };
