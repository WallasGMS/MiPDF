'use strict';
// Formatos de número de Excel (T10): «#,##0.00 "€"», «0.0%», «dd/mm/yyyy», «0.00E+00», «# ?/?», «[$€-407] #,##0.00», secciones positivo;negativo;cero;texto…
// Puro (sin DOM): XF.formato(valor, codigo, {dec, mil, locale, base1904}) -> {t, num}. Se carga en la ventana oculta (cvoffice.html) y en las pruebas de Node.
(function (raiz) {
  const MESES = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  const DIAS = { es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };

  // Parte el código en secciones por «;» (sin contar lo que va entre comillas, corchetes o tras una barra)
  function secciones(f) {
    const out = []; let cur = '', q = false, br = false;
    for (let i = 0; i < f.length; i++) {
      const c = f[i];
      if (c === '\\' && !q) { cur += c + (f[++i] || ''); continue; }
      if (c === '"') q = !q; else if (!q && c === '[') br = true; else if (!q && c === ']') br = false;
      if (c === ';' && !q && !br) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  }
  // Tokens de una sección: {k:'lit'|'num'|'fecha'|'txt'|'esp', v}
  function tokens(s) {
    const t = []; let i = 0;
    const num = /[0#?]/;
    while (i < s.length) {
      const c = s[i];
      if (c === '"') { let j = s.indexOf('"', i + 1); if (j < 0) j = s.length; t.push({ k: 'lit', v: s.slice(i + 1, j) }); i = j + 1; continue; }
      if (c === '\\') { t.push({ k: 'lit', v: s[i + 1] || '' }); i += 2; continue; }
      if (c === '_') { t.push({ k: 'esp' }); i += 2; continue; }
      if (c === '*') { i += 2; continue; }
      if (c === '[') {
        const j = s.indexOf(']', i), c2 = s.slice(i + 1, j < 0 ? s.length : j); i = j < 0 ? s.length : j + 1;
        const m = /^\$([^-\]]*)(?:-.*)?$/.exec(c2);
        if (m) t.push({ k: 'lit', v: m[1] });
        else if (/^(h+|m+|s+)$/i.test(c2)) t.push({ k: 'fecha', v: '[' + c2.toLowerCase() + ']' });
        continue;                                     // [Red], [>100]…: no cambian el texto
      }
      if (/[yYdDhHsS]/.test(c) || (c === 'm' || c === 'M') || /^(AM\/PM|A\/P)/i.test(s.slice(i))) {
        const ap = /^(AM\/PM|A\/P)/i.exec(s.slice(i));
        if (ap) { t.push({ k: 'fecha', v: 'ampm:' + ap[1] }); i += ap[1].length; continue; }
        let j = i; while (j < s.length && s[j].toLowerCase() === c.toLowerCase()) j++;
        t.push({ k: 'fecha', v: c.toLowerCase().repeat(j - i) }); i = j; continue;
      }
      if (/^General/i.test(s.slice(i))) { t.push({ k: 'general' }); i += 7; continue; }
      if (c === '@') { t.push({ k: 'txt' }); i++; continue; }
      if (num.test(c) || c === '.' || c === ',' || c === '%') { t.push({ k: 'num', v: c }); i++; continue; }
      if (/^[Ee][+-]/.test(s.slice(i))) { t.push({ k: 'num', v: s.slice(i, i + 2) }); i += 2; continue; }
      if (c === '/') { t.push({ k: 'num', v: '/' }); i++; continue; }
      t.push({ k: 'lit', v: c }); i++;
    }
    return t;
  }
  const esFecha = tk => tk.some(x => x.k === 'fecha');
  const condicion = s => { const m = /^(?:\[[A-Za-z]+\d*\])?\[(<=|>=|<>|=|<|>)\s*(-?[\d.]+)\]/.exec(s); return m ? [m[1], +m[2]] : null; };
  const cumple = (v, [op, n]) => ({ '<': v < n, '>': v > n, '=': v === n, '<=': v <= n, '>=': v >= n, '<>': v !== n })[op];
  // Separadores y fecha corta de la región de Windows (p. ej. es-GT: 1,234.56 y dd/mm/yyyy)
  function region(locale) {
    let loc = locale || 'es-ES';
    try { new Intl.NumberFormat(loc); } catch { loc = 'es-ES'; }
    const partes = new Intl.NumberFormat(loc, { useGrouping: true }).formatToParts(1234567.5), de = t => (partes.find(p => p.type === t) || {}).value;
    const corta = new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2001, 1, 3)))
      .map(p => ({ day: 'dd', month: 'mm', year: 'yyyy' })[p.type] || `"${p.value.replace(/[^ .\/-]/g, '')}"`).join('');
    return { locale: loc, dec: de('decimal') || ',', mil: de('group') || '.', corta };
  }

  // número -> texto «General»: hasta 11 cifras significativas
  function general(x, dec) {
    if (!isFinite(x)) return String(x);
    let s;
    if (x !== 0 && (Math.abs(x) >= 1e11 || Math.abs(x) < 1e-9)) s = x.toExponential(5).replace(/\.?0+e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2').toUpperCase().replace('E+', 'E+');
    else s = String(+x.toPrecision(11));
    return s.replace('.', dec);
  }
  const agrupa = (digs, mil) => digs.replace(/\B(?=(\d{3})+(?!\d))/g, mil);

  function fraccion(x, den) {                         // mejor fracción con denominador de hasta den
    let mejor = { n: Math.round(x), d: 1, e: Math.abs(x - Math.round(x)) };
    for (let d = 2; d <= den; d++) { const n = Math.round(x * d), e = Math.abs(x - n / d); if (e < mejor.e - 1e-12) mejor = { n, d, e }; }
    return mejor;
  }

  function formatoNumero(x, tk, o, esNeg) {
    // porcentaje y escala por comas finales
    let v = x, pct = 0;
    for (const t of tk) if (t.k === 'num' && t.v === '%') pct++;
    v *= Math.pow(100, pct);
    // posición de la parte numérica: de la primera a la última marca 0#? . , E /
    const marcas = tk.map((t, i) => (t.k === 'num' && t.v !== '%') ? i : -1).filter(i => i >= 0);
    if (!marcas.length) return tk.map(t => t.k === 'lit' ? t.v : t.k === 'esp' ? ' ' : t.k === 'num' ? '%' : '').join('');
    const ini = marcas[0], fin = marcas[marcas.length - 1];
    const cuerpo = tk.slice(ini, fin + 1), pre = tk.slice(0, ini), pos = tk.slice(fin + 1);
    const crudo = cuerpo.filter(t => t.k === 'num').map(t => t.v).join('');
    const lit = a => a.map(t => t.k === 'lit' ? t.v : t.k === 'esp' ? ' ' : t.k === 'num' ? '%' : '').join('');
    let txt;
    if (/[Ee][+-]/.test(crudo)) {                      // científica
      const m = /^([0#?,.]*)[Ee]([+-])([0#?]+)$/.exec(crudo);
      const mant = m ? m[1] : '0', dec = ((mant.split('.')[1]) || '').length, ex = m ? m[3].length : 2;
      if (v === 0) txt = (0).toFixed(dec).replace('.', o.dec) + 'E+' + '0'.repeat(ex);
      else { let e = Math.floor(Math.log10(Math.abs(v))), mm = v / Math.pow(10, e); if (Math.abs(+mm.toFixed(dec)) >= 10) { mm /= 10; e++; } txt = mm.toFixed(dec).replace('.', o.dec) + 'E' + (e < 0 ? '-' : (m && m[2] === '+' ? '+' : '')) + String(Math.abs(e)).padStart(ex, '0'); }
    } else if (crudo.includes('/')) {                  // fracción: «# ?/?», «# ??/??», «?/?»
      const der = crudo.split('/')[1], den = Math.pow(10, (der.match(/[0#?]/g) || []).length) - 1;
      const barra = cuerpo.findIndex(t => t.k === 'num' && t.v === '/'), hueco = cuerpo.slice(0, barra).findIndex(t => t.k === 'lit' && /\s/.test(t.v));
      const mixta = hueco > 0 && cuerpo.slice(0, hueco).some(t => t.k === 'num');          // «# ?/?»: parte entera aparte
      let ent = mixta ? Math.trunc(Math.abs(v)) : 0;
      const f = fraccion(mixta ? Math.abs(v) - ent : Math.abs(v), den || 9);
      if (mixta && f.n === f.d) { ent++; f.n = 0; }
      if (f.n === 0) txt = mixta ? String(ent) : '0'; else txt = (ent ? ent + ' ' : '') + f.n + '/' + f.d;
      if (v < 0 && !esNeg) txt = '-' + txt;
    } else {
      // escala por comas finales (cada una divide entre 1000) y detección de separador de miles
      let m = /^(.*?)(,+)$/.exec(crudo), escala = 0, c2 = crudo;
      if (m && /[0#?]/.test(m[1])) { escala = m[2].length; c2 = m[1]; }
      v /= Math.pow(1000, escala);
      const mil = /[0#?],[0#?]/.test(c2), partes = c2.replace(/,/g, '').split('.'), pi = partes[0], pd = partes[1] || '';
      const nd = pd.length, abs = Math.abs(v);
      let s = abs.toFixed(Math.min(20, nd)); if (abs >= 1e21) s = String(abs);
      let [e, d = ''] = s.split('.');
      const reqE = (pi.match(/0/g) || []).length;
      if (e === '0' && reqE === 0 && !/0/.test(pi)) e = '';       // «#.00» -> «.50»
      e = e.padStart(reqE, '0');
      // decimales opcionales (#) y de relleno (?)
      let dd = d; for (let k = pd.length - 1; k >= 0 && dd.length; k--) { if (pd[k] === '0') break; if (/[#?]/.test(pd[k]) && dd[dd.length - 1] === '0') dd = pd[k] === '?' ? dd.slice(0, -1) + ' ' : dd.slice(0, -1); else break; }
      // si todos eran opcionales y no queda nada, tampoco hay coma decimal
      const sinDec = !dd.trim();
      // enteros: los marcadores del patrón entero pueden llevar literales dentro (p. ej. 000-0000)
      const patE = cuerpo.filter(t => !(t.k === 'num' && (t.v === '.' || t.v === ','))).filter(t => t.k === 'num' || t.k === 'lit' || t.k === 'esp');
      const idxPunto = cuerpo.findIndex(t => t.k === 'num' && t.v === '.');
      const parteEntera = idxPunto >= 0 ? cuerpo.slice(0, idxPunto) : cuerpo, parteDec = idxPunto >= 0 ? cuerpo.slice(idxPunto + 1) : [];
      void patE;
      const litDentro = parteEntera.some((t, i) => t.k === 'lit' && parteEntera.slice(0, i).some(u => u.k === 'num' && /[0#?]/.test(u.v)) && parteEntera.slice(i + 1).some(u => u.k === 'num' && /[0#?]/.test(u.v)));
      let enteroTxt;
      if (litDentro) {
        const digs = e.split(''); const out = [];
        for (let i = parteEntera.length - 1; i >= 0; i--) {
          const t = parteEntera[i];
          if (t.k === 'num' && /[0#?]/.test(t.v)) { const d1 = digs.pop(); out.unshift(d1 !== undefined ? d1 : t.v === '0' ? '0' : t.v === '?' ? ' ' : ''); }
          else if (t.k === 'lit') out.unshift(t.v); else if (t.k === 'esp') out.unshift(' ');
        }
        enteroTxt = digs.join('') + out.join('');
      } else enteroTxt = mil ? agrupa(e, o.mil) : e;
      const litDec = parteDec.filter(t => t.k === 'lit').map(t => t.v).join('');
      txt = enteroTxt + (sinDec ? '' : o.dec + dd) + litDec;
      if (v < 0 && !esNeg && +abs.toFixed(nd) !== 0) txt = '-' + txt;
    }
    return lit(pre) + txt + lit(pos);
  }

  // fecha/hora: v = Date (UTC) o serial
  function formatoFecha(v, tk, o) {
    let d;
    if (v instanceof Date) d = v;
    else { d = new Date(Math.round(((o.base1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) + v * 864e5))); }
    if (isNaN(d)) return '#####';
    // número de serie de Excel: días desde el 30/12/1899 (o desde 1904). En el sistema 1900 Excel cuenta un 29/02/1900 que no existió y no admite negativos.
    const epoca = o.base1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    let serie = typeof v === 'number' ? v : (d - epoca) / 864e5, falso = null;
    if (!o.base1904) {
      if (serie < 0) return '########';
      if (serie < 61) {                                     // 0 → 00/01/1900; 1…59 → un día más que el calendario real; 60 → 29/02/1900
        const n = Math.floor(serie);
        falso = { Y: 1900, Mo: n > 31 ? 1 : 0, D: n > 31 ? n - 31 : n, W: (n + 6) % 7 };
      }
    }
    // décimas, centésimas o milésimas de segundo («mm:ss.0»): se redondea a lo que se muestra antes de partir la hora
    const punto = tk.findIndex((t, i) => t.k === 'num' && t.v === '.' && tk[i + 1] && tk[i + 1].v === '0');
    let decimas = 0; while (punto >= 0 && tk[punto + 1 + decimas] && tk[punto + 1 + decimas].v === '0') decimas++;
    const paso = Math.pow(10, 3 - Math.min(3, decimas)), red = new Date(Math.round(d.getTime() / (decimas ? paso : 1)) * (decimas ? paso : 1));
    d = red;
    const fraccionSeg = String(d.getUTCMilliseconds()).padStart(3, '0');
    const len = o.locale && o.locale.startsWith('es') ? 'es' : 'en';
    const { Y, Mo, D, W } = falso || { Y: d.getUTCFullYear(), Mo: d.getUTCMonth(), D: d.getUTCDate(), W: d.getUTCDay() }, h = d.getUTCHours(), mi = d.getUTCMinutes(), se = d.getUTCSeconds();
    const ampm = tk.some(t => t.v && String(t.v).startsWith('ampm:'));
    const p2 = n => String(n).padStart(2, '0');
    const elapsed = serie;                                  // duraciones: en los libros 1904 se cuentan desde 1904
    let nd = 0, out = '';
    tk.forEach((t, i) => {
      if (t.k === 'lit') { out += t.v; return; } if (t.k === 'esp') { out += ' '; return; } if (t.k === 'general') { out += general(+v, o.dec); return; }
      if (t.k === 'num') { if (t.v === '.' || t.v === '0') { out += t.v === '.' ? o.dec : fraccionSeg[nd++] || '0'; } else out += t.v === '%' ? '%' : t.v; return; }
      if (t.k !== 'fecha') return;
      const f = t.v;
      if (f.startsWith('ampm:')) { out += f.slice(5).toUpperCase().startsWith('A/P') ? (h < 12 ? 'A' : 'P') : (h < 12 ? 'AM' : 'PM'); return; }
      if (f === '[h]') { out += String(Math.floor(elapsed * 24)); return; } if (f === '[mm]') { out += p2(Math.floor(elapsed * 1440)); return; } if (f === '[ss]') { out += p2(Math.floor(elapsed * 86400)); return; }
      if (/^y/.test(f)) { out += f.length <= 2 ? p2(Y % 100) : String(Y); return; }
      if (/^d/.test(f)) { out += f.length === 1 ? D : f.length === 2 ? p2(D) : f.length === 3 ? DIAS[len][W].slice(0, 3) : DIAS[len][W]; return; }
      if (/^s/.test(f)) { out += f.length === 1 ? se : p2(se); return; }
      if (/^h/.test(f)) { const hh = ampm ? (h % 12 || 12) : h; out += f.length === 1 ? hh : p2(hh); return; }
      if (/^m/.test(f)) {
        // «m» es minutos si va justo tras una hora o justo antes de unos segundos; si no, es mes
        const prev = tk.slice(0, i).reverse().find(x => x.k === 'fecha'), next = tk.slice(i + 1).find(x => x.k === 'fecha');
        const minuto = (prev && /^(h|\[h\])/.test(prev.v)) || (next && /^s/.test(next.v));
        if (minuto) { out += f.length === 1 ? mi : p2(mi); return; }
        out += f.length === 1 ? Mo + 1 : f.length === 2 ? p2(Mo + 1) : f.length === 3 ? MESES[len][Mo].slice(0, 3) : f.length === 5 ? MESES[len][Mo][0] : MESES[len][Mo];
      }
    });
    return out;
  }

  // Punto de entrada. valor: number | Date | string | boolean. Devuelve {t: texto, num: es numérico (alinear a la derecha)}
  function formato(valor, codigo, o = {}) {
    o = { dec: ',', mil: '.', locale: 'es-ES', ...o };
    const f = codigo && codigo !== 'General' ? String(codigo) : 'General';
    if (typeof valor === 'boolean') return { t: valor ? 'VERDADERO' : 'FALSO', num: false, centro: true };
    if (typeof valor === 'string') {
      const sec = secciones(f), t = sec.length >= 4 ? sec[3] : sec.length === 1 && /@/.test(sec[0]) ? sec[0] : '@';
      return { t: tokens(t).map(x => x.k === 'lit' ? x.v : x.k === 'txt' ? valor : x.k === 'esp' ? ' ' : '').join('') || valor, num: false };
    }
    if (valor instanceof Date) {
      const tk = tokens(secciones(f)[0]);
      return { t: esFecha(tk) ? formatoFecha(valor, tk, o) : formatoFecha(valor, tokens('dd/mm/yyyy'), o), num: true };
    }
    if (typeof valor !== 'number' || !isFinite(valor)) return { t: String(valor), num: false };
    const sec = secciones(f);
    if (f === 'General') return { t: general(valor, o.dec), num: true };
    let idx = 0, esNeg = false;
    const cond = sec.map(condicion);
    if (cond.some(Boolean)) {                          // «[=1]"uno";[=2]"dos";0»: la primera que se cumpla; si no, la que no tiene condición
      idx = cond.findIndex(c => c && cumple(valor, c));
      if (idx < 0) idx = cond.findIndex((c, i) => !c && i < 3);
      if (idx < 0) return { t: general(valor, o.dec), num: true };
      esNeg = !!cond[idx] && valor < 0 && cond[idx][0][0] === '<' && cond[idx][1] <= 0;
    } else {
      if (sec.length >= 2 && valor < 0) { idx = 1; esNeg = true; }
      if (sec.length >= 3 && valor === 0) idx = 2;
    }
    const tk = tokens(sec[idx] !== undefined ? sec[idx] : sec[0]);
    if (tk.some(t => t.k === 'general')) return { t: tk.map(t => t.k === 'general' ? general(esNeg ? Math.abs(valor) : valor, o.dec) : t.k === 'lit' ? t.v : '').join(''), num: true };
    if (esFecha(tk)) return { t: formatoFecha(valor, tk, o), num: true };
    return { t: formatoNumero(valor, tk, o, esNeg), num: true };
  }
  // ¿este formato es de fecha? (para saber si un número es una fecha)
  const formatoEsFecha = codigo => !!codigo && codigo !== 'General' && esFecha(tokens(secciones(String(codigo))[0]));

  const XF = { region, formato, formatoEsFecha, general, secciones, tokens };
  if (typeof module !== 'undefined' && module.exports) module.exports = XF; else raiz.XF = XF;
})(typeof window !== 'undefined' ? window : globalThis);
