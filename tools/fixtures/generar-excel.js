'use strict';
// Equipo de pruebas de «PDF a Excel» (T11): PDF SINTÉTICOS con la verdad conocida celda por celda (excel-verdad.json).
// Lo llama generar.js (o: node tools/fixtures/generar-excel.js <carpeta>).
const fs = require('fs'), path = require('path');
const PL = require(path.join(__dirname, '..', '..', 'lib', 'pdf-lib.min.js'));
const { PDFDocument, StandardFonts, rgb, degrees } = PL;

const D = s => ({ d: s });                                  // fecha esperada
const negro = rgb(0, 0, 0);
async function nuevo() { const d = await PDFDocument.create(); return { d, f: await d.embedFont(StandardFonts.Helvetica), fb: await d.embedFont(StandardFonts.HelveticaBold) }; }
// filas = [[celda]]; celda = 'texto' (se espera igual) | [texto, esperado]
const texto = c => Array.isArray(c) ? c[0] : c, espera = c => { const v = Array.isArray(c) ? c[1] : c; return v === '' ? null : v; };
const verdad = filas => filas.map(f => f.map(espera));
// dibuja una tabla: x, y = esquina superior; anchos; alto de fila. estilo: 'lineas' | 'nada' | 'marco' (marco, cabecera y columnas) ; der = columnas alineadas a la derecha
function tabla(p, k, filas, { x = 50, y, anchos, alto = 20, estilo = 'lineas', der = [], tam = 10, cab = 1 }) {
  const xs = [x]; for (const a of anchos) xs.push(xs[xs.length - 1] + a);
  const R = filas.length, linea = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: .7, color: negro });
  filas.forEach((f, r) => f.forEach((c, j) => {
    const t = texto(c); if (!t) return; const font = r < cab ? k.fb : k.f, w = font.widthOfTextAtSize(t, tam);
    p.drawText(t, { x: der.includes(j) && r >= cab ? xs[j + 1] - 5 - w : xs[j] + 5, y: y - r * alto - alto + 6, size: tam, font });
  }));
  if (estilo === 'lineas') { for (let r = 0; r <= R; r++) linea(x, y - r * alto, xs[xs.length - 1], y - r * alto); for (const q of xs) linea(q, y, q, y - R * alto); }
  if (estilo === 'marco') { for (const r of [0, cab, R]) linea(x, y - r * alto, xs[xs.length - 1], y - r * alto); for (const q of xs) linea(q, y, q, y - R * alto); }
}

