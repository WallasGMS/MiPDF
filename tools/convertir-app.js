'use strict';
// Prueba de PDF a Markdown / PowerPoint dentro de la app real (Electron + protocolo de depuración): node tools/convertir-app.js <carpeta del equipo de pruebas> [carpeta de trabajo]
// Usa MIPDF_TEST_SAVE_DIR (solo vale sin empaquetar) para no abrir diálogos de guardado, un perfil propio y un puerto libre. Mide tiempos y valida el .pptx con tools/ooxml-check.js.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const {comprobar} = require('./ooxml-check');
const fx = path.resolve(process.argv[2] || ''), trabajo = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-conv-')));
const RAIZ = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('FALLO: ' + m); process.exitCode = 1; } else console.log('  ok  ' + m); };

async function conApp(pdf, salida, fn) {
  const port = await libre(), pr = spawn(path.join(RAIZ, 'node_modules', 'electron', 'dist', 'electron.exe'), [RAIZ, pdf, '--user-data-dir=' + path.join(trabajo, 'ud' + port), '--remote-debugging-port=' + port], {stdio: 'ignore', env: {...process.env, MIPDF_TEST_SAVE_DIR: salida}});
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await sleep(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const q = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && q.has(m.id)) { q.get(m.id)(m); q.delete(m.id); } };
    const ev = ex => new Promise(r => { const i = ++id; q.set(i, r); ws.send(JSON.stringify({id: i, method: 'Runtime.evaluate', params: {expression: ex, awaitPromise: true, returnByValue: true}})); }).then(m => m.result.exceptionDetails ? 'ERR ' + (m.result.exceptionDetails.exception && m.result.exceptionDetails.exception.description) : m.result.result.value);
    for (let i = 0; i < 80; i++) { if (await ev("typeof pdf!=='undefined'&&!!pdf&&!!document.querySelector('#p0 canvas')&&!busy") === true) break; await sleep(500); }
    return await fn(ev);
  } finally { pr.kill(); try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(2500); }
}
const limpia = d => { fs.rmSync(d, {recursive: true, force: true}); fs.mkdirSync(d, {recursive: true}); return d; };
const esperaFin = async ev => { for (let i = 0; i < 400; i++) { await sleep(300); if (!(await ev("!!document.querySelector('dialog#dtool[open]')")) && !(await ev("document.getElementById('dtarea').open"))) return; } };

