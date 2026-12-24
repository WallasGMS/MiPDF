'use strict';
// Comprobador de paquetes OOXML (.pptx, .docx, .xlsx) sin dependencias de Office: el zip, los tipos de contenido, las relaciones, el XML bien formado y los ids.
// Uso: node tools/ooxml-check.js archivo.pptx [más archivos]      (salida 0 si todo está bien, 1 si hay algún problema)
// Como módulo: const {comprobar} = require('./ooxml-check'); await comprobar(bytes) -> {problemas: [texto], partes: n, diapositivas?: n}
const fs = require('fs'), path = require('path');
const JSZip = require(path.join(__dirname, '..', 'lib', 'jszip.min.js'));

// XML bien formado (etiquetas anidadas, atributos entrecomillados y sin repetir, entidades válidas). No valida contra el esquema.
function xmlBienFormado(txt, nombre) {
  const err = [];
  if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  const pila = []; let m, ultimo = 0, raices = 0;
  while ((m = re.exec(txt))) {
    const t = m[0];
    if (t === '<') { err.push(`${nombre}: «<» suelto en la posición ${m.index}`); break; }
    if (t[0] === '&') { err.push(`${nombre}: «&» sin entidad en la posición ${m.index}`); break; }
    const fuera = txt.slice(ultimo, m.index);
    if (!pila.length && fuera.trim() && ultimo > 0) { err.push(`${nombre}: texto fuera de la raíz`); break; }
    ultimo = m.index + t.length;
    if (t.startsWith('<!--') || t.startsWith('<?') || t.startsWith('<![')) continue;
    const [, cierra, tag, attrs, vacia] = m;
    if (attrs) {
      const nombres = [...attrs.matchAll(/([A-Za-z_][\w.:-]*)\s*=/g)].map(x => x[1]);
      if (new Set(nombres).size !== nombres.length) { err.push(`${nombre}: atributo repetido en <${tag}>`); break; }
    }
    if (cierra) { if (pila.pop() !== tag) { err.push(`${nombre}: </${tag}> no cierra lo que tocaba`); break; } }
    else if (vacia) { if (!pila.length) raices++; }
    else { if (!pila.length) raices++; pila.push(tag); }
  }
  if (!err.length && pila.length) err.push(`${nombre}: sin cerrar <${pila[pila.length - 1]}>`);
  if (!err.length && raices !== 1) err.push(`${nombre}: tiene ${raices} elementos raíz`);
  return err;
}
const resolver = (desde, destino) => {                // ruta de una relación -> ruta dentro del zip
  if (destino.startsWith('/')) return destino.slice(1);
  const partes = path.posix.dirname(desde).split('/').filter(x => x && x !== '.');
  for (const s of destino.split('/')) { if (s === '..') partes.pop(); else if (s && s !== '.') partes.push(s); }
  return partes.join('/');
};

