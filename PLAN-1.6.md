# Mi PDF — plan 1.6 / 1.7 / 1.8: todo lo de iLovePDF, bien hecho

Meta: que Mi PDF tenga TODAS las herramientas de iLovePDF que se pueden hacer en local, y que cada una saque **≥ 8,5/10** con la rúbrica de la sección 3.
Roles: **Opus** escribe las órdenes de cada tanda, revisa y puntúa. **Sonnet** implementa una tanda por pasada, en su rama.

## 0. Reglas (las de PLAN.md siguen todas)
- Todo local. La única red es el buscador de actualizaciones. Excepciones nuevas, las dos opcionales y apagadas por defecto: Ollama en **127.0.0.1** (T16) y, solo si el usuario lo aprueba, «HTML desde una dirección web» (T10).
- Cada edición del documento abierto pasa por `editar()` (una sola edición, Ctrl+Z la deshace entera). Lo que crea archivos nuevos no toca el documento abierto.
- Interfaz en español, en segunda persona y con frases cortas («Elige», «Guarda»). Tokens CSS, tema claro/oscuro, iconos SVG de trazo, sin emojis. `aria-label` + `title` en los botones de solo icono. Foco visible. Contraste 4,5:1 en ambos temas.
- Seguridad: el **proceso principal genera los nombres** de archivo y las rutas; el renderer nunca manda rutas. Toda entrada IPC se valida (tipo, tamaño máximo, primeros bytes: `%PDF-`, `PK\x03\x04`, PNG, JPEG). Nunca se pisa un archivo (« (2)»). Nunca se sobrescribe el original en lotes.
- Dependencias nuevas: solo JS/WASM, con licencia permisiva y copiadas en `lib/` (no CDN), anotadas en `lib/LICENCIAS.txt`. Cada módulo se carga perezoso (patrón `extraerCargar`/`cargarScript`). CSP sin cambios (`script-src 'self'`).
- No romper nada de lo que hay: actualizar, ajustes, JS, rotar, borrar, extraer, dividir, unir, texto, OCR, quitar texto, extraer imágenes, ocultar, formularios, imprimir, contraseñas.

### Criterios comunes (C1–C12): valen para CADA herramienta y no se repiten abajo
- C1 Edición con `editar()`: una sola entrada de deshacer; Ctrl+Z deja los bytes idénticos a los de antes; mensaje de toast con «Deshacer».
- C2 PDF cifrados: funciona sobre el descifrado y se vuelve a cifrar al guardar. Las copias o archivos que salen de él usan `conProteccion()`. En solo lectura se bloquea con el mensaje de siempre.
- C3 Tareas de más de 1 s: barra con «Página X de N» (o «Archivo X de N»), `aria-live`, Cancelar o Esc la paran en menos de 1 s y **no queda nada a medias**.
- C4 Documento fijado (`doc0/bytes0`): si cambia durante la tarea, no se aplica ni se guarda nada. Abrir otro PDF mientras tanto queda en cola.
- C5 Errores en español, que digan qué hacer, sin rutas ni trazas. Nunca un «Error: undefined».
- C6 Diálogo: etiquetas visibles, valores por defecto sensatos, el foco en el primer campo, Intro aplica, Esc cancela, todo usable con teclado y validación junto al campo (`#terr`).
- C7 IPC validado y nombres generados en main (ver T0).
- C8 Sin red (salvo las excepciones indicadas). Se comprueba con `session.webRequest` en pruebas.
- C9 Módulo nuevo cargado solo al usarlo; el arranque no empeora más de 50 ms.
- C10 Entrada en `CMD` (Ctrl+K) con `g/ic/t/d/kw/edita/libre/ok/no`; atajo en el panel `?` si lo tiene.
- C11 Documentación: sección «hecho» y «límites conocidos» en este archivo (como PLAN.md 1.4/1.5).
- C12 Prueba de humo sin regresiones: la lista de T0 pasa entera.

### Equipo de pruebas común (lo crea T0: `tools/fixtures/generar.js`, con pdf-lib, no se empaqueta)
`texto.pdf` (10 páginas, títulos, listas y tabla), `escaneado.pdf` (5 páginas JPEG a 300 ppp), `form.pdf` (AcroForm: texto, casilla, lista, radio), `clave.pdf` (AES-256, contraseña de apertura «1234»), `restringido.pdf` (solo de propietario), `girado.pdf` (/Rotate 90 y 270 con CropBox desplazado), `mixto.pdf` (A4 + Carta + apaisada), `grande.pdf` (300 páginas), `danado.pdf` (xref rota y bytes truncados), `unicode.pdf` (ñ, ç, griego, cirílico), `js.pdf`, `marcadores.pdf`, `anotado.pdf`, `fotos/` (JPEG de móvil con EXIF Orientation 6 y 8, PNG con alfa, WEBP), `v1.pdf`/`v2.pdf` (para comparar: una palabra cambiada, un párrafo añadido, una página borrada y otra movida), `tabla.pdf` (tablas con y sin líneas), `campos-sin-form.pdf` (formulario impreso con líneas «____», recuadros y ☐), `doc.docx`, `hoja.xlsx`, `pagina.html`.

---

## 1. Lo que ya tenemos (iLovePDF → Mi PDF)

| iLovePDF | Mi PDF | Dónde / qué falta |
|---|---|---|
| **Unir PDF** | 🟡 | Botón «Unir» (`bmerge`): añade **un** PDF **al final**. Faltan: varios archivos, ordenarlos, rangos por archivo, posición de inserción y marcadores por archivo. |
| **Dividir PDF** | 🟡 | «Dividir» (`bsplit`): un PDF por página (o por las elegidas). Faltan: rangos personalizados, cada N páginas, por marcadores, pares/impares. |
| **Borrar páginas** | ✅🟡 | Elegir + Supr / menú contextual. Falta escribir un rango («2, 5-9, pares») y detectar páginas en blanco. |
| **Extraer páginas** | ✅🟡 | «Extraer» (elegidas → un PDF). Falta rango escrito y «cada página en un PDF aparte» desde el mismo diálogo. |
| **Organizar PDF** | ✅🟡 | Miniaturas: arrastrar, rotar, duplicar, en blanco, borrar, extraer. Faltan: insertar páginas de otro PDF en una posición, rotar a la izquierda o 180°, invertir el orden y una vista de cuadrícula grande. |
| **Escanear a PDF** | ❌ | — |
| **Comprimir PDF** | 🟡 | «Optimizar»: quita huérfanos y usa object streams. **No recomprime imágenes**, así que el ahorro es mínimo en escaneos. Faltan niveles. |
| **Reparar PDF** | ❌ | qpdf ya está y sabe reconstruir la xref, pero no se usa para esto. |
| **OCR PDF** | ✅ | 1.4.0 (español/inglés, capa invisible). Fuera de alcance de 1.6: más idiomas y orientación (ver sección 4). |
| **JPG a PDF** | ✅🟡 | «Crear PDF desde imágenes» (ajustar/A4/Carta, margen, girar según la imagen). Faltan: **orientación EXIF** (las fotos de móvil salen tumbadas: se incrustan los bytes JPEG tal cual; verificar), miniaturas y arrastrar, WEBP/BMP/GIF y «un PDF por imagen». |
| **Word a PDF** | ❌ | — |
| **PowerPoint a PDF** | ❌ | **Se descarta** (ver T10). |
| **Excel a PDF** | ❌ | — |
| **HTML a PDF** | ❌ | — |
| **PDF a JPG** | 🟡 | «Exportar como imágenes» (solo PNG, 72/144/216 ppp) + «Extraer imágenes» ✅ (modo de imágenes incrustadas de iLovePDF, ya superior). Faltan JPG con calidad y 300/600 ppp. |
| **PDF a Word** | ❌ | — |
| **PDF a PowerPoint** | ❌ | — |
| **PDF a Excel** | ❌ | — |
| **PDF a PDF/A** | ❌ | — |
| **Rotar** | ✅🟡 | 90° a la derecha de las elegidas. Faltan izquierda/180 y varios archivos (T17). |
| **Números de página** | 🟡 | Formato `{n}/{total}`, 6 posiciones, tamaño, margen y «empezar en». Faltan tipografía (fuente, negrita, color), saltar la portada, i/I/a, páginas enfrentadas y opacidad. |
| **Marca de agua** | 🟡 | Texto centrado: tamaño, ángulo, opacidad y color. Faltan: **imagen**, posición (9), mosaico, debajo del contenido, tipografía y marcarla como Watermark. |
| **Recortar** | ✅🟡 | Márgenes o arrastre; a la actual, las elegidas o todas. Falta detectar los márgenes blancos automáticamente. |
| **Editar PDF** | ✅🟡 | Texto, imagen, formas, mano alzada, resaltar y notas. Falta tipografía en Texto (fuente, tamaño, negrita/cursiva, alineación). |
| **Formularios** | ✅🟡 | Crear, editar, rellenar y aplanar ✅. Falta **detectar los campos automáticamente**. |
| **Desbloquear** | ✅ | «Quitar la protección» (qpdf). |
| **Proteger** | ✅ | AES-256 + permisos. |
| **Firmar** (uno mismo) | ✅🟡 | Dibujar o escribir, firmas guardadas, sello de fecha. Faltan iniciales, firma desde imagen (con fondo quitado), nombre/texto y «en todas las páginas». |
| **Pedir firmas** | ❌ | **No se hará**: necesita un servidor en la nube. |
| **Ocultar (redactar)** | ✅🟡 | Zonas a mano; la página se rasteriza con comprobaciones de fugas muy completas. Faltan **buscar y ocultar** (términos y patrones), limpiar los metadatos y dejar buscable el resto (OCR). |
| **Comparar PDF** | ❌ | — |
| **Resumir (IA)** | ❌ | Opcional con Ollama local (T16). |
| **Traducir (IA)** | ❌ | Opcional con Ollama local (T16). |
| **PDF a Markdown** | ❌ | Sin IA, por heurística (T9). |
| **Flujos / lotes** | ❌ | — |

Extras que iLovePDF no tiene y Mi PDF sí: quitar texto, recortar zona como imagen, exportar páginas sin texto, editor de JS, ajustar a A4/Carta, propiedades, vistas de lectura, búsqueda avanzada, imprimir con rangos y todo sin subir nada a Internet.

---

## 2. Lo que vamos a agregar (tandas)

Notas para cada tanda:
- Sonnet trabaja en la rama `t<N>-<nombre>` desde `main`.
- Las cifras de velocidad se miden en el PC del usuario con el equipo de pruebas.
- Las «Notas esperadas» son la estimación honesta de Opus.

### VERSIÓN 1.6.0 — Organizar y optimizar

#### T0 · Base común (antes de todo; no se ve, pero todo lo usa)
- **`rangos(texto, n)`** en app.js: entiende `1-3, 7, 10-`, `-4`, `pares`, `impares` y `última` (sin importar tildes ni mayúsculas). Devuelve índices ordenados y sin repetir, o `{error: 'La página 14 no existe: el documento tiene 12.'}`. Con autoprueba (`console.assert`) de 15 casos.
- **`tarea({titulo, total, paso, cancelar})`**: barra de progreso y cancelación reutilizable, sacada de la del OCR (`ocr-ui.js`). Todas las herramientas largas la usan.
- **Guardado genérico en main**: extender `save-gen-*` con `tipo ∈ {pdf, jpg, png, docx, xlsx, pptx, md, txt}` y `sufijo` de una lista blanca (`dividido`, `parte`, `comprimido`, `reparado`, `pdfa`, `convertido`…), más `n`/`pagina` enteros. Main compone `<base del documento>-<sufijo>[-n].<ext>` (base = nombre del archivo abierto sin caracteres prohibidos de Windows y con 80 caracteres como máximo), comprueba los primeros bytes por tipo (`%PDF-`, `PK\x03\x04`, UTF-8 válido para md/txt) y usa `libre()`.
- **`open-files`** en main: varios archivos con filtros por tipo (`pdf`, `imagen`, `office`, `html`), tope de 200 MB por PDF y 40 MB por imagen, y comprobación de los primeros bytes. Devuelve `{files:[{id, name, data}], errors}`. `id` es opaco; nunca hay ruta.
- `tools/fixtures/generar.js` + `tools/humo.md` (lista de prueba de humo para C12).
- **Aceptación**: `rangos` pasa sus autopruebas; main rechaza un `tipo`/`sufijo` desconocido, unos bytes que no coinciden y nombres con `..\`; ninguna función existente cambia de comportamiento.

**Hecho (T0)**
- `rangos(texto, n)`, `rangosGrupos(texto, n)` (un grupo por cada trozo, para «dividir por rangos») y `rangoTexto(idx)` en app.js. Entienden `1-3, 7, 10-`, `-4`, `3-última`, `pares`, `impares`, `última`, sin tildes ni mayúsculas, guion largo y `;`. Autoprueba de 16 casos que se ejecuta al cargar (`rangos.fallos`, `console.assert`); tarda < 1 ms.
- `tarea({titulo, total, paso, cancelar, unidad})` en app.js: diálogo modal propio (`#dtarea`) con barra, «Archivo/Página X de N» en `aria-live`, Cancelar y Esc. Sale solo si la tarea pasa de 250 ms, funciona encima de otro diálogo y devuelve `{cancelado, hechos, error}`. Cancela antes del paso siguiente (medido: 5 ms). El OCR conserva su barra propia (no se tocó para no arriesgar una regresión); migrarla es un cambio mecánico aparte.
- Main: `save-gen-*` acepta además `{sufijo, ext, n?, pagina?, data}` con `ext ∈ {pdf, jpg, png, docx, xlsx, pptx, md, txt}` y `sufijo` de lista blanca (`dividido, parte, extracto, pagina, pares, impares, comprimido, reparado, pdfa, convertido, imagen, texto, resumen`). Main compone `<base>-<sufijo>[-p<pagina>][-<n>].<ext>` con la base del documento abierto saneada (sin `<>:"/\|?*` ni controles, sin puntos/espacios al final, nombres reservados de Windows → `documento`, 80 caracteres como máximo), comprueba los primeros bytes (`%PDF-`, `PK\x03\x04`, PNG/JPEG, UTF-8 válido para md/txt) y usa `libre()`. Escribe cada archivo a un temporal y lo renombra. Los tipos antiguos (imagen, zona, sin-texto) no cambiaron.
- `open-files` ({filtro: pdf|imagen|office|html, multi}) → `{files:[{id, name, data}], errors}`: tope 200 MB por PDF, 40 MB por imagen (100 MB office, 20 MB html), primeros bytes comprobados, `id` opaco, nunca rutas. `MIPDF_TEST_OPEN_FILES` (solo si no está empaquetada) sustituye al diálogo en las pruebas, igual que `MIPDF_TEST_SAVE_DIR`.
- `tools/fixtures/generar.js` (no se empaqueta: no está en `build.files`) crea todo el equipo de pruebas con datos sintéticos; las imágenes (escaneado, fotos con EXIF 6/8, PNG con alfa, WEBP) usan Pillow si hay Python. `tools/humo.md` es la lista de la prueba de humo.
- Pruebas hechas (arnés propio con CDP sobre Electron, carpeta temporal): autoprueba de rangos; main rechaza sufijo/ext desconocidos, `..\\` en sufijo y `n`, bytes que no coinciden (pdf, docx, md no UTF-8), datos vacíos o no binarios (10 casos) sin escribir nada; acepta pdf/xlsx/md/txt con los nombres esperados; base `..\..\a:b*?"<>|con.pdf` → `abcon`, 200 caracteres → 80, `CON.pdf` → `documento`; sin temporales sobrantes; `open-files` con filtro pdf (1 válido, 4 errores: falso, imagen, inexistente, docx), office, imagen y filtro inventado.

