'use strict';
// «PDF a Word» (T12) en la app real: node tools/word-app.js <carpeta del equipo de pruebas> [carpeta de trabajo]
// Perfil propio y puerto libre; MIPDF_TEST_SAVE_DIR (solo vale sin empaquetar) evita el diálogo de guardado. Incluye la vuelta con docx-preview.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const JSZip = require('../lib/jszip.min.js'), {comprobar} = require('./ooxml-check');
const fx = path.resolve(process.argv[2] || ''), trabajo = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-wd-')));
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
    const abre = async () => { await ev('wordCmd(); 1'); return espera(`!!${$('wd-opt')}`); };
    const convierte = async () => { await ev(`${$('tform')}.requestSubmit(); 1`); await sleep(200);
      return espera(`!!(${$('wd-res')} && !${$('wd-res')}.hidden || ${$('wd-ocr')}) && !${$('tok')}.disabled && !${$('dtarea')}.open`, 90000); };
    const guarda = async () => { await ev(`${$('tform')}.requestSubmit(); 1`); return espera("!document.querySelector('dialog#dtool[open]')"); };
    const tecla = async (key, code, extra = {}) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {type, key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' ? {text: '\r'} : {}), ...extra}); };
    await fn({ev, foto, abre, convierte, guarda, tecla, espera, $});
    ok(!errores.length, 'sin errores en la app' + (errores.length ? ': ' + errores[0] : ''));
    ok(!red.length, 'sin peticiones de red' + (red.length ? ': ' + red[0] : ''));
  } finally { pr.kill(); try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(1200); }
}
const docx = d => fs.readdirSync(d).filter(x => /\.docx$/.test(x)).map(x => ({nombre: x, bytes: fs.readFileSync(path.join(d, x))}))[0];
// contraste de texto y fondo de un elemento
const CONTRASTE = sel => `(()=>{const e=document.querySelector('${sel}'), l=c=>{const [r,g,b]=c.match(/[\\d.]+/g).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}; let f=e; while(f && /rgba?\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(f).backgroundColor)) f=f.parentElement; const a=l(getComputedStyle(e).color), b=l(getComputedStyle(f||document.body).backgroundColor); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()`;

