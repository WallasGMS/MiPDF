'use strict';
// Unir, insertar y vista de cuadrícula (T2). Se carga la primera vez que se usa (unirCargar en app.js) y comparte el ámbito global con app.js:
// usa dialogo, campos, tarea, rangos, editar, leerPdf, crearPdf, unirCampos, sinPaginaEnWidgets, repararEnlaces, limpiarHuerfanos, descifrar, moverPaginas...
// Todo es local. Los archivos se piden con api.openFiles (main comprueba tipo y tamaño y nunca da rutas).

let uId = 0;
// Un archivo para unir o insertar: {name, n, doc (pdf-lib), data, error}. Si está cifrado se pide SU contraseña (el diálogo dice el nombre del archivo).
async function uPrepara(f) {
  const e = {id: f.id || 'c' + (++uId), name: f.name, n: 0, error: '', doc: null, data: null, rango: ''};
  try {
    let datos = f.data;
    if (esCifrado(datos)) {
      const r = await descifrar({name: f.name, data: datos});
      if (!r) throw aviso('Sin la contraseña no se puede unir.');
      if (r.ro) throw aviso('Tiene contraseña y no se pudo quitar. Quítale la protección y vuelve a probar.');
      datos = r.data;
    }
    e.doc = await leerPdf(datos); e.data = datos; e.n = e.doc.getPageCount();
    if (!e.n) throw aviso('No tiene páginas.');
  } catch (x) { e.doc = e.data = null; e.error = x.userMsg ? x.message : 'Parece dañado o no es un PDF válido.'; }
  return e;
}
async function uMiniatura(e) {                         // primera página, pequeña, en e.miniCv
  let d;
  try {
    d = await pdfjsLib.getDocument({data: (e.actual ? bytes : e.data).slice(), isEvalSupported: false, password: e.actual ? claveLect : undefined}).promise;
    const p = await d.getPage(1), vp0 = p.getViewport({scale: 1}), k = Math.min(88 / vp0.width, 116 / vp0.height), vp = p.getViewport({scale: k}), cv = document.createElement('canvas');
    cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    await p.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise;
    e.miniCv = cv;
  } catch { /* sin miniatura */ } finally { d && d.destroy().catch(() => {}); }
}
const uSinPdf = n => n.replace(/\.pdf$/i, '');

// Une las entradas válidas, en orden. lista = [{actual?, name, n, doc, idx:[...]}]. Devuelve {data, saltadas:[nombres], paginas}.
async function uConstruir(lista, o, doc0, bytes0) {
  const out = await crearPdf(), tits = [], saltadas = []; let prevImpar = false, prevTam = null;
  const r = await tarea({titulo: 'Uniendo los PDF', total: lista.length, unidad: 'Archivo', paso: async k => {
    if (doc0 && (pdf !== doc0 || bytes !== bytes0)) throw aviso('El documento cambió mientras se unían los archivos. No se hizo nada.');
    const e = lista[k];
    let cs;
    try {
      const src = e.actual ? await leerPdf(bytes0) : e.doc; sinPaginaEnWidgets(src);
      cs = await out.copyPages(src, e.idx);
      if (k === 0) for (const [g, s] of [['setTitle', 'getTitle'], ['setAuthor', 'getAuthor'], ['setSubject', 'getSubject']]) { const v = src[s](); if (v) out[g](v); }
    } catch { saltadas.push(e.name); return; }
    if (o.blanco && tits.length && prevImpar && prevTam) out.addPage(prevTam);              // el archivo anterior acababa en página impar: una hoja en blanco para que el siguiente empiece en cara
    tits.push({titulo: uSinPdf(e.name), pagina: out.getPageCount()});
    cs.forEach(p => out.addPage(p)); unirCampos(out, cs);
    prevImpar = cs.length % 2 === 1; const u = cs[cs.length - 1].getSize(); prevTam = [u.width, u.height];
  }});
  if (r.cancelado) throw aviso('Unión cancelada. No se cambió nada.');
  if (r.error) throw r.error;
  if (!out.getPageCount()) throw aviso('Ningún archivo se pudo unir. Comprueba que no estén dañados.');
  repararEnlaces(out);
  if (o.marcadores && tits.length) {                  // un marcador de primer nivel por archivo (los marcadores internos de cada archivo no se conservan)
    const cx = out.context, ps = out.getPages(), raiz = cx.nextRef(), refs = tits.map(() => cx.nextRef());
    tits.forEach((t, k) => {
      const it = cx.obj({Title: PDFHexString.fromText(t.titulo.slice(0, 200)), Parent: raiz, Dest: [ps[t.pagina].ref, 'Fit']});
      if (k) it.set(N('Prev'), refs[k - 1]); if (k < tits.length - 1) it.set(N('Next'), refs[k + 1]);
      cx.assign(refs[k], it);
    });
    cx.assign(raiz, cx.obj({Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length}));
    out.catalog.set(N('Outlines'), raiz);
  }
  limpiarHuerfanos(out);
  return {data: await out.save({updateFieldAppearances: false}), saltadas, paginas: out.getPageCount()};
}