**Límites conocidos (T0)**
- `rangos` con `pares`/`impares` cuentan por número de página (la 2 es par), no por posición dentro de otro rango.
- La cabecera `%PDF-` se acepta en los primeros 1024 bytes (como pdf.js y Acrobat). `.html` solo comprueba que haya una `<` al principio.
- `tarea` no puede interrumpir un único paso que dure más de 1 s (el paso debe ser corto, o llamar a su propio `cancelar`).
- El nombre base viene del `name` que el renderer comunica a main con `set-dirty` (no de la ruta): si se llama a `save-gen-*` antes de abrir ningún documento, la base es `documento`.

#### T1 · Dividir, extraer y borrar con rangos; rotar más
- **Dividir PDF…** (el botón `bsplit` abre ahora un diálogo; Ctrl+K «Organizar»). Modos (radio):
  - «Cada página en un PDF» (por defecto si no hay selección).
  - «Por rangos» (campo `1-3, 4-8, 9-`, cada rango es un archivo).
  - «Cada N páginas» (N=2).
  - «Por marcadores de primer nivel» (solo si hay outline).
  - «Pares e impares en dos archivos».
  - Vista previa en texto: «Se crearán 4 archivos: 1–3, 4–8, 9–12…».
  - Opción «Unir los rangos en un solo PDF». Guarda con T0 (carpeta una vez).
- **Extraer páginas…** (`bext`): campo de rango, rellenado con las elegidas («2, 5-7»), y casilla «Cada página en un archivo aparte».
- **Borrar páginas…** (Ctrl+K): campo de rango + botón «Elegir páginas en blanco» (página en blanco = sin texto, sin anotaciones y casi blanca al dibujarla a 20 ppp: más del 99,5 % de píxeles con luminancia > 245). Marca las encontradas en las miniaturas para revisarlas antes. Pide confirmación con el número de páginas.
- **Rotar**: menú contextual y Ctrl+K con «Girar a la derecha», «Girar a la izquierda» y «Girar 180°»; atajos Ctrl+R / Ctrl+Mayús+R. «Invertir el orden de las páginas».
- Técnica: `subdoc()` ya conserva los formularios. Marcadores: al dividir por marcadores, cada parte se llama `-parte-N` y lleva su título en `/Title`.
- Bordes: rango vacío o fuera de límites, con el error junto al campo; un rango que deja 0 páginas al borrar («Deja al menos una página»); PDF con formularios y cifrado (C2); 300 páginas.
- **Aceptación**:
  - Dividir `grande.pdf` en 300 archivos en < 15 s, con progreso y cancelación (al cancelar no queda ningún archivo a medias; los ya escritos se listan).
  - Cada parte se abre en pdf.js y conserva el texto, los enlaces internos de su rango y los campos de formulario de sus páginas.
  - Detectar páginas en blanco no falla en `escaneado.pdf` (ninguna en blanco) ni en una página con solo un pie «Página 3».
  - Rotar 180° en `girado.pdf` respeta el CropBox.

**Hecho (T1)**
- Código nuevo en `organizar.js` (carga perezosa con `orgCargar`, en `build.files`). `bsplit`, `bext`, el menú de la miniatura y Ctrl+K («Organizar») lo usan.
- **Dividir PDF…**: cada página (o las elegidas), por rangos (`1-3, 4-8, 9-`, cada rango = un archivo; casilla «Unir los rangos en un solo PDF»), cada N páginas, por marcadores de primer nivel (lo anterior al primer marcador va con el primero; `/Title` de cada parte = título del marcador; nombres `-parte-N`) y pares/impares en dos archivos. Vista previa en texto («Se crearán 3 archivos: 1–3, 4–8, 9–12») y error junto al campo (`#terr`) mientras se escribe. Carpeta una sola vez con `save-gen-ini`, un archivo por mensaje, barra «Archivo X de N» y Cancelar/Esc; al cancelar quedan solo archivos completos y el diálogo los lista.
- **Extraer páginas…**: campo de rango rellenado con las elegidas (o la actual) y casilla «Cada página en un archivo aparte»; usa `<base>-extracto.pdf` o `-pagina-N`.
- **Borrar páginas…** (Ctrl+K): rango (`pares`, `última`…) + «Elegir páginas en blanco» (sin texto, sin anotaciones y > 99,5 % de píxeles con luminancia > 245 a 20 ppp, con barra y Cancelar). Las encontradas se marcan en las miniaturas; «Borrar» pide una segunda pulsación con el número («Borrar 2 páginas»); cambiar el campo reinicia la confirmación; «Deja al menos una página». Una sola edición con `editar()` (Ctrl+Z).
- **Girar**: derecha (Ctrl+R), izquierda (Ctrl+Mayús+R) y 180° en el menú de la miniatura, Ctrl+K y el panel `?`; sin selección gira la página actual. Solo cambia `/Rotate`, el CropBox no se toca. **Invertir el orden de las páginas** (Ctrl+K).
- `subdoc()` ahora repara los enlaces internos: pdf-lib copiaba el destino de un enlace como otra página suelta (enlace roto y archivo más grande); ahora apunta a la página nueva y, si el destino no está en la parte, el enlace se quita. Las partes de PDF con formulario también limpian huérfanos y quitan marcadores/`/Dests`/`/OpenAction` que apuntaban a páginas ausentes. `marcadores.pdf` por marcadores: 15 KB → 5,6 KB por parte.
- C2/C4: PDF cifrados salen cifrados con la misma protección (`conProteccion`); solo lectura bloquea con el mensaje de siempre; si el documento cambia durante la tarea se detiene y lo dice; mientras hay un diálogo abierto, abrir otro PDF queda en cola. Los errores de aviso ya no llevan el prefijo «No se pudo:» en los diálogos.
- Pruebas hechas (arnés CDP; todas OK, 0 fallos, 70+ comprobaciones):
  - `girado.pdf`: girar 180/izquierda/derecha + atajos Ctrl+R / Ctrl+Mayús+R, rotación correcta en las 4 páginas (0/90/270/180), CropBox idéntico, Ctrl+Z ×4 deja `bytes` igual; sin selección gira la actual; invertir y Ctrl+Z.
  - `texto.pdf`: por rangos (3+5+2 páginas, la parte 2 empieza en «Capítulo 4» y mantiene el texto en pdf.js), segundo guardado no pisa (`(2)`), pares/impares, cada N, unir rangos (4 páginas), selección, extraer `2-3, 7` (rellenado desde la selección) y `pares, última` en archivos aparte; errores junto al campo.
  - `marcadores.pdf`: 3 partes de 4 páginas con su título y enlaces internos a las páginas de su parte; `form.pdf`: la parte de la página 2 conserva `acepto2, nombre2, pais2, tipo2`; `mixto/girado/anotado/unicode` partidos y todos los PDF generados pasan `qpdf --check` (wasm) sin avisos.
  - `grande.pdf` (300 páginas): 300 archivos en 1,1–1,4 s (el tope era 15 s); Cancelar y Esc paran en 5–7 ms, quedan solo archivos completos que abren bien y el diálogo los lista.
  - Páginas en blanco: `blancos.pdf` (texto, blanca, solo el pie «Página 3», blanca, cuadrado gris) encuentra exactamente la 2 y la 4; `escaneado.pdf`: ninguna (0,9 s); Borrar 2 → confirmación → quedan 3 → Ctrl+Z igual; rango fuera de límites y «Deja al menos una página».
  - `clave.pdf` (AES-256): las partes salen cifradas y abren con «1234»; solo lectura; el documento cambia a mitad (se detiene tras 22 archivos); Supr, toast «Deshacer», Ctrl+K («girar», «dividir», «separar», «invertir», «blanco»).
  - Capturas en tema claro y oscuro de los diálogos, la barra y el menú.

**Límites conocidos (T1)**
- Un PDF con formulario se parte recargando el documento entero por cada parte (se conserva el `/AcroForm`): con muchas partes y PDF grandes es más lento que sin formulario (`form.pdf`, 2 páginas, es inmediato; no se midió 300 páginas con formulario).
- Los PDF cifrados se cifran de nuevo con qpdf por cada parte (unos cientos de ms cada una).
- Los marcadores de segundo nivel no se llevan a las partes (cada parte sale sin outline); los destinos con nombre (`/Dests`, `/Names`) tampoco: un enlace que usa un destino con nombre no funciona en la parte.
- Detección de blancas: una mancha o un detalle diminuto (< 0,5 % de la página a 20 ppp, p. ej. un punto) no se considera contenido, y un escaneo con mucho ruido no sale como blanco. Por eso se revisan en las miniaturas antes de borrar.
- `bdel`/Supr siguen borrando al instante (con Ctrl+Z), como antes; la confirmación es solo del diálogo nuevo.
- El icono de «Girar 180°» es el mismo que el de la derecha.

**Revisión T0/T1 (12 defectos corregidos)**
Cola de ediciones (`editar` serializa; Ctrl+R ignora la repetición), «pares/impares» vacío da error claro, foco inicial en el radio marcado de Dividir, `open-files` con `Object.hasOwn`, lectura asíncrona y tope total de 1 GB, Borrar comprueba solo lectura antes de abrir y restaura la selección al cancelar, nombre base sin nombres reservados ni caracteres bidi, temporales con `wx` + sufijo aleatorio y `libre()` recalculado antes de renombrar, «Cada N» exige entero, `subdoc` recibe `srcBytes`, icono propio de girar 180° y botón «Girar».

**Hecho (T2)**
- `unir.js` (carga perezosa): **Unir PDF…** (botón de la barra y Ctrl+K, también sin documento abierto: crea uno nuevo sin ruta). Lista con miniatura, nombre, páginas, campo «Páginas» con rangos, arrastrar, Subir/Bajar, Alt+↑/↓, Quitar; el documento abierto es el primer elemento y se puede mover. Opciones: marcador por archivo y hoja en blanco entre archivos impares. Cifrados: contraseña por archivo; dañados o sin contraseña quedan en rojo con el motivo y no bloquean. Campos duplicados se renombran (`nombre_2`) sin campos huérfanos. Deshacer restaura todo.
- **Insertar PDF…** (menú de miniatura y Ctrl+K): archivo, rango, antes/después de la página X.
- **Vista de cuadrícula** (botón en Páginas y Ctrl+K «Organizar páginas»): 3–8 columnas, flechas, Espacio, Mayús+flechas mueve, Supr, menú contextual, arrastre múltiple, Esc vuelve.
- Pruebas: 10 archivos / 500 páginas unidos en ~0,45 s; orden y rangos respetados; marcadores correctos.

**Segunda revisión (T1/T2)**
`editar()` aplica lo pendiente (valores, trazos, caja) ANTES de entrar en la cola, así `aplicar*` ya no se bloquea a sí mismo; ningún `editar` anida otro dentro de su función. Unir con el documento abierto se construye SOBRE él (conserva adjuntos, capas, etiquetas, JavaScript, metadatos) y sus marcadores quedan dentro del marcador de su archivo; los de los demás archivos también (destinos con nombre no). Cuadrícula: Ctrl+R, Ctrl+Mayús+R y Supr actúan sobre la celda con el foco, primeras miniaturas al instante y ayuda propia. Insertar: foco en «Elegir archivo…» y selección solo si sale bien.

**Límites conocidos (T2)**
Los destinos con nombre (`/Dests`, `/Names`) se descartan si se quitan páginas del documento abierto; los marcadores solo mantienen destinos a página (se pierde color/estilo); el resultado conserva solo el cifrado del documento abierto; el resultado no hereda permisos de los archivos añadidos.

#### T2 · Unir de verdad e insertar
- **Unir PDF…** (`bmerge` abre un diálogo; también «libre» sin documento abierto, y entonces crea uno nuevo sin ruta):
  - Lista de archivos con miniatura de la 1.ª página, nombre, nº de páginas y campo «Páginas» (vacío = todas, admite rangos).
  - Arrastrar para ordenar + botones Subir/Bajar (teclado) y Quitar.
  - El documento abierto aparece como primer elemento y se puede mover.
  - «Añadir archivos» (multi).
  - Opciones: «Crear un marcador por archivo» (activada) y «Insertar una página en blanco entre archivos para imprimir a doble cara cuando un archivo tenga páginas impares».
- **Insertar páginas de otro PDF…** (menú contextual de la miniatura: «Insertar PDF aquí…»): elige el archivo, el rango y «antes/después de la página X».
- **Vista de cuadrícula** (Ctrl+K «Organizar páginas», o un botón en la pestaña Páginas): las miniaturas ocupan el visor (3–8 columnas según el ancho), con arrastre múltiple, Supr, menú contextual y Esc para volver. Reutiliza `moverPaginas()`.
- Técnica: `copyPages` + `sinPaginaEnWidgets` + `unirCampos` (ya existen). Archivos cifrados: `descifrar()` uno a uno (contraseña por archivo, con el nombre en el diálogo). Marcadores: crear un outline nuevo con `/First`/`/Last`/`/Next` (pdf-lib a mano), conservando los outlines internos de cada archivo como hijos cuando sea posible; si no, solo el de primer nivel (escrito en límites).
- **Aceptación**:
  - Unir 10 archivos (500 páginas) en < 15 s, en el orden mostrado y con los rangos respetados.
  - Formularios con nombres repetidos → `nombre_2`; nada de campos sin página.
  - Un archivo dañado o con la contraseña mal se marca en rojo en la lista con el motivo y no bloquea a los demás.
  - Deshacer devuelve el documento anterior entero.
  - La cuadrícula funciona solo con teclado (flechas, Mayús+flechas para mover).

**Hecho (T3)**
- `comprimir.js` + `comprimir-worker.js` (perezosos). **Comprimir PDF** sustituye a «Optimizar» (misma entrada de Ctrl+K, `kw` «optimizar reducir»): niveles Máxima (100 ppp, q 0,55), Recomendada (150 ppp, q 0,72, por defecto), Poca (220 ppp, q 0,85) y Sin tocar las imágenes; casillas XMP, PieceInfo/miniaturas y linealizar (qpdf wasm lo soporta: pasa `--check-linearization`).
- Imágenes: se recorren las páginas siguiendo `q/Q/cm` (también dentro de Form XObjects) y se toma la caja MÁS grande de cada imagen para calcular los ppp reales; se salta lo de menos de 20 KB, 1 bit, JPX, máscaras especiales, Indexed pequeñas y lo que ya está por debajo del objetivo. JPEG sencillo: lo decodifica el hilo de trabajo; el resto, pdf.js. `/SMask` -> color a JPEG y alfa a gris Flate. Hasta 3 hilos. Nunca se sustituye una imagen por otra mayor (umbral 97 %) ni se aplica un resultado mayor que el original. Después, qpdf (flujos de objetos + recompresión nivel 9).
- Resultado «12,4 MB → 3,1 MB (−75 %)» y vista previa antes/después (recorte a tamaño real) de la imagen más grande. Aviso si hay firmas digitales. Cancelar deja el documento intacto; Ctrl+Z devuelve el archivo anterior byte a byte.
- **Reparar PDF**: se ofrece solo al fallar la apertura (no por contraseña) y en Ctrl+K («Reparar PDF…», elige archivo). Paso 1 qpdf; paso 1b pdf-lib (lee los objetos sin fiarse de la xref, recupera la raíz); paso 2 «Reconstruir como imágenes» (200 ppp) con aviso. Informe «Recuperé 10 de 12 páginas. Las páginas 4 y 9 estaban vacías o dañadas.»; las páginas ilegibles quedan en blanco para que el archivo pase `qpdf --check`. Se abre como documento nuevo sin ruta (`-reparado`). Casilla opcional de OCR al terminar.
- Equipo de pruebas: `imagenes.pdf` (fotos, CMYK, PNG con alfa, foto repetida), `escaneado-100.pdf` (con `--grande`), `danado.pdf` (sin xref ni trailer: recuperable), `danado-corte.pdf` (cortado al 80 %: irrecuperable), `danado-parcial.pdf` (páginas 4 y 9 estropeadas), `destinos.pdf` (destinos con nombre).
- Revisión 3: `destExplicito`, `resolverDestinos` (enlaces con destino con nombre al unir/dividir/insertar), `limpiarDestinos` (borrar páginas poda marcadores, enlaces, `/OpenAction`, `/Dests` y `/Names/Dests`), `paginasVivas` (la caché de `getPages()` guarda las páginas borradas), `/PageLabels` se quita al unir e insertar.

