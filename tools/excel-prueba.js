'use strict';
// «PDF a Excel» (T11) sin app: node tools/excel-prueba.js <carpeta del equipo de pruebas>. Lee cada PDF con pdf.js y el mismo código que la app,
// escribe el .xlsx, lo vuelve a abrir con ExcelJS y compara CELDA A CELDA con la verdad conocida. Nota = celdas exactas / celdas esperadas o sobrantes.
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const lib = require(path.join(RAIZ, 'lib', 'pdf.min.js')); lib.GlobalWorkerOptions.workerSrc = path.join(RAIZ, 'lib', 'pdf.worker.min.js');
global.TAB = require(path.join(RAIZ, 'tablas.js')); const MDX = require(path.join(RAIZ, 'texto-md.js')), XN = require(path.join(RAIZ, 'excel-nucleo.js'));
const ExcelJS = require(path.join(RAIZ, 'lib', 'exceljs.min.js'));
for (const k of ['warn', 'log']) { const f = console[k]; console[k] = (...a) => { if (!/fetchStandardFontData|TT: /i.test(a.join(' '))) f(...a); }; }
const dir = process.argv[2]; if (!dir) { console.error('Uso: node tools/excel-prueba.js <carpeta del equipo de pruebas>'); process.exit(2); }
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.log('FALLO: ' + m); } };

async function convertir(f, op) {
  const doc = await lib.getDocument({data: new Uint8Array(fs.readFileSync(path.join(dir, f))), isEvalSupported: false}).promise, tablas = [];
  for (let i = 1; i <= doc.numPages; i++) { const m = await MDX.modelo(await doc.getPage(i), lib); tablas.push(...XN.pagina(m, i)); }
  const unidas = XN.unir(tablas), tipadas = unidas.map((t, i) => ({nombre: t.titulo || `Tabla ${i + 1} (p. ${t.pag})`, tipada: XN.tipar(t, op)}));
  if (!tipadas.length) return {wb: null, tipadas};
  const bytes = await XN.libro(ExcelJS, tipadas, 'hojas'); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(bytes));
  return {wb, tipadas, bytes};
}
const leida = c => {
  if (c.isMerged && c.master !== c) return null;
  const v = c.value;
  return v === null || v === undefined ? null : v instanceof Date ? {d: v.toISOString().slice(0, 10)} : v;
};
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9);
function puntua(wb, esperadas) {
  let bien = 0, total = 0; const fallos = [];
  const hojas = wb ? wb.worksheets : [];
  for (let h = 0; h < Math.max(hojas.length, esperadas.length); h++) {
    const ws = hojas[h], e = esperadas[h] || [];
    const R = Math.max(ws ? ws.rowCount : 0, e.length), C = Math.max(ws ? ws.columnCount : 0, ...e.map(f => f.length), 0);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const q = e[r] && e[r][c] !== undefined ? e[r][c] : null, v = ws ? leida(ws.getCell(r + 1, c + 1)) : null;
      if (q === null && v === null) continue;
      total++; if (igual(q, v)) bien++; else if (fallos.length < 6) fallos.push(`tabla ${h + 1} fila ${r + 1} col ${c + 1}: esperaba ${JSON.stringify(q)}, salió ${JSON.stringify(v)}`);
    }
  }
  return {bien, total, pct: total ? bien / total * 100 : 100, fallos};
}

