'use strict';
// Prueba de PDF a Markdown / texto (T9) y del detector de tablas: node tools/md-prueba.js <carpeta del equipo de pruebas>   (node tools/fixtures/generar.js <carpeta> la crea)
// Usa pdf.js en Node (lib/pdf.min.js) con el mismo código que la app (MDX.modelo). Sin red ni archivos de nadie.
const fs = require('fs'), path = require('path'), assert = require('assert');
const RAIZ = path.join(__dirname, '..');
const lib = require(path.join(RAIZ, 'lib', 'pdf.min.js')); lib.GlobalWorkerOptions.workerSrc = path.join(RAIZ, 'lib', 'pdf.worker.min.js');
global.TAB = require(path.join(RAIZ, 'tablas.js')); const MDX = require(path.join(RAIZ, 'texto-md.js'));
for (const k of ['warn', 'log']) { const f = console[k]; console[k] = (...a) => { if (!/fetchStandardFontData/i.test(a.join(' '))) f(...a); }; }
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); };
const igual = (a, b, m) => { n++; assert.strictEqual(a, b, m); };
const dir = process.argv[2]; if (!dir) { console.error('Uso: node tools/md-prueba.js <carpeta del equipo de pruebas>'); process.exit(2); }

async function modelos(f, rango) {
  const doc = await lib.getDocument({data: new Uint8Array(fs.readFileSync(path.join(dir, f))), isEvalSupported: false}).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) { if (rango && !rango.includes(i)) continue; const p = await doc.getPage(i), m = await MDX.modelo(p, lib); m.n = i; out.push(m); }
  return out;
}
const md = (pags, o) => MDX.aMarkdown(MDX.analizar(pags, o), {carpetaImg: 'imagenes'});

