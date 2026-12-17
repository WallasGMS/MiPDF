'use strict';
// Content streams: tokenizador y «Quitar texto». Se carga solo al usarlo (extraerCargar en app.js) y comparte el ámbito global con app.js:
// usa N, PDFDict, PDFStream, PDFArray, PDFName, PDFRef, textoStream, contenidoPag, limpiarHuerfanos...
// El tokenizador de app.js (nombresUsados, operandos) son expresiones regulares: sirven para MIRAR el contenido, no para reescribirlo
// (no entienden cadenas con paréntesis anidados, comentarios ni imágenes en línea). Aquí hace falta cortar bien, así que hay uno de verdad.

// ---------- tokenizador ----------
// csOps(s) -> [{op, a: [operandos en bruto], s, e}] con s..e = trozo original del operador y sus operandos (para copiarlo tal cual).
// Una imagen en línea (BI ... ID datos EI) sale como UN operador 'BI' con {dict: [tokens], d0, d1} (datos = s.slice(d0, d1)).
const CS_WS = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
const CS_DL = c => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
function csOps(s) {
  const n = s.length, out = []; let i = 0, args = [], a0 = -1;
  const cad = j => { for (let d = 0; j < n; j++) { const c = s.charCodeAt(j); if (c === 92) j++; else if (c === 40) d++; else if (c === 41 && --d === 0) return j + 1; } return n; };
  const hex = j => { const k = s.indexOf('>', j); return k < 0 ? n : k + 1; };
  const fin = j => {                                     // fin de un operando que empieza en j
    const c = s.charCodeAt(j);
    if (c === 40) return cad(j);
    if (c === 60 && s.charCodeAt(j + 1) === 60) {         // diccionario << ... >> (anidable)
      for (let d = 0; j < n;) {
        const x = s.charCodeAt(j), y = s.charCodeAt(j + 1);
        if (x === 60 && y === 60) { d++; j += 2; } else if (x === 62 && y === 62) { j += 2; if (--d === 0) return j; }
        else if (x === 40) j = cad(j); else if (x === 60) j = hex(j); else j++;
      }
      return n;
    }
    if (c === 60) return hex(j);
    if (c === 91) {                                      // matriz [ ... ] (anidable)
      for (let d = 0; j < n;) {
        const x = s.charCodeAt(j);
        if (x === 91) { d++; j++; } else if (x === 93) { j++; if (--d === 0) return j; } else if (x === 40) j = cad(j); else if (x === 60) j = s.charCodeAt(j + 1) === 60 ? j + 2 : hex(j); else j++;
      }
      return n;
    }
    j++;                                                 // nombre (/X) o palabra suelta
    while (j < n) { const x = s.charCodeAt(j); if (CS_WS(x) || CS_DL(x)) break; j++; }
    return j;
  };
  const siguiente = () => {                              // salta blancos y comentarios; devuelve el inicio del siguiente token o -1
    for (;;) {
      while (i < n && CS_WS(s.charCodeAt(i))) i++;
      if (i >= n) return -1;
      if (s.charCodeAt(i) !== 37) return i;
      while (i < n && s.charCodeAt(i) !== 10 && s.charCodeAt(i) !== 13) i++;
    }
  };
  for (let st; (st = siguiente()) >= 0;) {
    const c = s.charCodeAt(st);
    if (c === 41 || c === 62 || c === 93 || c === 123 || c === 125) { i = st + 1; continue; }   // delimitador suelto: ruido
    const j = fin(st), t = s.slice(st, j);
    i = j;
    if (c === 40 || c === 60 || c === 91 || c === 47 || /^[-+.\d]/.test(t) || t === 'true' || t === 'false' || t === 'null') { args.push(t); if (a0 < 0) a0 = st; continue; }
    if (t === 'BI') {                                    // imagen en línea: pares clave/valor hasta ID, luego los datos hasta EI
      const dict = []; let q;
      while ((q = siguiente()) >= 0) { const k = fin(q), tk = s.slice(q, k); i = k; if (tk === 'ID') break; dict.push(tk); }
      let d0 = i; if (d0 < n && CS_WS(s.charCodeAt(d0))) { if (s.charCodeAt(d0) === 13 && s.charCodeAt(d0 + 1) === 10) d0++; d0++; }
      let d1 = -1, e = -1;
      const dv = (a, b) => { for (let m = 0; m + 1 < dict.length; m += 2) { const kk = nomPdf(dict[m].slice(1)); if (kk === a || kk === b) return dict[m + 1]; } return null; };
      const tras = k => { let z = k; while (z < n && CS_WS(s.charCodeAt(z))) z++; return s.startsWith('EI', z) && (z + 2 >= n || CS_WS(s.charCodeAt(z + 2)) || CS_DL(s.charCodeAt(z + 2))) ? z + 2 : -1; };   // ¿va un EI justo después (con o sin blancos)?
      const filt = dv('F', 'Filter') || '';
      if (/^\[?\s*\/(A85|ASCII85Decode)/.test(filt)) { const k = s.indexOf('~>', d0); if (k >= 0 && tras(k + 2) >= 0) { d1 = k + 2; e = tras(k + 2); } }   // ASCII85 termina en ~> y el EI puede ir pegado
      else if (/^\[?\s*\/(AHx|ASCIIHexDecode)/.test(filt)) { const k = s.indexOf('>', d0); if (k >= 0 && tras(k + 1) >= 0) { d1 = k + 1; e = tras(k + 1); } }
      else if (!filt) {                                      // sin filtro la longitud se sabe: ancho × alto × bits × componentes (o /L)
        const W = parseFloat(dv('W', 'Width')), H = parseFloat(dv('H', 'Height')), im = dv('IM', 'ImageMask') === 'true', bpc = im ? 1 : parseFloat(dv('BPC', 'BitsPerComponent')), cs = dv('CS', 'ColorSpace') || '', L = parseFloat(dv('L', 'Length'));
        const comp = im ? 1 : /^\/(G|DeviceGray|CalGray)$/.test(cs) ? 1 : /^\/(RGB|DeviceRGB|CalRGB)$/.test(cs) ? 3 : /^\/(CMYK|DeviceCMYK)$/.test(cs) ? 4 : /^\[\s*\/(I|Indexed)\b/.test(cs) ? 1 : 0;
        const len = L > 0 ? L : W > 0 && H > 0 && bpc > 0 && comp ? Math.ceil(W * bpc * comp / 8) * H : 0;
        if (len > 0 && d0 + len <= n && tras(d0 + len) >= 0) { d1 = d0 + len; e = tras(d0 + len); }
      }
      if (e < 0) {                                           // sin certeza: EI con blanco antes y después y texto normal detrás (los datos binarios pueden contener «EI»)
        d1 = n; e = n;
        for (let k = d0; (k = s.indexOf('EI', k)) >= 0; k += 2) {
          if (k > d0 && !CS_WS(s.charCodeAt(k - 1))) continue;
          const z = s.charCodeAt(k + 2); if (k + 2 < n && !CS_WS(z) && !CS_DL(z)) continue;
          let bien = true; for (let m = k + 2; m < Math.min(n, k + 14); m++) { const x = s.charCodeAt(m); if (x > 126 || (x < 32 && !CS_WS(x))) { bien = false; break; } }
          if (!bien) continue;
          d1 = k > d0 ? k - 1 : k; e = k + 2; break;
        }
      }
      i = e; out.push({op: 'BI', a: [], s: st, e, dict, d0, d1}); args = []; a0 = -1; continue;
    }
    out.push({op: t, a: args, s: a0 < 0 ? st : a0, e: j}); args = []; a0 = -1;
  }
  return out;
}

// ---------- quitar texto de un content stream ----------
const CS_TEXTO = new Set(['BT', 'ET', 'Tc', 'Tw', 'Tz', 'TL', 'Tf', 'Tr', 'Ts', 'Td', 'TD', 'Tm', 'T*', 'Tj', 'TJ', "'", '"']);
const CS_MUESTRA = new Set(['Tj', 'TJ', "'", '"']);
const nomDe = t => nomPdf(t.slice(1));
// Quita todos los operadores de texto y deja el resto tal cual (colores, trazos, imágenes, q/Q...). Dentro de BT…ET se conservan los operadores que no son de texto
// (un «1 0 0 rg» dentro del BT sigue valiendo para lo que se pinte después del ET). q/Q no se tocan, así que quedan equilibrados.
// conserva(tag, props) -> true si ese contenido marcado (BMC/BDC) es una marca de agua que hay que dejar intacta.
// Devuelve {s, forms:Map(nombre de XObject -> ¿se llama con modo de recorte Tr 4-7 heredado?), pats:Set(nombres de patrón), quitados, clips, conservado}.
// trIni / previoIni = estado de texto heredado del punto donde se llama a un Form (Tr de recorte y Tc, Tw, Tz, TL, Tf, Ts, Tr): el estado de texto forma parte del estado gráfico, así que q/Q lo guarda y restaura
// y un Form parte del que tenía quien lo llamó. Td/Tm NO se heredan: cada BT reinicia la matriz.
// Si una marca de agua conservada empieza DENTRO de un BT, ese BT se conserva (con los operadores de estado de texto que necesita: Tf, Tc, Tw, Tz, TL, Ts, Tr, Td, TD, Tm, T*)
// y solo se quitan los Tj/TJ/'/" que no son de la marca (' y " se sustituyen por T* para no mover el texto conservado).
const CS_ESTADO = new Set(['Tc', 'Tw', 'Tz', 'TL', 'Tf', 'Tr', 'Ts']);
function csQuitarTexto(s, conserva, trIni, previoIni) {
  const r = {s: '', forms: new Map(), pats: new Set(), quitados: 0, clips: 0, conservado: false}, parts = [], pila = [], gs = [], estado = [];
  let previo = new Map(previoIni || []), dentro = 0, tr7 = !!trIni, clip = false, enBT = false, btOut = false;
  const sacarBT = () => { if (enBT && !btOut) { parts.push(...previo.values(), ...estado); btOut = true; } };   // vuelca el BT y su estado ya visto
  for (const o of csOps(s)) {
    const op = o.op, seg = s.slice(o.s, o.e);
    if (op === 'BMC' || op === 'BDC') { const m = !!conserva && conserva(o.a[0] || '', o.a[1] || ''); pila.push(m); if (m) { sacarBT(); dentro++; } parts.push(seg); continue; }
    if (op === 'EMC') { if (pila.length && pila.pop()) dentro--; parts.push(seg); continue; }
    if (dentro) {
      if (CS_TEXTO.has(op)) r.conservado = true;
      if (op === 'Do' && o.a[0]) r.conservado = true;
      if (op === 'BT') { enBT = true; btOut = true; } else if (op === 'ET') { enBT = false; btOut = false; }
      if (op === 'q') gs.push({tr: tr7, pv: new Map(previo)}); else if (op === 'Q' && gs.length) { const g = gs.pop(); tr7 = g.tr; previo = g.pv; }   // q/Q dentro de una marca conservada también cuentan
      else if (CS_ESTADO.has(op)) { previo.set(op, seg); if (op === 'Tr') tr7 = /^\s*[4-7]\s*$/.test(o.a[0] || ''); }
      parts.push(seg); continue;
    }
    if (CS_TEXTO.has(op)) {
      r.quitados++;
      if (op === 'BT') { enBT = true; btOut = false; estado.length = 0; estado.push(seg); }
      else if (op === 'ET') {
        // El recorte del texto no se puede dejar (recortaría con formas que ya no existen) ni quitar sin más (se vería todo lo que tapaba: un
        // rectángulo o una foto entera donde antes solo se veía la forma de las letras). Se cambia por un recorte VACÍO: lo que se pinte dentro de ese
        // q…Q desaparece, que es exactamente lo que se veía a través de las letras. El estado gráfico queda equilibrado.
        if (btOut) parts.push(seg);
        if (clip) { r.clips++; parts.push('0 0 0 0 re W n'); }
        clip = false; enBT = false; btOut = false;
      } else {
        if (op === 'Tr') tr7 = /^\s*[4-7]\s*$/.test(o.a[0] || '');     // modos 4-7: el texto, además de pintarse, recorta lo que viene después
        if (CS_ESTADO.has(op)) previo.set(op, seg);
        if (CS_MUESTRA.has(op)) { if (tr7) clip = true; if (btOut && (op === "'" || op === '"')) parts.push('T*'); }
        else if (enBT) (btOut ? parts : estado).push(seg);
      }
      continue;
    }
    if (op === 'q') gs.push({tr: tr7, pv: new Map(previo)}); else if (op === 'Q' && gs.length) { const g = gs.pop(); tr7 = g.tr; previo = g.pv; }      // el estado de texto (Tr, Tf, Tz...) forma parte del estado gráfico; Q de más se ignora
    if (op === 'Do' && o.a[0] && o.a[0][0] === '/') { const nm = nomDe(o.a[0]); const f0 = r.forms.get(nm); if (!f0) r.forms.set(nm, {tr: tr7, pv: new Map(previo)}); else if (tr7) f0.tr = true; }   // mismo Form llamado varias veces: si alguna llamada hereda un recorte, se aplica el recorte vacío (conservador)
    else if ((op === 'scn' || op === 'SCN' || op === 'sc' || op === 'SC') && o.a.length && o.a[o.a.length - 1][0] === '/') r.pats.add(nomDe(o.a[o.a.length - 1]));
    parts.push(seg);
  }
  r.s = parts.join('\n');
  return r;
}

// ---------- quitar texto de un documento (pdf-lib) ----------
const MARCA_RE = /marca\s+de\s+agua|watermark|filigrana/i;
const bytesDe = t => { const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i) & 255; return u; };
const sinCodif = new Set(['Length', 'Filter', 'DecodeParms', 'Resources']);
function esFormMarca(stm) {                               // Form XObject de una marca de agua de Acrobat: /PieceInfo /ADBE_CompoundType /Private /Watermark
  try { const p = stm.dict.lookupMaybe(N('PieceInfo'), PDFDict), c = p && p.lookupMaybe(N('ADBE_CompoundType'), PDFDict); return !!c && String(c.get(N('Private'))) === '/Watermark'; } catch { return false; }
}
// d = documento de pdf-lib; idx = páginas (0..); o = {conservar, anot, alAvanzar(k), cancelado()}.
// Devuelve estadísticas {paginas, quitados, formas, clips, noLeidos, fuentes}.
async function quitarTextoDoc(d, idx, o = {}) {
  const EST0 = () => ({tr: false, pv: new Map()});
  const cx = d.context, st = {paginas: 0, quitados: 0, formas: 0, clips: 0, noLeidos: 0};
  const memo = new Map();                                  // stream original -> (estado de texto heredado -> {obj, ref, conserva}): un Form compartido se limpia una sola vez y NUNCA se modifica el original
  const sub = (res, cat) => res && res.lookupMaybe(N(cat), PDFDict);
  const props = res => (tag, p) => {                       // ¿este contenido marcado es una marca de agua? (/Artifact con /Subtype /Watermark, o una capa llamada «marca de agua»)
    try {
      let dd = null;
      if (/^<</.test(p)) return tag === '/Artifact' && /\/Subtype\s*\/Watermark/.test(p);
      if (p[0] === '/') dd = sub(res, 'Properties') && sub(res, 'Properties').lookupMaybe(N(nomDe(p)), PDFDict);
      if (!dd) return false;
      if (tag === '/Artifact') return String(dd.get(N('Subtype'))) === '/Watermark';
      if (tag === '/OC') { const nm = dd.lookup(N('Name')); return !!nm && nm.decodeText && MARCA_RE.test(nm.decodeText()); }
    } catch {}
    return false;
  };
  const hijosDe = r => [['XObject', r.forms, x => String(x.dict.get(N('Subtype'))) === '/Form'], ['Pattern', r.pats, x => String(x.dict.get(N('PatternType'))) === '1']];
  const idObj = new WeakMap(); let idN = 0;
  const ident = x => { if (!idObj.has(x)) idObj.set(x, ++idN); return idObj.get(x); };
  // firma de los sub-Forms: la identidad del objeto RESULTANTE (no el estado con que se les llama), así dos estados que dan el mismo hijo comparten clon del padre
  const firmaHijos = (res, r) => {
    const out = [];
    for (const [cat, nombres, ok] of hijosDe(r)) {
      const sb = sub(res, cat); if (!sb) continue;
      for (const [nom, trf] of cat === 'XObject' ? nombres : [...nombres].map(n => [n, EST0()])) {
        const x = sb.lookup(N(nom)); if (!(x instanceof PDFStream) || !ok(x)) continue;
        out.push(cat[0] + nom + ':' + ident(limpiaStream(x, res, trf).obj));
      }
    }
    return out.join(',');
  };
  // texto + recursos de un contenido; devuelve {s, res (copia propia o null si no cambia nada), cambio, conserva}
  const procesa = (texto, res, r) => {
    st.quitados += r.quitados; st.clips += r.clips;
    let nueva = null, copiados = new Set(), cambio = r.quitados > 0, conserva = r.conservado;
    const propia = () => nueva ||= copiaDict(res), propiaSub = cat => { const p = propia(); if (!copiados.has(cat)) { p.set(N(cat), copiaDict(sub(res, cat))); copiados.add(cat); } return p.lookup(N(cat)); };
    for (const [cat, nombres, ok] of hijosDe(r)) {
      const sb = sub(res, cat); if (!sb) continue;
      for (const [nom, trf] of cat === 'XObject' ? nombres : [...nombres].map(n => [n, EST0()])) {
        const x = sb.lookup(N(nom)); if (!(x instanceof PDFStream) || !ok(x)) continue;
        const h = limpiaStream(x, res, trf);
        if (h.conserva) conserva = true;
        if (h.obj !== x) { propiaSub(cat).set(N(nom), h.ref); cambio = true; }
      }
    }
    if (res && res.has(N('Font')) && !conserva && (r.quitados || o.siempre)) { propia().delete(N('Font')); cambio = true; }   // fuentes que ya nadie usa (las de una marca de agua conservada se quedan)
    return {s: r.s, res: nueva, cambio, conserva};
  };
  const copiaDict = x => { const n = cx.obj({}); if (x) for (const [k, v] of x.entries()) n.set(k, v); return n; };
  function limpiaStream(x, padre, est) {
    const clave = (est.tr ? 1 : 0) + '|' + [...est.pv.values()].join('\u0001');
    if (!memo.has(x)) memo.set(x, {est: new Map(), res: new Map()});
    const memo1 = memo.get(x).est, memoRes = memo.get(x).res;   // est: por estado heredado; res: por resultado (un Form que no depende del estado heredado se clona UNA sola vez)
    if (memo1.has(clave)) return memo1.get(clave);
    const sinCambio = {obj: x, ref: null, conserva: false}; memo1.set(clave, sinCambio);   // también corta ciclos (un Form que se llama a sí mismo)
    if (o.conservar && esFormMarca(x)) return Object.assign(sinCambio, {conserva: true});
    const t = textoStream(x); if (t === null) { st.noLeidos++; return sinCambio; }
    const own = x.dict.lookupMaybe(N('Resources'), PDFDict), r = csQuitarTexto(t, o.conservar ? props(own || padre) : null, est.tr, est.pv);
    const sig = r.s + '\u0002' + firmaHijos(own || padre, r) + '\u0002' + r.conservado + r.quitados;
    if (memoRes.has(sig)) { const h = memoRes.get(sig); memo1.set(clave, h); return h; }
    const p = procesa(t, own || padre, r);
    if (!p.cambio) { Object.assign(sinCambio, {conserva: p.conserva}); memoRes.set(sig, sinCambio); return sinCambio; }
    const ns = cx.flateStream(bytesDe(p.s));
    for (const [k, v] of x.dict.entries()) if (!sinCodif.has(k.decodeText())) ns.dict.set(k, v);
    if (p.res) ns.dict.set(N('Resources'), p.res); else if (own) ns.dict.set(N('Resources'), own);
    st.formas++;
    const h = {obj: ns, ref: cx.register(ns), conserva: p.conserva}; memo1.set(clave, h); memoRes.set(sig, h); return h;
  }
  // Campos de formulario: su valor (/V) solo se borra si TODOS sus widgets están en páginas elegidas; si no, otra página se quedaría con el campo a medias.
  const raizCampo = a => { let f = a; for (let g = 0; f && g < 8; g++) { if (f.get(N('FT'))) return f; f = f.lookupMaybe(N('Parent'), PDFDict); } return null; };
  const widgetsDe = (f, out = [], n = 0) => { const kids = f.lookupMaybe(N('Kids'), PDFArray); if (!kids || n > 8) { out.push(f); return out; } for (let q = 0; q < kids.size(); q++) { const kd = kids.lookupMaybe(q, PDFDict); if (kd) widgetsDe(kd, out, n + 1); } return out; };
  const elegidos = new Set();                              // widgets (diccionarios) que están en las páginas elegidas
  const anotaciones = node => {                            // campos de texto y listas, texto libre y sellos: su apariencia (AP) también es texto
    const an = node.lookupMaybe(N('Annots'), PDFArray); if (!an) return;
    for (let k = 0; k < an.size(); k++) {
      const a = an.lookupMaybe(k, PDFDict); if (!a) continue;
      const tipo = String(a.get(N('Subtype'))); let campo = false;
      if (tipo === '/Widget') { let f = a, ft; for (let g = 0; f && g < 8; g++) { ft = f.get(N('FT')); if (ft) break; f = f.lookupMaybe(N('Parent'), PDFDict); } campo = String(ft) === '/Tx' || String(ft) === '/Ch'; if (!campo) continue; }
      else if (tipo !== '/FreeText' && tipo !== '/Stamp') continue;
      const ap = a.lookupMaybe(N('AP'), PDFDict);
      if (ap) {
        const nap = copiaDict(ap); let cambio = false;
        for (const [k2, v] of ap.entries()) {
          const x = ap.lookup(v), cada = x instanceof PDFStream ? [[null, x]] : x instanceof PDFDict ? [...x.entries()].map(([kk, vv]) => [kk, x.lookup(vv)]) : [];
          let nd = x instanceof PDFDict && !(x instanceof PDFStream) ? copiaDict(x) : null;
          for (const [kk, y] of cada) {
            if (!(y instanceof PDFStream)) continue;
            const h = limpiaStream(y, null, EST0()); if (h.obj === y) continue;
            cambio = true; if (nd) nd.set(kk, h.ref); else nap.set(k2, h.ref);
          }
          if (nd) nap.set(k2, nd);
        }
        if (cambio) a.set(N('AP'), nap);
      }
      if (campo) { const raiz = raizCampo(a); if (raiz && widgetsDe(raiz).every(w => elegidos.has(w))) for (let f = a, g = 0; f && g < 8; f = f.lookupMaybe(N('Parent'), PDFDict), g++) { f.delete(N('V')); f.delete(N('RV')); if (f === raiz) break; } }   // el valor del campo es texto: si no, un visor lo volvería a dibujar
      else if (tipo === '/FreeText') { a.delete(N('Contents')); a.delete(N('RC')); }
    }
  };
  if (o.anot) for (const i of idx) { const an = d.getPage(i).node.lookupMaybe(N('Annots'), PDFArray); if (an) for (let q = 0; q < an.size(); q++) { const w = an.lookupMaybe(q, PDFDict); if (w) elegidos.add(w); } }
  let k = 0;
  for (const i of idx) {
    if (o.cancelado && o.cancelado()) throw Object.assign(new Error('Cancelado. El PDF no cambió.'), {cancelado: true, completo: true});
    const node = d.getPage(i).node, t = contenidoPag(node);
    if (t === null) { st.noLeidos++; continue; }
    const rs = node.Resources ? node.Resources() : node.lookupMaybe(N('Resources'), PDFDict), p = procesa(t, rs, csQuitarTexto(t, o.conservar ? props(rs) : null, false, null));
    if (p.cambio || p.res) {
      node.set(N('Contents'), cx.register(cx.flateStream(bytesDe(p.s))));
      if (p.res) node.set(N('Resources'), p.res);
      st.paginas++;
    }
    if (o.anot) anotaciones(node);
    if (o.alAvanzar) o.alAvanzar(++k);
    if (k % 3 === 0) await new Promise(r => setTimeout(r));   // deja respirar a la interfaz
  }
  limpiarHuerfanos(d);                                      // las fuentes, formas y contenidos antiguos que ya nadie usa no se guardan
  return st;
}
