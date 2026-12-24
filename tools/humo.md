# Prueba de humo (C12): nada de lo que ya había debe romperse

Genera el equipo de pruebas: `node tools/fixtures/generar.js <carpeta>` y abre la app con `npm start` (o con `--user-data-dir=<carpeta temporal>` para no tocar tus ajustes).
Marca cada línea en tema claro y en oscuro. Cualquier fallo aquí es suspenso automático.

## Abrir y ver
- [ ] Abrir `texto.pdf` (Ctrl+O, arrastrar, «Abrir con»): se ve, la página y el zoom se recuerdan.
- [ ] Texto seleccionable (copiar), Ctrl+F (contador, siguiente/anterior), enlaces de `marcadores.pdf` (internos y externos con confirmación), pestaña Marcadores.
- [ ] `clave.pdf` pide contraseña («1234»), reintenta si está mal y deja editar; `restringido.pdf` abre sin pedirla.
- [ ] `danado.pdf` no cuelga la app y dice qué pasa en español.
- [ ] Vistas de lectura (oscuro, sepia, contraste, grises) y F11.

## Editar
- [ ] Rotar (botón, menú contextual, Ctrl+R), borrar (Supr), duplicar, página en blanco, arrastrar miniaturas, extraer, dividir, unir: cada una se deshace con Ctrl+Z.
- [ ] Resaltar, dibujar, formas, texto, nota, firmar, imagen: se aplican y se deshacen.
- [ ] Marca de agua, números de página, recortar, ajustar a A4/Carta, propiedades.
- [ ] `form.pdf`: rellenar, borrar formulario, aplanar, editar campos.
- [ ] Ocultar información (zona + «Aplicar»): el texto de debajo desaparece de verdad.
- [ ] `js.pdf`: Ver JavaScript.

## Archivos
- [ ] Ctrl+S sobrescribe; «Guardar como» no pisa; aviso al cerrar con cambios; un PDF con contraseña pregunta si mantenerla.
- [ ] Optimizar, Proteger, Quitar la protección.
- [ ] OCR de `escaneado.pdf` (aviso, diálogo, cancelar con Esc, Ctrl+Z).
- [ ] Quitar texto, Extraer imágenes, Recortar zona como imagen, Exportar páginas sin texto, Exportar como imágenes.
- [ ] Crear PDF desde imágenes (`fotos/`) y abrir una imagen como PDF.
- [ ] Imprimir (Ctrl+P) con rango.

## Aplicación
- [ ] Ctrl+K encuentra las acciones por título y por palabras clave; atajos del panel `?`.
- [ ] Ajustes (tema, zoom, tamaño), buscar actualizaciones (en la app instalada), recientes con miniatura.
- [ ] Sin red: ninguna petición salvo el buscador de actualizaciones.

## T3: comprimir y reparar
- Abrir `escaneado.pdf`, Ctrl+K «Comprimir PDF», nivel Recomendada: ≥ 60 % menos, vista previa antes/después, Ctrl+Z vuelve.
- `imagenes.pdf` con Máxima y con Poca: tamaños ordenados; texto, enlaces, marcadores y el campo «comentario» intactos.
- `escaneado-100.pdf` (generar con `--grande`): < 60 s, Cancelar a mitad no cambia nada.
- Abrir `danado-corte.pdf`: aparece «Este PDF parece dañado» (oferta automática); `danado.pdf` (sin xref ni trailer) también se repara: «Recuperé las 10 páginas.» y se abre sin ruta. `danado-parcial.pdf` (Ctrl+K «Reparar PDF…»): «Recuperé 10 de 12 páginas. Las páginas 4 y 9…». `danado-corte.pdf`: «demasiado dañado».

## T4: imágenes y PDF
- Ctrl+K «Crear PDF desde imágenes» con `fotos/` (EXIF 3, 6 y 8, `alfa.png`, `imagen.webp`) y una `.bmp`/`.gif` propias: las miniaturas salen derechas, Alt+flechas reordena, R gira, el PDF resultante se ve igual en Mi PDF y en Edge (comprobarlo a mano: las bandas roja arriba a la izquierda y azul abajo a la derecha de la foto original).
- Una `.heic` dice «conviértela a JPG primero». «Un PDF por imagen» guarda un PDF por foto sin pisar nada.
- «Añadir imágenes como páginas» a `texto.pdf`: Ctrl+Z lo deja como estaba.
- «Exportar como imágenes» de `grande.pdf`, páginas 1-50 a 150 ppp JPG: unos segundos, nombres `grande-pagina-001.jpg`; Cancelar en 300 ppp para en menos de un segundo.