- **Revisión 4**: `unir` ya no pierde los enlaces del documento abierto (`limpiarDestinos` va después de `repararEnlaces`; prueba: `texto.pdf` abierto + `imagenes.pdf` = 11 enlaces, `destinos.pdf` abierto + `imagenes.pdf` = 13); las páginas dañadas de un archivo a unir salen en blanco y se avisa «N dañadas: se unirán en blanco» (`danado-parcial.pdf` + `tres.pdf` pasa `qpdf --check`). Reparar: reintento cortando tras el último `endobj` y rehaciendo el árbol de páginas si falta (`cortado.pdf`: «Recuperé 6 páginas. Al archivo le faltaba el final, así que puede que falten páginas.»). Comprimir: linealizar sin ganancia ya no falla («Linealizado (X → Y)»; solo se rechaza si pesa más de un 10 % + 4 KB), sin ahorro real (< 1 % o < 2 KB y sin imágenes reducidas) no se aplica ni crea paso de deshacer, el informe del paso 2 cuenta también las páginas ya marcadas como dañadas, la vista previa elige la zona con más detalle (y se copia fuera del hilo: un `ImageBitmap` que sale de un Worker llegaba transparente, ahora viaja como PNG), el resultado sale una sola vez y los controles se desactivan. Cifrar tras linealizar conserva la linealización (`qpdf-encrypt` con `linearize`).

**Límites conocidos (T3)**
- qpdf WebAssembly no reconstruye una xref rota por sí mismo: por eso existe el paso pdf-lib. Un archivo cortado sin catálogo ni árbol de páginas no se puede recuperar.
- Las imágenes CMYK pasan a RGB; JPEG 2000 y las de 1 bit (CCITT/JBIG2/máscaras) se dejan como están; las que solo se usan en patrones, anotaciones o en línea no se tocan; una imagen compartida se reduce según su uso más grande.
- Linealizar puede hacer el archivo algo mayor: si se pide, se respeta. Las firmas digitales se invalidan. Abrir y guardar el documento con pdf-lib bloquea la interfaz el tiempo que tarde el archivo (no se midieron bloqueos de más de 50 ms durante el trabajo de píxeles).
- Reparar: la comprobación de «vacía o dañada» usa pdf.js; una página realmente en blanco se cuenta como vacía.

#### T3 · Comprimir de verdad, reparar y optimizar para la web
- **Comprimir PDF** (sustituye a «Optimizar»: el mismo id de CMD y `kw` «optimizar reducir»). Niveles (radio, con texto de ayuda):
  - «Máxima compresión» (imágenes a 100 ppp, JPEG calidad 0,55).
  - «Recomendada» (150 ppp, 0,72) — por defecto.
  - «Poca compresión» (220 ppp, 0,85).
  - «Sin tocar las imágenes» (lo de hoy).
  - Casillas: «Quitar metadatos XMP», «Quitar miniaturas incrustadas y datos de edición (PieceInfo)», «Optimizar para ver en la web (linealizar)».
  - Al terminar: «12,4 MB → 3,1 MB (−75 %)» + vista previa antes/después de la imagen más grande (zoom 1:1, en dos columnas).
- Técnica (`comprimir.js`, perezoso):
  1. Recorrer las imágenes con `extBuscar` (extraer-ui.js), deduplicadas por referencia.
  2. Calcular los **ppp efectivos** con la mayor caja en la que se dibuja cada imagen: seguir `cm`/`q`/`Q` con `csOps` hasta el `Do` (Form XObjects incluidos).
  3. Saltarse las imágenes de menos de 20 KB, las de 1 bit (CCITT/JBIG2/ImageMask), las que ya están por debajo del objetivo y las Indexed pequeñas.
  4. Decodificar con `extPixeles` (pdf.js), reducir con canvas (`imageSmoothingQuality='high'`, en pasos de ½ para evitar aliasing) y codificar JPEG con `OffscreenCanvas.convertToBlob`.
  5. Con `/SMask`: el color va a JPEG y la máscara a escala de grises Flate (deflate del navegador) del mismo tamaño.
  6. Si el resultado pesa más que el original, se conserva el original.
  7. Sustituir el stream (pdf-lib) manteniendo `/Width /Height /BitsPerComponent 8 /ColorSpace /DeviceRGB|/DeviceGray`, y quitar `/Decode`/`/DecodeParms`.
  8. Después, `limpiarHuerfanos` + qpdf `--object-streams=generate --compress-streams=y --recompress-flate --compression-level=9` (y `--linearize` si se pidió; comprobar que el wasm lo soporta).
  9. Hilo: el trabajo de píxeles en un Web Worker propio (`worker-src 'self' blob:` ya lo permite) para no congelar la interfaz.
- **Reparar PDF** (Ctrl+K «Optimizar», y automático): si `cargar()` falla al abrir con un error que no es de contraseña, se ofrece el diálogo «Este PDF parece dañado. ¿Intento repararlo?».
  - Paso 1: qpdf `in out` (reconstruye la xref; el código 3 = avisos vale).
  - Paso 2, si falla: pdf.js con `stopAtErrors:false`, que dibuja las páginas que pueda; se ofrece «Reconstruir como imágenes» (la página rasterizada a 200 ppp + capa OCR opcional) con un aviso claro.
  - Informe: «Recuperé 18 de 20 páginas. Las páginas 7 y 12 estaban vacías o dañadas.» El resultado se abre como documento nuevo sin ruta (Ctrl+S → Guardar como `-reparado`).
- Bordes: imágenes CMYK (pasan a RGB: avisarlo en «límites»), JPX, 16 bpc, imágenes compartidas por muchas páginas, PDF con firmas digitales (avisar de que se invalidan), cifrado (C2), formularios intactos.
- **Aceptación**:
  - `escaneado.pdf` (JPEG q95 a 300 ppp) con «Recomendada»: ≥ 60 % menos y diferencia visual media < 3/255 al ver a 100 ppp.
  - `texto.pdf`: el texto sigue vectorial (`getTextContent` idéntico), y también enlaces, marcadores y campos.
  - Nunca devuelve un archivo mayor ni corrupto (reabrir con pdf.js + qpdf `--check` sin errores).
  - 100 páginas escaneadas en < 60 s, con la interfaz fluida (sin bloqueos > 200 ms).
  - `danado.pdf` se recupera con el informe correcto.
  - El linealizado pasa `qpdf --check-linearization`.

#### T4 · Imágenes ↔ PDF
- **JPG/PNG a PDF** (mejora de `desdeImagenes`):
  - Cuadrícula de miniaturas arrastrables (y Subir/Bajar con teclado) y girar cada imagen 90°.
  - Tamaño: Ajustar a la imagen / A4 / Carta / Oficio. Orientación: Automática / Vertical / Horizontal. Margen: Ninguno / Pequeño (10 mm) / Grande (25 mm).
  - «Un PDF con todas» o «Un PDF por imagen».
  - Formatos: PNG, JPG, **WEBP, BMP, GIF** (primer fotograma), decodificados con `createImageBitmap` y reescritos como JPEG (fotos) o PNG (con alfa). Para HEIC/TIFF, mensaje: «Conviértela a JPG primero» (TIFF solo si se añade UTIF.js, ~45 KB: decide Opus en la revisión).
- **Arreglo EXIF**: leer la etiqueta Orientation del JPEG (un parser de ~30 líneas). Si es distinta de 1, se dibuja la imagen ya girada (página con las medidas giradas y `drawImage` con rotación) **sin recomprimir** el JPEG.
- **PDF a imágenes** (mejora de `exportarPng`): formato PNG/JPG (calidad 60–95, por defecto 85); resolución 72/150/200/300/600 ppp (por defecto 150); páginas por rango; tamaño estimado en px y MB antes de guardar. Guardado por tandas con T0 (`pagina-N.jpg`). Topes: 16 000 px de lado o 120 Mpx (se reduce y se avisa).
- **Aceptación**:
  - Las fotos EXIF 6 y 8 salen derechas en Mi PDF, en Chrome/Edge y en SumatraPDF (si está), y el JPEG incrustado es idéntico byte a byte al original.
  - PNG con alfa: el fondo transparente queda blanco en la página.
  - 50 fotos de 12 Mpx en < 20 s.
  - 50 páginas a 150 ppp JPG en < 30 s, con cancelar.
  - La cuadrícula se ordena con teclado y ratón.

**Hecho (T4)**
- `imagenes.js` (perezoso; `imgCargar` en app.js) sustituye a `desdeImagenes`/`exportarPng`. **Crear PDF desde imágenes** y **Añadir imágenes como páginas**: cuadrícula de miniaturas (en segundo plano, de dos en dos) que se ordena con el ratón (arrastrar y soltar) y con el teclado (flechas = foco, Alt+flechas = mover, R/Mayús+R = girar, Supr = quitar; la misma barra tiene botones), girar cada imagen 90°, tamaño Ajustar/A4/Carta/Oficio, orientación Automática/Vertical/Horizontal, margen Ninguno/10/25 mm, «Un PDF con todas» o «Un PDF por imagen» (carpeta pedida una vez, T0 `save-gen-*`, nombre = el de la imagen). Formatos: JPG y PNG tal cual; WEBP, BMP y GIF (primer fotograma) con `createImageBitmap` → JPEG q 0,92 o PNG si hay transparencia; HEIC/TIFF: «es HEIC o TIFF y no lo puedo leer: conviértela a JPG primero» (sin añadir UTIF.js: decisión de Opus pendiente).
- **EXIF**: `imJpeg` lee las dimensiones (SOF) y la etiqueta Orientation (IFD0); la imagen se dibuja con una matriz (`imPosicion`: las 8 orientaciones + giro manual) y los bytes del JPEG se incrustan idénticos (prueba byte a byte). PNG con alfa (también por paleta/tRNS) sobre un rectángulo blanco.
- **Exportar como imágenes** (PDF a imágenes): páginas elegidas / actual / todas / rango, JPG (calidad 60–95, por defecto 85) o PNG, 72/150/200/300/600 ppp (150 por defecto), estimación de tamaño en px y MB codificando de verdad la primera página, topes de 16 000 px y 120 Mpx (se avisa), guardado por tandas de ~24 MB con nombres `documento-pagina-003.jpg`, barra «Página X de N» y Cancelar (lo ya guardado son archivos completos; no queda ningún temporal).
- main.js: `nombreGen` acepta `{tipo:'propio', base, ext}` (el nombre se limpia en main; los bytes se comprueban por tipo) y los filtros de imagen muestran HEIC/TIFF para poder dar el mensaje.
- Pruebas: 7 imágenes (EXIF 3/6/8, PNG alfa, WEBP, BMP, GIF + HEIC rechazada) → PDF de 7 páginas, `qpdf --check` 0, JPEG EXIF 3/6/8 idénticos byte a byte, diferencia media contra la imagen que dibuja Chromium con la orientación EXIF < 2,3/255 (control negativo con otra orientación: 31–48), esquina transparente blanca; teclado, arrastrar, botones, girar, quitar, A4 con margen, «un PDF por imagen» (4 archivos, Oficio 612×936); añadir a `texto.pdf` = 1 solo Ctrl+Z byte a byte; 50 fotos de 12 Mpx → PDF en 1,1 s (73,6 MB, `qpdf --check` 0); 50 páginas a 150 ppp JPG en 2,3 s; cancelar 300 páginas a 300 ppp en 111 ms sin temporales; PNG a 72 ppp con rango «2, 5-6».

**Límites conocidos (T4)**
- Sin Edge/SumatraPDF a mano para automatizar: la orientación se verificó en pdf.js; Chromium (PDFium) y SumatraPDF ignoran EXIF en PDF por la especificación, así que deben coincidir, pero no se comprobó con ellos.
- Los JPEG con codificación aritmética o 12 bits (que pdf-lib no incrusta) pasan por el navegador y se reescriben (se pierde lo de «sin recomprimir» solo en ese caso raro). GIF: solo el primer fotograma. WEBP con EXIF: lo aplica el navegador al decodificar.
- Las miniaturas de fotos enormes tardan en aparecer (se decodifican en segundo plano); el PDF no depende de ellas.
- Cancelar la exportación deja las tandas ya escritas (archivos completos): «Se guardaron N de M».

**Hecho (T6)**
- **Firma desde foto** (`firmaimg.js`, perezoso; `firmaImgCargar`): pestaña «Imagen» en Firmar/Iniciales. Acepta PNG/JPG (EXIF aplicado por el navegador). `fiAnalizar` estima el color del papel por bloques (máximo local + filtro de cierre + desenfoque), así que aguanta sombras y luz desigual; `fiQuitarFondo` convierte «oscuridad respecto al papel» en alfa con un umbral ajustable (deslizador con vista previa sobre damero/blanco/oscuro), quita motas y bordes de sombra desvaídos, recorta a la tinta y usa **un solo color de tinta** (original, negro o azul) en todos los píxeles: no hay halo de papel sobre ningún fondo. Se incrusta como PNG con alfa (SMask) y se guarda en «Mis firmas» (máx. 5).
- Tipos **Firma / Iniciales / Nombre / Fecha** (`SG_TIPOS`): iniciales con lista propia (`mipdf-iniciales`) y sugeridas desde el nombre recordado; fecha con formatos dd/mm/aaaa, «18 de diciembre de 2026» y aaaa-mm-dd; atajos en Ctrl+K.
- **Colocar en varias páginas**: la caja tiene «Solo esta página / Todas / Elegidas / Estas páginas…»; se incrusta una vez y se dibuja en cada página en la misma posición relativa, con una sola edición (un Ctrl+Z). Cada colocación empieza en «solo esta página».
- **Tipografía del texto**: fuente (Helvetica/Times/Courier/Noto Sans), tamaño 6–96, negrita, cursiva, alineación y color; se recuerdan en `cfg.ann.texto`. Fuentes estándar del PDF si el texto es WinAnsi; si no, Noto Sans incrustada (cursiva inclinada) con aviso. La vista previa usa la misma familia y tamaño.
- Corregido un fallo antiguo: `recortar()` (recortar páginas) pisaba al `recortar()` de las firmas dibujadas/escritas, que dejaron de funcionar; la de firmas es ahora `recortarFirma`.
- Pruebas: foto de móvil con sombra y EXIF 6 → misma firma que el escaneo limpio (IoU 0,91, 0 píxeles de tinta lejos de la firma); un solo color con alfa; PNG con 5 900–9 500 px de borde suave; sobre blanco y sobre fondo oscuro a 200 % no hay píxeles más claros que la tinta; en 10 páginas `qpdf --check` 0, SMask presente, un Ctrl+Z; iniciales en 30 páginas 1,8 s, un Ctrl+Z, rango inválido avisa y no aplica; arrastrar y redimensionar la caja; texto Times negrita cursiva 30 pt centrado (qpdf 0, BaseFont `Times-BoldItalic`); Noto con griego/cirílico se ve bien.