// ---------- Unir PDF ----------
function unirDialogo() {
  const doc0 = pdf, bytes0 = bytes, lista = [];
  if (pdf) lista.push({id: 'actual', actual: true, name, n: pdf.numPages, rango: '', error: ''});
  const libera = orgFijar(); DT.addEventListener('close', libera, {once: true});
  let arrastre = -1;
  const ul = () => $('u-lista');
  const resumen = () => {
    const v = lista.filter(e => !e.error), n = v.reduce((a, e) => a + (e.n), 0), mal = lista.length - v.length;
    $('u-res').textContent = `${v.length} ${v.length === 1 ? 'archivo' : 'archivos'}, ${n} ${n === 1 ? 'página' : 'páginas'} en total${mal ? ` · ${mal} no se podr${mal === 1 ? 'á' : 'án'} unir` : ''}.`;
  };
  const mover = (k, j) => { if (j < 0 || j >= lista.length) return; const [e] = lista.splice(k, 1); lista.splice(j, 0, e); };
  function pinta(foco) {                              // foco = {id, que: 'up'|'down'|'del'}
    ul().replaceChildren();
    lista.forEach((e, k) => {
      const li = document.createElement('li'); li.dataset.id = e.id; li.draggable = true; if (e.error) li.className = 'mal';
      const cv = document.createElement('canvas'); cv.width = 44; cv.height = 58; cv.setAttribute('aria-hidden', 'true');
      const nm = document.createElement('span'); nm.className = 'unm';
      const b = Object.assign(document.createElement('b'), {textContent: e.actual ? `${e.name} (documento abierto)` : e.name, title: e.name});
      const sm = document.createElement('small'); sm.id = 'un-' + e.id; sm.setAttribute('aria-live', 'polite');
      const nota = () => { const t = e.rango.trim(); let m = ''; if (t) { const r = rangos(t, e.n); m = Array.isArray(r) ? `${r.length} de ${e.n} páginas` : r.error; e.rmal = !Array.isArray(r); } else e.rmal = false; sm.textContent = e.error ? 'No se podrá unir: ' + e.error : m || `${e.n} ${e.n === 1 ? 'página' : 'páginas'}`; li.classList.toggle('mal', !!e.error || e.rmal); rg.setAttribute('aria-invalid', e.rmal ? 'true' : 'false'); };
      nm.append(b, sm);
      const rg = Object.assign(document.createElement('input'), {type: 'text', value: e.rango, placeholder: 'Todas', autocomplete: 'off', spellcheck: false, disabled: !!e.error});
      rg.setAttribute('aria-label', `Páginas de ${e.name} (vacío = todas), por ejemplo 1-3, 7`); rg.setAttribute('aria-describedby', sm.id);
      rg.oninput = () => { e.rango = rg.value; nota(); };
      const bs = document.createElement('span'); bs.className = 'ubtn';
      for (const [clase, ic, tt, fn, off] of [['up', 'up', 'Subir', () => mover(k, k - 1), k === 0], ['down', 'down', 'Bajar', () => mover(k, k + 1), k === lista.length - 1], ['del', 'close', 'Quitar', () => lista.splice(k, 1), !!e.actual]]) {
        const bt = Object.assign(document.createElement('button'), {type: 'button', className: 'btn ic u-' + clase, title: tt + ' ' + e.name, innerHTML: icono(ic), disabled: off});
        bt.setAttribute('aria-label', tt + ' ' + e.name);
        bt.onclick = () => { fn(); pinta({id: e.id, que: clase}); };
        bs.appendChild(bt);
      }
      li.onkeydown = ev => {
        if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault(); mover(k, k + (ev.key === 'ArrowUp' ? -1 : 1)); pinta({id: e.id, que: ev.key === 'ArrowUp' ? 'up' : 'down'}); }
      };
      li.ondragstart = ev => { arrastre = k; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.name); li.classList.add('drag'); };
      li.ondragend = () => { arrastre = -1; ul().querySelectorAll('li').forEach(x => x.classList.remove('drag', 'ins-b', 'ins-a')); };
      li.ondragover = ev => { if (arrastre < 0) return; ev.preventDefault(); const r = li.getBoundingClientRect(), des = ev.clientY > r.top + r.height / 2; ul().querySelectorAll('li').forEach(x => x.classList.remove('ins-b', 'ins-a')); li.classList.add(des ? 'ins-a' : 'ins-b'); };
      li.ondrop = ev => { if (arrastre < 0) return; ev.preventDefault(); const r = li.getBoundingClientRect(), t = k + (ev.clientY > r.top + r.height / 2 ? 1 : 0), de = arrastre; arrastre = -1; const [m] = lista.splice(de, 1); lista.splice(de < t ? t - 1 : t, 0, m); pinta(); };
      li.append(cv, nm, rg, bs); ul().appendChild(li); nota();
      const dibuja = () => { if (!e.miniCv) return; const c = [...ul().children].find(x => x.dataset.id === e.id)?.querySelector('canvas'); if (c) { c.width = e.miniCv.width; c.height = e.miniCv.height; c.getContext('2d').drawImage(e.miniCv, 0, 0); } };
      if (e.miniCv) dibuja(); else if (!e.error && !e.miniPide) { e.miniPide = true; uMiniatura(e).then(dibuja); }
    });
    resumen();
    if (foco) { const li = [...ul().children].find(x => x.dataset.id === foco.id); const bt = li && (li.querySelector('.u-' + foco.que + ':not(:disabled)') || li.querySelector('.u-up:not(:disabled), .u-down:not(:disabled)')); bt && bt.focus(); }
  }
  async function anadir() {
    const r = await api.openFiles({filtro: 'pdf', multi: true}); if (!r) return;
    $('u-av').textContent = r.errors && r.errors.length ? 'No se pudieron usar: ' + r.errors.join('; ') + '.' : '';
    for (const f of r.files) lista.push(await uPrepara(f));
    pinta(); if (lista.length) { const li = ul().lastElementChild; li && li.scrollIntoView({block: 'nearest'}); }
  }
  dialogo({titulo: 'Unir PDF', verbo: 'Unir', ancho: 640, cuerpo: box => {
    campos(box, `<div class="fld"><span id="u-l">Archivos, en el orden en que quedarán</span><ul id="u-lista" class="ulist" aria-labelledby="u-l"></ul>
      <p class="note" id="u-res" role="status" aria-live="polite"></p><p class="note" id="u-av" role="status"></p>
      <div class="acts"><button type="button" class="btn" id="u-mas">${icono('plus')}Añadir archivos</button></div></div>
      <label class="rad"><input type="checkbox" id="u-m" checked>Crear un marcador por archivo</label>
      <label class="rad"><input type="checkbox" id="u-b">Hoja en blanco entre archivos cuando uno acabe en página impar (para imprimir a doble cara)</label>
      <p class="note">Arrastra las filas, o usa Subir y Bajar (también Alt+↑ / ↓). En «Páginas» puedes escribir 1-3, 7, pares…</p>`);
    $('u-mas').onclick = anadir; pinta();
  }, ok: async () => {
    const v = lista.filter(e => !e.error);
    if (v.length < 2) return 'Añade al menos un archivo más para unir.';
    for (const e of v) { e.idx = e.rango.trim() ? rangos(e.rango, e.n) : [...Array(e.n).keys()]; if (!Array.isArray(e.idx)) { const m = e.idx.error; $('un-' + e.id)?.closest('li')?.querySelector('input')?.focus(); return `«${e.name}»: ${m}`; } }
    const o = {marcadores: $('u-m').checked, blanco: $('u-b').checked};
    const msg = r => `Se unieron ${v.length - r.saltadas.length} archivos (${r.paginas} páginas)` + (r.saltadas.length ? `; no se pudo leer: ${r.saltadas.join(', ')}` : '');
    if (doc0) {
      let res;
      const m = await enDoc(async () => { res = await uConstruir(v, o, doc0, bytes0); return res.data; }, 'Archivos unidos');
      if (m) return m;
      toast(msg(res), 'Deshacer', deshacer); return;
    }
    const res = await uConstruir(v, o, null, null);
    const prev = {soloLectura, claveLect}; soloLectura = ''; claveLect = undefined;     // documento nuevo: nada de lo anterior se hereda
    try { await nuevo(res.data, 'Unidos.pdf'); } catch (e) { ({soloLectura, claveLect} = prev); throw e; }
    cif = null; cifSucio = false; rutaAbierta = null;
    await api.setPath(null); savedBytes = null; titulo(); pintarSel(); pintarAviso();     // sin ruta: Ctrl+S pedirá «Guardar como»
    toast(msg(res) + '. Guárdalo con Ctrl+S');
  }});
}

