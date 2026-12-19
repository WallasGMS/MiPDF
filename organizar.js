'use strict';
// Organizar (T1): dividir, extraer y borrar páginas con rangos. Se carga la primera vez que se usa (orgCargar en app.js)
// y comparte el ámbito global con app.js: usa dialogo, campos, tarea, rangos, subdoc, conProteccion, editar, limpiarCampos...
// Todo es local. Los archivos se guardan con save-gen-* (main pone los nombres: nunca llegan rutas ni nombres del renderer).

// mientras un diálogo o una tarea de aquí está abierta, abrir otro PDF se deja en cola (ver ocrEspera en app.js)
function orgFijar() {
  ocrAbierto = true;
  return () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; if (f) setTimeout(f, 0); };
}
function orgLista(partes) {                           // «1–3, 4–8, 9–12…»
  const t = partes.slice(0, 6).map(p => rangoTexto(p.idx));
  return t.join(t.some(x => x.includes(',')) ? '; ' : ', ') + (partes.length > 6 ? '…' : '');
}

// Marcadores de primer nivel con su página (0..), uno por página y en orden de página.
async function orgMarcadores() {
  const out = await pdf.getOutline().catch(() => null), res = [];
  for (const it of out || []) {
    try {
      let d = it.dest; if (typeof d === 'string') d = await pdf.getDestination(d);
      if (!Array.isArray(d)) continue;
      const r = d[0], i = typeof r === 'number' ? r : await pdf.getPageIndex(r);
      if (i >= 0 && i < pdf.numPages) res.push({titulo: String(it.title || '').replace(/\s+/g, ' ').trim(), i});
    } catch { /* destino roto: se salta */ }
  }
  res.sort((a, b) => a.i - b.i);
  return res.filter((m, k) => k === 0 || m.i !== res[k - 1].i);
}

// Plan de un modo de «Dividir»: {partes:[{idx, sufijo, n?, titulo?}], texto} o {error}. Los PDF de n páginas se parten sin tocar nada aún.
function orgPlan(modo, v, n, marc) {
  let partes;
  if (modo === 'pag') {
    const idx = sel.size ? orden() : [...Array(n).keys()];
    partes = idx.map(i => ({idx: [i], sufijo: 'pagina', n: i + 1}));
  } else if (modo === 'rng') {
    const g = rangosGrupos(v.rango, n); if (!Array.isArray(g)) return g;
    partes = v.unir ? [{idx: g.flat(), sufijo: 'dividido'}] : g.map((idx, k) => ({idx, sufijo: 'parte', n: k + 1}));
  } else if (modo === 'cada') {
    const k = +v.cada;
    if (!Number.isInteger(k)) return {error: 'Escribe un número entero.'};
    if (!(k >= 1) || k > n) return {error: `Escribe un número de páginas entre 1 y ${n}.`};
    partes = []; for (let a = 0; a < n; a += k) partes.push({idx: Array.from({length: Math.min(k, n - a)}, (_, j) => a + j), sufijo: 'parte', n: partes.length + 1});
  } else if (modo === 'marc') {
    if (!marc || !marc.length) return {error: 'Este PDF no tiene marcadores.'};
    partes = marc.map((m, k) => {
      const a = k === 0 ? 0 : m.i, b = k + 1 < marc.length ? marc[k + 1].i - 1 : n - 1;      // lo que hay antes del primer marcador va con el primero
      return {idx: Array.from({length: b - a + 1}, (_, j) => a + j), sufijo: 'parte', n: k + 1, titulo: m.titulo};
    });
  } else {                                            // 'par'
    if (n < 2) return {error: 'Hace falta un PDF de al menos 2 páginas para separar pares e impares.'};
    const todas = [...Array(n).keys()];
    partes = [{idx: todas.filter(i => i % 2 === 0), sufijo: 'impares'}, {idx: todas.filter(i => i % 2 === 1), sufijo: 'pares'}];
  }
  if (partes.some(p => !p.idx.length)) return {error: 'Hay un archivo sin páginas. Revisa los rangos.'};
  const nombre = partes.length === 1 && partes[0].idx.length > 1 ? ` con ${partes[0].idx.length} páginas` : '';
  return {partes, texto: `Se ${partes.length === 1 ? 'creará' : 'crearán'} ${partes.length === 1 ? '1 archivo' : partes.length + ' archivos'}${nombre}: ${orgLista(partes)}`};
}