**Hecho (T6, ronda 5)**
- Borde de mesa/papel: tras etiquetar los trozos se descartan los que tocan el borde de la foto y son grandes (área > 0,5 % o lado > 35 %), los desvaídos (media de alfa < 62 % de la del trazo principal o sin ningún punto firme) y todo lo que no llegó a alfa 20; el color de la tinta se mide solo con lo que queda. Si lo único que hay toca el borde (firma recortada justa) se deja. Medido: firma-mesa.jpg IoU 0,92 frente a la referencia, recorte 1018×230; tras «Encuadrar» 0,96.
- «Encuadrar» (cuadro arrastrable sobre la foto, «Listo» reanaliza solo el papel).
- Sin `Math.max(...array)` con miles de elementos; `pintarImg` atrapa errores y lo dice en pantalla. Control reparto uniforme: umbral = automático × 2^((pos−50)/25), empieza en 50, mínimo 10.
- Fila «Color de la tinta» oculta en la pestaña Imagen; la caja de colocar ya no tiñe la firma.
- unir.js: una hoja sin /Contents o con flujos vacíos no cuenta como dañada. comprimir.js: «le faltaba el final» solo si el original no tenía %%EOF en el último KB; si pdf.js lee más páginas del original que las reparadas, el aviso lo dice. imagenes.js: «Ajustar» da al menos 144 pt de lado corto; al añadir a un PDF abierto el tamaño por defecto es «Como la página actual».

**Límites conocidos (T6)**
- Edge/Acrobat no se pudieron comprobar (solo pdf.js y Chromium del propio Electron).
- Una firma muy clara (lápiz, bolígrafo amarillo) necesita subir el deslizador a mano; el ajuste automático parte de Otsu.
- Noto Sans no tiene cursiva propia: se inclina 12° (sintética).
- Foto con la firma muy pequeña dentro de un papel enorme: se analiza a 1400 px de lado largo, así que los trazos finos pueden perder detalle.

#### T5 · Marca de agua v2, números v2 y recortar automático
- **Marca de agua**:
  - Pestañas «Texto | Imagen».
  - Texto: fuente (Helvetica, Times, Courier, Noto Sans), negrita/cursiva, tamaño, color, opacidad y ángulo (0/45/90/personalizado).
  - Imagen: PNG/JPG, escala en % del ancho de la página y opacidad.
  - Posición: rejilla de 9 + «Mosaico» (repetida, separación ajustable).
  - Capa: «Encima del contenido» / «Debajo del contenido» (debajo = stream antepuesto con `wrapContentStreams`; en escaneos queda tapada: avisar).
  - Páginas: rango.
  - **Siempre** en un Form XObject marcado `/Artifact <</Type/Pagination/Subtype/Watermark>> BDC … EMC` y con `/PieceInfo /ADBE_CompoundType /Private /Watermark`: así «Quitar texto → Conservar marcas de agua» la respeta y otros programas la reconocen.
  - Ctrl+K «Quitar marcas de agua de Mi PDF» (las detecta por esa marca).
- **Números de página**:
  - Fuente/negrita/tamaño/color.
  - Estilo `1, 2, 3` / `i, ii` / `I, II` / `a, b`.
  - «No numerar las primeras N páginas» + «Empezar a contar en».
  - «Páginas enfrentadas» (izquierda/derecha alternan en las posiciones laterales).
  - Margen horizontal y vertical separados.
  - Opacidad.
  - Plantillas rápidas: «1», «Página 1», «Página 1 de 10», «1 / 10».
  - Se marca igual como `/Artifact /Pagination`.
- **Recortar**: botón «Detectar márgenes» (dibuja la página a 50 ppp y calcula la caja de tinta con luminancia < 250, más 3 mm de holgura); en varias páginas, «misma caja para todas (la unión)» o «cada página la suya».
- **Aceptación**:
  - La vista previa (`previa()`) coincide con el resultado.
  - Texto Unicode con Noto; Times/Courier solo WinAnsi (si no, aviso y Noto).
  - Mosaico en A4 y apaisada sin huecos ni recortes raros.
  - «Debajo del contenido» se ve en `texto.pdf`.
  - `girado.pdf` coloca bien las 9 posiciones.
  - Quitar texto con «Conservar marcas» conserva la marca nueva.
  - Detectar márgenes en `texto.pdf` deja 3 mm ± 1 mm alrededor del texto.

**Hecho (T5)**
- `marcas.js` (perezoso, `marcasCargar`): marca de agua, números de página y «Quitar marcas de agua de Mi PDF»; en app.js solo quedan los cargadores y el botón «Detectar márgenes» de Recortar.
- **Marca de agua**: pestañas Texto/Imagen; fuente Helvetica/Times/Courier/Noto (negrita y cursiva; cursiva de Noto inclinada), tamaño, color, opacidad, ángulo 0/45/−45/90/otro; imagen PNG/JPG con escala en % del ancho y opacidad; posición 9 + margen, o mosaico con separación (retícula girada con el ángulo, tope de 4000 repeticiones); capa encima/debajo (aviso si hay escaneos y va debajo); rango opcional además de elegidas/actual/todas. Se dibuja en un Form XObject por página con `/PieceInfo /ADBE_CompoundType /Private /Watermark` y `/Artifact <</Type/Pagination/Subtype/Watermark>> BDC … EMC`. Los flujos añadidos llevan `/MiPDFMarca <id>` (el mismo en inicio y fin) para poder quitarlos.
- **Números**: plantillas «1», «Página 1», «Página 1 de N», «1 / N»; estilos 1,2,3 / i,ii / I,II / a,b / A,B; fuente/negrita/cursiva/tamaño/color/opacidad; 6 posiciones; páginas enfrentadas (las pares se espejan); márgenes horizontal y vertical; «No numerar las primeras N»; «Empezar a contar en». El número sale de la posición de la página en el documento y `{total}` es el último número usado. `/Artifact <</Type/Pagination/Subtype/Header|Footer>>`.
- **Recortar**: «Detectar márgenes» (50 ppp, luminosidad < 250, +3 mm); en varias páginas «la unión» o «cada página la suya».
- Pruebas: marca en 10 páginas (qpdf 0, un Ctrl+Z, bytes idénticos); BDC/PieceInfo presentes; capa debajo = primer flujo; mosaico a 45° con las 9 zonas cubiertas en A4 y en una página girada; las 9 posiciones en las 4 páginas de `girado.pdf` (0°, 90°, 270°, 180°); marca de imagen PNG con alfa; texto Unicode con Noto; Times con griego cae a Noto; «Quitar texto → Conservar marcas» conserva la marca nueva; «Quitar marcas» deja los números; salto, romanos, letras, enfrentadas, margen 40 mm exactos; Detectar márgenes en `texto.pdf` deja 3 mm con diferencias ≤ 0,4 mm; «cada página la suya» da una caja por página.

**Límites conocidos (T5)**
- «Quitar marcas de agua de Mi PDF» solo quita las que hizo Mi PDF (las de otros programas se conservan; «Quitar texto → Conservar marcas» sí las respeta).
- Los números de página no se quitan con ese comando (son artefactos de paginación, no marcas de agua).
- La cursiva de Noto Sans es una inclinación de 12°.

#### T6 · Firmar y editar v2
- **Firma**: pestañas Dibujar | Escribir | **Imagen** (PNG/JPG; «Quitar el fondo blanco» con umbral ajustable y vista previa sobre damero). Tipos: Firma / **Iniciales** / Nombre / Fecha (formatos dd/mm/aaaa, «18 de diciembre de 2026»). «Colocar en todas las páginas / en estas páginas» (misma posición relativa).
- **Texto** (herramienta T): fuente (Helvetica, Times, Courier, Noto), tamaño 6–96, negrita, cursiva, color y alineación; se recuerdan entre usos.
- **Aceptación**: el fondo quitado no deja halo visible a 200 %; las iniciales en 30 páginas son una sola edición (un Ctrl+Z); la tipografía se ve igual en la vista previa, en el PDF guardado y en Edge.

#### T7 · Ocultar por búsqueda y patrones
- En «Ocultar», un panel nuevo «Buscar qué ocultar»:
  - Campo de términos (varios, uno por línea).
  - Casillas de patrones: correo, teléfono, DNI/NIE, IBAN, tarjeta (con Luhn), fechas, importes.
  - «Distinguir mayúsculas», «Palabra completa».
  - Lista de resultados con casilla y contexto («…pagar a **Juan Pérez** el día…»), página e ir a la coincidencia.
  - «Marcar todas» → crea las zonas en `red` (el flujo actual de `aplicarRed()` hace el resto).
- Geometría: la misma que ya usa Ctrl+F para resaltar (rects de la capa de texto) con 1 pt de holgura.
- Opciones al aplicar: «Quitar también los datos del archivo (título, autor, asunto, palabras clave, XMP)» y **«Volver a hacer buscable el resto de la página (OCR)»** (reutiliza ocr-main sobre las páginas rasterizadas; la capa nueva nunca incluye lo tapado porque reconoce la imagen ya con el negro).
- **Aceptación**:
  - En un documento de prueba con 25 apariciones repartidas en 10 páginas, encuentra las 25 y ningún falso positivo con «palabra completa».
  - Tras aplicar, `buscarFugas` y una búsqueda en bytes (descomprimidos con qpdf `--qdf`) no encuentran ningún término.
  - Con OCR activado, el resto del texto vuelve a ser buscable y los términos ocultos no aparecen.
  - Sigue funcionando la protección actual contra fugas (anotaciones, formularios, páginas copiadas).

**Hecho (T7)**
- **Panel «Buscar qué ocultar»** (`buscar-ocultar.js`, perezoso: `boCargar`/`boAbrir`; botón en la barra de Ocultar y orden en Ctrl+K). Panel flotante, no modal, así se ve el documento mientras se elige: términos (uno por línea), casillas de patrones, «Distinguir mayúsculas», «Palabra completa» (las tildes se ignoran siempre), lista con casilla, página y contexto con la coincidencia resaltada, «ir a la coincidencia» (resaltado naranja en la página), «Marcar todas / Ninguna» y «Poner en rojo las marcadas» → zonas de `red` con el texto en `t` y un `id` por coincidencia. Volver a marcar no duplica zonas.
- **Geometría**: `rectas()` de Ctrl+F (+1 pt de cada lado). El texto de la página lleva un salto donde cambia el renglón (por hasEOL o por la coordenada y): una frase partida en dos líneas se encuentra y un dato no se pega a la palabra de la línea de abajo.
- **Patrones**: correo; IBAN (longitud por país si se conoce y control mod 97; se recorta si le siguen palabras); tarjeta (13–19 cifras con Luhn, recortada igual); DNI/NIE (8 cifras o X/Y/Z + 7, y letra; no se valida la letra de control); fechas (dd/mm/aaaa, dd-mm-aa, aaaa-mm-dd y «3 de marzo de 2024»); importes (con €, $, £, EUR, USD, euros, dólares); teléfonos (7–15 cifras, con prefijo y separadores, o 9 cifras que empiezan por 6–9). Si dos coincidencias se tocan, se unen en una.
- **Al aplicar** (`aplicarRed`): casilla «Quitar también los datos del archivo» (no copia título, autor, asunto ni palabras clave; el XMP ya no pasaba porque el documento es nuevo): sale marcada sola si algo de lo ocultado aparece en esos datos. Casilla «Volver a hacer buscable el resto de la página (OCR)»: ocr-main sobre la imagen YA tapada (la capa nueva no puede traer lo oculto), `ocrAplicar` escribe el texto invisible; progreso en el botón y Cancelar. Comprobación final: con OCR se verifica que ninguna cadena ocultada (lo buscado y, en zonas dibujadas a mano, las cadenas que caían dentro) reaparece en el texto de la página; sin OCR, que la página no tenga texto. Una cadena que sigue visible en otro sitio de la misma página (más veces que las marcadas) no se puede comprobar y se omite.
- **Pruebas** (Electron real, `buscar-ocultar.pdf` de `tools/fixtures`: 10 páginas, 25 coincidencias de 4 búsquedas y 5 palabras parecidas): con «palabra completa» salen justo 25 (8/6/6/5, en las 10 páginas, una partida en dos líneas); sin ella, 29; con mayúsculas, 23; «juan perez» encuentra las 8. Tras aplicar con y sin OCR: ninguna de las 4 búsquedas en `qpdf --qdf` (texto, hex WinAnsi y UTF-16, mayúsculas y minúsculas) ni en el texto de las páginas; `qpdf --check` 0; la nota de la pág. 2 con el nombre desaparece; un Ctrl+Z devuelve el original. Con OCR vuelven a ser buscables 7 de 9 frases de control (el OCR se deja alguna). Ninguna zona deja asomar tinta por arriba ni por abajo (tildes y colas). `patrones.pdf`: 15 datos reales y ninguno de los que solo lo parecen (pedido de 11 cifras, v1.2.3, 32/13/2024, IBAN y tarjeta con el control mal). Zonas a mano en `form.pdf`, `anotado.pdf` y `texto.pdf`: sin cambios; a mano + OCR: lo tapado no vuelve.

**Hecho (ronda 7: banco de firma y minoritarios de T7)**
- `tools/firma-suite.js` (no se empaqueta): genera fotos de 4000×3000 con las recetas de la revisión (mesa de madera, banda oscura, luz radial, sombra, grano σ 7–14, tintas de 3–11 px, JPEG 0,78) y mide IoU (con 1 px de tolerancia), tinta perdida, píxeles sueltos, recorte y rasgos (subrayado, puntos de la i, acento) contra la verdad; barrido 20–100 con tiempo por paso. Los 7 casos pasan con 4 semillas.
- `fiQuitarFondo` en dos etapas: se etiquetan solo los puntos firmes (alfa ≥ 200, 8 vecinos) y `borde()`/grande/pequeño se aplican a esos trozos; los puntos débiles solo se añaden a los trozos que se quedan, hasta 3 px, sin cruzar trozos descartados. Un trozo pequeño (punto de la i, acento: compacto o corto, pico ≥ 230, ≥ 8 px) se queda solo si su centro cae en la caja de los trozos grandes ampliada 0,1 del ancho y 0,3 del alto. «Grande» pide área y largo (≥ 3 % del ancho): una mancha de grano en una esquina oscura no lo es.
- Encuadrar: con el cuadro del tamaño de la foto, las flechas lo encogen desde el borde al que apuntan.
- T7: las notas y campos (`contentsObj`, `fieldValue`, `alternativeText`) también se buscan («Pág. N · en una nota/campo»); marcarlos pone una marca de página sin rectángulo para que `aplicarRed` convierta la página y los quite; el aviso de rechazo de `aplicarRed` dice página y objeto. El teléfono rechaza las formas de fecha. El aviso «Deshacer» de una redacción se quita al abrir otro documento.

