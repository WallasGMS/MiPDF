'use strict';
// PDF a PDF/A-2b (T13). Un solo recorrido del documento sirve para ARREGLAR y para COMPROBAR: al convertir se arregla lo que se puede; después se vuelve a
// abrir el archivo escrito y se pasa el mismo recorrido sin arreglar nada. Solo si no queda ningún hallazgo se puede decir «PDF/A-2b comprobado por Mi PDF».
// Lo que no se sabe comprobar cuenta como fallo. Las cláusulas son de ISO 19005-2 citadas de memoria; tools/pdfa-prueba.js las contrasta con veraPDF cuando se le indica dónde está.
// El núcleo (PDFA.convertir, PDFA.comprobar) usa pdf-lib y csOps (contenido.js) y también corre en node (tools/pdfa-prueba.js). La parte de pantalla está al final.
const PDFA = (() => {
  const REGLAS = [
    ['estructura', '6.1.2–6.1.4', 'Cabecera, identificador y tabla de referencias'],
    ['cifrado', '6.1.3', 'Sin cifrado'],
    ['filtros', '6.1.7', 'Sin LZW ni datos en archivos externos'],
    ['limites', '6.1.13', 'Límites de la norma (nombres, cadenas, anidamiento, tamaño de página)'],
    ['contenido', '6.2.2', 'Solo operadores y recursos permitidos'],
    ['intencion', '6.2.3', 'Perfil de color de salida (sRGB)'],
    ['color', '6.2.4', 'Colores independientes del dispositivo'],
    ['estado', '6.2.5', 'Estado gráfico permitido'],
    ['imagenes', '6.2.8', 'Imágenes sin interpolación, alternativas ni OPI'],
    ['xobjects', '6.2.9', 'Sin XObjects PostScript ni de referencia'],
    ['transparencia', '6.2.10', 'Transparencia y modos de fusión'],
    ['fuentes', '6.2.11.4', 'Fuentes incrustadas'],
    ['anchos', '6.2.11.5', 'Anchos de letra iguales a los de la fuente'],
    ['cid', '6.2.11.3', 'Fuentes compuestas (CIDToGIDMap, CMap)'],
    ['codificacion', '6.2.11.6', 'Codificación de las fuentes TrueType'],
    ['notdef', '6.2.11.8', 'Ningún carácter sin dibujo (.notdef)'],
    ['anotaciones', '6.3', 'Anotaciones con apariencia y marcas correctas'],
    ['formularios', '6.4', 'Formularios sin XFA ni NeedAppearances'],
    ['firmas', '6.1.12', 'Firmas y permisos'],
    ['acciones', '6.5', 'Sin JavaScript ni acciones prohibidas'],
    ['metadatos', '6.6', 'Metadatos XMP (parte 2, nivel B) iguales a la información del documento'],
    ['adjuntos', '6.8', 'Sin archivos adjuntos'],
    ['capas', '6.9', 'Capas (contenido opcional)'],
    ['documento', '6.10–6.11', 'Otras entradas del documento (presentaciones, requisitos)'],
  ];

  // ---------- perfil ICC v2 sRGB mínimo (matriz y curva), generado aquí: no se descarga nada ----------
  function icc() {
    const u32 = v => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255], u16 = v => [v >>> 8 & 255, v & 255], s15 = v => u32(Math.round(v * 65536) >>> 0), txt = s => [...s].map(c => c.charCodeAt(0));
    const xyz = (x, y, z) => [...txt('XYZ '), 0, 0, 0, 0, ...s15(x), ...s15(y), ...s15(z)];
    const curva = [...txt('curv'), 0, 0, 0, 0, ...u32(1024)];
    for (let i = 0; i < 1024; i++) { const v = i / 1023; curva.push(...u16(Math.round((v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * 65535))); }
    const nombre = 'sRGB (Mi PDF)';
    const desc = [...txt('desc'), 0, 0, 0, 0, ...u32(nombre.length + 1), ...txt(nombre), 0, ...u32(0), ...u32(0), ...u16(0), 0, ...Array(67).fill(0)];
    const cprt = [...txt('text'), 0, 0, 0, 0, ...txt('Sin derechos reservados'), 0];
    const datos = [['desc', desc], ['cprt', cprt], ['wtpt', xyz(.9642, 1, .8249)], ['rXYZ', xyz(.43607, .22249, .01392)], ['gXYZ', xyz(.38515, .71687, .09710)], ['bXYZ', xyz(.14307, .06061, .71410)], ['rTRC', curva], ['gTRC', curva], ['bTRC', curva]];
    let pos = 128 + 4 + datos.length * 12; const tabla = [...u32(datos.length)], cuerpo = [], vistos = new Map();
    for (const [sig, d] of datos) {
      if (!vistos.has(d)) { vistos.set(d, pos); const relleno = (4 - d.length % 4) % 4; cuerpo.push(...d, ...Array(relleno).fill(0)); pos += d.length + relleno; }
      tabla.push(...txt(sig), ...u32(vistos.get(d)), ...u32(d.length));
    }
    const cab = [...u32(pos), 0, 0, 0, 0, ...u32(0x02100000), ...txt('mntrRGB XYZ '), ...u16(2026), ...u16(1), ...u16(1), 0, 0, 0, 0, 0, 0, ...txt('acsp'), ...Array(28).fill(0), ...s15(.9642), ...s15(1), ...s15(.8249), ...Array(48).fill(0)];
    return new Uint8Array([...cab, ...tabla, ...cuerpo]);
  }

  // ---------- fuentes TrueType/OpenType: solo lo que hace falta (hmtx y cmap) ----------
  function sfnt(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = o => String.fromCharCode(...b.subarray(o, o + 4)), tablas = {};
    for (let i = 0; i < v.getUint16(4); i++) { const o = 12 + i * 16; tablas[tag(o)] = v.getUint32(o + 8); }
    for (const t of ['head', 'hhea', 'hmtx', 'maxp']) if (tablas[t] === undefined) throw new Error('falta la tabla ' + t);
    const upm = v.getUint16(tablas.head + 18), nh = v.getUint16(tablas.hhea + 34), n = v.getUint16(tablas.maxp + 4);
    const cmaps = new Map();
    if (tablas.cmap !== undefined) for (let i = 0; i < v.getUint16(tablas.cmap + 2); i++) { const o = tablas.cmap + 4 + i * 8; cmaps.set(v.getUint16(o) + ',' + v.getUint16(o + 2), tablas.cmap + v.getUint32(o + 4)); }
    const gid = (clave, c) => {
      const o = cmaps.get(clave); if (o === undefined) return 0;
      const f = v.getUint16(o);
      if (f === 0) return c < 256 ? b[o + 6 + c] : 0;
      if (f === 6) { const d = c - v.getUint16(o + 6); return d >= 0 && d < v.getUint16(o + 8) ? v.getUint16(o + 10 + d * 2) : 0; }
      if (f === 4) {
        const seg = v.getUint16(o + 6) / 2;
        for (let i = 0; i < seg; i++) {
          if (v.getUint16(o + 14 + i * 2) < c) continue;
          const ini = v.getUint16(o + 16 + seg * 2 + i * 2); if (ini > c) return 0;
          const delta = v.getUint16(o + 16 + seg * 4 + i * 2), ro = o + 16 + seg * 6 + i * 2, rango = v.getUint16(ro);
          if (!rango) return (c + delta) & 65535;
          const g = v.getUint16(ro + rango + (c - ini) * 2); return g ? (g + delta) & 65535 : 0;
        }
        return 0;
      }
      if (f === 12) { for (let i = 0; i < v.getUint32(o + 12); i++) { const g = o + 16 + i * 12; if (c >= v.getUint32(g) && c <= v.getUint32(g + 4)) return v.getUint32(g + 8) + c - v.getUint32(g); } }
      return 0;
    };
    return {n, cmaps, gid, ancho: g => v.getUint16(tablas.hmtx + Math.min(g, nh - 1) * 4) * 1000 / upm};
  }

  // ---------- utilidades de pdf-lib ----------
  const OPERADORES = new Set('b B b* B* BDC BI BMC BT BX c cm CS cs d d0 d1 Do DP EMC ET EX f F f* G g gs h i ID j J K k l m M MP n q Q re RG rg ri s S SC sc SCN scn sh T* Tc Td TD Tf Tj TJ TL Tm Tr Ts Tw Tz v w W W* y \' "'.split(' '));
  const INTENTOS = new Set(['RelativeColorimetric', 'AbsoluteColorimetric', 'Perceptual', 'Saturation']);
  const FUSION = new Set(['Normal', 'Compatible', 'Multiply', 'Screen', 'Overlay', 'Darken', 'Lighten', 'ColorDodge', 'ColorBurn', 'HardLight', 'SoftLight', 'Difference', 'Exclusion', 'Hue', 'Saturation', 'Color', 'Luminosity']);
  const ACCIONES = new Set(['GoTo', 'GoToR', 'GoToE', 'Thread', 'URI', 'Named', 'SubmitForm']);
  const NOMBRADAS = new Set(['NextPage', 'PrevPage', 'FirstPage', 'LastPage']);
  const ANOTS = new Set(['Text', 'Link', 'FreeText', 'Line', 'Square', 'Circle', 'Polygon', 'PolyLine', 'Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Stamp', 'Caret', 'Ink', 'Popup', 'Widget', 'PrinterMark', 'TrapNet', 'Watermark', 'Redact']);

  function utiles(L) {
    const {PDFName, PDFDict, PDFArray, PDFRef, PDFStream, PDFRawStream, PDFNumber, PDFString, PDFHexString} = L;
    const N = s => PDFName.of(s);
    const nom = o => o instanceof PDFName ? o.decodeText() : null;
    const de = (cx, d, k) => d ? cx.lookup(d.get(N(k))) : undefined;
    const dic = o => o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
    const arr = o => o instanceof PDFArray ? o.asArray() : [];
    const num = o => o instanceof PDFNumber ? o.asNumber() : null;
    const texto = o => o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : '';
    const filtros = (cx, d) => { const f = de(cx, d, 'Filter'); return (f instanceof PDFArray ? arr(f).map(x => cx.lookup(x)) : f ? [f] : []).map(nom); };
    const datos = s => s instanceof PDFRawStream ? L.decodePDFRawStream(s).decode() : s.getUnencodedContents ? s.getUnencodedContents() : s.getContents();
    return {N, nom, de, dic, arr, num, texto, filtros, datos, PDFName, PDFDict, PDFArray, PDFRef, PDFStream, PDFRawStream, PDFString, PDFHexString};
  }
  const latin1 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return s; };
  // bytes de una cadena de un content stream, escrita entre paréntesis o en hexadecimal
  function cadena(t) {
    if (t[0] === '<') { const h = t.slice(1, -1).replace(/\s/g, ''), o = []; for (let i = 0; i < h.length; i += 2) o.push(parseInt((h[i] + (h[i + 1] || '0')), 16)); return o; }
    const o = [], s = t.slice(1, -1), E = {n: 10, r: 13, t: 9, b: 8, f: 12};
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c === 92) {
        const x = s[++i];
        if (x >= '0' && x <= '7') { let oc = x; while (oc.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') oc += s[++i]; c = parseInt(oc, 8) & 255; }
        else if (x === '\r') { if (s[i + 1] === '\n') i++; continue; } else if (x === '\n') continue; else c = E[x] !== undefined ? E[x] : x.charCodeAt(0);
      } else if (c === 13) { if (s[i + 1] === '\n') i++; c = 10; }
      o.push(c);
    }
    return o;
  }
  const hexMal = h => /[^0-9a-fA-F\s]/.test(h) || h.replace(/\s/g, '').length % 2 === 1;
  const utf8 = n => { try { new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(n.asString().slice(1).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), c => c.charCodeAt(0))); return true; } catch { return false; } };
  const decNom = t => t.slice(1).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const WIN = () => new TextDecoder('windows-1252'), MAC = () => new TextDecoder('macintosh');

  // ---------- el recorrido ----------
  // arreglar: true = corrige lo corregible. Devuelve {hallazgos: [{regla, pag, msg, via}], cambios: Set} ; via: 'imagen' = se resuelve convirtiendo la página en imagen
  // ('anot' = además sus anotaciones), 'no' = no se puede arreglar.
  function recorrer(L, doc, arreglar, csOps) {
    const U = utiles(L), {N, nom, de, dic, arr, num, filtros} = U, cx = doc.context, cat = doc.catalog;
    const hallazgos = [], cambios = new Set(), vistosH = new Set();
    const falla = (regla, pag, msg, via = 'no') => { const k = regla + '|' + pag + '|' + msg + '|' + via; if (!vistosH.has(k)) { vistosH.add(k); hallazgos.push({regla, pag, msg, via}); } };
    const arregla = (regla, pag, msg, fn) => { if (arreglar) { fn(); cambios.add(msg); } else falla(regla, pag, msg); };
    const quita = (d, k, regla, pag, msg) => { if (d.get(N(k)) !== undefined) arregla(regla, pag, msg, () => d.delete(N(k))); };
    const fuentes = new Map();                            // diccionario de fuente -> {usos: Map(código -> Set de páginas), pags: visibles, todas}
    const vistos = new Map();                             // stream ya recorrido -> páginas
    const separaciones = new Map();

    const espacio = (cs, res, pag, via = 'imagen', hondo = 0) => {   // ¿este espacio de color vale?
      const o = cx.lookup(cs); if (hondo > 8 || !o) return;
      if (o instanceof U.PDFName) {
        const n = nom(o);
        if (n === 'DeviceCMYK' || n === 'CMYK') { if (!(de(cx, dic(de(cx, res, 'ColorSpace')), 'DefaultCMYK'))) falla('color', pag, 'usa CMYK sin perfil (DeviceCMYK)', via); return; }
        if (['DeviceRGB', 'DeviceGray', 'RGB', 'G', 'Pattern'].includes(n)) return;
        const r = dic(de(cx, res, 'ColorSpace')), sub = r && r.get(o);
        if (sub) espacio(sub, res, pag, via, hondo + 1); else falla('contenido', pag, `nombra un espacio de color que no está en sus recursos (${n})`, via);
        return;
      }
      const a = arr(o), t = nom(cx.lookup(a[0]));
      if (t === 'ICCBased') {
        const s = cx.lookup(a[1]);
        try { const b = U.datos(s); if (b.length < 128 || b[8] > 4) falla('color', pag, 'perfil ICC no admitido', via); else if (latin1(b.subarray(16, 20)) === 'CMYK') falla('color', pag, 'usa CMYK con perfil, que Mi PDF no sabe comprobar', via); } catch { falla('color', pag, 'perfil ICC ilegible', via); }
      } else if (t === 'Indexed' || t === 'I') espacio(a[1], res, pag, via, hondo + 1);
      else if (t === 'Pattern') { if (a[1]) espacio(a[1], res, pag, via, hondo + 1); }
      else if (t === 'Separation') {
        const n1 = cx.lookup(a[1]); if (n1 instanceof U.PDFName && !utf8(n1)) falla('limites', pag, 'el nombre de una tinta no está en UTF-8', via);
        const nombre = nom(n1), forma = String(cx.lookup(a[2])) + String(cx.lookup(a[3]) instanceof U.PDFStream ? latin1(cx.lookup(a[3]).getContents()) + cx.lookup(a[3]).dict : cx.lookup(a[3]));
        if (separaciones.has(nombre) && separaciones.get(nombre) !== forma) falla('color', pag, `la tinta «${nombre}» está definida de dos maneras`, via); else separaciones.set(nombre, forma);
        espacio(a[2], res, pag, via, hondo + 1);
      } else if (t === 'DeviceN') falla('color', pag, 'usa un espacio de color DeviceN, que Mi PDF no sabe comprobar', via);
      else if (t !== 'CalGray' && t !== 'CalRGB' && t !== 'Lab') falla('color', pag, `espacio de color desconocido (${t})`, via);
    };

    const estadoGrafico = (g, res, pag, via) => {
      if (!g) return falla('contenido', pag, 'nombra un estado gráfico que no está en sus recursos', via);
      quita(g, 'TR', 'estado', pag, 'Se quitaron funciones de transferencia (TR)');
      const tr2 = g.get(N('TR2')); if (tr2 !== undefined && nom(cx.lookup(tr2)) !== 'Default') arregla('estado', pag, 'Se quitaron funciones de transferencia (TR2)', () => g.delete(N('TR2')));
      quita(g, 'HTP', 'estado', pag, 'Se quitaron ajustes de semitono (HTP)');
      quita(g, 'HT', 'estado', pag, 'Se quitaron ajustes de semitono (HT)');
      const ri = de(cx, g, 'RI'); if (ri && !INTENTOS.has(nom(ri))) arregla('estado', pag, 'Se quitó una intención de color no admitida', () => g.delete(N('RI')));
      const bm = de(cx, g, 'BM'); if (bm) for (const m of (bm instanceof U.PDFArray ? arr(bm).map(x => cx.lookup(x)) : [bm])) if (!FUSION.has(nom(m))) falla('transparencia', pag, 'modo de fusión no admitido', via);
      const sm = dic(de(cx, g, 'SMask')); if (sm) { quita(sm, 'TR', 'estado', pag, 'Se quitaron funciones de transferencia (TR)'); if (sm.get(N('G'))) formulario(sm.get(N('G')), res, pag, via); }
      const f = arr(de(cx, g, 'Font')); if (f.length) falla('contenido', pag, 'fija la fuente desde el estado gráfico, que Mi PDF no sabe comprobar', via);
    };

    const imagen = (d, res, pag, via) => {
      if (String(de(cx, d, 'Interpolate')) === 'true') arregla('imagenes', pag, 'Se desactivó la interpolación de imágenes', () => d.delete(N('Interpolate')));
      quita(d, 'Alternates', 'imagenes', pag, 'Se quitaron versiones alternativas de imagen');
      quita(d, 'OPI', 'imagenes', pag, 'Se quitó información OPI');
      const i = de(cx, d, 'Intent'); if (i && !INTENTOS.has(nom(i))) arregla('imagenes', pag, 'Se quitó una intención de color no admitida', () => d.delete(N('Intent')));
      if (filtros(cx, d).includes('JPXDecode')) falla('imagenes', pag, 'lleva una imagen JPEG 2000, que Mi PDF no sabe comprobar', via);
      if (String(de(cx, d, 'ImageMask')) !== 'true' && d.get(N('ColorSpace'))) espacio(d.get(N('ColorSpace')), res, pag, via);
      const sm = dic(de(cx, d, 'SMask')); if (sm) imagen(sm, res, pag, via);
    };

    const formulario = (ref, resPadre, pag, via) => {
      const s = cx.lookup(ref); if (!(s instanceof U.PDFStream)) return falla('contenido', pag, 'nombra un objeto que no existe', via);
      const d = s.dict, st = nom(de(cx, d, 'Subtype'));
      if (st === 'Image') return imagen(d, resPadre, pag, via);
      if (st === 'PS') return falla('xobjects', pag, 'lleva un XObject PostScript', via);
      quita(d, 'PS', 'xobjects', pag, 'Se quitó PostScript incrustado');
      if (nom(de(cx, d, 'Subtype2')) === 'PS') arregla('xobjects', pag, 'Se quitó PostScript incrustado', () => d.delete(N('Subtype2')));
      quita(d, 'OPI', 'xobjects', pag, 'Se quitó información OPI');
      if (d.get(N('Ref'))) falla('xobjects', pag, 'lleva una referencia a una página de otro archivo', via);
      const g = dic(de(cx, d, 'Group')); if (g && g.get(N('CS'))) espacio(g.get(N('CS')), dic(de(cx, d, 'Resources')), pag, via);
      contenido(s, dic(de(cx, d, 'Resources')), pag, via);
    };

    // recorre un content stream: operadores, recursos que nombra, colores y letras usadas
    function contenido(stream, res, pag, via) {
      const streams = Array.isArray(stream) ? stream : [stream];
      const clave = streams[0]; let ya = vistos.get(clave); if (!ya) vistos.set(clave, ya = new Set()); if (ya.has(pag + via)) return; ya.add(pag + via);
      let s; try { s = streams.map(x => latin1(U.datos(x))).join('\n'); } catch { return falla('contenido', pag, 'hay contenido que no se puede leer (filtro desconocido o dañado)', via); }
      const cat2 = k => dic(de(cx, res, k));
      const recurso = (k, t) => { const d = cat2(k), r = d && d.get(N(decNom(t))); if (!r) falla('contenido', pag, `nombra un recurso que no está en la página (${decNom(t)})`, via); return r; };
      const pila = []; let e = {fuente: null, tr: 0}, q = 0;
      const muestra = (bytes) => {
        const f = e.fuente; if (!f) return;
        let u = fuentes.get(f); if (!u) fuentes.set(f, u = {codigos: new Map(), visibles: new Map()});
        const dos = nom(de(cx, f, 'Subtype')) === 'Type0';
        for (let i = 0; i < bytes.length; i += dos ? 2 : 1) { const c = dos ? (bytes[i] << 8 | (bytes[i + 1] || 0)) : bytes[i]; (u.codigos.get(c) || u.codigos.set(c, new Set()).get(c)).add(pag + '|' + via); }
        if (e.tr !== 3 && bytes.length) u.visibles.set(pag + '|' + via, [pag, via]);
      };
      for (const o of csOps(s)) {
        const a = o.a;
        if (!OPERADORES.has(o.op)) { falla('contenido', pag, `operador no admitido (${o.op.slice(0, 12)})`, via); continue; }
        if (a.some(t => (t[0] === '<' && t[1] !== '<' && hexMal(t.slice(1, -1))) || (t[0] === '[' && (t.replace(/\((?:\\[\s\S]|[^\\()])*\)/g, '').match(/<[^<>]*>/g) || []).some(h => hexMal(h.slice(1, -1)))))) falla('limites', pag, 'una cadena hexadecimal mal formada', via);
        switch (o.op) {
          case 'q': pila.push({...e}); if (++q > 28) falla('limites', pag, 'más de 28 niveles de q anidados', via); break;
          case 'Q': e = pila.pop() || e; q = Math.max(0, q - 1); break;
          case 'Tf': { const r = recurso('Font', a[0] || '/'); e.fuente = dic(cx.lookup(r)) || null; break; }
          case 'Tr': e.tr = +a[0] || 0; break;
          case 'Tj': case "'": muestra(cadena(a[0] || '()')); break;
          case '"': muestra(cadena(a[2] || '()')); break;
          case 'TJ': for (const t of (a[0] || '').match(/\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)|<[0-9a-fA-F\s]*>/g) || []) muestra(cadena(t)); break;
          case 'k': case 'K': espacio(N('DeviceCMYK'), res, pag, via); break;
          case 'cs': case 'CS': espacio(N(decNom(a[0] || '/')), res, pag, via); break;
          case 'ri': if (!INTENTOS.has(decNom(a[0] || '/'))) falla('contenido', pag, 'intención de color no admitida', via); break;
          case 'gs': estadoGrafico(dic(cx.lookup(recurso('ExtGState', a[0] || '/'))), res, pag, via); break;
          case 'Do': { const r = recurso('XObject', a[0] || '/'); if (r) formulario(r, res, pag, via); break; }
          case 'sh': { const r = recurso('Shading', a[0] || '/'), d = dic(cx.lookup(r)); if (d) espacio(d.get(N('ColorSpace')), res, pag, via); break; }
          case 'scn': case 'SCN': {
            const u = a[a.length - 1]; if (!u || u[0] !== '/') break;
            const r = recurso('Pattern', u), p = cx.lookup(r), d = dic(p); if (!d) break;
            if (num(de(cx, d, 'PatternType')) === 1) contenido(p, dic(de(cx, d, 'Resources')), pag, via);
            else { const sh = dic(de(cx, d, 'Shading')); if (sh) espacio(sh.get(N('ColorSpace')), res, pag, via); const g = dic(de(cx, d, 'ExtGState')); if (g) estadoGrafico(g, res, pag, via); }
            break;
          }
          case 'BI': {
            const v = {}; for (let i = 0; i + 1 < o.dict.length; i += 2) v[decNom(o.dict[i])] = o.dict[i + 1];
            if (/true/.test(v.I || v.Interpolate || '')) falla('imagenes', pag, 'imagen en línea con interpolación', via);
            if (/LZW/.test(v.F || v.Filter || '')) falla('filtros', pag, 'imagen en línea comprimida con LZW', via);
            const cs = v.CS || v.ColorSpace; if (cs) { if (cs[0] === '/') espacio(N(decNom(cs)), res, pag, via); else if (/CMYK/.test(cs)) falla('color', pag, 'imagen en línea en CMYK', via); }
            break;
          }
        }
      }
    }

    // ----- fuentes -----
    const revisaFuente = (f, u) => {
      const st = nom(de(cx, f, 'Subtype')), base = nom(de(cx, f, 'BaseFont')) || st || '?';
      const donde = m => [...m].map(x => x.split('|'));
      const enVisibles = (regla, msg) => { for (const [pag, via] of u.visibles.values()) falla(regla, pag, msg, via); };
      if (st === 'Type3') {
        const res = dic(de(cx, f, 'Resources')), cp = dic(de(cx, f, 'CharProcs'));
        if (cp) for (const [, r] of cp.entries()) { const s = cx.lookup(r); for (const [pag, via] of u.visibles.values()) contenido(s, res, pag, via); }
        return;
      }
      const bf = f.get(N('BaseFont')); if (bf instanceof U.PDFName && !utf8(bf)) enVisibles('limites', 'el nombre de una fuente no está en UTF-8');
      if (!u.visibles.size) return;                        // solo texto invisible (modo 3): la norma no exige incrustar
      if (st !== 'Type0') { const ini = num(de(cx, f, 'FirstChar')), fin = num(de(cx, f, 'LastChar')); if (ini === null || fin === null || arr(de(cx, f, 'Widths')).length !== fin - ini + 1) enVisibles('anchos', `la fuente «${base}» no declara bien sus anchos`); }
      const d = st === 'Type0' ? dic(cx.lookup(arr(de(cx, f, 'DescendantFonts'))[0])) : f, fd = dic(de(cx, d, 'FontDescriptor'));
      const f2 = de(cx, fd, 'FontFile2'), f3 = de(cx, fd, 'FontFile3'), f1 = de(cx, fd, 'FontFile');
      if (!f1 && !f2 && !f3) return enVisibles('fuentes', `la fuente «${base}» no está incrustada`);
      if (fd.get(N('CharSet'))) arregla('fuentes', 0, 'Se quitó la lista de caracteres de una fuente (CharSet)', () => fd.delete(N('CharSet')));
      if (fd.get(N('CIDSet'))) arregla('fuentes', 0, 'Se quitó la lista de caracteres de una fuente (CIDSet)', () => fd.delete(N('CIDSet')));
      const sf = f2 || (f3 && nom(de(cx, f3.dict, 'Subtype')) === 'OpenType' ? f3 : null);
      if (!sf) return enVisibles('anchos', `no sé comprobar la fuente «${base}» (Type 1 o CFF)`);
      let t; try { t = sfnt(U.datos(sf)); } catch { return enVisibles('anchos', `no sé leer la fuente «${base}»`); }
      const malo = (regla, c, msg) => { for (const [pag, via] of donde(u.codigos.get(c))) falla(regla, +pag, msg, via); };
      if (st === 'Type0') {
        const enc = nom(de(cx, f, 'Encoding'));
        if (enc !== 'Identity-H' && enc !== 'Identity-V') return enVisibles('cid', `no sé comprobar la codificación de la fuente «${base}»`);
        const tipo = nom(de(cx, d, 'Subtype'));
        let mapa = null;
        if (tipo === 'CIDFontType2') {
          const m = de(cx, d, 'CIDToGIDMap');
          if (!m) arregla('cid', 0, 'Se añadió CIDToGIDMap a las fuentes compuestas', () => d.set(N('CIDToGIDMap'), N('Identity')));
          else if (m instanceof U.PDFStream) mapa = U.datos(m);
        }
        const dw = num(de(cx, d, 'DW')) ?? 1000, W = new Map(), a = arr(de(cx, d, 'W')).map(x => cx.lookup(x));
        for (let i = 0; i < a.length;) { const c = num(a[i]); if (a[i + 1] instanceof U.PDFArray) { arr(a[i + 1]).forEach((w, k) => W.set(c + k, num(cx.lookup(w)))); i += 2; } else { for (let k = c; k <= num(a[i + 1]); k++) W.set(k, num(a[i + 2])); i += 3; } }
        for (const c of u.codigos.keys()) {
          const g = mapa ? (mapa[c * 2] << 8 | mapa[c * 2 + 1]) : c;
          if (!g || g >= t.n) malo('notdef', c, `la fuente «${base}» dibuja un carácter que no tiene (.notdef)`);
          else if (Math.abs((W.has(c) ? W.get(c) : dw) - t.ancho(g)) > 1.5) malo('anchos', c, `los anchos de la fuente «${base}» no coinciden con los que declara el PDF`);
        }
        return;
      }
      if (st !== 'TrueType') return enVisibles('codificacion', `no sé comprobar la fuente «${base}» (${st} con fuente TrueType)`);
      const simbolica = !!((num(de(cx, fd, 'Flags')) || 0) & 4), enc = de(cx, f, 'Encoding'), en = nom(enc);
      let dec = null;
      if (simbolica && t.cmaps.size > 1 && !t.cmaps.has('3,0')) return enVisibles('codificacion', `la fuente simbólica «${base}» no tiene la tabla de caracteres que pide la norma`);
      if (simbolica) { if (enc) return enVisibles('codificacion', `la fuente simbólica «${base}» declara una codificación`); }
      else if (en === 'WinAnsiEncoding') dec = WIN(); else if (en === 'MacRomanEncoding') dec = MAC();
      else return enVisibles('codificacion', `la fuente «${base}» usa una codificación que Mi PDF no sabe comprobar`);
      const W = arr(de(cx, f, 'Widths')).map(x => num(cx.lookup(x))), ini = num(de(cx, f, 'FirstChar')) || 0, falta = num(de(cx, fd, 'MissingWidth')) || 0;
      for (const c of u.codigos.keys()) {
        let g;
        if (simbolica) g = t.gid('3,0', 0xF000 + c) || t.gid('3,0', c) || t.gid('1,0', c);
        else { const uni = dec.decode(new Uint8Array([c])).codePointAt(0); g = t.gid('3,1', uni) || (en === 'MacRomanEncoding' ? t.gid('1,0', c) : 0); }
        if (!g) malo('notdef', c, `la fuente «${base}» dibuja un carácter que no tiene (.notdef)`);
        else if (Math.abs((W[c - ini] ?? falta) - t.ancho(g)) > 1.5) malo('anchos', c, `los anchos de la fuente «${base}» no coinciden con los que declara el PDF`);
      }
    };

    // ----- documento -----
    const paginas = doc.getPages();
    const acro = dic(de(cx, cat, 'AcroForm'));
    if (acro) {
      quita(acro, 'XFA', 'formularios', 0, 'Se quitó el formulario XFA (queda el formulario normal)');
      if (String(de(cx, acro, 'NeedAppearances')) === 'true') arregla('formularios', 0, 'Se quitó NeedAppearances', () => acro.delete(N('NeedAppearances')));
    }
    if (String(de(cx, cat, 'NeedsRendering')) === 'true') falla('formularios', 0, 'es un formulario XFA dinámico: su contenido solo lo genera Adobe');
    quita(cat, 'NeedsRendering', 'formularios', 0, 'Se quitó NeedsRendering');
    for (const [k, msg] of [['Requirements', 'Se quitaron los requisitos del documento'], ['Collection', 'Se quitó la colección de archivos (portafolio)']]) quita(cat, k, 'documento', 0, msg);
    const perms = dic(de(cx, cat, 'Perms')); if (perms) for (const k of perms.keys()) if (!['UR3', 'DocMDP'].includes(nom(k))) arregla('firmas', 0, 'Se quitaron permisos no admitidos', () => perms.delete(k));
    const nombres = dic(de(cx, cat, 'Names'));
    if (nombres) {
      quita(nombres, 'JavaScript', 'acciones', 0, 'Se quitó el JavaScript del documento');
      quita(nombres, 'EmbeddedFiles', 'adjuntos', 0, 'Se quitaron los archivos adjuntos (no puedo comprobar que sean PDF/A)');
      quita(nombres, 'AlternatePresentations', 'documento', 0, 'Se quitaron presentaciones alternativas');
      quita(nombres, 'Renditions', 'documento', 0, 'Se quitó contenido multimedia');
    }
    const ocp = dic(de(cx, cat, 'OCProperties'));
    if (ocp) {
      const configs = [dic(de(cx, ocp, 'D')), ...arr(de(cx, ocp, 'Configs')).map(x => dic(cx.lookup(x)))].filter(Boolean), ocgs = arr(de(cx, ocp, 'OCGs'));
      const usados = new Set();
      configs.forEach((c, i) => {
        const nombre = U.texto(de(cx, c, 'Name'));
        if (nombre && usados.has(nombre)) arregla('capas', 0, 'Se renombraron configuraciones de capas repetidas', () => c.set(N('Name'), L.PDFHexString.fromText(nombre + ' ' + (i + 1))));
        usados.add(nombre);
        quita(c, 'AS', 'capas', 0, 'Se quitó el cambio automático de capas');
        if (!U.texto(de(cx, c, 'Name'))) arregla('capas', 0, 'Se puso nombre a la configuración de capas', () => c.set(N('Name'), L.PDFHexString.fromText(i ? 'Capas ' + i : 'Capas')));
        const o = de(cx, c, 'Order'); if (!o) return;
        const dentro = new Set(), mira = x => { if (x instanceof U.PDFRef) dentro.add(String(x)); const v = cx.lookup(x); if (v instanceof U.PDFArray) arr(v).forEach(mira); }; mira(o);
        const sin = ocgs.filter(g => !dentro.has(String(g)));
        if (sin.length) arregla('capas', 0, 'Se completó el orden de las capas', () => sin.forEach(g => o.push(g)));
      });
    }

    paginas.forEach((p, i) => {
      const pag = i + 1, nodo = p.node;
      const caja = p.getMediaBox(), w = Math.abs(caja.width), h = Math.abs(caja.height);
      if (w < 3 || h < 3 || w > 14400 || h > 14400) falla('limites', pag, 'tamaño de página fuera de los límites de la norma');
      quita(nodo, 'PresSteps', 'documento', pag, 'Se quitaron pasos de presentación');
      const res = nodo.Resources() || cx.obj({}), g = dic(de(cx, nodo, 'Group'));
      if (g && g.get(N('CS'))) espacio(g.get(N('CS')), res, pag);
      const cont = nodo.Contents(), partes = cont instanceof U.PDFArray ? arr(cont).map(x => cx.lookup(x)) : cont ? [cont] : [];
      if (partes.length) contenido(partes, res, pag, 'imagen');

      const anots = nodo.Annots(); if (!anots) return;
      for (let k = anots.size() - 1; k >= 0; k--) {
        const a = dic(cx.lookup(anots.get(k))); const fuera = (regla, msg) => arregla(regla, pag, msg, () => anots.remove(k));
        if (!a) { fuera('anotaciones', 'Se quitaron anotaciones dañadas'); continue; }
        const st = nom(de(cx, a, 'Subtype'));
        if (st === 'FileAttachment') { fuera('adjuntos', 'Se quitaron los archivos adjuntos (no puedo comprobar que sean PDF/A)'); continue; }
        if (!ANOTS.has(st)) { fuera('anotaciones', `Se quitaron anotaciones no admitidas (${st})`); continue; }
        if (st === 'Widget') { quita(a, 'A', 'formularios', pag, 'Se quitaron las acciones de los campos'); }
        const col = arr(de(cx, a, 'C')); if (col.length === 4) arregla('anotaciones', pag, 'Se quitó el color CMYK de una anotación', () => a.delete(N('C')));
        if (arr(de(cx, a, 'IC')).length === 4) arregla('anotaciones', pag, 'Se quitó el color CMYK de una anotación', () => a.delete(N('IC')));
        if (st === 'Popup') continue;
        const flags = num(de(cx, a, 'F')) || 0;
        if (flags & (1 | 2 | 32) && !(flags & 4)) { if (st !== 'Widget') { fuera('anotaciones', 'Se quitaron anotaciones que estaban ocultas'); continue; } }
        let quiero = (flags | 4) & ~(1 | 2 | 32 | 256);
        if (st === 'Text') quiero |= 8 | 16;
        if (quiero !== flags || !a.get(N('F'))) arregla('anotaciones', pag, 'Se corrigieron las marcas (flags) de las anotaciones', () => a.set(N('F'), cx.obj(quiero)));
        const ap = dic(de(cx, a, 'AP'));
        if (ap) { quita(ap, 'R', 'anotaciones', pag, 'Se quitaron apariencias alternativas'); quita(ap, 'D', 'anotaciones', pag, 'Se quitaron apariencias alternativas'); }
        const r = arr(de(cx, a, 'Rect')).map(x => num(cx.lookup(x))), nulo = r.length === 4 && (r[0] === r[2] || r[1] === r[3]);
        const n = ap && ap.get(N('N'));
        if (!n) { if (st !== 'Link' && !nulo) falla('anotaciones', pag, `una anotación (${st}) no tiene apariencia`, 'anot'); continue; }
        const v = cx.lookup(n);
        const esBoton = st === 'Widget' && campoDe(a) === 'Btn';
        if (v instanceof U.PDFStream) { if (esBoton) falla('anotaciones', pag, 'un botón con la apariencia mal formada', 'anot'); else formulario(n, res, pag, 'anot'); }
        else if (v instanceof U.PDFDict) { if (!esBoton) falla('anotaciones', pag, 'una anotación con la apariencia mal formada', 'anot'); for (const [, s] of v.entries()) formulario(s, res, pag, 'anot'); }
      }
    });
    function campoDe(a) { for (let d = a, i = 0; d && i < 20; d = dic(de(cx, d, 'Parent')), i++) { const t = nom(de(cx, d, 'FT')); if (t) return t; } return null; }

    for (const [f, u] of [...fuentes]) revisaFuente(f, u);

    // ----- todos los objetos que quedan colgando del documento: acciones, filtros, adjuntos, metadatos sueltos, límites -----
    const alc = alcanzables(U, cx);
    const accionMala = o => {
      const d = dic(cx.lookup(o)); if (!d) return null;
      const s = nom(de(cx, d, 'S')); if (!s) return null;
      if (!ACCIONES.has(s) || (s === 'Named' && !NOMBRADAS.has(nom(de(cx, d, 'N'))))) return s;
      const nx = d.get(N('Next')); if (nx) { const v = cx.lookup(nx); for (const x of v instanceof U.PDFArray ? arr(v) : [nx]) { const m = accionMala(x); if (m) return m; } }
      return null;
    };
    const hechos = new Set();
    const mira = (o, hondo) => {
      if (o instanceof U.PDFName) { if (o.asString().length > 128) falla('limites', 0, 'un nombre de más de 127 bytes'); return; }
      if (o instanceof U.PDFHexString && hexMal(o.asString())) arregla('limites', 0, 'Se corrigieron cadenas hexadecimales mal formadas', () => { const h = o.asString().replace(/[^0-9a-fA-F]/g, ''); o.value = h.length % 2 ? h + '0' : h; });
      if (o instanceof L.PDFNumber && Number.isInteger(o.asNumber()) && Math.abs(o.asNumber()) > 2147483647) falla('limites', 0, 'un número fuera de los límites de la norma');
      if (o instanceof U.PDFString || o instanceof U.PDFHexString) { if (o.asBytes().length > 32767) falla('limites', 0, 'una cadena de más de 32.767 bytes'); return; }
      if (o instanceof U.PDFRef || hondo > 60 || hechos.has(o)) return;
      if (o instanceof U.PDFArray) { for (const x of arr(o)) mira(x, hondo + 1); return; }
      const d = dic(o); if (!d) return; hechos.add(o);
      for (const k of d.keys()) if (k.asString().length > 128) falla('limites', 0, 'un nombre de más de 127 bytes');
      if (d.get(N('FT'))) quita(d, 'A', 'formularios', 0, 'Se quitaron las acciones de los campos');
      quita(d, 'AA', 'acciones', 0, 'Se quitaron las acciones automáticas (AA)');
      quita(d, 'AF', 'adjuntos', 0, 'Se quitaron los archivos asociados');
      if (d !== cat && d.get(N('Metadata'))) arregla('metadatos', 0, 'Se quitaron metadatos sueltos de páginas o imágenes', () => d.delete(N('Metadata')));
      for (const k of ['A', 'OpenAction', 'PA']) { const v = d.get(N(k)); if (v === undefined) continue; const m = accionMala(v); if (m) arregla('acciones', 0, m === 'JavaScript' ? 'Se quitó JavaScript' : `Se quitaron acciones no admitidas (${m})`, () => d.delete(N(k))); }
      if (d.get(N('EF'))) arregla('adjuntos', 0, 'Se quitaron los archivos adjuntos (no puedo comprobar que sean PDF/A)', () => d.delete(N('EF')));
      if (o instanceof U.PDFStream) {
        if (d.get(N('F')) || d.get(N('FFilter')) || d.get(N('FDecodeParms'))) { if (nom(de(cx, d, 'Type')) !== 'Annot') falla('filtros', 0, 'hay datos guardados en un archivo externo'); }
        const fs = filtros(cx, d);
        if (fs.includes('Crypt')) falla('filtros', 0, 'hay un filtro de cifrado');
        if (fs.includes('LZWDecode')) {
          if (fs.length === 1 && o instanceof U.PDFRawStream) arregla('filtros', 0, 'Se recomprimieron datos LZW', () => {
            const dp = dic(de(cx, d, 'DecodeParms')), crudo = U.datos(o);   // el predictor (DecodeParms) sigue valiendo con Flate
            o.contents = cx.flateStream(crudo).getContents(); d.set(N('Filter'), N('FlateDecode')); d.set(N('Length'), cx.obj(o.contents.length)); if (dp) dp.delete(N('EarlyChange'));
          });
          else falla('filtros', 0, 'hay datos comprimidos con LZW que no sé recomprimir');
        }
      }
      for (const [, v] of d.entries()) mira(v, hondo + 1);
    };
    for (const o of alc.values()) mira(o, 0);
    return {hallazgos, cambios};
  }

  // objetos alcanzables desde el catálogo y la información del documento
  function alcanzables(U, cx) {
    const out = new Map(), cola = [cx.trailerInfo.Root, cx.trailerInfo.Info].filter(Boolean);
    while (cola.length) {
      const o = cola.pop();
      if (o instanceof U.PDFRef) { if (out.has(o)) continue; const v = cx.lookup(o); if (v === undefined) continue; out.set(o, v); cola.push(v); continue; }
      if (o instanceof U.PDFArray) { for (const x of o.asArray()) cola.push(x); continue; }
      const d = U.dic(o); if (d) for (const [, v] of d.entries()) cola.push(v);
    }
    return out;
  }

  // ---------- metadatos ----------
  const CLAVES = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'];
  const limpia = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').trim();
  const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fechaXmp = f => f.toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const fechaPdf = f => 'D:' + f.toISOString().replace(/[-:T]/g, '').slice(0, 14) + "+00'00'";
  function xmpDe(i) {
    const alt = (t, v) => v ? `<dc:${t}><rdf:Alt><rdf:li xml:lang="x-default">${xml(v)}</rdf:li></rdf:Alt></dc:${t}>` : '';
    const s = (t, v) => v ? `<${t}>${xml(v)}</${t}>` : '';
    return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
<pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance><dc:format>application/pdf</dc:format>
${alt('title', i.Title)}${i.Author ? `<dc:creator><rdf:Seq><rdf:li>${xml(i.Author)}</rdf:li></rdf:Seq></dc:creator>` : ''}${alt('description', i.Subject)}
${s('pdf:Keywords', i.Keywords)}${s('pdf:Producer', i.Producer)}${s('xmp:CreatorTool', i.Creator)}${s('xmp:CreateDate', i.creada && fechaXmp(i.creada))}${s('xmp:ModifyDate', fechaXmp(i.cambiada))}${s('xmp:MetadataDate', fechaXmp(i.cambiada))}
</rdf:Description></rdf:RDF></x:xmpmeta>\n${(' '.repeat(99) + '\n').repeat(20)}<?xpacket end="w"?>`;
  }
  function metadatos(L, doc, cambios) {
    const U = utiles(L), {N} = U, cx = doc.context, viejo = cx.trailerInfo.Info && cx.lookup(cx.trailerInfo.Info);
    const i = {}; let otras = 0;
    if (viejo instanceof U.PDFDict) for (const [k, v] of viejo.entries()) {
      const n = U.nom(k), t = U.texto(cx.lookup(v));
      if (CLAVES.includes(n)) { const x = limpia(t); if (/(^|\s)([a-z]:\\|\\\\|\/(users|home)\/)/i.test(x)) cambios.add(`Se quitó «${n}» porque contenía una ruta del equipo`); else if (x) i[n] = x; }
      else if (n !== 'CreationDate' && n !== 'ModDate') otras++;
    }
    if (otras) cambios.add('Se quitaron propiedades propias del documento que no se pueden reflejar en los metadatos');
    let creada = null; try { creada = doc.getCreationDate() || null; } catch {}
    i.creada = creada && !isNaN(creada) ? new Date(Math.floor(creada.getTime() / 1000) * 1000) : null;
    i.cambiada = new Date(Math.floor(Date.now() / 1000) * 1000);
    const info = cx.obj({});
    for (const k of CLAVES) if (i[k]) info.set(N(k), L.PDFHexString.fromText(i[k]));
    if (i.creada) info.set(N('CreationDate'), L.PDFString.of(fechaPdf(i.creada)));
    info.set(N('ModDate'), L.PDFString.of(fechaPdf(i.cambiada)));
    cx.trailerInfo.Info = cx.register(info);
    const bytes = new TextEncoder().encode(xmpDe(i));
    const stm = L.PDFRawStream.of(cx.obj({Type: 'Metadata', Subtype: 'XML', Length: bytes.length}), bytes);
    doc.catalog.set(N('Metadata'), cx.register(stm));
    cambios.add('Se escribieron los metadatos XMP de PDF/A-2b, iguales a la información del documento');
  }

  // comprobaciones de lo que el conversor AÑADE (perfil, XMP, Info) y de la forma del archivo
  function comprobarArchivo(L, doc, bytes, falla) {
    const U = utiles(L), {N, nom, de, dic, arr, texto} = U, cx = doc.context, cat = doc.catalog, t = latin1(bytes);
    if (!/^%PDF-1\.[0-7](\r\n|\r|\n)%[\x80-\xff]{4}/.test(t)) falla('estructura', 'la cabecera no lleva la marca binaria');
    if (!/%%EOF[\r\n]?$/.test(t)) falla('estructura', 'hay datos después del final del archivo');
    const x = /startxref\s+(\d+)\s+%%EOF[\r\n]?$/.exec(t);
    if (!x || !/^xref\r?\n\d+ \d+\r?\n/.test(t.substr(+x[1], 40))) falla('estructura', 'la tabla de referencias no tiene la forma clásica');
    const id = cx.lookup(cx.trailerInfo.ID); if (!(id instanceof U.PDFArray) || id.size() !== 2) falla('estructura', 'falta el identificador del archivo (/ID)');
    if (cx.trailerInfo.Encrypt) falla('cifrado', 'el archivo está cifrado');
    const oi = arr(de(cx, cat, 'OutputIntents')).map(o => dic(cx.lookup(o))).find(d => d && nom(de(cx, d, 'S')) === 'GTS_PDFA1');
    const perfil = oi && de(cx, oi, 'DestOutputProfile');
    let bien = false; try { const b = U.datos(perfil); bien = b.length > 128 && latin1(b.subarray(36, 40)) === 'acsp' && latin1(b.subarray(16, 20)) === 'RGB ' && b[8] === 2; } catch {}
    if (!bien) falla('intencion', 'falta el perfil sRGB de salida');
    if (arr(de(cx, cat, 'OutputIntents')).some(o => { const d = dic(cx.lookup(o)); return d && d.get(N('DestOutputProfile')) && String(d.get(N('DestOutputProfile'))) !== String(oi && oi.get(N('DestOutputProfile'))); })) falla('intencion', 'hay perfiles de salida distintos');
    const m = de(cx, cat, 'Metadata'), info = dic(cx.lookup(cx.trailerInfo.Info));
    if (!(m instanceof U.PDFStream)) return falla('metadatos', 'faltan los metadatos XMP');
    if (m.dict.get(N('Filter'))) falla('metadatos', 'los metadatos están comprimidos');
    const s = new TextDecoder().decode(U.datos(m));
    if (!/<pdfaid:part>2<\/pdfaid:part>/.test(s) || !/<pdfaid:conformance>B<\/pdfaid:conformance>/.test(s)) falla('metadatos', 'el XMP no identifica PDF/A-2b');
    if (/<\?xpacket begin=[^>]*\b(bytes|encoding)=/.test(s)) falla('metadatos', 'la cabecera del XMP lleva atributos no admitidos');
    const sin = v => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const enXmp = re => { const r = re.exec(s); return r ? sin(r[1]) : ''; };
    const pares = {Title: /<dc:title><rdf:Alt><rdf:li[^>]*>([^<]*)/, Author: /<dc:creator><rdf:Seq><rdf:li>([^<]*)/, Subject: /<dc:description><rdf:Alt><rdf:li[^>]*>([^<]*)/, Keywords: /<pdf:Keywords>([^<]*)/, Producer: /<pdf:Producer>([^<]*)/, Creator: /<xmp:CreatorTool>([^<]*)/};
    for (const [k, re] of Object.entries(pares)) if (texto(de(cx, info, k)) !== enXmp(re)) falla('metadatos', `«${k}» no coincide entre la información del documento y el XMP`);
    for (const [k, tag] of [['CreationDate', 'CreateDate'], ['ModDate', 'ModifyDate']]) {
      const a = texto(de(cx, info, k)), b = enXmp(new RegExp(`<xmp:${tag}>([^<]*)`));
      if (a.replace(/\D/g, '').slice(0, 14) !== b.replace(/\D/g, '').slice(0, 14)) falla('metadatos', `«${k}» no coincide entre la información del documento y el XMP`);
    }
  }

  const informe = hallazgos => REGLAS.map(([id, clausula, texto]) => ({id, clausula, texto, ok: !hallazgos.some(h => h.regla === id), fallos: hallazgos.filter(h => h.regla === id)}));

  // Comprueba un archivo YA ESCRITO, sin cambiar nada. -> {ok, hallazgos, informe}
  async function comprobar(L, bytes, csOps) {
    let hallazgos = [];
    try {
      const doc = await L.PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true});
      const falla = (regla, msg) => hallazgos.push({regla, pag: 0, msg, via: 'no'});
      if (doc.context.trailerInfo.Encrypt) falla('cifrado', 'el archivo está cifrado');
      else { comprobarArchivo(L, doc, bytes, falla); hallazgos.push(...recorrer(L, doc, false, csOps).hallazgos); }
    } catch (e) { hallazgos = [{regla: 'estructura', pag: 0, msg: 'no se pudo leer el archivo: ' + e.message, via: 'no'}]; }
    return {ok: !hallazgos.length, hallazgos, informe: informe(hallazgos)};
  }

  // ¿Lleva firmas digitales? (dejan de valer al convertir: hay que preguntar antes)
  function firmas(L, doc) {
    const U = utiles(L), cx = doc.context; let n = 0;
    for (const [, o] of cx.enumerateIndirectObjects()) { const d = U.dic(o); if (d && U.nom(U.de(cx, d, 'FT')) === 'Sig' && d.get(U.N('V'))) n++; }
    return n;
  }

  // Redibuja con la fuente incrustada los campos cuya apariencia falta o usa una fuente sin incrustar. Devuelve las páginas tocadas.
  async function campos(L, doc, fuente, cambios) {
    const U = utiles(L), {N, nom, de, dic} = U, cx = doc.context, tocadas = new Set();
    const acro = dic(de(cx, doc.catalog, 'AcroForm')); if (!acro) return tocadas;
    let form; try { form = doc.getForm(); } catch { return tocadas; }
    const todos = String(de(cx, acro, 'NeedAppearances')) === 'true';
    const sinIncrustar = ap => {
      const r = ap && dic(de(cx, ap.dict || ap, 'Resources')), fs = r && dic(de(cx, r, 'Font')); if (!fs) return false;
      return fs.entries().some(([, f]) => { const d = dic(cx.lookup(f)); if (!d || nom(de(cx, d, 'Subtype')) === 'Type0') return false; const fd = dic(de(cx, d, 'FontDescriptor')); return !fd || !['FontFile', 'FontFile2', 'FontFile3'].some(k => fd.get(N(k))); });
    };
    const pagDe = w => { const i = doc.getPages().findIndex(p => { const a = p.node.Annots(); return a && a.asArray().some(x => cx.lookup(x) === w.dict); }); return i + 1; };
    for (const f of form.getFields()) {
      if (f instanceof L.PDFSignature) continue;
      const ws = f.acroField.getWidgets();
      const texto = f instanceof L.PDFTextField || f instanceof L.PDFDropdown || f instanceof L.PDFOptionList || f instanceof L.PDFButton;
      const hace = ws.some(w => { const ap = dic(de(cx, w.dict, 'AP')), n = ap && de(cx, ap, 'N'); return !n || (texto && (todos || sinIncrustar(n))); });
      if (!hace) continue;
      try {
        if (f instanceof L.PDFCheckBox || f instanceof L.PDFRadioGroup) f.updateAppearances();
        else if (texto && !(f instanceof L.PDFButton)) f.updateAppearances(fuente);
        else continue;
        for (const w of ws) tocadas.add(pagDe(w));
        cambios.add('Se redibujaron campos de formulario con una fuente incrustada');
      } catch {}                                          // queda sin arreglar: el recorrido lo verá
    }
    return tocadas;
  }

  // op = {csOps, fontkit, fuente: bytes de NotoSans, imagenes: Map(pag -> {jpg | flate (RGB) + ancho y alto, caja:{x,y,w,h}, anots:bool, textos:[{s, m:[a,b,c,d,e,f], w}]}), quitarFirmas}
  // -> {ok, bytes?, pendientes, hallazgos, cambios, informe, redibujadas, firmas}
  async function convertir(L, bytes, op) {
    const U = utiles(L), {N, nom, de, dic} = U;
    const doc = await L.PDFDocument.load(bytes, {updateMetadata: false, ignoreEncryption: true}), cx = doc.context, cambios = new Set();
    if (cx.trailerInfo.Encrypt) throw new Error('El PDF sigue cifrado: no se puede convertir.');
    const nf = firmas(L, doc);
    if (nf && !op.quitarFirmas) return {ok: false, firmas: nf, hallazgos: [{regla: 'firmas', pag: 0, msg: 'el PDF está firmado', via: 'no'}], cambios: [], pendientes: [], informe: []};
    doc.registerFontkit(op.fontkit);
    let noto = null; const fuente = async () => noto || (noto = await doc.embedFont(op.fuente, {subset: true}));
    if (nf) {
      for (const [, o] of cx.enumerateIndirectObjects()) { const d = dic(o); if (d && nom(de(cx, d, 'FT')) === 'Sig') d.delete(N('V')); }
      doc.catalog.delete(N('Perms')); const a = dic(de(cx, doc.catalog, 'AcroForm')); if (a) a.delete(N('SigFlags'));
      cambios.add(`Se quitó ${nf === 1 ? 'la firma digital' : nf + ' firmas digitales'}: al convertir dejaba de valer`);
    }
    // páginas que la persona aceptó convertir en imagen
    let sinLetra = 0;
    for (const [pag, im] of op.imagenes || []) {
      const p = doc.getPage(pag - 1), f = await fuente();
      const ref = im.jpg ? (await doc.embedJpg(im.jpg)).ref : cx.register(L.PDFRawStream.of(cx.obj({Type: 'XObject', Subtype: 'Image', Width: im.ancho, Height: im.alto, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', Filter: 'FlateDecode', Length: im.flate.length}), im.flate));
      const xo = cx.obj({Im0: ref}), res = cx.obj({XObject: xo, Font: cx.obj({F0: f.ref})});
      const c = im.caja, r = v => +v.toFixed(3);
      let s = `q ${r(c.w)} 0 0 ${r(c.h)} ${r(c.x)} ${r(c.y)} cm /Im0 Do Q\n`;
      const tiene = new Set(f.getCharacterSet());
      for (const t of im.textos || []) {
        const letras = [...t.s].filter(ch => { const ok = tiene.has(ch.codePointAt(0)); if (!ok && ch.trim()) sinLetra++; return ok; }).join('');
        const alto = Math.hypot(t.m[2], t.m[3]), base = Math.hypot(t.m[0], t.m[1]); if (!letras.trim() || !alto || !base) continue;
        const ancho = f.widthOfTextAtSize(letras, alto), tz = ancho && t.w ? Math.min(1000, Math.max(1, t.w / ancho * 100)) : 100;
        s += `BT 3 Tr /F0 ${r(alto)} Tf ${r(tz)} Tz ${r(t.m[0] / base)} ${r(t.m[1] / base)} ${r(t.m[2] / alto)} ${r(t.m[3] / alto)} ${r(t.m[4])} ${r(t.m[5])} Tm ${f.encodeText(letras)} Tj ET\n`;
      }
      p.node.set(N('Contents'), cx.register(cx.flateStream(s)));
      p.node.set(N('Resources'), res); p.node.delete(N('Group'));
      if (im.anots) {                                     // las anotaciones ya van dibujadas en la imagen: quedan solo los enlaces
        const an = p.node.Annots();
        if (an) for (let k = an.size() - 1; k >= 0; k--) { const a = dic(cx.lookup(an.get(k))); if (!a || nom(de(cx, a, 'Subtype')) !== 'Link') { if (a) a.set(N('MiPDFFuera'), cx.obj(true)); an.remove(k); } }
      }
      cambios.add(`Página ${pag}: convertida en imagen con el texto invisible debajo`);
    }
    if (sinLetra) cambios.add(`${sinLetra} caracteres no se pudieron escribir en la capa de texto de las páginas convertidas en imagen`);
    podaCampos(U, doc, cambios);
    const redibujadas = await campos(L, doc, await fuente(), cambios);
    await doc.flush();                                    // escribe las fuentes incrustadas antes de revisarlas
    const fijo = recorrer(L, doc, true, op.csOps);
    for (const c of fijo.cambios) cambios.add(c);
    const pendientes = fijo.hallazgos;
    if (pendientes.length) return {ok: false, firmas: nf, pendientes, hallazgos: pendientes, cambios: [...cambios], informe: informe(pendientes), redibujadas};
    // lo que se añade
    const perfil = cx.register(cx.flateStream(icc(), {N: 3}));
    doc.catalog.set(N('OutputIntents'), cx.obj([cx.obj({Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: L.PDFString.of('sRGB IEC61966-2.1'), Info: L.PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: perfil})]));
    cambios.add('Se añadió el perfil de color sRGB de salida');
    metadatos(L, doc, cambios);
    // fuera lo que ya no cuelga de ninguna parte (JavaScript, adjuntos y fuentes que se han quitado no deben seguir dentro)
    const vivos = alcanzables(U, cx);
    for (const [ref] of cx.enumerateIndirectObjects()) if (!vivos.has(ref)) cx.delete(ref);
    const azar = new Uint8Array(16); (globalThis.crypto || require('crypto').webcrypto).getRandomValues(azar);
    const hex = L.PDFHexString.of([...azar].map(b => b.toString(16).padStart(2, '0')).join(''));
    cx.trailerInfo.ID = cx.obj([hex, hex]); delete cx.trailerInfo.Encrypt;
    cx.header = L.PDFHeader.forVersion(1, 7);
    const out = await doc.save({useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false});
    const v = await comprobar(L, out, op.csOps);          // el veredicto sale de releer el archivo, no de lo que se quiso hacer
    return {ok: v.ok, bytes: v.ok ? out : undefined, firmas: nf, pendientes: v.hallazgos, hallazgos: v.hallazgos, cambios: [...cambios], informe: v.informe, redibujadas};
  }

  // quita de AcroForm los campos cuyos widgets se han aplanado en una imagen
  function podaCampos(U, doc, cambios) {
    const {N, de, dic, arr} = U, cx = doc.context, acro = dic(de(cx, doc.catalog, 'AcroForm')); if (!acro) return;
    const lista = de(cx, acro, 'Fields'); if (!lista) return;
    const poda = (a, hondo) => {
      for (let i = a.size() - 1; i >= 0; i--) {
        const d = dic(cx.lookup(a.get(i))); if (!d) continue;
        if (d.get(N('MiPDFFuera'))) { a.remove(i); cambios.add('Los campos de formulario de las páginas convertidas en imagen dejan de ser rellenables'); continue; }
        const hijos = de(cx, d, 'Kids');
        if (hijos && hondo < 20) { const antes = arr(hijos).length; poda(hijos, hondo + 1); if (antes && !hijos.size()) a.remove(i); }
      }
    };
    poda(lista, 0);
  }

  return {REGLAS, icc, sfnt, convertir, comprobar, firmas, xmpDe};
})();
if (typeof module !== 'undefined') module.exports = PDFA;

// ---------- en la aplicación ----------
// Comparte el ámbito global con app.js y convertir.js: dialogo, campos, tarea, cvPermiso, cvProtegido, cvGuardar, extFijar, csOps, fuenteBytes, leerPdf, esc, toast…
const PA_PPP = 200;
// página entera como imagen (sin girar, en las coordenadas de la página) y su texto para la capa invisible
async function pdfaImagen(doc, pag, anots) {
  const pg = await doc.getPage(pag), v1 = pg.getViewport({scale: 1, rotation: 0}), k = Math.min(PA_PPP / 72, Math.sqrt(12e6 / (v1.width * v1.height))), vp = pg.getViewport({scale: k, rotation: 0});
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(vp.width)); cv.height = Math.max(1, Math.round(vp.height));
  try {
    await pg.render({canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff', annotationMode: anots ? pdfjsLib.AnnotationMode.ENABLE : pdfjsLib.AnnotationMode.DISABLE}).promise;
    // sin pérdida y con el zlib del navegador (pdf-lib tarda ~150 ms por página en recomprimir un PNG); las páginas fotográficas, en JPEG
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, rgb = new Uint8Array(cv.width * cv.height * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; }
    const flate = new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const jpg = flate.length > 6e5 ? Uint8Array.from(atob(cv.toDataURL('image/jpeg', .92).split(',')[1]), c => c.charCodeAt(0)) : null;
    const imagen = jpg && jpg.length * 1.5 < flate.length ? {jpg} : {flate, ancho: cv.width, alto: cv.height};
    const tc = await pg.getTextContent(), [x0, y0, x1, y1] = pg.view;
    return {...imagen, anots, caja: {x: x0, y: y0, w: x1 - x0, h: y1 - y0}, textos: tc.items.filter(t => t.str && t.str.trim()).map(t => ({s: t.str, m: t.transform, w: t.width}))};
  } finally { cv.width = cv.height = 0; pg.cleanup(); }
}
// parte de la página que se ve distinta (0 a 1): grises promediados en cuadros de 3×3, para que no cuente el suavizado de los bordes
async function pdfaDifiere(a, b, pag) {
  const pinta = async doc => {
    const pg = await doc.getPage(pag), v1 = pg.getViewport({scale: 1}), k = Math.min(1.5, Math.sqrt(2e6 / (v1.width * v1.height))), vp = pg.getViewport({scale: k}), cv = document.createElement('canvas');
    cv.width = Math.max(3, Math.round(vp.width)); cv.height = Math.max(3, Math.round(vp.height));
    const cx = cv.getContext('2d', {willReadFrequently: true}); await pg.render({canvasContext: cx, viewport: vp, background: '#fff'}).promise;
    const d = cx.getImageData(0, 0, cv.width, cv.height), r = {w: cv.width, h: cv.height, d: d.data}; cv.width = cv.height = 0; pg.cleanup(); return r;
  };
  const x = await pinta(a), y = await pinta(b);
  if (Math.abs(x.w - y.w) > 1 || Math.abs(x.h - y.h) > 1) return 1;
  const w = Math.min(x.w, y.w), h = Math.min(x.h, y.h); let mal = 0, n = 0;
  for (let j = 0; j + 3 <= h; j += 3) for (let i = 0; i + 3 <= w; i += 3, n++) {
    let r = 0, g = 0, bl = 0;
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) { const p = ((j + dy) * x.w + i + dx) * 4, q = ((j + dy) * y.w + i + dx) * 4; r += x.d[p] - y.d[q]; g += x.d[p + 1] - y.d[q + 1]; bl += x.d[p + 2] - y.d[q + 2]; }
    if (Math.max(Math.abs(r), Math.abs(g), Math.abs(bl)) / 9 > 32) mal++;
  }
  return n ? mal / n : 0;
}

const paPags = l => { const u = [...new Set(l)].sort((a, b) => a - b); return u.slice(0, 12).join(', ') + (u.length > 12 ? `… (${u.length} páginas)` : ''); };
function paInforme(r) {
  const fila = x => { const porQue = [...new Set(x.fallos.map(f => f.msg))].map(m => { const p = x.fallos.filter(f => f.msg === m && f.pag).map(f => f.pag); return m + (p.length ? ` (página ${paPags(p)})` : ''); });
    return `<li class="${x.ok ? 'pa-si' : 'pa-no'}"><b aria-hidden="true">${x.ok ? '✓' : '✗'}</b> <span class="sr">${x.ok ? 'Cumple: ' : 'No cumple: '}</span>${esc(x.texto)} <small>(cláusula ${x.clausula})</small>${porQue.length ? '<br>' + porQue.map(esc).join('<br>') : ''}</li>`; };
  return [...r.informe].sort((a, b) => a.ok - b.ok).map(fila).join('');
}

async function pdfaDialogo() {
  if (!pdf) return;
  if (soloLectura) return toast(soloLectura);
  const mp = await cvPermiso(); if (mp) return toast('Este PDF no permite copiar su contenido, así que no se puede convertir.');
  let doc0 = pdf, bytes0 = bytes, abortar = false, hecho = null, aceptadas = null, nFirmas = 0, preguntadas = new Map();
  const cambiado = () => pdf !== doc0 || bytes !== bytes0, CAMBIO = 'El documento cambió mientras tanto. Vuelve a empezar.';
  try { nFirmas = PDFA.firmas(PDFLib, await leerPdf(bytes0, {updateMetadata: false})); } catch {}

  const cuerpo = box => {
    campos(box, `<div id="pa-opt">
        <p class="note">Crea una copia en PDF/A-2b, el formato para archivar. Tu archivo no se toca. Mi PDF revisa el resultado, requisito por requisito; es una comprobación propia, no una certificación.</p>
        <p class="note">Se quita lo que PDF/A no permite: JavaScript, acciones automáticas, archivos adjuntos y multimedia.${cvProtegido() ? ' La copia no llevará contraseña ni restricciones.' : ''}</p>
        ${nFirmas ? '<label class="rad"><input type="checkbox" id="pa-firma">El PDF está firmado. Entiendo que la firma dejará de valer en la copia</label>' : ''}
        <label class="rad" id="pa-img-l" hidden><input type="checkbox" id="pa-img"><span id="pa-img-t"></span></label>
        <ul id="pa-por" class="of-avisos" tabindex="0" aria-label="Por qué hay páginas que convertir en imagen" hidden></ul></div>
      <div id="pa-res" hidden>
        <p id="pa-sum" role="status"></p>
        <ul id="pa-cambios" class="of-avisos" tabindex="0" aria-label="Lo que se cambió"></ul>
        <ul id="pa-inf" class="of-avisos pa-inf" tabindex="0" aria-label="Requisito por requisito"></ul>
        <p class="note">No comprobado: no se ha pasado por un validador certificado (como veraPDF) y algunas reglas finas de la norma no se revisan.</p>
        <label class="rad" id="pa-dif-l" hidden><input type="checkbox" id="pa-dif"><span>Guardar aunque haya páginas que se ven distintas</span></label>
      </div>`);
  };

  const guardar = async () => {
    if (cambiado()) return CAMBIO;
    if (hecho.distintas.length && !$('pa-dif').checked) return 'Marca la casilla para guardar la copia aunque algunas páginas se vean distintas.';
    const r = await cvGuardar([{sufijo: 'pdfa', ext: 'pdf', data: hecho.bytes}], {sufijo: 'pdfa', ext: 'pdf'});
    if (r.error) return r.error; if (!r.n) return false;
    toast(`Guardado «${r.name}». PDF/A-2b comprobado por Mi PDF.` + (cvProtegido() ? ' No lleva contraseña.' : ''));
  };

  const trabajo = async (titulo, total, paso) => {
    const r = await tarea({titulo, total, unidad: total > 1 ? 'Página' : 'Paso', cancelar: () => { abortar = true; }, paso: async q => { if (cambiado()) throw aviso(CAMBIO); await paso(q); }});
    if (r.error) throw r.error.userMsg || r.error.completo ? r.error : aviso('No se pudo convertir a PDF/A: ' + (r.error.message || 'error desconocido') + '.');
    return !(r.cancelado || abortar);
  };

  const convertir = async () => {
    abortar = false;
    if (nFirmas && !$('pa-firma').checked) return 'Para seguir, marca que entiendes que la firma dejará de valer.';
    if (preguntadas.size && !$('pa-img').checked) return 'Para hacer la copia PDF/A hay que convertir esas páginas en imagen. Marca la casilla o pulsa Cancelar.';
    if (!await aplicarTodo()) return false;
    doc0 = pdf; bytes0 = bytes;
    fkP ||= cargarScript('lib/fontkit.umd.min.js').catch(e => { fkP = null; throw e; }); await fkP;
    const nom = 'NotoSans-Regular.ttf';
    if (!fuenteBytes[nom]) { const f = await api.libBytes(nom); if (!f || !f.data) return f && f.error || 'No se pudo cargar la fuente. Reinstala Mi PDF.'; fuenteBytes[nom] = new Uint8Array(f.data); }
    const imagenes = new Map(), op = {csOps, fontkit, fuente: fuenteBytes[nom], imagenes, quitarFirmas: !!nFirmas};
    const dibuja = async lista => trabajo('Convirtiendo páginas en imagen', lista.length, async q => { const [pag, anots] = lista[q]; imagenes.set(pag, await pdfaImagen(doc0, pag, anots)); });
    if (preguntadas.size && !await dibuja([...preguntadas])) return false;
    let r;
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      if (!await trabajo('Revisando y convirtiendo', 1, async () => { r = await PDFA.convertir(PDFLib, bytes0, op); })) return false;
      if (r.ok || !r.pendientes.every(h => h.via !== 'no' && h.pag)) break;
      const nuevas = new Map(); for (const h of r.pendientes) nuevas.set(h.pag, h.via === 'anot' || !!nuevas.get(h.pag) || !!(imagenes.get(h.pag) || {}).anots);
      if ([...nuevas].every(([p, a]) => imagenes.has(p) && imagenes.get(p).anots === a)) break;        // convertirlas en imagen no lo ha arreglado
      if (!preguntadas.size) {                            // primera vez: se pregunta antes de perder nada
        preguntadas = nuevas;
        $('pa-img-t').textContent = `Convertir en imagen la página ${paPags([...nuevas.keys()])}. Se ve igual, pero el texto deja de ser editable, pesa más y sus campos dejan de rellenarse.`;
        $('pa-img-l').hidden = false; $('pa-por').hidden = false;
        $('pa-por').innerHTML = [...new Set(r.pendientes.map(h => h.msg))].slice(0, 12).map(m => `<li>${esc(m)} (página ${esc(paPags(r.pendientes.filter(h => h.msg === m).map(h => h.pag)))})</li>`).join('');
        $('pa-img').focus();
        return {info: 'Así como está no puede ser PDF/A. Lee por qué y decide.'};
      }
      for (const [p, a] of nuevas) preguntadas.set(p, a);
      if (!await dibuja([...nuevas])) return false;
    }
    const distintas = [];
    if (r.ok) {
      const nuevo = await pdfjsLib.getDocument({data: r.bytes.slice(), isEvalSupported: false}).promise;
      try {
        if (!await trabajo('Comparando cómo se ve cada página', doc0.numPages, async q => {
          const pag = q + 1, d = await pdfaDifiere(doc0, nuevo, pag);
          if (d > (imagenes.has(pag) || r.redibujadas.has(pag) ? .03 : .002)) distintas.push(pag);
        })) return false;
      } finally { nuevo.destroy(); }
    }
    hecho = {bytes: r.bytes, distintas, ok: r.ok};
    $('pa-sum').textContent = r.ok ? `PDF/A-2b comprobado por Mi PDF · ${doc0.numPages === 1 ? '1 página' : doc0.numPages + ' páginas'} · ${fmtBytes(r.bytes.length)}. ${distintas.length ? `OJO: se ve distinta la página ${paPags(distintas)}.` : 'Las páginas se ven igual.'}`
      : 'No se puede guardar como PDF/A: queda algún requisito sin cumplir o sin poder comprobarse. Abajo está cuál y dónde.';
    $('pa-cambios').innerHTML = r.cambios.map(c => `<li>${esc(c)}</li>`).join(''); $('pa-cambios').hidden = !r.cambios.length;
    $('pa-inf').innerHTML = paInforme(r); $('pa-dif-l').hidden = !distintas.length;
    $('pa-opt').hidden = true; $('pa-res').hidden = false; $('pa-inf').focus();
    if (!r.ok) return {verbo: 'Cerrar', ok: async () => {}, info: 'No se ha guardado nada.'};
    return {verbo: 'Guardar', ok: guardar, info: 'Revisa el informe y guarda la copia.'};
  };
  dialogo({titulo: 'PDF a PDF/A', verbo: 'Convertir', ancho: 620, cancelar: () => { abortar = true; }, cuerpo, ok: convertir});
  ($('pa-firma') || $('tok')).focus();                  // Intro convierte (o marca la firma), no cancela
}