// Guarda las partes (un PDF cada una) con la barra de progreso. Devuelve null si cancela el selector de carpeta, o {nombres, cancelado, error}.
// Los archivos se escriben de uno en uno y enteros: cancelar a mitad deja solo los completos, que se listan.
async function orgGuardar(partes, titulo) {
  const doc0 = pdf, bytes0 = bytes;
  const ini = await api.saveGenIni(partes.length, {sufijo: partes[0].sufijo, ext: 'pdf', n: partes[0].n});
  if (!ini || ini.error) return {nombres: [], error: ini && ini.error || 'No se pudo preparar el guardado.'};
  if (!ini.ok) return null;
  const nombres = [];
  try {
    const src = await leerPdf(bytes0);
    const r = await tarea({titulo, total: partes.length, unidad: 'Archivo', paso: async k => {
      if (pdf !== doc0 || bytes !== bytes0) throw aviso('El documento cambió mientras se guardaba. Lo que ya se guardó se queda; vuelve a empezar.');
      const p = partes[k];
      const data = await conProteccion(await subdoc(src, p.idx, p.titulo, bytes0));
      const w = await api.saveGenLote([{sufijo: p.sufijo, ext: 'pdf', n: p.n, data}]);
      if (!w || w.error) throw aviso(w && w.error || 'No se pudo guardar.');
      nombres.push(...w.nombres);
    }});
    return {nombres, cancelado: r.cancelado, error: r.error ? (r.error.userMsg ? r.error.message : 'No se pudo: ' + r.error.message) : ''};
  } finally { await api.saveGenFin().catch(() => {}); }
}
// Resultado -> lo que devuelve el diálogo (undefined = se cierra con un aviso; texto = error; {info} = se queda para mostrar la lista)
function orgFin(res) {
  if (res === null) return false;
  const k = res.nombres.length, lista = res.nombres.slice(0, 8).join(', ') + (k > 8 ? ` y ${k - 8} más` : '');
  if (res.cancelado || res.error) {
    const cab = res.cancelado ? 'Cancelado.' : res.error;
    if (!k) return res.cancelado ? {verbo: 'Cerrar', ok: async () => {}, info: 'Cancelado. No se guardó nada.'} : res.error;
    return {verbo: 'Cerrar', ok: async () => {}, info: `${cab} Se guardaron ${k} ${k === 1 ? 'archivo completo' : 'archivos completos'}: ${lista}.`};
  }
  toast(k === 1 ? `Guardado ${res.nombres[0]}.` + avisoProt(true) : `${k} PDF guardados en la carpeta.` + avisoProt());
}

// ---------- Dividir ----------
function dividirDialogo() {
  if (!pdf) return;
  const n = pdf.numPages, doc0 = pdf; let marc = null;
  const libera = orgFijar(); DT.addEventListener('close', libera, {once: true});
  dialogo({titulo: 'Dividir el PDF', verbo: 'Dividir', ancho: 500, cuerpo: box => {
    const f = campos(box, `<fieldset class="fs"><legend>Cómo dividir</legend>
      <label class="rad"><input type="radio" name="dv" value="pag" checked>${sel.size ? `Cada página elegida en un PDF (${sel.size})` : `Cada página en un PDF (${n})`}</label>
      <label class="rad"><input type="radio" name="dv" value="rng">Por rangos <input type="text" id="dv-r" placeholder="1-3, 4-8, 9-" aria-label="Rangos: cada uno será un archivo, por ejemplo 1-3, 4-8, 9-" autocomplete="off" spellcheck="false"></label>
      <label class="rad sub"><input type="checkbox" id="dv-u" disabled>Unir los rangos en un solo PDF</label>
      <label class="rad"><input type="radio" name="dv" value="cada">Cada <input type="number" id="dv-n" min="1" max="${n}" step="1" value="${Math.min(2, n)}" aria-label="Páginas por archivo" style="width:64px"> páginas</label>
      <label class="rad"><input type="radio" name="dv" value="marc" id="dv-m" disabled>Por marcadores de primer nivel <small id="dv-mi">(buscando…)</small></label>
      <label class="rad"><input type="radio" name="dv" value="par">Pares e impares en dos archivos</label>
    </fieldset>
    <p class="note" id="dv-prev" aria-live="polite"></p>
    <p class="note">Se guardan en la carpeta que elijas, sin pisar nada.${cif && cif.mantener !== false ? ' Cada parte lleva la misma protección que este PDF.' : ''}</p>`);
    const modo = () => document.querySelector('input[name=dv]:checked').value;
    const valores = () => ({rango: $('dv-r').value, unir: $('dv-u').checked, cada: $('dv-n').value});
    const act = () => {
      const m = modo(); $('dv-u').disabled = m !== 'rng';
      const p = orgPlan(m, valores(), n, marc), vacio = m === 'rng' && !$('dv-r').value.trim();
      $('dv-prev').textContent = p.error ? (vacio ? 'Escribe los rangos: cada uno será un archivo.' : '') : p.texto;
      $('terr').textContent = p.error && !vacio ? p.error : ''; $('terr').className = '';
    };
    f.oninput = f.onchange = e => {
      if (e.target.id === 'dv-r') document.querySelector('input[name=dv][value=rng]').checked = true;
      if (e.target.id === 'dv-n') document.querySelector('input[name=dv][value=cada]').checked = true;
      act();
    };
    act();
    orgMarcadores().then(m => {
      if (!DT.open || pdf !== doc0 || !$('dv-m')) return;
      marc = m; $('dv-m').disabled = !m.length; $('dv-mi').textContent = m.length ? `(${m.length})` : '(este PDF no tiene)'; act();
    });
  }, ok: async () => {
    const m = document.querySelector('input[name=dv]:checked').value;
    const p = orgPlan(m, {rango: $('dv-r').value, unir: $('dv-u').checked, cada: $('dv-n').value}, n, marc);
    if (p.error) return p.error;
    return orgFin(await orgGuardar(p.partes, 'Dividiendo el PDF'));
  }});
  document.querySelector('input[name=dv]:checked').focus();   // el foco en «Cada página»: Intro no debe dividir por rangos sin querer (enfocar el campo cambia el modo)
}

