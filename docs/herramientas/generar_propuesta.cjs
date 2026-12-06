// Genera el resumen de la idea principal de Puntual para el asesor (1 a 2 páginas).
// OJO: docs/propuesta.docx se editó después en Word. Este script refleja ese contenido,
// pero regenerarlo reemplaza el archivo y pierde cualquier formato hecho a mano.
// Ejecutar desde la carpeta docs:
//   NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_propuesta.cjs
const fs = require("fs");
const path = require("path");
const f = require("./formato_ieee.cjs");
const { d, FUENTE, TEXTO } = f;

const SALIDA = path.resolve(__dirname, "..", "propuesta.docx");
const TAM = 21; // 10,5 pt
const P = (texto, op = {}) => f.parrafo(texto, { sinSangria: true, despues: 80, run: { size: TAM }, ...op });
const V = (texto) =>
  new d.Paragraph({
    numbering: { reference: "vinetas", level: 0 },
    alignment: d.AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: 30, line: 240 },
    children: f.runs(texto, { size: TAM }),
  });
const N = (texto) =>
  new d.Paragraph({
    numbering: { reference: "numeros", level: 0 },
    alignment: d.AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: 40, line: 240 },
    children: f.runs(texto, { size: TAM }),
  });
const titulo = (texto) =>
  new d.Paragraph({
    spacing: { before: 140, after: 60 },
    keepNext: true,
    border: { bottom: { style: d.BorderStyle.SINGLE, size: 4, color: "000000", space: 1 } },
    children: [new d.TextRun({ text: texto, font: FUENTE, size: 22, bold: true })],
  });

const contenido = [
  new d.Paragraph({
    alignment: d.AlignmentType.CENTER,
    spacing: { after: 60 },
    children: [new d.TextRun({ text: "Puntual: a qué hora salir para llegar a tiempo y seguro", font: FUENTE, size: 32, bold: true })],
  }),
  titulo("1. El problema"),
  P(
    "Un estudiante conoce su horario, pero no sabe a qué hora salir: el tiempo de viaje a la Ciudad Universitaria cambia con la hora punta, la lluvia, los desvíos y el modo de transporte. Además, cuando muchos estudiantes entran a la misma hora, todos coinciden en las mismas calles y cruces, lo que aumenta la congestión y la exposición de los peatones. Entre enero y julio de 2025 hubo 1632 accidentes de tránsito en Junín, y el casco urbano de Huancayo concentró el 51 % (Diario Correo, con datos del Consejo Regional de Seguridad Vial)."
  ),

  titulo("2. La idea principal"),
  P("Puntual tiene dos capas que se apoyan en el mismo algoritmo:"),
  V("**Puntual Personal.** Para cada clase calcula la hora de salida más tardía que llega a tiempo, la ruta, y el mejor lugar para bajar del vehículo y seguir a pie. Avisa cuando hay que salir antes y dice por qué (lluvia, calle cerrada, hora punta). Ofrece una ruta rápida, una segura (evita avenidas) y una accesible (evita escaleras)."),
  V("**Puntual Campus.** Simula la llegada de muchos estudiantes a la vez y muestra qué calles y cruces se saturan. Compara el horario actual (todos a las 7:00) con uno escalonado (7:00, 7:15 y 7:30), para que la universidad vea el efecto antes de decidir."),
  P(
    "**Lo que la hace distinta.** Las aplicaciones de navegación optimizan a cada usuario por separado; si todos reciben la misma recomendación, todos llegan juntos al mismo cuello de botella. Puntual pasa de la decisión individual a la colectiva: el mismo cálculo que le dice a un estudiante cuándo salir le permite a la universidad comparar horarios de entrada."
  ),

  titulo("3. Cómo funciona"),
  V("**Mapa real.** La red vial del sector entre el centro de Huancayo y la UPLA (unos 5,4 × 5,8 km) se tomó de OpenStreetMap: 6645 intersecciones y 9668 tramos. Se arma un grafo para vehículos respeta el sentido de las calles y otro para peatones. Las rutas de combi se mapean en campo, porque no están en ningún mapa abierto."),
  V("**Rutas y punto de bajada.** Algoritmo de Dijkstra en los dos grafos; el mejor punto de bajada se elige comparando todos los candidatos con el viaje directo hasta la puerta."),
  V("**Hora de salida.** Se calcula hacia atrás desde la hora de entrada, con un margen que se aprende de los viajes reales de cada estudiante (percentil 80) y 5 minutos de colchón."),
  V("**Congestión y puntos críticos.** En Campus, el tiempo de cada calle crece con el número de vehículos (función BPR). Se detectan los tramos más cargados y se mide cuánto empeora todo si se cierra cada uno."),
  V("**Datos.** Base de datos SQLite con 14 tablas, claves y restricciones, ya probada; guarda la zona de origen (no la dirección) para proteger la privacidad."),
  V("**Validación.** Casos de prueba, comparación con una implementación de referencia, viajes reales del equipo y una encuesta anónima a estudiantes."),
  P(
    "**Tecnología.** Se programa en **TypeScript** sobre Node.js, con una base de datos SQLite; la interfaz es una página web con el mapa y los resultados, que se sirve desde una laptop y se puede abrir en el celular por la red Wi-Fi, sin internet."
  ),

  titulo("4. Avance a la fecha"),
  V("Listo: diseño completo, borrador del informe en formato IEEE, mapa real del sector, modelo de datos verificado, encuesta y plan de pruebas."),
  V("Por hacer: programar los módulos, mapear una o dos líneas de combi, aplicar la encuesta, registrar viajes reales, ejecutar las pruebas y preparar la presentación."),

];

const documento = new d.Document({
  creator: "Equipo CodeJAM",
  title: "Puntual - Propuesta para el asesor",
  styles: f.estilos(),
  numbering: f.numeracion(),
  sections: [
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1134, bottom: 1134, left: 1247, right: 1247, footer: 500 },
        },
      },
      footers: f.piePagina("CodeJAM · Puntual · Propuesta para el asesor"),
      children: contenido,
    },
  ],
});

d.Packer.toBuffer(documento).then((buffer) => {
  fs.writeFileSync(SALIDA, buffer);
  console.log(`Propuesta generada: ${SALIDA} (${buffer.length} bytes)`);
});
