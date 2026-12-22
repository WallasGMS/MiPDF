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
  let sumaB = 0, sumaT = 0;
  for (const [f, e] of Object.entries(V)) {
    const t0 = Date.now(), r = await convertir(f, e.opciones), p = puntua(r.wb, e.tablas);
    sumaB += p.bien; sumaT += p.total;
    console.log(`${f.padEnd(20)} ${p.pct.toFixed(1).padStart(6)} %  (${p.bien}/${p.total} celdas, ${e.tablas.length} tablas, ${Date.now() - t0} ms)`);
    for (const x of p.fallos) console.log('    ' + x);
    ok(p.pct >= (f === 'tabla.pdf' ? 90 : 100) && r.tipadas.length === e.tablas.length, `${f}: ${p.pct.toFixed(1)} %, ${r.tipadas.length} tablas de ${e.tablas.length}`);
    if (r.wb) r.wb.eachSheet(ws => ws.eachRow(row => row.eachCell(c => { if (c.formula || (c.value && c.value.formula)) ok(false, f + ': hay una fórmula'); })));
    for (const x of r.tipadas) for (const a of x.tipada.avisos) console.log('    aviso: ' + a);
  }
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
