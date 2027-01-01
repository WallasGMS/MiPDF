'use strict';
// «Buscar qué ocultar» tapa el dato entero: busca, marca, aplica, guarda y mira el PDF GUARDADO (texto y píxeles).
// Uso: node tools/ocultar-app.js [carpeta]   (MIPDF_RAIZ=otra copia de la app para comparar). Las letras de Windows se leen del equipo.
const fs = require('fs'), path = require('path'), os = require('os');
const {arrancar, sleep, RAIZ} = require('./fixtures/app');
const PL = require('../lib/pdf-lib.min.js'), fontkit = require('../lib/fontkit.umd.min.js');
const {PDFDocument, PDFOperator, PDFOperatorNames: Op, PDFNumber, degrees} = PL;

const trabajo = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'ocultar-')));
let n = 0, mal = 0;
const ok = (c, m) => { n++; if (!c) mal++; console.log((c ? '  ok  ' : 'FALLO: ') + m); };
const T = 12;
const win = f => 'C:/Windows/Fonts/' + f, lib = f => path.join(__dirname, '..', 'lib', 'fonts', f);
const LETRAS = [['Times', 'Times-Roman'], ['Helvetica', 'Helvetica'], ['Courier', 'Courier'], ['Calibri', win('calibri.ttf')], ['Georgia', win('georgia.ttf')], ['Segoe UI', win('segoeui.ttf')],
  ['Verdana', win('verdana.ttf')], ['Comic', win('comic.ttf')], ['Impact (condensada)', win('impact.ttf')], ['Noto Sans', lib('NotoSans-Regular.ttf')], ['Noto Sans Bold', lib('NotoSans-Bold.ttf')]];
const S = '12345678Z firma William Millifill ante ana.mimosa@correo.com', DATOS = ['12345678Z', 'William Millifill', 'ana.mimosa@correo.com'];   // principio, medio y final
const LIG = 'Griffin Fiorella, oficina de Sofia Ruffino', DLIG = ['Griffin Fiorella', 'Sofia Ruffino'];