**Hecho (ronda 8: fuga de T7 y firma desde foto)**
- **Fuga de T7 (P0)**: al aplicar, la página tapada se pintaba con la apariencia de las anotaciones (un campo de formulario con el nombre, un FreeText, un sello) porque `p.render` usaba el modo por defecto, y las notas/campos encontrados no tenían rectángulo. Ahora: `annotationMode: DISABLE` al rasterizar (nunca se pega ninguna apariencia en la imagen) y las coincidencias de notas y campos traen la caja de la anotación (`an.rect` → `boRects`) como zona negra, además de marcar la página. Prueba: `tools/fixtures/fuga.pdf`; la caja del campo y la del FreeText quedan negras y la página tapada no conserva ninguna anotación.
- **Mensaje de rechazo (P1)**: `buscarFugas` devuelve la referencia del objeto donde está el resto; `dondeEsta` recorre todas las páginas del archivo nuevo (Annots, Contents, Resources) y dice «página 6, en un sello» (o campo, nota, texto libre…); nunca habla del texto de una página rasterizada. Prueba: `fuga-sello6.pdf`.
- **Banco de firma**: ahora decide el IoU estricto con un mínimo por caso, compara los trozos con los de la verdad (rayitas = falla), mide los puntos de la i de 1,2× y 1,5× el grosor y añade `borde`, `justa`, `rayado`, `cafe` y `calida`; la semilla cambia también colocación y tamaño; puerto libre. Con el código de la ronda 7 fallaba 8 de 12 casos. `FIRMA_SEMILLAS=0,1,2,3` ejecuta varias semillas.
- **`fiQuitarFondo`**: un trozo es mesa solo si toca el marco y se pega a él un trecho largo siendo grueso (≥ 12 px de grosor medio) o es una losa; si no queda nada grande, solo se descartan las losas (la firma que sale por el borde o va recortada justa se conserva). Rayas rectas y largas (> 30 veces más largas que gruesas, de más del 60 % de la foto y de ≤ 6 px de caja) se descartan. Umbral de tres clases cuando por encima del primer corte de Otsu hay otro muy claro y la clase oscura es < 1,2 % de la foto (rayas del cuaderno, cerco de café). Ancho del bolígrafo = 2·área/contorno; el mínimo de un trozo pequeño pasa a `max(4, ½·ancho²)` (3 si es muy oscuro); con bolígrafo fino (≤ 2,6 px) los trozos se unen por puentes a través de puntos débiles y, entre puntas de trozos grandes, por el hueco; los puntos de la i pegados a la mesa se descartan. «Usar firma» se desactiva sin firma recortada y el mensaje de «sin tinta» ya no manda siempre a la izquierda.

**Hecho (ronda 9)**
- T7: las páginas tapadas se dibujan desde el documento con los campos ya aplanados (`pdfF`), así que los valores no privados y las casillas marcadas se quedan como contenido de la página; lo privado va tapado en negro. Prueba: `formfill.pdf` (tapar «Secreto 999»: «Madrid Centro» y la marca siguen a la vista). El rechazo dice «un campo aplanado» si el resto está en un `FlatWidget`.
- Firma: la mesa pegada al borde (L fina: ≥ 80 % de sus píxeles en el 8 % del marco y contacto largo) se descarta aunque sea fina; lo firme a menos de 4 px de la mesa descartada, también; las rayas partidas se miden de un extremo a otro de la foto (≥ 90 % de largo y ≥ 35 % de cobertura). Casos nuevos del banco: `mesa-opus`, `mesa-opus6`, `mesa-desc`, `mesa-peq`. Tiempo del banco: mediana de 3, límite 200 ms.
- No reproducido: la regresión de la foto de «mesa» de Opus (IoU 0,32): con la receta tal como está escrita el código de la ronda 8 ya daba 0,80 estricto / 1,000 con tolerancia, así que el arreglo sigue su diagnóstico pero no se vio fallar antes.

**Hecho (ronda 10)**
- Redacción: si no se puede reabrir el documento aplanado (`pdfF`) se aborta con «No pude preparar las páginas que vas a tapar… No apliqué nada.» (antes volvía en silencio al original y perdía los valores de los campos). De paso: la variable local `aviso` de `aplicarRed` tapaba a la función `aviso()` y los errores del OCR o la cancelación salían como «aviso is not a function»; ahora se llama `avisoF`.
- Redacción: el diálogo avisa (sin bloquear) cuando un campo o nota de una página que no se tapa repite algo de lo tapado: ««Secreto 999» también aparece en la página 2 (en un campo), que no se tapa.». Comentario de `formfuga.pdf` corregido: no se rechaza, solo se avisa.
- Firma: nueva regla de rayas rotas (`rotas`/`raya3` en `fiQuitarFondo`): trozos finos y rectos (≤ 6 px de grueso, largo ≥ 10× el grueso) alineados en una columna o fila, de los que al menos uno llega al marco, que juntos cubren > 40 % de la foto; se descartan, y también los restos diminutos de esa misma raya. El margen rojo de `rayado.jpg` de Opus deja de salir (811 → 0 px; quedan unas 25 px de rebabas de 1 px donde una raya azul toca la firma).
- Banco: las fotos de Opus (`tools/fixtures/firma-opus/`, JPEG + verdad `.gt.png`, no se empaquetan) entran como casos fijos `opus-mesa`, `-mesaB`, `-mesaC`, `-mesa2`, `-rayado`, `-fina`, `-acentos`, `-cuad` y `-persp`; no dependen de la semilla y se miden una vez por ejecución.

**Límites conocidos de la ronda 8**
- Un punto de i de 1,2× el grosor con un bolígrafo de 3 px (3,6 px de 4000) es del tamaño del grano de esa foto: el banco usa 1,5× en `fina` y aun así falla un punto de 8 en una de las cuatro semillas.
- Los puentes por el hueco pueden unir dos trazos casi tocándose: añaden unos píxeles (el banco admite 5 sueltos en `mesa2`).
- El umbral de tres clases es heurístico; con una mesa muy oscura y tinta clara no se probó.

**Límites conocidos (T7)**
- Solo busca en el texto del PDF: en un escaneado hay que pasar antes el OCR («Este PDF no tiene texto que buscar» lo dice). Una palabra partida con guion de fin de línea no se encuentra entera.
- El teléfono y el importe son heurísticos (un número de 9 cifras que empieza por 6–9 sin separadores se toma por teléfono). El DNI no valida la letra: mejor un aviso de más que un dato sin ocultar.
- El resaltado de coincidencias se borra si se cambia el zoom (las zonas rojas no); se vuelve a buscar. «Quitar marcas» no actualiza la lista del panel hasta una nueva búsqueda.
- El OCR puede equivocarse o dejarse palabras; con zonas muy pegadas a texto pequeño puede leer mal las letras vecinas. No se prueba contra Acrobat ni Edge: el resultado se verificó con pdf.js y qpdf.

### VERSIÓN 1.7.0 — Convertir y comparar

#### T8 · Comparar PDF
- Ctrl+K «Comparar con otro PDF…» (y «libre»: elegir los dos). Vista a pantalla completa (overlay propio, Esc cierra) con dos columnas y desplazamiento sincronizado (se puede desacoplar).
- **Modo Texto**: diff por palabras.
  - Algoritmo Myers sobre tokens; jsdiff (BSD-3, ~30 KB) o propio, con autopruebas.
  - Primero se alinean las páginas por similitud (programación dinámica) para detectar páginas insertadas, borradas o movidas.
  - Borrado: rojo + tachado. Añadido: verde + subrayado (no solo color: C6).
  - Panel con la lista de cambios («Página 3: “2025” → “2026”»), siguiente/anterior (F7 / Mayús+F7) y contadores.
- **Modo Superponer**: dibuja las dos páginas a la misma escala y muestra la diferencia (magenta/cian), con deslizador de opacidad. Sirve para planos y escaneos.
- «Guardar informe»: PDF con el documento nuevo y anotaciones de resaltado/tachado (pdf-lib, anotaciones reales) + una portada con el resumen.
- **Aceptación**:
  - `v1/v2` detecta exactamente la palabra cambiada, el párrafo añadido, la página borrada y la movida (como movida, no como borrar + añadir).
  - Dos PDF de 100 páginas en < 10 s.
  - Si un PDF no tiene texto, ofrece «Reconocer texto (OCR)» o el modo Superponer.
  - Documentos idénticos → «No hay diferencias».
  - Todo usable con teclado; contraste correcto en oscuro.

**Hecho (T8)**
- Ctrl+K «Comparar con otro PDF…» (el abierto es el anterior, eliges el nuevo) y «Comparar dos PDF…» (libre). Vista a pantalla completa (`<dialog>` modal: foco atrapado, Esc cierra, el resto de atajos no se cuelan) con dos columnas, desplazamiento unido o libre, botón «Intercambiar» y lista de cambios con contadores. Módulos `comparar-nucleo.js` (puro, con autopruebas en `tools/comparar-prueba.js`: 1220 comprobaciones) y `comparar.js` (interfaz), cargados al usarlo y en `build.files`. Sin dependencias nuevas: el Myers es propio (~40 líneas), no hizo falta jsdiff.
- **Texto**: tokens (palabras y signos) con Myers O(ND); borrado = rojo + línea de tachado + recuadro, añadido = verde + subrayado (no solo color). Páginas alineadas por parecido ponderado (idf²; Dice y contención): primero las idénticas en orden (anclas), luego las idénticas fuera de orden = movidas, luego las cambiadas en los huecos entre anclas (> 0,5) y por último movidas y retocadas (≥ 0,85); el resto, borradas o nuevas. F7 / Mayús+F7 recorren los cambios (dan la vuelta), `aria-live` anuncia «Cambio 3 de 12. Página 2: …». Cada cambio de la lista es un botón.
- **Superponer**: las dos páginas a la misma escala; R = luminancia del nuevo, G = la del anterior, B = la mayor: solo anterior = magenta, solo nuevo = cian, en los dos = negro; deslizador «Opacidad de la diferencia» (sobre la página nueva atenuada) y por página «N % distinto» o «Sin diferencias visibles». Leyenda con texto y recuadros de color.
- **Guardar informe**: el PDF nuevo con anotaciones reales (Highlight verde en lo añadido con «Antes decía: …» en su contenido; nota `Text` roja donde se borró algo; Highlight en páginas nuevas y movidas), una portada (o varias) con el resumen y la lista de cambios, y al final las páginas borradas del anterior copiadas como imagen con `StrikeOut` sobre cada palabra (máx. 30). Si el documento abierto está cifrado se vuelve a cifrar con `conProteccion`. Pasa `qpdf --check` (0 avisos).
- Sin texto: aviso «Los dos PDF no tienen texto (parece un escaneo)» con «Reconocer texto (OCR)» (en memoria, no cambia ningún PDF, barra y Cancelar) y «Comparar superpuestos». Idénticos: «No hay diferencias» (y, si solo el texto coincide, «Ver superpuestos»). Cifrados: se pide la contraseña con el nombre del archivo.
- Medido: `v1/v2` → «revisado» añadido, párrafo añadido en la 3, página 5 borrada y la 6 movida (como movida); 100 páginas frente a 100 (`comp100a/b.pdf`): 5 palabras, una borrada y una nueva en 0,85 s desde elegir hasta ver la vista (núcleo 60 ms), 14 ms por fotograma al desplazar; 300 páginas de 400 palabras en 1,9 s (prueba del núcleo); OCR de 10 páginas escaneadas en 25 s.

**Límites conocidos (T8)**
- Una página movida y además muy retocada (parecido < 0,85) sale como borrada + nueva. Dos páginas muy parecidas por plantilla (solo cambia una cifra) se emparejan en su sitio si no hay una idéntica en otro sitio.
- El resaltado de palabras reparte el ancho del trozo de texto por letra (como Ctrl+F): en fuentes muy distintas de Arial puede caer unos píxeles corrido. Las columnas de texto se leen por trozos de pdf.js: un texto en varias columnas se compara en el orden en que el PDF lo guarda.
- Lo borrado dentro de una página no tiene dónde marcarse en el PDF nuevo: en el informe va como nota roja con el texto borrado; las páginas borradas enteras sí van tachadas (como imagen, sin texto seleccionable).
- Con más de 500 cambios la lista lateral muestra los 500 primeros (F7 sigue con todos). Sin tope de páginas, pero con más de 500 × 500 páginas el parecido solo se mira cerca de la diagonal.
- Superponer no alinea (no corrige giros ni desplazamientos): pensado para planos y escaneos bien encuadrados.

#### T9 · PDF a Markdown / Texto y PDF a PowerPoint
- **PDF a Markdown** (sin IA), por heurística sobre `getTextContent` + estilos:
  - Títulos `#`–`###` por rangos de tamaño de fuente (k-means de 3–4 grupos).
  - Negrita y cursiva por el nombre de la fuente.
  - Listas (•, –, «1.», «a)»).
  - Párrafos por el interlineado; guiones de fin de línea unidos.
  - **Columnas** (agrupar por x antes de ordenar).
  - Encabezados y pies repetidos quitados.
  - Tablas alineadas → tabla GFM (detector compartido con T11).
  - Enlaces `[texto](url)`.
  - Opción «Exportar imágenes» (carpeta `imagenes/` con los nombres de T0, enlazadas en el .md).
  - Salidas: .md, .txt o copiar.
- **PDF a PowerPoint** (.pptx escrito a mano con JSZip, MIT, ~95 KB; plantillas OOXML mínimas):
  - Diapositiva del mismo tamaño que la página.
  - Modo «Se ve idéntico» (página como imagen a 200 ppp, el texto de la página en las **notas** del orador) — por defecto.
  - Modo «Texto editable (beta)»: imagen de fondo sin texto (reutiliza `extSinTexto`) + cuadros de texto por bloque.
- **Aceptación**:
  - `texto.pdf` → Markdown con títulos, listas y la tabla correctos, sin encabezados repetidos y con el orden de 2 columnas bien.
  - El .pptx se abre sin aviso de reparación en Google Slides o LibreOffice (prueba manual de Opus o del usuario) y lo valida `tools/ooxml-check.js` (que el zip esté bien, content types, rels).
  - 50 páginas en < 30 s.
  - Notas esperadas: Markdown 8,5–9; PowerPoint en modo imagen 9; en modo editable 7 (va con la etiqueta «beta»).

#### T10 · Word, Excel y HTML a PDF (sin Office)
- Motor común en main: `BrowserWindow` oculta (`show:false`, `sandbox:true`, `contextIsolation`, sin preload con Node, partición de sesión propia sin persistencia).
  - `session.webRequest.onBeforeRequest`: **cancela todo lo que no sea `file://` de la app o `data:`/`blob:`**.
  - `setWindowOpenHandler` → deny; `will-navigate` → bloqueado; tiempo máximo de 60 s.
  - Carga `convertir.html` (CSP propia) con el contenido ya preparado y llama a `printToPDF({preferCSSPageSize:true, printBackground:true})`.
  - El resultado se abre como documento nuevo sin ruta (como `desdeImagenes`); con varios archivos, cada uno con T0.
