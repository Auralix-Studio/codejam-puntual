# Puntual

**A qué hora salir para llegar a tiempo y seguro.** Proyecto del equipo **CodeJAM** para el III Hackathon de Ingeniería de Sistemas y Computación de la UPLA, Track 1 "Soluciones algorítmicas", reto "Movilidad Segura en Huancayo".

Puntual tiene dos capas:

- **Puntual Personal** calcula, para cada clase, la hora de salida más tardía que llega a tiempo, la ruta y el mejor punto para bajar del vehículo y seguir a pie.
- **Puntual Campus** simula la llegada de muchos estudiantes y compara un horario de entrada único con uno escalonado.

## Equipo

| Integrante | Rol |
|---|---|
| Alessandro Villogas Gaspar (líder) | Algoritmos, servidor e integración |
| Maricielo Sarai Cerrón Villar | Base de datos, predicción y bitácora |
| Jhonstyn Vega Muñoz | Interfaz web y pruebas |

## Tecnología

- **TypeScript** sobre **Node.js 22 LTS**.
- **SQLite** mediante `node:sqlite`, el módulo que ya trae Node.js, sin dependencias nativas.
- **Interfaz web** con Vite; el mapa se dibuja en SVG a partir de `datos/red.json` y funciona sin internet.
- **Pruebas** con Vitest.
- **App de bitácora** en Flutter (Android): registra viajes reales, aprendizaje y recorridos de combi sin internet.

## Estructura

```
src/nucleo/       Algoritmos (TypeScript puro, sin servidor ni interfaz)
  red.ts          Tipos de la red y lectura de red.json
  parametros.ts   Supuestos del modelo: velocidades, capacidades, factores
  grafo.ts        Grafos vehicular y peatonal, Kosaraju-Sharir
  monticulo.ts    Montículo binario propio
  dijkstra.ts     Dijkstra con varios orígenes (Algoritmo 1)
  costos.ts       Tiempo, costo y riesgo por tramo (ec. 1, 2 y 6)
  contexto.ts     Red preparada y ubicación de lugares
  transbordo.ts   Mejor punto de bajada: taxi, auto, combi y a pie (ec. 3)
  prediccion.ts   Margen P80 y error absoluto medio (ec. 4 y 9)
  salida.ts       Hora de salida más tardía y aviso (ec. 5)
  poblacion.ts    Zonas de 250 m y población simulada con semilla fija
  campus.ts       Asignación incremental con BPR, exposición y puntos críticos (ec. 7 y 8)
src/datos/        puntual.db: red, resultados de Campus y viajes; consultas Q1 a Q9
  datos.ts        Base, red y resultados de Campus
  bitacora.ts     Revisión y carga de los archivos de la app de bitácora
src/servidor/     Servidor HTTP local (node:http, sin dependencias)
  servidor.ts     API y entrega de la página; muestra la dirección para el celular
  planificador.ts Validación de pedidos y respuesta de /api/plan
  campus.ts       Respuesta de /api/campus (simula, guarda en puntual.db y consulta)
  lineas.ts       Carga de líneas de combi desde datos/lineas_combi.json
src/compartido/   Tipos de la API que comparten servidor y página
web/              Interfaz web (Vite): portada (/) y app (/app/) con formulario, resultado y mapa SVG
pruebas/          Casos de prueba del informe (Vitest)
herramientas/     Medición, referencia en Python, carga de la bitácora y catálogo de la app
bitacora_app/     App Flutter «Puntual Bitácora» (ver bitacora_app/README.md)
datos/            Red vial del sector (OpenStreetMap, ODbL)
  red.json        6645 nodos, 9668 tramos y 40 lugares
  puntual.db      Base SQLite; la crea npm start (no se sube al repositorio)
  crudo/          Descargas originales de la API Overpass
  bitacora/       Archivos JSON exportados por la app (no se suben al repositorio)
  encuesta/       respuestas.csv de Google Forms (no se sube al repositorio)
bd/               Modelo de datos
  esquema.sql     15 tablas con claves, CHECK y un disparador
  consultas.sql   Consultas Q1 a Q9 y borrado B1
  probar_sql.ts   Verifica el esquema y las consultas con datos de ejemplo
docs/             Documentación del proyecto
  CodeJAM_Puntual_Informe_IEEE.docx
  CodeJAM_Puntual_Encuesta.docx
  encuesta/       Script que crea la encuesta en Google Forms y guía para aplicarla
  propuesta.docx  Idea principal para el asesor
  figuras/        Figuras del informe (PNG) y sus fuentes (HTML/SVG); logo/ con el logo de Puntual
  herramientas/   Generadores de los documentos y de las figuras
  diseno/         Versiones anteriores del diseño
  referencia/     Bases, rúbrica del Track 1 y ficha de defensa
```

## Cómo ejecutar

Requiere Node.js 22.18 o superior, que ejecuta TypeScript directamente.

```
npm install          # una sola vez: TypeScript, Vite y Vitest
npm run construir    # genera la página web en web/dist
npm start            # servidor local en http://localhost:3000
npm test             # 101 pruebas: casos A, L, S, P, C1–C5, D3, I1–I3, V1–V5 y E1–E4 del informe
npm run tipos        # revisión de tipos (núcleo, servidor y página)
npm run verificar-bd # esquema y consultas SQL con datos de ejemplo
npm run medir        # tiempo y memoria en la red real
npm run bitacora     # carga en puntual.db los JSON de datos/bitacora y muestra la validación
npm run catalogo-app # regenera bitacora_app/assets/catalogo.json (zonas y destinos)
npm run encuesta     # totales de la encuesta (datos/encuesta/respuestas.csv, no se sube)
npm run presentacion # regenera los datos de las láminas (presentacion/datos.js)
python herramientas/referencia_dijkstra.py   # compara con Dijkstra de referencia
```

