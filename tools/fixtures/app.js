'use strict';
// Arnés mínimo para las pruebas en la app real: Electron con perfil y puertos propios, siempre en la segunda pantalla y sin foco.
// MIPDF_RAIZ permite probar otra copia del programa.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path');
const RAIZ = path.resolve(process.env.MIPDF_RAIZ || path.join(__dirname, '..', '..')), ELECTRON = path.join(__dirname, '..', '..', 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });

async function cdp(url) {
  const ws = new WebSocket(url); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const q = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (q.has(m.id)) { q.get(m.id)(m); q.delete(m.id); } };
  const ev = expression => new Promise((ok, no) => {
    const i = ++id, t = setTimeout(() => no(new Error('sin respuesta: ' + expression.slice(0, 80))), 120000);
    q.set(i, m => { clearTimeout(t); const x = m.result?.exceptionDetails; if (x || m.error) no(new Error(x?.exception?.description || x?.text || m.error.message)); else ok(m.result.result.value); });
    ws.send(JSON.stringify({id: i, method: 'Runtime.evaluate', params: {expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true}}));
  });
  return {ev, cerrar: () => ws.close()};
}
// en el proceso principal: dónde contesta «Guardar como» y cuánta memoria gasta la app
const R = `globalThis.R = (() => { const {app, dialog} = require('electron'); return {
  guardarEn: p => { dialog.showSaveDialog = async () => ({canceled: false, filePath: p}); return 1; },
  medida: () => ({mb: Math.round(app.getAppMetrics().reduce((s, p) => s + (p.memory.privateBytes || p.memory.workingSetSize), 0) / 1024)})
}; })(); 1`;

async function arrancar(trabajo, archivos) {
  const port = await libre(), insp = await libre(), ud = path.join(trabajo, 'ud' + port);
  fs.rmSync(ud, {recursive: true, force: true}); fs.mkdirSync(ud, {recursive: true});
  const pr = spawn(ELECTRON, ['--inspect=' + insp, RAIZ, '--user-data-dir=' + ud, '--remote-debugging-port=' + port, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', ...archivos],
    {env: {...process.env, MIPDF_TEST_PANTALLA: '2'}, stdio: 'ignore'});
  const conex = [];
  const matar = async () => { for (const c of conex) c.cerrar(); if (pr.exitCode === null) { try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} for (let i = 0; i < 50 && pr.exitCode === null; i++) await sleep(100); } };
  const objetivo = async (puerto, ruta, cual) => { for (let i = 0; i < 160; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${puerto}${ruta}`)).json()).find(cual); if (t) return t; } catch {} await sleep(250); } throw new Error('la app no arrancó'); };
  try {
    const main = await cdp((await objetivo(insp, '/json/list', () => true)).webSocketDebuggerUrl); conex.push(main); await main.ev(R);
    const A = await cdp((await objetivo(port, '/json', x => x.type === 'page' && /index\.html/.test(x.url))).webSocketDebuggerUrl); conex.push(A);
    for (let i = 0; i < 120 && !await A.ev("typeof pdf !== 'undefined' && !!pdf && !!document.querySelector('#p0 canvas')").catch(() => false); i++) await sleep(250);
    return {pr, A, main: main.ev, matar};
  } catch (e) { await matar(); throw e; }
}
module.exports = {arrancar, sleep, RAIZ};
