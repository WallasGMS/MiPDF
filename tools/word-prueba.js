'use strict';
// «PDF a Word» (T12) sin app: node tools/word-prueba.js <carpeta del equipo de pruebas>. Convierte TODOS los PDF de la carpeta en los dos modos y compara,
// página a página, el texto del PDF (leído aparte, con pdf.js) con el del .docx (cuerpo, listas, encabezados y pies). Además: paquete correcto, enlaces, imágenes, metadatos.
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const lib = require(path.join(RAIZ, 'lib', 'pdf.min.js')); lib.GlobalWorkerOptions.workerSrc = path.join(RAIZ, 'lib', 'pdf.worker.min.js');
const JSZip = require(path.join(RAIZ, 'lib', 'jszip.min.js'));
global.TAB = require(path.join(RAIZ, 'tablas.js')); const MDX = global.MDX = require(path.join(RAIZ, 'texto-md.js')), WN = require(path.join(RAIZ, 'word-nucleo.js'));
const {comprobar} = require('./ooxml-check');
for (const k of ['warn', 'log']) { const f = console[k]; console[k] = (...a) => { if (!/fetchStandardFontData|TT: |^Warning/i.test(a.join(' '))) f(...a); }; }
const dir = process.argv[2]; if (!dir) { console.error('Uso: node tools/word-prueba.js <carpeta del equipo de pruebas>'); process.exit(2); }
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.log('FALLO: ' + m); } };

