'use strict';
// «PDF a PDF/A-2b» (T13) en la app real: node tools/pdfa-app.js <carpeta del equipo de pruebas> [carpeta de trabajo]
// Dos partes que se pueden lanzar por separado (tercer argumento): «casos» (~2 min) y «grande» (300 páginas, mide tiempos: sola). Sin él, las dos.
// Perfil propio y puerto libre; MIPDF_TEST_SAVE_DIR (solo vale sin empaquetar) evita el diálogo de guardado.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const L = require('../lib/pdf-lib.min.js'), PDFA = require('../pdfa.js');
const csOps = new Function('nomPdf', fs.readFileSync(path.join(__dirname, '..', 'contenido.js'), 'utf8') + ';return csOps')(s => s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
const fx = path.resolve(process.argv[2] || ''), trabajo = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-pa-')));
const RAIZ = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.log('FALLO: ' + m); } else console.log('  ok  ' + m); };
const limpia = d => { fs.rmSync(d, {recursive: true, force: true}); fs.mkdirSync(d, {recursive: true}); return d; };

async function conApp(pdf, salida, fn) {
  const port = await libre(), ud = limpia(path.join(trabajo, 'ud' + port));
  const pr = spawn(path.join(RAIZ, 'node_modules', 'electron', 'dist', 'electron.exe'), [RAIZ, path.join(fx, pdf), '--user-data-dir=' + ud, '--remote-debugging-port=' + port, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], {stdio: 'ignore', env: {...process.env, MIPDF_TEST_SAVE_DIR: salida}});
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await sleep(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && /index\.html/.test(x.url)); } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const q = new Map(), errores = [], red = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (q.has(m.id)) q.get(m.id)(m); if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception || {}).description); if (m.method === 'Network.requestWillBeSent' && /^(https?|wss?):/i.test(m.params.request.url)) red.push(m.params.request.url); };
    const cdp = (method, params) => new Promise(r => { const i = ++id; q.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });
    const ev = ex => cdp('Runtime.evaluate', {expression: ex, awaitPromise: true, returnByValue: true}).then(m => m.result.exceptionDetails ? 'ERR ' + (m.result.exceptionDetails.exception && m.result.exceptionDetails.exception.description) : m.result.result.value);
    await cdp('Runtime.enable', {}); await cdp('Network.enable', {});
    for (let i = 0; i < 80; i++) { if (await ev("typeof pdf!=='undefined'&&!!pdf&&!!document.querySelector('#p0 canvas')&&!busy") === true) break; await sleep(400); }
    const foto = async nombre => { const r = await cdp('Page.captureScreenshot', {}); fs.writeFileSync(path.join(trabajo, nombre), Buffer.from(r.result.data, 'base64')); };
    const $ = s => `document.getElementById('${s}')`;
    const espera = async (cond, ms = 60000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(cond) === true) return true; await sleep(100); } return false; };
    const abre = async () => { await ev('pdfaCmd(); 1'); return espera(`!!${$('pa-opt')}`); };
    const tecla = async (key, code, extra = {}) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {type, key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' ? {text: '\r'} : {}), ...extra}); };
    const pulsa = async () => { await ev(`${$('tform')}.requestSubmit(); 1`); await sleep(300); return espera(`!${$('tok')}.disabled && !${$('dtarea')}.open`, 120000); };
    await fn({ev, foto, abre, pulsa, tecla, espera, $});
    ok(!errores.length, 'sin errores en la app' + (errores.length ? ': ' + errores[0] : ''));
    ok(!red.length, 'sin peticiones de red' + (red.length ? ': ' + red[0] : ''));
  } finally { pr.kill(); try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(1200); }
}
// contraste de texto y fondo de un elemento
const CONTRASTE = sel => `(()=>{const e=document.querySelector('${sel}'), l=c=>{const [r,g,b]=c.match(/[\\d.]+/g).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}; let f=e; while(f && /rgba?\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(f).backgroundColor)) f=f.parentElement; const a=l(getComputedStyle(e).color), b=l(getComputedStyle(f||document.body).backgroundColor); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()`;
const {restos} = require('./fixtures/pdfa-ocultos');
const sale = d => fs.readdirSync(d).filter(x => /\.pdf$/.test(x)).map(x => ({nombre: x, bytes: fs.readFileSync(path.join(d, x))}))[0];

