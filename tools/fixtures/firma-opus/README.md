# Fotos de firma de Opus (rondas 8-10) - para Sonnet

Generadas en el renderer de Electron (canvas 2D, RNG semilla 987654, JPEG del navegador) con `generador-opus-gen8.js` / `generador-opus-mesaBC.js` (necesitan `cdp.js` en la misma carpeta y carpeta `w/sig/`). Cada `X.gt.png` es la verdad (blanco = tinta) a 4000x3000 en orientación visual.
Métrica de Opus: fiLeer + fiQuitarFondo(an, 50, 'orig'), GT reducida a la resolución de análisis; IoU con umbral 128; "sueltos" = alfa > 60 fuera de la GT dilatada 6 px.

| archivo | receta | ronda 9 (becd796) | ronda 10 (dda3d55) |
|---|---|---|---|
| mesa.jpg | papel #f4efe4, mesa de madera #5a3b22 arriba 7 % e izquierda 5 % con 60 vetas 40x3 #3d2614, luz radial a rgba(60,50,40,.45), sombra .42, tinta rgb(38,52,128) 11 px, ruido 7, píxeles girados + EXIF 6, JPEG .8 | IoU 0.319, 23 733 sueltos (mesa y vetas dentro) | 0.935, 0 sueltos |
| mesaB.jpg | igual que mesa sin EXIF | 0.32 | 0.934 |
| mesaC.jpg | mesa sin luz ni sombra | 0.916 | 0.916 |
| mesa2.jpg | papel #efece4, banda #2b2b30 derecha 7 % y abajo 10 %, luz, tinta rgb(20,22,30) 10 px, ruido 8, JPEG .75, variante de trazo | 0.90 | 0.90 |
| rayado.jpg | cuaderno: rayas rgba(90,140,210,.55) cada H/28 de 4 px, margen rojo rgba(220,60,60,.6) en x=.1W, luz, tinta rgb(25,35,95) 7 px | 0.794, 1275 sueltos | 0.836, 811 sueltos: el margen rojo sigue a 50 (limpio desde 60) |
| fina.jpg | tinta 3 px rgb(30,30,60), ruido 14, JPEG .72 | 0.782 | 0.782 (punto de la i OK) |
| acentos.jpg | tinta 6 px + 2 puntos y un acento encima | 4/4 marcas | 4/4 |
| cuad.jpg | papel cuadriculado (40 px, línea gruesa cada 5) + acentos | 0.961 | 0.961 |
| persp.jpg | papel inclinado/en perspectiva sobre mesa #3a2a1e | 0.948 | 0.948 |