const abre = f => lib.getDocument({data: new Uint8Array(fs.readFileSync(path.join(dir, f))), isEvalSupported: false}).promise;
// lo que se VE en cada página, sin pasar por el código de la app
async function esperado(doc) {
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({scale: 1}), tc = await p.getTextContent(); const s = [];
    const vistos = [];                                   // negrita «falsa»: el mismo texto dibujado dos veces casi en el mismo sitio se lee una vez
    for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const m = lib.Util.transform(vp.transform, it.transform), alto = Math.hypot(m[2], m[3]);
      if (vistos.some(v => v[0] === it.str && Math.abs(v[1] - m[4]) < 1 && Math.abs(v[2] - m[5]) < 1)) continue; vistos.push([it.str, m[4], m[5]]);
      const girado = Math.abs(m[1]) > Math.abs(m[0]) * .2 || m[0] <= 0, cx = m[4] + it.width / 2, cy = m[5] - alto * .3;
      if (girado || (cx > -1 && cx < vp.width + 1 && cy > -1 && cy < vp.height + 1)) s.push(it.str.replace(/\u0000/g, '\ufffd')); }
    for (const a of await p.getAnnotations({intent: 'display'})) {
      if (a.subtype === 'FreeText') s.push((a.contentsObj && a.contentsObj.str) || '');
      if (a.subtype === 'Widget' && !(a.annotationFlags & 34)) s.push(     // los ocultos (Hidden, NoView) no se ven: no se esperan
        a.checkBox || a.radioButton ? ((a.checkBox ? a.fieldValue && a.fieldValue !== 'Off' : a.fieldValue === a.buttonValue) ? '\u2612' : '\u2610') : a.fieldType === 'Tx' && !(a.fieldFlags & 8192) ? String(a.fieldValue || '') : a.fieldType === 'Ch' ? [].concat(a.fieldValue || []).join(', ') : '');
    }
    out.push(s.join(' '));
  }
  return out;
}
const sinXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const textoDe = x => [...x.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(m => sinXml(m[1])).join(' ');
// texto de cada sección del .docx, con las marcas de sus listas y su encabezado y pie
async function escrito(bytes) {
  const z = await JSZip.loadAsync(bytes), lee = async f => z.file(f) ? z.file(f).async('string') : '';
  const doc = await lee('word/document.xml'), num = await lee('word/numbering.xml'), rels = await lee('word/_rels/document.xml.rels');
  const destino = new Map([...rels.matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)].map(m => [m[1], sinXml(m[2])]));
  const listas = new Map([...num.matchAll(/<w:abstractNum w:abstractNumId="(\d+)">([\s\S]*?)<\/w:abstractNum>/g)].map(m => [m[1], new Map([...m[2].matchAll(/<w:lvl w:ilvl="(\d+)"><w:start w:val="(\d+)"\/><w:numFmt w:val="(\w+)"\/><w:lvlText w:val="([^"]*)"/g)].map(l => [l[1], {sig: +l[2], fmt: l[3], texto: sinXml(l[4])}]))]));
  const partes = doc.split(/<w:sectPr>/), secs = [];
  for (let k = 1; k < partes.length; k++) {
    const fin = partes[k].indexOf('</w:sectPr>'), sect = partes[k].slice(0, fin);
    // lo que va antes del sectPr (incluido el párrafo que lo lleva) es de esta página
    const antes = k === 1 ? partes[0] : partes[k - 1].slice(partes[k - 1].indexOf('</w:sectPr>') + 11);
    const despues = k < partes.length - 1 ? partes[k].slice(fin + 11, partes[k].indexOf('</w:p>', fin) + 6) : '';
    let cuerpo = antes + despues;
    if (k > 1) { const prevFin = partes[k - 1].indexOf('</w:p>', partes[k - 1].indexOf('</w:sectPr>')); if (prevFin >= 0) cuerpo = partes[k - 1].slice(prevFin + 6) + despues; }
    const marcas = [];
    for (const m of cuerpo.matchAll(/<w:ilvl w:val="(\d+)"\/><w:numId w:val="(\d+)"\/>/g)) { const l = listas.get(m[2]).get(m[1]), v = l.sig++; marcas.push(l.fmt === 'bullet' ? l.texto : l.texto.replace(/%\d/, l.fmt === 'decimal' ? v : String.fromCharCode((l.fmt === 'upperLetter' ? 64 : 96) + v))); }
    let extra = '';
    for (const m of sect.matchAll(/<w:(header|footer)Reference [^>]*r:id="(rId\d+)"/g)) extra += ' ' + textoDe(await lee('word/' + destino.get(m[2])));
    secs.push({texto: textoDe(cuerpo) + ' ' + marcas.join(' ') + extra, cuerpo, sect});
  }
  return {secs, doc, rels, z};
}
const letras = s => { const m = new Map(); for (const c of s.replace(/[\s\u00AD-]/g, '')) m.set(c, (m.get(c) || 0) + 1); return m; };
const difiere = (a, b) => { const x = letras(a), y = letras(b), d = []; for (const c of new Set([...x.keys(), ...y.keys()])) if ((x.get(c) || 0) !== (y.get(c) || 0)) d.push(`${c}:${x.get(c) || 0}→${y.get(c) || 0}`); return d.slice(0, 8).join(' '); };

async function convertir(doc, modo, imagenes = []) {
  const modelos = [];
  for (let i = 1; i <= doc.numPages; i++) { const m = await MDX.modelo(await doc.getPage(i), lib, {todo: true}); m.n = i; modelos.push(m); }
  const pags = WN.preparar(modelos);
  const r = modo === 'editable' ? await WN.editable(JSZip, pags, imagenes) : await WN.igual(JSZip, pags);
  return {...r, pags, avisos: WN.avisos(pags, r.an, modo)};
}

(async () => {
  let docs = 0, paginas = 0; const saltados = [];
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.pdf')).sort()) {
    let doc, quiero; try { doc = await abre(f); quiero = await esperado(doc); } catch (e) { saltados.push(f); continue; }
    docs++; paginas += doc.numPages;
    for (const modo of ['editable', 'igual']) {
      const t0 = Date.now(), r = await convertir(doc, modo), ms = Date.now() - t0;
      const c = await comprobar(Buffer.from(r.bytes)); ok(!c.problemas.length, `${f} (${modo}): ${c.problemas.slice(0, 3).join('; ')}`);
      const w = await escrito(r.bytes);
      ok(w.secs.length === doc.numPages, `${f} (${modo}): ${w.secs.length} secciones de ${doc.numPages} páginas`);
      const malas = quiero.map((q, i) => [i + 1, difiere(q, w.secs[i] ? w.secs[i].texto : '')]).filter(x => x[1]);
      ok(!malas.length, `${f} (${modo}): texto distinto en ${malas.length} páginas; p. ${malas.slice(0, 3).map(x => x[0] + ' [' + x[1] + ']').join(', ')}`);
      ok(!WN.falta(r.pags, r.texto).length, `${f} (${modo}): la comprobación interna ve diferencias`);
      if (f === 'word-30.pdf') { console.log(`30 páginas (${modo}): ${ms} ms, ${(r.bytes.length / 1024).toFixed(0)} KB`); ok(ms < 15000, '30 páginas en < 15 s'); }
      if (f === 'grande.pdf') console.log(`${doc.numPages} páginas (${modo}): ${ms} ms, ${(r.bytes.length / 1024).toFixed(0)} KB`);
    }
  }
  console.log(`${docs} PDF, ${paginas} páginas, en los dos modos. Sin abrir (cifrados o dañados): ${saltados.join(', ') || 'ninguno'}`);

  { const r = await convertir(await abre('word-informe.pdf'), 'editable'), w = await escrito(r.bytes);
    ok((w.doc.match(/<w:pStyle w:val="Ttulo1"\/>/g) || []).length === 3 && (w.doc.match(/<w:pStyle w:val="Ttulo2"\/>/g) || []).length === 3, 'títulos como Título 1 y 2');
    ok((w.doc.match(/<w:numPr>/g) || []).length === 21 && /w:numFmt w:val="decimal"\/><w:lvlText w:val="%1\."/.test(await w.z.file('word/numbering.xml').async('string')) && /lowerLetter"\/><w:lvlText w:val="%1\)"/.test(await w.z.file('word/numbering.xml').async('string')), 'listas reales: numeradas, viñetas y letras');
    ok(Object.keys(w.z.files).filter(x => /^word\/header\d/.test(x)).length === 3 && /Informe anual/.test(await w.z.file('word/header1.xml').async('string')) && /Página 2 de 3/.test(await w.z.file('word/footer2.xml').async('string')) && !/Informe anual|Página \d de 3/.test(textoDe(w.doc)), 'encabezado y pie de Word, cada página con su texto');
    ok(/situación económica/.test(textoDe(w.doc)) && r.unidas.length === 3, 'guion de fin de línea unido y contado');
    ok(/1\.234,50/.test(textoDe(w.doc)) && /03\/04\/2025/.test(textoDe(w.doc)) && /00123/.test(textoDe(w.doc)), 'cifras, fechas y códigos tal cual'); }
  { const r = await convertir(await abre('word-objetos.pdf'), 'editable'), w = await escrito(r.bytes);
    ok(/Sitio de ejemplo<\/w:t><\/w:r><\/w:hyperlink><w:r><w:br\/><\/w:r>/.test(w.doc), 'líneas cortas seguidas: se conservan los saltos de línea'); }
  { const r = await convertir(await abre('word-informe.pdf'), 'igual'), w = await escrito(r.bytes), m = /<w:framePr [^>]*w:x="(\d+)" w:y="(\d+)"/.exec(w.doc);
    ok(m && +m[1] === 1200 && Math.abs(+m[2] / 20 - (842 - 810 - 9 * .92)) < 1, 'igual que el PDF: el primer marco está donde la línea del PDF: ' + (m && m.slice(1))); }
  { const r = await convertir(await abre('word-columnas.pdf'), 'editable'), x = textoDe((await escrito(r.bytes)).doc);
    ok(x.indexOf('izquierda 18') < x.indexOf('derecha 1:') && r.avisos.some(a => /columnas/.test(a)), 'columnas: primero una y luego otra, con aviso'); }
  // ORDEN: las palabras inventadas deben salir en su sucesión, en Word y en Markdown
  { const {pal} = require('./fixtures/generar-word'), num = new Map(Array.from({length: 1000}, (_, i) => [pal(i), i]));
    const orden = t => { const v = (t.match(/[a-z]+/g) || []).map(w => num.get(w)).filter(x => x !== undefined); return {n: v.length, max: Math.max(...v) + 1, saltos: v.filter((x, i) => i && x !== v[i - 1] + 1).length}; };
    for (const f of fs.readdirSync(dir).filter(x => /^word-orden-/.test(x))) {
      const r = await convertir(await abre(f), 'editable'), w = await escrito(r.bytes), o = orden(textoDe(w.doc)), md = orden(MDX.aMarkdown(MDX.analizar(r.pags.map(p => ({...p})), {}), {}));
      const tablas = (w.doc.match(/<w:tbl>/g) || []).length, seguro = r.avisos.some(a => /una columna detrás de otra|va al final/.test(a)), duda = r.avisos.some(a => /mezclado/.test(a));
      console.log(`${f}: ${o.n} palabras, ${o.saltos} saltos en Word, ${md.saltos} en Markdown${tablas ? ', ' + tablas + ' tablas' : ''}${duda ? ', aviso de duda' : ''}`);
      ok(o.n === o.max && o.saltos <= (/izq/.test(f) ? 1 : 0) && md.saltos <= (/izq/.test(f) ? 1 : 0) && (!tablas || /flota/.test(f)), `${f}: orden de lectura`);
      ok(seguro && !duda, `${f}: aviso de columnas`);
      if (!/lateral|flota|parrafos|html/.test(f)) ok((w.doc.match(/<w:br\/>/g) || []).length <= 3, `${f}: sin saltos de línea dentro de las columnas (${(w.doc.match(/<w:br\/>/g) || []).length})`);
    } }
  { const r = await convertir(await abre('word-fiel.pdf'), 'editable'), w = await escrito(r.bytes), t = textoDe(w.doc);
    ok((w.doc.match(/<w:pStyle w:val="Ttulo\d"\/>/g) || []).length === 2, 'título y apartado numerado, separados');
    ok(/franco-\s?alemán/.test(t) && /información/.test(t) && r.guardadas.join() === 'franco-alemán' && r.unidas.join() === 'información', 'guion real conservado, el de sílaba quitado: ' + [r.guardadas, r.unidas]);
    ok(/<w:vertAlign w:val="superscript"\/><\/w:rPr><w:t[^>]*>2</.test(w.doc), 'superíndice');
    ok((t.match(/Negrita/g) || []).length === 1, 'negrita falsa: una sola vez');
    ok(!/<w:hyperlink/.test(w.doc) && /Dirección rota/.test(t), 'dirección mal formada: texto sin enlace'); }
  // textos separados en la misma línea: nunca una sola frase, con su salto y aviso desde la primera
  { const r = await convertir(await abre('word-firmas.pdf'), 'editable'), w = await escrito(r.bytes), x = w.doc.replace(/<w:tab\/>/g, '<w:t>\u21e5</w:t>').replace(/<w:br\/>|<\/w:p>/g, '<w:t>\u00b6</w:t>'), t = textoDe(x).replace(/ ?([\u21e5\u00b6]) ?/g, '$1');
    for (const [a, b] of [['Ana Ruiz Soto', 'Luis Mora Paz'], ['Directora general', 'Gerente de compras'], ['Carmen Gil', 'Pedro Sanz'], ['con su texto normal', 'Nota: urgente']]) ok(t.includes(a + '\u21e5' + b), `separados con tabulador: ${a} | ${b}`);
    ok(/Luis Mora Paz\u00b6Directora general/.test(t) && /urgente\u00b6hasta el final/.test(t) && r.separados.join() === '1', 'salto entre esas líneas y aviso: ' + r.separados);
    const md = MDX.aMarkdown(MDX.analizar(r.pags, {})), txt = MDX.aTexto(MDX.analizar(r.pags, {}));
    ok(!/Soto Luis|general Gerente|Gil Pedro|normal Nota/.test(md.replace(/[^\S\u2003]+/g, ' ')) && /Ana Ruiz Soto \u2003\u2003 Luis Mora Paz\\\nDirectora general/.test(md) && /Carmen Gil\tPedro Sanz/.test(txt), 'Markdown y texto: tampoco se juntan: ' + JSON.stringify(md.slice(0, 160))); }
  { const r = await convertir(await abre('word-indice.pdf'), 'editable'), w = await escrito(r.bytes);
    ok(!r.separados.length && !/<w:tab\/>/.test(w.doc), 'índice y texto justificado: ni tabulador ni aviso: ' + r.separados); }
  { const r = await convertir(await abre('word-codigos.pdf'), 'editable'), t = textoDe((await escrito(r.bytes)).doc).replace(/\s+/g, ' '), md = MDX.analizar(r.pags, {}), m = MDX.aMarkdown(md);
    for (const [nom, s] of [['Word', t], ['Markdown', m]]) ok(/AB-12 /.test(s) && /555-200 /.test(s) && /X-200 /.test(s) && /franco-\s?alemán/.test(s), `${nom}: guion pegado a un carácter, sin espacio; compuesto conservado: ${s.slice(0, 250)}`);
    ok(md.guardadas.join() === 'franco-alemán' && !md.unidas.length, 'Markdown cuenta lo que une y lo que conserva: ' + [md.unidas, md.guardadas]); }
  { const r = await convertir(await abre('word-canal8.pdf'), 'editable');
    ok(r.avisos.some(a => /mezclado/.test(a)) && !r.avisos.some(a => /una columna detrás de otra/.test(a)), 'canal de 8 pt: aviso de mezcla: ' + r.avisos.join(' | ').slice(0, 200)); }
  { for (const f of ['word-orden-tres.pdf', 'word-orden-tres-titulo.pdf']) { const r = await convertir(await abre(f), 'editable'); ok(!r.avisos.some(a => /va al final/.test(a)), f + ': tres columnas no son un recuadro lateral'); } }
  { const r = await convertir(await abre('word-paginas.pdf'), 'editable'), w = await escrito(r.bytes), tam = w.secs.map(s => /<w:pgSz w:w="(\d+)" w:h="(\d+)"/.exec(s.sect).slice(1, 3).map(Number));
    ok(JSON.stringify(tam) === '[[8400,11900],[16840,11900],[10000,14000],[11900,16840],[16840,11900]]', 'cada página con su tamaño (girada y recortada incluidas): ' + JSON.stringify(tam));
    ok(r.avisos.some(a => /girado/.test(a)) && /BORRADOR/.test(textoDe(w.doc)) && !/Escondido/.test(textoDe(w.doc)), 'texto girado incluido y avisado; el que queda fuera del recorte no se copia'); }
  { const doc = await abre('word-objetos.pdf'), dato = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const modelo = await MDX.modelo(await doc.getPage(1), lib, {todo: true}), [a, b] = modelo.imgs;
    const r = await convertir(doc, 'editable', [a, b].map(q => ({pag: 1, ext: 'png', data: dato.slice(), x0: null, w: 150, h: 100}))), w = await escrito(r.bytes);
    ok(Object.keys(w.z.files).filter(x => /^word\/media\//.test(x)).length === 1 && (w.doc.match(/<pic:pic>/g) || []).length === 2, 'la misma imagen entra una vez y se ve dos');
    const fuera = [...w.rels.matchAll(/Target="([^"]+)" TargetMode="External"/g)].map(m => sinXml(m[1]));
    ok(fuera.length === 2 && fuera.includes('https://ejemplo.invalid/a?b=1&c=2') && fuera.includes('mailto:nadie@ejemplo.invalid'), 'solo enlaces http, https y mailto: ' + fuera);
    ok(/Ana &lt;López&gt; &amp; &quot;hijos&quot;/.test(w.doc) && /☒/.test(w.doc) && r.avisos.some(a => /formulario/.test(a)), 'campos rellenos como texto, con aviso');
    const core = await w.z.file('docProps/core.xml').async('string'); ok(/<dc:creator>Mi PDF<\/dc:creator>/.test(core) && !/[A-Z]:\\|Users|<dc:title>/.test(core), 'metadatos sin rutas ni nombres'); }
  { const r = await convertir(await abre('tabla.pdf'), 'editable'), w = await escrito(r.bytes);
    ok((w.doc.match(/<w:tbl>/g) || []).length === 3 && /<w:gridSpan w:val="2"\/>/.test(w.doc), 'tres tablas reales, con celdas combinadas'); }
  { const r = await convertir(await abre('xl-combinadas.pdf'), 'editable'), w = await escrito(r.bytes);
    ok(/<w:vMerge w:val="restart"\/>/.test(w.doc) && /<w:vMerge\/>/.test(w.doc), 'celdas combinadas hacia abajo'); }
  // marcos de página (ronda 25): solo salen como tabla las tablas de verdad, y el texto sale una vez, en Word y en Markdown
  { const celdas = x => [...x.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map(t => [...t[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(c => textoDe(c[0])).join('|'));
    const zona = 'Zona|Visitas|Horas|Norte|14|62|Sur|9|41|Centro|21|88', equipo = 'Equipo|Altas|Bajas|Rojo|7|2|Verde|5|3';
    for (const [f, esperadas] of [['marco', [zona]], ['sin-tabla', []], ['parcial', [zona]], ['banda', [zona]], ['doble', [zona]], ['dos-tablas', [zona, equipo]]].map(([a, b]) => [`word-marco-${a}.pdf`, b])) {
      const doc = await abre(f), r = await convertir(doc, 'editable'), w = await escrito(r.bytes), t = celdas(w.doc);
      ok(JSON.stringify(t) === JSON.stringify(esperadas), `${f}: las tablas son las de verdad: ${JSON.stringify(t).slice(0, 200)}`);
      const md = MDX.aMarkdown(MDX.analizar(r.pags.map(p => ({...p})), {tablas: true}), {}).replace(/[#*|\\]|-{3,}|:-+|-+:/g, ''), q = (await esperado(doc))[0];
      ok(!difiere(q.replace(/[#*|\\]/g, ''), md), `${f}: Markdown, letra por letra: ${difiere(q.replace(/[#*|\\]/g, ''), md)}`);
    }
    const t = celdas((await escrito((await convertir(await abre('word-tablas-reales.pdf'), 'editable')).bytes)).doc), larga = (j, i) => `una celda con bastante texto repartido en varias lineas, la numero ${j}${i} del cuadro`;
    ok(JSON.stringify(t) === JSON.stringify(['Lunes|Martes|Jueves', 'Primero|Segundo|Tercero|Cuarto', [larga(0, 0), larga(0, 1), larga(1, 0), larga(1, 1)].join('|'), 'Aviso: este recuadro es una tabla de una sola celda.']), 'una fila, una columna, celdas largas y recuadro siguen siendo tablas: ' + JSON.stringify(t));
    const a = celdas((await escrito((await convertir(await abre('word-tablas-anidadas.pdf'), 'editable')).bytes)).doc).map(x => x.replace(/ /g, ''));
    const piezas = 'Codigo|Pieza|Precio|Estado|' + Array.from({length: 12}, (_, i) => `R${i + 1}|Recambio${i + 1}|${i + 3},50|${i === 4 ? 'A7' : 'Bien'}`).join('|');
    ok(JSON.stringify(a) === JSON.stringify([piezas, 'Nombre|AnaPrueba|NIF|00000000T|Ciudad|Lugo']), 'tablita y casillas dentro de una celda: la tabla de fuera sigue entera y nada se repite: ' + JSON.stringify(a));
    const Z = 'Zona|Visitas|Norte|14|Sur|9', E = 'Equipo|Altas|Rojo|7|Verde|5';
    for (const [f, tiene, no] of [['pagina', [Z], ['Procedimiento']], ['cuadrantes', [Z, Z, E, E], ['Tercero']], ['ficha', ['Cliente|', 'Fecha|Marzo', 'Total|32,80', 'Pago|Contado'], []], ['triple', ['Proyecto|Norte', 'Estado|Abierto'], []]]) {
      const doc = await abre(`word-anidada-${f}.pdf`), r = await convertir(doc, 'editable'), w = await escrito(r.bytes), t = celdas(w.doc), todo = t.join('//');
      ok(tiene.every(x => todo.split(x).length - 1 >= tiene.filter(y => y === x).length) && !no.some(x => todo.includes(x)), `anidada ${f}: ${JSON.stringify(t)}`);
      const q = (await esperado(doc))[0].replace(/\s/g, ''), s = textoDe(w.doc).replace(/\s/g, ''); ok([...q].sort().join('') === [...s].sort().join(''), `anidada ${f}: ni una letra de más o de menos`);
    } }
  { const r = await convertir(await abre('escaneado.pdf'), 'editable'); ok(r.pags.every(p => !p.frags.length), 'escaneado: sin texto (la app ofrece el OCR)'); }
  console.log(`${n - mal} de ${n} comprobaciones bien`);
})().catch(e => { console.error(e); process.exit(1); });
