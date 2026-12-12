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
- OCR, convertir a Word/Excel, editar el texto original del PDF.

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
- Recortar solo oculta (CropBox); no borra el contenido. Los marcadores que apuntan a páginas borradas no se limpian.
- Imprimir rasteriza cada página (JPEG): se pierde el texto vectorial en el papel a cambio de poder usar el diálogo del sistema.