## T6: firmar y editar
- Ctrl+K «Firmar» → pestaña «Imagen» → `fotos/firma-foto.jpg` (foto con sombra, EXIF 6) y `fotos/firma-escaneo.png`: sale derecha, sin fondo, sin motas; el deslizador cambia el resultado al momento; «Tinta en negro/azul» recolorea; sobre damero, blanco y oscuro no se ve halo.
- Usarla: clic en la página, mover arrastrando, esquinas para el tamaño, Intro. Debe verse nítida a 200 %. Un Ctrl+Z la quita.
- En la caja: «Todas las páginas» / «Estas páginas…» con `grande.pdf` (rango 1-30): una sola edición, un Ctrl+Z; un rango mal escrito avisa y no aplica.
- «Poner mis iniciales», «Poner mi nombre», «Poner la fecha» (probar los tres formatos).
- Herramienta Texto: cambiar fuente, tamaño, negrita, cursiva y alineación; escribir «Ωmega жук» (usa Noto y avisa si la fuente elegida no sirve); cerrar y reabrir la app: se recuerdan.
- Firma con la mesa a la vista: `fotos/firma-mesa.jpg` (papel con borde de mesa oscuro en dos lados, sombra y EXIF 6): el borde de la mesa no entra como tinta y el recorte es justo (comparar con `fotos/firma-ref.png`, mismo trazo sin mesa). «Encuadrar» deja arrastrar las esquinas sobre la foto y «Listo» vuelve a analizar solo el papel.
- `fotos/firma-fina.jpg` (trazo de 3 px en una foto de 4000 px con mucho grano y sombra; referencia limpia en `fotos/firma-fina-ref.png`): en la posición 50 sale la firma entera y sin motas (recorte ~1090×240); mover el control de 20 a 100 de golpe y despacio no debe dar error ni dejar la vista previa vieja; la posición 50 es el ajuste automático.
- `enblanco.pdf`: unirlo con otro no dice «dañadas» (la hoja en blanco es a propósito). `danado-parcial.pdf` sí.
- «Añadir imágenes como páginas»: por defecto «Como la página actual». Una imagen minúscula en «Ajustar a la imagen» da una página de al menos 144 pt de lado.

## T5: marca de agua, números y recortar
- Ctrl+K «Marca de agua»: texto «BORRADOR» a 45° con la vista previa; Mosaico (separación), «Debajo del contenido» en `texto.pdf` (el texto queda por encima), pestaña Imagen con `fotos/alfa.png`. En `girado.pdf` probar las 9 posiciones. En `escaneado.pdf` con «Debajo»: avisa de que la imagen tapa la marca.
- «Quitar texto» con «Conservar marcas de agua» deja la marca nueva. «Quitar marcas de agua de Mi PDF» la quita y deja los números.
- «Números de página y pie»: plantilla «Página 1 de N», «No numerar las primeras 1», estilo i, ii, páginas enfrentadas; Ctrl+Z lo deja como estaba.
- «Recortar páginas» → «Detectar márgenes» en `texto.pdf`: ~3 mm de holgura alrededor del contenido; con `mixto.pdf` y todas las páginas, probar «la unión» y «cada página la suya».

## T7: buscar qué ocultar
- Ocultar (O) → «Buscar qué ocultar…» (también en Ctrl+K). Con `buscar-ocultar.pdf`: escribe `Juan Pérez`, `Calle Mayor 12`, `ACME-77`, `Lucía Gómez` (una por línea) y marca «Palabra completa»: salen 27 coincidencias: 25 en las 10 páginas (8/6/6/5) y 2 en la nota de la pág. 2 («Pág. 2 · en una nota») y ninguna de «Juan Pérezoso», «Juanita Pérez», «Calle Mayor 123/12B», «ACME-770». Sin «Palabra completa» salen 29; con «Distinguir mayúsculas», 23. Pulsar una coincidencia lleva a ella y la resalta.
- «Marcar todas» → «Poner en rojo las marcadas»: salen zonas rojas justo sobre cada palabra (tildes y colas dentro). Volver a pulsarlo no duplica. «Aplicar redacción»: la casilla de los datos del archivo sale marcada (el título dice «Juan Pérez»). Aplicar: ninguna búsqueda se encuentra después con Ctrl+F; Ctrl+Z lo deja como estaba.
- Repetirlo con «Volver a hacer buscable el resto de la página (OCR)» (tarda unos segundos por página; Cancelar para): Ctrl+F encuentra «domicilio» o «Comercial asignada» y no «Juan Pérez».
- `patrones.pdf` con las 7 casillas de datos: 15 resultados (2 correos, 3 teléfonos, 2 DNI/NIE, 1 IBAN, 1 tarjeta, 3 fechas, 3 importes) y ni el pedido 20240315001, ni v1.2.3, ni 32/13/2024, ni el IBAN ni la tarjeta con el control mal.


