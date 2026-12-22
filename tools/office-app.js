'use strict';
// Prueba de «Word, Excel y HTML a PDF» (T10) en la app real: node tools/office-app.js <carpeta del equipo de pruebas> [carpeta de trabajo]
// Perfil propio y puerto libre; MIPDF_TEST_OPEN_FILES / MIPDF_TEST_SAVE_DIR (solo valen sin empaquetar) evitan los diálogos del sistema.
// Deja los PDF y una imagen PNG de sus primeras páginas en la carpeta de trabajo, para mirarlos.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const {helpers: H} = require('./fixtures/generar-office');
// MIPDF_RAIZ: otra copia del programa (para comprobar que una prueba nueva falla en la versión anterior)
const RAIZ = path.resolve(process.env.MIPDF_RAIZ || path.join(__dirname, '..')), ELECTRON = path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe');
const {decidir, enRed = () => false, tamDescomprimido} = (() => { const M = require('module'), l = M._load; M._load = (n, ...a) => n === 'electron' ? {} : l(n, ...a); const r = require(path.join(RAIZ, 'office-main')); M._load = l; return r; })();
const fx = path.resolve(process.argv[2] || ''), trabajo = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-of-')));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) { mal++; process.exitCode = 1; console.error('FALLO: ' + m); } else console.log('  ok  ' + m); };
const limpia = d => { fs.rmSync(d, {recursive: true, force: true}); fs.mkdirSync(d, {recursive: true}); return d; };

async function conApp(abrir, salida, fn, extra = []) {
  const port = await libre(), ud = limpia(path.join(trabajo, 'ud' + port));
  const pr = spawn(ELECTRON, [RAIZ, ...extra, '--user-data-dir=' + ud, '--remote-debugging-port=' + port, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'], {stdio: 'ignore', env: {...process.env, MIPDF_TEST_OPEN_FILES: abrir.join(';'), MIPDF_TEST_SAVE_DIR: salida, MIPDF_TEST_LOCALE: 'es-ES'}});
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await sleep(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && /index\.html/.test(x.url)); } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const q = new Map(); const consola = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && q.has(m.id)) { q.get(m.id)(m); q.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') consola.push(m.params.exceptionDetails.text); };
    const cdp = (method, params) => new Promise(r => { const i = ++id; q.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });
    const ev = ex => cdp('Runtime.evaluate', {expression: ex, awaitPromise: true, returnByValue: true}).then(m => m.result.exceptionDetails ? 'ERR ' + (m.result.exceptionDetails.exception && m.result.exceptionDetails.exception.description) : m.result.result.value);
    await cdp('Runtime.enable', {});
    for (let i = 0; i < 80; i++) { if (await ev("typeof CMD !== 'undefined' && !!window.api")) break; await sleep(300); }
    const res = await fn(ev, cdp, consola);
    if (extra.length) { await ev('setTimeout(() => window.close(), 50); 1'); await new Promise(f => { if (pr.exitCode !== null) f(); else { pr.once('exit', f); setTimeout(f, 8000); } }); }   // cierre normal: el registro de red se escribe al salir
    return res;
  } finally { pr.kill(); try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(1500); }
}
// ¿queda una ruta del equipo o un enlace peligroso en CUALQUIER objeto del PDF (aunque ninguna página lo use)? Descomprime los flujos.
const {PDFDocument, PDFRawStream, decodePDFRawStream} = require('../lib/pdf-lib.min.js');
const rastros = async pdf => {
  const d = await PDFDocument.load(pdf, {updateMetadata: false}), hay = [];
  for (const [ref, o] of d.context.enumerateIndirectObjects()) {
    let s; try { s = o instanceof PDFRawStream ? o.dict.toString() + Buffer.from(decodePDFRawStream(o).decode()).toString('latin1') : o.toString(); } catch { s = String(o); }
    const m = /file:\/\/|javascript:|[A-Z]:[\\/]Users[\\/]/i.exec(s); if (m) hay.push(ref.tag + ' ' + s.slice(m.index, m.index + 50));
  }
  return hay;
};
// convierte en la app y devuelve {ok, pdf (Buffer), paginas, avisos, ms, error}
const convertir = async (ev, nombre, opciones) => {
  const r = await ev(`(async()=>{const f=window.__f.find(x=>x.name===${JSON.stringify(nombre)}); const tipo=/docx$/.test(f.name)?'docx':/xlsx$/.test(f.name)?'xlsx':'html';
    const t0=performance.now(); const s=await api.officePdf(tipo==='html'?{tipo,id:f.id}:{tipo,data:f.data,opciones:${JSON.stringify(opciones || {})}}); s.ms=Math.round(performance.now()-t0);
    if(s.pdf){ window.__u=s.pdf; let b=''; for(let i=0;i<s.pdf.length;i+=32768) b+=String.fromCharCode.apply(null,s.pdf.subarray(i,i+32768)); s.pdf=btoa(b); } return s; })()`);
  if (r.pdf) r.pdf = Buffer.from(r.pdf, 'base64');
  return r;
};
let nPng = 0;
// texto por página y PNG de las primeras páginas (pdf.js de la propia app)
const leer = async (ev, nombre, cuantas = 6) => {
  const r = await ev(`(async()=>{const d=await pdfjsLib.getDocument({data:window.__u.slice()}).promise; const txt=[],tam=[],png=[],enlaces=[];
    for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i); txt.push((await p.getTextContent()).items.map(x=>x.str+(x.hasEOL?' ':'')).join('').replace(/\\s+/g,' ')); const v=p.getViewport({scale:1}); tam.push([Math.round(v.width),Math.round(v.height)]); for(const a of await p.getAnnotations()) if(a.url||a.unsafeUrl) enlaces.push(a.unsafeUrl||a.url);
      if(i<=${cuantas}){const vv=p.getViewport({scale:.8}), c=document.createElement('canvas'); c.width=vv.width; c.height=vv.height; await p.render({canvasContext:c.getContext('2d'),viewport:vv,intent:'print'}).promise; png.push(c);}}
    let out=''; if(png.length){const c=document.createElement('canvas'); c.width=png.reduce((s,x)=>s+x.width+8,0); c.height=Math.max(...png.map(x=>x.height)); const g=c.getContext('2d'); g.fillStyle='#888'; g.fillRect(0,0,c.width,c.height); let x=0; for(const k of png){g.fillStyle='#fff'; g.fillRect(x,0,k.width,k.height); g.drawImage(k,x,0); x+=k.width+8;} out=c.toDataURL().split(',')[1];}
    d.destroy(); return {txt,tam,png:out,enlaces}; })()`);
  if (r.png) fs.writeFileSync(path.join(trabajo, nombre + '-' + (++nPng) + '.png'), Buffer.from(r.png, 'base64'));
  return r;
};