// cada línea escrita deja apuntada la caja real de cada dato: {pag, letra, caso, dato, o: [x, y], g: grados, x0, x1}
async function fabricar(ruta) {
  const d = await PDFDocument.create(); d.registerFontkit(fontkit);
  const F = [];
  for (const [nombre, f] of LETRAS) {
    if (/\.ttf$/i.test(f) && !fs.existsSync(f)) { console.log('  (no está ' + nombre + ' en este equipo)'); continue; }
    F.push([nombre, await d.embedFont(/\.ttf$/i.test(f) ? fs.readFileSync(f) : f, nombre.startsWith('Noto Sans') ? {features: {liga: false}} : undefined), !/\.ttf$/i.test(f)]);   // pdf-lib escribe mal el texto de las ligaduras de estas Noto («Ӿrma»)
  }
  const cajas = [];
  // ancho de lo que queda escrito: en las 14 estándar, signo a signo (sin «kerning»); en las incrustadas, el de sus signos ya con ligaduras
  const ancho = (f, s) => [...s].reduce((a, c) => a + f.widthOfTextAtSize(c, T), 0);
  function linea(pg, caso, [nombre, f, estandar], texto, datos, x, y, {tc = 0, tw = 0, th = 100, g = 0, tj = false} = {}) {
    pg.setFont(f);
    const rad = g * Math.PI / 180, mide = s => estandar ? ancho(f, s) : f.widthOfTextAtSize(s, T),
      ops = [PL.beginText(), PL.setFontAndSize(pg.fontKey, T), PL.setCharacterSpacing(tc), PL.setWordSpacing(tw), PL.setCharacterSqueeze(th), PL.setTextMatrix(Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), x, y)];
    const trozos = tj ? texto.split(/(?<=[ai ])/) : [texto], AJUSTE = [-90, 60, -40];    // TJ: huecos y solapes entre pedazos
    if (tj) { const arr = d.context.obj([]); trozos.forEach((s, k) => { arr.push(f.encodeText(s)); arr.push(PDFNumber.of(AJUSTE[k % 3])); }); ops.push(PDFOperator.of(Op.ShowTextAdjusted, [arr])); }
    else ops.push(PL.showText(f.encodeText(texto)));
    ops.push(PL.endText()); pg.pushOperators(...ops);
    const donde = k => {                                  // avance hasta la letra k
      let a = mide(texto.slice(0, k)) + tc * k;
      if (tw) a += tw * (texto.slice(0, k).split(' ').length - 1);
      if (tj) { let l = 0; trozos.forEach((s, i) => { l += s.length; if (l <= k) a -= AJUSTE[i % 3] * T / 1000; }); }
      return a * th / 100;
    };
    for (const dato of datos) { const i = texto.indexOf(dato); cajas.push({pag: d.getPageCount() - 1, letra: nombre, caso, dato, o: [x, y], g, x0: donde(i), x1: donde(i + dato.length) - tc * th / 100}); }
  }
  const hoja = () => d.addPage([700, 800]);
  let p = hoja(); F.forEach((l, i) => linea(p, 'normal', l, S, DATOS, 30, 740 - i * 44));
  // Tw solo vale para las letras de un byte (las 14 estándar)
  p = hoja(); F.forEach((l, i) => linea(p, 'espaciado', l, S, DATOS, 30, 740 - i * 44, {tc: .8, tw: l[2] ? 3 : 0}));
  p = hoja(); F.forEach((l, i) => linea(p, 'escala horizontal', l, S, DATOS, 30, 740 - i * 44, {th: i % 2 ? 140 : 65}));
  p = hoja(); F.forEach((l, i) => linea(p, 'TJ', l, S, DATOS, 30, 740 - i * 44, {tj: true}));
  p = hoja(); F.filter(l => !l[2]).forEach((l, i) => linea(p, 'ligaduras', l, LIG, DLIG, 30, 740 - i * 44));
  for (const giro of [90, 180, 270]) { p = hoja(); p.setRotation(degrees(giro)); F.forEach((l, i) => linea(p, 'página a ' + giro, l, S, DATOS, 30, 740 - i * 44)); }
  p = hoja(); F.slice(0, 6).forEach((l, i) => linea(p, 'texto girado', l, S, DATOS, 60 + i * 60, 60, {g: 90}));
  // texto vertical (Identity-V) con letras latinas y una fuente sin medidas verticales; el segundo, con los signos separados
  const fv = await d.embedFont(fs.readFileSync(win('verdana.ttf')), {customName: 'Vertical'}), V = 'abSECRETO77yz', vert = [];
  for (const tc of [0, -.8]) {
    p = hoja(); p.setFont(fv); p.pushOperators(PL.beginText(), PL.setFontAndSize(p.fontKey, T), PL.setCharacterSpacing(tc), PL.setTextMatrix(1, 0, 0, 1, 300, 700), PL.showText(fv.encodeText(V)), PL.endText());
    for (let i = 2; i < 11; i++) { const y = 700 - i * (T - tc); vert.push({pag: d.getPageCount() - 1, letra: 'vertical' + (tc ? ' separado' : ''), caso: 'letra ' + V[i], dato: 'SECRETO77', o: [300, y], g: 0, x0: -.3 * T, x1: .3 * T, v0: -.85 * T, v1: -.2 * T}); }
  }
  await d.flush(); d.context.lookup(fv.ref).set(PL.PDFName.of('Encoding'), PL.PDFName.of('Identity-V'));
  // una capa de OCR (texto invisible): se tapan palabras enteras aunque se busque un pedazo
  p = hoja(); p.pushOperators(PL.beginText()); p.setFont(F[1][1]);
  p.pushOperators(PL.setFontAndSize(p.fontKey, T), PL.setTextRenderingMode(3), PL.setTextMatrix(1, 0, 0, 1, 30, 700), PL.showText(F[1][1].encodeText('Referencia ABC12345XYZ fin')), PL.endText());
  fs.writeFileSync(ruta, await d.save());
  cajas.vert = vert;
  cajas.ocr = {pag: d.getPageCount() - 1, palabra: ancho(F[1][1], 'ABC12345XYZ')};
  return cajas;
}

const quedan = async (app, dest) => app.A.ev(`(async () => { const f = await api.read(${JSON.stringify(dest)}); if (!f.data) throw new Error('no se guardó el PDF'); const d = await pdfjsLib.getDocument({data: f.data, isEvalSupported: false}).promise; let rojos = 0, t = '';
  for (let i = 1; i <= d.numPages; i++) { const p = await d.getPage(i), vp = p.getViewport({scale: 1.5}), c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true}); c.width = vp.width; c.height = vp.height;
    await p.render({canvasContext: x, viewport: vp, background: '#fff', intent: 'print'}).promise; const px = x.getImageData(0, 0, c.width, c.height).data;
    for (let k = 0; k < px.length; k += 4) if (px[k] > 170 && px[k + 1] < 90 && px[k + 2] < 90) rojos++; t += (await p.getTextContent()).items.map(z => z.str).join(' '); }
  d.destroy(); return {rojos, texto: /SECRETO77/.test(t)}; })()`);