(async () => {
  // ---- piezas sueltas (sin PDF) ----
  const F = (t, x0, y, s = 11, o = {}) => ({t, x0, x1: x0 + t.length * s * .5, y, s, ...o});
  const pag = frags => ({n: 1, w: 595, h: 842, frags, segs: [], imgs: [], enlaces: []});
  {
    const r = md([pag([F('Un guion de fin de pá-', 56, 100), F('gina que sigue en minúscula.', 56, 115), F('Otro párrafo aparte.', 56, 160)])]);
    ok(r.includes('pá-gina que sigue'), 'sin prueba de que sea una sola palabra, el guion se conserva: ' + r);
    ok(md([pag([F('Un guion de fin de pá-', 56, 100), F('gina que sigue en minúscula: la página.', 56, 115)])]).includes('página que sigue'), 'guion de fin de línea unido cuando la palabra sale entera en el documento');
    ok(r.split('\n\n').length >= 2 && r.includes('Otro párrafo aparte.'), 'párrafo aparte por el interlineado');
    ok(md([pag([F('Uso de snake_case y *estrellas* y [corchetes]', 56, 100)])]).includes('snake\\_case') && md([pag([F('a *b* [c]', 56, 100)])]).includes('\\*b\\*'), 'se escapan _ * [ ]');
    const li = md([pag([F('•', 60, 100), F('uno', 80, 100), F('•', 60, 116), F('dos', 80, 116), F('1.', 60, 160), F('tres', 80, 160), F('a)', 60, 176), F('cuatro', 80, 176)])]);
    ok(li.includes('- uno\n- dos') && li.includes('1. tres') && li.includes('- a) cuatro'), 'listas: ' + JSON.stringify(li));
    const enl = MDX.analizar([{...pag([F('ver la web aquí', 56, 100)]), enlaces: [{x0: 56, x1: 130, y0: 90, y1: 104, url: 'https://x.org/a(b)'}]}]);
    ok(MDX.aMarkdown(enl).includes('[ver la web aquí](https://x.org/a(b%29)'), 'enlace: ' + MDX.aMarkdown(enl));
  }
  {   // nota al pie: el superíndice se une a su línea; destinos de imagen sin espacios; .txt con sangría
    const sup = md([pag([F('Texto con nota', 56, 100), F('1', 56 + 14 * 5.5, 96, 6), F('y sigue aquí.', 56 + 14 * 5.5 + 5, 100)])]);
    ok(/^Texto con nota1 y sigue aquí\.$/m.test(sup) || /^Texto con nota ?1 ?y sigue aquí\.$/m.test(sup), 'superíndice en su línea: ' + JSON.stringify(sup));
    const sup83 = md([pag([F('Texto con nota', 56, 100, 11), F('1', 56 + 14 * 5.5, 95.6, 9.2), F('y sigue.', 56 + 14 * 5.5 + 7, 100, 11)])]);
    ok(/^Texto con nota ?1 ?y sigue\.$/m.test(sup83), 'marca de nota al 83 % (como la imprime Chromium): ' + JSON.stringify(sup83));
    igual(MDX.destino('imagenes/pagina-1-imagen-1 (2).png'), 'imagenes/pagina-1-imagen-1%20%282%29.png', 'destino sin espacios ni paréntesis');
    const im = MDX.aMarkdown(MDX.analizar([{...pag([F('Hola', 56, 100)]), imgs: [{x0: 56, y0: 200, x1: 100, y1: 240, archivo: 'a (2).png'}]}]), {carpetaImg: 'imagenes'});
    ok(im.includes('![Imagen](imagenes/a%20%282%29.png)'), 'imagen con « (2)»: ' + im);
    const L = (t, x, y, m) => [F(m, x - 12, y), F(t, x, y)];
    const t2 = MDX.aTexto(MDX.analizar([pag([...L('uno', 80, 100, '•'), ...L('anidado', 110, 116, '•'), ...L('dos', 80, 132, '•'), ...L('tres', 80, 190, '1.')])]));
    ok(t2.includes('- uno\n    - anidado\n- dos\n\n1. tres'), '.txt: sangría y línea en blanco entre listas: ' + JSON.stringify(t2));
  }
  {   // tablas: con líneas, números a la derecha y celda combinada
    const fr = [], segs = []; let id = 0;
    const cel = (t, x0, x1, y, der) => fr.push({id: id++, t, x0: der ? x1 - t.length * 5.5 : x0, x1: der ? x1 : x0 + t.length * 5.5, y, s: 10});
    const cols = [50, 150, 250, 350], ys = [100, 120, 140, 160];
    for (const y of ys) segs.push({x0: 50, y0: y, x1: 350, y1: y}); for (const x of cols) segs.push({x0: x, y0: 100, x1: x, y1: 160});
    [['Mes', 'Ventas', 'Gastos'], ['Enero', '1.200', '800'], ['Marzo', '1.100', '700']].forEach((f, r) => f.forEach((t, c) => cel(t, cols[c] + 4, cols[c + 1] - 4, ys[r] + 14, c > 0 && r > 0)));
    const r = TAB.detectar(fr, segs, 595);
    igual(r.tablas.length, 1, 'una tabla con líneas'); igual(r.tablas[0].filas.length, 3); igual(r.tablas[0].filas[1][2].t, '800', 'celda 2,3');
    // sin líneas, con números a la derecha
    const f2 = []; let k = 0; const c2 = (t, x0, y, der) => f2.push({id: k++, t, x0: der ? x0 - t.length * 5.5 : x0, x1: der ? x0 : x0 + t.length * 5.5, y, s: 10});
    [['Artículo', 'Uds', 'Total'], ['Tornillo', '120', '6,00'], ['Tuerca', '80', '2,40'], ['Arandela', '200', '2,00']].forEach((f, r2) => { c2(f[0], 50, 300 + r2 * 16); c2(f[1], 220, 300 + r2 * 16, r2 > 0); c2(f[2], 330, 300 + r2 * 16, r2 > 0); });
    const r2 = TAB.detectar(f2, [], 595); igual(r2.tablas.length, 1, 'tabla sin líneas con números a la derecha'); igual(r2.tablas[0].filas[3][2].t, '2,00');
    // un párrafo en dos columnas NO es una tabla
    const f3 = []; let q = 0; for (let i = 0; i < 6; i++) { f3.push({id: q++, t: 'Esta es una línea larga de la columna izquierda número ' + i, x0: 50, x1: 280, y: 100 + i * 14, s: 10}); f3.push({id: q++, t: 'Otra línea larga de la columna derecha número ' + i, x0: 320, x1: 550, y: 100 + i * 14, s: 10}); }
    igual(TAB.detectar(f3, [], 595).tablas.length, 0, 'dos columnas de texto no son una tabla');
  }

  // ---- md.pdf ----
  const pags = await modelos('md.pdf'), r = md(pags);
  ok(r.startsWith('# Informe de pruebas\n\n## Introducción\n'), 'título y subtítulo');
  ok(r.includes('palabras partidas se vuelven a unir. Una tercera'), 'guion de fin de línea y párrafo único');
  ok(r.includes('Esto es **negrita** y esto es *cursiva*.'), 'negrita y cursiva');
  ok(r.includes('[mipdf.example](https://mipdf.example/ayuda)'), 'enlace');
  ok(/- Primer elemento con viñeta\n- Segundo elemento con viñeta\n- Tercero con guion\n\n1\. Primer paso numerado\n2\. Segundo paso numerado\n\n- a\) Opción con letra\n- b\) Otra opción con letra/.test(r), 'listas: ' + r.slice(r.indexOf('Apartado'), r.indexOf('Dos col')));
  ok(!/Confidencial|Página \d de 3/.test(r), 'encabezado y pie repetidos quitados');
  ok(r.indexOf('La columna izquierda empieza') < r.indexOf('Termina con esta línea de cierre') && r.indexOf('Termina con esta línea de cierre') < r.indexOf('La columna derecha cuenta'), 'orden de las dos columnas');
  ok(!/izquierda empieza aquí y La columna derecha/.test(r), 'columnas no mezcladas');
  ok(r.includes('| Producto | Unidades | Precio |\n| --- | --- | --- |\n| Lápiz | 10 | 1,20 |'), 'tabla con líneas');
  ok(r.includes('| Mes | Ventas | Gastos |\n| --- | --- | --- |\n| Enero | 1.200 | 800 |'), 'tabla sin líneas');
  ok(r.includes('sigue en la siguiente, sin punto final en medio'), 'párrafo continuado en la página siguiente');
  ok(pags[2].imgs.length === 1, 'una imagen detectada en la página 3');
  const sinEnc = md(pags, {encabezados: false}); ok(/Confidencial/.test(sinEnc), 'con la opción apagada, el encabezado se queda');
  ok(!md(pags, {tablas: false}).includes('| --- |'), 'con tablas apagadas no hay tablas');
  const txt = MDX.aTexto(MDX.analizar(pags)); ok(!/[#*\[]/.test(txt.replace(/- /g, '')) && txt.includes('Producto\tUnidades\tPrecio'), 'texto sencillo sin marcas y con tabla separada por tabuladores');

  // ---- texto.pdf (10 páginas) ----
  const t = md(await modelos('texto.pdf')), caps = t.match(/^# Capítulo \d+: tema de la página \d+$/gm) || [];
  igual(caps.length, 10, '10 títulos de capítulo'); igual((t.match(/^## Subtítulo de la sección$/gm) || []).length, 10);
  igual((t.match(/^- Primer punto de la lista$/gm) || []).length, 10); igual((t.match(/^\| Nombre \| Cantidad \| Precio \|$/gm) || []).length, 10, 'una tabla por página');
  ok(!/^Página \d+$/m.test(t), 'sin el pie «Página N» repetido');

  // ---- tabla.pdf: con líneas, sin líneas y combinadas ----
  const tb = md(await modelos('tabla.pdf'));
  igual((tb.match(/\| Producto \| Unidades \| Precio \| Total \|/g) || []).length, 2, 'las dos primeras tablas');
  ok(tb.includes('| Encabezado combinado (2 columnas) |  |') && tb.includes('| Izquierda | Derecha |'), 'tabla con celdas combinadas');

  // ---- rendimiento: 100 páginas (grande.pdf) ----
  if (fs.existsSync(path.join(dir, 'grande.pdf'))) {
    const t0 = Date.now(), g = await modelos('grande.pdf', Array.from({length: 50}, (_, i) => i + 1)), t1 = Date.now(), gm = md(g), t2 = Date.now();
    ok(gm.length > 1000, 'grande.pdf produce texto'); console.log(`50 páginas de grande.pdf: leer ${t1 - t0} ms, convertir ${t2 - t1} ms`);
  }
  console.log(`${n} comprobaciones correctas`);
})().catch(e => { console.error(e); process.exit(1); });
