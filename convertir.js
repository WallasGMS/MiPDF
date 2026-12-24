'use strict';
// PDF a Markdown / texto y PDF a PowerPoint (T9). Se carga la primera vez que se usa (convertirCargar en app.js), junto con extraer-ui.js, tablas.js y texto-md.js.
// Comparte el ámbito global con app.js: dialogo, tarea, pdf, bytes, curPage, soloLectura, cif, toast, esc, aviso, aplicarTodo, extHtmlPaginas, extPaginas…
// Todo es local: el texto sale de pdf.js (sin IA ni red) y el .pptx se escribe a mano con JSZip (lib/jszip.min.js, se carga solo para PowerPoint).

const CV_PPP = 200;                                         // resolución de la imagen de cada diapositiva
const cvEnc = new TextEncoder();
const CV_NO_COPIAR = 'Este PDF no permite copiar su contenido, así que no se puede convertir.';
// ¿El PDF prohíbe copiar? Con qpdf lo dice cif.info; sin qpdf (soloLectura o abierto con contraseña) se pregunta a pdf.js (bit «copiar» del cifrado).
async function cvPermiso() {
  if (cif && cif.info) return cif.info.copiar === false ? CV_NO_COPIAR : '';
  if (soloLectura || claveLect !== undefined) { try { const pm = await pdf.getPermissions(); if (pm && !pm.includes(pdfjsLib.PermissionFlag.COPY)) return CV_NO_COPIAR; } catch {} }
  return '';
}
const cvProtegido = () => !!(cif || soloLectura || claveLect !== undefined);
const CV_ROTAS = ' ⚠ Hay letras que el PDF no permite leer (salen como «\ufffd»): compáralas con el original.';
const cvAvisoProt = ext => cvProtegido() ? ` El .${ext} no lleva contraseña ni restricciones, aunque el PDF las tenga.` : '';
const cvF = (z, n, d, o = {}) => z.file(n, d, {createFolders: false, ...o});
const cvPausa = () => new Promise(r => setTimeout(r));

