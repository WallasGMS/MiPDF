'use strict';
// Word, Excel y HTML a PDF (T10): elegir archivos, opciones y guardar. Se carga la primera vez que se usa (oficinaCargar en app.js) y comparte su ámbito:
// dialogo, campos, tarea, nuevo, confirmarCambios, toast, esc, aviso, api… La conversión la hace el proceso principal (office-main.js), sin red.

const ofTipo = n => /\.docx$/i.test(n) ? 'docx' : /\.xlsx$/i.test(n) ? 'xlsx' : /\.html?$/i.test(n) ? 'html' : null;
const ofPdf = n => String(n).replace(/\.[^.]+$/, '') + '.pdf';
// .doc/.xls antiguos o con contraseña son contenedores OLE (D0 CF 11 E0), no zip
function ofProblema(f) {
  if (/\.doc$/i.test(f.name)) return 'es un Word antiguo: ábrelo en Word y guárdalo como .docx primero';
  if (/\.xls$/i.test(f.name)) return 'es un Excel antiguo: ábrelo en Excel y guárdalo como .xlsx primero';
  if (ofTipo(f.name) !== 'html' && f.data[0] === 0xD0) return 'tiene contraseña: ábrelo, quítale la contraseña y guárdalo de nuevo';
  return null;
}