async function guardarYMirar(app, nombre) {
  const dest = path.join(trabajo, nombre + '.pdf'); await app.main(`R.guardarEn(${JSON.stringify(dest)})`); await app.A.ev('guardar(true)'); await sleep(800);
  return quedan(app, dest);
}
// aplica las zonas que haya, guarda como y cuenta lo que queda del dato (en rojo) en el PDF guardado
async function aplicarYMirar(app, nombre) {
  const {A} = app; await A.ev('aplicarRed(); 1'); for (let i = 0; i < 60 && !await A.ev("!!$('dtool').open"); i++) await sleep(200);
  await A.ev("$('tok').click(); 1"); for (let i = 0; i < 200 && await A.ev('red.length > 0 || $("dtool").open'); i++) await sleep(200);
  return guardarYMirar(app, nombre);
}

// Lo encontrado es de un documento concreto: tras cambiarlo y marcar, el dato (en rojo) no puede quedar en el PDF guardado
async function cambios() {
  const ruta = path.join(trabajo, 'cambios.pdf'), d = await PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (let i = 0; i < 4; i++) { const p = d.addPage([400, 500]); p.drawText('pagina ' + i + ' clave', {x: 30 + i * 30, y: 420 - i * 90, size: 14, font: f}); p.drawText('SECRETO77', {x: 130 + i * 30, y: 420 - i * 90, size: 14, font: f, color: PL.rgb(1, 0, 0)}); }
  fs.writeFileSync(ruta, await d.save());
  const base = fs.readFileSync(ruta), nuevo = () => { fs.writeFileSync(ruta, base); return ruta; };     // «Guardar» escribe encima: cada caso empieza limpio
  const J = JSON.stringify, quieto = async A => { await sleep(700); for (let i = 0; i < 40; i++) { if (await A.ev("!busy && !$('ob-buscar').disabled")) break; await sleep(250); } await sleep(300); };
  const buscar = `(async () => { setTool('ocultar'); await boCargar(); boAbrir(); $('ob-t').value = 'SECRETO77'; await boBuscar(); return BO.res.length; })()`;
  const texto = `(() => { setTool('texto'); const o = $('p0')._ov, r = o.getBoundingClientRect(); o.dispatchEvent(new MouseEvent('click', {bubbles: true, clientX: r.x + 40, clientY: r.y + 40, button: 0})); const t = document.querySelector('.tin'); t.value = 'nuevo SECRETO77'; return t; })()`;
  async function caso(nombre, cambiar, {antes, esperados} = {}) {
    const app = await arrancar(trabajo, [nuevo()]);
    try {
      const {A} = app; await sleep(700);
      if (antes) { await A.ev(antes); await quieto(A); }
      await A.ev(buscar);
      await A.ev(cambiar); await quieto(A);
      await A.ev("(async () => { if ($('obus').hidden) { setTool('ocultar'); boAbrir(); } return 1; })()"); await quieto(A);
      const n = await A.ev('BO.res.length');
      await A.ev("$('ob-marcar').click(); 1"); await sleep(300);
      await A.ev('aplicarRed(); 1'); for (let i = 0; i < 60 && !await A.ev("!!$('dtool').open"); i++) await sleep(200);
      await A.ev("$('tok').click(); 1"); for (let i = 0; i < 200 && await A.ev('red.length > 0 || $("dtool").open'); i++) await sleep(200);
      const r = await aplicarYMirar(app, 'c-' + nombre.replace(/\W+/g, '-'));
      ok(n === esperados && r.rojos === 0 && !r.texto, `${nombre}: ${n} resultados (${esperados}); en el PDF guardado quedan ${r.rojos} píxeles del dato${r.texto ? ' y su texto' : ''}`);
    } catch (e) { ok(false, nombre + ': ' + e.message.slice(0, 200)); } finally { await app.matar(); }
  }
  await caso('girar', 'rotar().then(() => 1)', {esperados: 4});
  await caso('mover', 'moverPaginas([0], 4).then(() => 1)', {esperados: 4});
  await caso('borrar', 'sel = new Set([0]); borrar(); 1', {esperados: 3});
  await caso('insertar en blanco', "editar(d => { d.insertPage(0, [400, 500]); }, 'x').then(() => 1)", {esperados: 4});
  await caso('duplicar', 'sel = new Set([0]); duplicar(); 1', {esperados: 5});
  await caso('recortar', "editar(d => { for (const p of d.getPages()) recortarPagina(p, {t: 30, b: 0, l: 25, r: 0}); }, 'x').then(() => 1)", {esperados: 4});
  await caso('deshacer', 'deshacer(); 1', {antes: 'rotar().then(() => 1)', esperados: 4});
  await caso('añadir texto (recarga ligera)', `(async () => { const t = ${texto}; await t.onblur(); return 1; })()`, {esperados: 5});
  await caso('guardar con un texto a medias', `(async () => { ${texto}; await guardar(false); return 1; })()`, {esperados: 5});
  await caso('quitar texto', "(async () => { await extraerHerr('quitarTextoDialogo')(); await new Promise(r => setTimeout(r, 900)); document.querySelector('input[name=qt][value=act]').checked = true; $('tok').click(); await new Promise(r => setTimeout(r, 2500)); document.querySelectorAll('dialog[open]').forEach(x => x.close()); return 1; })()", {esperados: 3});

  const app = await arrancar(trabajo, [nuevo()]);
  try {
    const {A} = app; await sleep(700);
    await A.ev(buscar);
    const marcadas = () => A.ev("BO.res.map(m => m.page + ':' + +m.on)");
    await A.ev("document.querySelectorAll('#ob-list input')[2].click(); 1");
    await A.ev('rotar().then(() => 1)'); await quieto(A);
    ok(J(await marcadas()) === J(['0:1', '1:1', '2:0', '3:1']) && await A.ev('BO.de === bytes'), 'tras girar, la lista es la nueva y lo desmarcado sigue sin marcar ' + J(await marcadas()));
    await A.ev('sel = new Set([2]); duplicar(); 1'); await quieto(A);
    ok((await marcadas()).every(x => x.endsWith(':1')), 'duplicada la página desmarcada, ante la duda van marcadas ' + J(await marcadas()));
    // zonas rojas ya puestas: nada que mueva páginas se aplica encima, y deshacer quita primero las zonas
    await A.ev("$('ob-marcar').click(); 1"); await sleep(300);
    const antes = await A.ev('red.length + ":" + bytes.length + ":" + pdf.numPages');
    await A.ev('(async () => { await rotar(); await moverPaginas([0], 4); sel = new Set([0]); await borrar(); await duplicar(); return 1; })()'); await sleep(900);
    ok(await A.ev('red.length + ":" + bytes.length + ":" + pdf.numPages') === antes, 'con zonas puestas, girar, mover, borrar y duplicar se niegan');
    const z = await A.ev('red.length'); await A.ev('deshacer(); 1'); await sleep(500);
    ok(await A.ev('red.length') === z - 1 && await A.ev('pdf.numPages') === 5, 'deshacer quita la última zona, no toca las páginas');
  } finally { await app.matar(); }

  await zonas();
  await otro(nuevo);

  // cambiar a mitad de la búsqueda: siempre acaba, y el botón vuelve
  const largo = path.join(trabajo, 'largo.pdf'), e = await PDFDocument.create(), g = await e.embedFont('Helvetica');
  for (let i = 0; i < 400; i++) e.addPage([300, 400]).drawText('dato SECRETO77 en la pagina ' + i, {x: 30, y: 300, size: 12, font: g});
  fs.writeFileSync(largo, await e.save());
  for (const [nombre, antes, hacer] of [['girar', null, 'rotar().then(() => 1)'], ['deshacer', 'rotar().then(() => 1)', 'deshacer(); 1'], ['cerrar y volver a abrir', null, 'boCerrar(); boAbrir(); boBuscar(); 1']]) {
    const app = await arrancar(trabajo, [largo]);
    try {
      const {A} = app; await sleep(1200);
      await A.ev("setTool('ocultar'); 1"); await A.ev('(async () => { await boCargar(); boAbrir(); return 1; })()');
      if (antes) await A.ev(antes);
      await A.ev("$('ob-t').value = 'SECRETO77'; boBuscar(); 1"); await sleep(250);
      const iba = await A.ev("$('ob-n').textContent");
      await A.ev(hacer); await quieto(A);
      for (let i = 0; i < 360 && await A.ev("$('ob-buscar').disabled"); i++) await sleep(250);   // 400 páginas: medio minuto en este equipo
      const fin = await A.ev("[$('ob-buscar').disabled, $('ob-n').textContent, BO.res.length]");
      ok(/Buscando/.test(iba) && !fin[0] && !/Buscando/.test(fin[1]) && fin[2] === 400, `${nombre} a mitad de la búsqueda: termina ${J(fin)}`);
    } catch (e) { ok(false, nombre + ' a mitad: ' + e.message.slice(0, 200)); } finally { await app.matar(); }
  }
}