- **Word (.docx)**: docx-preview (Apache-2.0, ~200 KB) + JSZip dentro de la ventana oculta. Tamaño y márgenes de página desde la sección (`@page`); encabezados y pies, tablas, imágenes, listas y estilos.
  - Fuentes: las de Windows (Calibri, Cambria, Arial, Times… vienen con Windows: comprobarlo en T10).
  - Si falta una fuente, aviso: «Este documento usa “X”, que no está instalada: se ha usado una parecida».
  - `.doc` antiguo → «Guárdalo como .docx primero».
- **Excel (.xlsx)**: ExcelJS (MIT, ~1 MB) lee los estilos (fuente, relleno, bordes, alineación), anchos y altos, celdas combinadas y formatos numéricos, con resultados de fórmula **en caché** (no recalcula: avisar si alguna celda no tiene resultado guardado).
  - Configuración de página: orientación, ajustar al ancho, área de impresión.
  - Diálogo: elegir hojas, «Ajustar cada hoja al ancho de la página» (por defecto) y orientación automática.
  - Imágenes sí; **gráficos no** (aviso: «Los gráficos no se pueden convertir sin Excel»).
- **HTML**: archivo .html local, con JavaScript **desactivado** por defecto (casilla para activarlo); las imágenes remotas no se cargan (aviso). «Desde una dirección web»: **solo si el usuario aprueba romper la regla «sin red»** — sería una casilla en Ajustes «Permitir convertir páginas web (usa Internet)», apagada, y con la dirección mostrada antes de descargar.
- **PowerPoint a PDF: descartado.** No hay renderizador libre de PPTX con fidelidad aceptable (los que hay pierden formas, SmartArt, degradados y posiciones de texto: nota ~5). En Ctrl+K aparece deshabilitado, con `no`: «Sin PowerPoint no se puede convertir bien. Ábrelo en PowerPoint, Google Slides o la app de tu móvil y expórtalo a PDF.»
- **Aceptación**:
  - `doc.docx` (títulos, tabla, imagen, encabezado y pie, lista numerada) → PDF con los mismos saltos de página que Word en documentos sencillos (±1 página en 20) y el texto seleccionable.
  - `hoja.xlsx` con bordes, combinadas, números con formato (1.234,56 €) y 3 hojas → elegir 2 → correcto.
  - Ninguna petición de red durante la conversión (prueba con un `<img src="https://…">` en el docx y en el html: bloqueada y avisada).
  - 20 páginas de Word en < 5 s.
  - Archivos corruptos o protegidos con contraseña → mensaje claro.
  - Notas esperadas: Word 8–8,5 en documentos normales (los diseños complejos con cuadros flotantes bajan); Excel 8; HTML 9.

**Hecho (T10)** (rama `convertir-1.7`)
- «Word, Excel o HTML a PDF…» en Ctrl+K (`oficina.js`, carga perezosa): varios archivos, hojas a elegir, «Ajustar al ancho», orientación y papel; barra «Archivo X de N» con Cancelar; resumen con páginas y avisos antes de abrir o guardar. Un archivo se abre como documento nuevo sin ruta; varios se guardan en una carpeta sin pisar nada. «PowerPoint a PDF» sale deshabilitado con su explicación.
- Motor (`office-main.js`): ventana oculta por conversión, sandbox, sesión en memoria, proxy muerto y filtro de peticiones; máximo 60 s; se rechazan zips que declaran más de 600 MB descomprimidos. Del PDF se quitan los enlaces que no sean internos, http(s), mailto o tel (Chromium convertía los relativos en `file:///C:/Users/…`).
- Word (`cvoffice.js` + docx-preview): tamaño, márgenes y orientación de cada sección; encabezado y pie en cada página con su número y total; listas, tablas, imágenes; aviso de fuentes que faltan e imágenes de Internet.
- Excel (`cvoffice-excel.js`, `cvoffice-fmt.js`): estilos, anchos, altos, combinadas, formatos numéricos y de fecha, imágenes, área de impresión, filas repetidas, márgenes; las columnas que no caben pasan a otra página.
- HTML: JavaScript desactivado; solo el archivo elegido y, de su carpeta, imágenes, estilos y fuentes (sin marcos ni otros documentos). Sin casilla para activar JavaScript y sin «desde una dirección web» (decidido: no se rompe la regla «sin red»).
- Fuentes comprobadas en este equipo (Windows 11): Calibri, Cambria, Arial, Times New Roman, Segoe UI, Consolas y Courier New.
- Dependencias: docx-preview 0.4.1 (75.527 bytes) y ExcelJS 4.4.0 (947.702 bytes).
- Tras la revisión: la resolución anticipada de nombres de Chromium (dns-prefetch) está apagada en `main.js`; los enlaces quitados ya no dejan su objeto en el PDF; creador y productor «Mi PDF»; fechas integradas de Excel y separadores según la región de Windows; contabilidad 41–44, fracciones mixtas, décimas y condiciones; portada distinta, páginas pares y encabezados heredados; secciones continuas unidas; uniones que salen de la carpeta y páginas en red, rechazadas; la ventana principal ya no frena en segundo plano.
- Medido (`node tools/office-app.js <equipo>`, 54 comprobaciones; `node tools/fmt-prueba.js`, 20; `node tools/oculta-app.js`): Word de 24 páginas en 0,8 s; Excel de 30 hojas en 0,6 s; 50.000 celdas en 12 s; 80.000 en 29 s. Cero conexiones a un servidor local desde un HTML y un DOCX hostiles.

**Límites conocidos (T10)**
- Word: los saltos de página los pone Chromium, no Word; pueden variar. No se ha comparado con Word real (±1 página en 20 sin verificar). Cuadros flotantes, formas, columnas y diseños complejos pueden cambiar. No se respeta el reinicio de numeración de páginas. Una sección continua que cambia columnas, márgenes, tamaño o encabezado empieza página nueva. La portada distinta se detecta por el primer párrafo de cada sección.
- Excel: no se recalcula; sin gráficos, encabezados ni pies, formato condicional ni «ajustar al alto». Hasta 80.000 celdas por conversión (150.000 pasaba de 60 s) y 200.000 en celdas combinadas. Los formatos de moneda y contabilidad integrados (5–8 y 41–44) salen sin símbolo si el libro no lo guarda (no se inventa la moneda).
- HTML: lo que dependa de JavaScript o de Internet no sale. El área de página es A4 salvo que la página diga otra cosa (`@page`).
- Los enlaces de encabezados y pies de Word no se pueden pulsar (el texto sí se selecciona).
- Archivos de hasta 100 MB (.docx, .xlsx) y 20 MB (.html). .doc, .xls y archivos con contraseña: se pide guardarlos de otra forma.

#### T11 · PDF a Excel (beta hasta superar la revisión)
- Detector de tablas compartido (`tablas.js`): líneas y rectángulos del operator list de pdf.js (tablas con líneas) + agrupación de columnas por alineación de x y de filas por línea base (tablas sin líneas).
- Diálogo con la página y las tablas detectadas en recuadros; se pueden quitar, o **dibujar una a mano** y ajustar las líneas de columna arrastrándolas (lo que sube la fidelidad a 8,5).
- Salida: .xlsx (ExcelJS, ya incluido en T10); una hoja por tabla o todas en una; los números se convierten a número (formato español e inglés, %, €/$) y las fechas a fecha.
- PDF escaneado → «Reconoce el texto (OCR) primero» con un botón directo.
- **Aceptación**: en `tabla.pdf` (una con líneas, una sin líneas, una con celdas combinadas) las celdas cuadran al 100 % en las dos primeras y al 90 % o más en la tercera; los números son números; abrir el .xlsx con ExcelJS (vuelta) y en Google Sheets funciona. Nota esperada: 8 automático, 8,5–9 con ajuste manual.

**Hecho (T11)** (rama `convertir-1.7`)
- «PDF a Excel (beta)» en Ctrl+K (`excel.js` y `excel-nucleo.js`, carga perezosa; ExcelJS solo al guardar; sin dependencias nuevas).
- Dos pasos: elegir páginas; revisar. Recuadros sobre la página, quitar o desmarcar tablas, **dibujar una a mano** (ratón o «+ Tabla»), mover columnas y bordes (ratón o flechas), Supr quita una columna, doble clic o «+ Columna» añade; vista previa con los tipos; **deshacer** (botón y Ctrl+Z); avisos de todas las tablas a la vez, con ⚠ en la lista; un recuadro dibujado desmarca (no borra) las que tapa; una hoja por tabla o todas en una.
- `tablas.js` (compartido con Markdown y PowerPoint): celdas combinadas hacia abajo, tablas sin líneas entre filas, cabeceras que abarcan columnas, cifras a la derecha bajo cabecera a la izquierda, texto partido en dos líneas y textos de celdas vecinas que pdf.js junta.
- Tablas que siguen en otra página: se unen y se quitan todas las filas de cabecera repetidas; si la siguiente trae cabecera propia (texto sobre una columna de cifras, o en negrita) se guardan aparte.
- Revisión 17: filas de una sola celda (sección, nota) dentro de una tabla sin líneas ya no la cortan; texto partido también en la primera columna (solo si la frase continúa o el interlineado es claramente menor); si queda texto pegado a una tabla sin incluir, se avisa; letras que el PDF no sabe leer se ven como «�» y se avisa; «1.10» en columnas de versión o capítulo, teléfonos, boletas, pólizas, etc. quedan como texto; £, S/, R$ y MXN se avisan; un índice con puntos de relleno no es una tabla; un /Info con valores que no son texto ya no impide abrir el PDF.
- Números y fechas: solo se convierten si la columna lo deja claro (o el usuario elige «Decimales»/«Fechas»). Códigos con ceros, teléfonos, identificadores, enteros de más de 11 cifras y todo lo dudoso quedan como texto, y se dice. `= + - @` nunca es fórmula.
- Bloqueado si el PDF no permite copiar; escaneado → botón de OCR; aviso de que el .xlsx no lleva contraseña.
- Medido (`node tools/excel-prueba.js <equipo>`, celda a celda contra la verdad): 967/967 en 18 PDF sintéticos, más la matriz de letras y tamaños de la revisión 19 (los de antes más secciones, texto partido, tablas distintas, cabecera de dos filas, tablas que no deben unirse, tramos, importes sueltos y secciones en negrita), 100 % cada uno, y ningún número ni fecha distinto de lo esperado sin aviso; una tabla de un PDF hecho con «Word a PDF», 16/16 (`node tools/excel-app.js`). 300 páginas leídas en 7 s; Cancelar para en 0,1 s.

- Revisión 18 («ante la duda, no unir y avisar»): no se sigue la tabla si tras la línea suelta viene algo que parece cabecera (ningún dato), o la línea es un párrafo o cruza columnas (salvo «Nota…»); la prueba de decimales y de orden de fechas no pasa de un tramo a otro (ni de una página a otra sin cabecera repetida); un número, importe o fecha suelto nunca se pega a la fila de arriba; un total final con solo el importe entra si cae bajo una columna de cifras; la minúscula inicial sola no une; la unión de páginas que no se puede comprobar avisa y ofrece «Separar».

- Revisión 19: una fila sin datos tras filas con datos, después de un hueco mayor que 1,45 veces el paso normal de la tabla, corta la tabla aunque no haya línea suelta; cualquier hueco así abre además un tramo nuevo para la prueba de decimales y fechas; no se pega texto bajo un número, importe o fecha; las uniones de líneas sin señal clara se avisan («revísalas»).

- Aprobada como beta (8,6). Restos: texto del primer paso con los límites; aviso «N filas tienen una sola celda»; una fila sin datos en negrita tras filas con datos abre tramo nuevo de formato; una línea que es solo un número (IBAN partido) ya no se toma por título.

**Límites conocidos (T11)**
- El 100 % es sobre PDF sintéticos que se usaron también para ajustar el detector: en documentos reales habrá fallos. No se probó con PDF de bancos, escaneos con OCR ni en Google Sheets, LibreOffice o Excel (sí se vuelve a abrir con ExcelJS y pasa `ooxml-check`).
- Sin líneas: columnas separadas por menos de un espacio ancho se juntan; texto en dos columnas puede parecer una tabla (se desmarca o se corrige).
- Al corregir una tabla a mano se pierden sus celdas combinadas (Ctrl+Z las recupera); las filas salen de las líneas de texto. Corregir una página de una tabla unida la guarda aparte.
- Un rótulo suelto al final de la tabla (sin cifras) queda fuera: solo se avisa. Tres rótulos seguidos cortan la tabla.
- Dos tablas separadas por menos de ese hueco, sin línea entre ellas, todavía se unen.
- Segunda línea de una celda que es solo un número: queda en su propia fila, sin aviso.
- Una cifra ajena pegada bajo la columna de importes puede entrar como total.
- Una cabecera con cifras («Talla | 36 | 38») tras un título, sin hueco, no corta ni abre tramo.
- Páginas seguidas cuya cabecera lleva cifras pueden unirse.
- Un grupo separado por espacio que empieza con una fila de solo texto corta la tabla (con aviso si quedan líneas fuera).
- En tablas de solo texto, una sección entre filas corta la tabla (con aviso de líneas fuera).
- Una tabla sin cabecera pegada tras un título corto puede quedar unida a la anterior; sus cifras dudosas quedan como texto.
- Primera columna partida en dos líneas que no acaba en preposición ni empieza en minúscula, con el mismo interlineado que las filas, queda en dos filas. 
- Dos tablas de solo texto en páginas seguidas, con la misma rejilla y cabeceras sin negrita, se unen (con aviso y botón «Separar»).
- El aviso de texto fuera cuenta líneas cercanas: a veces son solo un párrafo que no debía entrar.
- Texto girado respecto a la página no se lee. Los colores, fuentes y anchos originales no se copian.
- Fechas anteriores a marzo de 1900 quedan como texto; los años de dos cifras siguen la regla de Excel (00–29 → 2000).

#### T12 · PDF a Word (beta, se dice en la interfaz)
- Usa `docx` (MIT, ~500 KB) y los detectores de T9 y T11.
- Modo **«Editable»** (por defecto): párrafos reconstruidos, títulos como estilos Título 1–3, negrita/cursiva/tamaño/color, alineación, listas reales, tablas reales, imágenes en su sitio (en línea), un salto de sección por página con el tamaño de cada página, y encabezados y pies repetidos como encabezado/pie de Word.
- Modo **«Igual que el PDF»** (NO sale en la 1.7.0, ver «Pendiente»): cada bloque en un cuadro de texto con posición absoluta sobre la página (se ve casi idéntico, pero es más incómodo de editar).
- PDF escaneado → OCR antes (botón).
- **Aceptación**: `texto.pdf` → .docx que docx-preview (T10) vuelve a mostrar con el mismo orden, títulos y tabla; se abre sin reparación en Google Docs/LibreOffice (prueba manual); 30 páginas en < 15 s. Nota honesta: 7–8. Si Opus no le da ≥ 8,5, se publica con la etiqueta «beta» y un texto de límites en el diálogo: «Los diseños complejos (columnas, cuadros, formularios) pueden cambiar».

