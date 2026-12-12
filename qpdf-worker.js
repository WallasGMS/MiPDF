// Ejecuta qpdf (WebAssembly) fuera del hilo principal. Una instancia nueva por operación: la memoria del wasm no se encoge, así se libera al terminar.
const { parentPort, workerData } = require('worker_threads');
const path = require('path');
const createModule = require(path.join(__dirname, 'lib', 'qpdf', 'qpdf.js'));
(async () => {
  const { args, files, outs } = workerData, log = [];
  const sal = c => { if (c !== null) log.push(String.fromCharCode(c & 255)); };
  const m = await createModule({
    noInitialRun: true,
    locateFile: f => path.join(__dirname, 'lib', 'qpdf', f),
    preRun: [mm => mm.FS.init(undefined, sal, sal)]      // las opciones print/printErr no valen en esta compilación: se captura por el FS
  });
  for (const [n, d] of Object.entries(files)) m.FS.writeFile('/' + n, d);
  let code = 0;
  try { code = m.callMain(args); } catch (e) { code = e && e.status !== undefined ? e.status : -1; if (code === -1) log.push(String(e && e.message || e)); }
  const out = {};
  for (const n of outs) { try { out[n] = m.FS.readFile('/' + n); } catch {} }
  parentPort.postMessage({ code, log: log.join(''), out });
})().catch(e => parentPort.postMessage({ code: -1, log: String(e && e.message || e), out: {} }));