// «Ya marcada» es lo que digan las zonas que hay ahora, no lo que se pulsó antes
async function zonas() {
  const ruta = path.join(trabajo, 'zonas.pdf'), d = await PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (let i = 0; i < 3; i++) { const p = d.addPage([400, 500]); p.drawText('pagina ' + i + ' clave', {x: 40, y: 400, size: 14, font: f}); p.drawText('SECRETO77', {x: 150, y: 400, size: 14, font: f, color: PL.rgb(1, 0, 0)}); }
  const nota = d.context.register(d.context.obj({Type: 'Annot', Subtype: 'Text', Rect: [300, 100, 320, 120], Contents: PL.PDFString.of('apunte SECRETO77')}));
  d.getPage(2).node.set(PL.PDFName.of('Annots'), d.context.obj([nota]));
  fs.writeFileSync(ruta, await d.save());
  const app = await arrancar(trabajo, [ruta]);
  try {
    const {A} = app; await sleep(700);
    await A.ev("(async () => { setTool('ocultar'); await boCargar(); boAbrir(); $('ob-t').value = 'SECRETO77'; await boBuscar(); return 1; })()");
    // por resultado: H = ya marcada, x = por marcar y elegida, . = sin elegir; y lo que se ve en la lista, el botón y los resaltes
    const estado = () => A.ev("(() => { const c = [...document.querySelectorAll('#ob-list input')]; return [c.map(x => x.disabled ? 'H' : x.checked ? 'x' : '.').join(''), $('ob-marcar').disabled ? 0 : +($('ob-marcar').textContent.match(/\\d+/) || [1])[0], document.querySelectorAll('.mk.ob').length].join(' '); })()");
    const es = async (que, quiero) => { await sleep(250); const e = await estado(); ok(e === quiero, `${que}: «${e}» («${quiero}»)`); };
    await es('recién buscado (tres en el texto y una nota)', 'xxxx 4 4');
    await A.ev("$('ob-marcar').click(); 1"); await es('marcadas', 'HHHH 0 0');
    await A.ev("$('o-rdisc').click(); 1"); await es('«Quitar marcas»: vuelven marcadas', 'xxxx 4 4');
    await A.ev("$('ob-marcar').click(); 1"); await es('y se pueden volver a poner', 'HHHH 0 0');
    await A.ev('deshacer(); 1'); await es('deshacer quita la caja de la nota: la nota vuelve', 'HHHx 1 1');
    await A.ev('deshacer(); 1'); await es('deshacer otra vez (la marca de la nota)', 'HHHx 1 1');
    await A.ev('deshacer(); 1'); await es('y otra: vuelve la de la página 3', 'HHxx 2 2');
    await A.ev('red = []; pintarRed(); 1'); await es('sin ninguna zona', 'xxxx 4 4');
    const caja = "BO.res[0].rects[0]";
    await A.ev(`(() => { const r = ${caja}; red.push({i: 0, a: {x: r.x, y: r.y}, b: {x: r.x + 5, y: r.y + 5}}); pintarRed(); return 1; })()`); await es('una zona a mano pequeña en la misma esquina no cuenta', 'xxxx 4 4');
    await A.ev(`(() => { const r = ${caja}; red.push({i: 0, a: {x: r.x + r.w + 4, y: r.y + r.h + 4}, b: {x: r.x - 4, y: r.y - 4}}); pintarRed(); return 1; })()`); await es('una zona a mano que lo tapa entero, sí', 'Hxxx 3 3');
    await A.ev('deshacer(); 1'); await es('y al deshacerla, vuelve', 'xxxx 4 4');
    await A.ev("$('ob-close').click(); $('ob-marcar').click(); 1"); await A.ev("$('o-rdisc').click(); 1"); await sleep(250);
    ok(await A.ev("!document.querySelector('.mk.ob')"), 'con el panel cerrado no aparecen resaltes');
    // marcar, quitar, marcar, deshacer una y volver a marcar: lo guardado no puede llevar el dato
    await A.ev("(async () => { setTool('ocultar'); boAbrir(); return 1; })()"); await sleep(700);
    for (const paso of ["$('ob-marcar').click()", "$('o-rdisc').click()", "$('ob-marcar').click()", 'deshacer()', 'deshacer()', 'deshacer()', "$('ob-marcar').click()"]) { await A.ev(paso + '; 1'); await sleep(300); }
    const r = await aplicarYMirar(app, 'zonas-tapado');
    ok(r.rojos === 0 && !r.texto, `tras quitar, deshacer y volver a marcar, en el PDF guardado quedan ${r.rojos} píxeles del dato${r.texto ? ' y su texto' : ''}`);
  } finally { await app.matar(); }
}

