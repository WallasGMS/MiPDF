'use strict';
// .xlsx -> tablas HTML listas para imprimir (T10). Corre en la ventana oculta, con cvoffice.js (cvPartes, cvCargar, cvEsc, cvFuentes) y cvoffice-fmt.js (XF).
// Los resultados de las fórmulas son los guardados en el archivo: no se recalcula nada. window.cvExcel(datos, {hojas, ajustar, orientacion, papel, soloHojas}).
(() => {
  const PAPEL = { A4: [595.28, 841.89], Letter: [612, 792] };
  const MAX_CELDAS = 80000, MAX_COMBINADAS = 200000, TEMA = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
  const acota = (v, a, b) => Math.min(b, Math.max(a, v));
  const colNum = s => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const rango = s => { const m = /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i.exec(String(s).replace(/^.*!/, '')); return m ? { c1: colNum(m[1]), f1: +m[2], c2: colNum(m[3] || m[1]), f2: +(m[4] || m[2]) } : null; };

  let paleta = [], region = {};
  function color(c) {
    if (!c) return null;
    let hex = c.argb ? String(c.argb).slice(-6) : c.theme !== undefined ? paleta[c.theme] : null;
    if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return null;
    const t = c.tint || 0;
    if (t) hex = [0, 2, 4].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(acota(t < 0 ? v * (1 + t) : v + (255 - v) * t, 0, 255)).toString(16).padStart(2, '0'); }).join('');
    return '#' + hex;
  }
  const BORDE = { thin: '1px solid', hair: '1px dotted', dotted: '1px dotted', dashed: '1px dashed', dashDot: '1px dashed', dashDotDot: '1px dotted', medium: '2px solid', mediumDashed: '2px dashed', mediumDashDot: '2px dashed', mediumDashDotDot: '2px dotted', slantDashDot: '2px dashed', thick: '3px solid', double: '3px double' };
  function fuente(f) {
    if (!f) return '';
    let s = '';
    if (f.name) { const n = String(f.name).replace(/["\\;{}<>]/g, ''); s += `font-family:"${n}", ${cvFuentes.instalada(n) ? 'sans-serif' : cvFuentes.reserva(n)};`; }
    if (f.size) s += `font-size:${acota(+f.size || 11, 1, 409)}pt;`;
    if (f.bold) s += 'font-weight:bold;';
    if (f.italic) s += 'font-style:italic;';
    const deco = [f.underline && f.underline !== 'none' && 'underline', f.strike && 'line-through'].filter(Boolean).join(' '); if (deco) s += `text-decoration:${deco};`;
    const c = color(f.color); if (c) s += `color:${c};`;
    return s;
  }
  // Formatos integrados de Excel que dependen de la región: ExcelJS los traduce a la forma de EE. UU. (el 14 sería «03-04-24» y el 22 perdería la hora).
  // Se usa la fecha corta del sistema (dd/mm/aaaa en español). 41–44 (contabilidad) ExcelJS no los conoce: se escriben en styles.xml antes de leerlo.
  let integrados = {};
  // 5–8 (moneda) y 42/44 llevan el símbolo de la región de quien creó el archivo; si no viene escrito no se sabe cuál era: se pone sin símbolo, nunca uno inventado.
  const CONTA = { 5: '#,##0_);(#,##0)', 6: '#,##0_);[Red](#,##0)', 7: '#,##0.00_);(#,##0.00)', 8: '#,##0.00_);[Red](#,##0.00)',
    41: '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)', 42: '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
    43: '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)', 44: '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)' };
  async function conContabilidad(datos) {
    const z = await JSZip.loadAsync(datos), f = z.file('xl/styles.xml'); if (!f) return datos;
    const original = await f.async('string');
    // un formato propio «mm-dd-yy» se escribe con guiones literales para que no se confunda con el integrado 14 (ExcelJS les da el mismo texto)
    let x = original.replace(/formatCode="mm-dd-yy"/gi, () => 'formatCode="mm&quot;-&quot;dd&quot;-&quot;yy"');
    const faltan = Object.keys(CONTA).filter(id => x.includes(`numFmtId="${id}"`) && !new RegExp(`<numFmt [^>]*numFmtId="${id}"`).test(x));
    if (!faltan.length && x === original) return datos;
    if (faltan.length) {
    const nuevos = faltan.map(id => `<numFmt numFmtId="${id}" formatCode="${cvEsc(CONTA[id])}"/>`).join('');
    // con funciones: en un texto de reemplazo «$&» (hay un $ en los formatos) significaría otra cosa
    x = /<numFmts[^>]*\/>/.test(x) ? x.replace(/<numFmts[^>]*\/>/, () => `<numFmts>${nuevos}</numFmts>`) : x.includes('</numFmts>') ? x.replace('</numFmts>', () => nuevos + '</numFmts>') : x.replace('<fonts', () => `<numFmts>${nuevos}</numFmts><fonts`);
    }
    z.file('xl/styles.xml', x);
    return z.generateAsync({ type: 'uint8array' });
  }
  // -> {html, num, texto, sinResultado}
  function contenido(cell, base1904) {
    let v = cell.value, sinResultado = false;
    if (v && typeof v === 'object' && !(v instanceof Date) && (v.formula !== undefined || v.sharedFormula !== undefined)) { sinResultado = v.result === undefined; v = v.result; }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (v.error) return { html: cvEsc(v.error), texto: true, centro: true, sinResultado };
      if (v.richText) return { html: v.richText.map(r => `<span style="${fuente(r.font)}">${cvEsc(r.text)}</span>`).join(''), texto: true, sinResultado };
      if (v.hyperlink !== undefined) v = typeof v.text === 'object' && v.text ? (v.text.richText || []).map(r => r.text).join('') : v.text;
    }
    if (v === null || v === undefined || v === '') return { html: '', sinResultado };
    const r = XF.formato(v, integrados[cell.numFmt] || cell.numFmt, { base1904, ...region });
    return { html: cvEsc(r.t), num: r.num, centro: r.centro, texto: !r.num, sinResultado };
  }

  // Zona con contenido: valores, y celdas con borde o relleno cercanas a ellos (un formato suelto en la fila 1.000.000 no cuenta).
  function zona(ws) {
    let f = 0, c = 0; const estiladas = [];
    ws.eachRow({ includeEmpty: false }, (row, rn) => row.eachCell({ includeEmpty: true }, (cell, cn) => {
      if (cell.value !== null && cell.value !== undefined && cell.value !== '') { f = Math.max(f, rn); c = Math.max(c, cn); }
      else if ((cell.fill && cell.fill.pattern && cell.fill.pattern !== 'none') || (cell.border && Object.keys(cell.border).length)) estiladas.push([rn, cn]);
    }));
    for (const [rn, cn] of estiladas) if (rn <= f + 200 && cn <= c + 50) { f = Math.max(f, rn); c = Math.max(c, cn); }
    for (const im of ws.getImages()) { const r = im.range, br = r.br || r.tl; f = Math.max(f, br.nativeRow + (r.br ? 1 : Math.ceil((r.ext && r.ext.height || 20) / 20))); c = Math.max(c, br.nativeCol + 1); }
    for (const m of ws.model.merges || []) { const r = rango(m); if (r && r.f1 <= f && r.c1 <= c) { f = Math.max(f, Math.min(r.f2, f + 200)); c = Math.max(c, Math.min(r.c2, c + 50)); } }
    return f && c ? { f1: 1, c1: 1, f2: f, c2: c } : null;
  }

  function tabla(ws, z, cols, titulos, base1904, cuenta) {
    const anchos = cols.map(c => c.px), filas = [];
    const combinadas = new Map(), tapadas = new Set();
    for (const m of ws.model.merges || []) {
      const r = rango(m); if (!r) continue;
      const dentro = cols.map(c => c.n).filter(n => n >= r.c1 && n <= r.c2); if (!dentro.length) continue;
      const fin = Math.min(r.f2, z.f2), ini = Math.max(r.f1, z.f1); if (ini > fin) continue;
      let visibles = 0; for (let f = ini; f <= fin; f++) if (!ws.getRow(f).hidden) visibles++;
      combinadas.set(ini + ':' + dentro[0], { cs: dentro.length, rs: visibles, maestro: [r.f1, r.c1] });
      for (let f = ini; f <= fin; f++) for (const n of dentro) if (f !== ini || n !== dentro[0]) tapadas.add(f + ':' + n);
    }
    const lineas = ws.pageSetup.showGridLines ? 'border:1px solid #d0d0d0;' : '';
    const vacia = (f, n) => !tapadas.has(f + ':' + n) && !combinadas.has(f + ':' + n) && !(ws.findCell(f, n) && ws.findCell(f, n).value !== null && ws.findCell(f, n).value !== undefined);
    const fila = f => {
      const row = ws.getRow(f); if (row.hidden) return '';
      const alto = (row.height || ws.properties.defaultRowHeight || 15);
      let h = `<tr data-f="${f}" style="height:${alto}pt">`;
      cols.forEach((col, i) => {
        const n = col.n, clave = f + ':' + n; if (tapadas.has(clave)) return;
        const comb = combinadas.get(clave), cell = comb ? ws.getCell(comb.maestro[0], comb.maestro[1]) : ws.getCell(f, n);
        const x = contenido(cell, base1904), al = cell.alignment || {}, b = cell.border || {};
        if (x.sinResultado) cuenta.sinResultado++;
        const hor = al.horizontal === 'center' || al.horizontal === 'centerContinuous' ? 'center' : al.horizontal === 'right' ? 'right' : al.horizontal === 'left' || al.horizontal === 'justify' || al.horizontal === 'fill' ? 'left' : x.centro ? 'center' : x.num ? 'right' : 'left';
        let st = lineas + fuente(cell.font) + `text-align:${hor}; vertical-align:${al.vertical === 'top' ? 'top' : al.vertical === 'middle' ? 'middle' : 'bottom'};`;
        if (al.indent) st += `padding-${hor === 'right' ? 'right' : 'left'}:${acota(al.indent, 0, 15) * 9 + 2}px;`;
        const fill = cell.fill; if (fill && fill.type === 'pattern' && fill.pattern && fill.pattern !== 'none') { const c = color(fill.fgColor) || color(fill.bgColor); if (c) st += `background:${c};`; }
        else if (fill && fill.type === 'gradient' && fill.stops && fill.stops.length) { const c = color(fill.stops[0].color); if (c) st += `background:${c};`; }
        for (const lado of ['top', 'left', 'bottom', 'right']) if (b[lado] && BORDE[b[lado].style]) st += `border-${lado}:${BORDE[b[lado].style]} ${color(b[lado].color) || '#000'};`;
        const ajusta = al.wrapText || al.horizontal === 'justify';
        const desborda = !ajusta && !comb && x.texto && x.html && (hor === 'left' ? i + 1 < cols.length && vacia(f, cols[i + 1].n) : hor === 'right' ? i > 0 && vacia(f, cols[i - 1].n) : false);
        const clase = ajusta ? 'w' : desborda ? 'o' : x.num ? 'n' : 'r';
        const just = hor === 'right' ? 'flex-end' : hor === 'center' ? 'center' : 'flex-start';
        h += `<td class="${clase}"${comb && comb.cs > 1 ? ` colspan="${comb.cs}"` : ''}${comb && comb.rs > 1 ? ` rowspan="${comb.rs}"` : ''} style="${cvEsc(st)}">${x.html ? (desborda ? `<div style="justify-content:${just}"><span>${x.html}</span></div>` : ajusta ? x.html : `<span>${x.html}</span>`) : ''}</td>`;
      });
      return h + '</tr>';
    };
    for (let f = z.f1; f <= z.f2; f++) if (!titulos.includes(f)) filas.push(fila(f));
    const t = document.createElement('table'); t.className = 'cvx'; t.style.width = anchos.reduce((a, b) => a + b, 0) + 'px';
    t.innerHTML = `<colgroup>${anchos.map(w => `<col style="width:${w}px">`).join('')}</colgroup>${titulos.length ? `<thead>${titulos.map(fila).join('')}</thead>` : ''}<tbody>${filas.join('')}</tbody>`;
    return t;
  }

  // Números que no caben (Excel pondría ####): se reduce la letra para que se lean enteros. Las imágenes se colocan cuando ya se sabe la altura de cada fila.
  function ajustar(bloque) {
    const largos = [];                                      // primero se miden todas y luego se cambian (si no, se recalcula el diseño a cada celda)
    for (const td of bloque.querySelectorAll('td.n')) { const s = td.firstElementChild; if (!s) continue; const libre = td.clientWidth - 4, ancho = s.offsetWidth; if (ancho > libre && libre > 0) largos.push([s, Math.max(35, Math.floor(libre / ancho * 100))]); }
    for (const [s, pc] of largos) s.style.fontSize = pc + '%';
    for (const img of bloque.querySelectorAll('img[data-f]')) {
      const f = +img.dataset.f; let tr = null; for (const r of bloque.querySelectorAll('tr[data-f]')) { if (+r.dataset.f > f) break; tr = r; }
      img.style.top = ((tr ? tr.offsetTop : 0) + +img.dataset.dy) + 'px';
    }
  }

  window.cvExcel = async (datos, op) => {
    await cvCargar('lib/jszip.min.js'); await cvCargar('lib/exceljs.min.js');
    const wb = new ExcelJS.Workbook(); let nombres;
    const { corta, ...reg } = XF.region(op.locale); region = reg;
    integrados = { 'mm-dd-yy': corta, 'm/d/yy "h":mm': corta + ' h:mm', 'mmss.0': 'mm:ss.0' };
    // celdas combinadas descomunales (A1:XFD1048576): ExcelJS las recorre una a una y se quedaría sin memoria
    let combinadasEnormes = false;
    try {
      const z = await JSZip.loadAsync(datos); let suma = 0;
      for (const n of Object.keys(z.files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
        for (const m of (await z.file(n).async('string')).matchAll(/<(?:\w+:)?mergeCell\s[^>]*?ref="([^"]{1,40})"/g)) { const r = rango(m[1]); if (r) suma += (Math.abs(r.f2 - r.f1) + 1) * (Math.abs(r.c2 - r.c1) + 1); }
        if (suma > MAX_COMBINADAS) { combinadasEnormes = true; break; }
      }
    } catch { /* lo dirá la lectura de abajo */ }
    if (combinadasEnormes) return { error: 'Este libro tiene celdas combinadas descomunales (columnas u hojas enteras). Quita esa combinación en Excel, guárdalo y vuelve a convertirlo.' };
    try { nombres = Object.keys((await JSZip.loadAsync(datos)).files); const listo = await conContabilidad(datos); await wb.xlsx.load(listo.buffer); } catch { return { error: 'No se puede leer el .xlsx: el archivo está dañado o no es una hoja de Excel.' }; }
    const todas = wb.worksheets;
    if (!todas.length) return { error: 'El libro no tiene ninguna hoja de cálculo.' };
    if (op.soloHojas) return { hojas: todas.map(w => ({ nombre: w.name, oculta: w.state !== 'visible' })) };
    const elegidas = op.hojas ? op.hojas.map(i => todas[i]).filter(Boolean) : todas.filter(w => w.state === 'visible');
    if (!elegidas.length) return { error: 'Elige al menos una hoja.' };
    const tema = wb._themes && wb._themes.theme1 || '';
    paleta = TEMA.map(n => { const m = new RegExp(`<a:${n}>\\s*<a:(?:srgbClr val|sysClr val="\\w+" lastClr)="([0-9A-Fa-f]{6})"`).exec(tema); return m ? m[1] : { lt1: 'FFFFFF', dk1: '000000' }[n] || null; });
    const base1904 = !!(wb.properties && wb.properties.date1904), cuenta = { sinResultado: 0 }, avisos = [];
    const estilo = document.createElement('style');
    estilo.textContent = `body { font:11pt Calibri, Carlito, "Segoe UI", sans-serif; color:#000; }
      .cvb { position:relative; } .cvb + .cvb { break-before:page; }
      table.cvx { border-collapse:collapse; table-layout:fixed; } thead { display:table-header-group; } tr { break-inside:avoid; }
      td { padding:0 2px; line-height:1.2; overflow:hidden; white-space:pre; } td.w { white-space:pre-wrap; overflow-wrap:anywhere; }
      td.o { overflow:visible; } td.o > div { display:flex; white-space:pre; width:100%; } td.n > span { white-space:nowrap; }
      .cvb img { position:absolute; }`;
    document.head.append(estilo);
    cvPartes = []; let celdas = 0, vacias = 0, encabezados = false;
    for (const ws of elegidas) {
      const ps = ws.pageSetup || {}, hf = ws.headerFooter || {};
      if (hf.oddHeader || hf.oddFooter) encabezados = true;
      let zonas = ps.printArea ? String(ps.printArea).split('&&').map(rango).filter(Boolean) : [];
      if (!zonas.length) { const z = zona(ws); if (!z) { vacias++; continue; } zonas = [z]; }
      const mt = /^\$?(\d+):\$?(\d+)$/.exec(ps.printTitlesRow || ''), titulos = [];
      if (mt) for (let f = +mt[1]; f <= Math.min(+mt[2], +mt[1] + 20); f++) titulos.push(f);
      const mg = ps.margins || {}, m = [mg.top, mg.right, mg.bottom, mg.left].map((v, i) => acota((v === undefined ? [.75, .7, .75, .7][i] : v) * 72, 10, 144));
      const papel = PAPEL[op.papel] || PAPEL.A4;
      for (const z of zonas) {
        celdas += (z.f2 - z.f1 + 1) * (z.c2 - z.c1 + 1);
        if (celdas > MAX_CELDAS) return { error: 'Es demasiado grande para convertirlo de una vez. Elige menos hojas o define un área de impresión en Excel.' };
        const cols = [];
        for (let n = z.c1; n <= z.c2; n++) { const c = ws.getColumn(n); if (!c.hidden) cols.push({ n, px: Math.trunc(acota(c.width || ws.properties.defaultColWidth || 8.43, 0, 255) * 7 + 5) }); }
        if (!cols.length) continue;
        const total = cols.reduce((s, c) => s + c.px, 0);
        const util = hor => (papel[hor ? 1 : 0] - m[1] - m[3]) * 4 / 3 - 2;
        const hor = op.orientacion === 'horizontal' || (op.orientacion !== 'vertical' && (ps.orientation === 'landscape' || total > util(false) * 1.05));
        const k = op.ajustar === false ? 1 : acota(util(hor) / total, .3, 1);
        const grupos = [[]]; let ancho = 0;
        for (const c of cols) { if (ancho + c.px * k > util(hor) + .5 && grupos[grupos.length - 1].length) { grupos.push([]); ancho = 0; } grupos[grupos.length - 1].push(c); ancho += c.px * k; }
        const bloques = grupos.map(g => {
          const div = document.createElement('div'); div.className = 'cvb'; div.style.zoom = k;
          div.append(tabla(ws, z, g, titulos, base1904, cuenta));
          for (const im of ws.getImages()) {
            const r = im.range, med = wb.getImage(Number(im.imageId)); if (!r || !r.tl || !med || !/^(png|jpe?g|gif)$/i.test(med.extension || '') || !med.buffer) continue;
            const i = g.findIndex(c => c.n === r.tl.nativeCol + 1); if (i < 0) continue;
            const x = g.slice(0, i).reduce((s, c) => s + c.px, 0) + (r.tl.nativeColOff || 0) / 9525;
            let w = r.ext && r.ext.width, h = r.ext && r.ext.height;
            if (r.br) { let hasta = 0; for (let n = r.tl.nativeCol + 1; n <= r.br.nativeCol; n++) hasta += (g.find(c => c.n === n) || { px: 0 }).px; w = hasta + ((r.br.nativeColOff || 0) - (r.tl.nativeColOff || 0)) / 9525; let alto = 0; for (let n = r.tl.nativeRow + 1; n <= r.br.nativeRow; n++) alto += (ws.getRow(n).height || 15) * 4 / 3; h = alto + ((r.br.nativeRowOff || 0) - (r.tl.nativeRowOff || 0)) / 9525; }
            const img = document.createElement('img'); let bin = ''; const u = new Uint8Array(med.buffer); for (let q = 0; q < u.length; q += 32768) bin += String.fromCharCode.apply(null, u.subarray(q, q + 32768));
            img.src = `data:image/${med.extension.toLowerCase().replace('jpg', 'jpeg')};base64,${btoa(bin)}`;
            img.style.cssText = `left:${x}px; width:${acota(w || 100, 1, 5000)}px; height:${acota(h || 100, 1, 5000)}px;`;
            img.dataset.f = r.tl.nativeRow + 1; img.dataset.dy = (r.tl.nativeRowOff || 0) / 9525; div.append(img);
          }
          return div;
        });
        const w = papel[hor ? 1 : 0], h = papel[hor ? 0 : 1], clave = JSON.stringify([w, h, m]), previa = cvPartes[cvPartes.length - 1];
        if (previa && previa.clave === clave) { bloques[0].style.breakBefore = 'page'; previa.nodos.push(...bloques); }
        else { const p = { clave, w, h, m, nodos: bloques }; p.ajustar = () => p.nodos.forEach(ajustar); cvPartes.push(p); }
      }
    }
    if (!cvPartes.length) return { error: 'Las hojas elegidas están vacías: no hay nada que convertir.' };
    if (vacias) avisos.push(vacias === 1 ? '1 hoja estaba vacía y no se incluyó.' : vacias + ' hojas estaban vacías y no se incluyeron.');
    if (nombres.some(n => /^xl\/charts\/chart/.test(n))) avisos.push('Los gráficos no se pueden convertir sin Excel: el PDF no los lleva.');
    if (cuenta.sinResultado) avisos.push(`${cuenta.sinResultado === 1 ? '1 fórmula no tiene' : cuenta.sinResultado + ' fórmulas no tienen'} el resultado guardado y ${cuenta.sinResultado === 1 ? 'sale vacía' : 'salen vacías'} (Mi PDF no calcula). Abre el libro en Excel, guárdalo y vuelve a convertirlo.`);
    if (encabezados) avisos.push('Los encabezados y pies de página de Excel no se incluyen.');
    return { avisos, partes: cvPartes.length };
  };
})();