### Demostración

Con `npm start` la laptop sirve la portada en `/` (con un viaje de ejemplo calculado en vivo y la comparación de Campus) y la app en `/app/`; no hace falta internet. La web usa la misma identidad que las láminas (`web/src/marca.css`). Al iniciar, el servidor muestra la dirección para abrirla desde un celular conectado a la misma red Wi-Fi.

Puntual se instala como app en el celular desde la web (PWA: `web/public/manifest.webmanifest` y `sw.js`), sin Play Store: en Android, botón «Instalar la app» de la portada; en iPhone, Compartir → Agregar a inicio. El navegador solo lo permite con HTTPS (por ejemplo, en `https://puntual.aurx.pro`) o en `localhost`, no por `http://IP`. El cálculo sigue necesitando al servidor; la app guarda en el celular solo las páginas e íconos, nunca datos de viajes.

- Toca el mapa para elegir el origen; el destino, la hora de entrada, el modo, la prioridad y la lluvia se eligen en el formulario. Cada cambio recalcula al instante.
- En "Cierro o abro una calle", un toque cierra el tramo más cercano y la ruta se recalcula sin él.
- Si la lluvia o un cierre obligan a salir 5 minutos o más antes de lo habitual, aparece el aviso con la causa y la ruta habitual queda punteada en gris.
- La pestaña **Campus** simula la llegada de 1500 estudiantes a la UPLA con entrada única y escalonada. La población es **simulada** con los supuestos del informe (no son datos reales). Muestra la comparación (Q5), la saturación en el mapa por franja, los tramos más saturados (Q4), los cruces con más exposición y los puntos críticos por cierre; un toque en una calle muestra su saturación. Los resultados se guardan en `datos/puntual.db`.
- La interfaz ofrece taxi, auto y a pie. El transporte público (combi, colectivo, bus y mototaxi) es trabajo futuro: el código ya admite líneas en `datos/lineas_combi.json` (casos L1 y V3), pero falta mapearlas en campo.

### Bitácora de viajes

1. Instala `bitacora_app/build/app/outputs/flutter-apk/app-release.apk` en un Android (o `flutter run` desde `bitacora_app`).
2. En **Perfil**: consentimiento, alias, modo, perfil y zona (se toma el GPS una vez y se guarda solo el centro de la zona de 250 m).
3. En **Clases**: cada curso con su universidad, día y hora de entrada.
4. Cada viaje: **Salgo ahora** al salir de casa y **Llegué** al llegar al aula. Mientras tanto la app graba el recorrido con GPS cada 2 s, también con la pantalla apagada (aviso fijo «Puntual está grabando tu viaje»). Al llegar propone los tramos según la velocidad (a pie, espera y vehículo); se confirman o corrigen indicando el vehículo (combi, colectivo, taxi, auto o moto), la línea, dónde bajó (por ejemplo, Urano) y dónde esperó. Un tramo en combi o colectivo puede guardarse como recorrido de su línea. Luego se anota lluvia e incidentes.
   También se puede **Anotar a mano** un viaje sin GPS.
5. **Exportar** (arriba a la derecha) comparte el JSON (incluye el recorrido completo: compártelo solo con el equipo). Cópialo en `datos/bitacora/` y ejecuta `npm run bitacora`. En `puntual.db` se guardan los tramos con sus nodos de subida y bajada, nunca la casa ni el recorrido; el resumen muestra los minutos por tipo de tramo (Q8) y la distancia entre donde bajó y donde recomendaba Puntual (Q9).

Para cambiar la página con recarga automática: `npm start` en una terminal y `npm run dev:web` en otra.

### Verificación del modelo de datos

El script crea la base en memoria, carga datos de ejemplo, compara Q1, Q2, Q5, Q8, Q9 y B1 con valores calculados a mano y comprueba que SQLite rechace 12 filas inválidas.

## Cómo regenerar los documentos

Los generadores usan la biblioteca `docx` instalada de forma global (`npm install -g docx`). Desde la carpeta `docs`:

```
node herramientas/mapa_sector.ts
bash herramientas/renderizar_figuras.sh
python herramientas/renderizar_logo.py     # logo en PNG e íconos de la app
NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_informe.cjs
NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_encuesta.cjs
```

`propuesta.docx` se editó a mano en Word; `generar_propuesta.cjs` lo reemplazaría.

## Uso de inteligencia artificial

Declarado según la sección 11 de las bases. Se usó Claude (Anthropic), vía Claude Code, como herramienta de apoyo para generar código, láminas, la interfaz web y borradores de documentación. El problema, el diseño del modelo, las decisiones, los datos de campo y la verificación son del equipo; cada integrante revisó, probó y puede explicar su parte. No se entregaron a la IA datos de la encuesta ni de la bitácora.

## Datos y licencias

- Red vial: © colaboradores de OpenStreetMap, licencia ODbL.
- Los datos de estudiantes guardan la zona de origen, nunca la dirección (Ley N.° 29733). El recorrido GPS de la bitácora queda en el teléfono y en el archivo que el integrante exporta; `datos/bitacora/` no se sube al repositorio.