// Con resultados a la vista se abre otro PDF (como al abrirlo desde el Explorador): lo encontrado no puede pasar al nuevo
async function otro(nuevo) {
  const ruta = path.join(trabajo, 'otro.pdf'), d = await PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (let i = 0; i < 2; i++) d.addPage([400, 500]).drawText('SECRETO77', {x: 60, y: 120, size: 14, font: f, color: PL.rgb(1, 0, 0)});
  fs.writeFileSync(ruta, await d.save());
  const app = await arrancar(trabajo, [nuevo()]);
  try {
    const {A} = app; await sleep(700);
    await A.ev("(async () => { setTool('ocultar'); await boCargar(); boAbrir(); $('ob-t').value = 'SECRETO77'; await boBuscar(); return 1; })()");
    const entero = await quedan(app, ruta);
    await app.main(`require('electron').app.emit('second-instance', {}, ['x', ${JSON.stringify(ruta)}], '.'); 1`);
    for (let i = 0; i < 60 && await A.ev('pdf.numPages') !== 2; i++) await sleep(250);
    await sleep(1000);
    const e = await A.ev("[pdf.numPages, BO.res.length, document.querySelectorAll('.mk.ob').length]");
    await A.ev("$('ob-marcar').click(); 1"); await sleep(300);
    const zonas = await A.ev('red.length'), nombre = 'abrir otro PDF con resultados a la vista';
    ok(JSON.stringify(e) === '[2,0,0]' && !zonas, `${nombre}: [páginas, resultados, resaltes] ${JSON.stringify(e)} y «Marcar» pone ${zonas} zonas`);
    const r = await guardarYMirar(app, 'otro-guardado');
    ok(r.texto && r.rojos === entero.rojos && entero.rojos > 0, `${nombre}: el nuevo se guarda intacto (${r.rojos} de ${entero.rojos} píxeles)`);
  } catch (e) { ok(false, 'abrir otro PDF: ' + e.message.split('\n')[0]); } finally { await app.matar(); }
}