// de tres en tres: cada caso abre su propia app
const porTandas = async (lista, fn) => { for (let i = 0; i < lista.length; i += 3) await Promise.all(lista.slice(i, i + 3).map(fn)); };
(async () => {
  const vera = limpia(path.join(trabajo, 'vera'));
  const parte = process.argv[4] || '';
  if (parte !== 'grande') {
  console.log('prohibido: Ctrl+K, teclado, informe, guardar');
  const out = limpia(path.join(trabajo, 'p'));
  await conApp('pdfa-prohibido.pdf', out, async a => {
    await a.ev("abrirHerr(); pintarHerr('pdfa'); 1");
    ok(await a.ev("[...document.querySelectorAll('.ho')].some(o=>/PDF\\/A/.test(o.textContent) && o.getAttribute('aria-disabled')!=='true')"), 'Ctrl+K lo encuentra');
    await a.ev('cerrarHerr(); 1'); await a.abre();
    ok(await a.ev("!!document.activeElement.closest('#dtool')") && await a.ev(`/no una certificación/.test(${a.$('pa-opt')}.textContent)`), 'foco en el diálogo y dice que no es una certificación');
    await a.tecla('Enter', 13);
    ok(await a.espera(`!${a.$('pa-res')}.hidden && !${a.$('tok')}.disabled`), 'Intro convierte');
    const t = await a.ev(`${a.$('pa-res')}.textContent`);
    ok(/comprobado por Mi PDF/.test(t) && !/certificado/i.test(t) && /Las páginas se ven igual/.test(t) && /JavaScript/.test(t) && /adjuntos/.test(t) && /Launch/.test(t), 'informe: comprobado, sin cambios de aspecto y lo quitado');
    ok(await a.ev(`${a.$('pa-inf')}.children.length === 24 && !${a.$('pa-inf')}.querySelector('.pa-no')`), '24 requisitos, todos cumplidos');
    ok(!fs.readdirSync(out).length, 'nada escrito antes de «Guardar»');
    for (const tema of ['light', 'dark']) { await a.ev(`document.documentElement.dataset.theme='${tema}'; 1`); await sleep(300);
      const c = [await a.ev(CONTRASTE('#pa-inf li')), await a.ev(CONTRASTE('#pa-inf small')), await a.ev(CONTRASTE('#pa-sum')), await a.ev(CONTRASTE('#tok'))]; ok(c.every(v => v >= 4.5), `contraste ≥ 4,5:1 (${tema}): ${c.map(v => (+v).toFixed(1))}`); await a.foto(`pa-${tema}.png`); }
    await a.pulsa(); await sleep(800);
    const g = sale(out); ok(g && g.nombre === 'pdfa-prohibido-pdfa.pdf' && (await PDFA.comprobar(L, g.bytes, csOps)).ok, 'guardado y vuelve a comprobarse: ' + (g && g.nombre));
    ok(await a.ev("!document.querySelector('dialog#dtool[open]')"), 'el diálogo se cierra');
  });
  console.log('campos ocultos (ronda 23) y comparación de aspecto');
  let out23 = limpia(path.join(trabajo, 'oc'));
  await conApp('pdfa-ocultos.pdf', out23, async a => {
    await a.abre(); await a.pulsa(); const t = await a.ev(`${a.$('pa-res')}.textContent`);
    ok(/comprobado por Mi PDF/.test(t) && /Las páginas se ven igual/.test(t) && /ocultos/.test(t) && /se borró/.test(t), 'ocultos: se ve igual y el informe lo dice');
    await a.pulsa(); await sleep(800); const g = sale(out23); const quedan = g ? await restos(g.bytes) : ['(sin archivo)'];
    ok(g && !quedan.length, 'ocultos: ningún valor oculto en los bytes descomprimidos de la copia: ' + quedan);
    if (g) fs.copyFileSync(path.join(out23, g.nombre), path.join(vera, 'ocultos.pdf'));
    // el aviso de aspecto: algo pequeño que aparece donde no había nada debe saltar; la misma página, no
    const r = await a.ev(`(async()=>{const d=await PDFLib.PDFDocument.load(bytes.slice()); const p=d.getPage(0); p.drawText('9999',{x:420,y:300,size:9}); const b=await pdfjsLib.getDocument({data:await d.save({updateFieldAppearances:false})}).promise;
      const x=await pdfaDifiere(pdf,b,1), y=await pdfaDifiere(pdf,pdf,1); return [x.nuevo, x.parte<.002, y.nuevo, y.parte]})()`);
    ok(r[0] === true && r[1] === true && r[2] === false && r[3] === 0, 'algo nuevo avisa aunque sea muy poca superficie: ' + JSON.stringify(r));
  });
  out23 = limpia(path.join(trabajo, 'denso'));
  await conApp('pdfa-denso.pdf', out23, async a => {
    await a.abre(); await a.pulsa(); const q = await a.ev(`${a.$('pa-img-t')}.textContent`);
    ok(/pesará unos \d/.test(q) && /ahora pesa/.test(q) && /1 comentario/.test(q), 'pregunta: peso aproximado y comentarios: ' + q);
    await a.ev(`${a.$('pa-img')}.click(); 1`); await a.pulsa(); const s = await a.ev(`${a.$('pa-sum')}.textContent`); ok(/se ven igual/.test(s), 'texto muy denso en imagen: sin falsa alarma: ' + s);
    const est = +/unos ([\d.,]+)/.exec(q)[1].replace(',', '.') * (/unos [\d.,]+ MB/.test(q) ? 1048576 : 1024), real = await a.ev('1') && +(/· ([\d.,]+) (KB|MB)/.exec(s) || [0, '0'])[1].replace(',', '.') * (/MB\./.test(s) ? 1048576 : 1024);
    ok(real > 0 && est / real > .5 && est / real < 2, `la estimación se parece al peso real: ${Math.round(est / 1024)} KB estimados, ${Math.round(real / 1024)} KB`);
  });
  // casos con páginas que hay que convertir en imagen
  await porTandas([['texto.pdf', 10], ['form.pdf', 2], ['pdfa-cmyk.pdf', 3], ['girado.pdf', 4], ['mixto.pdf', 3], ['anotado.pdf', 2], ['imagenes.pdf', 16], ['patrones.pdf', 1], ['word-fiel.pdf', 1]], async ([pdf, pags]) => {
    const out = limpia(path.join(trabajo, 'o-' + pdf));
    await conApp(pdf, out, async a => {
      await a.abre(); await a.pulsa();
      ok(await a.ev(`!${a.$('pa-img-l')}.hidden && ${a.$('pa-res')}.hidden && !${a.$('pa-img')}.checked && document.activeElement.id === 'pa-img'`), 'pregunta antes de convertir en imagen, sin marcar, con el foco en la casilla');
      await a.pulsa(); ok(await a.ev(`/Marca la casilla/.test(${a.$('terr')}.textContent)`) && !fs.readdirSync(out).length, 'sin marcar no sigue');
      await a.ev(`${a.$('pa-img')}.click(); 1`); await a.pulsa();
      const s = await a.ev(`${a.$('pa-sum')}.textContent`); ok(/comprobado por Mi PDF/.test(s) && /se ven igual/.test(s), `${pdf}: ${s}`);
      await a.foto(`${pdf}.png`); await a.pulsa(); await sleep(800);
      const g = sale(out); ok(g && (await PDFA.comprobar(L, g.bytes, csOps)).ok && (await L.PDFDocument.load(g.bytes)).getPageCount() === pags, `${pdf}: guardado, comprobado, ${pags} páginas`);
      if (g) fs.copyFileSync(path.join(out, g.nombre), path.join(vera, pdf));
    });
  });
  console.log('escaneado, unicode (sin imágenes), firmado, restringido');
  await porTandas(['escaneado.pdf', 'unicode.pdf', 'pdfa-firmado.pdf'], async pdf => {
    const out = limpia(path.join(trabajo, 'd-' + pdf));
    await conApp(pdf, out, async a => {
      await a.abre();
      if (/firmado/.test(pdf)) { await a.pulsa(); ok(await a.ev(`/firma/.test(${a.$('terr')}.textContent) && ${a.$('pa-res')}.hidden`), 'firmado: no sigue sin confirmar'); await a.ev(`${a.$('pa-firma')}.click(); 1`); }
      await a.pulsa(); const s = await a.ev(`${a.$('pa-sum')}.textContent`); ok(/comprobado por Mi PDF/.test(s) && /se ven igual/.test(s), `${pdf}: ${s}`);
      await a.pulsa(); await sleep(800); const g = sale(out); ok(!!g, `${pdf}: guardado`); if (g) fs.copyFileSync(path.join(out, g.nombre), path.join(vera, pdf));
    });
  });
  await conApp('restringido.pdf', limpia(path.join(trabajo, 'r')), async a => {
    await a.ev('pdfaCmd(); 1'); await sleep(1500);
    ok(!(await a.ev("!!document.querySelector('dialog#dtool[open]')")) && /no permite copiar/.test(await a.ev(`${a.$('toast')}.textContent`)), 'PDF que no permite copiar: se bloquea');
  });
  }
  if (parte !== 'casos') {
  const out = limpia(path.join(trabajo, 'g'));
  await conApp('grande.pdf', out, async a => {
    // con teclado de verdad: un diálogo abierto por código, sin gesto de la persona, Chromium lo cierra a la vez que el de la barra al pulsar Esc
    await a.ev("abrirHerr(); pintarHerr('pdfa'); 1"); await sleep(500); await a.tecla('Enter', 13); await a.espera(`!!${a.$('pa-opt')}`);
    await a.tecla('Enter', 13); await a.espera(`!${a.$('pa-img-l')}.hidden && !${a.$('tok')}.disabled`);
    await a.ev(`${a.$('pa-img')}.click(); ${a.$('tok')}.focus(); 1`); await a.tecla('Enter', 13);
    const habia = await a.espera(`${a.$('dtarea')}.open`, 5000); await sleep(1000); const t0 = Date.now(); await a.tecla('Escape', 27);
    ok(habia && await a.espera(`!${a.$('dtarea')}.open`, 4000), 'Esc cancela en ' + (Date.now() - t0) + ' ms');
    ok(!fs.readdirSync(out).length && await a.ev(`!!document.querySelector('dialog#dtool[open]') && ${a.$('pa-res')}.hidden`), 'al cancelar el diálogo sigue abierto y no queda nada');
    await a.ev("window.__h=0; let u=performance.now(); window.__i=setInterval(()=>{const t=performance.now(); window.__h=Math.max(window.__h,t-u); u=t},50); 1");
    const t1 = Date.now(); await a.ev(`${a.$('tform')}.requestSubmit(); 1`); await a.espera(`!${a.$('pa-res')}.hidden`, 400000);
    const s = await a.ev(`${a.$('pa-sum')}.textContent`); ok(/comprobado por Mi PDF/.test(s), `300 páginas en imagen en ${((Date.now() - t1) / 1000).toFixed(1)} s: ${s}`);
    console.log('  hueco máximo de la ventana: ' + Math.round(await a.ev('clearInterval(window.__i); window.__h')) + ' ms');
    await a.pulsa(); await sleep(1500); const g = sale(out); ok(!!g, '300 páginas: guardado'); if (g) fs.copyFileSync(path.join(out, g.nombre), path.join(vera, 'grande.pdf'));
  });
  }
  // todo lo que la app ha dado por bueno, contrastado en una sola llamada con veraPDF (opcional: VERAPDF=<ruta de verapdf.bat>)
  if (process.env.VERAPDF) {
    const cuantos = fs.readdirSync(vera).length, r = require('child_process').spawnSync(`"${process.env.VERAPDF}" --flavour 2b --format text "${vera}"`, {shell: true, encoding: 'utf8'});
    const bien = (r.stdout.match(/^PASS /gm) || []).length; ok(cuantos > 0 && bien === cuantos, `veraPDF: ${bien} de ${cuantos} archivos guardados por la app pasan PDF/A-2b`);
  } else console.log('veraPDF: NO ejecutado (define VERAPDF=<ruta de verapdf.bat>)');
  console.log(`${n - mal} de ${n} comprobaciones bien. Salida en ${trabajo}`);
})().catch(e => { console.error(e); process.exit(1); });