// Lee las páginas elegidas -> [{n, w, h, frags, segs, imgs, enlaces}] (con tarea: barra «Página X de N», Cancelar y Esc). null si se canceló.
async function cvLeerPaginas(doc, idx, titulo, op = {}) {
  const out = []; let fallo = null;
  const r = await tarea({titulo, total: idx.length, unidad: 'Página', paso: async q => {
    if (pdf !== doc) throw aviso('El documento cambió mientras tanto. Vuelve a empezar.');
    const p = await doc.getPage(idx[q] + 1);
    try { const m = await MDX.modelo(p, pdfjsLib, op); m.n = idx[q] + 1; out.push(m); } finally { p.cleanup(); }
  }});
  if (r.error) fallo = r.error;
  if (fallo) throw fallo.userMsg || fallo.completo ? fallo : aviso('No se pudo leer el texto del PDF: ' + (fallo.message || 'error desconocido') + '.');
  return r.cancelado ? null : out;
}
const cvPalabras = txt => (txt.match(/\p{L}[\p{L}\p{N}'’-]*/gu) || []).length;
async function cvCopiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch { const t = document.createElement('textarea'); t.value = texto; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok; }
}
// Guardado en el proceso principal (T0): el nombre lo genera main. Devuelve {n, name} | {error} | {n: 0} si se canceló.
async function cvGuardar(items, muestra) {
  const ini = await api.saveGenIni(items.length, muestra);
  if (ini.error) return ini; if (!ini.ok) return {n: 0};
  try { const r = await api.saveGenLote(items); return r; } finally { api.saveGenFin().catch(() => {}); }
}

// ---------- 1. PDF a Markdown / texto ----------
async function convertirTextoDialogo() {
  if (!pdf) return;
  const mp = await cvPermiso(); if (mp) return toast(mp);
  const n = pdf.numPages; let doc0 = pdf, bytes0 = bytes, abortar = false, resultado = null; extFijar();
  const cuerpo = box => {
    campos(box, `<div id="cv-opt">${extHtmlPaginas(n, 'cv')}
      <fieldset class="fs"><legend>Resultado</legend>
        <label class="rad"><input type="radio" name="cv-f" id="cv-f-md" value="md" checked>Markdown (.md): títulos, listas, tablas y enlaces</label>
        <label class="rad"><input type="radio" name="cv-f" value="txt">Texto sencillo (.txt)</label>
      </fieldset>
      <fieldset class="fs"><legend>Opciones</legend>
        <label class="rad"><input type="checkbox" id="cv-enc" checked>Quitar encabezados y pies que se repiten</label>
        <label class="rad"><input type="checkbox" id="cv-tab" checked>Reconocer tablas</label>
        <label class="rad"><input type="checkbox" id="cv-lnk" checked>Conservar los enlaces (solo Markdown)</label>
        <label class="rad"><input type="checkbox" id="cv-sep">Marcar el cambio de página con una línea</label>
        <label class="rad"><input type="checkbox" id="cv-img">Guardar las imágenes en una carpeta «imagenes» (solo Markdown)</label>
      </fieldset>
      <p class="note">Se hace sin inteligencia artificial: los títulos se deducen del tamaño de la letra y las columnas, listas y tablas por su posición. Revisa el resultado antes de guardarlo.</p></div>
      <div id="cv-res" hidden><p class="note" id="cv-sum" aria-live="polite"></p>
        <textarea id="cv-pre" readonly rows="14" spellcheck="false" aria-label="Vista previa del resultado" style="width:100%;font:12px/1.45 Consolas,monospace;resize:vertical"></textarea>
        <div class="acts"><button type="button" class="btn" id="cv-cop">Copiar todo</button><button type="button" class="btn" id="cv-vol">Cambiar opciones</button></div></div>`);
    extRango('cv');
    box.querySelectorAll('input[name=cv-f]').forEach(r => { r.onchange = () => { const md = box.querySelector('input[name=cv-f]:checked').value === 'md'; $('cv-lnk').disabled = !md; $('cv-img').disabled = !md; }; });
  };
  const guardar = async () => {
    if (!resultado) return 'No hay nada que guardar.';
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto; cierra este diálogo y vuelve a abrirlo.';
    const R = resultado, md = R.formato === 'md';
    let texto = R.texto;
    if (md && R.imagenes.length) {
      // primero las imágenes (carpeta imagenes/); con los nombres que dio el proceso principal se escribe el .md
      const ini = await api.saveGenIni(R.imagenes.length + 1, {sufijo: 'texto', ext: 'md'});
      if (ini.error) return ini.error; if (!ini.ok) return false;
      try {
        let lote = [], tam = 0; const nombres = [];
        const vacia = async () => { if (!lote.length) return null; const r = await api.saveGenLote(lote); lote = []; tam = 0; if (r.error) return r.error; nombres.push(...r.nombres); return null; };
        for (const im of R.imagenes) { lote.push({tipo: 'imagen', pagina: im.pag, n: im.n, ext: im.ext, data: im.data, sub: 'imagenes'}); tam += im.data.length; if (tam > 24e6 || lote.length >= 40) { const e = await vacia(); if (e) return e; } }
        const e = await vacia(); if (e) return e;
        nombres.forEach((nm, k) => { const im = R.imagenes[k]; if (nm !== im.nombre) texto = texto.split('(' + MDX.destino('imagenes/' + im.nombre) + ')').join('(' + MDX.destino('imagenes/' + nm) + ')'); });
        const r = await api.saveGenLote([{sufijo: 'texto', ext: 'md', data: cvEnc.encode(texto)}]); if (r.error) return r.error;
        toast(`Guardado «${r.name}» y ${nombres.length === 1 ? '1 imagen' : nombres.length + ' imágenes'}.` + cvAvisoProt('md'));
      } finally { api.saveGenFin().catch(() => {}); }
      return;
    }
    const r = await cvGuardar([{sufijo: 'texto', ext: md ? 'md' : 'txt', data: cvEnc.encode(texto)}], {sufijo: 'texto', ext: md ? 'md' : 'txt'});
    if (r.error) return r.error; if (!r.n) return false;
    toast(`Guardado «${r.name}».` + cvAvisoProt(md ? 'md' : 'txt'));
  };
  const convertir = async () => {
    abortar = false;
    const idx = extPaginas(n, 'cv'); if (typeof idx === 'string') return idx;
    if (!await aplicarTodo()) return false;
    doc0 = pdf; bytes0 = bytes;
    const formato = document.querySelector('input[name=cv-f]:checked').value, md = formato === 'md';
    const o = {encabezados: $('cv-enc').checked, tablas: $('cv-tab').checked, enlaces: md && $('cv-lnk').checked, separarPaginas: $('cv-sep').checked};
    const conImg = md && $('cv-img').checked;
    const pags = await cvLeerPaginas(doc0, idx, 'Leyendo el texto', {});
    if (!pags) return false;
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto. Vuelve a empezar.';
    const total = pags.reduce((s, p) => s + p.frags.reduce((a, f) => a + f.t.length, 0), 0);
    if (total < 8) return 'Estas páginas no tienen texto (parece un escaneo). Reconócelo primero con el OCR (Ctrl+K → «OCR») y vuelve a intentarlo.';
    const imagenes = [];
    if (conImg) {
      const r = await cvImagenes(doc0, bytes0, idx, pags, () => abortar);
      if (r === null) return false; imagenes.push(...r);
    } else for (const p of pags) p.imgs = [];
    const an = MDX.analizar(pags, o);
    for (const p of an) {                                // las imágenes que no se pudieron colocar por su sitio van al final de su página
      const hay = new Set(p.bloques.filter(b => b.tipo === 'img').map(b => b.archivo));
      for (const im of imagenes) if (im.paginas.includes(p.n) && !hay.has(im.nombre)) p.bloques.push({tipo: 'img', archivo: im.nombre});
    }
    const texto = md ? MDX.aMarkdown(an, {carpetaImg: 'imagenes', separarPaginas: o.separarPaginas, altImagen: 'Imagen'}) : MDX.aTexto(an, {separarPaginas: o.separarPaginas});
    resultado = {formato, texto, imagenes};
    const nb = k => an.reduce((s, p) => s + p.bloques.filter(b => b.tipo === k).length, 0);
    const guiones = an.unidas.length;
    $('cv-sum').textContent = (guiones ? `${guiones === 1 ? '1 palabra unida' : guiones + ' palabras unidas'} al quitar el guion de fin de línea. ` : '') + `${idx.length === 1 ? '1 página' : idx.length + ' páginas'} · ${cvPalabras(texto).toLocaleString('es')} palabras · ${nb('h')} títulos · ${nb('li')} elementos de lista · ${nb('tabla')} tablas${conImg ? ' · ' + (imagenes.length === 1 ? '1 imagen' : imagenes.length + ' imágenes') : ''}` + (texto.includes('\ufffd') ? '.' + CV_ROTAS : '');
    $('cv-pre').value = texto.length > 12000 ? texto.slice(0, 12000) + '\n\n… (la vista previa muestra el principio; el archivo lleva todo)' : texto;
    $('cv-opt').hidden = true; $('cv-res').hidden = false;
    $('cv-cop').onclick = async () => { toast(await cvCopiar(resultado.texto) ? 'Texto copiado' : 'No se pudo copiar. Guarda el archivo.'); };
    $('cv-vol').onclick = () => { $('cv-res').hidden = true; $('cv-opt').hidden = false; resultado = null; $('tok').textContent = 'Convertir'; dtOk = convertir; $('cv-f-md').focus(); };
    $('cv-cop').focus();
    return {verbo: 'Guardar', ok: guardar, info: 'Mira la vista previa. Guarda el archivo o cópialo.'};
  };
  dialogo({titulo: 'PDF a Markdown o texto', verbo: 'Convertir', ancho: 600, cancelar: () => { abortar = true; }, cuerpo, ok: convertir});
}


// Imágenes de las páginas elegidas (las mismas que «Extraer imágenes»: JPEG tal cual, el resto como PNG). Devuelve [{pag, n, ext, data, nombre}] o null si se canceló.
async function cvImagenes(doc, bytes0, idx, pags, cancelado) {
  const d = await leerPdf(bytes0, {updateMetadata: false});
  const r = await extBuscar(d, idx, cancelado);
  if (cancelado()) return null;
  const out = []; let dec = null;
  try {
    if (r.lista.length) {
      dec = await extDecodificador(d, r.lista);
      for (const [k, it] of r.lista.entries()) {
        if (cancelado()) return null;
        let data, ext;
        if (it.jpeg) { data = new Uint8Array(it.stm.contents); ext = 'jpg'; }
        else { const cv = await extPixeles(dec, k, it); try { data = await pngDeLienzo(cv); } finally { cv.width = cv.height = 0; } ext = 'png'; }
        out.push({pag: it.pag, paginas: [it.pag, ...it.tambien], ref: it, n: it.n, ext, data, nombre: `pagina-${it.pag}-imagen-${it.n}.${ext}`});
        if (k % 3 === 2) await cvPausa();
      }
    }
  } finally { if (dec) dec.destroy().catch(() => {}); }
  // colocar cada imagen donde está en la página: sirve si la página tiene tantas imágenes dibujadas como imágenes sacadas
  for (const p of pags) {
    // en el orden en que ESTA página las dibuja, aunque la imagen ya saliera en una anterior (las plantillas no son imágenes para el modelo)
    const orden = (r.porPag.get(p.n) || []).map(it => out.find(o => o.ref === it)).filter(o => o && !o.ref.mascara), unicas = [...new Set(orden)];
    const ids = [...new Set(p.imgs.map(r2 => r2.id))];
    if (orden.length === p.imgs.length) p.imgs.forEach((r2, q) => { r2.archivo = orden[q].nombre; });
    else if (unicas.length === ids.length) p.imgs.forEach(r2 => { r2.archivo = unicas[ids.indexOf(r2.id)].nombre; });
    else p.imgs = [];
  }
  return out;
}

// ---------- 2. PDF a PowerPoint ----------
const cvX = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CV_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const CV_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const cvEmu = pt => Math.round(pt * 12700);
const CV_GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const CV_TEMA = nombre => `${CV_XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${nombre}"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
const CV_CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const cvRels = lista => `${CV_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lista.map(([id, tipo, dest]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tipo}" Target="${dest}"/>`).join('')}</Relationships>`;

// Una diapositiva: img = nombre del archivo de imagen de fondo; cajas = XML ya hecho de los cuadros de texto y tablas
function cvDiapositiva(w, h, cajas, nombre, r) {
  const pic = `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Página" descr="${cvX(nombre)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${r.x}" y="${r.y}"/><a:ext cx="${r.cx}" cy="${r.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  return `${CV_XML}<p:sld ${CV_NS}><p:cSld><p:spTree>${CV_GRP}${pic}${cajas}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}
function cvNotas(texto) {
  const parrafos = (texto || '').split(/\n{2,}/).map(t => t.trim()).filter(Boolean);
  const cuerpo = parrafos.length ? parrafos.map(t => `<a:p><a:r><a:rPr lang="es-ES" dirty="0"/><a:t>${cvX(t.replace(/\s*\n\s*/g, ' '))}</a:t></a:r></a:p>`).join('') : '<a:p><a:endParaRPr lang="es-ES"/></a:p>';
  return `${CV_XML}<p:notes ${CV_NS}><p:cSld><p:spTree>${CV_GRP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Imagen de diapositiva"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notas"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${cuerpo}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}
function cvPatron(w, h, fondos, notas, titulo) {
  // fondos[i] = {nombre, data, jpg}, notas[i] = texto
  const n = fondos.length, z = new JSZip();
  const tipos = [`<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`, `<Default Extension="xml" ContentType="application/xml"/>`, `<Default Extension="jpeg" ContentType="image/jpeg"/>`, `<Default Extension="png" ContentType="image/png"/>`];
  const ov = (parte, t) => `<Override PartName="${parte}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`;
  const sub = [ov('/ppt/presentation.xml', 'presentationml.presentation.main'), ov('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'), ov('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'),
    ov('/ppt/theme/theme1.xml', 'theme'), ov('/ppt/theme/theme2.xml', 'theme'), ov('/ppt/notesMasters/notesMaster1.xml', 'presentationml.notesMaster'), ov('/ppt/presProps.xml', 'presentationml.presProps'),
    ov('/ppt/viewProps.xml', 'presentationml.viewProps'), ov('/ppt/tableStyles.xml', 'presentationml.tableStyles'),
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`, ov('/docProps/app.xml', 'extended-properties')];
  for (let k = 1; k <= n; k++) sub.push(ov(`/ppt/slides/slide${k}.xml`, 'presentationml.slide'), ov(`/ppt/notesSlides/notesSlide${k}.xml`, 'presentationml.notesSlide'));
  cvF(z, '[Content_Types].xml', `${CV_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${tipos.join('')}${sub.join('')}</Types>`);
  cvF(z, '_rels/.rels', `${CV_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  cvF(z, 'docProps/core.xml', `${CV_XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${cvX(titulo)}</dc:title><dc:creator>Mi PDF</dc:creator><cp:lastModifiedBy>Mi PDF</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified></cp:coreProperties>`);
  cvF(z, 'docProps/app.xml', `${CV_XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mi PDF</Application><Slides>${n}</Slides><Notes>${n}</Notes></Properties>`);
  const rp = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'presProps', 'presProps.xml'], ['rId4', 'viewProps', 'viewProps.xml'], ['rId5', 'theme', 'theme/theme1.xml'], ['rId6', 'tableStyles', 'tableStyles.xml']];
  for (let k = 1; k <= n; k++) rp.push([`rId${6 + k}`, 'slide', `slides/slide${k}.xml`]);
  cvF(z, 'ppt/_rels/presentation.xml.rels', cvRels(rp));
  cvF(z, 'ppt/presentation.xml', `${CV_XML}<p:presentation ${CV_NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${Array.from({length: n}, (_, k) => `<p:sldId id="${256 + k}" r:id="rId${7 + k}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${w}" cy="${h}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  cvF(z, 'ppt/presProps.xml', `${CV_XML}<p:presentationPr ${CV_NS}/>`);
  cvF(z, 'ppt/viewProps.xml', `${CV_XML}<p:viewPr ${CV_NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr><p:guideLst/></p:cSldViewPr></p:slideViewPr><p:notesTextViewPr><p:cViewPr><p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:notesTextViewPr><p:gridSpacing cx="72008" cy="72008"/></p:viewPr>`);
  cvF(z, 'ppt/tableStyles.xml', `${CV_XML}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);
  cvF(z, 'ppt/theme/theme1.xml', CV_TEMA('Mi PDF')); cvF(z, 'ppt/theme/theme2.xml', CV_TEMA('Notas'));
  cvF(z, 'ppt/slideMasters/slideMaster1.xml', `${CV_XML}<p:sldMaster ${CV_NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${CV_GRP}</p:spTree></p:cSld>${CV_CLRMAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`);
  cvF(z, 'ppt/slideMasters/_rels/slideMaster1.xml.rels', cvRels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  cvF(z, 'ppt/slideLayouts/slideLayout1.xml', `${CV_XML}<p:sldLayout ${CV_NS} type="blank" preserve="1"><p:cSld name="En blanco"><p:spTree>${CV_GRP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  cvF(z, 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', cvRels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  cvF(z, 'ppt/notesMasters/notesMaster1.xml', `${CV_XML}<p:notesMaster ${CV_NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${CV_GRP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Imagen de diapositiva"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notas"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="es-ES"/><a:t>Notas</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>${CV_CLRMAP}<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`);
  cvF(z, 'ppt/notesMasters/_rels/notesMaster1.xml.rels', cvRels([['rId1', 'theme', '../theme/theme2.xml']]));
  return z;
}
// Tamaño de la diapositiva en EMU: PowerPoint admite de 1 a 56 pulgadas (72–4032 pt) por lado. Una página más alargada que 56:1 usa una diapositiva 56:1 y se encaja centrada.
function cvTamanoDiapo(w, h) {
  const MIN = 72, MAX = 4032;
  if (w / h > MAX / MIN) return [cvEmu(MAX), cvEmu(MIN)];
  if (h / w > MAX / MIN) return [cvEmu(MIN), cvEmu(MAX)];
  let k = 1; const may = Math.max(w, h), men = Math.min(w, h);
  if (may > MAX) k = MAX / may; if (men * k < MIN) k = MIN / men;
  return [cvEmu(Math.min(MAX, Math.max(MIN, w * k))), cvEmu(Math.min(MAX, Math.max(MIN, h * k)))];
}
// Comprobación interna del .pptx antes de guardarlo (equivale a tools/ooxml-check.js): zip con CRC, tipos de contenido, relaciones, XML bien formado, tamaño y diapositivas. '' = correcto.
async function cvValida(datos, nDiapos) {
  let z; try { z = await JSZip.loadAsync(datos, {checkCRC32: true}); } catch (e) { return 'zip ilegible'; }
  const nombres = Object.keys(z.files).filter(n => !z.files[n].dir), txt = {};
  if (nombres[0] !== '[Content_Types].xml') return 'falta [Content_Types].xml al principio';
  const dp = new DOMParser();
  for (const n of nombres) if (/\.(xml|rels)$/.test(n)) { txt[n] = await z.file(n).async('string'); if (dp.parseFromString(txt[n], 'application/xml').querySelector('parsererror')) return 'XML mal formado en ' + n; }
  const ct = txt['[Content_Types].xml'], defs = new Set([...ct.matchAll(/<Default\s+Extension="([^"]+)"/g)].map(m => m[1].toLowerCase())), ovr = new Set([...ct.matchAll(/<Override\s+PartName="([^"]+)"/g)].map(m => m[1]));
  for (const n of nombres) { if (n === '[Content_Types].xml') continue; const ext = n.endsWith('.rels') ? 'rels' : n.slice(n.lastIndexOf('.') + 1).toLowerCase(); if (!ovr.has('/' + n) && !defs.has(ext)) return 'sin tipo de contenido: ' + n; }
  for (const o of ovr) if (!nombres.includes(o.slice(1))) return 'tipo de una parte que no existe: ' + o;
  const resuelve = (dueno, t) => { if (t.startsWith('/')) return t.slice(1); const p = dueno.split('/').slice(0, -1); for (const x of t.split('/')) { if (x === '..') p.pop(); else if (x && x !== '.') p.push(x); } return p.join('/'); };
  const ids = {};
  for (const n of nombres.filter(x => x.endsWith('.rels'))) {
    const dueno = n === '_rels/.rels' ? '' : n.replace(/_rels\/([^/]+)\.rels$/, '$1').replace(/^([^/]+)$/, '$1'), base = n === '_rels/.rels' ? 'x' : n.replace(/_rels\/([^/]+)\.rels$/, '$1');
    const vistos = new Set(); ids[base] = {};
    for (const m of txt[n].matchAll(/<Relationship\s+([^>]*?)\/?>/g)) {
      const a = Object.fromEntries([...m[1].matchAll(/([A-Za-z]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
      if (vistos.has(a.Id)) return 'Id repetido en ' + n; vistos.add(a.Id);
      if (a.TargetMode === 'External') { if (!/\/hyperlink$/.test(a.Type || '') || !/^(https?|mailto):/i.test(a.Target || '')) return 'relación externa que no es un enlace web o de correo en ' + n; ids[base][a.Id] = a.Target; continue; }
      const dest = resuelve(base, a.Target); if (!nombres.includes(dest)) return n + ' apunta a algo que no existe: ' + a.Target;
      ids[base][a.Id] = dest;
    }
    void dueno;
  }
  for (const n of nombres.filter(x => /^(ppt|word)\/.*\.xml$/.test(x))) for (const m of txt[n].matchAll(/r:(?:id|embed)="([^"]+)"/g)) if (!(ids[n] && ids[n][m[1]])) return n + ' usa una relación que no existe';
  if (nDiapos === null) return '';                      // .docx: hasta aquí llega la comprobación común
  const pres = txt['ppt/presentation.xml'] || '', sz = /<p:sldSz\s+cx="(\d+)"\s+cy="(\d+)"/.exec(pres);
  if (!sz || +sz[1] < 914400 || +sz[2] < 914400 || +sz[1] > 51206400 || +sz[2] > 51206400) return 'tamaño de diapositiva fuera de 1–56 pulgadas';
  if ([...pres.matchAll(/<p:sldId\s/g)].length !== nDiapos) return 'número de diapositivas distinto';
  for (const n of nombres.filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x))) { const f = [...txt[n].matchAll(/<p:cNvPr\s+id="(\d+)"/g)].map(m => m[1]); if (new Set(f).size !== f.length) return 'ids de forma repetidos en ' + n; }
  return '';
}
async function cvEscribePptx(w, h, diapos, titulo) {
  // diapos[i] = {fondo: {data, ext}, cajas, notas}
  const z = cvPatron(w, h, diapos.map(d => d.fondo), diapos.map(d => d.notas), titulo);
  diapos.forEach((d, i) => {
    const k = i + 1, nombreImg = `image${k}.${d.fondo.ext}`;
    cvF(z, `ppt/media/${nombreImg}`, d.fondo.data, {compression: 'STORE'});
    cvF(z, `ppt/slides/slide${k}.xml`, cvDiapositiva(w, h, d.cajas, `Página ${d.pag} del PDF`, d.rect));
    cvF(z, `ppt/slides/_rels/slide${k}.xml.rels`, cvRels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/${nombreImg}`], ['rId3', 'notesSlide', `../notesSlides/notesSlide${k}.xml`]]));
    cvF(z, `ppt/notesSlides/notesSlide${k}.xml`, cvNotas(d.notas));
    cvF(z, `ppt/notesSlides/_rels/notesSlide${k}.xml.rels`, cvRels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${k}.xml`]]));
  });
  return z.generateAsync({type: 'uint8array', compression: 'DEFLATE', compressionOptions: {level: 6}, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}

// Texto editable (beta): un cuadro de texto por párrafo o título y una tabla de PowerPoint por tabla, en su sitio, encima del fondo sin texto.
let cvId = 10;
function cvCajaTexto(b, k, palabras, unidas) {
  const frs = b.frags, s = Math.max(6, Math.min(96, b.s || 11)), alto = Math.max(b.y1 - b.y0, s * 1.2) + s * .5, ancho = Math.max(b.x1 - b.x0, s) * 1.05 + 2;
  const xml = MDX.porLineas(frs).map(linea => {             // las líneas con textos separados conservan su salto
    const unido = MDX.unir(linea, false, palabras), runs = [];   // espacios, tabuladores y guiones como en Word
    if (unidas) unidas.push(...unido.unidas);
    for (const r of unido) { const u = runs[runs.length - 1], nb = r.b || b.tipo === 'h'; if (u && u.b === nb && u.i === r.i) u.t += r.t; else runs.push({...r, b: nb}); }
    return runs.map(r => `<a:r><a:rPr lang="es-ES" sz="${Math.round(s * 100)}" b="${r.b ? 1 : 0}" i="${r.i ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>${cvX(r.t)}</a:t></a:r>`).join('');
  }).join('<a:br/>');
  const id = ++cvId;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Texto ${k}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${cvEmu(b.x0)}" y="${cvEmu(b.y0)}"/><a:ext cx="${cvEmu(ancho)}" cy="${cvEmu(alto)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l"/>${xml}</a:p></p:txBody></p:sp>`;
}
function cvTabla(b, k) {
  const filas = b.filas, C = Math.max(...filas.map(f => f.length)), R = filas.length, ancho = Math.max(b.x1 - b.x0, 20), alto = Math.max(b.y1 - b.y0, R * 10);
  const w = ancho / C, h = alto / R, id = ++cvId;
  const celda = (t, span) => span === 0 ? '<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="es-ES"/></a:p></a:txBody><a:tcPr/></a:tc>'
    : `<a:tc${span > 1 ? ` gridSpan="${span}"` : ''}><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="es-ES" sz="1000" dirty="0"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${cvX(t || '')}</a:t></a:r></a:p></a:txBody><a:tcPr marL="45720" marR="45720" marT="22860" marB="22860"/></a:tc>`;
  const trs = filas.map((f, r) => `<a:tr h="${cvEmu(h)}">${Array.from({length: C}, (_, c) => celda(f[c], (b.spans && b.spans[r] && b.spans[r][c] !== undefined) ? b.spans[r][c] : 1)).join('')}</a:tr>`).join('');
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tabla ${k}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${cvEmu(b.x0)}" y="${cvEmu(b.y0)}"/><a:ext cx="${cvEmu(ancho)}" cy="${cvEmu(alto)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${Array.from({length: C}, () => `<a:gridCol w="${cvEmu(w)}"/>`).join('')}</a:tblGrid>${trs}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

async function cvLienzoJpeg(cv, calidad = .9) {
  // toDataURL es síncrono y tarda ~40 ms; toBlob espera siempre ~1 s por página en Electron, y con 50 páginas pasaba de los 30 s
  let url; try { url = cv.toDataURL('image/jpeg', calidad); } catch { url = ''; }
  const i = url.indexOf(','); if (i < 0 || url.length < 100) throw aviso('No se pudo preparar la imagen de una página (memoria insuficiente). Prueba con menos páginas.');
  const bin = atob(url.slice(i + 1)), u = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  return u;
}
async function convertirPptxDialogo() {
  if (!pdf) return;
  const mp = await cvPermiso(); if (mp) return toast(mp);
  const n = pdf.numPages; let doc0 = pdf, bytes0 = bytes, abortar = false; extFijar();
  dialogo({titulo: 'PDF a PowerPoint', verbo: 'Crear presentación', ancho: 540, cancelar: () => { abortar = true; },
    cuerpo: box => {
      campos(box, `<div id="pp-opt">${extHtmlPaginas(n, 'pp')}
        <fieldset class="fs"><legend>Modo</legend>
          <label class="rad"><input type="radio" name="pp-m" value="img" checked>Se ve idéntico: cada página es una imagen (recomendado)</label>
          <label class="rad"><input type="radio" name="pp-m" value="txt">Texto editable (beta): fondo sin texto y cuadros de texto que puedes cambiar</label>
        </fieldset>
        <label class="rad"><input type="checkbox" id="pp-not" checked>Poner el texto de cada página en las notas del orador</label>
        <p class="note" id="pp-nota">Cada diapositiva tiene el mismo tamaño que la página. En el modo editable los tipos de letra, los saltos de línea y algunos diseños pueden no quedar igual: revisa el resultado en PowerPoint.</p></div>`);
      extRango('pp');
    },
    ok: async () => {
      abortar = false;
      const idx = extPaginas(n, 'pp'); if (typeof idx === 'string') return idx;
      if (!await aplicarTodo()) return false;
      doc0 = pdf; bytes0 = bytes;
      const editable = document.querySelector('input[name=pp-m]:checked').value === 'txt', conNotas = $('pp-not').checked;
      await cargarScriptUnaVez('lib/jszip.min.js', () => typeof JSZip !== 'undefined');
      const palabras = new Set(), unidas = [];                // para los guiones de fin de línea del texto editable
      const diapos = []; let rotas = false; let dd = null, W = 0, H = 0;
      const cv = document.createElement('canvas');
      try {
        if (editable) { const t = await tarea({titulo: 'Quitando el texto de las páginas', total: 1, unidad: 'Paso', paso: async () => { dd = await extSinTexto(idx); }}); if (t.error) throw t.error; if (t.cancelado) return false; }
        const r = await tarea({titulo: 'Creando las diapositivas', total: idx.length, unidad: 'Página', cancelar: () => { abortar = true; }, paso: async q => {
          if (pdf !== doc0 || bytes !== bytes0) throw aviso('El documento cambió mientras tanto. Vuelve a empezar.');
          const i = idx[q], pg = await doc0.getPage(i + 1);
          try {
            const vp0 = pg.getViewport({scale: 1});
            if (q === 0) {
              [W, H] = cvTamanoDiapo(vp0.width, vp0.height);
            }
            // todas las diapositivas miden como la primera página; una página de otro tamaño se encaja centrada
            const SW = W / 12700, SH = H / 12700, k = Math.min(SW / vp0.width, SH / vp0.height), ox = (SW - vp0.width * k) / 2, oy = (SH - vp0.height * k) / 2;
            const rect = {x: cvEmu(ox), y: cvEmu(oy), cx: cvEmu(vp0.width * k), cy: cvEmu(vp0.height * k)};
            const fuente = editable ? await dd.getPage(q + 1) : pg;
            let s = CV_PPP / 72; const tope = 4600 / Math.max(vp0.width, vp0.height); if (s > tope) s = tope;
            if (vp0.width * vp0.height * s * s > 24e6) s = Math.sqrt(24e6 / (vp0.width * vp0.height));
            const vp = fuente.getViewport({scale: s}); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
            await fuente.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff'}).promise; if (editable) fuente.cleanup();
            const jpg = await cvLienzoJpeg(cv);
            let notas = '', cajas = '';
            if (conNotas || editable) {
              const m = await MDX.modelo(pg, pdfjsLib, {sinTrazos: !editable}); m.n = i + 1;
              rotas ||= m.frags.some(f => f.t.includes('\ufffd'));
              if (conNotas) notas = MDX.textoPagina(m);
              if (editable) {
                for (const w of MDX.palabrasDe([m])) palabras.add(w);
                const an = MDX.analizar([m], {encabezados: false, enlaces: false})[0];
                an.bloques.forEach((b, j) => { if (b.tipo === 'tabla') cajas += cvTabla({...b, x0: b.x0 * k + ox, y0: b.y0 * k + oy, x1: b.x1 * k + ox, y1: b.y1 * k + oy}, j + 1); else if (b.tipo !== 'img' && b.frags) cajas += cvCajaTexto({...b, x0: b.x0 * k + ox, y0: b.y0 * k + oy, x1: b.x1 * k + ox, y1: b.y1 * k + oy, s: b.s * k, frags: b.frags.map(f => ({...f, s: f.s * k, x0: f.x0 * k + ox, x1: f.x1 * k + ox}))}, j + 1, palabras, unidas); });
              }
            }
            diapos.push({pag: i + 1, fondo: {data: jpg, ext: 'jpeg'}, cajas, notas, rect});
          } finally { pg.cleanup(); }
        }});
        if (r.error) throw r.error.userMsg || r.error.completo ? r.error : aviso('No se pudo crear la presentación: ' + (r.error.message || 'error desconocido') + '.');
        if (r.cancelado || abortar) return false;
      } finally { cv.width = cv.height = 0; if (dd) dd.destroy().catch(() => {}); }
      const datos = await cvEscribePptx(W, H, diapos, (typeof name === 'string' ? name : 'documento').replace(/\.pdf$/i, ''));
      const mal = await cvValida(datos, diapos.length); if (mal) throw aviso('No se guardó: la presentación no pasó la comprobación interna (' + mal + ').');
      if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto. Vuelve a empezar.';
      const g = await cvGuardar([{sufijo: 'convertido', ext: 'pptx', data: datos}], {sufijo: 'convertido', ext: 'pptx'});
      if (g.error) return g.error; if (!g.n) return false;
      toast(`Presentación guardada «${g.name}» (${diapos.length === 1 ? '1 diapositiva' : diapos.length + ' diapositivas'}, ${fmtBytes(datos.length)}).` + (unidas.length ? ` ${unidas.length === 1 ? '1 palabra unida' : unidas.length + ' palabras unidas'} al quitar el guion de fin de línea.` : '') + (rotas ? CV_ROTAS : '') + cvAvisoProt('pptx'));
    }});
}
const cargarScriptUnaVez = async (src, listo) => { if (!listo()) await cargarScript(src); };