// Un escaneo con capa de OCR: medir las letras no puede decodificar sus imágenes (cada página son 11 MB; con 60, más de 600)
async function memoria() {
  const ruta = path.join(trabajo, 'escaneo.pdf'), d = await PDFDocument.create(), f = await d.embedFont('Helvetica'), c = d.context, w = 1700, h = 2200, img = Buffer.alloc(w * h * 3, 250);
  for (let i = 0; i < 60; i++) {
    img.writeUInt32LE(i * 7919, 0);                        // distintas, para que ninguna se comparta
    const im = c.register(PL.PDFRawStream.of(c.obj({Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'FlateDecode'}), require('zlib').deflateSync(img)));
    const p = d.addPage([612, 792]), n = p.node.newXObject('Im', im);
    p.pushOperators(PL.pushGraphicsState(), PL.concatTransformationMatrix(612, 0, 0, 792, 0, 0), PL.drawObject(n), PL.popGraphicsState());
    p.setFont(f); p.pushOperators(PL.beginText(), PL.setFontAndSize(p.fontKey, 11), PL.setTextRenderingMode(3), PL.setTextMatrix(1, 0, 0, 1, 40, 700), PL.showText(f.encodeText('contrato SECRETO77 pagina ' + i)), PL.endText());
  }
  fs.writeFileSync(ruta, await d.save());
  const que = [['Ctrl+F', `(async () => { abrirBusqueda(); $('fq').value = 'contrato'; const a = afinar; const fin = new Promise(r => { afinar = async (...x) => { await a(...x); r(S.matches.length); }; }); await buscar(false); return fin; })()`],
    ['«Buscar qué ocultar»', `(async () => { setTool('ocultar'); await boCargar(); boAbrir(); $('ob-t').value = 'SECRETO77'; await boBuscar(); return BO.res.length; })()`]];
  for (const [nombre, hacer] of que) {
    const app = await arrancar(trabajo, [ruta]);
    try {
      const {A} = app; await sleep(3000);
      const antes = (await app.main('R.medida()')).mb; let pico = antes, sigue = true;
      const mira = (async () => { while (sigue) { pico = Math.max(pico, (await app.main('R.medida()')).mb); await sleep(100); } })();
      const hallados = await A.ev(hacer); await sleep(500); sigue = false; await mira;
      if (process.env.DETALLE) console.log("      antes", antes, "pico", pico);
      ok(hallados === 60 && pico - antes < 400, `escaneo de 60 páginas, ${nombre}: ${hallados} resultados y el pico sube ${pico - antes} MB (tope 400)`);
    } catch (e) { ok(false, `escaneo de 60 páginas, ${nombre}: ${e.message.split('\n')[0]}`); } finally { await app.matar(); }
  }
}