// ---------- Extraer ----------
function extraerDialogo() {
  if (!pdf) return;
  const n = pdf.numPages, ini = rangoTexto(sel.size ? orden() : [curPage]).replace(/–/g, '-');
  const libera = orgFijar(); DT.addEventListener('close', libera, {once: true});
  const plan = () => {
    const idx = rangos($('ex-r').value, n); if (!Array.isArray(idx)) return idx;
    const aparte = $('ex-a').checked;
    const partes = aparte ? idx.map(i => ({idx: [i], sufijo: 'pagina', n: i + 1})) : [{idx, sufijo: 'extracto'}];
    return {partes, texto: aparte ? `Se crearán ${idx.length} archivos de 1 página: ${rangoTexto(idx)}.` : `Se guardará 1 archivo con ${idx.length} ${idx.length === 1 ? 'página' : 'páginas'}: ${rangoTexto(idx)}.`};
  };
  dialogo({titulo: 'Extraer páginas', verbo: 'Extraer', ancho: 460, cuerpo: box => {
    const f = campos(box, `<label class="fld"><span>Páginas a extraer</span><input type="text" id="ex-r" value="${ini}" placeholder="2, 5-9, última" autocomplete="off" spellcheck="false" aria-describedby="ex-prev"></label>
      <label class="rad"><input type="checkbox" id="ex-a">Cada página en un archivo aparte</label>
      <p class="note" id="ex-prev" aria-live="polite"></p>
      <p class="note">El documento abierto no cambia. Puedes escribir rangos, «pares», «impares» o «última».</p>`);
    const act = () => { const p = plan(); $('ex-prev').textContent = p.error ? '' : p.texto; $('terr').textContent = p.error || ''; $('terr').className = ''; };
    f.oninput = f.onchange = act; act();
    $('ex-r').select();
  }, ok: async () => {
    const p = plan(); if (p.error) return p.error;
    return orgFin(await orgGuardar(p.partes, 'Extrayendo páginas'));
  }});
}