// ---------- Insertar PDF aquí ----------
function insertarDialogo(i) {
  if (!pdf) return;
  if (soloLectura) return toast(soloLectura);
  const n = pdf.numPages, doc0 = pdf, bytes0 = bytes; let e = null;
  const libera = orgFijar(); DT.addEventListener('close', libera, {once: true});
  dialogo({titulo: 'Insertar PDF', verbo: 'Insertar', ancho: 480, cuerpo: box => {
    campos(box, `<div class="acts"><button type="button" class="btn" id="in-f">${icono('open')}Elegir archivo…</button></div>
      <p class="note" id="in-n" role="status" aria-live="polite">Aún no has elegido ningún archivo.</p>
      <label class="fld"><span>Páginas del archivo (vacío = todas)</span><input type="text" id="in-r" placeholder="Todas" autocomplete="off" spellcheck="false"></label>
      <fieldset class="fs"><legend>Dónde</legend>
        <label class="rad"><input type="radio" name="in" value="antes">Antes de la página de referencia</label>
        <label class="rad"><input type="radio" name="in" value="desp" checked>Después de la página de referencia</label>
        <label class="fld"><span>Página de referencia</span><input type="number" id="in-p" min="1" max="${n}" step="1" value="${(i ?? curPage) + 1}" style="width:90px"></label>
      </fieldset>`);
    $('in-f').onclick = async () => {
      const r = await api.openFiles({filtro: 'pdf', multi: false}); if (!r) return;
      if (!r.files.length) { $('in-n').textContent = r.errors[0] || 'No se pudo usar ese archivo.'; return; }
      e = await uPrepara(r.files[0]);
      $('in-n').textContent = e.error ? `«${e.name}»: ${e.error}` : `«${e.name}»: ${e.n} ${e.n === 1 ? 'página' : 'páginas'}.`;
    };
  }, ok: async () => {
    if (!e || e.error) return 'Elige un archivo PDF que se pueda leer.';
    const idx = $('in-r').value.trim() ? rangos($('in-r').value, e.n) : [...Array(e.n).keys()];
    if (!Array.isArray(idx)) return idx.error;
    const p = +$('in-p').value;
    if (!Number.isInteger(p) || p < 1 || p > n) return `Escribe una página entre 1 y ${n}.`;
    const pos = document.querySelector('input[name=in]:checked').value === 'antes' ? p - 1 : p;
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió. Cierra este diálogo y vuelve a empezar.';
    sel = new Set(idx.map((_, k) => pos + k));
    return enDoc(async d => {
      sinPaginaEnWidgets(e.doc);
      const cs = await d.copyPages(e.doc, idx); cs.forEach((c, k) => d.insertPage(pos + k, c)); unirCampos(d, cs);
      repararEnlaces(d); limpiarHuerfanos(d);
    }, `Se insertaron ${idx.length} ${idx.length === 1 ? 'página' : 'páginas'} de ${e.name}`);
  }});
}