async function oficinaDialogo() {
  const r = await api.openFiles({filtro: 'convertibles', multi: true}); if (!r) return;
  const malos = [...r.errors], archivos = [];
  for (const f of r.files) { const p = ofProblema(f); if (p) malos.push(`«${f.name}» ${p}.`); else archivos.push({...f, tipo: ofTipo(f.name), hojas: null}); }
  // hojas de cada libro (se leen en la misma ventana aislada que convierte)
  const porLeer = archivos.filter(f => f.tipo === 'xlsx');
  const lee = await tarea({titulo: 'Leyendo las hojas', total: porLeer.length, unidad: 'Archivo', cancelar: () => api.officeCancel(), paso: async (i, ctl) => {
    const f = porLeer[i], h = await api.officePdf({tipo: 'xlsx', data: f.data, opciones: {soloHojas: true}});
    if (h.hojas) f.hojas = h.hojas; else if (!ctl.parado()) { malos.push(`«${f.name}»: ${h.error || 'no se pudo leer'}`); archivos.splice(archivos.indexOf(f), 1); }
  }});
  if (lee.cancelado) return;
  if (lee.error) return toast('No se pudieron leer las hojas. Inténtalo otra vez.');
  if (!archivos.length) return toast(malos[0] || 'No se pudo leer ese archivo.');
  const doc0 = pdf, bytes0 = bytes, varios = archivos.length > 1;
  let parar = false, hechos = [];
  ocrAbierto = true;                                        // mientras tanto, abrir otro PDF queda en cola (como en las demás conversiones)
  DT.addEventListener('close', () => { ocrAbierto = false; const f = ocrCola; ocrCola = null; hechos = []; if (f) setTimeout(f, 0); }, {once: true});
  const libros = archivos.filter(f => f.tipo === 'xlsx');

  const cuerpo = box => {
    campos(box, `<div id="of-opt">
      <ul class="of-lista">${archivos.map(f => `<li>${esc(f.name)}</li>`).join('')}</ul>
      ${malos.length ? `<p class="note" role="alert">No se van a convertir: ${malos.map(esc).join(' ')}</p>` : ''}
      ${libros.map((f, i) => `<fieldset class="fs of-hojas"><legend>Hojas de «${esc(f.name)}»</legend>${f.hojas.map((h, j) => `<label class="rad"><input type="checkbox" data-l="${i}" value="${j}"${h.oculta ? '' : ' checked'}>${esc(h.nombre)}${h.oculta ? ' (oculta)' : ''}</label>`).join('')}</fieldset>`).join('')}
      ${libros.length ? `<label class="rad"><input type="checkbox" id="of-fit" checked>Ajustar cada hoja al ancho de la página</label>
      <div class="of-fila"><label>Orientación <select id="of-ori"><option value="auto">Automática</option><option value="vertical">Vertical</option><option value="horizontal">Horizontal</option></select></label>
      <label>Papel <select id="of-pap"><option value="A4">A4</option><option value="Letter">Carta</option></select></label></div>` : ''}
      ${archivos.some(f => f.tipo === 'html') ? '<p class="note">Las páginas web se convierten sin Internet y con JavaScript desactivado: no se carga nada de la red y solo se leen las imágenes, estilos y fuentes de la carpeta del archivo.</p>' : ''}
      ${archivos.some(f => f.tipo === 'docx') ? '<p class="note">Los diseños complejos (cuadros flotantes, formas, columnas) pueden cambiar respecto a Word. Revisa el resultado.</p>' : ''}
      ${varios ? '<p class="note">Se creará un PDF por cada archivo, en la carpeta que elijas.</p>' : ''}</div>
      <div id="of-res" hidden><div id="of-sum" aria-live="polite"></div></div>`);
  };

  const opciones = f => f.tipo !== 'xlsx' ? {} : {
    hojas: [...document.querySelectorAll(`#of-opt input[data-l="${libros.indexOf(f)}"]:checked`)].map(x => +x.value),
    ajustar: $('of-fit').checked, orientacion: $('of-ori').value, papel: $('of-pap').value
  };

  const guardar = async () => {
    if (pdf !== doc0 || bytes !== bytes0) return 'El documento cambió mientras tanto. Cierra este diálogo y vuelve a empezar.';
    if (hechos.length === 1 && !varios) {                   // un archivo: se abre como documento nuevo sin ruta
      const h = hechos[0];
      if (!await confirmarCambios()) return false;
      await enTurno(async () => {
        const prev = {soloLectura, claveLect}; soloLectura = ''; claveLect = undefined;
        try { await nuevo(h.pdf.slice(), ofPdf(h.name)); } catch (e) { ({soloLectura, claveLect} = prev); throw e; }
        cif = null; cifSucio = false; rutaAbierta = null;
        await api.setPath(null); savedBytes = null; titulo(); pintarSel(); pintarAviso();
        toast('PDF creado. Guárdalo con Ctrl+S');
      });
      return;
    }
    const ini = await api.saveGenIni(hechos.length, {tipo: 'propio', base: hechos[0].name, ext: 'pdf'});
    if (ini.error) return ini.error; if (!ini.ok) return false;
    let n = 0;
    try {
      for (const h of hechos) { const g = await api.saveGenLote([{tipo: 'propio', base: h.name, ext: 'pdf', data: h.pdf}]); if (g.error) return (n ? `Se guardaron ${n}. ` : '') + g.error; n += g.n; }
    } finally { api.saveGenFin().catch(() => {}); }
    toast(n === 1 ? 'Se guardó 1 PDF' : `Se guardaron ${n} PDF`);
  };

  const convertir = async () => {
    for (const f of libros) if (!document.querySelector(`#of-opt input[data-l="${libros.indexOf(f)}"]:checked`)) return `Elige al menos una hoja de «${f.name}».`;
    parar = false; hechos = []; const fallos = [];
    const t = await tarea({titulo: 'Convirtiendo a PDF', total: archivos.length, unidad: 'Archivo', cancelar: () => api.officeCancel(), paso: async i => {
      const f = archivos[i];
      const s = await api.officePdf(f.tipo === 'html' ? {tipo: 'html', id: f.id} : {tipo: f.tipo, data: f.data, opciones: opciones(f)});
      if (s.cancelado) { parar = true; return; }
      if (s.error) fallos.push({name: f.name, error: s.error}); else hechos.push({name: f.name, pdf: s.pdf, paginas: s.paginas, avisos: s.avisos});
    }});
    if (t.cancelado || parar) { hechos = []; return 'Conversión cancelada. No se guardó nada.'; }
    if (t.error) { hechos = []; return 'No se pudo convertir. Inténtalo otra vez.'; }
    if (!hechos.length) return fallos.map(x => varios ? `«${x.name}»: ${x.error}` : x.error).join(' ');
    $('of-sum').innerHTML = hechos.map(h => `<p><b>${esc(ofPdf(h.name))}</b> · ${h.paginas === 1 ? '1 página' : h.paginas + ' páginas'}</p>${h.avisos.length ? `<ul class="of-avisos">${h.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}`).join('')
      + fallos.map(x => `<p class="note">No se convirtió «${esc(x.name)}»: ${esc(x.error)}</p>`).join('');
    $('of-opt').hidden = true; $('of-res').hidden = false; setTimeout(() => $('tok').focus());
    return {verbo: varios ? 'Guardar PDF' : 'Abrir PDF', ok: guardar, info: varios ? 'Listo. Guarda los PDF en una carpeta.' : 'Listo. Ábrelo para revisarlo y guardarlo.'};
  };

  dialogo({titulo: 'Word, Excel o HTML a PDF', verbo: 'Convertir', ancho: 520, cancelar: () => { parar = true; api.officeCancel(); }, cuerpo, ok: convertir});
  (document.querySelector('#of-opt input') || $('tok')).focus();   // primer campo; sin campos, «Convertir» (Intro convierte, Esc cancela)
}