(async () => {
  const V = JSON.parse(fs.readFileSync(path.join(dir, 'excel-verdad.json'), 'utf8'));
  let sumaB = 0, sumaT = 0; const callados = [];          // números o fechas distintos de lo esperado en una tabla SIN ningún aviso
  for (const [f, e] of Object.entries(V)) {
    const t0 = Date.now(), r = await convertir(f, e.opciones), p = puntua(r.wb, e.tablas);
    sumaB += p.bien; sumaT += p.total;
    console.log(`${f.padEnd(20)} ${p.pct.toFixed(1).padStart(6)} %  (${p.bien}/${p.total} celdas, ${e.tablas.length} tablas, ${Date.now() - t0} ms)`);
    for (const x of p.fallos) console.log('    ' + x);
    (r.wb ? r.wb.worksheets : []).forEach((ws, h) => ws.eachRow({includeEmpty: false}, (row, i) => row.eachCell((c, j) => {
      const v = leida(c), q = e.tablas[h] && e.tablas[h][i - 1] ? e.tablas[h][i - 1][j - 1] ?? null : null;
      if ((typeof v === 'number' || (v && v.d)) && !igual(q, v) && !r.tipadas[h].tipada.avisos.length) callados.push(`${f} hoja ${h + 1} ${c.address}: ${JSON.stringify(v)} en vez de ${JSON.stringify(q)}`);
    })));
    ok(p.pct >= (f === 'tabla.pdf' ? 90 : 100) && r.tipadas.length === e.tablas.length, `${f}: ${p.pct.toFixed(1)} %, ${r.tipadas.length} tablas de ${e.tablas.length}`);
    if (r.wb) r.wb.eachSheet(ws => ws.eachRow(row => row.eachCell(c => { if (c.formula || (c.value && c.value.formula)) ok(false, f + ': hay una fórmula'); })));
    for (const x of r.tipadas) for (const a of x.tipada.avisos) console.log('    aviso: ' + a);
  }
  ok(!callados.length, 'ningún número ni fecha cambiado sin aviso: ' + callados.slice(0, 5).join('; '));
  console.log(`TOTAL: ${(sumaB / sumaT * 100).toFixed(2)} % (${sumaB}/${sumaT} celdas)`);

  // ambigüedad: nada se convierte sin pruebas; con la opción del usuario, sí
  const en = await convertir('xl-en.pdf'), en2 = await convertir('xl-en.pdf', {fechas: 'mdy', numeros: 'punto'});
  ok(en.tipadas[0].tipada.avisos.some(a => /día\/mes o mes\/día/.test(a)) && en.tipadas[1].tipada.avisos.some(a => /miles o decimales/.test(a)), 'avisa de fechas y números ambiguos');
  ok(leida(en2.wb.worksheets[0].getCell('D2')).d === '2024-03-04' && en2.wb.worksheets[1].getCell('C2').value === 1200, 'con «mes/día» y «punto» los convierte');
  const es = await convertir('xl-es.pdf'), ws = es.wb.worksheets[0];
  ok(ws.getCell('E2').numFmt === '#,##0.00 "€"' && ws.getCell('F2').numFmt === '0%' && ws.getCell('D2').numFmt === 'dd/mm/yyyy', 'formatos: euros, porcentaje y fecha');
  ok(ws.views[0] && ws.views[0].ySplit === 1 && ws.getCell('A1').font.bold, 'cabecera en negrita y fija');
  const fo = await convertir('xl-formulas.pdf'); ok(fo.wb.worksheets[0].getCell('B2').numFmt === '@' && typeof fo.wb.worksheets[0].getCell('B2').value === 'string', '«=1+1» es texto con formato de texto');
  const una = await XN.libro(ExcelJS, es.tipadas, 'una'), w1 = new ExcelJS.Workbook(); await w1.xlsx.load(Buffer.from(una));
  ok(w1.worksheets.length === 1 && w1.worksheets[0].rowCount === 13, 'todo en una hoja: ' + w1.worksheets[0].rowCount + ' filas');

  { const {comprobar} = require('./ooxml-check'); const r = await comprobar(Buffer.from(es.bytes)); ok(!r.problemas.length, 'el .xlsx pasa ooxml-check: ' + r.problemas.join('; ')); }
  { const fr = (t, x0, y) => ({t, x0, x1: x0 + t.length * 5, y, s: 10});
    const t = XN.tipar({filas: [['Fecha'], ['13/01/2024'], ['01/13/2024'], ['02/03/2024']].map(f => f.map(x => ({t: x, span: 1, rs: 1})))});
    ok(t.filas.slice(1).every(f => f[0].tipo === 'texto') && /de los dos/.test(t.avisos.join()), 'fechas con los dos órdenes en la columna: todas como texto');
    const m = XN.manual([fr('uno dos', 10, 20), fr('tres', 10, 40), fr('cuatro', 80, 40)], {x0: 0, y0: 0, x1: 120, y1: 60}, [0, 30, 120]);
    ok(m.length === 2 && m[0][0].t === 'uno' && m[0][1].t === 'dos', 'tabla a mano: parte un texto que cruza una columna: ' + JSON.stringify(m.map(f => f.map(c => c.t)))); }

  { // revisión 17: variantes que no dependen de las fixtures
    const c = (t, extra) => ({t, span: 1, rs: 1, ...extra}), T = filas => ({filas: filas.map(f => f.map(t => c(t)))});
    const fr = (t, x0, y, s = 10) => ({t, x0, x1: x0 + t.length * 5, y, s});
    // texto pegado a la tabla que se queda fuera: se avisa
    const filas = [];
    for (let i = 0; i < 4; i++) filas.push(fr(i ? 'fila ' + i : 'Nombre', 50, 100 + i * 20), fr(i ? String(i * 7) : 'Valor', 200, 100 + i * 20));
    const pg = XN.pagina({w: 600, h: 800, frags: [...filas, fr('Saldo final acumulado del periodo', 50, 180)], segs: []}, 1);
    ok(pg.length === 1 && pg[0].sueltas === 1 && /1 línea junto a la tabla no se incluye/.test(XN.tipar(pg[0]).avisos.join()), 'avisa del texto pegado a la tabla que no se incluye');
    // tablas de páginas seguidas: distinta cabecera (cifras debajo, o negrita) no se une; continuación sin cabecera sí
    const base = (pag, f, extra) => ({pag, ph: 800, pw: 600, y0: pag === 1 ? 500 : 50, y1: pag === 1 ? 700 : 200, x0: 50, x1: 300, lim: [50, 200, 300], conLineas: true, titulo: '', sueltas: 0, ...T(f), ...extra});
    const a = base(1, [['Producto', 'Precio'], ['Lápiz', '2'], ['Goma', '3']]);
    ok(XN.unir([a, base(2, [['Empleado', 'Sueldo'], ['Ana', '900'], ['Beto', '950']])]).length === 2, 'páginas seguidas con otra cabecera: no se unen');
    ok(XN.unir([base(1, [['Fruta', 'Color'], ['Uva', 'verde']]), base(2, [['País', 'Capital'], ['Perú', 'Lima']], {negrita: true})]).length === 2, 'otra cabecera en negrita, todo texto: no se unen');
    ok(XN.unir([a, base(2, [['Regla', '4'], ['Tijera', '5']])]).length === 1, 'continuación sin cabecera: se une');
    ok(XN.unir([base(1, [['Nombre', 'Ciudad'], ['Ana', 'Cobán']]), base(2, [['Luis', 'Jalapa'], ['Eva', 'Sololá']])]).length === 1, 'continuación de solo texto: se une');
    // identificadores, numeraciones y monedas
    const t = XN.tipar(T([['Versión', 'Teléfonos', 'Nro. de boleta', 'Precio'], ['1.10', '22223333', '123456', '£ 4.50'], ['1.9', '44445555', '123457', '£ 7.00']]));
    ok(t.filas.slice(1).every(f => f.every(x => x.tipo === 'texto')) && /no se convierte/.test(t.avisos.join()), '«1.10» de versión, teléfonos, boletas y libras se quedan como texto');
    // letras que el PDF no sabe leer
    ok(/no permite leer/.test(XN.tipar(T([['Concepto', 'x'], ['Par\ufffdda', '2']])).avisos.join()), 'avisa de las letras ilegibles');
    // índice con puntos de relleno: no es una tabla
    const ind = [];
    ['Introducción', 'Método', 'Resultados', 'Cierre'].forEach((x, i) => ind.push(fr(x + ' .............', 50, 100 + i * 18), fr(String(i * 4 + 1), 300, 100 + i * 18)));
    ok(XN.pagina({w: 600, h: 800, frags: ind, segs: []}, 1).length === 0, 'un índice de capítulos no es una tabla');
  }

  { // revisión 18
    const c = t => ({t, span: 1, rs: 1}), base = (pag, f) => ({pag, ph: 800, pw: 600, y0: pag === 1 ? 500 : 50, y1: pag === 1 ? 700 : 200, x0: 50, x1: 300, lim: [50, 200, 300], conLineas: true, titulo: '', sueltas: 0, uid: pag, filas: f.map(x => x.map(c))});
    const a = base(1, [['Fruta', 'Color'], ['Uva', 'verde'], ['Kiwi', 'café']]), b = () => base(2, [['Perro', 'grande'], ['Gato', 'chico']]);
    const u = XN.unir([a, b()]);
    ok(u.length === 1 && /se ha unido a la anterior/.test(XN.tipar(u[0]).avisos.join()), 'dos tablas de solo texto en páginas seguidas: unidas CON aviso');
    ok(XN.unir([a, {...b(), aparte: true}]).length === 2, '«Separar» las deja aparte');
    const n = XN.unir([base(1, [['Pieza', 'Grosor'], ['a', '0.5'], ['b', '12.5']]), base(2, [['c', '1.234'], ['d', '3.780']])]);
    const q = XN.tipar(n[0]);
    ok(n.length === 1 && q.filas[3][1].tipo === 'texto' && /miles o decimales/.test(q.avisos.join()), 'la prueba decimal de una página no convierte la siguiente');
    const fr = (t, x0, y) => ({t, x0, x1: x0 + t.length * 5, y, s: 10});
    const m = XN.manual([fr('Caja', 10, 20), fr('5.00', 80, 20), fr('2,296.44', 80, 32)], {x0: 0, y0: 0, x1: 130, y1: 60}, [0, 60, 130]);
    ok(m.length === 2 && m[1][1].t === '2,296.44', 'a mano: un importe suelto queda en su fila');
    for (const s of ['1', '2,296.44', 'Q 12.50', '(250.00)', '15 %', '12/03/2024', '3 de abril de 2024', '- 4']) ok(TAB.esDato(s), `«${s}» es un dato`);
    for (const s of ['Sur', 'de Oriente', '2 cajas', 'Norte 5']) ok(!TAB.esDato(s), `«${s}» no es un dato`);
  }

  // revisión 19: PDF hechos aquí mismo, con varias letras y tamaños; interlineado = 1,3 × tamaño
  const PL = require(path.join(RAIZ, 'lib', 'pdf-lib.min.js'));
  async function deLineas(lineas, {letra = 'Helvetica', s = 10} = {}) {      // lineas = [[celda…] | null (línea en blanco) | {y: avance extra, c: [celdas], b: negrita}]
    const d = await PL.PDFDocument.create(), f = await d.embedFont(letra), fb = await d.embedFont(letra + '-Bold'), p = d.addPage([595, 842]); let y = 780;
    for (const l of lineas) {
      if (!l) { y -= s * 1.3; continue; }
      const c = l.c || l; y -= l.y || 0;
      c.forEach((t, i) => { if (t) p.drawText(t, {x: [50, 230, 380][i], y, size: s, font: l.b ? fb : f}); });
      y -= s * 1.3;
    }
    const doc = await lib.getDocument({data: await d.save()}).promise, u = XN.unir(XN.pagina(await MDX.modelo(await doc.getPage(1), lib), 1));
    return u.map(t => ({t, q: XN.tipar(t)}));
  }
  const cifras = x => x.q.filas.flat().filter(c => c.tipo === 'num' || c.tipo === 'fecha');
  const B = c => ({c, b: true});
  for (const [letra, s] of [['Helvetica', 9], ['Helvetica', 10], ['Helvetica', 11], ['Courier', 10]]) for (const col of [2, 3]) {
    const cs = f => f.slice(0, col), de = `${letra} ${s}, ${col} col`;
    const a = [B(cs(['Pieza', 'Grosor', 'Alta'])), ...[['Arandela', '0.5', '25/01/2025'], ['Placa', '2.75', '14/02/2025'], ['Viga', '12.5', '28/02/2025']].map(cs)];
    const h = [B(cs(['Municipio', 'Habitantes', 'Censo'])), ...[['Jalapa', '1.234', '03/04/2025'], ['Zacapa', '12.500', '05/06/2025'], ['Salamá', '3.780', '07/08/2025']].map(cs)];
    for (const [orden, partes] of [['directo', [a, h]], ['inverso', [h, a]]]) {
      const u = await deLineas([...partes[0], null, ...partes[1]], {letra, s});
      const dudosa = u.find(x => x.t.filas[0][0].t === 'Municipio');
      ok(u.length === 2 && dudosa && !cifras(dudosa).length && dudosa.q.avisos.length, `${de}, orden ${orden}: línea en blanco y cabecera separan las tablas (${u.length})`);
    }
    // cabecera con años: se corta; con cifras («Talla | 36 | 38») quizá no, pero la prueba de una no vale para la otra
    for (const cab of [['Cuenta', '2021', '2022'], ['Talla', '36', '38']]) {
      const u = await deLineas([...a, null, B(cs(cab)), cs(['Uno', '1.234', '1.500']), cs(['Dos', '12.500', '2.250']), cs(['Tres', '3.780', '4.125'])], {letra, s});
      const malas = u.flatMap(cifras).filter(c => [1.234, 3.78, 2.25, 4.125, 1.5].includes(c.v) || c.t === '12.500');
      ok(!malas.length && u.some(x => x.q.avisos.some(v => /miles o decimales/.test(v))), `${de}, cabecera «${cab[0]}»: lo ambiguo queda como texto con aviso`);
    }
    // grupos separados por espacio dentro de UNA tabla: no se corta
    const g = await deLineas([B(cs(['Producto', 'Precio', 'Alta'])), cs(['Clavo', '1.50', '25/01/2025']), cs(['Tuerca', '2.25', '26/01/2025']), null, cs(['Pala', '40.00', '27/01/2025']), cs(['Pico', '55.75', '28/01/2025']), null, cs(['Cubo', '12.10', '29/01/2025']), cs(['Soga', '8.40', '30/01/2025'])], {letra, s});
    ok(g.length === 1 && g[0].t.filas.length === 7 && cifras(g[0]).length === 6 * (col - 1), `${de}: grupos separados por espacio siguen en una tabla, con sus números (${g.length}, ${g[0] && g[0].t.filas.length})`);
  }
  { // separación amplia y regular, y filas de solo texto dentro de la tabla
    const amplia = [B(['Ref', 'Importe']), ...[1, 2, 3, 4].flatMap(i => [null, ['R' + i, i + '.50']])];
    const u = await deLineas(amplia); ok(u.length === 1 && cifras(u[0]).length === 4, 'separación amplia y regular: una sola tabla');
    const t = await deLineas([B(['Concepto', 'Estado']), ['Agua', '10.50'], ['Luz', '20.25'], ['Fianza', 'pendiente'], ['Gas', '30.75'], ['Basura', '5.10']]);
    ok(t.length === 1 && t[0].t.filas.length === 6, 'una fila de solo texto en medio no corta la tabla');
    // importe (o fecha) con texto debajo: no se pega
    for (const debajo of ['pendiente', 'IVA incl.']) {
      const w = await deLineas([B(['Cargo', 'Monto']), ['Alquiler del local', '2,024.40'], ['', debajo], ['Seguro', '310.00'], ['Aseo', '95.00']]);
      ok(w.length === 1 && cifras(w[0]).some(c => c.v === 2024.4) && !w[0].t.filas.flat().some(c => /2,024\.40 /.test(c.t)), `«${debajo}» bajo un importe queda aparte`);
    }
    // unión débil: se avisa; extracto normal (líneas de la descripción más juntas que los movimientos): no
    const lista = await deLineas([B(['Modelo', 'Precio']), ['Samsung S9', '100.00'], ['iPhone 15', ''], ['Motorola G', '80.00'], ['Nokia 3', '40.00']]);
    ok(lista.length === 1 && lista[0].q.avisos.some(a => /Se unió 1 línea/.test(a)), 'lista densa: la unión dudosa se avisa');
    const mov = [B(['Fecha', 'Descripción', 'Monto'])];
    for (let i = 1; i <= 4; i++) mov.push({c: [`0${i}/03/2024`, 'Transferencia a favor de', '10' + i + '.00'], y: 4}, ['', 'Comercial del Norte']);
    const x = await deLineas(mov);
    ok(x.length === 1 && x[0].t.filas.length === 5 && !x[0].q.avisos.some(a => /Se uni/.test(a)), 'extracto normal: se unen las dos líneas de la descripción, sin aviso');
    // línea «Nota», larga y a todo el ancho: se queda dentro de la tabla
    const n = await deLineas([B(['Artículo', 'Unidad', 'Precio']), ['Clavo', 'libra', '8.00'], ['Tornillo', 'ciento', '22.50'], ['NOTA: los precios no incluyen impuestos y pueden cambiar sin aviso.'], ['Tuerca', 'ciento', '18.00'], ['Arandela', 'ciento', '9.75']]);
    ok(n.length === 1 && n[0].t.filas.length === 6 && /^NOTA/.test(n[0].t.filas[3][0].t) && cifras(n[0]).length === 4, 'línea «Nota» dentro de la tabla: ' + n.length);
  }

  { // restos de T11: filas de una sola celda y cabecera en negrita muy pegada
    const solas = u => u.flatMap(x => x.q.avisos).filter(a => /sola celda/.test(a));
    const centrada = await deLineas([B(['Ref', 'Descripción', 'Monto']), ['A0', 'Pintura', '10.00'], {y: 8, c: ['', 'Servicio de mantenimiento']}, ['A1', 'preventivo de los equipos', '100.00'], ['', 'de la oficina central', ''], {y: 8, c: ['A2', 'Papelería', '20.00']}, {y: 8, c: ['A3', 'Limpieza', '35.00']}, {y: 8, c: ['A4', 'Vigilancia', '50.00']}]);
    ok(solas(centrada).length === 1 && /^1 fila/.test(solas(centrada)[0]), 'celda de varias líneas centrada: un solo aviso: ' + solas(centrada));
    const iban = await deLineas([B(['Nombre', 'Cuenta']), ['Ana', 'GT82 TRAJ 0102 0000'], ['', '0021 0029 0016'], ['Luis', 'GT20 AGRO 0000 0000'], ['', '0012 3456 7890'], ['Eva', 'GT11 BAGU 0101 0000']]);
    ok(solas(iban).length === 1 && /^2 filas/.test(solas(iban)[0]), 'IBAN partido: aviso: ' + solas(iban));
    const normal = await deLineas([B(['Concepto', 'Enero', 'Febrero']), ['Ingresos'], ['Ventas', '100.50', '120.25'], ['Rentas', '20.00', '25.00'], ['Gastos'], ['Sueldos', '80.00', '90.00'], ['Luz', '5.25', '6.75'], ['', '', '241.00']]);
    ok(!solas(normal).length, 'secciones y total final: sin aviso: ' + solas(normal));
    const pegada = await deLineas([B(['Pieza', 'Grosor']), ['Arandela', '0.5'], ['Placa', '2.75'], ['Viga', '12.5'], {y: 3, c: ['Municipio', 'Habitantes'], b: true}, ['Jalapa', '1.234'], ['Zacapa', '12.500'], ['Salamá', '3.780']]);
    const q = pegada.flatMap(x => x.q.filas.flat());
    ok(!q.some(c => c.tipo === 'num' && ['1.234', '12.500', '3.780'].includes(c.t)) && pegada.some(x => x.q.avisos.some(a => /miles o decimales/.test(a))), 'cabecera en negrita muy pegada: su columna no hereda el formato de la de arriba');
  }

  // marcos de página (ronda 25): al Excel solo van las tablas de verdad, cada dato una vez
  for (const [f, esperadas] of [['marco', 1], ['sin-tabla', 0], ['parcial', 1], ['banda', 1], ['doble', 1], ['dos-tablas', 2]]) {
    const {wb} = await convertir(`word-marco-${f}.pdf`);
    const hojas = (wb ? wb.worksheets : []).map(ws => { const v = []; ws.eachRow(r => r.eachCell(c => { if (c.master === c && c.value !== null) v.push(String(c.value)); })); return v.join('|'); });
    const quiero = ['Zona|Visitas|Horas|Norte|14|62|Sur|9|41|Centro|21|88', 'Equipo|Altas|Bajas|Rojo|7|2|Verde|5|3'].slice(0, esperadas);
    ok(f === 'banda' ? quiero.every(q => hojas.includes(q)) : JSON.stringify(hojas) === JSON.stringify(quiero), `marco ${f}: en Excel, las tablas de verdad: ${JSON.stringify(hojas).slice(0, 200)}`);
  }

  // tablas dentro de tablas (rondas 26 y 27): en Excel cada una es una hoja que el usuario elige; no puede faltar ninguna
  for (const [f, tiene] of [['tablas-anidadas', ['Codigo|Pieza|Precio|Estado', 'Nombre|Ana Prueba']], ['anidada-pagina', ['Zona|Visitas|Norte|14|Sur|9']], ['anidada-cuadrantes', ['Zona|Visitas|Norte', 'Equipo|Altas|Rojo']], ['anidada-ficha', ['Cliente|Muebles', 'Zona|Visitas|Norte']], ['anidada-triple', ['Proyecto|Norte', 'Fase|Uno', 'Equipo|Altas']]]) {
    const {wb} = await convertir(`word-${f}.pdf`), hojas = (wb ? wb.worksheets : []).map(ws => { const v = []; ws.eachRow(r => r.eachCell(c => { if (c.master === c && c.value !== null) v.push(String(c.value)); })); return v.join('|'); });
    ok(tiene.every(x => hojas.some(h => h.startsWith(x))), `${f}: ninguna tabla falta en Excel: ${JSON.stringify(hojas).slice(0, 400)}`);
  }

  // nombres de hoja
  const u = new Set();
  ok(XN.nombreHoja('Ventas: 2024/2025 [final]?*', u) === 'Ventas 2024 2025 final', 'quita los caracteres prohibidos');
  ok(XN.nombreHoja('a'.repeat(50), u).length === 31 && XN.nombreHoja('A'.repeat(50), u).length === 31 && u.size === 3, '31 caracteres y sin repetidos (sin distinguir mayúsculas)');
  ok(XN.nombreHoja('\'\'', u) === 'Tabla' && XN.nombreHoja('History', u) === 'History 1', 'vacío y «History»');

  // lectura de números: lo que NO es un número
  for (const s of ['1.2.3', '192.168.0.1', '5555-1234', '12/34', '1 234', '502 123 456', '007,5', '1,23,456', 'Q', '--5', '(5', '1e5', 'N/A']) ok(!XN.leerNumero(s), `«${s}» no es un número`);
  for (const [s, dec] of [['1.234,5', ','], ['1,234.5', '.'], ['0,125', ','], ['1234.567', '.'], ['12,5', ',']]) ok(XN.leerNumero(s).dec === dec, `«${s}» demuestra decimal «${dec}»`);
  for (const s of ['1.234', '12,500', '999.000']) ok(XN.leerNumero(s).dudoso, `«${s}» es dudoso`);
  console.log(`${n - mal} de ${n} comprobaciones bien`);
})().catch(e => { console.error(e); process.exit(1); });
