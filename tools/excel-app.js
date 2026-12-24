'use strict';
// «PDF a Excel» (T11) en la app real: node tools/excel-app.js <carpeta del equipo de pruebas> [carpeta de trabajo]
// Perfil propio y puerto libre; MIPDF_TEST_SAVE_DIR (solo vale sin empaquetar) evita el diálogo de guardado. Deja capturas para mirarlas.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const ExcelJS = require('../lib/exceljs.min.js');
const fx = path.resolve(process.argv[2] || ''), trabajo = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-xl-')));
const RAIZ = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.log('FALLO: ' + m); } else console.log('  ok  ' + m); };
const limpia = d => { fs.rmSync(d, {recursive: true, force: true}); fs.mkdirSync(d, {recursive: true}); return d; };

async function conApp(pdf, salida, fn) {
  const port = await libre(), ud = limpia(path.join(trabajo, 'ud' + port));
  const pr = spawn(path.join(RAIZ, 'node_modules', 'electron', 'dist', 'electron.exe'), [RAIZ, pdf, '--user-data-dir=' + ud, '--remote-debugging-port=' + port, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], {stdio: 'ignore', env: {...process.env, MIPDF_TEST_SAVE_DIR: salida}});
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await sleep(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && /index\.html/.test(x.url)); } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const q = new Map(); const errores = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (q.has(m.id)) q.get(m.id)(m); if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception || {}).description); };
    const cdp = (method, params) => new Promise(r => { const i = ++id; q.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });
    const ev = ex => cdp('Runtime.evaluate', {expression: ex, awaitPromise: true, returnByValue: true}).then(m => m.result.exceptionDetails ? 'ERR ' + (m.result.exceptionDetails.exception && m.result.exceptionDetails.exception.description) : m.result.result.value);
    await cdp('Runtime.enable', {});
    for (let i = 0; i < 80; i++) { if (await ev("typeof pdf!=='undefined'&&!!pdf&&!!document.querySelector('#p0 canvas')&&!busy") === true) break; await sleep(400); }
    const foto = async nombre => { const r = await cdp('Page.captureScreenshot', {}); fs.writeFileSync(path.join(trabajo, nombre), Buffer.from(r.result.data, 'base64')); };
    const $ = s => `document.getElementById('${s}')`;
    const abre = async () => { await ev("excelCmd(); 1"); for (let i = 0; i < 40 && !(await ev(`!!${$('xl-opt')}`)); i++) await sleep(200); };
    const busca = async () => { await ev(`${$('tform')}.requestSubmit(); 1`); for (let i = 0; i < 100; i++) { await sleep(300); if (await ev(`(${$('xl-res')} && !${$('xl-res')}.hidden || !!${$('xl-ocr')}) && ${$('tok')} && !${$('tok')}.disabled`)) break; } await sleep(600); };
    const guarda = async () => { await ev(`${$('tform')}.requestSubmit(); 1`); for (let i = 0; i < 100; i++) { await sleep(300); if (!(await ev("!!document.querySelector('dialog#dtool[open]')"))) return true; } return false; };
    const tecla = (sel, key) => ev(`(()=>{const e=document.querySelector('${sel}'); if(!e) return false; e.focus(); e.dispatchEvent(new KeyboardEvent('keydown',{key:'${key}',bubbles:true,cancelable:true})); return true})()`);
    await fn({ev, cdp, foto, abre, busca, guarda, tecla, $});
    ok(!errores.length, 'sin errores en la app' + (errores.length ? ': ' + errores[0] : ''));
  } finally { pr.kill(); try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(1500); }
}
const libro = async dir => { const f = fs.readdirSync(dir).find(x => /\.xlsx$/.test(x)); if (!f) return null; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(fs.readFileSync(path.join(dir, f))); wb.archivo = f; return wb; };