(async () => {
  fs.rmSync(trabajo, {recursive: true, force: true}); fs.mkdirSync(trabajo, {recursive: true});
  if (process.env.SOLO === 'cambios') { await cambios(); console.log(`${n - mal}/${n} bien`); process.exit(mal ? 1 : 0); }
  const origen = path.join(trabajo, 'datos.pdf'), destino = path.join(trabajo, 'tapado.pdf'), cajas = await fabricar(origen), paginas = cajas.ocr.pag + 1;
  console.log('app: ' + RAIZ + ' · ' + cajas.length + ' datos en ' + paginas + ' páginas');
  const app = await arrancar(trabajo, [origen]);
  try {
    const {A} = app; await sleep(800);
    await A.ev("setTool('ocultar'); 1");
    await A.ev(`(async () => { await boCargar(); boAbrir(); $('ob-t').value = ${JSON.stringify([...DATOS, ...DLIG, 'SECRETO77'].join('\n'))}; document.querySelectorAll('#obus [data-p]').forEach(c => c.checked = false); $('ob-pal').checked = false; await boBuscar(); return 1; })()`);
    const hallados = await A.ev('BO.res.length');
    const aviso = () => A.ev("$('ob-aviso')?.offsetHeight > 0 && $('ob-aviso').textContent");
    ok(/letras muy separadas/.test(await aviso()), 'con resultados se avisa de revisar las páginas');
    const esperados = cajas.length + 2;                    // y los dos verticales
    ok(hallados === esperados, `encuentra los ${esperados} datos (${hallados})`);
    if (hallados !== esperados) {                      // cuáles faltan, por página y dato
      const h = await A.ev('BO.res.map(m => m.page + "|" + m.hit)');
      for (const k of [...new Set(cajas.map(c => c.pag + '|' + c.dato))]) { const hay = h.filter(x => x === k).length, van = cajas.filter(c => c.pag + '|' + c.dato === k); if (hay !== van.length) console.log(`  página|dato ${k}: ${hay} de ${van.length}`); }
      console.log('  texto leído: ' + await A.ev('textoPagina(pdf, 1).then(t => t.items.map(i => i.str).join("|").slice(-900))'));
    }
    try {
    const capa = await A.ev(`(async () => { const t = await textoPagina(pdf, ${cajas.ocr.pag + 1}); await medidas(pdf, ${cajas.ocr.pag + 1}, t); const s = t.items.map(i => i.str).join(''), k = s.indexOf('12345'); return rectasTapar(t, k, k + 5)[0].w; })()`);
    ok(capa >= cajas.ocr.palabra - .1, `en una capa de OCR se tapa la palabra entera (${capa.toFixed(1)} de ${cajas.ocr.palabra.toFixed(1)} pt)`);
    // un trozo que no se pueda emparejar signo a signo se tapa entero (y al resaltar no se infla)
    const plan = await A.ev(`(async () => { const t = await textoPagina(pdf, 1); await medidas(pdf, 1, t); const con = t.items.filter(i => i.str.trim()), k = t.items.indexOf(con[0]), desde = t.items.slice(0, k).reduce((a, i) => a + i.str.length, 0);
      const sin = con.filter(i => !i.cx).length; con[0].cx = null; const r = rectasTapar(t, desde + 2, desde + 4)[0], s = rectas(t, desde + 2, desde + 4)[0]; t.med = null; await medidas(pdf, 1, t); return {sin, tapa: r.w, resalta: s.w, trozo: con[0].width}; })()`);
    ok(plan.sin === 0 && plan.tapa >= plan.trozo && plan.resalta < plan.trozo / 2, 'sin medida segura se tapa el trozo entero ' + JSON.stringify(plan));
    } catch (e) { ok(false, 'medida de las letras: ' + e.message.split('\n')[0]); }
    await A.ev("(async () => { const v = $('ob-t').value; $('ob-t').value = 'zzzz-no-esta'; await boBuscar(); const r = $('ob-aviso')?.offsetHeight > 0 && !BO.res.length; $('ob-t').value = v; await boBuscar(); window.SINRES = r; return 1; })()");
    ok(await A.ev('SINRES === true'), 'y también cuando no se encuentra nada');
    await A.ev('boMarcar(); boCerrar(); aplicarRed()');
    for (let i = 0; i < 100 && !await A.ev("!!$('dtool').open"); i++) await sleep(200);
    await A.ev("$('tok').click(); 1");
    for (let i = 0; i < 600 && await A.ev('red.length > 0 || $("dtool").open'); i++) await sleep(300);
    await app.main(`R.guardarEn(${JSON.stringify(destino)})`); await A.ev('guardar(true)'); await sleep(800);
    ok(fs.existsSync(destino), 'guarda el PDF tapado');
    // lo guardado: sin texto, y cada caja real, negra entera
    const res = await A.ev(`(async () => {
      const d = await pdfjsLib.getDocument({data: (await api.read(${JSON.stringify(destino)})).data, isEvalSupported: false}).promise, cajas = ${JSON.stringify([...cajas, ...cajas.vert])}, E = 3, out = []; let texto = '';
      for (let i = 1; i <= d.numPages; i++) {
        const p = await d.getPage(i), vp = p.getViewport({scale: E}), cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently: true}); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await p.render({canvasContext: cx, viewport: vp, background: '#fff', intent: 'print'}).promise;
        texto += (await p.getTextContent()).items.map(t => t.str).join(' ');
        const px = cx.getImageData(0, 0, cv.width, cv.height).data;
        const oscuro = (u, v, c) => { const r = c.g * Math.PI / 180, [x, y] = vp.convertToViewportPoint(c.o[0] + u * Math.cos(r) - v * Math.sin(r), c.o[1] + u * Math.sin(r) + v * Math.cos(r)); const k = (Math.floor(y) * cv.width + Math.floor(x)) * 4; return px[k] + px[k + 1] + px[k + 2] < 200; };
        for (const c of cajas) {
          if (c.pag !== i - 1) continue;
          const vista = u => { for (let v = c.v0 ?? -.2 * ${T}; v <= (c.v1 ?? .8 * ${T}); v += .4) if (!oscuro(u, v, c)) return true; return false; };
          const u = []; for (let x = c.x0 + .3; x <= c.x1 - .3; x += .3) u.push(x);
          const v = u.map(vista); if (!v.includes(true)) continue;
          // puntos seguidos a la vista desde cada borde, y en total
          let a = 0, b = v.length - 1; while (a < v.length && v[a]) a++; while (b >= a && v[b]) b--;
          out.push({letra: c.letra, caso: c.caso, dato: c.dato, izq: +(a * .3).toFixed(1), der: +((v.length - 1 - b) * .3).toFixed(1), total: +(v.filter(Boolean).length * .3).toFixed(1)});
        }
      }
      d.destroy();
      return {out, texto};
    })()`);
    const bytes = fs.existsSync(destino) ? fs.readFileSync(destino).toString('latin1') : '';
    ok(!/12345678Z|Millifill|mimosa|Griffin|Ruffino/i.test(res.texto + bytes), 'el dato no queda en el texto ni en el archivo');
    const letras = [...new Set([...cajas, ...cajas.vert].map(c => c.letra))];
    if (process.env.DETALLE) for (const x of res.out) console.log('   ', JSON.stringify(x));
    for (const l of letras) {
      const m = res.out.filter(x => x.letra === l), peor = k => Math.max(0, ...m.map(x => x[k]));
      ok(!m.length, `${l}: ${m.length ? `${m.length} datos a la vista; hasta ${peor('izq')} pt por la izquierda, ${peor('der')} por la derecha y ${peor('total')} en total (${[...new Set(m.map(x => x.caso))].join(', ')})` : 'todo tapado'}`);
    }
  } finally { await app.matar(); }
  await cambios();
  await memoria();
  console.log(`${n - mal}/${n} bien`); process.exit(mal ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