(async () => {
  console.log('informe: Ctrl+K, teclado, convertir, avisos, guardar y volver a abrir con docx-preview');
  let out = limpia(path.join(trabajo, 'inf'));
  await conApp('word-informe.pdf', out, async a => {
    await a.ev("abrirHerr(); pintarHerr('word'); 1");
    ok(await a.ev("[...document.querySelectorAll('.ho')].some(o=>/PDF a Word \\(beta\\)/.test(o.textContent) && o.getAttribute('aria-disabled')!=='true')"), 'Ctrl+K lo encuentra y dice «beta»');
    await a.ev('cerrarHerr(); 1'); await a.abre();
    ok(await a.ev("!!document.activeElement.closest('#dtool') && document.activeElement.type === 'radio' && !document.querySelector('input[name=wd-m]') && !/Igual que/.test(document.querySelector('#dtool').textContent)"), 'el foco empieza en el primer campo y no hay modo «Igual que el PDF»');
    ok(await a.ev(`/beta/i.test(${a.$('wd-opt')}.textContent) && /puede cambiar/.test(${a.$('wd-opt')}.textContent)`), 'dice que está en beta y sus límites');
    await a.foto('wd-1.png');
    await a.tecla('Enter', 13);
    ok(await a.espera(`!!${a.$('wd-res')} && !${a.$('wd-res')}.hidden && !${a.$('tok')}.disabled`), 'Intro convierte');
    ok(await a.ev(`/3 páginas/.test(${a.$('wd-sum')}.textContent) && ${a.$('wd-avisos')}.children.length >= 2 && /guion/.test(${a.$('wd-avisos')}.textContent)`), 'resumen y avisos antes de guardar');
    ok(!fs.readdirSync(out).length, 'nada escrito antes de «Guardar»');
    for (const tema of ['light', 'dark']) { await a.ev(`document.documentElement.dataset.theme='${tema}'; 1`); await sleep(300);
      const c = [await a.ev(CONTRASTE('#wd-avisos li')), await a.ev(CONTRASTE('#wd-sum')), await a.ev(CONTRASTE('#tok'))]; ok(c.every(v => v >= 4.5), `contraste ≥ 4,5:1 (${tema}): ${c.map(v => (+v).toFixed(1))}`); await a.foto(`wd-${tema}.png`); }
    ok(await a.guarda(), 'se cierra al guardar');
    const g = docx(out); ok(g && g.nombre === 'word-informe-convertido.docx' && !(await comprobar(g.bytes)).problemas.length, 'docx guardado y correcto: ' + (g && g.nombre));
    const v = await a.ev(`(async()=>{await cargarScript('lib/docx-preview.min.js').catch(()=>{}); const d=document.createElement('div'); document.body.append(d);
      await docx.renderAsync(Uint8Array.from(atob('${g.bytes.toString('base64')}'),c=>c.charCodeAt(0)), d, d, {renderHeaders:true, renderFooters:true});
      const t=d.textContent, h=[...d.querySelectorAll('p')].filter(p=>/heading|ttulo/i.test(p.className)).map(p=>p.textContent);
      const r={orden:['Capítulo 1','Primer acuerdo','Manzanas','Capítulo 2','Capítulo 3'].map(s=>t.indexOf(s)), titulos:h.filter(x=>/Capítulo|Resumen/.test(x)).length, secciones:d.querySelectorAll('section').length}; d.remove(); return r})()`);
    ok(v.orden && v.orden.every((x, i) => x >= 0 && (!i || x > v.orden[i - 1])) && v.titulos === 6 && v.secciones === 3, 'docx-preview: mismo orden, títulos y páginas ' + JSON.stringify(v));
  });
  console.log('tabla: vuelta con docx-preview');
  out = limpia(path.join(trabajo, 'tab'));
  await conApp('tabla.pdf', out, async a => {
    await a.abre(); await a.convierte(); await a.guarda(); const g = docx(out);
    const v = await a.ev(`(async()=>{await cargarScript('lib/docx-preview.min.js').catch(()=>{}); const d=document.createElement('div'); document.body.append(d); await docx.renderAsync(Uint8Array.from(atob('${g.bytes.toString('base64')}'),c=>c.charCodeAt(0)), d);
      const r=[...d.querySelectorAll('table')].map(t=>[...t.rows].map(f=>[...f.cells].map(c=>c.textContent))); d.remove(); return r})()`);
    ok(v.length === 3 && v[0][1].join('|') === 'Lápiz|10|1,20|12,00' && v[0].length === 4, 'docx-preview: tres tablas con sus celdas ' + JSON.stringify(v[0] && v[0][1]));
  });
  console.log('imágenes repetidas, enlaces y campos');
  out = limpia(path.join(trabajo, 'obj'));
  await conApp('word-objetos.pdf', out, async a => {
    await a.abre(); await a.convierte(); await a.guarda(); let g = docx(out), z = await JSZip.loadAsync(g.bytes), doc = await z.file('word/document.xml').async('string');
    ok((doc.match(/<pic:pic>/g) || []).length === 2 && Object.keys(z.files).filter(x => /word\/media\//.test(x)).length === 1, 'imagen repetida: dos veces en la página, una en el zip');
    const e = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(doc); ok(e && Math.abs(e[1] / e[2] - 1.5) < .02 && Math.abs(e[1] / 12700 - 150) < 2, 'proporción y tamaño de la imagen: ' + (e && [e[1] / 12700, e[2] / 12700]));
    ok(doc.indexOf('<pic:pic>') < doc.indexOf('Entre las dos') && doc.lastIndexOf('<pic:pic>') > doc.indexOf('Entre las dos'), 'cada imagen en su sitio');
  });
  console.log('imágenes en cada página, texto que no se veía y columnas de HTML');
  out = limpia(path.join(trabajo, 'logo'));
  await conApp('word-logo.pdf', out, async a => {
    await a.abre(); await a.convierte(); await a.guarda(); const g = docx(out), z = await JSZip.loadAsync(g.bytes), doc = await z.file('word/document.xml').async('string');
    const porPag = doc.split(/(?<=<\/w:sectPr>(?:(?!<\/w:p>)[\s\S])*<\/w:p>)/).slice(0, 3).map(x => (x.match(/<pic:pic>/g) || []).length), medios = Object.keys(z.files).filter(x => /word\/media\//.test(x)).length;
    ok(porPag.join() === '1,3,1' && medios === 2 && !(await comprobar(g.bytes)).problemas.length, `logo en todas las páginas: ${porPag} imágenes por página, ${medios} en el zip`);
    const md = await a.ev(`(async()=>{const d=await pdfjsLib.getDocument({data:bytes.slice()}).promise; const m=[]; for(let i=1;i<=3;i++){const x=await MDX.modelo(await d.getPage(i),pdfjsLib); x.n=i; m.push(x)}
      await cvImagenes(d,bytes,[0,1,2],m,()=>false); return MDX.aMarkdown(MDX.analizar(m,{}),{carpetaImg:'imagenes'})})()`);
    ok((md.match(/!\[/g) || []).length >= 5, 'Markdown: también en cada página (' + (md.match(/!\[/g) || []).length + ')');
  });
  await conApp('word-fiel.pdf', limpia(path.join(trabajo, 'fiel')), async a => {
    await a.abre(); await a.convierte(); const t = await a.ev(`${a.$('wd-avisos')}.textContent`);
    ok(/no se veía/.test(t) && /secreto en blanco/.test(t) && /clave tapada/.test(t) && !/no se veía[^.]*(Cabecera|Negrita|Informe)/.test(t), 'avisa del texto invisible y del tapado: ' + t.slice(0, 200));
    ok(/franco-alemán/.test(t) && /información/.test(t), 'lista las palabras unidas y las que conservan el guion');
  });
  await conApp('word-tapado.pdf', limpia(path.join(trabajo, 'tapado')), async a => {
    await a.abre(); await a.convierte(); const t = await a.ev(`[...${a.$('wd-avisos')}.children].map(x=>x.textContent).find(x=>/no se veía/.test(x))||''`);
    const n = await a.ev(`(async()=>{const c=document.createElement('canvas'), cx=c.getContext('2d',{willReadFrequently:true}), pg=await pdf.getPage(1), vp=pg.getViewport({scale:1.5}); c.width=vp.width; c.height=vp.height; await pg.render({canvasContext:cx,viewport:vp,background:'#fff'}).promise;
      const d=cx.getImageData(0,0,c.width,c.height).data, m=await MDX.modelo(pg,pdfjsLib,{todo:true}); return m.frags.filter(f=>wdOculto(d,c.width,c.height,{t:f.t,fam:f.fam,x0:f.x0*1.5,x1:f.x1*1.5,y:f.y*1.5,s:f.s*1.5})).map(f=>f.t.slice(0,12))})()`);
    ok(n.length === 3 && /Juan/.test(t) && !/Nombre/.test(t), 'tapado: palabras cortas y texto griego sí, la raya de formulario no: ' + JSON.stringify(n));
  });
  await conApp('word-capa-ocr.pdf', limpia(path.join(trabajo, 'capa')), async a => {
    await a.abre(); await a.convierte(); ok(!/no se veía/.test(await a.ev(`${a.$('wd-avisos')}.textContent`)), 'capa de OCR sobre una imagen: sin alarma');
  });
  console.log('sin copiar, escaneado, contraseña, cambio de documento, cancelar y 300 páginas');
  await conApp('restringido.pdf', limpia(path.join(trabajo, 'r')), async a => {
    await a.ev('wordCmd(); 1'); await sleep(1500);
    ok(!(await a.ev("!!document.querySelector('dialog#dtool[open]')")) && /no permite copiar/.test(await a.ev(`${a.$('toast')}.textContent`)), 'PDF que no permite copiar: se bloquea');
  });
  await conApp('escaneado.pdf', limpia(path.join(trabajo, 's')), async a => {
    await a.abre(); await a.convierte();
    ok(await a.ev(`!!${a.$('wd-ocr')} && ${a.$('tok')}.textContent`) === 'Reconocer texto (OCR)', 'escaneado: ofrece el OCR');
  });
  out = limpia(path.join(trabajo, 'g'));
  await conApp('grande.pdf', out, async a => {
    await a.abre(); await a.ev(`${a.$('tform')}.requestSubmit(); 1`);
    const habia = await a.espera(`${a.$('dtarea')}.open`, 5000), t0 = Date.now(); await a.tecla('Escape', 27);
    ok(habia && await a.espera(`!${a.$('dtarea')}.open`, 3000) && Date.now() - t0 < 1000, 'Esc cancela en ' + (Date.now() - t0) + ' ms');
    ok(!fs.readdirSync(out).length && await a.ev(`!${a.$('wd-res')} || ${a.$('wd-res')}.hidden`), 'al cancelar no queda nada');
    if (!await a.ev("!!document.querySelector('dialog#dtool[open]')")) await a.abre();
    await a.ev("window.__h=0; let u=performance.now(); window.__i=setInterval(()=>{const t=performance.now(); window.__h=Math.max(window.__h,t-u); u=t},50); 1");
    const t1 = Date.now(); ok(await a.convierte(), '300 páginas convertidas en ' + ((Date.now() - t1) / 1000).toFixed(1) + ' s');
    const hueco = await a.ev('clearInterval(window.__i); window.__h'); ok(hueco < 1500, 'la ventana no se queda parada: hueco máximo ' + Math.round(hueco) + ' ms');
    await a.ev('bytes = bytes.slice(); 1'); await a.ev(`${a.$('tform')}.requestSubmit(); 1`); await sleep(800);
    ok(/documento cambió/.test(await a.ev(`${a.$('terr')}.textContent`)) && !fs.readdirSync(out).length, 'si el documento cambia, no se guarda');
  });
  out = limpia(path.join(trabajo, 't30'));
  await conApp('word-30.pdf', out, async a => {
    await a.abre(); const t = Date.now(); await a.convierte(); const s = (Date.now() - t) / 1000; ok(s < 15, `30 páginas en ${s.toFixed(1)} s`); await a.guarda();
  });
  console.log(`${n - mal} de ${n} comprobaciones bien. Salida en ${trabajo}`);
})().catch(e => { console.error(e); process.exit(1); });
