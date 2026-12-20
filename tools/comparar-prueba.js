// Autopruebas del núcleo de «Comparar PDF» (comparar-nucleo.js). No va empaquetado:  node tools/comparar-prueba.js
'use strict';
const assert = require('assert'), CMP = require('../comparar-nucleo.js');
let n = 0; const ok = (c, m) => { n++; assert(c, m); };

// 1) Myers: aplicar el resultado a A da B, y el número de cambios es mínimo (comparado con LCS por programación dinámica)
function lcs(a, b) { const d = Array.from({length: a.length + 1}, () => new Int32Array(b.length + 1)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }
let sem = 12345; const rnd = () => (sem = (sem * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let t = 0; t < 600; t++) {
  const na = Math.floor(rnd() * 30), nb = Math.floor(rnd() * 30), al = 1 + Math.floor(rnd() * 5), a = Array.from({length: na}, () => Math.floor(rnd() * al)), b = Array.from({length: nb}, () => Math.floor(rnd() * al));
  const r = CMP.myers(a, b), restoA = a.filter((_, i) => !r.delA[i]), restoB = b.filter((_, j) => !r.insB[j]);
  ok(JSON.stringify(restoA) === JSON.stringify(restoB), 'lo que queda de A y de B es igual: ' + JSON.stringify([a, b]));
  ok(restoA.length === lcs(a, b), 'es mínimo (LCS): ' + JSON.stringify([a, b]));
}
// con muchas diferencias seguidas no se cuelga y cae a «todo reemplazado»
{ const a = Array.from({length: 5000}, (_, i) => i), b = Array.from({length: 5000}, (_, i) => i + 5000), r = CMP.myers(a, b, 300); ok(r.parcial && r.delA.every(x => x) && r.insB.every(x => x), 'reemplazo total si pasa de maxD'); }

// 2) tokens
{ const t = CMP.tokenizar('El total es 2025, no 2026.'); ok(t.map(x => x.t).join('|') === 'El|total|es|2025|,|no|2026|.', 'palabras y signos separados');
  ok(t[3].s === 12 && t[3].e === 16, 'posiciones'); ok(CMP.tokenizar('HolaMundo', [4]).map(x => x.t).join('|') === 'Hola|Mundo', 'corte forzado');
  ok(CMP.tokenizar('canción ñandú').length === 2, 'acentos'); ok(CMP.tokenizar("l'aigua d’ahir").length === 2, 'apóstrofo'); }

// 3) hunks
{ const r = CMP.myers([1, 2, 3, 4, 5], [1, 9, 3, 5, 6]), h = CMP.hunks(r.delA, r.insB); ok(h.length === 3 && h[0].a0 === 1 && h[0].a1 === 2 && h[0].b0 === 1 && h[0].b1 === 2, 'sustitución: ' + JSON.stringify(h)); }

// 4) alineación de páginas (la receta de v1/v2: 1..6 frente a 1,2,3,6,4)
function bolsas(paginas) { const claves = paginas.map(p => CMP.tokenizar(p).map(t => t.k)), peso = CMP.pesos(claves); return {claves, peso, b: claves.map(c => CMP.bolsa(c, peso))}; }
function pag(k, extra) { return `Informe, sección ${k} Este es el contenido único de la sección ${k}${extra || ''}. Texto común que no cambia entre versiones. Identificador de sección: S-${k}-${k * 7}.`; }
function alinea(A, B) { const x = bolsas([...A, ...B]), nA = A.length, sim = (i, j) => CMP.parecido(x.b[i], x.b[nA + j], x.peso), larga = (l, i) => x.b[l === 'a' ? i : nA + i].n >= 10; return CMP.alinear(nA, B.length, sim, larga); }
{ const A = [1, 2, 3, 4, 5, 6].map(k => pag(k)), B = [pag(1), pag(2, ' revisado'), pag(3) + ' Párrafo nuevo que solo existe en la segunda versión del documento.', pag(6), pag(4)];
  const al = alinea(A, B), fi = CMP.filas(al, 6, 5);
  ok(al.borradas.join() === '4', 'borrada: la página 5 del anterior: ' + JSON.stringify(al));
  ok(al.movidas.length === 1 && al.nuevas.length === 0, 'una movida y ninguna nueva: ' + JSON.stringify(al));
  const mv = al.movidas[0]; ok((mv.a === 3 && mv.b === 4) || (mv.a === 5 && mv.b === 3), 'la movida es la 4 o la 6: ' + JSON.stringify(mv));
  ok(al.pares.length === 4, 'cuatro páginas en orden (1, 2, 3 y una de 4/6)');
  ok(fi.length === 7 && fi.filter(f => f.t === 'movida').length === 1 && fi.filter(f => f.t === 'movida-origen').length === 1 && fi.filter(f => f.t === 'borrada').length === 1, 'filas: ' + JSON.stringify(fi));
  ok(al.pares.some(p => p.a === 1 && p.b === 1), 'la 2 revisada sigue emparejada con la 2');
  ok(al.pares.some(p => p.a === 2 && p.b === 2), 'la 3 con párrafo nuevo sigue emparejada con la 3'); }
// página muy reescrita entre dos iguales: se queda emparejada (no borrada + nueva)
{ const A = [pag(1), 'alfa beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau', pag(3)], B = [pag(1), 'Este texto no se parece en nada al anterior: otro asunto, otras palabras, otra cosa muy distinta del todo', pag(3)], al = alinea(A, B);
  ok(al.pares.length === 3 && !al.borradas.length && !al.nuevas.length, 'página reescrita 1:1: ' + JSON.stringify(al)); }
// documento igual
{ const A = [1, 2, 3].map(k => pag(k)), al = alinea(A, A); ok(al.pares.length === 3 && !al.movidas.length && !al.borradas.length && !al.nuevas.length, 'iguales'); }
// una página insertada en medio y una página muy cambiada
{ const A = [1, 2, 3].map(k => pag(k)), B = [pag(1), 'Página totalmente nueva sobre otro asunto distinto con muchas palabras diferentes aquí', pag(2), pag(3)], al = alinea(A, B); ok(al.nuevas.join() === '1' && al.pares.length === 3, 'insertada: ' + JSON.stringify(al)); }
{ const A = [pag(1), 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece', pag(3)], B = [pag(1), 'uno dos tres cuatro cinco SEIS siete ocho nueve DIEZ once doce nuevas palabras añadidas, y más y más', pag(3)], al = alinea(A, B);
  ok(al.pares.length === 3 && !al.borradas.length && !al.nuevas.length, 'página muy cambiada en su hueco: se empareja: ' + JSON.stringify(al)); }
// páginas sin texto en orden
{ const A = ['', '', pag(1)], B = ['', '', pag(1)], al = alinea(A, B); ok(al.pares.length === 3, 'páginas en blanco emparejadas en orden'); }

// 5) rendimiento: 300 páginas de ~400 palabras cada lado, un 5 % cambiadas
{ const palabras = i => Array.from({length: 400}, (_, k) => 'w' + ((i * 7919 + k * 31) % 3000)).join(' '), A = Array.from({length: 300}, (_, i) => palabras(i)), B = A.map((t, i) => i % 20 === 0 ? t.replace('w', 'x') : t);
  const t0 = Date.now(), al = alinea(A, B); let nd = 0; for (const p of al.pares) { const a = CMP.tokenizar(A[p.a]).map(t => t.k), b = CMP.tokenizar(B[p.b]).map(t => t.k), ids = new Map(), id = k => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1), r = CMP.myers(a.map(id), b.map(id)); nd += CMP.hunks(r.delA, r.insB).length; }
  const ms = Date.now() - t0; ok(al.pares.length === 300 && nd === 15, `300 páginas: ${al.pares.length} pares, ${nd} cambios`); ok(ms < 3000, `300 páginas en ${ms} ms`); console.log(`300 páginas alineadas y comparadas en ${ms} ms`); }

// 2b) guion blando, espacios de ancho cero, guion de fin de línea y escrituras sin espacios
{ ok(CMP.tokenizar('docu\u00ADmento nuevo').length === 2 && CMP.tokenizar('docu\u200Bmento').length === 1, 'invisibles no parten la palabra');
  ok(CMP.tokenizar('docu\u00ADmento')[0].k === 'documento', 'clave sin guion blando');
  const raw = 'un documen-todo largo', t1 = CMP.tokenizar('un docu-mento largo', [8]); ok(t1.length === 3 && t1[1].k === 'documento' && t1[1].t === 'docu-mento', 'guion de fin de línea: ' + JSON.stringify(t1.map(x => x.k)));
  ok(CMP.tokenizar('un docu- Mento', [8]).length === 4, 'si sigue una mayúscula no se une'); ok(CMP.tokenizar('pre-fijo largo').length === 4, 'guion dentro de la línea no se une');
  ok(CMP.tokenizar('docu-\nmento').length === 1, 'salto de línea del OCR'); void raw;
  ok(CMP.tokenizar('日本語のテキスト').length === 8, 'CJK de carácter en carácter: ' + CMP.tokenizar('日本語のテキスト').length); ok(CMP.tokenizar('한국어').length === 3, 'hangul'); ok(CMP.tokenizar('café 日本').length === 3, 'latino y CJK'); }

// 5) marco común por CropBox (superpuesto): el mismo punto del papel cae en el mismo píxel
{ const a = {w: 570, h: 800, v: [0, 0, 570, 800], rot: 0}, b = {w: 540, h: 800, v: [30, 0, 570, 800], rot: 0}, m = CMP.marco(a, b);
  ok(m.w === 570 && m.h === 800 && m.ax === 0 && m.bx === 30 && m.ay === 0 && m.by === 0, 'CropBox desplazado 30 pt: B se coloca 30 pt a la derecha ' + JSON.stringify(m));
  const c = {w: 500, h: 700, v: [0, 40, 500, 740], rot: 0}, m2 = CMP.marco(a, c); ok(m2.ay === 60 && m2.by === 0 || m2.by === 60 || m2.ay === 0, 'desplazamiento vertical: ' + JSON.stringify(m2));
  ok(CMP.marco({w: 100, h: 200, rot: 90, v: [0, 0, 200, 100]}, b).bx === 0, 'girada: sin desplazamiento'); ok(CMP.marco(null, b).w === 540, 'una sola página'); }
// 5b) página casi del todo reescrita: una fila marcada para un solo cambio
{ const A = [pag(1), 'alfa beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau', pag(3)], B = [pag(1), 'Este texto no se parece en nada al anterior: otro asunto, otras palabras, otra cosa muy distinta del todo', pag(3)];
  const al = alinea(A, B), fl = CMP.filas(al, 3, 3); ok(fl.length === 3 && fl[1].t === 'par' && fl[1].rees === true && !fl[0].rees && !fl[2].rees, 'solo la página reescrita lleva rees: ' + JSON.stringify(fl.map(f => f.rees))); }

// 6) protección del informe (C2): el contenido de un PDF protegido nunca sale sin protección
{ const ca = {abrir: 'a'}, cb = {abrir: 'b'};
  ok(CMP.cifInforme({cif: ca, prot: true}, {}).cif === ca, 'solo el anterior protegido: el informe lleva su protección');
  ok(CMP.cifInforme({}, {cif: cb, prot: true}).cif === cb, 'solo el nuevo');
  const dos = CMP.cifInforme({cif: ca, prot: true}, {cif: cb, prot: true}); ok(dos.cif === cb && dos.distinta, 'los dos con contraseña distinta: la del nuevo y se avisa');
  ok(!CMP.cifInforme({cif: ca, prot: true}, {cif: ca, prot: true}).distinta, 'misma contraseña: sin aviso');
  ok(CMP.cifInforme({prot: true}, {}).bloqueado && CMP.cifInforme({}, {prot: true}).bloqueado, 'protegido que no se pudo descifrar y sin forma de proteger: se bloquea');
  const libre = CMP.cifInforme({}, {}); ok(!libre.cif && !libre.bloqueado, 'sin protección: informe normal'); }

console.log(`${n} comprobaciones correctas`);
