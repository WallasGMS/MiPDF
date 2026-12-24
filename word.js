'use strict';
// PDF a Word (T12, beta). Se carga la primera vez que se usa (wordCargar en app.js) y comparte el ámbito de app.js y convertir.js:
// dialogo, campos, tarea, cvPermiso, cvLeerPaginas, cvImagenes, cvLienzoJpeg, cvValida, cvGuardar, cvAvisoProt, extSinTexto, extFijar, extPaginas, ocrAbrir…
// El .docx lo escribe word-nucleo.js con JSZip. Nada sale del equipo.

const WD_FONDO_PPP = 150;

// color de cada trozo de texto: se mira en la página dibujada (aproximado; el negro y el texto claro sobre fondo oscuro quedan en el color normal)
function wdColor(datos, W, H, f) {
  const x0 = Math.max(0, Math.floor(f.x0)), x1 = Math.min(W, Math.ceil(f.x1)), y0 = Math.max(0, Math.floor(f.y - f.s * .75)), y1 = Math.min(H, Math.ceil(f.y + 1));
  const lum = i => datos[i] * .3 + datos[i + 1] * .59 + datos[i + 2] * .11, px = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.push((y * W + x) * 4);
  if (px.length < 8) return undefined;
  px.sort((a, b) => lum(a) - lum(b));
  if (lum(px[px.length >> 1]) < 160) return undefined;       // fondo oscuro: en la página blanca de Word un texto claro no se vería
  const tinta = px.slice(0, Math.max(3, px.length >> 4)).filter(i => lum(i) < 215); if (!tinta.length) return undefined;
  const c = [0, 1, 2].map(k => Math.round(tinta.reduce((a, i) => a + datos[i + k], 0) / tinta.length / 17) * 17);
  if (Math.max(...c) - Math.min(...c) < 40 && c[1] < 120) return undefined;
  return c.map(v => Math.min(255, v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function wordDialogo() {
  if (!pdf) return;
  const mp = await cvPermiso(); if (mp) return toast(mp);
  const n = pdf.numPages; let doc0 = pdf, bytes0 = bytes, abortar = false, hecho = null; extFijar();
  const cambiado = () => pdf !== doc0 || bytes !== bytes0;
  const CAMBIO = 'El documento cambió mientras tanto. Vuelve a empezar.';

  const cuerpo = box => {
    campos(box, `<div id="wd-opt">${extHtmlPaginas(n, 'wd')}
        <fieldset class="fs"><legend>Modo</legend>
          <label class="rad"><input type="radio" name="wd-m" value="editable" checked>Editable (recomendado): párrafos, títulos, listas y tablas que puedes cambiar</label>
          <label class="rad"><input type="radio" name="wd-m" value="igual">Igual que el PDF: cada línea en su sitio; se ve muy parecido, pero cuesta más editarlo</label>
        </fieldset>
        <p class="note">En beta, sin inteligencia artificial. Los diseños complejos (columnas, cuadros, formularios) pueden cambiar. Compara el resultado con el PDF antes de usarlo.</p></div>
      <div id="wd-res" hidden>
        <p id="wd-sum" role="status"></p>
        <ul id="wd-avisos" class="of-avisos" tabindex="0" aria-label="Lo que puede cambiar"></ul>
        <button type="button" class="btn" id="wd-vol">Cambiar opciones</button>
      </div>`);
    extRango('wd');
  };

  const guardar = async () => {
    if (cambiado()) return CAMBIO;
    const r = await cvGuardar([{sufijo: 'convertido', ext: 'docx', data: hecho.bytes}], {sufijo: 'convertido', ext: 'docx'});
    if (r.error) return r.error; if (!r.n) return false;
    toast(`Guardado «${r.name}».` + cvAvisoProt('docx'));
  };

  // trabajo por páginas con barra, Cancelar y Esc. false si se canceló
  async function porPagina(titulo, total, paso) {
    const r = await tarea({titulo, total, unidad: 'Página', cancelar: () => { abortar = true; }, paso: async q => { if (cambiado()) throw aviso(CAMBIO); await paso(q); }});
    if (r.error) throw r.error.userMsg || r.error.completo ? r.error : aviso('No se pudo crear el documento de Word: ' + (r.error.message || 'error desconocido') + '.');
    return !(r.cancelado || abortar);
  }

  const convertir = async () => {
    abortar = false;
    const idx = extPaginas(n, 'wd'); if (typeof idx === 'string') return idx;
    if (!await aplicarTodo()) return false;
    doc0 = pdf; bytes0 = bytes;
    const modo = document.querySelector('input[name=wd-m]:checked').value;
    const modelos = await cvLeerPaginas(doc0, idx, 'Leyendo el texto', {todo: true});
    if (!modelos) return false;
    if (cambiado()) return CAMBIO;
    if (modelos.reduce((s, p) => s + p.frags.reduce((a, f) => a + f.t.length, 0), 0) < 8) {
      $('wd-opt').querySelector('#wd-ocr')?.remove();
      $('wd-opt').insertAdjacentHTML('beforeend', '<p class="note" id="wd-ocr">Estas páginas no tienen texto (parece un escaneo). Reconócelo primero y vuelve a «PDF a Word».</p>');
      for (const f of $('wd-opt').querySelectorAll('fieldset')) f.hidden = true;
      return {verbo: 'Reconocer texto (OCR)', ok: async () => { setTimeout(ocrAbrir, 50); }, info: 'No se ha guardado nada.'};
    }
    await cargarScriptUnaVez('lib/jszip.min.js', () => typeof JSZip !== 'undefined');
    const imagenes = [], fondos = [];
    let sinImagen = 0;
    if (modo === 'editable') {
      const sacadas = await cvImagenes(doc0, bytes0, idx, modelos, () => abortar);      // pone a cada recuadro de imagen su archivo, si casan
      if (sacadas === null) return false;
      for (const m of modelos) {
        const conTexto = m.frags.length > 0, entera = r => (r.x1 - r.x0) * (r.y1 - r.y0) > m.w * m.h * .85;
        const fondoPag = conTexto && m.imgs.some(entera), mias = sacadas.filter(i => i.pag === m.n), usadas = new Set();
        for (const r of m.imgs) {                        // una entrada por cada vez que se dibuja (la misma imagen puede salir dos veces)
          const im = r.archivo && mias.find(i => i.nombre === r.archivo); if (!im) continue;
          usadas.add(im);
          if (!(conTexto && entera(r))) imagenes.push({pag: m.n, ext: im.ext, data: im.data, x0: r.x0, y0: r.y0, rot: r.rot || 0});
        }
        for (const im of mias) if (!usadas.has(im) && !fondoPag) {
          try { const b = await createImageBitmap(new Blob([im.data])); imagenes.push({pag: m.n, ext: im.ext, data: im.data, x0: null, w: b.width * 72 / 150, h: b.height * 72 / 150}); b.close(); sinImagen++; } catch {}
        }
      }
    }
    const pags = WN.preparar(modelos);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently: modo === 'editable'});
    let dd = null;
    try {
      if (modo === 'editable') {
        if (!await porPagina('Copiando los colores', idx.length, async q => {
          const pg = await doc0.getPage(idx[q] + 1), vp = pg.getViewport({scale: 1});
          if (vp.width * vp.height > 4e6) return;
          cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
          await pg.render({canvasContext: ctx, viewport: vp, background: '#fff', intent: 'print', annotationMode: pdfjsLib.AnnotationMode.DISABLE}).promise;
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          for (const f of pags[q].frags) if (!f.anot) f.c = wdColor(d, cv.width, cv.height, f);
          pg.cleanup();
        })) return false;
      } else {
        const t = await tarea({titulo: 'Quitando el texto de las páginas', total: 1, unidad: 'Paso', paso: async () => { dd = await extSinTexto(idx); }});
        if (t.error) throw t.error; if (t.cancelado) return false;
        if (!await porPagina('Dibujando los fondos', idx.length, async q => {
          fondos[q] = null; if (pags[q].fondo) return;
          const pg = await dd.getPage(q + 1), vp0 = pg.getViewport({scale: 1}), s = Math.min(WD_FONDO_PPP / 72, Math.sqrt(12e6 / (vp0.width * vp0.height))), vp = pg.getViewport({scale: s});
          cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
          await pg.render({canvasContext: ctx, viewport: vp, background: '#fff', intent: 'print'}).promise; pg.cleanup();
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          let blanca = true; for (let i = 0; i < d.length && blanca; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) blanca = false;
          if (!blanca) fondos[q] = {data: await cvLienzoJpeg(cv, .85), ext: 'jpg'};
        })) return false;
      }
    } finally { cv.width = cv.height = 0; if (dd) dd.destroy().catch(() => {}); }
    let res;
    if (!await porPagina('Escribiendo el documento', 1, async () => { res = modo === 'editable' ? await WN.editable(JSZip, pags, imagenes) : await WN.igual(JSZip, pags, fondos); })) return false;
    const mal = await cvValida(res.bytes, null); if (mal) throw aviso('No se guardó: el documento no pasó la comprobación interna (' + mal + ').');
    if (cambiado()) return CAMBIO;
    hecho = res;

    const avisos = WN.avisos(pags, res.an, modo);
    const falta = WN.falta(pags, res.texto);
    if (falta.length) avisos.unshift(`Ojo: en la página ${falta.map(f => f.pag).slice(0, 8).join(', ')} el texto del Word no coincide letra por letra con el del PDF. Compárala antes de usarlo.`);
    if (res.guiones) avisos.push(`${res.guiones === 1 ? '1 palabra partida' : res.guiones + ' palabras partidas'} con guion al final de línea se ha${res.guiones === 1 ? '' : 'n'} unido.`);
    if (sinImagen) avisos.push(`${sinImagen === 1 ? '1 imagen va' : sinImagen + ' imágenes van'} al final de su página (no se pudo saber su sitio).`);
    const tablas = res.an ? res.an.reduce((s, p) => s + p.bloques.filter(b => b.tipo === 'tabla').length, 0) : 0;
    $('wd-sum').textContent = `${idx.length === 1 ? '1 página' : idx.length + ' páginas'} · ${modo === 'editable' ? `${tablas === 1 ? '1 tabla' : tablas + ' tablas'} · ${imagenes.length === 1 ? '1 imagen' : imagenes.length + ' imágenes'} · ` : ''}${fmtBytes(res.bytes.length)}. Antes de guardar, mira lo que puede cambiar:`;
    $('wd-avisos').innerHTML = avisos.map(a => `<li>${esc(a)}</li>`).join('');
    $('wd-opt').hidden = true; $('wd-res').hidden = false;
    $('wd-vol').onclick = () => { hecho = null; $('wd-res').hidden = true; $('wd-opt').hidden = false; $('tok').textContent = 'Convertir'; dtOk = convertir; $('wd-opt').querySelector('input[name=wd-m]:checked').focus(); };
    setTimeout(() => $('tok').focus());
    return {verbo: 'Guardar .docx', ok: guardar, info: 'Todavía no se ha guardado nada.'};
  };

  dialogo({titulo: 'PDF a Word (beta)', verbo: 'Convertir', ancho: 540, cancelar: () => { abortar = true; hecho = null; }, cuerpo, ok: convertir});
  $('tbody').querySelector('input[type=radio]:checked')?.focus();
}