**Hecho (T12)** (rama `convertir-1.7`)
- «PDF a Word (beta)» en Ctrl+K (`word.js`, `word-nucleo.js`; carga perezosa). Solo el modo «Editable» (el núcleo `WN.igual` sigue en `word-nucleo.js` y en `word-prueba`, sin ninguna ruta de usuario); páginas: una, todas o rango.
- **Sin la biblioteca `docx`**: el .docx se escribe a mano con JSZip, como el .pptx. Motivos: ninguna dependencia nueva (0 bytes; la biblioteca habría añadido cientos de KB), control de cada carácter (es la prueba de integridad), y los marcos de posición fija, las secciones y los encabezados por página salen directos. Los cuadros del modo «Igual que el PDF» son marcos de párrafo (`w:framePr`) sobre la página dibujada sin texto.
- Editable: títulos 1–3, párrafos (saltos de línea intencionados incluidos), negrita, cursiva, tamaño, familia, color aproximado, alineación, listas reales con su misma marca, tablas reales con combinadas, imágenes en línea con su proporción (una sola copia en el zip), una sección por página con su tamaño, encabezado y pie por página con su texto exacto, enlaces solo http, https y mailto.
- El texto girado, los campos rellenos y los cuadros de texto pasan como texto, con aviso. Antes de guardar se muestran los avisos, y una comprobación cuenta las letras de cada página: si no coinciden, lo dice. Escaneado → botón de OCR; sin permiso de copiar → no deja; con contraseña → avisa.
- Medido: `node tools/word-prueba.js <equipo>` 475/475 (57 PDF, 709 páginas, los dos modos: el texto coincide letra a letra, sin contar espacios ni guiones); `node tools/word-app.js <equipo>` 39/39; 30 páginas en 1,6 s (editable) y 1,9 s (igual); 300 páginas en 66 s sin parar la ventana (hueco máximo 153 ms); Esc cancela en 59 ms.

**Límites conocidos (T12)**
- No se ha abierto en Word, Google Docs ni LibreOffice (no hay ninguno en el equipo de pruebas): la vuelta se comprobó con docx-preview y `ooxml-check`. El modo «Igual que el PDF» no se ha visto dibujado en ningún programa (docx-preview no coloca los marcos).
- La comprobación de texto ignora espacios y guiones: no detecta una palabra mal separada ni el orden. Las columnas quedan una detrás de otra; los recuadros, fondos y dibujos no se copian en «Editable».
- El color se toma de la página dibujada (aproximado); el texto claro sobre fondo oscuro queda en negro. La fuente es Arial, Times New Roman o Courier New: los saltos de línea pueden variar.
- Las imágenes de página completa no se copian. Los sellos y otras anotaciones gráficas tampoco. Imágenes CMYK pueden verse con otros colores.
- Textos separados en la misma línea (hueco de más de 2,5 letras): tabulador, salto conservado y aviso (en Markdown, espacios anchos y salto). No cuenta el texto justificado, los números de página de un índice ni encabezados y pies.
- Siguen como límite: tres columnas o barra lateral (con aviso), listas de definiciones leídas como dos columnas, títulos con letras espaciadas y texto de un color casi igual de claro que su fondo (verde sobre rojo).
- En PowerPoint editable, la prueba para quitar un guion usa las palabras de las páginas leídas hasta ese momento.
- Guion al final de línea: se quita si la palabra aparece entera en otro sitio del documento, si el segundo trozo es claramente media palabra («-ción», «-do», «-mente») o si es un guion blando; si no se puede saber, se conserva («franco-alemán», pero también algún «cientí-ficos»). El aviso lista ambas. Markdown y PowerPoint usan la misma regla y dicen cuántas unieron; un guion pegado a un número o a un código no lleva espacio («AB-12»).
- Columnas: se detectan por la franja vertical vacía y el solape de los bloques; cada columna se lee entera, los recuadros laterales van al final y, si el orden queda dudoso, se avisa. Dos bloques de dos líneas uno al lado del otro (firmas) se leen línea a línea sin aviso.
- El texto que no se veía (invisible, del color del fondo o tapado) pasa a Word y se avisa; la capa de OCR sobre una imagen no avisa.
- Sin hacer: aviso de caja de color que no se copia y de viñetas dibujadas.

**Pendiente para recuperar «Igual que el PDF»**
- Un marco por celda o bloque: `WN.igual` y `MDX.trozos` juntan celdas vecinas (1,8 % de los trozos quedan a más de 12 pt de su sitio).
- Los campos de formulario se dibujan dos veces (en el fondo y en el marco).
- Se pierde el color (texto blanco sobre azul).
- Ajustar el ancho del texto al del PDF (otra fuente).
- Verlo en Word real (docx-preview no coloca los marcos).

#### T13 · PDF a PDF/A (PDF/A-2b, el más compatible)
- Pasos (`pdfa.js`):
  - Descifrar; quitar JS (`/Names/JavaScript`, `/OpenAction` JS, `/AA`), adjuntos que no sean PDF/A, `/NeedAppearances`, transparencias de grupo no válidas en anotaciones y acciones Launch/Sound/Movie.
  - Las anotaciones sin `/AP` se generan o se quitan y llevan el flag Print.
  - `OutputIntent` con **sRGB** (perfil ICC sRGB IEC61966-2.1 de color.org, ~3 KB, redistribuible: anotarlo en las licencias).
  - XMP con `pdfaid:part=2`, `pdfaid:conformance=B`, sincronizado con `/Info`; `/ID` en el trailer.
  - **Fuentes no incrustadas**: no se pueden arreglar sin el archivo de la fuente. Esas páginas se ofrecen «convertir en imagen + capa OCR» (avisando de lo que se pierde) o se detiene con el informe.
- Informe de comprobación propio (lista de requisitos ✓/✗).
- **Aceptación**: si es posible, Opus lo valida con **veraPDF** (CLI con Java, solo en la máquina de revisión, no se empaqueta) sobre `texto.pdf`, `form.pdf` y `unicode.pdf`: 0 errores 2b. Sin veraPDF, nota máxima 8 y la etiqueta «comprobado por Mi PDF». Un PDF cifrado o con JS se convierte y el informe lo dice.

**Hecho (T13)** (rama `convertir-1.7`)
- «PDF a PDF/A (archivar)» en Ctrl+K (`pdfa.js`, carga perezosa; `lib/**` y `pdfa.js` en `build.files`). Siempre crea un archivo nuevo `…-pdfa.pdf`; el original no se toca. Un PDF que no permite copiar se bloquea, como en las demás conversiones; con contraseña se convierte la versión abierta y se avisa de que la copia no la lleva (**no** se usa `conProteccion`: PDF/A prohíbe cifrar). Firmado: pide confirmación y quita la firma.
- Un mismo recorrido arregla y comprueba; el veredicto sale de **volver a abrir el archivo escrito**. Si queda un requisito sin cumplir o sin poder comprobarse no se guarda nada. El texto dice «comprobado por Mi PDF», nunca «certificado».
- Perfil ICC v2 sRGB generado en el código (matriz y curva; LittleCMS lo abre y la ida y vuelta a sRGB es exacta). Nada descargado, ninguna licencia nueva.
- Se quita o corrige: JavaScript, AA, acciones no permitidas, adjuntos (todos: no se puede comprobar que sean PDF/A), XFA, NeedAppearances, TR/HT, interpolación, alternativas y OPI, LZW, marcas de anotaciones, metadatos sueltos; se escriben XMP (parte 2, B), /Info y /ID.
- Lo que no se puede arreglar en el sitio (fuente sin incrustar o que no se sabe comprobar, CMYK, anotación sin apariencia…) se ofrece **como imagen con el texto invisible debajo** (casilla sin marcar, con el motivo y las páginas). Decisión sobre CMYK: no se convierten los colores uno a uno; la página pasa a imagen sRGB.
- Antes de guardar compara cada página en píxeles; si alguna se ve distinta lo dice y pide marcar una casilla.
- **En beta** (así lo dicen Ctrl+K y el diálogo). «Comprobado por Mi PDF» significa que pasó las reglas que Mi PDF revisa, no que sea un validador completo de la norma.
- Lo oculto (Invisible, Hidden, NoView o en una capa apagada) **se quita**, campos incluidos, con su valor; nunca se hace visible. Lo que se veía pero no llevaba la marca de imprimir se conserva y, como PDF/A obliga a marcarlo, ahora también se imprime (el informe lo dice).
- Lo que no se sabe comprobar cuenta como fallo.
- **veraPDF 1.30.4** (solo en la máquina de pruebas, no se empaqueta ni está en el repo): en los archivos de prueba y en los lotes de PDF raros generados para la ronda 23 no hubo ningún caso que Mi PDF aceptara y veraPDF rechazara. No demuestra que no exista ninguno. Mi PDF es a veces más estricto. Opcional en las pruebas: variable `VERAPDF`.
- Pruebas: `node tools/pdfa-prueba.js <equipo> [salida]` y `node tools/pdfa-app.js <equipo> [trabajo] [casos|grande]`.

**Límites conocidos (T13)**
- Las fuentes Type 1 y CFF (habituales en LaTeX e InDesign) no se saben comprobar: esas páginas solo pasan como imagen. También las fuentes sin incrustar (Arial/Helvetica de muchísimos PDF), CMYK (también con perfil), DeviceN, JPEG 2000 y las TrueType con codificación propia.
- Las páginas convertidas en imagen pierden el texto editable y vectorial, los campos dejan de rellenarse y pesan más (texto corriente ~85 KB por página). La capa invisible usa Noto Sans: las letras que no trae (CJK, árabe…) no quedan buscables (se cuentan en el informe).
- Las propiedades propias del documento (fuera de título, autor, asunto, palabras clave, creador y productor) se quitan.
- La comprobación propia no es un validador completo de la norma: no revisa toda la sintaxis de los programas de fuentes, ni los CMap incrustados, ni las extensiones de XMP (no escribe ninguna).
- Las cláusulas del informe están contrastadas con veraPDF para los casos de prueba; 6.1.2, 6.1.4, 6.2.11.3 y 6.2.11.6 van de memoria.
- El aviso de aspecto compara a baja resolución: puede no ver cambios muy finos dentro de zonas que ya tenían dibujo. El peso que anuncia antes de pasar a imagen es una estimación a partir de hasta tres páginas.
- **Mejora futura (no hecha):** incrustar una fuente equivalente en lugar de pasar a imagen las páginas con fuentes sin incrustar.

**Hecho (T9)**
- Ctrl+K grupo «Convertir»: «PDF a Markdown o texto» y «PDF a PowerPoint». Se cargan solos al usarse (`tablas.js`, `texto-md.js`, `convertir.js`, `lib/jszip.min.js`); arranque sin cambios, CSP sin cambios, sin red.
- **Markdown/texto** (`texto-md.js`, núcleo puro; `tablas.js`, detector compartido con T11): tamaño del cuerpo = moda por caracteres; títulos `#`–`###` con k-means (hasta 4 grupos) sobre los tamaños ≥ 1,15× el cuerpo; negrita/cursiva por el nombre de la fuente; listas `•`, `-`, `1.`, `1)`, `a)` (un tipo de marca distinto empieza lista nueva); párrafos por interlineado (≤ 1,35× la mediana), guion de fin de línea unido y párrafo partido entre páginas unido; dos columnas por la franja con hueco vertical (≥ 3 líneas partidas); encabezados y pies repetidos quitados (10 % superior/inferior, números normalizados, en la mitad de las páginas o más); enlaces de las anotaciones; tablas GFM con líneas (rejilla por trazos, celdas combinadas) y sin líneas (alineación de filas y columnas; el texto en 2 columnas y los párrafos NO se toman por tabla).
- Diálogo: páginas (una / todas / rango), .md o .txt, quitar encabezados y pies, reconocer tablas, enlaces, línea de cambio de página, guardar imágenes (`imagenes/pagina-P-imagen-N.ext`, enlazadas en el .md; `main.js` solo acepta esa subcarpeta para imágenes). Resumen (palabras, títulos, listas, tablas, imágenes) y vista previa con «Copiar todo» y «Cambiar opciones» antes de guardar. Escaneo sin texto: dice que hay que pasar el OCR. PDF sin permiso de copiar: se bloquea con mensaje. Cancelar/Esc no deja nada escrito; el documento queda fijado mientras se lee.
- **PowerPoint** (`convertir.js`, .pptx escrito a mano con JSZip 3.10.1: 95 KB, MIT/GPL doble, usado bajo MIT, licencia en `lib/LICENSE-jszip.txt` y `LICENCIAS.txt`): maestro, diseño, notas y tema mínimos; diapositiva del tamaño de la primera página (las de otro tamaño se encajan centradas; tope 56 pulgadas). «Se ve idéntico» (por defecto): página a 200 ppp en JPEG + texto de la página en las notas. «Texto editable (beta)»: fondo sin texto (`extSinTexto`) + un cuadro de texto por bloque y tablas nativas.
- `tools/ooxml-check.js`: zip y CRC, `[Content_Types].xml` (primera entrada, tipos de todas las partes), relaciones (existen, Id únicos, `r:id` resueltos), XML bien formado, ids de diapositiva y de forma únicos, tamaño de diapositiva válido.
- Pruebas: `node tools/md-prueba.js <equipo>` (34 comprobaciones: piezas sueltas, `md.pdf`, `texto.pdf` ×10, `tabla.pdf`; 50 páginas de `grande.pdf`: leer 0,12 s, convertir 0,01 s). `node tools/convertir-app.js <equipo>` (app real por depuración remota: md con imágenes, pptx imagen y editable, 50 diapositivas, escaneado, restringido).
- Medido en la app: `md.pdf` → 7 títulos, 7 elementos de lista, 2 tablas, 1 imagen; `grande.pdf` 1–50 → Markdown en 2,3 s; .pptx de 50 diapositivas en modo imagen 14–15 s (6,9 MB), editable 13 s (1,9 MB); ambos pasan `ooxml-check` (267 partes) y se abren con python-pptx 1.0.2 (tamaño, número de diapositivas, notas, cuadros y tabla leídos). Hallazgo: `canvas.toBlob` espera ~1 s por página en Electron (50 páginas = 66 s); con `toDataURL` (40 ms) son 15 s.
- NO probado: LibreOffice ni Google Slides (no están en esta máquina; lo comprueba Opus o la persona usuaria a mano) ni PowerPoint.

**Límites conocidos (T9)**
- Todo es por heurística: títulos por tamaño de letra (un documento sin variación de tamaño no tiene títulos), tablas por alineación (una lista con muchas columnas cortas puede salir como tabla), más de 2 columnas se leen por filas. Sin IA, sin OCR (los escaneos piden el OCR antes).
- El orden y la unión de párrafos dependen de lo que entrega pdf.js; texto en vertical, fórmulas y notas al pie van como texto normal.
- Las imágenes se guardan en el formato en que están en el PDF (JPEG o PNG); las que no se pueden decodificar se cuentan en el aviso y no se enlazan. Con más imágenes en la página que huecos detectados, las sobrantes se ponen al final de la página.
- PowerPoint: el modo editable (beta) usa fuentes estándar (Arial/Times/Courier según la original), los saltos de línea pueden cambiar y las columnas de texto se parten por bloque; el fondo sin texto elimina también el texto de imágenes incrustadas que lo tengan como texto real. El modo imagen pesa ~140 KB por página (medido: 50 páginas = 6,9 MB) y tarda ~0,3 s por página.

### VERSIÓN 1.8.0 — Formularios, escaneo, IA y lotes