## T8: Comparar PDF
- `node tools/comparar-prueba.js` (1220 comprobaciones del núcleo, ~2 s). `node tools/fixtures/generar.js` crea `v1/v2.pdf` y `comp100a/b.pdf`.
- Abre `v1.pdf` → Ctrl+K «Comparar con otro PDF…» → `v2.pdf`: 4 cambios: «revisado» (página 2), párrafo añadido (3), la 6 del anterior movida a la 4 y la 5 borrada. F7 / Mayús+F7 recorren; la lista lateral lleva a cada uno. «Intercambiar» invierte rojo y verde. «Desplazamiento libre» suelta las dos columnas.
- «Superponer»: magenta solo anterior, cian solo nuevo; el deslizador atenúa la diferencia. «Guardar informe» → abrirlo: portada con el resumen, resaltado verde en la página 2 y la 3, y al final la página 5 tachada.
- Dos copias del mismo PDF: «No hay diferencias». `escaneado.pdf` con sí mismo: aviso de OCR; «Reconocer texto» tarda ~25 s y acaba en «No hay diferencias». `clave.pdf` (1234) pide la contraseña. Esc cierra y Ctrl+K lo abre de nuevo. Claro y oscuro.

## T9: PDF a Markdown / PowerPoint
- `node tools/md-prueba.js <equipo>` (34 comprobaciones) y `node tools/convertir-app.js <equipo>` (app real, ~4 min con `grande.pdf`).
- `md.pdf` → Ctrl+K «PDF a Markdown o texto…» → marca «Guardar las imágenes» → Convertir: resumen «3 páginas · 7 títulos · 7 elementos de lista · 2 tablas · 1 imagen», vista previa con `# Informe de pruebas`, columnas en orden (izquierda, cierre, derecha), sin «Confidencial» ni «Página N de 3». «Copiar todo» y pegar en un editor. Guardar → `md-texto.md` e `imagenes/pagina-3-imagen-1.png` enlazada.
- `texto.pdf` → 10 capítulos, 10 tablas, sin el pie «Página N». `tabla.pdf` → 3 tablas, la primera con la celda combinada.
- `escaneado.pdf` → «no tienen texto (parece un escaneo)». `restringido.pdf` → «no permite copiar» y no abre el diálogo.
- Ctrl+K «PDF a PowerPoint…» → `md.pdf`, «Se ve idéntico» → `md-convertido.pptx`; abrir en PowerPoint/LibreOffice/Google Slides: 3 diapositivas, sin aviso de reparación, texto de la página en las notas. Repetir con «Texto editable (beta)»: cuadros de texto y tabla seleccionables sobre el fondo sin texto.
- `grande.pdf` rango 1-50 en modo imagen: menos de 30 s (medido 15 s). Cancelar a medias (Cancelar en la barra): vuelve al diálogo y no queda ningún archivo.