module.exports = async function generarExcel(out, guardar) {
  const V = {};
  const pon = async (nombre, k, tablas, opciones) => { V[nombre] = { tablas, ...(opciones ? { opciones } : {}) }; guardar(nombre, await k.d.save()); };
  const pag = k => k.d.addPage([595, 842]);

  { // tipos en español: coma decimal, euros, porcentajes, fechas día/mes, códigos con ceros, teléfonos, identificadores largos
    const k = await nuevo(), p = pag(k);
    p.drawText('Ventas del mes', { x: 50, y: 790, size: 13, font: k.fb });
    const t = [['Código', 'Cliente', 'Teléfono', 'Fecha', 'Importe', 'IVA'],
      ['00123', 'Ana López', '5555-1234', ['15/03/2024', D('2024-03-15')], ['1.234,56 €', 1234.56], ['12 %', .12]],
      ['00007', 'Luis Pérez', '+502 2222 3333', ['03/04/2024', D('2024-04-03')], ['987,00 €', 987], ['5,5%', .055]],
      ['01500', 'Marta Ruiz', '41234567', ['28/02/2024', D('2024-02-28')], ['-45,50 €', -45.5], ['0 %', 0]],
      ['00090', 'Pedro Sol', '5551 0000', ['01/12/2023', D('2023-12-01')], ['12.345.678,90 €', 12345678.9], ['100 %', 1]]];
    tabla(p, k, t, { y: 775, anchos: [60, 100, 100, 75, 100, 50], der: [4, 5] });
    p.drawText('Identificadores', { x: 50, y: 640, size: 13, font: k.fb });
    const u = [['DPI', 'Número largo', 'Cantidad', 'Peso'],
      ['2547896321456', '12345678901234567890', ['1.200', 1200], ['1,5', 1.5]],
      ['1987456320101', '4111111111111111', ['35', 35], ['12,25', 12.25]],
      ['3012456789012', '00000000000000001', ['12.500', 12500], ['0,125', .125]],
      ['1111222233334', '98765432109876543', ['3.000.000', 3000000], ['1.000,5', 1000.5]]];
    tabla(p, k, u, { y: 625, anchos: [110, 150, 90, 90], der: [2, 3] });
    await pon('xl-es.pdf', k, [verdad(t), verdad(u)]); }

  { // formato inglés sin líneas: $ y Q, paréntesis, fechas ambiguas (se quedan como texto) y enteros con un solo separador (ambiguos)
    const k = await nuevo(), p = pag(k);
    p.drawText('Quarterly report', { x: 50, y: 790, size: 13, font: k.fb });
    const t = [['Item', 'Price', 'Balance', 'Date'],
      ['Alpha', ['$1,234.56', 1234.56], ['(250.00)', -250], '03/04/2024'],
      ['Beta', ['$99.90', 99.9], ['1,500.75', 1500.75], '05/06/2024'],
      ['Gamma', ['$0.50', .5], ['-3.25', -3.25], '11/12/2024'],
      ['Delta', ['$10,000.00', 10000], ['(1,000.10)', -1000.1], '01/02/2024']];
    tabla(p, k, t, { y: 775, anchos: [130, 110, 110, 100], estilo: 'nada', der: [1, 2] });
    p.drawText('Compras', { x: 50, y: 620, size: 13, font: k.fb });
    const u = [['Producto', 'Monto', 'Stock', 'Entrega'],
      ['Azúcar', ['Q 12.50', 12.5], '1,200', ['12/25/2024', D('2024-12-25')]],
      ['Café', ['Q 1,080.00', 1080], '3,400', ['01/31/2025', D('2025-01-31')]],
      ['Maíz', ['Q 7.25', 7.25], '2,500', ['06/07/2025', D('2025-06-07')]]];
    tabla(p, k, u, { y: 605, anchos: [130, 110, 100, 100], estilo: 'nada', der: [1, 2] });
    await pon('xl-en.pdf', k, [verdad(t), verdad(u)]); }

  { // celdas combinadas hacia la derecha y hacia abajo
    const k = await nuevo(), p = pag(k), y = 760, a = 22;
    const xs = [50, 170, 270, 370, 470], L = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: .7 });
    const T = (t, c, r, b) => p.drawText(t, { x: xs[c] + 5, y: y - r * a - a + 7, size: 10, font: b ? k.fb : k.f });
    L(50, y, 470, y); L(170, y - a, 470, y - a); L(50, y - 2 * a, 470, y - 2 * a); L(170, y - 3 * a, 470, y - 3 * a); L(50, y - 4 * a, 470, y - 4 * a);
    for (const x of [50, 170, 470]) L(x, y, x, y - 4 * a); L(270, y - a, 270, y - 4 * a); L(370, y - a, 370, y - 4 * a);
    T('Zona', 0, 0, 1); T('Ventas por trimestre', 1, 0, 1); T('T1', 1, 1, 1); T('T2', 2, 1, 1); T('T3', 3, 1, 1);
    T('Norte', 0, 2); T('100', 1, 2); T('200', 2, 2); T('300', 3, 2); T('150', 1, 3); T('250', 2, 3); T('350', 3, 3);
    await pon('xl-combinadas.pdf', k, [[['Zona', 'Ventas por trimestre', null, null], [null, 'T1', 'T2', 'T3'], ['Norte', 100, 200, 300], [null, 150, 250, 350]]]); }

  { // una tabla en tres páginas con la cabecera repetida, encabezado y pie de página
    const k = await nuevo(), cab = ['N.º', 'Descripción', 'Unidades', 'Precio'], todo = [cab];
    let n = 1;
    for (let q = 0; q < 3; q++) {
      const p = pag(k), filas = [cab];
      p.drawText('Inventario general', { x: 50, y: 815, size: 9, font: k.f }); p.drawText(`Página ${q + 1} de 3`, { x: 270, y: 25, size: 9, font: k.f });
      for (let i = 0; i < (q === 2 ? 9 : 34); i++, n++) filas.push([[String(n), String(n)], 'Artículo número ' + n, [String(n * 3), n * 3], [`${n},${String(n % 100).padStart(2, '0')}`, +`${n}.${String(n % 100).padStart(2, '0')}`]]);
      tabla(p, k, filas, { y: 795, anchos: [50, 230, 80, 90], alto: 21, der: [2, 3] });
      todo.push(...filas.slice(1));
    }
    await pon('xl-paginas.pdf', k, [verdad(todo)]); }

  { // marco, cabecera y columnas sin líneas entre filas; y una descripción partida en dos líneas
    const k = await nuevo(), p = pag(k);
    const t = [['Concepto', 'Cantidad', 'Total'], ['Consultoría', ['2', 2], ['150,00', 150]], ['Licencias', ['10', 10], ['1.020,40', 1020.4]], ['Soporte', ['1', 1], ['75,10', 75.1]], ['Formación', ['3', 3], ['600,00', 600]]];
    tabla(p, k, t, { y: 770, anchos: [220, 90, 110], estilo: 'marco', der: [1, 2] });
    const u = [['Código', 'Descripción', 'Precio'], ['A-01', 'Silla ergonómica con respaldo', ['450,00', 450]], ['A-02', 'Mesa regulable', ['980,00', 980]], ['A-03', 'Lámpara de escritorio', ['35,90', 35.9]]];
    tabla(p, k, u, { y: 600, anchos: [70, 220, 90], estilo: 'nada', der: [2], alto: 30 });
    p.drawText('de malla y brazos', { x: 125, y: 600 - 30 - 30 + 6 - 11, size: 10, font: k.f });
    u[1][1] = 'Silla ergonómica con respaldo de malla y brazos';
    await pon('xl-marco.pdf', k, [verdad(t), verdad(u)]); }

  { // inyección de fórmulas: nada puede convertirse en fórmula
    const k = await nuevo(), p = pag(k);
    const t = [['Campo', 'Valor'], ['uno', '=1+1'], ['dos', '=HYPERLINK("http://x.invalid")'], ['tres', '+CMD|calc'], ['cuatro', '-2+3'], ['cinco', '@SUMA(A1)'], ['seis', ['-7', -7]], ['siete', '+8']];
    tabla(p, k, t, { y: 770, anchos: [80, 260] });
    await pon('xl-formulas.pdf', k, [verdad(t)]); }

  { // página girada y una página sin tablas
    const k = await nuevo();
    const p1 = k.d.addPage([595, 842]); for (let i = 0; i < 12; i++) p1.drawText('Este es un párrafo normal de texto corrido que no es ninguna tabla, línea ' + (i + 1) + '.', { x: 50, y: 780 - i * 18, size: 11, font: k.f });
    const p2 = k.d.addPage([842, 595]); p2.setRotation(degrees(0));
    const t = [['Mes', 'Ingresos', 'Gastos'], ['Enero', ['10.500,00', 10500], ['8.200,00', 8200]], ['Febrero', ['11.000,50', 11000.5], ['7.900,25', 7900.25]], ['Marzo', ['9.800,00', 9800], ['8.050,00', 8050]]];
    tabla(p2, k, t, { y: 540, anchos: [200, 200, 200], der: [1, 2] });
    await pon('xl-apaisada.pdf', k, [verdad(t)]); }

  { const k = await nuevo(), p = pag(k); for (let i = 0; i < 20; i++) p.drawText('Carta de presentación. Estimados señores: les escribo para contarles algo sin tablas, ' + (i + 1) + '.', { x: 50, y: 780 - i * 18, size: 10, font: k.f }); await pon('xl-texto.pdf', k, []); }

  { // factura: datos en dos columnas arriba, artículos y totales, y dos tablas con rejilla una al lado de otra
    const k = await nuevo(), p = pag(k);
    const T = (t, x, y, s = 10, f = k.f) => p.drawText(t, { x, y, size: s, font: f }), R = (t, x, y) => T(t, x - k.f.widthOfTextAtSize(t, 10), y);
    T('ACME, S.A.', 50, 800, 16, k.fb); T('Factura N.º 000123', 400, 800); T('NIT: 1234567-8', 50, 784); T('Fecha: 05/03/2024', 400, 784); T('Cliente: Juan Pérez', 50, 760); T('Teléfono: 5555-1234', 400, 760);
    T('Cant.', 55, 720, 10, k.fb); T('Descripción', 100, 720, 10, k.fb); T('P. unitario', 360, 720, 10, k.fb); T('Importe', 480, 720, 10, k.fb); p.drawLine({ start: { x: 50, y: 715 }, end: { x: 545, y: 715 }, thickness: 1 });
    let y = 700;
    for (const [c, d, pu, im] of [['2', 'Cemento gris saco de 42.5 kg', 'Q 85.00', 'Q 170.00'], ['10', 'Varilla de hierro 3/8', 'Q 32.50', 'Q 325.00'], ['1', 'Flete', 'Q 150.00', 'Q 150.00']]) { R(c, 80, y); T(d, 100, y); R(pu, 420, y); R(im, 535, y); y -= 18; }
    p.drawLine({ start: { x: 50, y: y + 10 }, end: { x: 545, y: y + 10 }, thickness: 1 }); y -= 6;
    for (const [a, v] of [['Subtotal', 'Q 645.00'], ['IVA 12%', 'Q 77.40'], ['Total', 'Q 722.40']]) { R(a, 420, y); R(v, 535, y); y -= 16; }
    tabla(p, k, [['Mes', 'Ventas'], ['Ene', '1,200.50'], ['Feb', '980.25']], { y: 500, anchos: [80, 80] });
    tabla(p, k, [['Vendedor', 'Meta'], ['Ana', '5,000.00'], ['Luis', '4,500.00']], { x: 320, y: 500, anchos: [100, 80] });
    // verdad: lo que un humano pondría en Excel (la cabecera de datos en dos columnas también es una tabla)
    await pon('xl-factura.pdf', k, [[['ACME, S.A.', 'Factura N.º 000123'], ['NIT: 1234567-8', 'Fecha: 05/03/2024'], ['Cliente: Juan Pérez', 'Teléfono: 5555-1234']],
      [['Cant.', 'Descripción', 'P. unitario', 'Importe'], [2, 'Cemento gris saco de 42.5 kg', 85, 170], [10, 'Varilla de hierro 3/8', 32.5, 325], [1, 'Flete', 150, 150], [null, null, 'Subtotal', 645], [null, null, 'IVA 12%', 77.4], [null, null, 'Total', 722.4]],
      [['Mes', 'Ventas'], ['Ene', 1200.5], ['Feb', 980.25]], [['Vendedor', 'Meta'], ['Ana', 5000], ['Luis', 4500]]]); }

  { // filas de sección de una sola celda dentro de una tabla sin líneas (arriba, en medio) y una nota intermedia
    const k = await nuevo(), p = pag(k);
    const s = [['Cuenta', '2023', '2024'], ['Ingresos', '', ''],
      ['Ventas', ['100,50', 100.5], ['120,25', 120.25]], ['Alquileres', ['20,00', 20], ['25,00', 25]], ['Intereses', ['1,75', 1.75], ['2,50', 2.5]], ['Otros', ['3,00', 3], ['4,10', 4.1]],
      ['Gastos', '', ''],
      ['Sueldos', ['80,00', 80], ['90,00', 90]], ['Luz', ['5,25', 5.25], ['6,75', 6.75]], ['Agua', ['1,10', 1.1], ['1,30', 1.3]], ['Teléfono', ['2,40', 2.4], ['2,60', 2.6]]];
    tabla(p, k, s, { y: 780, anchos: [180, 90, 90], estilo: 'nada', der: [1, 2] });
    const l = [['Artículo', 'Unidad', 'Precio'], ['Herramientas manuales', '', ''], ['Martillo', 'pieza', ['45,00', 45]], ['Pinza', 'pieza', ['32,50', 32.5]],
      ['NOTA: los precios de pintura cambian cada mes', '', ''], ['Pinturas', '', ''], ['Barniz', 'galón', ['180,00', 180]], ['Sellador', 'cubeta', ['410,75', 410.75]]];
    tabla(p, k, l, { y: 480, anchos: [190, 90, 90], estilo: 'nada', der: [2] });
    await pon('xl-secciones.pdf', k, [verdad(s), verdad(l)]); }

  { // texto partido en la PRIMERA columna: cuerpo y cabecera de dos líneas; y dos filas cortas que NO deben unirse
    const k = await nuevo(), p = pag(k), T = (t, x, y, f = k.f) => p.drawText(t, { x, y, size: 10, font: f }), R = (t, x, y, f = k.f) => T(t, x - f.widthOfTextAtSize(t, 10), y, f);
    T('Nombre del', 60, 770, k.fb); R('Saldo', 350, 770, k.fb); R('Límite', 450, 770, k.fb); T('proveedor', 60, 759, k.fb);
    let y = 735;
    for (const [n, resto, a, b] of [['Comercial Andina', '', '10,50', '100,00'], ['Importadora y distribuidora de', 'Oriente', '20,75', '200,00'], ['Servicios', '', '30,00', '300,00'], ['Ferretería La Unión y', 'Compañía', '40,25', '400,00'], ['Transportes Sur', '', '50,00', '500,00']]) {
      T(n, 60, y); R(a, 350, y); R(b, 450, y); if (resto) { y -= 11; T(resto, 60, y); } y -= 22; }
    await pon('xl-partido.pdf', k, [[['Nombre del proveedor', 'Saldo', 'Límite'], ['Comercial Andina', 10.5, 100], ['Importadora y distribuidora de Oriente', 20.75, 200], ['Servicios', 30, 300], ['Ferretería La Unión y Compañía', 40.25, 400], ['Transportes Sur', 50, 500]]]); }

  { // dos tablas DISTINTAS con la misma rejilla en páginas seguidas: no se unen
    const k = await nuevo();
    const a = [['Artículo', 'Coste']]; for (let i = 1; i <= 28; i++) a.push(['Pieza ' + i, [String(i * 3), i * 3]]);
    const b = [['Trabajador', 'Salario'], ['Rosa', ['4.500,00', 4500]], ['Iván', ['5.200,00', 5200]], ['Nora', ['4.800,00', 4800]]];
    tabla(pag(k), k, a, { y: 780, anchos: [200, 100], alto: 24, der: [1] });
    tabla(pag(k), k, b, { y: 780, anchos: [200, 100], alto: 24, der: [1] });
    await pon('xl-seguidas.pdf', k, [verdad(a), verdad(b)]); }

  { // cabecera de dos filas repetida en cada página: en el resultado sale una sola vez
    const k = await nuevo(), cab = [['Cuenta', 'Primer semestre', 'Segundo semestre'], ['', '(en quetzales)', '(en quetzales)']], todo = [...cab];
    for (let pg = 0; pg < 3; pg++) {
      const filas = [...cab];
      for (let i = 1; i <= 20; i++) { const n = pg * 20 + i, f = ['Rubro ' + n, [`${n},50`, n + .5], [`${n * 2},25`, n * 2 + .25]]; filas.push(f); todo.push(f); }
      tabla(pag(k), k, filas, { y: 780, anchos: [200, 120, 120], der: [1, 2], cab: 2 });
    }
    await pon('xl-cabdoble.pdf', k, [verdad(todo)]); }

  { // /Info con valores que no son texto (/Producer /Foo, /Title 3): el PDF tiene que abrir igual
    const k = await nuevo(); tabla(pag(k), k, [['A', 'B'], ['1', '2'], ['3', '4']], { y: 780, anchos: [100, 100] });
    const info = k.d.getInfoDict(), N = PL.PDFName.of;
    info.set(N('Producer'), N('Foo')); info.set(N('Title'), PL.PDFNumber.of(3)); info.set(N('ModDate'), PL.PDFNumber.of(3)); info.set(N('Creator'), N('Bar'));
    guardar('info-rara.pdf', await k.d.save()); }

  { // NO UNIR: dos tablas sin líneas separadas por un título (normal o en negrita) o un párrafo; la segunda es ambigua por sí sola
    const k = await nuevo(), col = (p, filas, y) => tabla(p, k, filas, { y, anchos: [170, 110], estilo: 'nada', der: [1] });
    const g = [['Pieza', 'Grosor'], ['Arandela', ['0.5', .5]], ['Placa', ['2.75', 2.75]], ['Viga', ['12.5', 12.5]]];
    const h = [['Municipio', 'Habitantes'], ['Cobán', '1.234'], ['Jalapa', '12.500'], ['Sololá', '3.780']];
    const f = [['Pedido', 'Entrega'], ['A', ['25/01/2025', D('2025-01-25')]], ['B', ['13/02/2025', D('2025-02-13')]], ['C', ['28/02/2025', D('2025-02-28')]]];
    const e = [['Envío', 'Salida'], ['X', '03/04/2025'], ['Y', '05/06/2025'], ['Z', '07/08/2025']];
    let p = pag(k); col(p, g, 790); p.drawText('Población por zonas', { x: 55, y: 694, size: 10, font: k.f }); col(p, h, 690);
    col(p, f, 560); p.drawText('US shipments', { x: 55, y: 464, size: 10, font: k.fb }); col(p, e, 460);
    p = pag(k); col(p, g, 790); p.drawText('Las cifras siguientes proceden de otra oficina y usan su propio formato.', { x: 55, y: 694, size: 10, font: k.f }); col(p, h, 690);
    await pon('xl-nounir.pdf', k, [verdad(g), verdad(h), verdad(f), verdad(e), verdad(g), verdad(h)]); }

  { // lo mismo sin cabecera en la segunda: pueden quedar juntas, pero la prueba de una parte no convierte la otra
    const k = await nuevo(), p = pag(k);
    const t = [['Pieza', 'Grosor'], ['Arandela', ['0.5', .5]], ['Placa', ['2.75', 2.75]], ['Viga', ['12.5', 12.5]], ['Zona norte', ''], ['Cobán', '1.234'], ['Jalapa', '12.500'], ['Sololá', '3.780']];
    tabla(p, k, t, { y: 790, anchos: [170, 110], estilo: 'nada', der: [1] });
    await pon('xl-tramos.pdf', k, [verdad(t)]); }

  { // una fila que solo tiene el importe (y el total final) se queda en su fila; las minúsculas no funden filas
    const k = await nuevo(), p = pag(k), o = { anchos: [160, 90, 90], estilo: 'nada', der: [1, 2], alto: 14 };
    const a = [['Cuenta', 'Debe', 'Haber'], ['Caja', ['1,200.00', 1200], ['300.00', 300]], ['Bancos', ['7,056.86', 7056.86], ['10.00', 10]], ['', '', ['2,296.44', 2296.44]], ['Clientes', ['55.50', 55.5], ['1.25', 1.25]], ['', ['8,312.36', 8312.36], '']];
    tabla(p, k, a, { y: 790, ...o });
    const m = [['fruta', 'cajas', 'precio'], ['manzana', ['4', 4], ['2.50', 2.5]], ['pera', '', ''], ['uva', ['6', 6], ['3.75', 3.75]], ['gasto', ['1', 1], ['9.10', 9.1]], ['personal', '', ''], ['kiwi', ['2', 2], ['1.10', 1.1]]];
    tabla(p, k, m, { y: 600, anchos: [160, 90, 90], estilo: 'nada', der: [1, 2], alto: 14 });
    await pon('xl-sueltas.pdf', k, [verdad(a), verdad(m)]); }

  { // secciones reales en negrita dentro de una tabla: se conservan
    const k = await nuevo(), p = pag(k);
    const s = [['Concepto', 'Enero', 'Febrero'], [['', 'Ingresos'], '', ''], ['Ventas', ['100.50', 100.5], ['120.25', 120.25]], ['Rentas', ['20.00', 20], ['25.00', 25]], [['', 'Gastos'], '', ''], ['Sueldos', ['80.00', 80], ['90.00', 90]], ['Luz', ['5.25', 5.25], ['6.75', 6.75]]];
    tabla(p, k, s, { y: 790, anchos: [180, 90, 90], estilo: 'nada', der: [1, 2] });
    for (const [t, r] of [['Ingresos', 1], ['Gastos', 4]]) p.drawText(t, { x: 55, y: 790 - r * 20 - 14, size: 10, font: k.fb });
    await pon('xl-negritas.pdf', k, [verdad(s)]); }

  { // dos tablas de solo texto en páginas seguidas: no se puede saber; se unen, se avisa y se pueden separar
    const k = await nuevo(), filas = [['Animal', 'Voz']]; for (let i = 1; i <= 28; i++) filas.push(['animal ' + i, 'sonido ' + i]);
    tabla(pag(k), k, filas, { y: 780, anchos: [200, 100], alto: 24 });
    tabla(pag(k), k, [['Silla', 'roja'], ['Mesa', 'azul'], ['Banco', 'verde']], { y: 780, anchos: [200, 100], alto: 24, cab: 0 });
    guardar('xl-union.pdf', await k.d.save()); }

  // tabla.pdf (la crea generar.js): la verdad de sus tres tablas
  const base = [['Producto', 'Unidades', 'Precio', 'Total'], ['Lápiz', 10, 1.2, 12], ['Cuaderno', 5, 3.5, 17.5], ['Goma', 8, .75, 6]];
  V['tabla.pdf'] = { tablas: [base, base, [['Encabezado combinado (2 columnas)', null], ['Izquierda', 'Derecha']]] };
  fs.writeFileSync(path.join(out, 'excel-verdad.json'), JSON.stringify(V, null, 1)); console.log('  excel-verdad.json');
};
if (require.main === module) { const out = path.resolve(process.argv[2] || 'fixtures'); fs.mkdirSync(out, { recursive: true }); module.exports(out, (n, d) => { fs.writeFileSync(path.join(out, n), d); console.log('  ' + n); }); }