(async () => {
  console.log('Filtro de peticiones (sin app)');
  const pol = {raiz: 'C:\\a\\web', pagina: 'C:\\a\\web\\p.html'};
  const d = (u, t) => decidir(u, t, pol).ok;
  ok(d('file:///C:/a/web/p.html', 'mainFrame') && d('file:///C:/a/web/img/x.png', 'image') && d('data:image/png;base64,AA', 'image'), 'permite la página, sus imágenes y data:');
  ok(!d('file:///C:/a/web/otra.html', 'mainFrame') && !d('file:///C:/a/web/s.txt', 'subFrame') && !d('file:///C:/a/web/s.txt', 'image') && !d('file:///C:/a/x.png', 'image') && !d('file:///C:/a/web/%2e%2e/x.png', 'image') && !d('file://servidor/x.png', 'image') && !d('file:///C:/a/web/x.js', 'script') && !d('data:text/html,x', 'subFrame'), 'bloquea otros documentos, marcos, scripts, carpetas de fuera y UNC');
  ok(!d('https://e.x/a.png', 'image') && !d('ws://e.x', 'webSocket') && !d('ftp://e.x', 'image'), 'bloquea todo lo remoto');

  {                                                        // unión (junction) dentro de la carpeta que apunta fuera
    const base = limpia(path.join(trabajo, 'union')), web = path.join(base, 'web'), otro = path.join(base, 'otro'), une = path.join(web, 'atajo');
    fs.mkdirSync(web); fs.mkdirSync(otro); fs.writeFileSync(path.join(otro, 'x.png'), 'x'); fs.writeFileSync(path.join(web, 'y.png'), 'y'); fs.symlinkSync(otro, une, 'junction');
    const u = x => require('url').pathToFileURL(x).href, pl = {raiz: web, pagina: path.join(web, 'p.html')};
    ok(decidir(u(path.join(web, 'y.png')), 'image', pl).ok && !decidir(u(path.join(une, 'x.png')), 'image', pl).ok, 'una unión no saca archivos de fuera de la carpeta');
    fs.rmdirSync(une);                                      // se quita ya: un borrado recursivo de la carpeta de trabajo podría seguirla
  }
  ok(enRed('\\\\servidor\\recurso\\p.html') && !enRed('C:\\a\\p.html') && !enRed(__filename), 'reconoce una página que está en una carpeta de red');

  // conexiones de verdad: un servidor local que cuenta cualquier intento
  let conexiones = 0; const srv = net.createServer(s => { conexiones++; s.destroy(); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const P = srv.address().port, U = `http://127.0.0.1:${P}`;
  await fetch(U).catch(() => {}); ok(conexiones === 1, 'el servidor contador funciona (control)'); conexiones = 0;

  const adv = limpia(path.join(trabajo, 'adv'));
  fs.writeFileSync(path.join(adv, 'secreto.txt'), 'CONTENIDO-SECRETO-DE-LA-CARPETA');
  fs.writeFileSync(path.join(trabajo, 'fuera.png'), H.png(40, 40, () => [255, 0, 0]));
  fs.writeFileSync(path.join(adv, 'hostil.html'), `<!doctype html><meta charset="utf-8"><title>hostil</title>
<link rel="dns-prefetch" href="//mipdf-fuga-dns.invalid"><link rel="preconnect" href="https://mipdf-fuga-preconexion.invalid"><a href="http://mipdf-fuga-enlace.invalid/">x</a><link rel="preconnect" href="${U}"><link rel="dns-prefetch" href="${U}"><link rel="prefetch" href="${U}/pre"><link rel="preload" as="image" href="${U}/preload.png"><link rel="stylesheet" href="${U}/a.css">
<link rel="icon" href="${U}/favicon.ico"><meta http-equiv="refresh" content="0;url=${U}/refresh">
<style>@import url("${U}/import.css"); @font-face { font-family: R; src: url("${U}/f.woff2"); } body { font-family: R, sans-serif; background-image: url("${U}/fondo.png"); }</style>
<script src="${U}/x.js"></script><script>document.write('JS-EJECUTADO')</script>
<body onload="document.body.append('JS-EJECUTADO')"><p>TEXTO-VISIBLE</p><img src="${U}/img.png" onerror="document.body.append('JS-EJECUTADO')"><img src="//127.0.0.1:${P}/sinprotocolo.png">
<iframe src="${U}/marco"></iframe><iframe src="secreto.txt"></iframe><iframe srcdoc="<img src='${U}/srcdoc.png'>"></iframe><object data="secreto.txt" type="text/plain"></object><embed src="${U}/e"><video src="${U}/v.mp4" autoplay poster="${U}/poster.png"></video><audio src="${U}/a.mp3" autoplay></audio>
<svg width="10" height="10"><image href="${U}/svg.png" width="10" height="10"/></svg><img src="../fuera.png" alt=""><img src="file:///C:/Windows/Web/Wallpaper/Windows/img0.jpg" alt=""><img src="\\\\127.0.0.1\\c$\\x.png" alt=""><link rel="stylesheet" href="secreto.txt">
<p><a href="relativo.html">ENLACE-RELATIVO</a> <a href="file:///C:/Windows/win.ini">ENLACE-FILE</a> <a href="javascript:alert(1)">ENLACE-JS</a> <a href="https://enlace.invalid/">ENLACE-WEB</a></p>`);
  const wp = x => x.replace('<w:r>', '<w:r>');
  fs.writeFileSync(path.join(adv, 'hostil.docx'), H.docx(wp(H.p('TEXTO-VISIBLE') + '<w:p><w:hyperlink r:id="rId20"><w:r><w:t>ENLACE-FILE</w:t></w:r></w:hyperlink><w:hyperlink r:id="rId21"><w:r><w:t>ENLACE-JS</w:t></w:r></w:hyperlink></w:p>'), {
    rels: `<Relationship Id="rId20" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="file:///C:/Windows/win.ini" TargetMode="External"/><Relationship Id="rId21" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/><Relationship Id="rId22" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${U}/docx.png" TargetMode="External"/>`}));
  fs.writeFileSync(path.join(adv, 'bomba.docx'), (() => { const z = Buffer.from(H.docx(H.p('x'))); let i = z.indexOf(Buffer.from([0x50, 0x4B, 1, 2])); z.writeUInt32LE(0xFFFFFFF0, i + 24); return z; })());
  ok(tamDescomprimido(fs.readFileSync(path.join(adv, 'bomba.docx'))) > 6e8, 'el índice del zip delata una «bomba»');

  {                                                        // celdas combinadas descomunales
    const JSZip = require('../lib/jszip.min.js'), z = await JSZip.loadAsync(fs.readFileSync(path.join(fx, 'muchas.xlsx')));
    z.file('xl/worksheets/sheet1.xml', (await z.file('xl/worksheets/sheet1.xml').async('string')).replace('</sheetData>', '</sheetData><mergeCells count="1"><mergeCell ref="A1:XFD1048576"/></mergeCells>'));
    fs.writeFileSync(path.join(adv, 'enorme.xlsx'), await z.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'}));
  }
  const f = x => path.join(fx, x);
  const abrir = [f('informe.docx'), f('largo.docx'), f('libro.xlsx'), f('muchas.xlsx'), f('grafico.xlsx'), f('fechas.xlsx'), f('portada.docx'), f('continuo.docx'), f('nota.docx'), f('roto.docx'), f('truncado.docx'), f('web/web.html'), path.join(adv, 'hostil.html'), path.join(adv, 'hostil.docx'), path.join(adv, 'bomba.docx'), path.join(adv, 'enorme.xlsx')];
  const redLog = path.join(trabajo, 'red.json');
  await conApp(abrir, limpia(path.join(trabajo, 'out')), async (ev, cdp, consola) => {
    const nf = await ev("(async()=>{const r=await api.openFiles({filtro:'convertibles',multi:true}); window.__f=r.files; return r.files.length + ' ' + r.errors.join('|')})()");
    ok(nf.startsWith(abrir.length + ' '), 'abre los archivos: ' + nf);
    const uno = async (nombre, op, fn) => {
      const r = await convertir(ev, nombre, op);
      if (!r.ok) { ok(false, nombre + ': ' + JSON.stringify(r)); return; }
      fs.writeFileSync(path.join(trabajo, nombre + '.pdf'), r.pdf);
      const l = await leer(ev, nombre);
      console.log(`  ${nombre}: ${r.paginas} pág, ${r.ms} ms, ${(r.pdf.length / 1024).toFixed(0)} KB, avisos: ${JSON.stringify(r.avisos)}`);
      await fn(r, l, l.txt.join('\n'));
    };
    await uno('informe.docx', {}, (r, l, t) => {
      ok(/1\. ?Primer paso numerado/.test(t) && /2\. ?Segundo paso/.test(t), 'lista numerada 1, 2: ' + (t.match(/.{6}paso numerado/g) || []).join(' / '));
      ok(l.tam.some(([w, h]) => w > h) && l.tam[0][0] === 595, 'A4 vertical y la sección apaisada');
      ok(/Informe anual 2026/.test(t) && /Привет/.test(t) && /こんにちは/.test(t) && /2\.221,56/.test(t), 'texto seleccionable con otros alfabetos y tabla');
      ok(l.txt.every((x, i) => x.includes('Confidencial') && new RegExp(`Página ${i + 1} de ${r.paginas}\\b`).test(x.replace(/\s+/g, ' '))), 'encabezado y pie en cada página, con su número: ' + JSON.stringify(l.txt.map(x => (x.match(/Página[^]{0,12}/) || [''])[0])));
      ok(r.avisos.some(a => /imagen de Internet/.test(a)) && r.avisos.some(a => /Fuente Inexistente/.test(a)), 'avisa de la imagen remota y de la fuente que falta');
    });
    await uno('largo.docx', {}, (r, l, t) => {
      ok(r.paginas >= 20 && r.ms < 5000 * r.paginas / 20, `${r.paginas} páginas en ${r.ms} ms (< 5 s cada 20)`);
      ok(new RegExp(`Página ${r.paginas} de ${r.paginas}`).test(l.txt[r.paginas - 1]) && /Página 7 de/.test(l.txt[6]) && /Capítulo 24/.test(t), 'numeración correcta en un documento largo de una sola sección');
    });
    const hojas = await ev("(async()=>(await api.officePdf({tipo:'xlsx',data:window.__f.find(x=>x.name==='libro.xlsx').data,opciones:{soloHojas:true}})).hojas)()");
    ok(hojas.length === 5 && hojas[3].oculta, 'lista las hojas y marca la oculta');
    await uno('libro.xlsx', {hojas: [0, 2]}, (r, l, t) => {
      ok(/1\.234,56 €/.test(t) && /15\/01\/2026/.test(t) && /12,5%/.test(t) && /Debajo de la imagen/.test(t) && !/Mes 40/.test(t), '2 de 5 hojas, con euros, fechas y porcentajes');
      ok(r.avisos.some(a => /fórmula no tiene/.test(a)), 'avisa de la fórmula sin resultado');
      ok(l.enlaces.every(u => /^(https?|mailto|tel):/.test(u)), 'sin enlaces raros');
    });
    await uno('muchas.xlsx', {}, (r, l, t) => ok(r.paginas === 30 && /hoja 30/.test(t), '30 hojas → 30 páginas'));
    await uno('libro.xlsx', {hojas: [1], ajustar: true}, (r, l, t) => ok(/Mes 1\b/.test(t) && /Mes 40/.test(t) && l.tam[0][0] > l.tam[0][1], 'hoja de 40 columnas ajustada, apaisada'));
    await uno('libro.xlsx', {hojas: [1], ajustar: false, orientacion: 'vertical'}, (r, l, t) => ok(/Mes 40/.test(t) && r.paginas >= 10 && l.tam[0][0] < l.tam[0][1], 'sin ajustar: se reparte en varias páginas sin perder columnas'));
    await uno('grafico.xlsx', {}, r => ok(r.avisos.some(a => /gráficos/i.test(a)), 'avisa de los gráficos'));
    await uno('fechas.xlsx', {}, (r, l, t) => {
      const quiero = {5: '45.356', 6: '45.356', 7: '45.355,50', 8: '45.355,50', 200: '03-04-24', 14: '04/03/2024', 15: '4-mar-24', 16: '4-mar', 17: 'mar-24', 18: '12:00 PM', 19: '12:00:00 PM', 20: '12:00', 21: '12:00:00', 22: '04/03/2024 12:00', 37: '45.356', 38: '45.356', 39: '45.355,50', 40: '45.355,50', 45: '00:00', 46: '1088532:00:00', 47: '00:00,0'};
      const v = id => (new RegExp(`id${id}:\\s*(.*?)\\s*(?=id\\d|$)`).exec(t.replace(/\n/g, ' ')) || [0, '?'])[1].trim();
      const mal = Object.entries(quiero).filter(([id, q]) => v(id) !== q).map(([id]) => `id${id}=«${v(id)}»`);
      ok(!mal.length, 'formatos integrados de fecha, hora y número: ' + mal.join(' '));
      ok([41, 42, 43, 44].every(id => /45\.35[56]/.test(v(id)) && !/[$€]/.test(v(id))), 'formatos de contabilidad 41–44 sin moneda inventada: ' + [41, 42, 43, 44].map(v).join(' | '));
    });
    await uno('portada.docx', {}, (r, l, t) => {
      const c = l.txt.map(x => (x.match(/CABECERA-PORTADA|CABECERA-PAR|Confidencial|Con\S*dencial/) || ['ninguna'])[0].replace(/Con.*/, 'normal').replace('CABECERA-', '').toLowerCase());
      const fin1 = l.txt.findIndex(x => /Segunda sección/.test(x));
      const quiero = c.map((_, i) => i === 0 ? 'portada' : i % 2 ? 'par' : 'normal');
      ok(r.paginas >= 4 && fin1 > 1 && c.join() === quiero.join(), 'portada solo en la 1.ª, pares, y la 2.ª sección hereda: ' + c.join(' '));
      ok(l.txt.every((x, i) => new RegExp(`Página ${i + 1} de ${r.paginas}`).test(x) === (i > 0 && i % 2 === 0)), 'sin pie propio de portada ni de pares (como en Word); en las demás, numerado');
    });
    await uno('continuo.docx', {}, (r, l, t) => ok(r.paginas === 1 && /Antes del salto[^]*Después del salto/.test(t), 'sección continua en la misma página: ' + r.paginas));
    await uno('nota.docx', {}, (r, l, t) => ok(/nota ?1 ?y sigue/.test(t) && !/nota ?1 ?1/.test(t), 'la marca de la nota al pie sale una vez: ' + JSON.stringify(t.slice(0, 80))));
    await uno('web.html', {}, (r, l, t) => {
      ok(!/ESTO SOLO SALE/.test(t) && !/Esto no se imprime/.test(t) && /Segunda página/.test(t) && r.paginas >= 2, 'sin JavaScript, con estilos de impresión y salto de CSS');
      ok(r.avisos.some(a => /de Internet/.test(a)) && r.avisos.some(a => /de tu equipo/.test(a)), 'avisa de lo bloqueado');
      ok(l.enlaces.join() === 'https://example.invalid/enlace', 'conserva solo el enlace web: ' + l.enlaces);
    });
    await uno('hostil.html', {}, async (r, l, t) => {
      ok(/TEXTO-VISIBLE/.test(t) && !/JS-EJECUTADO/.test(t) && !/SECRETO/.test(t), 'HTML hostil: ni ejecuta scripts ni incrusta otros archivos');
      ok(l.enlaces.filter(u => !/fuga-enlace/.test(u)).join() === 'https://enlace.invalid/', 'quita enlaces relativos, file: y javascript: → ' + l.enlaces);
      const q = await rastros(r.pdf); ok(!q.length, 'HTML hostil: ningún objeto del PDF lleva rutas del equipo ni javascript: ' + q.join(' | '));
    });
    await uno('hostil.docx', {}, async (r, l) => {
      ok(!l.enlaces.length && r.avisos.some(a => /imagen de Internet/.test(a)), 'DOCX hostil: sin enlaces file:/javascript: → ' + l.enlaces);
      const q = await rastros(r.pdf); ok(!q.length, 'DOCX hostil: ningún objeto del PDF lleva rutas ni javascript: ' + q.join(' | '));
    });
    await sleep(1500);
    ok(conexiones === 0, `0 conexiones al servidor local tras convertir lo hostil (hubo ${conexiones})`);
    for (const m of ['roto.docx', 'truncado.docx', 'bomba.docx']) { const r = await convertir(ev, m); ok(r.error && !/undefined|Error:|[A-Z]:\\/.test(r.error), m + ' → ' + r.error); }
    {
      const r = await convertir(ev, 'enorme.xlsx'); ok(/combinadas/.test(r.error || '') && r.ms < 3000, 'celdas combinadas descomunales: se rechazan en ' + r.ms + ' ms → ' + (r.error || '').slice(0, 60));
      const w = await convertir(ev, 'web.html'), d = await PDFDocument.load(w.pdf, {updateMetadata: false}), meta = d.getCreator() + ' / ' + d.getProducer();
      ok(meta === 'Mi PDF / Mi PDF', 'creador y productor sin versiones: ' + meta);
    }
    // cancelar a mitad
    const c = await ev("(async()=>{const d=window.__f.find(x=>x.name==='largo.docx').data; const p=api.officePdf({tipo:'docx',data:d}); await new Promise(r=>setTimeout(r,120)); const t0=performance.now(); await api.officeCancel(); const s=await p; return {s, ms: Math.round(performance.now()-t0)}})()");
    ok(c.s.cancelado && !c.s.pdf && c.ms < 1000, 'Cancelar para en ' + c.ms + ' ms y no devuelve nada');
    ok((await convertir(ev, 'grafico.xlsx')).ok, 'después de cancelar se puede seguir');
    ok(!consola.length, 'sin excepciones en la app: ' + consola.join('|'));
  }, ['--log-net-log=' + redLog]);
  // lo que no pasa por webRequest (resolución de nombres de dns-prefetch) solo se ve en el registro de red de Chromium
  const log = fs.existsSync(redLog) ? fs.readFileSync(redLog, 'utf8') : '';
  const fugas = [...new Set(log.match(/mipdf-fuga-[a-z]+\.invalid/g) || [])];
  ok(log.length > 10000 && !fugas.length, `ninguna consulta DNS ni conexión a los nombres de la página hostil (registro de ${(log.length / 1024).toFixed(0)} KB${fugas.length ? ': ' + fugas.join(', ') : ''})`);

  console.log('Diálogo: varios archivos → guardar en una carpeta');
  const out = limpia(path.join(trabajo, 'varios'));
  await conApp([f('informe.docx'), f('libro.xlsx'), f('web/web.html'), f('viejo.doc'), f('cifrado.docx'), f('roto.docx')], out, async (ev, cdp) => {
    const foto = async nombre => { const r = await cdp('Page.captureScreenshot', {}); fs.writeFileSync(path.join(trabajo, nombre), Buffer.from(r.result.data, 'base64')); };
    await ev("oficinaCargar().then(()=>{oficinaDialogo()}); 1");
    for (let i = 0; i < 60 && !(await ev("!!document.querySelector('#of-opt')")); i++) await sleep(300);
    const txt = await ev("document.getElementById('dtool').innerText");
    ok(/Word antiguo/.test(txt) && /contraseña/.test(txt) && /JavaScript desactivado/.test(txt) && /Gastos/.test(txt), 'diálogo: .doc, contraseña, hojas y nota del HTML');
    await ev("document.documentElement.dataset.theme='light'; 1"); await sleep(200); await foto('dialogo-claro.png');
    await ev("document.documentElement.dataset.theme='dark'; 1"); await sleep(200); await foto('dialogo-oscuro.png');
    await ev("document.getElementById('tform').requestSubmit(); 1");
    for (let i = 0; i < 100 && await ev("document.getElementById('of-res').hidden"); i++) await sleep(300);
    const res = await ev("document.getElementById('dtool').innerText");
    ok(/informe\.pdf/.test(res) && /No se convirtió «roto\.docx»/.test(res), 'resumen con avisos y el que falló');
    await foto('resultado.png');
    ok(!fs.readdirSync(out).length, 'nada se guarda antes de pulsar «Guardar»');
    await ev("document.getElementById('tform').requestSubmit(); 1"); await sleep(2500);
    ok(fs.readdirSync(out).sort().join() === 'informe.pdf,libro.pdf,web.pdf', 'guardados: ' + fs.readdirSync(out));
  });

  console.log('Diálogo: un archivo → documento nuevo sin guardar; Ctrl+K');
  await conApp([f('informe.docx')], limpia(path.join(trabajo, 'uno')), async (ev, cdp) => {
    await ev("abrirHerr(); document.getElementById('hq').value='powerpoint a pdf'; pintarHerr('powerpoint a pdf'); 1");
    ok(await ev("[...document.querySelectorAll('.ho')].some(o=>o.getAttribute('aria-disabled')==='true' && /Sin PowerPoint/.test(o.textContent))"), 'Ctrl+K: PowerPoint a PDF deshabilitado y explicado');
    await ev("pintarHerr('word'); activarH(hAct); 1");
    for (let i = 0; i < 60 && !(await ev("!!document.querySelector('#of-opt')")); i++) await sleep(300);
    ok(await ev("document.activeElement.id==='tok'"), 'foco en «Convertir»');
    await ev("document.getElementById('tform').requestSubmit(); 1");
    for (let i = 0; i < 100 && await ev("document.getElementById('of-res').hidden"); i++) await sleep(300);
    await ev("document.getElementById('tform').requestSubmit(); 1"); await sleep(2500);
    const e = await ev("({n: pdf && pdf.numPages, name, ruta: rutaAbierta, saved: savedBytes, open: DT.open})");
    await ev("rotar(); 1"); await sleep(2000);
    const pr = await ev("(async()=>{const d=await leerPdf(bytes,{updateMetadata:false}); return [d.getProducer(), !!sucio, d.getPage(0).getRotation().angle].join()})()");
    ok(/^Mi PDF,(true|false),90$/.test(pr), 'tras girar una página el productor sigue siendo «Mi PDF»: ' + pr);
    ok(e.n >= 3 && e.name === 'informe.pdf' && !e.ruta && e.saved === null && !e.open, 'abierto como documento nuevo sin ruta: ' + JSON.stringify(e));
  });
  srv.close();
  console.log(`${n - mal} de ${n} comprobaciones bien. Salida en ${trabajo}`);
})().catch(e => { console.error(e); process.exit(1); });