// ---------- Vista de cuadrícula ----------
let gFoco = 0, gDrag = null, gRO = null, gio = null, gVp1 = null, gTok = 0;
const gCeldas = () => [...$('gridbox').children];
const gCols = () => Math.max(3, Math.min(8, Math.floor($('grid').clientWidth / 190)));
function gSel() {
  const n = pdf ? pdf.numPages : 0;
  for (const c of gCeldas()) c.setAttribute('aria-selected', sel.has(+c.dataset.i));
  $('gridinfo').textContent = `${n} páginas${sel.size ? ` · ${sel.size} elegidas` : ''}`;
}
function gEnfocar(i) {
  const cs = gCeldas(); if (!cs.length) return;
  gFoco = Math.max(0, Math.min(cs.length - 1, i));
  cs.forEach((c, k) => c.tabIndex = k === gFoco ? 0 : -1);
  cs[gFoco].focus(); cs[gFoco].scrollIntoView({block: 'nearest'});
}
async function gPintar(enfocar) {
  const my = ++gTok, doc = pdf; if (!doc) return;
  const vp1 = (await doc.getPage(1)).getViewport({scale: 1}); if (my !== gTok) return;
  if (gio) { gio.ver.disconnect(); gio.lib.disconnect(); }
  gio = mkIO($('grid'), '400px 0px', '2000px 0px');
  const box = $('gridbox'), k = 150 / vp1.width, frag = document.createDocumentFragment(); gFoco = Math.min(gFoco, doc.numPages - 1);
  box.style.gridTemplateColumns = `repeat(${gCols()}, minmax(0, 1fr))`;
  for (let i = 0; i < doc.numPages; i++) {
    const c = document.createElement('div'); c.className = 'gcell'; c.dataset.i = i; c.id = 'g' + i; c.draggable = true; c.tabIndex = i === gFoco ? 0 : -1;
    c.setAttribute('role', 'option'); c.setAttribute('aria-label', 'Página ' + (i + 1));
    const cv = document.createElement('canvas'); cv.style.width = vp1.width * k + 'px'; cv.style.height = vp1.height * k + 'px';
    Object.assign(cv, {_doc: doc, _n: i + 1, _k: k, _txt: false, _done: 0}); gio.ver.observe(cv); gio.lib.observe(cv);
    c.append(cv, Object.assign(document.createElement('i'), {textContent: i + 1}));
    frag.appendChild(c);
  }
  box.replaceChildren(frag); gSel();
  if (enfocar) gEnfocar(gFoco);
}
function gDestino(e) {
  const c = e.target.closest?.('.gcell'); if (!c) return null;
  const r = c.getBoundingClientRect(), despues = e.clientX > r.left + r.width / 2;
  return {c, despues, dest: +c.dataset.i + (despues ? 1 : 0)};
}
async function gMover(delta) {
  if (!sel.size) { sel = new Set([gFoco]); pintarSel(); }
  const idx = orden(), n = pdf.numPages, a = idx[0], b = idx[idx.length - 1];
  const dest = delta < 0 ? Math.max(0, a + delta) : Math.min(n, b + 1 + delta);
  if (dest === a || dest === b + 1) return;
  await moverPaginas(idx, dest);
  if (sel.size) { gFoco = Math.min(...sel); await new Promise(r => setTimeout(r, 60)); gEnfocar(gFoco); }
}
function gCerrar() {
  $('grid').hidden = true; document.body.classList.remove('gridv'); hookCargar = hookSel = null; gTok++;
  if (gio) { gio.ver.disconnect(); gio.lib.disconnect(); gio = null; }
  if (gRO) { gRO.disconnect(); gRO = null; }
  $('gridbox').replaceChildren(); $('bgrid').focus();
}
function cuadriculaAbrir() {
  if (!pdf) return;
  const g = $('grid'), box = $('gridbox');
  if (!g.hidden) return;
  g.hidden = false; document.body.classList.add('gridv'); gFoco = Math.min(curPage, pdf.numPages - 1);
  hookCargar = () => gPintar(g.contains(document.activeElement) || document.activeElement === document.body); hookSel = gSel;
  gRO = new ResizeObserver(() => { box.style.gridTemplateColumns = `repeat(${gCols()}, minmax(0, 1fr))`; }); gRO.observe(g);
  gPintar(true);
  if (box._lis) return;                              // los manejadores se ponen una sola vez
  box._lis = true;
  $('gridx').onclick = gCerrar;
  g.addEventListener('keydown', async e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); gCerrar(); return; }
    const c = e.target.closest?.('.gcell'); if (!c) return;
    const i = +c.dataset.i, n = pdf.numPages, cols = gCols();
    const flecha = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols}[e.key];
    if (flecha !== undefined) {
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) { if (!sel.size) { sel = new Set([i]); pintarSel(); } await gMover(flecha); } else gEnfocar(i + flecha);
    } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopPropagation(); gEnfocar(e.key === 'Home' ? 0 : n - 1); }
    else if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); elegir(i, {ctrlKey: true}); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); gCerrar(); $('p' + i)?.scrollIntoView({block: 'start'}); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); e.stopPropagation(); sel = new Set([...Array(n).keys()]); pintarSel(); }
    else if (e.key === 'Delete') {
      e.preventDefault(); e.stopPropagation(); if (!sel.size) { sel = new Set([i]); pintarSel(); }
      if (sel.size >= n) return toast('Deja al menos una página en el documento');
      await borrar(); gEnfocar(Math.min(i, pdf.numPages - 1));
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); e.stopPropagation(); const r = c.getBoundingClientRect(); menuPagina(i, r.left + 20, r.top + 20); }
  });
  box.addEventListener('click', e => { const c = e.target.closest?.('.gcell'); if (c) { gFoco = +c.dataset.i; elegir(gFoco, e); gEnfocar(gFoco); } });
  box.addEventListener('dblclick', e => { const c = e.target.closest?.('.gcell'); if (c) { gCerrar(); $('p' + c.dataset.i)?.scrollIntoView({block: 'start'}); } });
  box.addEventListener('contextmenu', e => { const c = e.target.closest?.('.gcell'); if (c) { e.preventDefault(); menuPagina(+c.dataset.i, e.clientX, e.clientY); } });
  box.addEventListener('dragstart', e => {
    const c = e.target.closest?.('.gcell'); if (!c) return; const i = +c.dataset.i;
    gDrag = sel.has(i) && sel.size > 1 ? orden() : [i];
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'página ' + (i + 1));
    requestAnimationFrame(() => gDrag && gDrag.forEach(k => $('g' + k)?.classList.add('drag')));
  });
  const limpiar = () => { gCeldas().forEach(c => c.classList.remove('drag', 'ins-b', 'ins-a')); };
  box.addEventListener('dragend', () => { gDrag = null; limpiar(); });
  box.addEventListener('dragover', e => {
    if (!gDrag) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    gCeldas().forEach(c => c.classList.remove('ins-b', 'ins-a')); const d = gDestino(e); if (d) d.c.classList.add(d.despues ? 'ins-a' : 'ins-b');
  });
  box.addEventListener('drop', e => { if (!gDrag) return; e.preventDefault(); const d = gDestino(e), idx = gDrag; gDrag = null; limpiar(); if (d) moverPaginas(idx, d.dest); });
}
