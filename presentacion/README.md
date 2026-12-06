# Presentación de Puntual

23 láminas para la evaluación del III Hackathon UPLA. Funciona sin internet.

## Presentar

Doble clic en `presentar.bat`: enciende el servidor de Puntual y abre las láminas a pantalla completa. También se puede abrir `index.html` a mano, con `npm start` encendido para la demostración (lámina 12).

| Tecla | Acción |
| --- | --- |
| Flechas, espacio, Enter o clic | Avanzar y retroceder |
| Número | Ir a esa lámina (por ejemplo, 1 y 2 para la 12) |
| N | Ventana de notas del expositor, con cronómetro |
| F | Pantalla completa |
| Inicio / Fin | Primera / última lámina |

En la lámina 12 se usa Puntual dentro de la ventana; un clic fuera de ella devuelve el teclado a las láminas.

## Quién expone

| Integrante | Láminas |
| --- | --- |
| Alessandro | 1, 7, 10, 13, 14, 15, 17, 21, 22 |
| Maricielo | 2, 3, 4, 8, 18, 20 |
| Jhonstyn | 5, 6, 9, 11, 12, 16, 19 (matemática, demostración, encuesta y pruebas) |
| Los tres | 23 |

## Archivos

- `index.html`, `estilo.css`, `presentacion.js`: láminas, diseño y motor.
- `completar.js`: escribe en las láminas los valores de `datos.js`.
- `preparar_datos.ts` genera `datos.js` con la red y el modelo: `npm run presentacion`. Repetirlo si cambian la red, los parámetros o las pruebas.
- `fuentes/`: Instrument Sans e IBM Plex Mono (licencia OFL).

Las cifras de Campus salen de una población simulada y así están rotuladas.

La lámina 16 (encuesta) muestra solo totales de `datos/encuesta/respuestas.csv` (la hoja de Google Forms descargada como CSV; no se sube al repositorio). Sin ese archivo dice «encuesta en curso»; con menos de 5 respuestas válidas no muestra porcentajes. Tras actualizar el CSV: `npm run presentacion`.

La estructura del motor (escenario, láminas, navegación) parte de una presentación anterior del proyecto TARIKU; el diseño, el contenido y los mapas son de este proyecto.
