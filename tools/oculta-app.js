'use strict';
// Con la ventana minimizada, pdf.js tiene que seguir dibujando (exportar, convertir…): node tools/oculta-app.js [segundos de reposo para medir la CPU]
// Perfil propio y puerto libre; MIPDF_RAIZ permite probar otra copia del programa.
const {spawn, execSync} = require('child_process'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os');
const RAIZ = path.resolve(process.env.MIPDF_RAIZ || path.join(__dirname, '..')), ELECTRON = path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms)), REPOSO = +process.argv[2] || 0;
const libre = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
// El atasco real (ventana tapada o pantalla bloqueada) no se puede provocar sin tapar el escritorio: se comprueba el ajuste y, además, que minimizada dibuja.
const ajuste = /webPreferences: \{ preload:[^\n]*backgroundThrottling: false/.test(fs.readFileSync(path.join(RAIZ, 'main.js'), 'utf8'));
console.log((ajuste ? '  ok  ' : 'FALLO: ') + 'la ventana principal tiene backgroundThrottling: false'); if (!ajuste) process.exitCode = 1;

(async () => {
  const port = await libre(), ud = fs.mkdtempSync(path.join(os.tmpdir(), 'mipdf-oc-'));
  const pr = spawn(ELECTRON, [RAIZ, '--user-data-dir=' + ud, '--remote-debugging-port=' + port], {stdio: 'ignore'});
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await sleep(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && /index\.html/.test(x.url)); } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const q = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (q.has(m.id)) q.get(m.id)(m); };
    const ev = ex => new Promise(r => { const i = ++id; q.set(i, r); ws.send(JSON.stringify({id: i, method: 'Runtime.evaluate', params: {expression: ex, awaitPromise: true, returnByValue: true}})); }).then(m => m.result.result.value);
    await sleep(2500);
    // minimizar la ventana de ESTE proceso (por su PID)
    // script aparte para no pelearse con las comillas; EnumWindows encuentra la ventana visible de ese PID
    const ps1 = path.join(ud, 'min.ps1');
    fs.writeFileSync(ps1, `$d = '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int c); [DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr h);'
$w = Add-Type -MemberDefinition $d -Name W -Namespace U -PassThru
$h = (Get-Process -Id ${pr.pid}).MainWindowHandle
[void]$w::ShowWindow($h, ${process.env.MODO || 6}); Start-Sleep -Milliseconds 500; "$h $($w::IsIconic($h))"`);
    console.log('  ventana:', execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps1}"`).toString().trim());
    await sleep(2000);
    const r = await ev(`(async () => {
      await cargarPL(); const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < 5; i++) d.addPage().drawText('pagina ' + i);
      const doc = await pdfjsLib.getDocument({data: await d.save()}).promise, t0 = performance.now();
      const todo = (async () => { for (let i = 1; i <= 5; i++) { const p = await doc.getPage(i), v = p.getViewport({scale: 1}), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({canvasContext: c.getContext('2d'), viewport: v}).promise; } return true; })();
      const bien = await Promise.race([todo, new Promise(r => setTimeout(() => r(false), 8000))]);
      let cuadros = 0, sigue = true; const paso = () => { if (!sigue) return; cuadros++; requestAnimationFrame(paso); }; requestAnimationFrame(paso); await new Promise(r => setTimeout(r, 1000)); sigue = false;
      return {bien, cuadros, ms: Math.round(performance.now() - t0), estado: document.visibilityState};
    })()`);
    const bien = r && r.bien;
    console.log((bien ? '  ok  ' : 'FALLO: ') + 'ventana minimizada: pdf.js dibuja 5 páginas ' + JSON.stringify(r)); if (!bien) process.exitCode = 1;
    if (REPOSO) {                                             // CPU de todos sus procesos en reposo, minimizada
      const cpu = () => +execSync(`powershell -NoProfile -Command "$ids=@(${pr.pid}) + (Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pr.pid}').ProcessId; (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object CPU -Sum).Sum.ToString([Globalization.CultureInfo]::InvariantCulture)"`).toString().trim();
      await sleep(5000); const a = cpu(); await sleep(REPOSO * 1000); const b = cpu();
      console.log(`  CPU en reposo minimizada: ${(b - a).toFixed(2)} s en ${REPOSO} s (${((b - a) / REPOSO * 100).toFixed(1)} % de un núcleo)`);
    }
  } finally { try { execSync('taskkill /PID ' + pr.pid + ' /T /F', {stdio: 'ignore'}); } catch {} await sleep(1500); try { fs.rmSync(ud, {recursive: true, force: true}); } catch {} }
})().catch(e => { console.error(e); process.exit(1); });