(async () => {
  console.log('Markdown con imágenes (md.pdf)');
  let out = limpia(path.join(trabajo, 'md'));
  await conApp(path.join(fx, 'md.pdf'), out, async ev => {
    await ev("(async()=>{await convertirCargar(); convertirTextoDialogo(); return 1})()"); await sleep(400);
    await ev("document.getElementById('cv-img').checked=true; document.getElementById('tform').requestSubmit(); 1");
    for (let i = 0; i < 100 && await ev("document.getElementById('cv-res').hidden"); i++) await sleep(300);
    ok(/3 páginas · \d+ palabras · 7 títulos · 7 elementos de lista · 2 tablas · 1 imagen/.test(await ev("document.getElementById('cv-sum').textContent")), 'resumen antes de guardar');
    await ev("document.getElementById('tform').requestSubmit(); 1"); await sleep(2000);
  });
  const md = fs.readFileSync(path.join(out, 'md-texto.md'), 'utf8');
  ok(fs.existsSync(path.join(out, 'imagenes', 'pagina-3-imagen-1.png')) && md.includes('![Imagen](imagenes/pagina-3-imagen-1.png)'), 'md + carpeta imagenes/ con el nombre enlazado');

  for (const [modo, rango] of [['img', ''], ['txt', '']]) {
    console.log('PowerPoint ' + modo);
    out = limpia(path.join(trabajo, 'pp-' + modo));
    await conApp(path.join(fx, 'md.pdf'), out, async ev => {
      await ev("(async()=>{await convertirCargar(); convertirPptxDialogo(); return 1})()"); await sleep(400);
      if (modo === 'txt') await ev("document.querySelector('input[name=pp-m][value=txt]').checked=true; 1");
      await ev("document.getElementById('tform').requestSubmit(); 1"); await esperaFin(ev);
    });
    const f = fs.readdirSync(out).find(x => /\.pptx$/.test(x)); ok(!!f, 'se guardó el .pptx');
    const r = await comprobar(fs.readFileSync(path.join(out, f))); ok(!r.problemas.length && r.diapositivas === 3, `ooxml-check: ${r.partes} partes, ${r.diapositivas} diapositivas, ${r.problemas.length} problemas ${r.problemas.join('; ')}`);
  }

  console.log('PowerPoint editable: guiones como en Word y textos separados');
  for (const [pdf, re, que] of [['word-codigos.pdf', /AB-12 [\s\S]*555-200 [\s\S]*X-200 [\s\S]*franco-\s?alemán/, 'guion pegado sin espacio y compuesto conservado'], ['word-firmas.pdf', /Ana Ruiz Soto\tLuis Mora Paz\n[\s\S]*Directora general\tGerente de compras/, 'firmas con tabulador y salto']]) {
    out = limpia(path.join(trabajo, 'pp-' + pdf));
    await conApp(path.join(fx, pdf), out, async ev => {
      await ev("(async()=>{await convertirCargar(); convertirPptxDialogo(); return 1})()"); await sleep(400);
      await ev("document.querySelector('input[name=pp-m][value=txt]').checked=true; document.getElementById('tform').requestSubmit(); 1"); await esperaFin(ev);
    });
    const f = fs.readdirSync(out).find(x => /\.pptx$/.test(x)); let t = '';
    if (f) { const z = await require('../lib/jszip.min.js').loadAsync(fs.readFileSync(path.join(out, f))); t = (await z.file('ppt/slides/slide1.xml').async('string')).replace(/<a:br\/>|<\/a:p>/g, '\n').replace(/<[^>]*>/g, ''); }
    ok(re.test(t), que + (re.test(t) ? '' : ': ' + JSON.stringify(t.slice(0, 300))));
  }

  console.log('50 páginas (grande.pdf, 1-50)');
  for (const modo of ['img', 'txt']) {
    out = limpia(path.join(trabajo, 'g-' + modo)); let seg = 0;
    await conApp(path.join(fx, 'grande.pdf'), out, async ev => {
      await ev("(async()=>{await convertirCargar(); convertirPptxDialogo(); return 1})()"); await sleep(400);
      await ev("document.querySelector('input[name=pp][value=rng]').checked=true; document.getElementById('pp-r').value='1-50'; " + (modo === 'txt' ? "document.querySelector('input[name=pp-m][value=txt]').checked=true; " : '') + '1');
      const t0 = Date.now(); await ev("document.getElementById('tform').requestSubmit(); 1"); await esperaFin(ev); seg = (Date.now() - t0) / 1000;
    });
    const f = fs.readdirSync(out).find(x => /\.pptx$/.test(x)), r = await comprobar(fs.readFileSync(path.join(out, f)));
    // tope con margen: 50 diapositivas miden 7–10 s con el equipo libre, ~26 s en el equipo del revisor, 27–32 s con Roblox Studio abierto y 61–77 s con la CPU al 87 %
    ok(seg < 60 && !r.problemas.length && r.diapositivas === 50, `50 diapositivas (${modo}) en ${seg.toFixed(1)} s, ${(fs.statSync(path.join(out, f)).size / 1048576).toFixed(1)} MB, ooxml ${r.problemas.length} problemas`);
  }

  console.log('Casos límite');
  out = limpia(path.join(trabajo, 'lim'));
  await conApp(path.join(fx, 'escaneado.pdf'), out, async ev => {
    await ev("(async()=>{await convertirCargar(); convertirTextoDialogo(); return 1})()"); await sleep(400);
    await ev("document.getElementById('tform').requestSubmit(); 1");
    for (let i = 0; i < 100 && !(await ev("document.getElementById('terr').textContent")); i++) await sleep(300);
    ok(/no tienen texto \(parece un escaneo\)/.test(await ev("document.getElementById('terr').textContent")), 'escaneado: mensaje que dice qué hacer');
  });
  await conApp(path.join(fx, 'restringido.pdf'), out, async ev => {
    await ev("(async()=>{await convertirCargar(); convertirTextoDialogo(); return 1})()"); await sleep(600);
    ok(/no permite copiar/.test(await ev("(document.getElementById('toast')||{}).textContent")) && !(await ev("!!document.querySelector('dialog#dtool[open]')")), 'restringido (sin copiar): se bloquea con mensaje');
  });
  console.log(`${n} comprobaciones` + (process.exitCode ? ' (HAY FALLOS)' : ' correctas'));
})().catch(e => { console.error(e); process.exit(1); });
