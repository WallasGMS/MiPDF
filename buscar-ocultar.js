// «Buscar qué ocultar» (Ocultar información): busca palabras y datos con forma conocida (correo, teléfono, DNI/NIE, IBAN, tarjeta, fecha, importe)
// y los marca como zonas de redacción (`red`, con el texto en `t`). Lo demás lo hace aplicarRed() de app.js.
// Se carga la primera vez que se usa (boCargar en app.js) y comparte el ámbito global con app.js (textoPagina, rectas, red, pintarRed…).
// La geometría es la de Ctrl+F pero sin quedarse corta (rectasTapar: ancho real de cada signo, o el trozo entero) y con margen por los cuatro lados.

const BO_D = String.raw`(?:0?[1-9]|[12]\d|3[01])`, BO_M = String.raw`(?:0?[1-9]|1[0-2])`;
const BO_MES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
const BO_N = String.raw`(?:\d{1,3}(?:[. ]\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const BO_NOMBRES = {correo: 'correos', telefono: 'teléfonos', dni: 'DNI o NIE', iban: 'IBAN', tarjeta: 'tarjetas', fecha: 'fechas', importe: 'importes'};

function boMod97(s) { let r = 0; for (const c of s) { const v = /\d/.test(c) ? c : String(c.charCodeAt(0) - 55); for (const d of v) r = (r * 10 + +d) % 97; } return r; }
const BO_LONG_IBAN = {ES: 24, FR: 27, DE: 22, IT: 27, PT: 25, GB: 22, NL: 18, BE: 16, CH: 21, AT: 20, IE: 22, LU: 20, PL: 28, CR: 22, SV: 28, GT: 28, DO: 28, BR: 29};   // los demás países: 15 a 34 con el control mod 97
function boIbanOk(c) { const n = BO_LONG_IBAN[c.slice(0, 2)]; return (n ? c.length === n : c.length >= 15) && !/^..(00|01|99)/.test(c) && boMod97(c.slice(4) + c.slice(0, 4)) === 1; }
function boLuhn(d) { let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; } return s % 10 === 0; }
// recorta el texto encontrado por la derecha hasta el trozo más largo que pasa la comprobación (el IBAN o la tarjeta pueden ir seguidos de otras palabras o cifras)
function boRecortar(m, clave, valida, min, max) {
  const pos = []; for (let i = 0; i < m.length; i++) if (clave.test(m[i])) pos.push(i);
  for (let n = Math.min(max, pos.length); n >= min; n--) if (valida(pos.slice(0, n).map(i => m[i]).join(''))) return m.slice(0, pos[n - 1] + 1);
  return null;
}
const BO_PAT = {                                    // el orden es la prioridad cuando dos coinciden en el mismo sitio
  correo: {re: /[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)*\.\p{L}{2,}/gu},
  iban: {re: /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![\p{L}\p{N}])/g, recorta: m => boRecortar(m, /[A-Z0-9]/, boIbanOk, 15, 34)},
  tarjeta: {re: /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, recorta: m => boRecortar(m, /\d/, c => boLuhn(c) && !/^(\d)\1+$/.test(c), 13, 19)},
  dni: {re: /(?<![\p{L}\p{N}])(?:\d{8}|[XYZxyz]\d{7})[- ]?\p{L}(?![\p{L}\p{N}])/gu},
  fecha: {re: new RegExp(String.raw`(?<![\p{L}\p{N}/.\-])(?:${BO_D}[/.\-]${BO_M}[/.\-](?:\d{4}|\d{2})|\d{4}-${BO_M}-${BO_D}|${BO_D} de (?:${BO_MES})(?: de \d{4})?)(?![\p{L}\p{N}]|[/.\-]\d)`, 'giu')},
  importe: {re: new RegExp(String.raw`(?<![\p{L}\p{N}.,])(?:[€$£]\s?${BO_N}|${BO_N}\s?(?:[€$£]|EUR\b|USD\b|euros?\b|dólares\b))`, 'giu')},
  telefono: {re: /(?<![\p{L}\p{N}.,+\-\/])(?:\+\d{1,3}[ .\-]?)?(?:\(\d{1,4}\)[ .\-]?)?(?:\d{2,4}(?:[ .\-]\d{2,4}){1,4}|[6-9]\d{8})(?![\p{L}\p{N}]|[.,\-\/]\d)/gu, ok: m => { const n = m.replace(/\D/g, '').length; return n >= 7 && n <= 15 && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(m) && !/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(m); }}
};

// texto de la página tal como lo cuenta rectas() (todas las cadenas seguidas) + un salto donde acaba una línea sin espacio, para que una frase partida en dos líneas se encuentre
// y un dato no se pegue con la palabra de la línea siguiente. t2o lleva cada letra de este texto a su sitio en el texto de rectas(); nuevo[i] marca los saltos añadidos.
function boTexto(t) {
  let txt = '', oi = 0, y0 = null; const t2o = [], nuevo = [];
  for (const it of t.items) {
    const fs = Math.hypot(it.transform[0], it.transform[1]), y = it.transform[5];
    if (it.str.trim()) {                                    // cambio de renglón: pdf.js no siempre lo marca con hasEOL
      if (y0 !== null && Math.abs(y - y0) > fs * .5 && txt && !/\s$/.test(txt)) { txt += '\n'; t2o.push(oi); nuevo.push(true); }
      y0 = y;
    }
    for (let k = 0; k < it.str.length; k++) { txt += it.str[k]; t2o.push(oi++); nuevo.push(false); }
    if (it.hasEOL && it.str.trim() && !/\s$/.test(txt)) { txt += '\n'; t2o.push(oi); nuevo.push(true); y0 = null; }
  }
  t2o.push(oi);
  return {txt, t2o, nuevo};
}
function boBuscarPagina(t, terminos, pats, o) {
  const {txt, t2o, nuevo} = boTexto(t);
  return boCore(txt, terminos, pats, o).map(h => ({...h, s: t2o[h.s], e: nuevo[h.e - 1] ? t2o[h.e - 1] : t2o[h.e - 1] + 1}));
}
function boCore(txt, terminos, pats, o) {                // busca en un texto (con \n donde acaba un renglón); devuelve posiciones en ese texto
  const plano = txt.replace(/\n/g, ' '), ft = fold(plano, {tildes: true, caso: o.caso}), hits = [];
  for (const q of terminos) {
    const fq = fold(q, {tildes: true, caso: o.caso});
    for (let at = ft.indexOf(fq); at >= 0; at = ft.indexOf(fq, at + 1)) {
      const fin = at + fq.length;
      if (o.palabra && ((at > 0 && LETRA.test(plano[at - 1])) || (fin < plano.length && LETRA.test(plano[fin])))) continue;
      hits.push({s: at, e: fin, kind: 'texto'});
    }
  }
  for (const id of pats) {
    const p = BO_PAT[id];
    for (const m of txt.matchAll(p.re)) {
      let s = m[0];
      if (p.recorta) { s = p.recorta(s); if (!s) continue; }
      if (p.ok && !p.ok(s)) continue;
      hits.push({s: m.index, e: m.index + s.length, kind: id});
    }
  }
  hits.sort((a, b) => a.s - b.s || b.e - a.e);
  const out = [];
  for (const h of hits) { const u = out[out.length - 1]; if (u && h.s < u.e) u.e = Math.max(u.e, h.e); else out.push({...h}); }   // dos coincidencias que se tocan son una
  return out.map(h => {
    const a0 = Math.max(0, h.s - 34), b0 = Math.min(plano.length, h.e + 50);
    return {s: h.s, e: h.e, kind: h.kind, hit: plano.slice(h.s, h.e).trim(), ctx: [(a0 > 0 ? '…' : '') + plano.slice(a0, h.s).replace(/\s+/g, ' '), plano.slice(h.s, h.e).trim(), plano.slice(h.e, b0).replace(/\s+/g, ' ') + (b0 < plano.length ? '…' : '')]};
  });
}

// Los resultados son de unos bytes concretos (BO.de): tras girar, mover, borrar, deshacer… sus zonas ya no están sobre el dato.
const BO = {res: [], seq: 0, cur: -1, id: 0, de: null, doc: null, n: 0, q: null, off: null, buscando: false};
const boVigente = () => !!pdf && bytes === BO.de && pdf._de === BO.de;
const boClave = m => [m.kind, m.hit, m.ctx.join('\u0001'), m.nota || ''].join('\u0001');
// lo desmarcado: por texto y contexto, cuántos había y cuántos estaban sin marcar
function boResumen(res) { const r = new Map(); for (const m of res) { const k = boClave(m), x = r.get(k) || r.set(k, {n: 0, off: 0}).get(k); x.n++; if (!m.on && !m.hecho) x.off++; } return r; }
function boVaciar() {
  BO.seq++; BO.res = []; BO.cur = -1; BO.buscando = false; $('ob-buscar').disabled = false; $('ob-n').textContent = '';
  boPintarLista(); boPintarResaltes();
}
// El documento cambió (lo llama app.js al recargar): si la búsqueda ya no vale, o se quedó esperando al documento anterior, se repite sola
function boCambio() {
  if (!BO.q || $('obus').hidden) return;                 // cerrado: se comprueba al volver a abrir
  if (boVigente() && !(BO.buscando && BO.doc !== pdf)) return boPintarResaltes();
  const q = BO.q, otro = BO.n !== docN;
  if (!BO.buscando) BO.off = boResumen(BO.res);          // a medias no hay de dónde: lo de la última lista entera
  boVaciar();
  if (otro) { BO.q = BO.off = null; return; }            // es otro documento: no se busca solo
  boBuscar(q);
}
// margen fijo según el cuerpo de letra: 1 pt + un poco de em, para cursivas que sobresalen, tildes, la Ñ y las colas de g y j
function boRects(i, m) { return m.rects.map(r => { const x = 1 + .12 * r.em, y = 1 + .12 * r.em; return {x: r.x - x, y: r.y - y, w: r.w + 2 * x, h: r.h + 2 * y}; }); }
// «Marcada» no se recuerda: sale de las zonas que hay ahora. Vale una zona (puesta por aquí o a mano) que tape la caja entera
const boYaMarcado = (i, r) => red.some(z => z.i === i && Math.min(z.a.x, z.b.x) <= r.x + .6 && Math.min(z.a.y, z.b.y) <= r.y + .6 && Math.max(z.a.x, z.b.x) >= r.x + r.w - .6 && Math.max(z.a.y, z.b.y) >= r.y + r.h - .6);
const boHecha = m => (!m.nota || red.some(z => z.nota && z.i === m.page && z.t === m.hit)) && m.rects.every(r => boYaMarcado(m.page, r));
function boZonas() {                                     // lo llama app.js cada vez que repinta las zonas; lo que queda sin tapar vuelve marcado
  let cambio = false;
  for (const m of BO.res) { const h = boHecha(m); if (h !== m.hecho) { m.hecho = h; m.on = !h; cambio = true; } }
  if (!cambio) return;
  boPintarLista(); if (!$('obus').hidden) boPintarResaltes();
}

async function boBuscar(repetir) {                      // repetir: la búsqueda anterior, sobre el documento cambiado
  if (!pdf) return;
  let q = repetir;
  if (!q) {
    q = {o: {caso: $('ob-caso').checked, palabra: $('ob-pal').checked},
      terminos: [...new Set($('ob-t').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean))].slice(0, 80),
      pats: Object.keys(BO_PAT).filter(id => document.querySelector(`#obus [data-p="${id}"]`).checked)};
    cfg.obus = {caso: q.o.caso, palabra: q.o.palabra, pats: q.pats}; saveCfg(); BO.off = null;
  }
  const my = ++BO.seq, doc = pdf, {o, terminos, pats} = q;
  if (!terminos.length && !pats.length) { BO.q = null; BO.res = []; BO.buscando = false; $('ob-buscar').disabled = false; $('ob-n').textContent = 'Escribe qué buscar o marca un tipo de dato.'; $('ob-res').hidden = true; return; }
  BO.q = q; BO.de = doc._de; BO.doc = doc; BO.n = docN; BO.buscando = true;
  $('ob-buscar').disabled = true; BO.res = []; BO.cur = -1; boPintarLista(); boPintarResaltes();
  let hayTexto = false;
  try {
    for (let n = 1; n <= doc.numPages && BO.res.length < 3000; n++) {
      $('ob-n').textContent = doc.numPages > 3 ? `Buscando… página ${n} de ${doc.numPages}` : 'Buscando…';
      const t = await textoPagina(doc, n);
      if (my !== BO.seq || doc !== pdf) return;
      if (t.items.some(it => it.str.trim())) hayTexto = true;
      const hay = boBuscarPagina(t, terminos, pats, o);
      if (hay.length) { await medidas(doc, n, t); if (my !== BO.seq || doc !== pdf) return; }
      for (const h of hay) {
        const m = {page: n - 1, kind: h.kind, hit: h.hit, ctx: h.ctx, rects: rectasTapar(t, h.s, h.e)}; if (!m.rects.length) continue;
        m.rects = boRects(n - 1, m); m.hecho = boHecha(m); m.on = !m.hecho; BO.res.push(m);
      }
      try {                                                     // notas y campos de la página: también llevan texto que puede ser privado
        const pg = await doc.getPage(n), vp1 = pg.getViewport({scale: 1});
        for (const an of await pg.getAnnotations()) {
          const quien = an.subtype === 'Widget' ? 'un campo' : 'una nota';
          for (const v of new Set([an.fieldValue, an.contents, an.contentsObj && an.contentsObj.str, an.alternativeText].flat())) {
            if (typeof v !== 'string' || !v.trim()) continue;
            for (const h of boCore(v, terminos, pats, o)) {
              // la caja de la nota o del campo se tapa en negro
              const rr = an.rect && vp1.convertToViewportRectangle(an.rect), caja = rr ? {x: Math.min(rr[0], rr[2]), y: Math.min(rr[1], rr[3]), w: Math.abs(rr[2] - rr[0]), h: Math.abs(rr[3] - rr[1])} : null;
              const m = {page: n - 1, kind: h.kind, hit: h.hit, ctx: h.ctx, rects: caja && caja.w > 0 && caja.h > 0 ? [{x: caja.x - 1, y: caja.y - 1, w: caja.w + 2, h: caja.h + 2}] : [], nota: quien}; m.hecho = boHecha(m); m.on = !m.hecho; BO.res.push(m);
            }
          }
        }
      } catch {}
      if (n % 8 === 0) await new Promise(r => setTimeout(r));
    }
  } catch { if (my === BO.seq) $('ob-n').textContent = 'No se pudo terminar la búsqueda. Vuelve a pulsar «Buscar».'; return; }
  finally { if (my === BO.seq && doc === pdf) { $('ob-buscar').disabled = false; BO.buscando = false; } }   // si el documento ya es otro, sigue «buscando» hasta que boCambio la repita
  if (!boVigente()) {                                    // cambió mientras se buscaba
    if (bytes === pdf._de) return boCambio();
    BO.buscando = true; BO.res = []; boPintarLista();    // a medio recargar: app.js avisa al acabar (repetir aquí sería dar vueltas sin soltar el hilo)
    $('ob-n').textContent = 'El documento está cambiando…'; return;
  }
  if (BO.off) { const hay = boResumen(BO.res); for (const m of BO.res) { const k = boClave(m), a = BO.off.get(k); if (a && a.off === a.n && a.n === hay.get(k).n && !m.hecho) m.on = false; } }   // ante la duda, marcado
  const k = BO.res.length;
  $('ob-n').textContent = !hayTexto ? 'Este PDF no tiene texto que buscar (son imágenes). Pasa antes el reconocimiento de texto (OCR).' : !k ? 'Sin coincidencias.' : `${k >= 3000 ? '3000+' : k} ${k === 1 ? 'coincidencia' : 'coincidencias'} en ${new Set(BO.res.map(m => m.page)).size === 1 ? '1 página' : new Set(BO.res.map(m => m.page)).size + ' páginas'}.`;
  boPintarLista(); boPintarResaltes();
}
function boPintarLista() {
  const ul = $('ob-list'); ul.replaceChildren(); $('ob-res').hidden = !BO.res.length;
  const fr = document.createDocumentFragment();
  BO.res.forEach((m, k) => {
    const li = document.createElement('li'), cb = document.createElement('input'), b = document.createElement('button'), cx = document.createElement('span');
    li.className = m.hecho ? 'hecho' : ''; cb.type = 'checkbox'; cb.checked = m.on || m.hecho; cb.disabled = m.hecho; cb.dataset.k = k;
    cb.setAttribute('aria-label', `${m.hecho ? 'Ya marcada' : 'Ocultar'}: ${m.hit} (página ${m.page + 1})`);
    cb.onchange = () => { m.on = cb.checked; boBoton(); };
    b.type = 'button'; b.className = 'obg'; b.dataset.k = k; if (k === BO.cur) b.setAttribute('aria-current', 'true');
    cx.className = 'cx'; cx.append(m.ctx[0], Object.assign(document.createElement('mark'), {textContent: m.ctx[1]}), m.ctx[2]);
    b.append(Object.assign(document.createElement('span'), {className: 'pn', textContent: 'Pág. ' + (m.page + 1) + (m.nota ? ' · en ' + m.nota : '')}), cx);
    b.setAttribute('aria-label', `Ir a la página ${m.page + 1}${m.nota ? ', en ' + m.nota : ''}: ${m.ctx.join('')}`); b.title = m.hecho ? 'Ya está marcada. Pulsa para ir' : 'Ir a esta coincidencia';
    b.onclick = () => boIr(k);
    li.append(cb, b); fr.appendChild(li);
  });
  ul.appendChild(fr); boBoton();
}
function boBoton() {
  const n = BO.res.filter(m => m.on && !m.hecho).length;
  $('ob-marcar').disabled = !n; $('ob-marcar').textContent = n ? `Poner en rojo ${n === 1 ? 'la marcada' : 'las ' + n + ' marcadas'}` : 'Poner en rojo las marcadas';
}
function boPintarResaltes() {
  document.querySelectorAll('.hl.bo').forEach(e => e.remove());
  const capas = {};
  BO.res.forEach((m, k) => {
    const pg = $('p' + m.page); if (!pg || m.hecho) return;
    const L = capas[m.page] ||= pg.appendChild(Object.assign(document.createElement('div'), {className: 'hl bo'}));
    for (const r of m.rects) {
      const d = document.createElement('div'); d.className = 'mk ob' + (k === BO.cur ? ' cur' : ''); d.dataset.k = k;
      d.style.cssText = `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.w * scale}px;height:${r.h * scale}px`;
      L.appendChild(d);
    }
  });
}
function boIr(k) {
  if (!boVigente()) return boCambio();
  BO.cur = k; boPintarResaltes();
  document.querySelectorAll('#ob-list .obg[aria-current]').forEach(e => e.removeAttribute('aria-current'));
  document.querySelector(`#ob-list .obg[data-k="${k}"]`)?.setAttribute('aria-current', 'true');
  (document.querySelector(`.mk.ob[data-k="${k}"]`) || $('p' + BO.res[k].page))?.scrollIntoView({block: 'center', inline: 'center'});
}
function boMarcar() {
  if (busy) return toast('Espera a que termine el cambio en el documento.');
  if (!boVigente()) return boCambio();                   // nunca se marca sobre un documento distinto del buscado
  let z = 0, n = 0;
  for (const m of BO.res) {
    if (!m.on || m.hecho) continue;
    const id = ++BO.id;
    if (m.nota) { red.push({i: m.page, a: {x: 0, y: 0}, b: {x: 0, y: 0}, t: m.hit, id, nota: true}); z++; }   // sin zona visible: marca la página entera para que se convierta en imagen y la nota o el campo se quiten
    for (const r of m.rects) if (!boYaMarcado(m.page, r)) { red.push({i: m.page, a: {x: r.x, y: r.y}, b: {x: r.x + r.w, y: r.y + r.h}, t: m.hit, id}); z++; }
    m.hecho = true; n++;
  }
  if (!z) return;
  pintarRed(); pintarSel(); titulo(); boPintarLista(); boPintarResaltes();
  toast(n === 1 ? 'Coincidencia marcada en rojo. Pulsa «Aplicar redacción» para ocultarla.' : `${n} coincidencias marcadas en rojo. Pulsa «Aplicar redacción» para ocultarlas.`);
}
function boAbrir() {
  const P = $('obus'), cf = cfg.obus || {};
  $('find').hidden = true; P.hidden = false;
  $('ob-caso').checked = !!cf.caso; $('ob-pal').checked = !!cf.palabra;
  P.querySelectorAll('[data-p]').forEach(c => { c.checked = (cf.pats || []).includes(c.dataset.p); });
  const o = $('opts'); P.style.top = o.hidden ? '' : o.offsetTop + o.offsetHeight + 8 + 'px';
  $('ob-t').focus();
  boCambio();
}
function boCerrar() {
  if (BO.buscando) { BO.q = null; boVaciar(); }          // a medias: se empieza de nuevo
  $('obus').hidden = true; BO.seq++; document.querySelectorAll('.hl.bo').forEach(e => e.remove());
}
$('ob-close').onclick = () => { boCerrar(); $('o-rbus').focus(); };
$('ob-buscar').onclick = () => boBuscar();
$('ob-t').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); boBuscar(); } };
$('obus').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('ob-close').click(); } };
$('ob-todas').onclick = () => { BO.res.forEach(m => { if (!m.hecho) m.on = true; }); boPintarLista(); };
$('ob-ningu').onclick = () => { BO.res.forEach(m => { if (!m.hecho) m.on = false; }); boPintarLista(); };
$('ob-marcar').onclick = boMarcar;