(async () => {
  console.log('tabla.pdf: buscar, revisar y guardar');
  let out = limpia(path.join(trabajo, 'tabla'));
  await conApp(path.join(fx, 'tabla.pdf'), out, async a => {
    await a.ev("abrirHerr(); pintarHerr('excel'); 1");
    ok(await a.ev("[...document.querySelectorAll('.ho')].some(o=>/PDF a Excel/.test(o.textContent) && o.getAttribute('aria-disabled')!=='true')"), 'Ctrl+K lo encuentra');
    await a.ev("cerrarHerr(); 1");
    await a.abre(); await a.foto('xl-1.png'); await a.busca();
    ok(/^3 tablas en 1 página/.test(await a.ev(`${a.$('xl-sum')}.textContent`)), '3 tablas detectadas');
    ok(await a.ev("document.querySelectorAll('.xl-caja').length") === 3, 'recuadros sobre la página');
    ok(await a.ev("!!document.querySelector('.xl-tabla td.num')"), 'la vista previa marca los números');
    await a.ev("document.documentElement.dataset.theme='light'; 1"); await a.foto('xl-claro.png');
    await a.ev("document.documentElement.dataset.theme='dark'; 1"); await a.foto('xl-oscuro.png');
    ok(!fs.readdirSync(out).length, 'nada se guarda antes de pulsar «Guardar»');
    ok(await a.guarda(), 'se cierra al guardar');
  });
  let wb = await libro(out);
  ok(wb && wb.archivo === 'tabla-convertido.xlsx' && wb.worksheets.length === 3 && wb.worksheets[0].getCell('C2').value === 1.2 && wb.worksheets[0].getCell('B2').value === 10, 'xlsx: 3 hojas con números de verdad' + (wb ? ' (' + wb.worksheets.map(w => w.name).join(', ') + ')' : ''));

  console.log('corregir a mano: quitar una columna con el teclado, desmarcar, dibujar con el ratón, todo en una hoja');
  out = limpia(path.join(trabajo, 'mano'));
  await conApp(path.join(fx, 'tabla.pdf'), out, async a => {
    await a.abre(); await a.busca();
    const texto = () => a.ev("document.querySelector('.xl-tabla').rows[0].cells.length");
    ok(await a.tecla('.xl-lin.v[data-i="2"]', 'Delete') && await texto() === 3, 'Supr sobre una línea une dos columnas');
    ok(await a.ev("/a mano/.test(document.querySelector('.xl-sel').textContent)"), 'la lista dice que está corregida a mano');
    await a.ev(`${a.$('xl-col')}.click(); 1`); ok(await texto() === 4, '«+ Columna» la vuelve a partir');
    const x0 = await a.ev("+document.querySelector('.xl-lin.v[data-i=\"1\"]').getAttribute('aria-valuenow')"); await a.tecla('.xl-lin.v[data-i="1"]', 'ArrowRight');
    ok(await a.ev("+document.querySelector('.xl-lin.v[data-i=\"1\"]').getAttribute('aria-valuenow')") === x0 + 3 && await a.ev("document.activeElement.dataset.i") === '1', 'las flechas mueven la línea y el foco se queda');
    await a.ev("document.querySelector('#xl-lista input').click(); 1");
    ok(await a.ev("document.querySelectorAll('.xl-caja.fuera').length === 0 && /no se guardará/.test(document.getElementById('xl-previa').textContent) || !document.querySelector('#xl-lista input').checked"), 'desmarcar una tabla');
    await a.ev(`${a.$('xl-quita')}.click(); 1`);
    ok(await a.ev("document.querySelectorAll('.xl-caja').length") === 2, '«Quitar»');
    // dibujar con el ratón alrededor de la tabla sin líneas
    const r = await a.ev("(()=>{const b=document.getElementById('xl-capa').getBoundingClientRect(), k=b.width/595.28; return {x:b.left,y:b.top,k}})()");
    const raton = (type, px, py) => a.cdp('Input.dispatchMouseEvent', {type, x: r.x + px * r.k, y: r.y + py * r.k, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1});
    await raton('mousePressed', 50, 60); await raton('mouseMoved', 250, 90); await raton('mouseMoved', 470, 140); await raton('mouseReleased', 470, 140); await sleep(300);
    ok(await a.ev("document.querySelectorAll('.xl-caja').length") >= 2, 'recuadro dibujado con el ratón');
    await a.ev(`${a.$('xl-modo')}.value='una'; 1`); await a.foto('xl-mano.png'); await a.guarda();
  });
  wb = await libro(out); ok(wb && wb.worksheets.length === 1, 'xlsx en una sola hoja');

  console.log('sin copiar, escaneado, sin tablas, cambio de documento y cancelar');
  await conApp(path.join(fx, 'restringido.pdf'), limpia(path.join(trabajo, 'r')), async a => {
    await a.ev("excelCmd(); 1"); await sleep(1500);
    ok(!(await a.ev("!!document.querySelector('dialog#dtool[open]')")) && /no permite copiar/.test(await a.ev(`${a.$('toast')}.textContent`)), 'PDF que no permite copiar: se bloquea');
  });
  await conApp(path.join(fx, 'escaneado.pdf'), limpia(path.join(trabajo, 's')), async a => {
    await a.abre(); await a.busca();
    ok(await a.ev(`!!${a.$('xl-ocr')} && ${a.$('tok')}.textContent`) === 'Reconocer texto (OCR)', 'escaneado: ofrece el OCR con un botón');
    await a.ev(`${a.$('tform')}.requestSubmit(); 1`); for (let i = 0; i < 40 && !(await a.ev("/OCR|Reconocer/.test(document.querySelector('dialog[open]')?.innerText||'') && !document.getElementById('xl-opt')")); i++) await sleep(300);
    ok(await a.ev("!!document.querySelector('dialog[open]') && !document.getElementById('xl-opt')"), 'el botón abre el diálogo de OCR');
  });
  await conApp(path.join(fx, 'xl-texto.pdf'), limpia(path.join(trabajo, 't')), async a => {
    await a.abre(); await a.busca();
    ok(/No se encontraron tablas/.test(await a.ev(`${a.$('xl-lista')}.textContent`)), 'sin tablas: lo dice y deja dibujar');
    await a.ev(`${a.$('tform')}.requestSubmit(); 1`); await sleep(800);
    ok(/No hay ninguna tabla/.test(await a.ev(`${a.$('terr')}.textContent`)), 'no guarda un libro vacío');
    await a.ev(`${a.$('xl-nueva')}.click(); 1`); ok(await a.ev("document.querySelectorAll('.xl-caja').length") === 1, '«+ Tabla» sin ratón');
  });
  await conApp(path.join(fx, 'grande.pdf'), limpia(path.join(trabajo, 'g')), async a => {
    await a.abre(); await a.ev(`${a.$('tform')}.requestSubmit(); 1`);
    for (let i = 0; i < 100 && !(await a.ev("document.getElementById('dtarea').open")); i++) await sleep(20);
    const habia = await a.ev("document.getElementById('dtarea').open"), t0 = Date.now(); await a.ev("document.getElementById('tacan').click(); 1");
    for (let i = 0; i < 100 && await a.ev("document.getElementById('dtarea').open"); i++) await sleep(30);
    ok(!habia || (Date.now() - t0 < 1000 && await a.ev("document.getElementById('xl-res').hidden")), habia ? 'Cancelar para en ' + (Date.now() - t0) + ' ms' : 'fue tan rápido que no hubo barra (sin comprobar)');
    const t1 = Date.now(); await a.busca(); ok(!(await a.ev(`${a.$('xl-res')}.hidden`)), '300 páginas leídas en ' + ((Date.now() - t1) / 1000).toFixed(1) + ' s');
    await a.ev("bytes = bytes.slice(); 1"); await a.ev(`${a.$('tform')}.requestSubmit(); 1`); await sleep(800);
    ok(/documento cambió|No hay ninguna tabla/.test(await a.ev(`${a.$('terr')}.textContent`)), 'si el documento cambia, no se guarda nada');
  });

  console.log('revisión 17: deshacer, arrastrar sin borrar, avisos de todas las tablas y /Info raro');
  await conApp(path.join(fx, 'tabla.pdf'), limpia(path.join(trabajo, 'u')), async a => {
    await a.abre(); await a.busca();
    const estado = () => a.ev("JSON.stringify([document.querySelectorAll('.xl-caja').length, document.querySelectorAll('.xl-caja.fuera').length, [...document.querySelectorAll('#xl-lista .xl-ver')].map(b=>b.textContent)])");
    const ini = await estado();
    ok(await a.ev(`${a.$('xl-undo')}.disabled`) === true, '«Deshacer» apagado al empezar');
    const r = await a.ev("(()=>{const b=document.getElementById('xl-capa').getBoundingClientRect(), k=b.width/595.28; return {x:b.left,y:b.top,k}})()");
    const raton = (type, px, py) => a.cdp('Input.dispatchMouseEvent', {type, x: r.x + px * r.k, y: r.y + py * r.k, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1});
    await raton('mousePressed', 20, 20); await raton('mouseMoved', 300, 300); await raton('mouseMoved', 560, 500); await raton('mouseReleased', 560, 500); await sleep(400);
    const tras = JSON.parse(await estado());
    ok(tras[0] === 4 && tras[1] === 3, 'arrastrar desde un hueco no borra las otras tablas: las desmarca (' + tras.slice(0, 2) + ')');
    await a.ev("dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true})); 1");
    ok(await estado() === ini, 'Ctrl+Z vuelve a las tres tablas');
    await a.tecla('.xl-lin.v[data-i="2"]', 'Delete'); ok(await estado() !== ini, 'quitar una columna cambia la tabla');
    await a.ev(`${a.$('xl-undo')}.click(); 1`); ok(await estado() === ini && await a.ev("!!document.querySelector('dialog#dtool[open]')"), '«Deshacer» la recupera y el diálogo sigue abierto');
    ok(await a.ev("document.activeElement.id") === 'xl-nueva', 'al deshacer el último paso el foco queda en un botón');
  });
  await conApp(path.join(fx, 'xl-en.pdf'), limpia(path.join(trabajo, 'av')), async a => {
    await a.abre(); await a.busca(); await a.foto('xl-avisos.png');
    const t = await a.ev(`${a.$('xl-avisos')}.textContent`);
    ok(/día\/mes o mes\/día/.test(t) && /miles o decimales/.test(t), 'avisos de las dos tablas a la vez');
    ok(await a.ev("document.querySelectorAll('.xl-ojo').length") === 2 && /antes de guardar/.test(await a.ev(`${a.$('xl-navisos')}.textContent`)), 'marca en la lista y contador antes de guardar');
  });
  await conApp(path.join(fx, 'xl-union.pdf'), limpia(path.join(trabajo, 'un')), async a => {
    await a.abre(); await a.busca();
    const hojas = () => a.ev(`${a.$('xl-sum')}.textContent`);
    ok(/^1 tabla /.test(await hojas()) && await a.ev("!!document.querySelector('.xl-sep')"), 'unión dudosa: aviso con botón «Separar» antes de guardar');
    ok(!/\(p\. \d\) \(p\. \d\)/.test(await a.ev(`${a.$('xl-avisos')}.textContent`)), 'sin «(p. 1) (p. 1)» repetido');
    await a.foto('xl-union.png');
    await a.ev("document.querySelector('.xl-sep').click(); 1"); await sleep(300);
    ok(/^2 tablas /.test(await hojas()), '«Separar» deja dos tablas');
    await a.ev(`${a.$('xl-undo')}.click(); 1`); ok(/^1 tabla /.test(await hojas()), 'y se puede deshacer');
  });
  await conApp(path.join(fx, 'info-rara.pdf'), limpia(path.join(trabajo, 'i')), async a => {
    ok(await a.ev("!!pdf && pdf.numPages") === 1, '/Producer que no es texto: el PDF abre');
    await a.ev("propiedades(); 1"); await sleep(1200);
    ok(await a.ev("!!document.getElementById('p-t')"), 'y «Propiedades» también');
  });

  // un PDF hecho por otro programa (Chromium, desde informe.docx con «Word a PDF») → Excel
  console.log('PDF salido de «Word a PDF»');
  const informe = path.join(fx, 'informe.docx');
  if (fs.existsSync(informe)) {
    out = limpia(path.join(trabajo, 'word'));
    await conApp(path.join(fx, 'tabla.pdf'), out, async a => {
      const b64 = fs.readFileSync(informe).toString('base64');
      await a.ev(`(async()=>{const s=await api.officePdf({tipo:'docx',data:Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0))}); await nuevo(s.pdf.slice(),'informe.pdf'); return 1})()`);
      await a.abre(); await a.busca(); await a.foto('xl-word.png'); await a.guarda();
    });
    wb = await libro(out);
    const g = wb ? wb.worksheets[0].getSheetValues().slice(1).map(f => [1, 2, 3, 4].map(i => f[i] ?? null)) : [];
    const quiero = [['Trimestre', 'Región', 'Ventas', 'Notas'], ['T1', 'Norte', 1234.56, 'Subida del 5 %'], [null, 'Sur', 987, 'Combinada (dos columnas)'], ['Total del año (celda combinada en horizontal)', null, 2221.56, null]];
    let bien = 0; quiero.forEach((f, r) => f.forEach((q, c) => { const cel = wb && wb.worksheets[0].getCell(r + 1, c + 1), v = !cel || (cel.isMerged && cel.master !== cel) ? null : cel.value; if (v === q) bien++; }));
    ok(bien === 16, `tabla de Word: ${bien}/16 celdas exactas ${JSON.stringify(g[1])}`);
  }
  console.log(`${n - mal} de ${n} comprobaciones bien. Salida en ${trabajo}`);
})().catch(e => { console.error(e); process.exit(1); });
