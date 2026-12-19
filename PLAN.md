# Mi PDF — plan de mejoras 1.1.0

Meta: acercar Mi PDF a las funciones de pago de Acrobat que se pueden hacer bien en local
(pdf.js + pdf-lib, sin servidores) y hacerla más fácil de usar.

## Reglas para todas las tandas
- Todo local. Nada de red salvo el buscador de actualizaciones que ya existe.
- Cada edición del PDF pasa por `editar()` para que se pueda deshacer (Ctrl+Z).
- Textos de la interfaz en español, cortos, en segunda persona ("Guarda", "Elige").
- Respetar el diseño actual: tokens CSS (`--desk`, `--panel`, `--paper`, `--ink`, `--mark` amarillo
  resaltador), tema claro/oscuro, iconos SVG de trazo. Nada de emojis como iconos.
- Botones de solo icono con `aria-label` y `title`. Foco visible. Contraste 4.5:1 en ambos temas.
- No romper: actualizar, ajustes, editor de JS, rotar/borrar/extraer/dividir/unir/texto.
- Mantenerlo simple (ponytail): sin frameworks, sin dependencias nuevas.

## Tanda A — base de uso (UX)
1. Separar `index.html` en `index.html` + `styles.css` + `app.js` (añadir a `build.files`).
2. Capa de texto de pdf.js: seleccionar y copiar texto de la página.
3. Buscar (Ctrl+F): barra con campo, anterior/siguiente, contador "3 de 12", resalta coincidencias.
4. Navegación: campo "página X de N", Ctrl+rueda para zoom, botones "Ajustar al ancho" y "Página completa".
5. Guardar de verdad: Ctrl+S sobrescribe el archivo abierto; "Guardar como" aparte.
   Aviso al cerrar o abrir otro archivo si hay cambios sin guardar (que no bloquee "Reiniciar e instalar").
6. Abrir desde Windows: "Abrir con → Mi PDF" (asociación .pdf en el instalador, sin forzar predeterminado),
   abrir el archivo de la línea de comandos y de una segunda instancia. Lista de recientes en la pantalla vacía.
7. Miniaturas: arrastrar para reordenar, menú contextual (rotar, duplicar, insertar página en blanco, borrar, extraer).
8. Panel de atajos de teclado (tecla `?`).
9. Arreglo del actualizador: al pulsar "Reiniciar e instalar" cerrar todas las ventanas antes de lanzar el instalador
   (el instalador decía "Mi PDF cannot be closed").

## Tanda B — herramientas de pago de Acrobat (anotar y firmar)
1. Barra de herramientas de anotación con modos: Seleccionar, Resaltar, Dibujar a mano, Rectángulo/flecha, Texto, Nota.
2. Resaltar: arrastrar sobre la página (o sobre texto seleccionado) → rectángulo amarillo semitransparente.
3. Dibujar a mano alzada con color y grosor.
4. Formas: rectángulo, elipse, línea/flecha.
5. Nota adhesiva: anotación de texto real de PDF (se ve como comentario en Acrobat).
6. Firmar: pad para dibujar la firma (o escribirla con fuente cursiva), guardar firmas para reusar, colocar y
   redimensionar sobre la página. Sello de fecha.
7. Insertar imagen (PNG/JPG) en la página, movible y redimensionable antes de aplicar.
8. Selector de color y grosor compartido por las herramientas.

## Tanda C — herramientas de documento
1. Marca de agua de texto (texto, opacidad, ángulo, páginas).
2. Números de página / encabezado-pie (formato "Página {n} de {total}", posición).
3. Propiedades del documento: título, autor, asunto, palabras clave.
4. Crear PDF desde imágenes (varias JPG/PNG → un PDF).
5. Exportar página(s) como PNG.
6. Rellenar formularios (campos AcroForm: texto, casilla, lista) y "aplanar" opcional.
7. Ocultar información (redacción real): tapar zonas y rasterizar esas páginas para que el texto de debajo desaparezca.
8. Comprimir/optimizar (object streams de pdf-lib; avisar que el ahorro es limitado).

## Fuera de alcance (no se puede bien en local sin librerías pesadas)
- Convertir a Word/Excel, editar el texto original del PDF. (El OCR entró en la 1.4.0: ver abajo.)