// ---------- Borrar con rangos y páginas en blanco ----------
// En blanco = sin texto, sin anotaciones y, dibujada a 20 ppp, más del 99,5 % de los píxeles con luminancia > 245.
async function orgEsBlanca(doc, i, cv) {
  const t = await textoPagina(doc, i + 1);
  if (t.items.some(it => it.str.trim())) return false;
  const p = await doc.getPage(i + 1);
  try {
    if ((await p.getAnnotations()).length) return false;
    const vp = p.getViewport({scale: 20 / 72}), cx = cv.getContext('2d', {willReadFrequently: true});
    cv.width = Math.max(1, Math.ceil(vp.width)); cv.height = Math.max(1, Math.ceil(vp.height));
    await p.render({canvasContext: cx, viewport: vp, background: '#fff', annotationMode: pdfjsLib.AnnotationMode.DISABLE}).promise;
    const d = cx.getImageData(0, 0, cv.width, cv.height).data; let claros = 0;
    for (let k = 0; k < d.length; k += 4) if (.299 * d[k] + .587 * d[k + 1] + .114 * d[k + 2] > 245) claros++;
    return claros / (d.length / 4) > .995;
  } finally { p.cleanup(); }
}
async function orgBuscarBlancas(doc0) {                 // -> {idx, cancelado}
  const n = doc0.numPages, cv = document.createElement('canvas'), idx = [];
  const r = await tarea({titulo: 'Buscando páginas en blanco', total: n, paso: async i => {
    if (pdf !== doc0) throw aviso('El documento cambió mientras se buscaba.');
    if (await orgEsBlanca(doc0, i, cv)) idx.push(i);
  }});
  cv.width = cv.height = 0;
  if (r.error) throw r.error;
  return {idx, cancelado: r.cancelado};
}
function borrarDialogo() {
  if (!pdf) return;
  if (soloLectura) return toast(soloLectura);
  const n = pdf.numPages, doc0 = pdf, bytes0 = bytes, sel0 = new Set(sel); let borrado = false;
  const libera = orgFijar(); DT.addEventListener('close', libera, {once: true});
  DT.addEventListener('close', () => { if (!borrado && pdf === doc0 && bytes === bytes0) { sel = sel0; pintarSel(); } }, {once: true});   // si no se borró nada, la selección vuelve a como estaba
  const paso1 = async () => {
    if (soloLectura) return soloLectura;
    const idx = rangos($('bp-r').value, n); if (!Array.isArray(idx)) return idx.error;
    if (idx.length >= n) return 'Deja al menos una página en el documento.';
    sel = new Set(idx); pintarSel();                      // se ven marcadas en las miniaturas antes de confirmar
    return {verbo: `Borrar ${idx.length} ${idx.length === 1 ? 'página' : 'páginas'}`, ok: async () => {
      if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió. Cierra este diálogo y vuelve a elegir las páginas.';
      sel = new Set(); borrado = true;
      return enDoc(d => { [...idx].reverse().forEach(i => d.removePage(i)); limpiarCampos(d); limpiarDestinos(d); }, idx.length === 1 ? 'Página borrada' : `${idx.length} páginas borradas`);
    }, info: `Vas a borrar ${idx.length} de ${n} páginas (${rangoTexto(idx)}). Pulsa «Borrar ${idx.length}» para confirmar; Ctrl+Z lo deshace.`};
  };
  dialogo({titulo: 'Borrar páginas', verbo: 'Borrar', peligro: true, ancho: 460, cuerpo: box => {
    campos(box, `<label class="fld"><span>Páginas a borrar</span><input type="text" id="bp-r" value="${sel.size ? rangoTexto(orden()).replace(/–/g, '-') : ''}" placeholder="2, 5-9, pares, última" autocomplete="off" spellcheck="false"></label>
      <div class="acts"><button type="button" class="btn" id="bp-b">Elegir páginas en blanco</button></div>
      <p class="note" id="bp-s" aria-live="polite">Una página está en blanco si no tiene texto ni anotaciones y se ve casi toda blanca. Revisa las encontradas en las miniaturas antes de borrar.</p>`);
    const reiniciar = () => { dtOk = paso1; $('tok').textContent = 'Borrar'; $('terr').textContent = ''; $('terr').className = ''; };
    $('bp-r').oninput = reiniciar;
    $('bp-b').onclick = async () => {
      $('bp-b').disabled = true; $('terr').textContent = '';
      try {
        const {idx, cancelado} = await orgBuscarBlancas(doc0);
        if (!DT.open) return;
        if (cancelado) { $('bp-s').textContent = 'Búsqueda cancelada.'; return; }
        if (!idx.length) { $('bp-s').textContent = 'No hay páginas en blanco.'; return; }
        $('bp-r').value = rangoTexto(idx).replace(/–/g, '-'); reiniciar();
        sel = new Set(idx); pintarSel(); document.querySelector(`.thumb[data-i="${idx[0]}"]`)?.scrollIntoView({block: 'nearest'});
        $('bp-s').textContent = `Encontré ${idx.length} ${idx.length === 1 ? 'página en blanco' : 'páginas en blanco'}: ${rangoTexto(idx)}. Revísalas en las miniaturas y pulsa «Borrar».`;
      } catch (e) { if (DT.open) $('terr').textContent = e.userMsg ? e.message : 'No se pudo buscar: ' + e.message; }
      finally { if ($('bp-b')) $('bp-b').disabled = false; }
    };
  }, ok: paso1});
}
