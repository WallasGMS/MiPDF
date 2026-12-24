'use strict';
// PDF a Excel (T11, beta). Se carga la primera vez que se usa (excelCargar en app.js) y comparte el ámbito de app.js y convertir.js:
// dialogo, campos, cvPermiso, cvLeerPaginas, cvGuardar, cvAvisoProt, extFijar, extPaginas, esc, toast, ocrAbrir… Lo que no toca el DOM está en excel-nucleo.js.
// Dos pasos: elegir páginas; revisar las tablas (quitarlas, dibujarlas o mover sus columnas, ver cómo quedarán) y guardar.

const XL_ANCHO = 360, XL_FILAS = 30;

async function excelDialogo() {
  if (!pdf) return;
  const mp = await cvPermiso(); if (mp) return toast(mp);
  const n = pdf.numPages; let doc0 = pdf, bytes0 = bytes; extFijar();
  let pags = [], tablas = [], pag = 0, sel = null, uid = 0, vivo = true, pintando = 0;
  DT.addEventListener('close', () => { vivo = false; pags = []; tablas = []; }, {once: true});

  const cuerpo = box => {
    campos(box, `<div id="xl-opt">${extHtmlPaginas(n, 'xl')}
        <p class="note">En beta. Las tablas se reconocen por sus líneas o por cómo está alineado el texto, sin inteligencia artificial. Puede equivocarse: unir dos tablas que están muy juntas, repartir un texto largo en varias filas o dejar alguna línea fuera. Antes de usar los números, lee los avisos y compara la vista previa con el PDF.</p></div>
      <div id="xl-res" hidden>
        <p class="note" id="xl-sum" aria-live="polite"></p>
        <div class="xl-dos">
          <div class="xl-izq">
            <div class="xl-barra"><button type="button" class="btn" id="xl-ant" aria-label="Página anterior" title="Página anterior">‹</button><span id="xl-pag" aria-live="polite"></span><button type="button" class="btn" id="xl-sig" aria-label="Página siguiente" title="Página siguiente">›</button>
              <button type="button" class="btn" id="xl-nueva" title="Añadir una tabla en esta página">+ Tabla</button><button type="button" class="btn" id="xl-col" title="Partir en dos la columna más ancha">+ Columna</button><button type="button" class="btn" id="xl-quita" title="Quitar la tabla elegida">Quitar</button><button type="button" class="btn" id="xl-undo" title="Deshacer (Ctrl+Z)" disabled>Deshacer</button></div>
            <div class="xl-hoja" id="xl-hoja"><canvas id="xl-cv" role="img" aria-label="Página con las tablas detectadas"></canvas><div id="xl-capa"></div></div>
            <p class="note">Arrastra en un hueco para dibujar una tabla. Arrastra sus bordes y columnas, o enfócalos y usa las flechas; Supr quita una columna; Ctrl+Z deshace. Si corriges una página de una tabla que sigue en otras, esa parte se guarda aparte.</p>
          </div>
          <div class="xl-der">
            <div id="xl-lista" role="group" aria-label="Tablas que se guardarán"></div>
            <div class="xl-ops">
              <label>Hojas <select id="xl-modo"><option value="hojas">Una por tabla</option><option value="una">Todas en una</option></select></label>
              <label>Decimales <select id="xl-num"><option value="auto">Según cada columna</option><option value="punto">Punto (1,234.56)</option><option value="coma">Coma (1.234,56)</option><option value="texto">Dejar como texto</option></select></label>
              <label>Fechas <select id="xl-fec"><option value="auto">Según cada columna</option><option value="dmy">Día/mes/año</option><option value="mdy">Mes/día/año</option><option value="texto">Dejar como texto</option></select></label>
            </div>
            <p class="note" id="xl-navisos" role="status"></p><ul id="xl-avisos" class="of-avisos" aria-live="polite"></ul>
            <div id="xl-previa" class="xl-previa" tabindex="0" role="region" aria-label="Vista previa de la tabla"></div>
          </div>
        </div></div>`);
    extRango('xl');
  };

  const opciones = () => ({numeros: $('xl-num').value, fechas: $('xl-fec').value});
  const incluidas = () => {
    const si = tablas.filter(t => !t.fuera);
    for (const t of si) t.sueltas = XN.sueltas(pags.find(p => p.n === t.pag).frags, t, si.filter(q => q.pag === t.pag), t.titulo);
    return XN.unir(si.sort((a, b) => a.pag - b.pag || a.y0 - b.y0 || a.x0 - b.x0));
  };
  // ---- deshacer ----
  let pasos = [];
  const anota = () => { pasos.push({tablas: structuredClone(tablas), sel: sel && sel.uid}); if (pasos.length > 100) pasos.shift(); $('xl-undo').disabled = false; };
  const deshacer = () => {
    const p = pasos.pop(); if (!p) return;
    tablas = p.tablas; sel = tablas.find(t => t.uid === p.sel) || null; $('xl-undo').disabled = !pasos.length;
    if (sel && sel.pag !== modelo().n) { pag = pags.findIndex(m => m.n === sel.pag); dibujaPagina(); } else capa();
    lista(); previa();
    if (!pasos.length) $('xl-nueva').focus();          // «Deshacer» se apaga: el foco no debe caer a la nada
  };
  const nombreDe = (u, i) => u.titulo || `Tabla ${i + 1} (p. ${u.pag})`;
  const modelo = () => pags[pag];

  // ---- lista, vista previa y avisos ----
  function resumen() {
    const sin = pags.filter(p => !tablas.some(t => t.pag === p.n)).map(p => p.n), u = incluidas();
    $('xl-sum').textContent = (u.length === 1 ? '1 tabla' : u.length + ' tablas') + ` en ${pags.length === 1 ? '1 página' : pags.length + ' páginas'}.`
      + (sin.length && u.length ? ` Sin tablas: ${sin.length === 1 ? 'la página ' + sin[0] : 'las páginas ' + sin.slice(0, 12).join(', ') + (sin.length > 12 ? '…' : '')}.` : '');
  }
  // los avisos de TODAS las tablas que se guardarán, no solo los de la elegida
  function avisos(u) {
    const op = opciones(), todos = u.flatMap((q, i) => XN.tipar(q, op).avisos.map(a => ({q, i, a})));
    $('xl-avisos').innerHTML = todos.map(x => `<li>${u.length > 1 ? `<b>${esc(nombreDe(x.q, x.i))}</b>${x.q.titulo ? ` (p. ${x.q.pag})` : ''}: ` : ''}${esc(x.a)}${(x.q.dudas || []).filter(d => x.a.startsWith(`La página ${d.pag} se ha unido`)).map(d => ` <button type="button" class="btn xl-sep" data-u="${d.uid}">Separar</button>`).join('')}</li>`).join('');
    for (const b of $('xl-avisos').querySelectorAll('.xl-sep')) b.onclick = () => { anota(); const t = tablas.find(x => x.uid === +b.dataset.u); t.aparte = true; sel = t; const k = pags.findIndex(m => m.n === t.pag); if (k !== pag) { pag = k; dibujaPagina(); } else capa(); lista(); previa(); $('xl-undo').focus(); };
    $('xl-navisos').textContent = todos.length ? `⚠ ${todos.length === 1 ? '1 aviso: léelo' : todos.length + ' avisos: léelos'} antes de guardar.` : '';
    for (const b of $('xl-lista').querySelectorAll('.xl-ver')) {
      const t = tablas.find(x => x.uid === +b.dataset.u), hay = todos.some(x => x.q.partes.includes(t));
      b.querySelector('.xl-ojo')?.remove(); if (hay) b.insertAdjacentHTML('beforeend', '<span class="xl-ojo" title="Tiene avisos"> ⚠</span>');
    }
  }
  function lista() {
    const todas = [...tablas].sort((a, b) => a.pag - b.pag || a.y0 - b.y0);
    $('xl-lista').innerHTML = todas.length ? todas.map((t, i) => `<label class="rad${t === sel ? ' xl-sel' : ''}"><input type="checkbox" data-u="${t.uid}"${t.fuera ? '' : ' checked'}><button type="button" class="xl-ver" data-u="${t.uid}">Tabla ${i + 1} · pág. ${t.pag} · ${t.filas.length} × ${t.filas[0] ? t.filas[0].length : 0}${t.manual ? ' · a mano' : ''}</button></label>`).join('')
      : '<p class="note">No se encontraron tablas. Pulsa «+ Tabla» o dibuja una sobre la página.</p>';
    for (const c of $('xl-lista').querySelectorAll('input')) c.onchange = () => { anota(); tablas.find(t => t.uid === +c.dataset.u).fuera = !c.checked; capa(); resumen(); previa(); };
    resumen();
    for (const b of $('xl-lista').querySelectorAll('.xl-ver')) b.onclick = e => { e.preventDefault(); const t = tablas.find(x => x.uid === +b.dataset.u); sel = t; const k = pags.findIndex(p => p.n === t.pag); if (k !== pag) { pag = k; dibujaPagina(); } else capa(); lista(); previa(); $('xl-lista').querySelector(`.xl-ver[data-u="${t.uid}"]`)?.focus(); };
  }
  function previa() {
    const u = incluidas(), i = u.findIndex(q => q.partes.includes(sel)), pv = $('xl-previa');
    avisos(u);
    if (i < 0) { pv.innerHTML = sel && sel.fuera ? '<p class="note">Esta tabla no se guardará.</p>' : ''; return; }
    const q = u[i], t = XN.tipar(q, opciones());
    const ver = c => c.tipo === 'fecha' ? c.v.toISOString().slice(0, c.fmt.includes('h') ? 16 : 10).replace('T', ' ') : c.tipo === 'num' ? String(c.v) : c.v === null ? '' : String(c.v);
    pv.innerHTML = `<p class="note">«${esc(nombreDe(q, i))}»${q.ultima > q.pag ? ` · páginas ${q.pag}–${q.ultima}` : ''}${q.repetidas ? ' · cabecera repetida quitada' : ''} · ${t.filas.length} filas. Así quedarán los valores:</p><table class="xl-tabla">${t.filas.slice(0, XL_FILAS).map((f, r) => `<tr>${f.map(c => c.span ? `<${r < t.cab ? 'th' : 'td'} class="${c.tipo}"${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rs > 1 ? ` rowspan="${c.rs}"` : ''} title="${c.tipo === 'num' ? 'Número' : c.tipo === 'fecha' ? 'Fecha' : 'Texto'}">${esc(ver(c))}</${r < t.cab ? 'th' : 'td'}>` : '').join('')}</tr>`).join('')}</table>${t.filas.length > XL_FILAS ? `<p class="note">… y ${t.filas.length - XL_FILAS} filas más.</p>` : ''}`;
  }

  // ---- página y recuadros ----
  async function dibujaPagina() {
    const m = modelo(), my = ++pintando, k = XL_ANCHO / m.w, cv = $('xl-cv'), dpr = Math.min(2, devicePixelRatio || 1);
    $('xl-pag').textContent = `Página ${m.n}`; $('xl-ant').disabled = pag === 0; $('xl-sig').disabled = pag === pags.length - 1;
    const p = await doc0.getPage(m.n), v = p.getViewport({scale: k * dpr}), tmp = document.createElement('canvas');
    tmp.width = v.width; tmp.height = v.height; await p.render({canvasContext: tmp.getContext('2d'), viewport: v}).promise;
    if (!vivo || my !== pintando) return;
    cv.width = tmp.width; cv.height = tmp.height; cv.style.width = XL_ANCHO + 'px'; cv.style.height = m.h * k + 'px'; cv.getContext('2d').drawImage(tmp, 0, 0);
    $('xl-hoja').style.height = m.h * k + 'px'; capa();
  }
  function rehacer(t) {                                    // tras mover un borde: las celdas salen de los bordes actuales
    const m = pags.find(p => p.n === t.pag);
    t.lim.sort((a, b) => a - b); t.x0 = t.lim[0]; t.x1 = t.lim[t.lim.length - 1];
    t.filas = XN.manual(m.frags, t, t.lim); t.manual = true; t.conLineas = false;
  }
  function capa(foco) {
    const m = modelo(), k = XL_ANCHO / m.w, c = $('xl-capa');
    const todas = [...tablas].sort((a, b) => a.pag - b.pag || a.y0 - b.y0);
    c.innerHTML = todas.map((t, i) => t.pag !== m.n ? '' : `<div class="xl-caja${t === sel ? ' sel' : ''}${t.fuera ? ' fuera' : ''}" data-u="${t.uid}" style="left:${t.x0 * k}px;top:${t.y0 * k}px;width:${(t.x1 - t.x0) * k}px;height:${(t.y1 - t.y0) * k}px"><b>${i + 1}</b></div>`).join('')
      + (sel && sel.pag === m.n ? sel.lim.map((x, i) => `<div class="xl-lin v" tabindex="0" role="separator" aria-orientation="vertical" aria-label="${i === 0 ? 'Borde izquierdo' : i === sel.lim.length - 1 ? 'Borde derecho' : 'Columna ' + i}" aria-valuenow="${Math.round(x)}" data-i="${i}" style="left:${x * k}px;top:${sel.y0 * k}px;height:${(sel.y1 - sel.y0) * k}px"></div>`).join('')
        + ['y0', 'y1'].map(e => `<div class="xl-lin h" tabindex="0" role="separator" aria-orientation="horizontal" aria-label="Borde ${e === 'y0' ? 'superior' : 'inferior'}" aria-valuenow="${Math.round(sel[e])}" data-e="${e}" style="top:${sel[e] * k}px;left:${sel.x0 * k}px;width:${(sel.x1 - sel.x0) * k}px"></div>`).join('') : '');
    $('xl-col').disabled = $('xl-quita').disabled = !(sel && sel.pag === m.n);
    if (foco) c.querySelector(foco)?.focus();
  }
  const mueve = (t, el, pos) => {                          // pos en puntos de la página
    const m = modelo();
    if (el.i !== undefined) { const i = el.i, min = i ? t.lim[i - 1] + 6 : 0, max = i < t.lim.length - 1 ? t.lim[i + 1] - 6 : m.w; t.lim[i] = Math.min(max, Math.max(min, pos)); }
    else if (el.e === 'y0') t.y0 = Math.max(0, Math.min(pos, t.y1 - 8)); else t.y1 = Math.min(m.h, Math.max(pos, t.y0 + 8));
    rehacer(t);
  };
  const quitaCol = i => { if (!sel || i <= 0 || i >= sel.lim.length - 1) return; anota(); sel.lim.splice(i, 1); rehacer(sel); capa(); lista(); previa(); };
  const nuevaTabla = r => {
    const m = modelo(), t = {uid: ++uid, pag: m.n, pw: m.w, ph: m.h, ...r, titulo: '', conLineas: false, manual: true, lim: XN.columnas(m.frags, r)};
    t.filas = XN.manual(m.frags, t, t.lim);
    if (!t.filas.length) return toast('En ese recuadro no hay texto.');
    anota();
    // las que quedan debajo no se borran: se desmarcan (si no, saldrían repetidas)
    const tapada = q => q.pag === t.pag && Math.max(0, Math.min(q.x1, t.x1) - Math.max(q.x0, t.x0)) * Math.max(0, Math.min(q.y1, t.y1) - Math.max(q.y0, t.y0)) > (q.x1 - q.x0) * (q.y1 - q.y0) * .5;
    let n = 0; for (const q of tablas) if (!q.fuera && tapada(q)) { q.fuera = true; n++; }
    if (n) toast(n === 1 ? 'La tabla que quedaba debajo se ha desmarcado (no borrado).' : `${n} tablas que quedaban debajo se han desmarcado (no borrado).`);
    tablas.push(t); sel = t; capa('.xl-lin.v'); lista(); previa();
  };
  function eventos() {
    const c = $('xl-capa'), punto = e => { const b = c.getBoundingClientRect(), k = XL_ANCHO / modelo().w; return {x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k}; };
    c.onpointerdown = e => {
      const lin = e.target.closest('.xl-lin'), caja = e.target.closest('.xl-caja'), p0 = punto(e);
      if (lin) {
        e.preventDefault(); const t = sel, el = lin.dataset.i !== undefined ? {i: +lin.dataset.i} : {e: lin.dataset.e};
        let movido = false;
        const mover = ev => { const p = punto(ev); if (!movido) { if (Math.hypot(p.x - p0.x, p.y - p0.y) < 1.5) return; movido = true; anota(); } mueve(t, el, el.i !== undefined ? p.x : p.y); capa(); };
        const fin = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', fin); lista(); previa(); };
        addEventListener('pointermove', mover); addEventListener('pointerup', fin); return;
      }
      if (caja) { sel = tablas.find(t => t.uid === +caja.dataset.u); capa(); lista(); previa(); return; }
      e.preventDefault();
      const goma = document.createElement('div'); goma.className = 'xl-caja goma'; c.append(goma); let p1 = p0;
      const k = XL_ANCHO / modelo().w, rect = () => ({x0: Math.max(0, Math.min(p0.x, p1.x)), y0: Math.max(0, Math.min(p0.y, p1.y)), x1: Math.min(modelo().w, Math.max(p0.x, p1.x)), y1: Math.min(modelo().h, Math.max(p0.y, p1.y))});
      const mover = ev => { p1 = punto(ev); const r = rect(); goma.style.cssText = `left:${r.x0 * k}px;top:${r.y0 * k}px;width:${(r.x1 - r.x0) * k}px;height:${(r.y1 - r.y0) * k}px`; };
      const fin = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', fin); goma.remove(); const r = rect(); if (r.x1 - r.x0 > 20 && r.y1 - r.y0 > 10) nuevaTabla(r); };
      addEventListener('pointermove', mover); addEventListener('pointerup', fin);
    };
    c.ondblclick = e => {
      const lin = e.target.closest('.xl-lin.v'); if (lin) return quitaCol(+lin.dataset.i);
      const p = punto(e); if (sel && sel.pag === modelo().n && p.x > sel.x0 && p.x < sel.x1 && p.y > sel.y0 && p.y < sel.y1) { anota(); sel.lim.push(p.x); rehacer(sel); capa(); lista(); previa(); }
    };
    c.onkeydown = e => {
      const lin = e.target.closest('.xl-lin'); if (!lin || !sel) return;
      const v = lin.dataset.i !== undefined, paso = (e.shiftKey ? 12 : 3) * (e.key === (v ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (v ? 'ArrowRight' : 'ArrowDown') ? 1 : 0);
      if (v && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); return quitaCol(+lin.dataset.i); }
      if (!paso) return;
      e.preventDefault(); const el = v ? {i: +lin.dataset.i} : {e: lin.dataset.e};
      anota(); mueve(sel, el, (v ? sel.lim[el.i] : sel[el.e]) + paso); capa(v ? `.xl-lin[data-i="${el.i}"]` : `.xl-lin[data-e="${el.e}"]`); lista(); previa();
    };
    $('xl-ant').onclick = () => { if (pag > 0) { pag--; sel = tablas.find(t => t.pag === modelo().n) || null; dibujaPagina(); lista(); previa(); } };
    $('xl-sig').onclick = () => { if (pag < pags.length - 1) { pag++; sel = tablas.find(t => t.pag === modelo().n) || null; dibujaPagina(); lista(); previa(); } };
    $('xl-nueva').onclick = () => {
      const m = modelo(), f = m.frags.filter(x => x.t.trim()); if (!f.length) return toast('Esta página no tiene texto.');
      nuevaTabla({x0: Math.max(0, Math.min(...f.map(x => x.x0)) - 3), y0: Math.max(0, Math.min(...f.map(x => x.y - x.s)) - 2), x1: Math.min(m.w, Math.max(...f.map(x => x.x1)) + 3), y1: Math.min(m.h, Math.max(...f.map(x => x.y)) + 4)});
    };
    $('xl-col').onclick = () => { if (!sel) return; anota(); const anchos = sel.lim.slice(1).map((x, i) => x - sel.lim[i]), i = anchos.indexOf(Math.max(...anchos)); sel.lim.splice(i + 1, 0, (sel.lim[i] + sel.lim[i + 1]) / 2); rehacer(sel); capa(`.xl-lin[data-i="${i + 1}"]`); lista(); previa(); };
    $('xl-quita').onclick = () => { anota(); tablas = tablas.filter(t => t !== sel); sel = tablas.find(t => t.pag === modelo().n) || null; capa(); lista(); previa(); $('xl-nueva').focus(); };
    $('xl-undo').onclick = deshacer;
    const ctrlz = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && pasos.length) { e.preventDefault(); e.stopPropagation(); deshacer(); } };
    addEventListener('keydown', ctrlz, true); DT.addEventListener('close', () => removeEventListener('keydown', ctrlz, true), {once: true});   // en window: al redibujar, el foco puede caer fuera del diálogo
    $('xl-num').onchange = previa; $('xl-fec').onchange = previa;
  }

  const guardar = async () => {
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto; cierra este diálogo y vuelve a abrirlo.';
    const u = incluidas(); if (!u.length) return 'No hay ninguna tabla marcada. Marca una o dibújala sobre la página.';
    const op = opciones(), tipadas = u.map((q, i) => ({nombre: nombreDe(q, i), tipada: XN.tipar(q, op)}));
    let data; try { await cargarScript('lib/exceljs.min.js'); data = await XN.libro(ExcelJS, tipadas, $('xl-modo').value); } catch { return 'No se pudo crear el .xlsx. Prueba con menos páginas.'; }
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto. Vuelve a empezar.';
    const r = await cvGuardar([{sufijo: 'convertido', ext: 'xlsx', data}], {sufijo: 'convertido', ext: 'xlsx'});
    if (r.error) return r.error; if (!r.n) return false;
    toast(`Guardado «${r.name}» con ${u.length === 1 ? '1 tabla' : u.length + ' tablas'}.` + cvAvisoProt('xlsx'));
  };

  const buscar = async () => {
    const idx = extPaginas(n, 'xl'); if (typeof idx === 'string') return idx;
    if (!await aplicarTodo()) return false;
    doc0 = pdf; bytes0 = bytes;
    const leidas = await cvLeerPaginas(doc0, idx, 'Buscando tablas');
    if (!leidas) return false;
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto. Vuelve a empezar.';
    if (leidas.reduce((s, p) => s + p.frags.reduce((a, f) => a + f.t.length, 0), 0) < 8) {
      $('xl-opt').insertAdjacentHTML('beforeend', '<p class="note" id="xl-ocr">Estas páginas no tienen texto (parece un escaneo). Reconócelo primero y vuelve a «PDF a Excel».</p>');
      $('xl-opt').querySelector('fieldset').hidden = true;
      return {verbo: 'Reconocer texto (OCR)', ok: async () => { setTimeout(ocrAbrir, 50); }, info: 'No se ha guardado nada.'};
    }
    pags = leidas; tablas = pags.flatMap(m => XN.pagina(m, m.n)).map(t => ({...t, uid: ++uid}));
    pag = Math.max(0, pags.findIndex(p => tablas.some(t => t.pag === p.n))); sel = tablas.find(t => t.pag === pags[pag].n) || null;
    $('xl-opt').hidden = true; $('xl-res').hidden = false; DT.style.width = '900px';
    eventos(); lista(); previa(); await dibujaPagina();
    setTimeout(() => $('tok').focus());
    return {verbo: 'Guardar .xlsx', ok: guardar, info: 'Revisa las tablas y la vista previa antes de guardar.'};
  };
  dialogo({titulo: 'PDF a Excel (beta)', verbo: 'Buscar tablas', ancho: 480, cuerpo, ok: buscar});
  $('tbody').querySelector('input[type=radio]:checked')?.focus();
}