## Versión 1.3.0 (hecha)
**Tanda A — visor completo**: contraseña al abrir (diálogo propio, reintento, cancelar), imprimir (Ctrl+P: todo, página o rango; 150/200 ppp),
enlaces del PDF (internos y externos con confirmación), pestaña Marcadores, cabecera limpia (Ver JS en Herramientas, Actualizar en Ajustes)
y Ctrl+K con buscador de acciones.
**Tanda B — protección y Unicode**: qpdf 12 (WebAssembly, en un worker de main) para abrir y editar PDF cifrados, «Proteger con contraseña»
(AES-256, permisos) y «Quitar la protección»; al guardar un PDF que tenía contraseña se pregunta si mantenerla. Noto Sans incrustada
(subconjunto) para texto, marca de agua, números de página y campos de formulario.
**Tanda C — pulido**: formularios coherentes al borrar, duplicar, extraer, dividir y unir; recortar y ajustar a A4/Carta; página y zoom
recordados por archivo; recientes con miniatura, buscador y «Quitar de la lista»; búsqueda con filtros y panel de resultados; vistas de lectura
(papel oscuro, sepia, alto contraste, grises); F11; abrir imágenes como PDF; y optimización de memoria y arranque.

### Cómo añadir una acción a Ctrl+K
Una entrada en `CMD` (app.js): `g` sección, `t` título, `d` descripción, `k` atajo, `kw` palabras extra, `edita` (no sirve en solo lectura),
`libre` (no necesita PDF abierto), `ok()`/`no` (condición y motivo).

### Límites conocidos
- Un PDF cifrado se edita descifrado y se vuelve a cifrar al guardar; la contraseña de propietario se genera nueva (los permisos siguen).
- Campos de formulario con Unicode: la apariencia usa Noto, pero el `/DA` del campo sigue siendo Helvetica: otro programa que regenere el campo puede perder los caracteres no WinAnsi.
- Recortar solo oculta (CropBox); no borra el contenido. Al borrar páginas se podan marcadores (los que tienen hijos quedan como título), enlaces, `/OpenAction` y destinos con nombre que apuntaban a ellas (`limpiarDestinos`).
- Imprimir rasteriza cada página (JPEG): se pierde el texto vectorial en el papel a cambio de poder usar el diálogo del sistema.

## Versión 1.4.0 — OCR sin conexión (hecha)
**Qué hace**: «Reconocer texto (OCR)» (Ctrl+K → Texto, o el aviso de arriba) deja el PDF escaneado buscable y seleccionable.
- **Motor**: tesseract.js 7.0.0 + tesseract.js-core 7.0.0 (Tesseract 5, LSTM, WebAssembly) en un hilo del **proceso principal** (`ocr-main.js`, mismo patrón que qpdf: carga perezosa,
  `asarUnpack`, tiempo máximo, mensajes sin rutas). El renderer no ejecuta wasm y la CSP no cambió. Los datos de idioma son `lib/ocr/lang/{spa,eng}.traineddata.gz`
  (tessdata_best entero, 2,1 MB + 3,0 MB); se leen directo de la app con `cacheMethod:'none'`: sin red, sin descargas y sin escribir cachés. Licencias en `lib/LICENCIAS.txt`.
- **Aviso**: al abrir un PDF se mira (en segundo plano, hasta 20 páginas repartidas) si alguna no tiene texto y sí imágenes; muestra una barra discreta con «Reconocer texto (OCR)» y una X
  para descartarla (se recuerda solo durante la sesión).
- **Diálogo** (`ocr-ui.js`, se carga solo al usarlo): idioma (Español / Inglés / Español e inglés, se recuerda), páginas (actual / todas / rango) y «Omitir las páginas que ya tienen texto» (activado).
  Cada página se dibuja a 300 ppp (tope: 5200 px de lado y 24 Mpíxeles; una página enorme se reconoce a menos ppp), sin anotaciones, y viaja como PNG al hilo del OCR.