#### T14 · Detectar campos de formulario
- «Detectar campos» en el panel de Editar formulario y en Ctrl+K.
- Detecta, en el operator list de pdf.js y el texto:
  - líneas horizontales de más de 25 mm → campo de texto;
  - rectángulos vacíos → texto (si es alto: multilínea; si está dividido en celdas iguales: «peine»);
  - cuadrados pequeños de 3–8 mm, «☐», «□», «[ ]» → casilla;
  - «____» → texto.
- El nombre sale de la etiqueta más cercana a la izquierda o encima («Nombre:» → `nombre`, sin tildes y sin repetir); el orden de tabulación es de arriba abajo y de izquierda a derecha.
- Propuestas en recuadros discontinuos: Aceptar todas / aceptar o descartar una a una (clic, Supr) y cambiar el tipo. Se crean con el editor actual en una sola edición.
- **Aceptación**: `campos-sin-form.pdf` (15 campos) → ≥ 14 detectados, ≤ 1 falso positivo y nombres legibles; `texto.pdf` no propone casi nada (≤ 2); funciona en `girado.pdf`.

#### T15 · Escanear a PDF (cámara o fotos)
- Fuentes:
  - **Cámara del PC** (`getUserMedia`; en main `setPermissionRequestHandler` permite `media` solo a la página de la app; la cámara se apaga al cerrar el diálogo).
  - **Fotos** (también las del móvil pasadas al PC; texto de ayuda: «Pásalas por cable, OneDrive o WhatsApp Web»).
- Por cada página:
  - Detección automática del documento (escala de grises reducida, bordes Sobel/Canny ligero, cuadrilátero más grande); si falla, la imagen entera.
  - 4 asas para ajustar (también con teclado: Tab entre asas, flechas).
  - Corrección de perspectiva (homografía, bilineal en un Worker).
  - Filtros: Color, Grises, «Documento» (umbral adaptativo de Sauvola, más legible).
  - Girar.
  - Las páginas se pueden reordenar.
- Salida: PDF nuevo (JPEG q0,8; A4/Carta/tamaño real) + «Reconocer texto (OCR)» marcado por defecto.
- **Aceptación**: con 10 fotos de prueba de hojas sobre una mesa, el borde se detecta bien en ≥ 8 y se corrige a mano en el resto; texto recto (inclinación < 1°) después de la corrección; el filtro «Documento» deja el fondo blanco sin perder letras finas; 10 páginas + OCR en < 40 s.

#### T16 · IA local con Ollama (opcional, apagada por defecto)
- **Ajustes → «IA local (Ollama)»**: interruptor (apagado), dirección fija `http://127.0.0.1:11434` (main solo acepta 127.0.0.1, localhost o [::1]), modelo (lista de `/api/tags`), «Probar conexión».
  - Todas las llamadas desde **main** (módulo `ia-main.js`, `http` de Node, streaming por evento IPC, cancelar con AbortController, tiempo máximo).
  - El renderer no hace fetch y la CSP no cambia.
- Sin Ollama, las entradas de Ctrl+K aparecen deshabilitadas con `no`: «Necesita Ollama funcionando en este equipo. Actívalo en Ajustes.»
- **Resumir**: largo Breve / Normal / Detallado; formato Párrafos / Puntos; idioma del resumen.
  - Map-reduce por bloques de páginas que quepan en el contexto del modelo.
  - Citas «[p. 3]» que llevan a la página.
  - Copiar / guardar .md.
- **Traducir**:
  - (a) A texto o Markdown traducido (sobre la salida de T9; conserva títulos, listas y tablas).
  - (b) **PDF traducido conservando el diseño (beta)**: por página, quitar el texto (`quitarTextoDoc`) y dibujar cada bloque traducido en su caja con Noto, reduciendo el tamaño hasta que quepa (mínimo 70 %; si no cabe, aviso en la lista); color del texto desde el operator list; documento nuevo sin ruta.
- Privacidad: nada sale del equipo; aviso en el diálogo: «Se usa el modelo de Ollama de este PC».
- **Aceptación**:
  - Con Ollama apagado: degradación limpia y ni un error en la consola.
  - Resumen de `texto.pdf` fiel (Opus comprueba que no se inventa nada en 3 lecturas) y con citas correctas.
  - Cancelar corta el streaming en < 1 s.
  - Traducir (a): Markdown traducido íntegro.
  - Traducir (b): ningún texto se sale de su caja ni se solapa en `texto.pdf`.
  - Notas esperadas: resumir 8,5–9 (según el modelo); traducir (a) 8,5; (b) 7–8 «beta».

#### T17 · Lotes y flujos
- **Refactor previo** (la parte delicada): cada herramienta con parámetros se registra en `HERR` como `{id, titulo, campos(box) → getParams, valida(p), aplicar(doc, p, progreso)}`. Los diálogos actuales (marca de agua, números, comprimir, rotar, proteger, PDF/A, quitar texto, OCR, convertir a imágenes/Word/Excel/Markdown) usan ese mismo núcleo. Sin cambios de comportamiento (C12).
- **Procesar varios archivos** (Ctrl+K «Lotes», libre):
  - Añadir PDF (multi o arrastrar), elegir la acción y sus opciones (el mismo formulario que el diálogo normal) y la carpeta de salida (main).
  - Nombres `<original>-<sufijo>.pdf` generados por main; **nunca sobrescribe**.
  - Progreso por archivo, cancelar, lista final con ✓/✗ y el motivo.
  - Contraseñas: se piden una vez por archivo protegido, o «saltar los protegidos».
- **Flujos**: una cadena de pasos (p. ej. OCR → Comprimir → Números → Proteger) con nombre, guardada en `userData/flujos.json` (main valida el esquema: ids de `HERR` conocidos y parámetros tipados).
  - Se aplica al documento abierto (una sola edición) o a un lote.
  - Se puede editar, duplicar y borrar.
- **Aceptación**:
  - 20 PDF × comprimir + numerar en un flujo, sin bloquear la interfaz, con un error forzado (archivo dañado) que no detiene a los demás.
  - Un flujo guardado sobrevive a reiniciar la app.
  - Ninguna herramienta individual cambia su resultado tras el refactor: comparar la salida antes y después en el equipo de pruebas.

---

## 3. Rúbrica de calificación (Opus la usa en cada revisión)

| Criterio | Peso | 100 % | 50 % | 0 % |
|---|---|---|---|---|
| **Corrección / fidelidad** | 3 | El resultado es el que espera un experto en todo el equipo de pruebas; nada se corrompe; pasa qpdf `--check` y pdf.js | Bien en casos normales, falla en 1–2 casos difíciles (girado, mixto, Unicode) | Resultado incorrecto o archivo dañado |
| **UX y textos** | 2 | Se entiende sin explicar; valores por defecto acertados; vista previa o resumen antes de aplicar; textos cortos, en español, en segunda persona; resultado claro («−75 %») | Funciona pero hay que pensar; algún texto confuso | Confuso o en inglés |
| **Robustez / casos límite** | 2 | C2–C5 cumplidos; cifrado, solo lectura, dañado, enorme, vacío, doble clic, cambiar de documento a mitad | Falla con gracia en algún caso | Se cuelga, pierde datos o deja cosas a medias |
| **Rendimiento** | 1 | Cumple las cifras de la tanda; la interfaz no se bloquea > 200 ms | Hasta 2× más lento o pequeños bloqueos | Inutilizable con `grande.pdf` |
| **Coherencia con la app** | 1 | Tokens, tema claro/oscuro, iconos, `dialogo()`, `ambito()`, `previa()`, Ctrl+K, atajos, Deshacer | Pequeñas diferencias | Parece otra app |
| **Seguridad / privacidad** | 1 | IPC validado, nombres en main, sin red, sin `innerHTML` con datos del usuario sin `esc()`, ventanas ocultas aisladas | Un fallo menor sin explotación real | Ruta controlable por el renderer, red no autorizada o fuga de datos ocultos |

- **Aprueba con ≥ 8,5** y ningún criterio por debajo del 60 % de su peso.
- **Suspenso automático** (sea cual sea la nota): pérdida de datos, corromper un PDF, regresión en la prueba de humo, fuga de texto «oculto» o red no autorizada.
- La nota de accesibilidad va dentro de UX y Coherencia: teclado completo, foco visible, `aria-live`, contraste 4,5:1 en ambos temas, no depender solo del color.
- En cada revisión, Opus escribe: nota por criterio, pruebas hechas (archivo → resultado), lista de fallos numerada con prioridad (Bloqueante / Importante / Menor) y lo que haría falta para llegar a 9.

---

## 4. Lo que se podría agregar después
- **Firma digital con certificado** (PAdES, .pfx/.p12, con el `crypto` de Node en main + @signpdf, MIT), **verificar firmas** y sello de tiempo (este último necesita red: opcional).
- **Pedir firmas a otros**: no (necesita la nube).
- **Panel de comentarios**: lista de anotaciones, responder, resolver, filtrar, exportar.
- **Formularios avanzados**: cálculos (suma, producto, funciones AF de Acrobat), validación de formato (fecha, número, correo), campos de firma.
- **Numeración Bates**, encabezado y pie con fecha y nombre del archivo.
- **Editor de marcadores** (crear, renombrar, arrastrar) + marcadores automáticos a partir de los títulos (T9); etiquetas de página.
- **Adjuntos**: añadir, extraer y listar archivos incrustados.
- **Membrete o fondo** (poner una página de otro PDF debajo o encima), **N-up** (2/4 por hoja) e **imprimir como folleto**.
- **Pasar a escala de grises**, **enderezar escaneos** (deskew) y **limpiar escaneos** (fondo, manchas).
- **OCR**: más idiomas (francés, portugués, alemán, catalán, unos 3 MB cada uno) y detección automática de orientación (OSD).
- **Accesibilidad**: comprobador (etiquetas, texto alternativo, orden de lectura) y etiquetado automático básico.
- **Leer en voz alta** (`speechSynthesis` con las voces de Windows, local), **modo presentación** y vista de dos páginas.
- **IA**: «Preguntar al documento» (chat con citas), detectar datos personales con IA para ocultarlos y generar el resumen como marcador o nota.
- **Escáner físico** (WIA por PowerShell) y **subir fotos desde el móvil por QR en la red local** (servidor efímero; solo con permiso expreso porque es red).
- **Editar el texto original** del PDF (difícil: fuentes subconjunto; quizás con «Quitar texto» + texto nuevo en la misma zona).
- **Herramienta de medir** (distancias y áreas con escala), PDF a EPUB/HTML y comparar carpetas.

---

## 5. Plan de versiones y forma de trabajo

**Versiones:**
- **1.6.0** = T0–T7: organizar, comprimir, reparar, imágenes, marca de agua, números, firma y ocultar. Poco riesgo y mucho valor; sin dependencias nuevas salvo, quizá, UTIF.
- **1.7.0** = T8–T13: comparar y convertir. Deps: JSZip, docx-preview, ExcelJS, docx, jsdiff y el ICC sRGB. Unos +2,5 MB sin comprimir y alrededor de +1 MB en el instalador (hoy ~75 MB); quien implemente mide el tamaño real de cada una y lo anota.
- **1.8.0** = T14–T17: formularios, escaneo, IA y lotes. T17 lleva el refactor `HERR` y va al final para no frenar lo demás.
- Se puede publicar una **1.6.x** intermedia tras T3 si el usuario quiere la compresión cuanto antes.

**Ciclo por tanda:**
1. **Opus** abre la tanda: copia la sección de este plan como orden, añade los detalles que falten y las pruebas concretas.
2. **Sonnet** crea `t<N>-<nombre>` desde `main`, implementa, se autoprueba con el equipo de pruebas y la prueba de humo, actualiza este archivo (sección «Hecho» + «Límites conocidos» de la tanda) y hace commits pequeños y descriptivos.
3. **Opus revisa**: lee el diff completo, ejecuta `npm start` con el equipo de pruebas (incluidos cifrado, girado, grande y dañado), mide los tiempos, prueba tema claro y oscuro y teclado, y puntúa con la rúbrica. El informe sigue el formato de la sección 3.
4. Si la nota es < 8,5: Sonnet corrige la lista. Máximo 3 vueltas. Si no llega, Opus decide entre recortar el alcance, poner la etiqueta «beta» o posponer. Nunca se fusiona algo con suspenso automático.
5. Se fusiona a `main` cuando aprueba. Al cerrar la versión: subir `version` en package.json, `npm run dist`, prueba de humo en la **app instalada** (asociación .pdf, actualizar, OCR, qpdf desempaquetado y las deps nuevas en `asarUnpack` si hace falta) y publicar en GitHub Releases. Publicar y subir son acciones que **confirma el usuario**.
6. Orden dentro de 1.6: T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7. T1/T2 y T4/T5 tocan zonas distintas de app.js y pueden ir en paralelo si se fusionan con cuidado.

**Notas esperadas (honestas):**

| Herramienta | Nota |
|---|---|
| Unir, dividir, organizar, comprimir, reparar, imágenes, marca de agua, números, firma, ocultar, comparar, Markdown, HTML a PDF, PDF a PowerPoint (imagen), detectar campos, lotes | 8,5–9,5 |
| Word a PDF, Excel a PDF, PDF a Excel, escanear, PDF/A, resumir | 8–8,5 (se aprueban solo si la revisión lo confirma; si no, «beta») |
| PDF a Word, traducir conservando el diseño | 7–8 → se publican como **beta** y lo dicen en el diálogo |
| PowerPoint a PDF y pedir firmas | **no se hacen** (explicado arriba) |

### Ronda 12 sobre T8 (Seguridad)
- Protección: el informe lleva la protección del PDF nuevo o, si no la tiene, la del anterior (`CMP.cifInforme`); si un PDF protegido no se pudo proteger de nuevo, el informe no se crea. `conProteccion(data, c = cif)`.
- Documento fijado: `compararDocs` captura documento, clave y protección antes de cualquier await y usa `ocrAbierto/ocrCola` (abrir otro PDF queda en cola hasta cerrar la comparación); no empiezan dos comparaciones.
- Texto: invisibles (guion blando, ancho cero) no parten palabras, «docu-/mento» es una palabra, CJK por carácter, página muy reescrita 1:1 queda emparejada.
- Fuentes estándar de pdf.js locales (`lib/standard_fonts`, 0,8 MB) en todos los `getDocument`. El resaltado corrido de Comparar venía de que la página se dibujaba más ancha que su columna (no se descontaba la barra); corregido.
- Notas del informe con Unicode completo; contraste del gris en tema claro 5,7:1; atajo Ctrl+Mayús+M; el CropBox ya lo respeta pdf.js (el viewport parte de la caja visible).

#### Para la 1.7.1 (revisión 24 de T13, ninguno bloquea)
- `pdfa.js` `fueraDeLimite`: acepta números mal escritos en el contenido (`6.1e-17`, `--5`, `5.3.2`) que veraPDF rechaza. Exigir `^[-+]?(\d+\.?\d*|\.\d+)$` o pasar a imagen.
- `DefaultCMYK`, `DefaultRGB` y `DefaultGray` se dan por buenos sin revisar su perfil.
- OCMD: se ignoran `/P` y `/VE`; puede quitar una anotación visible (avisa de que la página se ve distinta).
- Al pasar una página a imagen, el texto de una capa apagada queda en el texto invisible, sin decirlo.
- Restos sin decir: `/Alt` de una nota oculta y valor de un campo sin casilla en ninguna página.
- 300 páginas densas a imagen: 159 s y la ventana se para hasta 12,8 s.