## Firma desde foto: banco de pruebas
- `node tools/firma-suite.js` (tarda ~1 min por semilla; `FIRMA_SEMILLAS=0,1,2,3` ejecuta cuatro, `FIRMA_VOLCAR=carpeta` guarda cada resultado como .pgm): genera 16 casos (mesa, mesa2, limpia, clara, gris, fina, acentos, borde, justa, rayado, cafe, calida, mesa-opus, mesa-opus6, mesa-desc, mesa-peq) y mide además 9 fotos fijas de Opus (`tools/fixtures/firma-opus`, casos `opus-*`, una vez por ejecución) y decide por IoU estricto, trozos frente a la verdad, pérdida, sueltos, recorte y rasgos finos. Con las cuatro semillas, 72 de 73 (falla el segundo punto de la i de `fina` en la semilla 2).
- `fuga.pdf` (nombre en el texto, en un campo, en una nota y en un FreeText de la pág. 3): buscar «Juan Perez» con palabra completa da 4 coincidencias; marcarlas y aplicar deja la caja del campo y la del FreeText en negro, sin ninguna anotación en la página 3 (y un sello sin texto de la misma página no se pega en la imagen).
- Ronda 12: comparar `clave.pdf` (1234) con un PDF normal y guardar el informe: debe pedir la contraseña al abrirlo. Mientras lee o con la vista abierta, abrir otro PDF debe quedar en cola. Ctrl+Mayús+M abre la comparación. El resaltado de «revisado» (v1/v2 p2) cubre justo la palabra.

## T10: Word, Excel y HTML a PDF
- `node tools/office-app.js <equipo>` (54 comprobaciones en la app real; también `node tools/fmt-prueba.js` y `node tools/oculta-app.js`, ~1 min; deja PDF y capturas en la carpeta de trabajo).
- Ctrl+K «Word, Excel o HTML a PDF…» → `informe.docx`: 3 páginas (la última apaisada), encabezado y «Página N de 3», aviso de imagen remota y fuente que falta. «Abrir PDF» → documento nuevo sin guardar; Ctrl+S pide nombre.
- Varios a la vez (`informe.docx`, `libro.xlsx`, `web/web.html`, `viejo.doc`, `cifrado.docx`): elegir hojas; los dos últimos se explican; «Guardar PDF» crea tres PDF en la carpeta elegida.
- `largo.docx` y Esc durante la conversión: no se guarda ni se abre nada.
- Ctrl+K «PowerPoint a PDF»: deshabilitado con explicación.
- Pendiente a mano: comparar con Word y Excel de verdad un documento propio.

## T11: PDF a Excel
- `node tools/excel-prueba.js <equipo>` (127 comprobaciones, nota celda a celda) y `node tools/excel-app.js <equipo>` (app real, ~6 min).
- `tabla.pdf` → Ctrl+K «PDF a Excel»: 3 tablas; quita una columna con Supr, «+ Columna», dibuja una tabla con el ratón; «Guardar .xlsx» y abre el archivo en Excel o Google Sheets (pendiente a mano).
- `xl-en.pdf`: avisa de fechas y números dudosos; al elegir «Mes/día/año» y «Punto» se convierten.
- `escaneado.pdf` → botón «Reconocer texto (OCR)»; `restringido.pdf` → no deja.
- Revisión 17: dibuja un recuadro desde un hueco (las tapadas se desmarcan) y Ctrl+Z; mira los avisos de todas las tablas antes de guardar.
- Revisión 18: dos tablas con un título entre ellas salen separadas; unión dudosa entre páginas: aviso y botón «Separar».

## T12: PDF a Word
- `node tools/word-prueba.js <equipo>` y `node tools/word-app.js <equipo>` (app real, ~3 min).
- `word-informe.pdf` → Ctrl+K «PDF a Word»: Intro, mira los avisos, guarda y abre en Word o Google Docs: títulos, listas, encabezado y pie. Prueba también un PDF a dos columnas y lee el orden (pendiente a mano en Word y LibreOffice).
- `word-objetos.pdf`: dos imágenes iguales, dos enlaces activos y dos que no; `escaneado.pdf` → OCR; `restringido.pdf` → no deja.

## T13: PDF a PDF/A

- `pdfa-prohibido.pdf` → Ctrl+K «PDF/A»: Intro, lee el informe (JavaScript, adjunto, Launch), guarda y abre la copia: se ve igual y no pregunta nada al abrir.
- `texto.pdf`: pregunta antes de convertir en imagen; sin marcar la casilla no sigue. Marca, guarda, busca una palabra en la copia.
- `pdfa-firmado.pdf`: no sigue sin confirmar que la firma deja de valer.
- `restringido.pdf`: se bloquea con mensaje.
- `pdfa-ocultos.pdf`: el informe dice cuántos campos ocultos quitó; en la copia no aparecen ni se encuentran sus valores.
- `pdfa-denso.pdf`: la pregunta anuncia el peso aproximado y el comentario; no avisa de diferencias de aspecto.
- Si tienes veraPDF: `verapdf.bat --flavour 2b` sobre las copias guardadas.