async function comprobar(bytes) {
  const problemas = [];
  let z; try { z = await JSZip.loadAsync(bytes, {checkCRC32: true}); } catch (e) { return {problemas: ['El zip no se puede leer: ' + e.message], partes: 0}; }
  const nombres = Object.keys(z.files).filter(n => !z.files[n].dir);
  if (!nombres.includes('[Content_Types].xml')) { problemas.push('Falta [Content_Types].xml'); return {problemas, partes: nombres.length}; }
  if (nombres[0] !== '[Content_Types].xml') problemas.push('[Content_Types].xml no es la primera entrada del zip');
  if (!nombres.includes('_rels/.rels')) problemas.push('Falta _rels/.rels');
  const texto = {};
  for (const n of nombres) if (/\.(xml|rels)$/.test(n)) { texto[n] = await z.file(n).async('string'); problemas.push(...xmlBienFormado(texto[n], n)); }
  // tipos de contenido
  const ct = texto['[Content_Types].xml'] || '', def = new Map([...ct.matchAll(/<Default\s+Extension="([^"]+)"\s+ContentType="([^"]+)"/g)].map(m => [m[1].toLowerCase(), m[2]]));
  const ovr = new Map([...ct.matchAll(/<Override\s+PartName="([^"]+)"\s+ContentType="([^"]+)"/g)].map(m => [m[1], m[2]]));
  for (const [parte] of ovr) if (!nombres.includes(parte.slice(1))) problemas.push(`Override de una parte que no existe: ${parte}`);
  for (const n of nombres) { if (n === '[Content_Types].xml') continue; const ext = n.endsWith('.rels') ? 'rels' : path.posix.extname(n).slice(1).toLowerCase(); if (!ovr.has('/' + n) && !def.has(ext)) problemas.push(`Sin tipo de contenido: ${n}`); }
  // relaciones
  const ids = new Map();
  for (const n of nombres.filter(x => x.endsWith('.rels'))) {
    const dueno = n === '_rels/.rels' ? '' : n.replace(/_rels\/([^/]+)\.rels$/, '$1');
    if (dueno && !nombres.includes(dueno)) problemas.push(`${n}: la parte a la que pertenece no existe (${dueno})`);
    const visto = new Set();
    for (const m of texto[n].matchAll(/<Relationship\s+([^>]*?)\/?>/g)) {
      const a = Object.fromEntries([...m[1].matchAll(/([A-Za-z]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
      if (!a.Id || !a.Type || !a.Target) { problemas.push(`${n}: relación incompleta`); continue; }
      if (visto.has(a.Id)) problemas.push(`${n}: Id repetido ${a.Id}`); visto.add(a.Id);
      if (a.TargetMode === 'External' && (!/\/hyperlink$/.test(a.Type) || !/^(https?|mailto):/i.test(a.Target))) problemas.push(`${n}: relación externa que no es un enlace web o de correo (${a.Target})`);
      if (a.TargetMode === 'External') { if (!ids.has(n)) ids.set(n, new Map()); ids.get(n).set(a.Id, a.Target); continue; }
      const dest = resolver(dueno || '_rels/x', a.Target.startsWith('/') ? a.Target : (dueno ? a.Target : a.Target));
      const real = a.Target.startsWith('/') ? a.Target.slice(1) : resolver(dueno || 'x', a.Target);
      if (!nombres.includes(real)) problemas.push(`${n}: apunta a algo que no existe (${a.Target})`); void dest;
      if (!ids.has(n)) ids.set(n, new Map()); ids.get(n).set(a.Id, real);
    }
  }
  // cada parte con relaciones debe usar solo Id que existan (r:id, r:embed, r:link)
  for (const n of nombres.filter(x => /\.xml$/.test(x) && !x.startsWith('_rels') && !x.startsWith('[') )) {
    const rel = ids.get(n.replace(/([^/]+)$/, '_rels/$1.rels')) || new Map();
    for (const m of texto[n].matchAll(/r:(?:id|embed|link)="([^"]+)"/g)) if (!rel.has(m[1])) problemas.push(`${n}: usa la relación ${m[1]} que no existe`);
  }
  // presentación
  const res = {problemas, partes: nombres.length};
  if (nombres.includes('ppt/presentation.xml')) {
    const pres = texto['ppt/presentation.xml'], sl = [...pres.matchAll(/<p:sldId\s+id="(\d+)"\s+r:id="([^"]+)"/g)];
    res.diapositivas = sl.length;
    if (new Set(sl.map(x => x[1])).size !== sl.length) problemas.push('ids de diapositiva repetidos');
    if (sl.some(x => +x[1] < 256)) problemas.push('id de diapositiva menor que 256');
    const rel = ids.get('ppt/_rels/presentation.xml.rels') || new Map();
    for (const x of sl) if (!rel.has(x[2]) || !/^ppt\/slides\/slide\d+\.xml$/.test(rel.get(x[2]))) problemas.push(`la diapositiva ${x[1]} no apunta a una diapositiva`);
    if (!/<p:sldSz\s+cx="\d+"\s+cy="\d+"/.test(pres)) problemas.push('falta el tamaño de diapositiva');
    const m = /<p:sldSz\s+cx="(\d+)"\s+cy="(\d+)"/.exec(pres); if (m && (+m[1] < 914400 || +m[1] > 51206400 || +m[2] < 914400 || +m[2] > 51206400)) problemas.push('tamaño de diapositiva fuera de 1–56 pulgadas');
    for (const n of nombres.filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x))) {
      const idsF = [...texto[n].matchAll(/<p:cNvPr\s+id="(\d+)"/g)].map(x => x[1]);
      if (new Set(idsF).size !== idsF.length) problemas.push(`${n}: ids de forma repetidos`);
    }
  }
  // documento de Word
  if (nombres.includes('word/document.xml')) {
    const doc = texto['word/document.xml'];
    res.secciones = (doc.match(/<w:sectPr[\s>]/g) || []).length;
    if (!res.secciones || !/<\/w:sectPr><\/w:body>/.test(doc)) problemas.push('falta la sección final del documento');
    for (const n of nombres.filter(x => x.endsWith('.rels'))) for (const m of texto[n].matchAll(/<Relationship\s+([^>]*?)\/?>/g)) {
      if (!/TargetMode="External"/.test(m[1])) continue;
      const destino = (/Target="([^"]*)"/.exec(m[1]) || [])[1] || '';
      if (!/relationships\/hyperlink"/.test(m[1]) || !/^(https?:|mailto:)/i.test(destino)) problemas.push(`${n}: relación externa no permitida (${destino})`);
    }
    if (nombres.some(n => /vbaProject|\.bin$|embeddings\//i.test(n))) problemas.push('lleva macros u objetos incrustados');
    const nums = new Set([...(texto['word/numbering.xml'] || '').matchAll(/<w:num w:numId="(\d+)"/g)].map(m => m[1]));
    for (const m of doc.matchAll(/<w:numId w:val="(\d+)"/g)) if (!nums.has(m[1])) problemas.push('lista sin definir: ' + m[1]);
    const estilos = new Set([...(texto['word/styles.xml'] || '').matchAll(/w:styleId="([^"]+)"/g)].map(m => m[1]));
    for (const m of doc.matchAll(/<w:[pr]Style w:val="([^"]+)"/g)) if (!estilos.has(m[1])) problemas.push('estilo sin definir: ' + m[1]);
    const ids = [...doc.matchAll(/<wp:docPr id="(\d+)"/g)].map(m => m[1]); if (new Set(ids).size !== ids.length) problemas.push('ids de imagen repetidos');
  }
  return res;
}
module.exports = {comprobar, xmlBienFormado};

if (require.main === module) {
  (async () => {
    const archivos = process.argv.slice(2); if (!archivos.length) { console.error('Uso: node tools/ooxml-check.js archivo.pptx'); process.exit(2); }
    let mal = 0;
    for (const f of archivos) {
      const r = await comprobar(fs.readFileSync(f));
      console.log(`${path.basename(f)}: ${r.partes} partes${r.diapositivas !== undefined ? ', ' + r.diapositivas + ' diapositivas' : ''} -> ${r.problemas.length ? r.problemas.length + ' problemas' : 'correcto'}`);
      for (const p of r.problemas) console.log('  - ' + p);
      if (r.problemas.length) mal++;
    }
    process.exit(mal ? 1 : 0);
  })().catch(e => { console.error(e); process.exit(2); });
}