- **Capa de texto**: palabra por palabra, modo de render 3 (invisible), Noto Sans incrustada (subconjunto), cada palabra con su espacio detrás (así «hola mundo» se busca bien) y estirada a su caja con `Tz`.
  Las coordenadas salen del mismo viewport de pdf.js con el que se dibujó la imagen, así que respetan `/Rotate`, MediaBox/CropBox con desplazamiento y la inclinación de la línea base.
  Se aplica con `editar()` (una sola edición: Ctrl+Z la deshace, Ctrl+S la guarda, los PDF con contraseña se vuelven a cifrar con el flujo de siempre) y recarga solo las páginas tocadas.
- **Progreso y cancelación**: barra por página con avance dentro de la página; Cancelar o Esc terminan el hilo de verdad (también a mitad de página) y el PDF no cambia. Una página que tarda más de 3 min se salta.
- **Extras**: «Copiar texto reconocido» y «Guardar como .txt» (UTF-8) al terminar.

### Límites conocidos (OCR)
- Texto en horizontal: una página cuyo contenido está girado (escaneada de lado) hay que rotarla antes; no hay detección automática de orientación ni de idioma.
- No reconoce escritura a mano ni tablas complejas; el texto en columnas sale en el orden que decide Tesseract. Solo español e inglés (otros idiomas = otro `.traineddata.gz` en `lib/ocr/lang` y en la lista `IDIOMAS` de `ocr-main.js`).
- Los caracteres que Noto Sans (la fuente incluida) no tiene se descartan de la capa de texto.
- Cancelar descarta lo reconocido hasta ese momento (no se aplica nada a medias). Reconocer páginas que ya tenían texto añade una segunda capa (por eso «Omitir» está activado).
- El PDF crece unos KB por página (el texto invisible); la imagen original no se toca ni se comprime.
- Una página tarda unos 1–3 s en un equipo actual; los escaneos grandes o con mucho texto, bastante más.


