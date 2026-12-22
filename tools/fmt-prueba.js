'use strict';
// Formatos de número de Excel (T10), sin app: node tools/fmt-prueba.js. MIPDF_RAIZ permite probar otra copia del programa.
const path = require('path'), assert = require('assert');
const X = require(path.join(path.resolve(process.env.MIPDF_RAIZ || path.join(__dirname, '..')), 'cvoffice-fmt.js'));
let n = 0, mal = 0;
const ig = (v, c, quiero, o) => { n++; const t = X.formato(v, c, o).t; if (t !== quiero) { mal++; console.log(`FALLO: ${c} con ${v instanceof Date ? v.toISOString() : v} → «${t}», esperaba «${quiero}»`); } };
const hora = (m, s, ms) => new Date(Date.UTC(1899, 11, 30, 0, m, s, ms));
ig(1.5, '# ?/?', '1 1/2'); ig(0.5, '# ?/?', '1/2'); ig(2, '# ?/?', '2'); ig(3.25, '# ??/??', '3 1/4'); ig(-1.5, '# ?/?', '-1 1/2'); ig(0.999, '# ?/?', '1'); ig(1.5, '?/?', '3/2');
ig(hora(3, 7, 70), 'mm:ss.0', '03:07,1'); ig(hora(3, 59, 960), 'mm:ss.0', '04:00,0'); ig(hora(0, 1, 234), 'ss.00', '01,23');
const c = '[=1]"uno";[=2]"dos"';
ig(1, c, 'uno'); ig(2, c, 'dos'); ig(3, c, '3'); ig(5, '[<10]"poco";[>=10]"mucho";0', 'poco'); ig(50, '[<10]"poco";[>=10]"mucho";0', 'mucho'); ig(5, '[>100]0.0;0', '5'); ig(-5, '[<0]"neg "0;0', 'neg 5');
try {
  const gt = X.region('es-GT'), es = X.region('es-ES');
  ig(1234.56, '#,##0.00', '1,234.56', gt); ig(1234567.5, '#,##0.00', '1.234.567,50', es); n++; assert.strictEqual(gt.corta.replace(/"/g, ''), 'dd/mm/yyyy');
} catch (e) { mal++; console.log('FALLO: separadores de la región: ' + e.message.split('\n')[0]); }
console.log(`${n - mal} de ${n} formatos bien`); process.exitCode = mal ? 1 : 0;