## Versión 1.5.0 — Extraer imágenes, zonas y quitar texto (hecha)
Cuatro acciones nuevas (Ctrl+K → «Texto» e «Imágenes»). Los módulos `contenido.js` y `extraer-ui.js` se cargan solo al usarlas (`extraerCargar` en app.js); no hay dependencias nuevas.
- **Quitar texto** (`quitarTextoDoc` en `contenido.js`): páginas actual / todas / rango. Un tokenizador de verdad de content streams (`csOps`: cadenas con paréntesis anidados y escapes, hex, diccionarios, comentarios e imágenes en línea BI/ID/EI;
  los `nombresUsados`/`operandos` de app.js son expresiones regulares y solo sirven para mirar) corta los operadores de texto (BT, ET, Tc Tw Tz TL Tf Tr Ts, Td TD Tm T*, Tj TJ ' ") de la página, de los Form XObjects (recursivo) y de los patrones de mosaico,
  y deja todo lo demás tal cual: dentro de un BT…ET se conservan los colores, `gs`, etc. (un `rg` dentro del BT sigue valiendo después), y q/Q no se tocan, así que quedan equilibrados.
  Un Form compartido NUNCA se modifica: se clona (una vez por documento) y solo se enlaza desde las páginas elegidas; las páginas no elegidas siguen usando el original. Después se quitan los `/Font` de esos recursos y `limpiarHuerfanos` descarta las fuentes y streams que ya nadie usa.
  Una sola edición con `editar()` (Ctrl+Z, Ctrl+S, PDF cifrados con su flujo de siempre, recarga solo las páginas tocadas) y comprobación con pdf.js (`getTextContent` vacío) antes de aplicar.
  Opciones: «Quitar también el texto de campos de formulario y anotaciones» (apariencia /AP de campos de texto y listas, FreeText y Stamp, y el valor `/V` del campo; por defecto no) y «Conservar las marcas de agua de texto» (por defecto no): contenido marcado
  `/Artifact` con `/Subtype /Watermark` (en línea o por `/Properties`), capas (`/OC`) llamadas «marca de agua»/«watermark»/«filigrana», y Form XObjects con `/PieceInfo /ADBE_CompoundType /Private /Watermark`. La capa invisible del OCR también es texto y se quita.
  **Recortes con forma de letras (Tr 4–7)**: se quita el texto y su recorte se cambia por un recorte VACÍO (`0 0 0 0 re W n`) en el mismo punto (el ET): lo que se pintara después dentro de ese q…Q desaparece, que es justo lo que se veía a través de las letras; no se revela nada que antes estuviera tapado.
  **Fuentes Type3**: son dibujos, pero se usan como texto (Tj), así que se tratan como texto y se quitan con él.
- **Extraer imágenes** (`imagenesDialogo`): recorrido con pdf-lib + `csOps`, así cada imagen conserva su referencia de objeto (se deduplica por ella; «también en páginas…») y se encuentran las de Form XObjects anidados, patrones, apariencias de anotaciones (sellos) e imágenes en línea.
  Galería con miniaturas, página, tamaño en píxeles y formato; elegir algunas o todas; copiar una al portapapeles. **JPEG** (un solo filtro DCTDecode, Gray/RGB/ICC de 1 o 3 canales, sin /SMask, /Mask ni /Decode): los bytes salen tal cual en `.jpg` (idénticos al original).
  **El resto** (Flate, CMYK, Indexed, ICC, 1/2/4/8/16 bpc, /SMask, /Mask, JPX, CCITT, JBIG2, JPEG con máscara o CMYK) se decodifica con pdf.js —no se reimplementan los espacios de color— sobre un PDF temporal con una página por imagen, y se escribe como PNG propio (filtro Sub + deflate del navegador, con alfa solo si lo hay).
  Nombres `pagina-N-imagen-M.ext` (N = primera página donde aparece, M = orden dentro de esa página).
- **Recortar zona como imagen** (`zonaDialogo`): vista previa de la página (con damero si el fondo es transparente), se arrastra un rectángulo o se escriben medidas en mm, 150/300/600 ppp, «Fondo transparente» (activado) e «Incluir el texto» (desactivado). Sin texto se dibuja con pdf.js una copia temporal de la página a la que se le ha quitado el texto (anotaciones incluidas).
  Copiar al portapapeles o guardar `pagina-N-zona-1.png`. **Exportar páginas sin texto** (`paginaSinTextoDialogo`): lo mismo para toda la página, actual/todas/rango, con progreso y Cancelar.
- **Guardar** (main.js, `save-gen`): el renderer envía `{tipo, pagina, n, ext, data}` y el proceso principal genera el nombre (nunca recibe rutas ni nombres), comprueba que `.png`/`.jpg` coincidan con los primeros bytes, no pisa archivos existentes (añade « (2)») y pide carpeta (varios) o nombre (uno).
- Cada diálogo fija el documento (`doc0/bytes0`): si cambia a mitad, no se aplica ni se guarda nada, y abrir otro PDF mientras tanto se deja en cola (`ocrEspera`).

### Límites conocidos (1.5)
- El texto dentro de una máscara suave (`/SMask` de un ExtGState), de un patrón de sombreado o en el flujo de una máscara de transparencia no se limpia; si queda algo, el diálogo avisa (la comprobación mira `getTextContent`).
- Una marca de agua de texto solo se conserva si el PDF la marca como tal (Artifact/Watermark, capa con nombre, PieceInfo). Las que hizo otro programa sin marcarlas son texto normal y se quitan.
- Un contenido con un filtro que pdf-lib no decodifica (p. ej. LZW dañado) no se toca: el diálogo cuenta cuántos elementos no se pudieron leer. Un PDF abierto en solo lectura (cifrado sin poder descifrar) no admite quitar texto ni recortar «sin texto».
- Los logotipos y sellos vectoriales no son imágenes: se sacan con «Recortar zona como imagen» (se rasteriza). Si el logotipo lleva letras como texto real, se quitan con el resto del texto.
- PNG de imágenes con transparencia parcial: pdf.js entrega píxeles premultiplicados, así que el color de los píxeles casi invisibles (alfa < 16) puede variar unos niveles; a partir de alfa 64 la diferencia es de ≤ 2/255. CMYK se convierte con la fórmula de pdf.js (la misma que ve el visor), no con perfil ICC.
- Tope de tamaño: imágenes de más de 16 000 px de lado o 120 Mpíxeles no se decodifican; las zonas a 600 ppp se reducen solas si no caben (y se avisa).
- Las imágenes ocultas por capas opcionales (OCG apagadas) también se listan; las que están en el PDF pero ninguna página dibuja, no.
