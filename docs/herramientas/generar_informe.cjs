// Genera el informe IEEE de Puntual (CodeJAM) en Word.
// Ejecutar desde la carpeta docs:
//   NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_informe.cjs
const fs = require("fs");
const path = require("path");
const f = require("./formato_ieee.cjs");
const { d, T, FUENTE, TEXTO, m } = f;

const RAIZ = path.resolve(__dirname, "..");
const SALIDA = path.join(RAIZ, "CodeJAM_Puntual_Informe_IEEE.docx");
const C = d.AlignmentType.CENTER;
const P = (texto, op) => f.parrafo(texto, op);
const V = (texto) => f.vineta(texto);
const N = (texto, lista) => f.vineta(texto, { numerada: true, lista });

// --- Numeración de figuras y tablas por identificador ---------------------------
// El orden de estas listas es el orden de aparición; el texto las cita con FIG() y TAB().
const ORDEN_FIGURAS = ["mapa", "actores", "proceso", "flujo", "er", "arquitectura"];
const ORDEN_TABLAS = [
  "poblacion", "causas", "etica", "variables", "parametros", "eps", "restricciones",
  "componentes", "casos", "resultados", "roles", "plan", "previos", "declaracion",
  "matriz", "bitacora", "csv", "defensa",
];
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
const FIG = (id) => `Fig. ${ORDEN_FIGURAS.indexOf(id) + 1}`;
const TAB = (id) => `Tabla ${ROMANOS[ORDEN_TABLAS.indexOf(id)]}`;

let figurasPuestas = 0;
function figura(id, anchoCss, altoCss, leyenda) {
  if (ORDEN_FIGURAS[figurasPuestas++] !== id) throw new Error(`Figura fuera de orden: ${id}`);
  return f.figura(path.join(RAIZ, "figuras", `${id}.png`), anchoCss, altoCss, leyenda);
}
let tablasPuestas = 0;
function tabla(id, ...args) {
  if (ORDEN_TABLAS[tablasPuestas++] !== id) throw new Error(`Tabla fuera de orden: ${id}`);
  return f.tabla(...args);
}

// ================================================================================
// Encabezado (una columna)
// ================================================================================
const encabezado = [
  new d.Paragraph({
    alignment: C,
    spacing: { before: 0, after: 200 },
    children: [
      new d.TextRun({
        text: "Puntual: hora de salida, transbordo óptimo y simulación colectiva de llegadas para una movilidad segura en Huancayo",
        font: FUENTE,
        size: T.titulo,
      }),
    ],
  }),
  new d.Paragraph({
    alignment: C,
    spacing: { after: 40 },
    children: [
      new d.TextRun({
        text: "Alessandro Villogas Gaspar (U01025B),  Maricielo Sarai Cerrón Villar (U03322B),  Jhonstyn Vega Muñoz (U01024A)",
        font: FUENTE,
        size: T.autor,
      }),
    ],
  }),
  new d.Paragraph({
    alignment: C,
    spacing: { after: 20 },
    children: [
      new d.TextRun({
        text: "Escuela Profesional de Ingeniería de Sistemas y Computación, Universidad Peruana Los Andes, Huancayo, Perú",
        font: FUENTE,
        size: T.cuerpo,
        italics: true,
      }),
    ],
  }),
  new d.Paragraph({
    alignment: C,
    spacing: { after: 280 },
    children: [
      new d.TextRun({
        text: "Equipo CodeJAM  ·  III Hackathon en Ingeniería de Sistemas y Computación 2026  ·  Track 1: Soluciones algorítmicas",
        font: FUENTE,
        size: T.cuerpo,
      }),
    ],
  }),
];

// ================================================================================
// Cuerpo (dos columnas)
// ================================================================================
const cuerpo = [];
const agregar = (...elementos) => elementos.flat().forEach((e) => cuerpo.push(e));

agregar(
  new d.Paragraph({
    alignment: d.AlignmentType.JUSTIFIED,
    spacing: { after: 100 },
    children: [
      new d.TextRun({ text: "Resumen", font: FUENTE, size: T.resumen, bold: true, italics: true }),
      new d.TextRun({ text: "—", font: FUENTE, size: T.resumen, bold: true }),
      ...f.runs(
        "Los estudiantes que viajan a la Ciudad Universitaria de la Universidad Peruana Los Andes (UPLA), en Huancayo, conocen su horario pero no saben a qué hora salir: el tiempo de viaje cambia con la hora punta, la lluvia y los desvíos, y la coincidencia de horarios de entrada concentra vehículos y peatones en los mismos tramos. Este trabajo presenta Puntual, una solución algorítmica con dos capas. Puntual Personal calcula la hora de salida más tardía que llega a tiempo con un margen del percentil 80 que se aprende de los viajes de cada estudiante, la ruta y el punto óptimo para bajar del vehículo y continuar a pie, mediante el algoritmo de Dijkstra sobre un grafo vehicular dirigido y un grafo peatonal construidos con datos de OpenStreetMap y, en combi, sobre el recorrido de cada línea. Puntual Campus simula la llegada de N estudiantes con asignación incremental y la función de demora BPR para identificar puntos críticos y comparar un horario de entrada único con uno escalonado; con una población simulada de 1500 estudiantes, el escalonado reduce un 33 % los minutos-vehículo perdidos por congestión y un 20 % la exposición de los peatones en los cruces. Ambas capas están implementadas en TypeScript sobre Node.js, con un servidor local, una base de datos SQLite y una interfaz web que dibuja el mapa en SVG y funciona sin internet, y superan 101 pruebas automáticas.",
        { size: T.resumen, bold: true }
      ),
    ],
  }),
  new d.Paragraph({
    alignment: d.AlignmentType.JUSTIFIED,
    spacing: { after: 160 },
    children: [
      new d.TextRun({ text: "Palabras clave", font: FUENTE, size: T.resumen, bold: true, italics: true }),
      new d.TextRun({
        text: "—algoritmo de Dijkstra, asignación de tráfico, Huancayo, movilidad urbana, predicción de tiempos de viaje, seguridad vial.",
        font: FUENTE,
        size: T.resumen,
        bold: true,
      }),
    ],
  })
);

// --- I. Introducción -----------------------------------------------------------------
agregar(
  f.seccion("Introducción"),
  P(
    "Huancayo concentra buena parte de los siniestros de tránsito de la región Junín. Entre enero y julio de 2025 se registraron 1632 accidentes de tránsito en la región, con 165 fallecidos y 1532 heridos, y el casco urbano de Huancayo concentró el 51 % de los casos, según el Consejo Regional de Seguridad Vial con datos de la Policía Nacional [@correo]. La ciudad formula su Plan de Movilidad Urbana Sostenible con apoyo del Ministerio de Transportes y Comunicaciones [@pmus], y estudios locales evalúan el impacto vial de nuevos equipamientos y el nivel de servicio de sus avenidas [@calmell]."
  ),
  P(
    "En ese contexto, un estudiante puede conocer su horario y aun así llegar tarde: el tiempo de viaje cambia con la franja horaria, la lluvia, los desvíos y el modo de transporte. Cerca de una zona congestionada, bajar del vehículo antes y caminar puede ser más rápido que llegar hasta la puerta. Además, cuando muchos estudiantes entran a la misma hora, coinciden en los mismos tramos y cruces, lo que aumenta la congestión y la exposición de los peatones."
  ),
  P(
    "**Problema.** En los horarios de entrada a clases, los estudiantes que llegan a la zona universitaria de Huancayo no saben cuándo salir ni por dónde ir para llegar a tiempo y de forma segura, y la coincidencia de horarios concentra vehículos y peatones en los mismos puntos críticos."
  ),
  P(
    "**Pregunta.** ¿Puede un algoritmo de caminos mínimos con costos dependientes de la hora, el clima y el riesgo recomendar horas de salida que lleguen a tiempo en al menos el 80 % de los casos, y cuantificar cuánto se reducen la congestión y la exposición peatonal al escalonar los horarios de entrada?"
  ),
  P("Las contribuciones de este trabajo son:"),
  N("dos grafos (vehicular dirigido y peatonal) construidos con la red vial real del sector de estudio, con el modelo de transbordo listo para incorporar las líneas de transporte público (combi, colectivo, bus y mototaxi) cuando se mapeen;", "contribuciones"),
  N("el punto óptimo de transbordo, que en cada franja horaria decide dónde bajar del vehículo con una búsqueda vehicular y una peatonal;", "contribuciones"),
  N("la hora de salida con un margen del percentil 80, aprendido de los viajes de cada estudiante;", "contribuciones"),
  N("Puntual Campus, que simula la llegada colectiva con un Dijkstra inverso de varios orígenes y la función BPR, compara horarios únicos frente a escalonados y ordena los puntos críticos por el efecto de cerrarlos;", "contribuciones"),
  N("una implementación en TypeScript con 101 pruebas automáticas, un servidor local, una base de datos SQLite con los resultados de Campus y una interfaz web que funciona sin internet desde una laptop.", "contribuciones")
);

// --- II. Antecedentes -----------------------------------------------------------------
agregar(
  f.seccion("Antecedentes"),
  f.subseccion("Caminos mínimos"),
  P(
    "El algoritmo de Dijkstra calcula los caminos de costo mínimo desde un origen en un grafo con pesos no negativos [@dijkstra]. Con una cola de prioridad implementada como montículo binario, su costo es O((V + E) log V) [@cormen]."
  ),
  f.subseccion("Asignación de tráfico y efecto colectivo"),
  P(
    "Wardrop formuló el principio de que, en equilibrio, ningún conductor puede reducir su tiempo cambiando de ruta [@wardrop]. La función de la Bureau of Public Roads (BPR) modela cómo el tiempo de un tramo crece con su volumen respecto de su capacidad [@bpr]. Braess mostró que, cuando cada conductor elige solo por su beneficio, agregar una vía a la red puede aumentar el tiempo de todos [@braess], y la teoría del enrutamiento egoísta cuantifica esa pérdida como el precio de la anarquía [@roughgarden]. Puntual Campus parte de esta idea: si todos los estudiantes reciben la misma recomendación individual, coinciden en el mismo cuello de botella."
  ),
  f.subseccion("Aplicaciones de navegación"),
  P(
    "Google Maps permite planificar un viaje en auto o en transporte público indicando la hora de llegada [@googlemaps]. Sin embargo, estima el tiempo con datos agregados de todos sus usuarios: no aprenden el margen de puntualidad de una persona a partir de sus propios viajes, no evalúan bajar del vehículo en un punto intermedio y seguir a pie como alternativa al viaje hasta la puerta, y optimizan a cada usuario por separado, sin permitir que una institución evalúe el efecto de su propio horario de entrada."
  ),
  f.subseccion("Estudios locales"),
  P(
    "En Huancayo se han evaluado el impacto vial en la Av. Calmell del Solar [@calmell] y el nivel de servicio en la Av. Independencia [@independencia], con aforos y microsimulación de tramos concretos. El primero evalúa el efecto de la apertura de un hospital y una sede judicial y propone medidas de mitigación; el segundo mide el nivel de servicio de un corredor y propone mejoras de tránsito. Ninguno conecta los horarios de entrada de una universidad con la congestión que generan."
  ),
  f.subseccion("Horarios escalonados"),
  P(
    "Escalonar las entradas reparte la demanda en el tiempo. En Al Ain (Emiratos Árabes Unidos) se escalonaron 30 minutos las entradas de los colegios privados de una zona durante dos semanas y se midieron demoras en intersecciones, tiempos de viaje y volúmenes antes y durante la medida [@aljassmi]. Los modelos de la hora punta matutina muestran que escalonar los horarios de trabajo y de estudio puede mejorar el bienestar si la separación entre ellos se diseña bien, pero también puede ser perjudicial en algunos casos [@he2022]. Por eso conviene simular el efecto antes de decidir, que es lo que hace Puntual Campus."
  ),
  f.subseccion("Diferenciación"),
  P(
    "Puntual combina tres elementos que no aparecen juntos en los antecedentes revisados: el cálculo hacia atrás desde la hora de entrada con un margen aprendido por persona, la elección del punto de transbordo entre la red vehicular y la red peatonal, y la simulación colectiva de un horario institucional sobre la red vial real."
  )
);

// --- III. Objetivos ---------------------------------------------------------------------
agregar(
  f.seccion("Objetivos"),
  P(
    "**Objetivo general.** Desarrollar un algoritmo funcional que recomiende rutas, puntos de transbordo y horas de salida seguras a estudiantes de la UPLA, y que simule el efecto colectivo de los horarios de entrada sobre los puntos críticos de la zona universitaria."
  ),
  P("**Objetivos específicos.**", { sinSangria: true }),
  N("Modelar la red vial y peatonal del sector como dos grafos con datos de OpenStreetMap, preparados para agregar las líneas de transporte público.", "objetivos"),
  N("Implementar Dijkstra con costos que combinan tiempo, clima y riesgo vial.", "objetivos"),
  N("Calcular la hora de salida más tardía que llega a tiempo con un margen del percentil 80.", "objetivos"),
  N("Identificar puntos críticos por carga de rutas y por simulación de cierre de tramos.", "objetivos"),
  N("Simular la llegada de N estudiantes y comparar un horario único con uno escalonado.", "objetivos"),
  N("Validar el algoritmo con casos de prueba, una implementación de referencia, viajes reales del equipo y una encuesta a estudiantes.", "objetivos")
);

// --- IV. Contexto -----------------------------------------------------------------------
agregar(
  f.seccion("Contexto, actores y ética"),
  f.subseccion("Área de estudio"),
  P(
    `El sector abarca unos 9,6 km de oeste a este por 8,0 km de norte a sur, entre el centro de Huancayo y la Ciudad Universitaria de la UPLA (${FIG("mapa")}). La red vial se descargó de OpenStreetMap [@osm] y se simplificó en 6645 nodos y 9668 tramos, cortando cada calle en sus intersecciones. Para ubicar a un usuario en el grafo vehicular solo se usan nodos de su componente fuertemente conexa más grande (algoritmo de Kosaraju-Sharir [@sharir]), de modo que nadie quede en una calle de un solo sentido sin salida. Las escaleras se toman de la etiqueta highway=steps y la superficie, de surface; los tramos sin ese dato se suponen pavimentados. Los paraderos y estacionamientos que sí registra OpenStreetMap se usan como puntos de bajada posibles del taxi, y los estacionamientos, del auto; en la base de datos los paraderos se guardan solo por línea de combi (linea_parada). OpenStreetMap no registra las rutas de combi del sector, por lo que el equipo mapea en campo una o dos líneas reales, con sus paraderos y su frecuencia medida: en campo, la app Puntual Bitácora registra con el GPS los puntos de paso y los paraderos, y el servidor completa el recorrido con el camino vehicular más corto entre ellos y ubica cada paradero en el nodo más cercano del recorrido. La herramienta de mapeo está implementada y probada; mientras no haya líneas reales cargadas, la interfaz no ofrece la combi.`
  ),
  figura("mapa", 500, 596, "Red vial del sector de estudio, generada con un script en TypeScript a partir de OpenStreetMap: vías principales (negro), vías locales (gris), pasajes peatonales (punteado), la UPLA como destino y otras universidades cercanas."),
  f.subseccion("Población de estudio y datos"),
  P(
    `Los datos de viajes reales provienen de la bitácora de viajes de los integrantes, registrada en el teléfono con la app Puntual Bitácora (Flutter, funciona sin internet), que graba con GPS el recorrido de la casa a la universidad y lo divide en tramos a pie, de espera y en vehículo, y de una encuesta anónima en Google Forms a estudiantes de la UPLA. La encuesta pregunta la zona de origen, el horario, el medio de transporte, la hora de salida y la duración del viaje, las tardanzas y su causa, el lugar de bajada y los cruces percibidos como inseguros; su instrumento y el texto de consentimiento se entregan como documento aparte. Hubo dos versiones: la primera, de 11 preguntas, y la segunda, de 36, que separa combi, bus, colectivo y mototaxi; se analizan por separado. Las respuestas se resumen solo en totales con \`npm run encuesta\`. Para la simulación, el colectivo y el mototaxi se cuentan con el taxi, porque cada unidad lleva a pocas personas y suma un vehículo en la puerta, y la moto con el auto. Hasta contar con la encuesta, Puntual Campus usa una población simulada cuyos parámetros son supuestos declarados, no mediciones (${TAB("poblacion")}). El resumen ya calcula con la encuesta la mezcla de modos y los horarios, que reemplazarán a los supuestos; el número de estudiantes por horario se solicita a la universidad, y la ocupación y el tráfico de fondo siguen siendo supuestos.`
  ),
  tabla(
    "poblacion",
    "Supuestos de la población simulada (a reemplazar por la encuesta)",
    ["Parámetro", "Valor supuesto"],
    [
      ["Estudiantes que entran a las 7:00", "1500"],
      ["Mezcla de modos", "combi 45 %, taxi o colectivo 25 %, auto 10 %, a pie 20 %"],
      ["Ocupación por vehículo", "taxi 1,5; auto 1,2. La combi no agrega vehículos: sus unidades ya circulan en el tráfico de fondo"],
      ["Tráfico de fondo en hora punta", "70 % de la capacidad en vías principales; 40 % en locales"],
      ["Orígenes", "zonas de 250 m del sector de estudio, elegidas al azar a más de 0,5 km del destino; quien va a pie, de una zona a menos de 2 km"],
      ["Bajada en combi", "en el paradero de OpenStreetMap más cercano a pie al destino, mientras no haya líneas mapeadas"],
      ["Semilla del azar", "2026: cada ejecución genera la misma población"],
      ["Escenario escalonado", "un tercio a las 7:00, 7:15 y 7:30"],
    ],
    [1900, 3121]
  ),
  f.subseccion("Mapa de actores"),
  P(
    `La ${FIG("actores")} muestra lo que cada actor aporta y lo que recibe. El estudiante es el usuario directo; la universidad, la municipalidad y la Policía Nacional usan la capa colectiva, porque pueden evaluar horarios, cierres y cruces antes de actuar.`
  ),
  figura("actores", 500, 420, "Mapa de actores de Puntual: lo que cada actor aporta (negro) y lo que recibe (azul). La línea punteada indica fuentes de datos abiertos."),
  f.subseccion("Análisis de causas"),
  P(`La ${TAB("causas")} resume las causas del problema, sus efectos y cómo responde Puntual a cada una.`),
  tabla(
    "causas",
    "Causas, efectos y respuesta de Puntual",
    ["Causa", "Efecto", "Respuesta"],
    [
      ["Entradas concentradas a la misma hora", "Cuellos de botella y cruces saturados", "Campus compara horarios escalonados"],
      ["Tiempo de viaje variable (hora, lluvia)", "Tardanzas imprevistas", "Margen P80 y factores de hora y clima"],
      ["Desvíos y obras sin aviso", "Rutas habituales bloqueadas", "Calles cerradas y recálculo"],
      ["Bajada en la puerta como costumbre", "Colas frente al campus", "Punto óptimo de transbordo"],
      ["Cruces de avenidas con prisa", "Exposición de peatones", "Ruta segura e índice de exposición"],
    ],
    [1700, 1600, 1721]
  ),
  f.subseccion("Proceso actual y propuesto"),
  P(
    `Hoy cada estudiante decide solo y por costumbre. Con Puntual la decisión usa la red real, el clima y los cierres; cada viaje registrado ajusta el margen de puntualidad, y los datos agregados permiten a la universidad evaluar horarios escalonados (${FIG("proceso")}).`
  ),
  figura("proceso", 500, 440, "Proceso actual y proceso propuesto con Puntual, con el ciclo de calibración del margen."),
  f.subseccion("Recursos, sostenibilidad y gobierno de datos"),
  P(
    "Puntual no requiere licencias ni servidores en la nube: basta una laptop con Node.js, que es gratuito. Para sostenerse después del evento, cada dato tiene un responsable: el equipo mantiene la red y la revisa cada semestre; la municipalidad informa cierres y obras; la Policía Nacional o los reportes de los estudiantes marcan tramos riesgosos (evento_vial de tipo riesgo); y la dirección académica de la UPLA entrega los horarios de entrada por facultad. La adopción propuesta es un piloto con una facultad: se simula su horario actual frente a uno escalonado, se consulta a sus estudiantes y la universidad decide con esos resultados."
  ),
  f.subseccion("Ética, inclusión y privacidad"),
  P(`La ${TAB("etica")} resume los riesgos para las personas y las medidas que Puntual adopta.`),
  tabla(
    "etica",
    "Riesgos y medidas responsables",
    ["Aspecto", "Riesgo", "Medida en Puntual"],
    [
      ["Privacidad", "Revelar dónde vive un estudiante", "El recorrido GPS completo queda solo en el teléfono y en el archivo que el integrante exporta; puntual.db guarda la zona de 250 m (tabla zona) y los nodos de subida y bajada de cada tramo, nunca la casa ni el recorrido"],
      ["Datos personales", "Incumplir la Ley N.° 29733", "Finalidad informada, consentimiento, mínimo de datos y derecho de cancelación [@ley29733]: la consulta B1 borra al estudiante con sus clases y viajes en cascada"],
      ["Consentimiento", "Uso de datos sin permiso", "Encuesta y bitácora voluntarias, con consentimiento informado (instrumento de la encuesta) y alias"],
      ["Inclusión", "Rutas con escaleras o sin pavimentar", "Perfil accesible que usa los atributos escaleras y superficie de cada tramo"],
      ["Inclusión", "Equipos de gama baja o sin datos móviles", "Interfaz web servida desde la laptop por la red Wi-Fi local, sin internet"],
      ["Seguridad vial", "Enviar peatones por avenidas", "Ruta segura siempre disponible, con su costo en minutos"],
      ["Seguridad personal", "Salir de noche por pasajes solitarios", "Antes de las 6:00, el perfil seguro penaliza pasajes peatonales"],
      ["Efecto colectivo", "Que todos bajen en la misma esquina", "Campus asigna por grupos: cuando un tramo se satura, los grupos siguientes eligen otra ruta u otro punto de bajada"],
      ["Efecto no deseado", "Desplazar el tráfico a calles residenciales", "Campus mide también la saturación de las vías locales y la muestra en el mapa"],
      ["Equidad", "El escalonado perjudica a quien trabaja o tiene otros horarios", "Se presenta como opción a consultar (pregunta 11 de la encuesta), no como imposición"],
      ["Sesgo", "Calibrar con pocos viajes", "Factores declarados como supuestos; resultados preliminares"],
    ],
    [1000, 1500, 2521]
  )
);

// --- V. Modelo matemático -----------------------------------------------------------------
agregar(
  f.seccion("Modelo matemático"),
  f.subseccion("Variables y parámetros"),
  P(`La ${TAB("variables")} define las variables y la ${TAB("parametros")}, los parámetros por tipo de vía. Todos los valores numéricos son supuestos iniciales que se calibran con la bitácora y la encuesta.`, { despues: 40 }),
  tabla(
    "variables",
    "Variables del modelo",
    ["Símbolo", "Significado", "Unidad o valor"],
    [
      ["L_{e}, v_{e}", "Longitud y velocidad de referencia del tramo e", "m; m/min"],
      ["F_{h}", "Factor de hora punta (6:30–8:15, 12:30–14:00 y 17:30–19:30, lunes a sábado)", "1,6 vía principal; 1,25 local; 1,0 fuera de punta"],
      ["F_{c}", "Factor de lluvia (vehículo; a pie)", "1,00; 1,15; 1,30 según sin, ligera o intensa (a pie: 1,00; 1,05; 1,15)"],
      ["F_{m}", "Factor de modo", "1,25 combi (paradas); 1,0 taxi y auto"],
      ["r_{e}, λ", "Riesgo del tramo y peso de la seguridad según el perfil", "r ∈ {0, 1, 2}; λ: rápida 0, equilibrada 0,5, segura 1, accesible 0,5 (escaleras ×10, sin pavimentar ×1,5)"],
      ["q, B, H", "Margen, colchón y hora de entrada", "P80 o 1,15; 5 min; hh:mm"],
      ["f", "Frecuencia de una línea de combi", "min entre unidades"],
      ["C_{tr}", "Costo de transbordo en el punto de bajada p", "taxi 0,5 min (bajar); auto 3 min (estacionar); combi: caminar al paradero y esperar f/2"],
      ["x_{e}, κ_{e}", "Volumen y capacidad del tramo", "vehículos cada 15 min"],
      ["P_{k}, V_{k}", "Peatones y vehículos que pasan por el cruce k", "por franja de 15 min"],
    ],
    [850, 2300, 1871]
  ),
  tabla(
    "parametros",
    "Parámetros por tipo de vía",
    ["Tipo de vía", "v (km/h)", "κ (veh/15 min por sentido)", "Riesgo peatonal r"],
    [
      ["Troncal (trunk)", "40", "400", "1"],
      ["Primaria", "35", "350", "1"],
      ["Secundaria", "30", "250", "1"],
      ["Terciaria", "30", "200", "0 (1 si toca avenida)"],
      ["Residencial", "20", "100", "0 (1 si toca avenida)"],
      ["Servicio", "15", "60", "0"],
      ["Sin clasificar; calle de convivencia; trocha", "20; 10; 10", "100; 40; 30", "0 (1 si toca avenida); trocha 0"],
      ["Pasaje o escalera", "4,8 (a pie)", "—", "0; 1 antes de las 6:00"],
    ],
    [1300, 900, 1100, 1721]
  ),
  f.subseccion("Ecuaciones"),
  P("Cualquier tramo reportado como peligroso (evento_vial de tipo riesgo, con datos de la Policía o de los estudiantes) tiene r = 2. La velocidad se convierte a metros por minuto: v [m/min] = v [km/h] × 1000/60. Un tipo de vía que no figura en la tabla usa 20 km/h. El factor de hora solo se aplica a los vehículos. El tiempo, en minutos, y el costo de recorrer el tramo e son", { sinSangria: true }),
  f.ecuacion(1, [
    m.sub("t", "e"), m.r(" = "), m.frac([m.sub("L", "e")], [m.sub("v", "e")]), m.r("·"),
    m.sub("F", "h"), m.r("·"), m.sub("F", "c"), m.r("·"), m.sub("F", "m"),
  ]),
  f.ecuacion(2, [m.sub("c", "e"), m.r(" = "), m.sub("t", "e"), m.par([m.r("1 + λ "), m.sub("r", "e")])]),
  P(
    "El riesgo y λ solo se aplican a los tramos a pie, donde la persona está expuesta: la parte en vehículo se elige por su tiempo (1). Dijkstra busca el camino de menor costo. El punto óptimo de transbordo p* minimiza el costo total entre el origen o y el destino d; C_{veh} es el tiempo (1) del tramo en vehículo, C_{tr}, el costo de transbordo de la tabla de variables, y C_{pie}, el costo (2) de la caminata; el viaje directo hasta la puerta es un candidato más y gana en caso de empate. En combi, P son los paraderos de la línea, el tramo vehicular sigue el recorrido de la línea y el transbordo incluye caminar hasta el paradero y esperar f/2:",
    { sinSangria: true }
  ),
  f.ecuacion(3, [
    m.sup("p", "*"), m.r(" = arg "), m.sub("min", "p∈P"), m.r(" ["),
    m.sub("C", "veh"), m.r("(o, p) + "), m.sub("C", "tr"), m.r("(p) + "), m.sub("C", "pie"), m.r("(p, d)]"),
  ]),
  P("El margen de puntualidad es el percentil 80 de la razón entre el tiempo real y el estimado, con interpolación lineal [@hyndman]; con menos de 10 viajes se usa q = 1,15:", { sinSangria: true }),
  f.ecuacion(4, [m.r("q = "), m.sub("P", "80"), m.par([m.frac([m.sub("T", "real")], [m.sub("T", "est")])])]),
  P("Sea T(s) la suma de los tiempos (1), no de los costos, del camino elegido al salir en el minuto s. La hora de salida es la más tardía que llega a tiempo:", { sinSangria: true }),
  f.ecuacion(5, [m.sup("s", "*"), m.r(" = max { s : s + q·T(s) + B ≤ H }")]),
  P("El riesgo de una ruta R pondera cada tramo riesgoso por el tiempo que se pasa en él:", { sinSangria: true }),
  f.ecuacion(6, [m.r("Riesgo(R) = "), m.sumaSub([m.sub("t", "e"), m.r("·"), m.sub("r", "e")], "e∈R")]),
  P("En la capa Campus, el tiempo de cada tramo crece con su volumen, que suma el tráfico de fondo y el de los estudiantes, según la función BPR [@bpr]:", { sinSangria: true }),
  f.ecuacion(7, [
    m.sub("t", "e"), m.par([m.sub("x", "e")]), m.r(" = "), m.subsup("t", "e", "0"),
    m.r("[1 + 0,15 "), m.supDe([m.par([m.frac([m.sub("x", "e")], [m.sub("κ", "e")])])], "4"), m.r("]"),
  ]),
  P("Como medida de exposición se propone un índice propio: el producto de los peatones y los vehículos que pasan por el cruce k en la misma franja. No es una medida de riesgo absoluta; sirve para comparar escenarios:", { sinSangria: true }),
  f.ecuacion(8, [m.sub("E", "k"), m.r(" = "), m.sub("P", "k"), m.r("·"), m.sub("V", "k")]),
  P("La precisión se mide con el error absoluto medio (EAM) sobre n viajes de prueba:", { sinSangria: true }),
  f.ecuacion(9, [
    m.r("EAM = "), m.frac([m.r("1")], [m.r("n")]),
    m.suma([m.r("|"), m.sub("T", "real,i"), m.r(" − "), m.sub("T", "pred,i"), m.r("|")], "i=1", "n"),
  ]),
  f.subseccion("Restricciones"),
  V("Los costos son no negativos, condición para que Dijkstra sea correcto; en Puntual cada tramo tiene al menos 0,01 min."),
  V("El grafo vehicular respeta el sentido de las calles; el peatonal no. Una combi solo sigue el recorrido de su línea."),
  V("Un tramo cerrado no se puede usar en el grafo vehicular."),
  V("La búsqueda de la salida empieza 120 minutos antes de la entrada."),
  f.subseccion("Ejemplo resuelto a mano"),
  P(
    "Sea una entrada a las 7:00, un viaje en taxi de T = 30 min con los factores de la franja ya aplicados, sin historial (q = 1,15) y B = 5 min. Entonces q·T + B = 34,5 + 5 = 39,5 min y la salida es a las **6:20**. Con lluvia ligera, el factor de clima F_{c} = 1,15 (que coincide en valor con q, pero es otro parámetro) eleva el viaje a T = 34,5 min; q·T + B = 39,7 + 5 = 44,7 min y la salida es a las **6:15**."
  ),
  P(
    `En la capa Campus, sea una vía local de un sentido con t⁰ = 2 min, κ = 100 y un fondo del 40 %, es decir, 40 vehículos por franja (${TAB("poblacion")} y ${TAB("parametros")}). En el horario único recibe 60 vehículos de estudiantes en la franja de 7:00: x = 100 y t = 2 × (1 + 0,15 × 1⁴) = 2,30 min; en las franjas de 7:15 y 7:30 solo hay fondo: x = 40 y t = 2,008 min. En el escalonado cada franja recibe 20 vehículos: x = 60 y t = 2 × (1 + 0,15 × 0,6⁴) = 2,04 min. En la ventana de las tres franjas se pierden 100 × 0,30 + 2 × 40 × 0,008 = 30,6 minutos-vehículo con el horario único y 3 × 60 × 0,039 = 7,0 con el escalonado.`
  )
);

// --- VI. Diseño algorítmico ------------------------------------------------------------------
agregar(
  f.seccion("Diseño algorítmico"),
  f.subseccion("Entradas, procesos y salidas"),
  P(`La ${TAB("eps")} resume las entradas, los procesos y las salidas de cada capa.`, { despues: 40 }),
  tabla(
    "eps",
    "Entradas, procesos y salidas",
    ["", "Puntual Personal (implementado)", "Puntual Campus (implementado)"],
    [
      ["Entradas", "Zona de origen, destino, hora de entrada, modo, línea de combi, perfil, lluvia, cierres", "Red, líneas de combi, población (encuesta o simulada), horarios de entrada"],
      ["Proceso", "Dijkstra en dos grafos y por la línea, transbordo, P80, búsqueda de la salida", "Dijkstra inverso de varios orígenes, asignación incremental con BPR"],
      ["Salidas", "Hora de salida, ruta, punto de bajada, aviso con su causa", "Tramos saturados, cruces de mayor exposición, comparación de escenarios, puntos críticos"],
    ],
    [800, 2111, 2110]
  ),
  f.subseccion("Algoritmo de Dijkstra"),
  P(
    "Puntual implementa Dijkstra en TypeScript con un montículo binario propio. La variante admite varios orígenes, cada uno con un costo inicial; equivale a agregar un nodo virtual unido a todos ellos y es la clave de la capa Campus (Algoritmo 1)."
  ),
  f.codigo("**Algoritmo 1.** Dijkstra con varios orígenes (pseudocódigo)", [
    "funcion dijkstra(ady, origenes, peso, cerrados)",
    "    dist = copia(origenes)      // {nodo: costo inicial}",
    "    previo = {}",
    "    cola = monticulo(origenes)",
    "    mientras no vacia(cola)",
    "        [d, u] = extraer_minimo(cola)",
    "        si d > obtener(dist, u, INFINITO)",
    "            continuar           // entrada vieja",
    "        fin",
    "        para [v, e] en ady[u]",
    "            si tiene(cerrados, e)",
    "                continuar",
    "            fin",
    "            nuevo = d + peso[e]",
    "            si nuevo < obtener(dist, v, INFINITO)",
    "                dist[v] = nuevo",
    "                previo[v] = [u, e]",
    "                insertar(cola, nuevo, v)",
    "            fin",
    "        fin",
    "    fin",
    "    retornar [dist, previo]",
    "fin",
  ]),
  P("`obtener(dist, v, INFINITO)` devuelve infinito para un nodo que todavía no tiene costo."),
  f.subseccion("Hora de salida y punto de transbordo"),
  P(
    `La ${FIG("flujo")} resume el cálculo. La búsqueda recorre los minutos desde H hacia atrás hasta H − 120, y la primera salida que cumple (5) es la más tardía. Como los factores (1) y el riesgo de los pasajes cambian por franjas de 15 minutos, cada franja se calcula una sola vez y el resultado se guarda: una búsqueda peatonal desde el destino, que da el tiempo a pie desde todos los puntos de bajada a la vez porque caminar es simétrico, y una búsqueda vehicular desde el origen (o un recorrido de la línea de combi). En la ventana hay como máximo nueve franjas; la prueba en la red real lo comprueba. Si ninguna salida llega a tiempo o no existe ruta, Puntual lo informa. Al final repite el cálculo sin lluvia ni cierres para obtener la salida habitual; si la recomendada es 5 minutos o más temprana, muestra un aviso con la causa.`
  ),
  figura("flujo", 500, 800, "Diagrama de flujo del cálculo de la hora de salida, con resultados guardados por franja, caso sin solución y aviso."),
  f.subseccion("Puntual Campus"),
  P(
    "Esta capa está implementada en `campus.ts` y probada (casos C1 a C5). Todos los estudiantes van al mismo destino U, así que no hace falta un Dijkstra por estudiante. Sobre el grafo vehicular invertido se lanza una sola búsqueda cuyos orígenes son los puntos de bajada, cada uno con costo inicial C_{tr}(p) + C_{pie}(p, U); el resultado da, para cada nodo, el mejor costo hasta U y el punto de bajada que conviene. Los estudiantes que van a pie siguen el árbol de la búsqueda peatonal desde U. Los de combi viajan en unidades que circulan de todos modos con su frecuencia, ya incluidas en el tráfico de fondo, así que no agregan vehículos: solo agregan peatones desde su paradero de bajada. La congestión depende del sentido de circulación, así que cada sentido de un tramo lleva su propio volumen y su propio tiempo. La asignación se hace en K = 4 grupos: después de cada grupo se actualiza el tiempo de los tramos con (7), así que los grupos siguientes evitan lo ya saturado (Algoritmo 2). La asignación incremental aproxima el equilibrio de Wardrop [@wardrop], sin garantizarlo."
  ),
  f.codigo("**Algoritmo 2.** Asignación incremental de Puntual Campus", [
    "funcion simular_campus(red, poblacion, K)",
    "    volumen = fondo(red)                 // tráfico de fondo",
    "    [t_pie, arbol_pie] = dijkstra(peatonal, {U: 0}, ...)",
    "    para grupo en dividir(poblacion, K)",
    "        t = bpr(t0, volumen, capacidad)  // ec. (7)",
    "        origenes = {}",
    "        para p en puntos_de_bajada",
    "            origenes[p] = c_tr(p) + t_pie[p]",
    "        fin",
    "        [costo, sig] = dijkstra(invertida(red), origenes, t, cerrados)",
    "        para alumno en grupo",
    "            si alumno.modo == \"pie\"",
    "                sumar_peatones(arbol_pie, alumno.zona)",
    "            sino si alumno.modo == \"combi\"",
    "                sumar_peatones(arbol_pie, paradero_bajada(alumno))",
    "            sino",
    "                camino = seguir(sig, alumno.zona)",
    "                sumar_vehiculos(volumen, camino, alumno.modo)",
    "                sumar_peatones(arbol_pie, bajada(camino))",
    "            fin",
    "        fin",
    "    fin",
    "    retornar metricas(volumen, peatones)  // (7) y (8)",
    "fin",
  ]),
  P(
    "Los dos escenarios se simulan en la misma ventana de tres franjas (7:00, 7:15 y 7:30), cada una con su tráfico de fondo; en el horario único todos los estudiantes llegan en la primera franja y las otras dos solo tienen fondo. Se supone que cada estudiante ocupa la red en la franja de 15 minutos anterior a su entrada; un viaje más largo se solapa con la franja previa, y esa simplificación se declara. Se comparan los minutos-vehículo perdidos por congestión, Σ x·(t − t⁰) sobre todos los tramos, con Q5; los tramos saturados, con Q4; y la exposición total (8). Los resultados de cada escenario se guardan en `puntual.db`. Un cruce es un nodo donde se unen tres o más tramos peatonales."
  ),
  f.subseccion("Puntos críticos"),
  P(
    "La carga de un tramo es el número de estudiantes cuyo camino lo usa, y su saturación, el cociente x/κ del sentido más cargado. Un tramo es crítico por carga si muchas rutas pasan por él con demora alta (Q4), y por cierre si su bloqueo aumenta mucho el tiempo de viaje. Con los tiempos finales de la franja de 7:00 se traza la ruta de cada estudiante en taxi o auto y se toman los diez tramos más usados, uno por calle: si no, los diez serían cuadras seguidas de la misma avenida, y dos tramos que llevan exactamente a los mismos estudiantes cuentan como uno. Para cada candidato se repite la búsqueda inversa con el tramo cerrado y los tiempos ya congestionados fijos (una simplificación declarada) y se suman los minutos de más de todos los estudiantes. El ranking ordena por ese total, que equivale a ordenar por el aumento del tiempo medio; también se informa el aumento medio de quienes pasaban por el tramo y cuántos quedan sin ruta."
  ),
  f.subseccion("Organización del código"),
  P(
    "El programa se divide en módulos de TypeScript (archivos .ts) con una responsabilidad cada uno. Implementados: el núcleo en `src/nucleo` (`red`, `grafo`, `monticulo`, `dijkstra`, `costos`, `contexto`, `transbordo`, `salida`, `horas`, `poblacion` y `campus`, que incluye los puntos críticos) y el servidor en `src/servidor` (Alessandro Villogas); `prediccion`, el modelo de datos en `bd/` y `src/datos`, que guarda la red y los resultados de Campus en puntual.db y ejecuta Q4 y Q5, y la carga de la bitácora (`src/datos/bitacora.ts`, `npm run bitacora`) con los archivos que exporta la app móvil `bitacora_app` (Maricielo Cerrón); la interfaz web en `web/` y las pruebas en `pruebas/` (Jhonstyn Vega). Los algoritmos no dependen del servidor ni de la interfaz, así que se prueban por separado. Cada archivo indica en su encabezado su responsable y la ecuación que aplica."
  )
);

// --- VII. Modelo de datos ----------------------------------------------------------------------
const consultas = fs.readFileSync(path.join(RAIZ, "..", "bd", "consultas.sql"), "utf8").replace(/\r/g, "").trim().split("\n");
agregar(
  f.seccion("Modelo de datos"),
  f.subseccion("Requerimientos"),
  V("Representar la red: nodos, tramos con sentido, capacidad, riesgo, escaleras y superficie."),
  V("Representar las líneas de combi con su recorrido ordenado, sus paraderos (solo en linea_parada) y su frecuencia."),
  V("Guardar clases, viajes reales y sus estimaciones para aprender el margen, sin guardar direcciones."),
  V("Registrar cierres y tramos riesgosos con su intervalo de tiempo."),
  V("Guardar los escenarios simulados, sus franjas y los resultados por tramo y por cruce."),
  f.subseccion("Modelo lógico"),
  P(
    `La ${FIG("er")} muestra las 15 entidades y sus relaciones. Todas tienen clave primaria; \`linea_parada\`, \`escenario_franja\` y las tablas de resultados usan claves compuestas, de modo que cada franja del escenario escalonado se guarda por separado y cada tramo de un viaje grabado con GPS (\`viaje_tramo\`) se identifica por el viaje y su orden. Las claves foráneas impiden, por ejemplo, registrar un viaje de una clase inexistente, y las restricciones CHECK validan dominios como la lluvia, el perfil, el formato de las horas o que la llegada sea posterior a la salida, y un disparador impide que las fracciones de un escenario sumen más de 1. El esquema completo está en el Apéndice C.`
  ),
  figura("er", 510, 700, "Modelo entidad-relación de Puntual. Dos barras: uno y solo uno; barra y círculo: cero o uno; tridente: muchos. Entre nodo y tramo hay dos relaciones (origen y destino)."),
  f.subseccion("Implementación"),
  P(
    "La base de datos es SQLite [@sqlite], que se usa con el módulo `node:sqlite` incluido en Node.js [@nodejs]: el motor oficial viene dentro del entorno de ejecución, sin servidor de base de datos ni dependencias externas, y la base completa es un solo archivo, `puntual.db`. El esquema activa las claves foráneas con `PRAGMA foreign_keys = ON`, y los valores se pasan siempre como parámetros, nunca concatenados en el SQL, lo que evita la inyección SQL (Listado 1)."
  ),
  f.codigo("**Listado 1.** Uso de SQLite en src/datos/datos.ts (resumido): esquema, inserción con parámetros y consulta Q5", [
    "import { DatabaseSync } from \"node:sqlite\";",
    "const bd = new DatabaseSync(\"puntual.db\");",
    "bd.exec(leer(\"esquema.sql\"));",
    "const fila = bd.prepare(`INSERT INTO resultado_tramo",
    "  (escenario_id, franja, tramo_id, volumen,",
    "  saturacion, minutos, minutos_libre)",
    "  VALUES (?, ?, ?, ?, ?, ?, ?)`);",
    "fila.run(id, \"07:00\", t, volumen, sat, min, libre);",
    "const filas = bd.prepare(consultaSql(\"Q5\")).all();",
  ]),
  f.subseccion("Consultas"),
  P("El Listado 2 contiene las consultas que producen la información de la solución: las razones de un estudiante con las que prediccion.ts calcula su percentil 80 (Q1); la puntualidad en el conjunto de prueba, donde un viaje cuenta como a tiempo con Puntual si el estudiante, al salir a la hora recomendada H − (q·T_{est} + B), habría llegado antes de H (Q2); el efecto de la lluvia (Q3); los tramos saturados (Q4); la comparación de escenarios (Q5); los cierres activos (Q6); los paraderos de una línea (Q7); el tiempo promedio por tipo de tramo de los viajes grabados con GPS, a pie, esperando y en cada vehículo (Q8); el punto donde el estudiante bajó realmente frente al que recomendaba Puntual (Q9); y el borrado de los datos de un estudiante (B1).", { despues: 40 }),
  f.codigo("**Listado 2.** consultas.sql", consultas, { tam: 13 }),
  f.subseccion("Verificación del esquema"),
  P(
    `El esquema y las consultas se ejecutaron con \`node:sqlite\` (script \`bd/probar_sql.ts\`) sobre una base en memoria con datos de ejemplo cuyos resultados se calcularon antes a mano. Q1 devolvió las razones 1,100 y 1,175 (33/30 y 47/40); Q2, 100 %, 0 % y 50 %; Q5, 996 y 815 minutos-vehículo para el escenario único y el escalonado; Q8, con un viaje de cuatro tramos, 6,5 min y 450 m en promedio a pie, 3 min de espera y 17 min en combi; Q9, el nodo donde bajó y el que recomendaba Puntual; y B1 borró en cascada la clase, los dos viajes y sus cuatro tramos. Todos coinciden con lo esperado. La ${TAB("restricciones")} muestra que el motor rechaza las filas inválidas.`
  ),
  tabla(
    "restricciones",
    "Verificación de restricciones (datos de ejemplo)",
    ["Fila inválida", "Restricción", "Resultado"],
    [
      ["Clase de un estudiante inexistente", "FOREIGN KEY", "Rechazada"],
      ["Hora de entrada \"7am\"", "CHECK formato hh:mm", "Rechazada"],
      ["Llegada anterior a la salida", "CHECK llegada > salida", "Rechazada"],
      ["Estudiante en combi sin línea", "CHECK modo y línea", "Rechazada"],
      ["Perfil desconocido", "CHECK dominio", "Rechazada"],
      ["Resultado de una franja inexistente", "FOREIGN KEY compuesta", "Rechazada"],
      ["Hora de entrada \"29:59\"", "CHECK 00:00 a 23:59", "Rechazada"],
      ["Viaje en combi sin línea", "CHECK modo y línea", "Rechazada"],
      ["Cierre con fecha \"20/11/2026\"", "CHECK formato de fecha", "Rechazada"],
      ["Fracciones que suman más de 1", "Disparador", "Rechazada"],
      ["Paradero en la tabla lugar", "CHECK dominio", "Rechazada"],
      ["Tramo en vehículo sin tipo de vehículo", "CHECK tipo y vehículo", "Rechazada"],
    ],
    [2300, 1700, 1021]
  )
);

// --- VIII. Arquitectura ----------------------------------------------------------------------
agregar(
  f.seccion("Arquitectura e infraestructura"),
  P(
    `Puntual es una aplicación cliente-servidor que se ejecuta en una sola laptop con Windows (${FIG("arquitectura")}). Un servidor local escrito en TypeScript sobre Node.js 22, solo con el módulo \`node:http\`, carga la red, ejecuta los algoritmos del núcleo y expone una API HTTP local: \`GET /api/mapa\` entrega la red para dibujarla, \`POST /api/plan\` valida el pedido y devuelve la hora de salida, la ruta, el punto de bajada, el aviso y la comparación entre perfiles, y \`GET /api/campus\` simula los escenarios, los guarda en \`puntual.db\` con \`node:sqlite\` y devuelve la comparación (Q5), los tramos saturados (Q4), los cruces con más exposición y los puntos críticos. La interfaz es una aplicación web en TypeScript, construida con Vite, que dibuja el mapa en SVG y que el mismo servidor entrega. Se abre en el navegador de la laptop o, conectado a la misma red Wi-Fi, en el celular del estudiante, con la dirección que el servidor muestra al iniciar; ninguno de los dos necesita internet. Los viajes reales llegan desde la app Puntual Bitácora como archivos JSON que \`npm run bitacora\` revisa y guarda en \`puntual.db\`. La lluvia se elige en la interfaz; la carga del horario de la universidad está en desarrollo y lleva un asterisco en la figura.`
  ),
  figura("arquitectura", 500, 560, "Arquitectura e infraestructura de Puntual: componentes físicos (laptop, router Wi-Fi, celular y proyector), lógicos (Node.js, servidor, núcleo, interfaz web y base de datos) y servicios externos opcionales."),
  P(
    `La ${TAB("componentes")} lista los componentes. Una laptop de 8 GB basta para la red del sector (6645 nodos y 9668 tramos): medido con \`npm run medir\` en una laptop del equipo, leer y preparar la red toma unos 35 ms, tres búsquedas de Dijkstra sobre toda la red unos 9 ms, dos planes de salida completos unos 41 ms, y el proceso ocupa unos 79 MB de memoria. Para Campus, preparar la red y las 546 zonas toma unos 0,3 s, cada escenario de 1500 estudiantes entre 50 y 65 ms y los diez cierres de los puntos críticos unos 50 ms; la primera respuesta de \`/api/campus\`, que además escribe en la base, tarda menos de un segundo. Se guarda una copia de puntual.db en el repositorio de datos del equipo después de cada sesión de registro.`,
    { despues: 40 }
  ),
  tabla(
    "componentes",
    "Componentes de la solución",
    ["Componente", "Tipo", "Función"],
    [
      ["Laptop del equipo", "Físico", "Ejecuta el servidor y guarda los datos"],
      ["Proyector", "Físico", "Demostración ante el jurado"],
      ["Celular del estudiante", "Físico", "Abre la interfaz por la red Wi-Fi local (opcional)"],
      ["Router o punto de acceso Wi-Fi", "Físico", "Red local entre la laptop y el celular"],
      ["Node.js 22 LTS", "Lógico", "Ejecuta TypeScript; incluye SQLite (node:sqlite)"],
      ["Servidor Puntual", "Lógico", "API HTTP local (/api/mapa, /api/plan y /api/campus) que expone los cálculos y entrega la interfaz"],
      ["Núcleo Puntual", "Lógico", "Módulos .ts con los algoritmos"],
      ["Interfaz web", "Lógico", "Mapa SVG, formularios y resultados en el navegador"],
      ["puntual.db", "Datos", "Base de datos SQLite (15 tablas): red, resultados de Campus y viajes de la bitácora"],
      ["red.json y archivos de la bitácora (JSON); horario.csv (en desarrollo)", "Datos", "Entradas del programa (la población simulada se genera con semilla fija)"],
      ["Internet (Wi-Fi o datos móviles)", "Externo", "Acceso opcional al repositorio"],
      ["Repositorio Git", "Externo", "Código, commits por autor y README"],
      ["App Puntual Bitácora (Flutter, Android)", "Lógico", "Graba el recorrido con GPS (también con la pantalla apagada), detecta tramos a pie, de espera y en vehículo, y registra aprendizaje y líneas de combi sin internet; exporta un JSON"],
      ["Google Forms", "Externo", "Encuesta anónima con consentimiento"],
      ["OpenStreetMap", "Externo", "Fuente de red.json (descarga previa)"],
    ],
    [2000, 800, 2221]
  )
);

// --- IX. Pruebas y validación -------------------------------------------------------------------
agregar(
  f.seccion("Plan de pruebas y validación"),
  f.subseccion("Casos de prueba"),
  P(`Las pruebas se escriben en TypeScript con Vitest y se ejecutan con un solo comando, \`npm test\`: 101 pruebas en ocho archivos, todas correctas; la app de bitácora suma 7 pruebas con \`flutter test\`, con recorridos sintéticos, que comprueban la detección de tramos. La tabla registra el resultado de cada caso (${TAB("casos")}); los casos A2, A6, S1 e I1 usan la red real del sector.`, { despues: 40 }),
  tabla(
    "casos",
    "Casos de prueba",
    ["ID", "Caso", "Resultado esperado", "Obtenido"],
    [
      ["A1", "Grafo de 6 nodos resuelto a mano", "Misma ruta y costo", "Correcto"],
      ["A2", "100 pares aleatorios", "Mismo costo que la referencia", "Correcto"],
      ["A3", "Destino sin conexión", "Mensaje \"no hay ruta\"", "Correcto"],
      ["A4", "Centro congestionado", "Baja antes si el total es menor", "Correcto"],
      ["A5", "Sin congestión", "Mantiene el viaje directo", "Correcto"],
      ["A6", "Cerrar un tramo de la ruta", "No lo usa y no es más corta", "Correcto"],
      ["L1", "Combi con paraderos", "Solo baja en paraderos de su línea", "Correcto"],
      ["S1", "λ de 0 a 1", "Riesgo (6) no sube, tiempo no baja", "Correcto"],
      ["S2", "Perfil accesible", "Evita escaleras si hay alternativa", "Correcto"],
      ["P1", "Entrada 7:00, T = 30, sin historial", "Salida 6:20", "Correcto"],
      ["P2", "Igual con lluvia ligera", "Salida 6:15", "Correcto"],
      ["P3", "10 viajes más lentos", "q sube y la salida se adelanta", "Correcto"],
      ["P4", "Menos de 10 viajes", "q = 1,15", "Correcto"],
      ["C1", "Grafo en embudo", "El cuello tiene la mayor carga; cerrarlo deja a todos sin ruta; con una alternativa, parte del tránsito se desvía", "Correcto"],
      ["C2", "Volumen igual a la capacidad", "BPR da 1,15 × t⁰", "Correcto"],
      ["C3", "Conservación de la asignación", "Cada estudiante se asigna una vez (suma = N)", "Correcto"],
      ["C4", "Dijkstra inverso", "Igual a N búsquedas individuales", "Correcto"],
      ["C5", "Escenarios de H1 (población simulada)", "El escalonado pierde menos minutos y expone menos", "Correcto"],
      ["I1", "Plan por la API en la red real", "Salida antes de H; un cierre obliga a otra ruta; aviso con sus causas", "Correcto"],
      ["I2", "13 pedidos inválidos a la API", "Respuesta 400 con mensaje en español", "Correcto"],
      ["I3", "GET /api/campus", "Compara escenarios y marca la población como simulada", "Correcto"],
      ["D1", "Consultas con datos de ejemplo", "Valores calculados a mano", "Correcto (Sec. VII-E)"],
      ["D2", "Filas inválidas", "SQLite las rechaza", `Correcto (${TAB("restricciones")})`],
      ["D3", "Resultados de Campus en puntual.db", "Q5 da los mismos minutos perdidos que la simulación; Q4 ordena", "Correcto"],
      ["V1", "Archivo de la app con errores (sin consentimiento, hora o clase inválida, combi sin línea)", "Se rechaza antes de tocar la base, con la causa", "Correcto"],
      ["V2", "Cargar viajes en puntual.db", "Guarda minutos reales, estimados y básicos; cargar dos veces no duplica", "Correcto"],
      ["V3", "Línea de combi mapeada con la app", "Se traza en la red y permite cargar viajes en combi", "Correcto"],
      ["V4", "Métricas de la validación", "EAM, porcentaje e intervalo de Wilson iguales al cálculo a mano", "Correcto"],
      ["V5", "Viaje grabado con GPS (a pie, espera, colectivo, a pie)", "Guarda los tramos con sus nodos de subida y bajada, sin la casa; los tramos inválidos se rechazan y B1 los borra", "Correcto"],
      ["E1–E4", "Resumen de la encuesta, versiones 1 y 2 (CSV inventado)", "Solo cuenta a quienes aceptaron y están en alcance; totales iguales al cálculo a mano; sin porcentajes con menos de 5 respuestas", "Correcto"],
      ["U1", "Persona externa usa la interfaz", "Obtiene su salida sin ayuda", "[[pendiente]]"],
    ],
    [380, 1700, 1841, 1100]
  ),
  f.subseccion("Validación con datos reales"),
  P(
    "Los integrantes registran cada viaje real en la app Puntual Bitácora: tocan «Salgo ahora» al salir y «Llegué» al llegar; mientras tanto la app graba el recorrido con GPS cada 2 s y, al llegar, propone los tramos (a pie, espera y vehículo) según la velocidad, que el integrante confirma o corrige indicando el vehículo (combi, colectivo, taxi, auto o moto), la línea y dónde bajó; también anota lluvia e incidentes. Al importar el archivo con `npm run bitacora`, Puntual calcula para cada viaje su estimación y la del cálculo básico (distancia entre velocidad fija). La validación es temporal: el margen q se calibra con el 70 % de viajes más antiguos y se prueba con el 30 % más reciente; los factores de hora y clima no se ajustan con los viajes de prueba. Se reportan el EAM (9), el porcentaje de llegadas antes de la hora de entrada (Q2; objetivo: 80 % o más) y la mediana de minutos sobrantes, frente a dos referencias: el cálculo básico y lo que realmente ocurrió con la hora habitual de salida. Con menos de 10 viajes por persona se usa q = 1,15; como referencia también se calcula un q por modo con los viajes de los tres integrantes."
  ),
  P(
    "Con pocos viajes de prueba la incertidumbre es alta: con diez viajes, 8 a tiempo es compatible con una puntualidad real entre 49 % y 94 % (intervalo de Wilson al 95 %). Por eso los resultados se presentan como evidencia preliminar, con su intervalo. Para Campus se evalúa la hipótesis H1: en la misma ventana, el escenario escalonado pierde menos minutos-vehículo que el único (Q5). Hasta tener la encuesta, se evalúa con la población simulada."
  ),
  f.subseccion("Resultados"),
  P(`La ${TAB("resultados")} reúne las métricas de la validación.`, { despues: 40 }),
  tabla(
    "resultados",
    "Resultados de la validación",
    ["Métrica", "Puntual", "Cálculo básico", "Hora habitual"],
    [
      ["EAM (min)", "[[pendiente]]", "[[pendiente]]", "[[pendiente]]"],
      ["Llegadas a tiempo (%)", "[[pendiente]]", "[[pendiente]]", "[[pendiente]]"],
      ["Mediana de minutos sobrantes", "[[pendiente]]", "[[pendiente]]", "[[pendiente]]"],
      ["Viajes de prueba", "[[pendiente]]", "[[pendiente]]", "[[pendiente]]"],
    ],
    [1700, 1100, 1121, 1100]
  ),
  P(
    "**Evidencia preliminar.** El esquema y las consultas ya se verificaron con datos de ejemplo (Sec. VII). El Dijkstra en TypeScript se comparó con una implementación de referencia en Python (heapq) sobre la red real: desde tres orígenes alcanzó 5982 nodos y las distancias coincidieron en todos, con diferencia 0; además coincidió con Bellman-Ford en 100 pares de un grafo aleatorio de 300 nodos (A2). Como ejemplo de salida del modelo, que no es una medición: para un viaje en taxi del centro de Huancayo a la UPLA con entrada a las 7:00, sin historial y sin lluvia, Puntual recomienda salir a las 6:40 con un viaje estimado de 12,2 min; con lluvia intensa, a las 6:36."
  ),
  P(
    `**Resultado de Campus con la población simulada.** Los valores salen del modelo con los supuestos de la ${TAB("poblacion")}, no de mediciones. En la ventana de 7:00 a 7:30, con 1500 estudiantes, el horario único pierde 7571 minutos-vehículo por congestión y el escalonado 5083, un 33 % menos (Q5); la exposición total de los cruces baja de 9,70 a 7,75 millones, un 20 % menos. Con el horario único, la Av. Universitaria y la Av. Las Flores llegan a una saturación de 2,30 y 2,18 en la franja de 7:00; con el escalonado, ningún tramo pasa de 1,06. H1 se cumple con esta población; su confirmación con datos reales depende de la encuesta.`
  )
);

// --- X. Organización ---------------------------------------------------------------------------
agregar(
  f.seccion("Organización del trabajo"),
  f.subseccion("Roles y aportes"),
  P(`La ${TAB("roles")} asigna a cada integrante módulos propios de código y las competencias que sustenta en la defensa.`, { despues: 40 }),
  tabla(
    "roles",
    "Responsabilidades del equipo",
    ["Integrante", "Módulos y tareas", "Sustenta"],
    [
      ["Alessandro Villogas Gaspar (líder, U01025B)", "grafo, dijkstra, transbordo, salida, campus, criticos y servidor; integración", "CES01, CES03"],
      ["Maricielo Sarai Cerrón Villar (U03322B)", "datos (esquema, consultas, carga de la bitácora), prediccion y app Puntual Bitácora; actores y protección de datos", "CES02, CG05, CG04"],
      ["Jhonstyn Vega Muñoz (U01024A)", "modelo matemático (ecuaciones, ejemplo a mano, P80, BPR y métricas); interfaz (web y mapa SVG) y pruebas; encuesta y causas", "CE01, CES04"],
      ["Los tres", "Informe, bitácora de aprendizaje, presentación, defensa", "CG01, CG02, CG03, CES05"],
    ],
    [1500, 2521, 1000]
  ),
  f.subseccion("Plan de trabajo"),
  P(`La ${TAB("plan")} resume el plan de trabajo hasta la presentación.`, { despues: 40 }),
  tabla(
    "plan",
    "Plan de trabajo",
    ["Periodo", "Actividades", "Resultado"],
    [
      ["19–25 nov.", "Diseño, fuentes, aprendizaje de TypeScript, encuesta, inicio de la bitácora de viajes", "Diseño y datos iniciales"],
      ["26 nov.–2 dic.", "Grafos, Dijkstra, transbordo, hora de salida, base de datos, interfaz", "Puntual Personal"],
      ["3–5 dic.", "Campus, puntos críticos, pruebas, métricas con la bitácora y la encuesta", "Campus y validación"],
      ["6 dic.", "Informe final, README, declaraciones, ensayo de la defensa", "Entregables"],
      ["7 dic.", "Demostración y defensa individual", "Presentación"],
    ],
    [950, 2850, 1221]
  ),
  f.subseccion("Aprendizaje, bitácora y reflexión"),
  P(
    "Cada integrante registra en la bitácora (Apéndice B) qué necesitó aprender, la fuente que usó, qué hizo y cómo resolvió cada dificultad, y figura en los commits de su módulo, como autor o coautor, en el repositorio [[URL del repositorio pendiente]]. Al cierre, cada uno escribe qué aprendió, qué cambió en la solución por ese aprendizaje y qué mejoraría. [[Completar con la reflexión de cada integrante.]]"
  )
);

// --- XI. Recursos previos y declaración ------------------------------------------------------------
agregar(
  f.seccion("Recursos previos, herramientas e inteligencia artificial"),
  f.subseccion("Recursos previos al proyecto"),
  P(`Las bases piden declarar los componentes elaborados antes como recursos genéricos. La ${TAB("previos")} lista los que existían al iniciar Puntual, con su fecha.`, { despues: 40 }),
  tabla(
    "previos",
    "Recursos genéricos anteriores al proyecto",
    ["Recurso", "Fecha", "Descripción"],
    [
      ["Red vial del sector", "18 nov. 2026", "Dato abierto de OpenStreetMap descargado con la API Overpass y convertido a red.json; no contiene lógica de la solución"],
      ["Motor de láminas HTML", "Antes de nov. 2026", "Estructura de escenario y navegación de una presentación anterior del proyecto TARIKU; el diseño, el contenido y los mapas son de Puntual"],
    ],
    [1300, 1000, 2721]
  ),
  f.subseccion("Declaración de herramientas, datos e IA"),
  P(`La ${TAB("declaracion")} declara las herramientas, fuentes, bibliotecas, datos e inteligencia artificial utilizados.`, { despues: 40 }),
  tabla(
    "declaracion",
    "Declaración de recursos",
    ["Recurso", "Uso", "Licencia o verificación"],
    [
      ["Node.js 22 LTS [@nodejs] y TypeScript [@typescript]", "Entorno de ejecución y lenguaje del proyecto", "MIT y Apache 2.0"],
      ["SQLite 3.54.1 [@sqlite]", "Motor de base de datos incluido en Node.js (node:sqlite)", "Dominio público"],
      ["Vite y Vitest", "Construcción de la interfaz web y pruebas automatizadas", "MIT"],
      ["OpenStreetMap [@osm]", "Red vial del sector", "ODbL; atribución en el mapa y la interfaz"],
      ["Flutter y Dart, con geolocator, path_provider y share_plus", "App Puntual Bitácora (Android)", "BSD-3 y MIT"],
      ["Biblioteca docx (npm)", "Generar el informe y el documento de la encuesta", "MIT"],
      ["Fuentes Instrument Sans e IBM Plex Mono", "Láminas e interfaz web", "SIL Open Font License"],
      ["Google Forms y Apps Script", "Crear y aplicar la encuesta", "Servicio de Google; datos con consentimiento"],
      ["Claude (Anthropic), vía Claude Code", "Apoyo para generar código, láminas, la interfaz web y borradores de documentación", "Revisado, probado y defendido por el equipo"],
      ["Script de referencia en Python 3.13 (heapq)", "Solo para comparar resultados de Dijkstra", "No forma parte del producto"],
      ["API Overpass y script de conversión de OpenStreetMap", "Descarga y simplificación de la red", "No forma parte del producto"],
      ["Chrome sin interfaz", "Convertir las figuras SVG a imagen", "Herramienta de documentación"],
      ["Bitácora de viajes (app propia) y encuesta (Google Forms)", "Calibración y validación", "Datos propios, con consentimiento"],
    ],
    [1400, 2121, 1500]
  ),
  P("Se usó Claude (Anthropic), vía Claude Code, como herramienta de apoyo para generar código, láminas, la interfaz web y borradores de documentación. El problema, el diseño del modelo, las decisiones, los datos de campo y la verificación son del equipo; cada integrante revisó, probó y puede explicar su parte. No se entregaron a la inteligencia artificial datos de la encuesta ni de la bitácora.")
);

// --- XII. Limitaciones ---------------------------------------------------------------------------
agregar(
  f.seccion("Limitaciones"),
  N("Los factores de hora, lluvia y capacidad, y el tráfico de fondo, son supuestos hasta calibrarlos.", "limites"),
  N("Hasta tener la encuesta, la población de Campus es simulada; sus resultados comparan escenarios, no predicen el tráfico de un día.", "limites"),
  N("La bitácora tiene pocos viajes de tres personas; la validación es preliminar.", "limites"),
  N("El tiempo del viaje se evalúa con los factores de la franja de salida, y la asignación incremental no garantiza el equilibrio de Wardrop.", "limites"),
  N("Cada estudiante ocupa la red solo en la franja anterior a su entrada; se ignora el solape de viajes largos entre franjas.", "limites"),
  N("Los atributos de escaleras y superficie de OpenStreetMap están incompletos en Huancayo.", "limites"),
  N("Se cubre un sector de Huancayo; no hay tráfico en tiempo real.", "limites"),
  N("Los puntos críticos por cierre usan los tiempos ya congestionados fijos: no repiten la asignación con el tramo cerrado.", "limites"),
  N("La lluvia se indica a mano y la interfaz ofrece taxi, auto y a pie: el transporte público no está modelado.", "limites")
);

// --- Trabajo futuro ----------------------------------------------------------------------------------
agregar(
  f.subseccion("Trabajo futuro"),
  P(
    "El paso siguiente es mapear el transporte público de Huancayo: las líneas de combi, colectivo y bus, y las zonas de mototaxi. El esquema (linea, linea_parada), la validación de la app y el transbordo ya los admiten (casos L1 y V3); falta el trabajo de campo. La encuesta pregunta cómo reconocen los estudiantes la unidad que toman (número, empresa, letrero o color) y dónde suben y bajan, lo que indica qué líneas mapear primero. También quedan el pronóstico de lluvia automático y la carga del horario real de la universidad."
  )
);

// --- XIII. Conclusiones ---------------------------------------------------------------------------
agregar(
  f.seccion("Conclusiones"),
  P(
    "Puntual responde las cuatro dimensiones del reto: rutas eficientes con Dijkstra en dos grafos, puntos críticos por carga y por cierre, congestión y horarios mediante la hora de salida con un margen aprendido, y seguridad vial con la ruta segura y el índice de exposición peatonal. Puntual Personal ya funciona sobre la red real del sector: calcula la salida, la ruta y el punto de bajada, recalcula ante lluvia y cierres y avisa la causa cuando hay que salir antes. Su aporte diferencial es pasar de la decisión individual a la colectiva: el mismo algoritmo que recomienda a un estudiante cuándo salir permite a la universidad comparar, antes de decidir, un horario único con uno escalonado. Con la población simulada, Puntual Campus estima que escalonar reduce un 33 % los minutos-vehículo perdidos y un 20 % la exposición en los cruces, e identifica las calles cuyo cierre más afectaría la llegada. Las dos capas superan 101 pruebas automáticas. El Apéndice A relaciona cada competencia de la rúbrica con su evidencia. [[Completar con los resultados de la validación con la bitácora.]]"
  )
);

// --- Referencias (numeradas por orden de primera cita) ---
const CATALOGO = {
  correo: "G. Rojas Ferrer, “Unos 1632 accidentes cobran 165 vidas en Junín en los primeros siete meses del año,” *Diario Correo*, Huancayo, Perú, act. 23 oct. 2025. [En línea]. Disponible: https://diariocorreo.pe/edicion/huancayo/unos-1632-accidentes-cobran-165-vidas-en-junin-en-los-primeros-siete-meses-del-ano-noticia/. Accedido: 19 nov. 2026.",
  pmus: "Perú Construye, “Huancayo avanza en la construcción de su modelo de movilidad urbana sostenible con apoyo del MTC,” 14 may. 2026. [En línea]. Disponible: https://peruconstruye.net/2026/05/14/huancayo-construccion-movilidad-urbana-sostenible-mtc/. Accedido: 19 nov. 2026.",
  calmell: "F. Bonifacio Caso y A. C. Carrasco Bendezú, “Estudio de impacto vial y propuesta de mitigación en la Av. Calmell del Solar, debido a la apertura del Hospital Regional El Carmen y sede del Poder Judicial – Huancayo,” tesis de bachiller, Universidad Continental, Huancayo, Perú, 2019. [En línea]. Disponible: https://hdl.handle.net/20.500.12394/7477. Accedido: 19 nov. 2026.",
  dijkstra: "E. W. Dijkstra, “A note on two problems in connexion with graphs,” *Numerische Mathematik*, vol. 1, pp. 269–271, 1959.",
  cormen: "T. H. Cormen, C. E. Leiserson, R. L. Rivest y C. Stein, *Introduction to Algorithms*, 3.ª ed. Cambridge, MA, EE. UU.: MIT Press, 2009.",
  wardrop: "J. G. Wardrop, “Some theoretical aspects of road traffic research,” *Proc. Inst. Civil Engineers*, vol. 1, no. 3, pp. 325–378, 1952.",
  bpr: "Bureau of Public Roads, *Traffic Assignment Manual*. Washington, DC, EE. UU.: U.S. Department of Commerce, 1964.",
  braess: "D. Braess, “Über ein Paradoxon aus der Verkehrsplanung,” *Unternehmensforschung*, vol. 12, pp. 258–268, 1968.",
  roughgarden: "T. Roughgarden, *Selfish Routing and the Price of Anarchy*. Cambridge, MA, EE. UU.: MIT Press, 2005.",
  googlemaps: "Google, “Discover helpful features in Google Maps,” Ayuda de Google Maps, 2026. [En línea]. Disponible: https://support.google.com/maps/answer/6291839. Accedido: 19 nov. 2026.",
  independencia: "A. Condor Buitron y R. Taipe Paucar, “Mejoramiento del tránsito vehicular y nivel de servicio en la Av. Independencia - carretera central margen derecha, tramo Av. Evitamiento e intersección con Av. Coronel Parra, Junín - 2024,” tesis, Universidad Continental, Huancayo, Perú, 2025. [En línea]. Disponible: https://hdl.handle.net/20.500.12394/17698. Accedido: 19 nov. 2026.",
  aljassmi: "A. Al Jassmi y M. Ochieng, “Quantifying the benefits of peak spreading as a sustainable solution to addressing traffic congestion within the Al Ain private school zone in Abu Dhabi, United Arab Emirates,” en *Urban Transport XXI*, WIT Trans. Built Environ., vol. 146, pp. 39–51, 2015, doi: 10.2495/UT150041.",
  he2022: "D. He, Y. Liu, Q. Zhong y D. Z. W. Wang, “On the morning commute problem in a Y-shaped network with individual and household travelers,” *Transportation Science*, vol. 56, no. 4, pp. 848–876, 2022, doi: 10.1287/trsc.2021.1117.",
  osm: "OpenStreetMap contributors, “OpenStreetMap,” 2026. [En línea]. Disponible: https://www.openstreetmap.org. Datos bajo licencia ODbL. Accedido: 18 nov. 2026.",
  sharir: "M. Sharir, “A strong-connectivity algorithm and its applications in data flow analysis,” *Computers & Mathematics with Applications*, vol. 7, no. 1, pp. 67–72, 1981.",
  ley29733: "Congreso de la República del Perú, “Ley N.° 29733, Ley de Protección de Datos Personales,” *Diario Oficial El Peruano*, Lima, Perú, 3 jul. 2011.",
  hyndman: "R. J. Hyndman y Y. Fan, “Sample quantiles in statistical packages,” *The American Statistician*, vol. 50, no. 4, pp. 361–365, 1996.",
  sqlite: "D. R. Hipp et al., “SQLite,” versión 3.54.1, 2026. [En línea]. Disponible: https://sqlite.org. Accedido: 19 nov. 2026.",
  nodejs: "OpenJS Foundation, “Node.js v22 documentation: SQLite,” 2026. [En línea]. Disponible: https://nodejs.org/docs/latest-v22.x/api/sqlite.html. Accedido: 1 dic. 2026.",
  typescript: "Microsoft, “TypeScript documentation,” 2026. [En línea]. Disponible: https://www.typescriptlang.org/docs/. Accedido: 1 dic. 2026.",
};

// ================================================================================
// Apéndices (una columna)
// ================================================================================
const apendices = [];
const apendice = (...e) => e.flat().forEach((x) => apendices.push(x));

apendice(
  f.seccionSinNumero("Apéndice A. Matriz de la rúbrica y sus evidencias"),
  P(`La ${TAB("matriz")} relaciona cada competencia de la rúbrica del Track 1 con la evidencia que la sustenta y el integrante que la defiende. Se presenta también como diapositiva final.`, { sinSangria: true, despues: 60 }),
  tabla(
    "matriz",
    "Competencias del Track 1 (nivel N1) y evidencias de Puntual",
    ["Competencia", "Qué pide para Excelente", "Evidencia en Puntual", "Dónde", "Defiende"],
    [
      ["CG01 Aprendizaje independiente", "Plan, fuentes, registro de avances y reflexión aplicada", "Plan de trabajo, bitácora de aprendizaje, commits por módulo con coautores, reflexión final", "Sec. X, Apéndice B", "Los tres"],
      ["CG02 Investigación universitaria", "Problema delimitado, fuentes confiables, síntesis", "Formulación, pregunta, fuentes locales, encuesta", "Sec. I, II y IV-B; instrumento de la encuesta", "Los tres"],
      ["CG03 Comunicación integral", "Ideas ordenadas, vocabulario técnico, recursos visuales", "Informe, presentación, demostración, preparación de la defensa", "Todo, Apéndice D", "Los tres"],
      ["CG04 Ciudadanía y desarrollo", "Actores, inclusión, privacidad, riesgos y medidas", `Mapa de actores, zonas en lugar de direcciones, perfil accesible, ${TAB("etica")}`, "Sec. IV", "Jhonstyn"],
      ["CG05 Manejo de información", "Datos organizados, consultas, reportes y visualizaciones", "Bitácora con GPS, encuesta, Q1–Q9, mapas y gráficos SVG", "Sec. VII y IX", "Maricielo"],
      ["CE01 Matemática", "Variables, restricciones, fórmulas, verificación", "Ecuaciones (1)–(9), ejemplo resuelto a mano, métricas", "Sec. V", "Maricielo"],
      ["CES01 Desarrollo de software", "Entradas, procesos, salidas; código funcional y legible; pruebas", `Algoritmos 1–2, ${FIG("flujo")}, código en TypeScript con servidor e interfaz, ${TAB("casos")}`, "Sec. VI y IX", "Alessandro"],
      ["CES02 Datos y analítica", "Entidades, claves, implementación, consultas útiles", `Modelo E-R, esquema SQL, SQLite embebido, Q1–Q9, ${TAB("restricciones")}`, "Sec. VII, Apéndice C", "Maricielo"],
      ["CES03 Infraestructura", "Componentes físicos y lógicos y diagrama coherente", `${FIG("arquitectura")} y ${TAB("componentes")}`, "Sec. VIII", "Alessandro"],
      ["CES04 Gestión de TI", "Actores, procesos, análisis sistémico, alternativa", `${FIG("actores")}, ${FIG("proceso")}, ${TAB("causas")}, horario escalonado`, "Sec. IV", "Jhonstyn"],
      ["CES05 Innovación", "Problema, antecedentes, objetivos, diferenciación", "Paradoja individual-colectiva, Puntual Campus y resultado de H1 con población simulada", "Sec. I–III", "Los tres"],
    ],
    [1700, 2300, 3182, 1500, 1600]
  )
);

apendice(
  f.seccionSinNumero("Apéndice B. Plantillas de bitácora"),
  P(`**Bitácora de aprendizaje** (${TAB("bitacora")}). Una fila por bloque de trabajo y por integrante.`, { sinSangria: true, despues: 40 }),
  tabla(
    "bitacora",
    "Bitácora de aprendizaje (ejemplo de fila)",
    ["Fecha y hora", "Integrante", "Qué necesitaba aprender", "Fuente", "Qué hice", "Dificultad y solución"],
    [["[[dd/mm hh:mm]]", "[[nombre]]", "Cómo invertir un grafo dirigido", "Cormen [@cormen], documentación de TypeScript", "Función invertir() en grafo.ts", "[[completar]]"]],
    [1300, 1300, 1900, 1800, 1800, 2182]
  ),
  P(`**Bitácora de viajes** (${TAB("csv")}). La app Puntual Bitácora exporta un archivo JSON (formato puntual-bitacora, versión 2) con el alias, el centro de la zona de 250 m, las clases y los viajes. Los viajes grabados incluyen el recorrido GPS completo y sus tramos; el archivo solo sale del teléfono cuando el integrante lo comparte, y en puntual.db se guardan los tramos con sus nodos de subida y bajada, nunca la casa ni el recorrido. Al importarlo, el módulo datos calcula min_real, min_estimado y min_basico.`, { sinSangria: true, despues: 40 }),
  tabla(
    "csv",
    "Campos de cada viaje en la app de bitácora",
    ["Columna", "Ejemplo", "Descripción"],
    [
      ["fecha", "2026-11-20", "Día del viaje (AAAA-MM-DD)"],
      ["clase", "c1", "Clase a la que iba (define destino y hora de entrada); el alias va una vez por archivo"],
      ["salida", "06:22", "Hora real de salida (hh:mm)"],
      ["llegada", "06:58", "Hora real de llegada a la puerta del aula (hh:mm)"],
      ["modo", "combi", "pie, combi, taxi o auto"],
      ["linea", "[[nombre de la línea]]", "Línea de combi, si aplica"],
      ["lluvia", "ligera", "sin, ligera o intensa"],
      ["bajoEn", "Av. X con Jr. Y", "Dónde bajó del vehículo (opcional)"],
      ["incidentes", "obra en Av. Z", "Cierres o demoras observadas (opcional)"],
      ["recorrido", "[-12.06, -75.21, 34, 8]", "Puntos GPS: latitud, longitud, segundos desde la salida y precisión en metros (solo viajes grabados)"],
      ["tramos", "pie, espera, vehiculo", "Cada tramo con tipo, vehículo (combi, colectivo, taxi, auto o moto), línea, inicio y fin (hh:mm:ss), metros, puntos del recorrido donde empieza y termina, y lugar"],
    ],
    [1800, 2200, 6282]
  )
);

apendice(
  f.seccionSinNumero("Apéndice C. Esquema SQL"),
  P("Script ejecutado con `bd.exec(esquema)` de node:sqlite y verificado en SQLite 3.54.1 junto con las consultas del Listado 2 (`bd/probar_sql.ts`).", { sinSangria: true, despues: 40 }),
  f.codigo(
    "**Listado 3.** esquema.sql",
    fs.readFileSync(path.join(RAIZ, "..", "bd", "esquema.sql"), "utf8").replace(/\r/g, "").trimEnd().split("\n"),
    { tam: 15 }
  )
);

apendice(
  f.seccionSinNumero("Apéndice D. Preparación de la defensa individual"),
  P(`La ficha de defensa evalúa a cada estudiante en seis criterios, en cinco a siete minutos, con al menos cinco tipos de pregunta. Los seis criterios se aplican a cada integrante, no solo los de su rol: cada uno prepara respuestas sobre su propio módulo y sobre los temas comunes (Dijkstra, P80, BPR, la arquitectura y la protección de datos), con evidencia del repositorio y de la bitácora (${TAB("defensa")}).`, { sinSangria: true, despues: 40 }),
  tabla(
    "defensa",
    "Preguntas probables por integrante",
    ["Tipo de pregunta", "Alessandro (algoritmos)", "Maricielo (datos y predicción)", "Jhonstyn (interfaz y pruebas)"],
    [
      ["Contribución", "¿Qué módulos escribiste y qué decisiones tomaste?", "¿Qué tablas, consultas y funciones de datos.ts escribiste?", "¿Cómo construiste la interfaz web y las pruebas?"],
      ["Problema y datos", "¿De dónde sale la red vial y por qué el transporte público queda como trabajo futuro?", "¿Cuántos viajes y respuestas de encuesta hay y cómo se registraron?", "¿Qué datos ve el usuario y cuáles no?"],
      ["Técnica", "¿Por qué Dijkstra y no BFS? ¿Por qué basta un Dijkstra inverso?", "¿Por qué percentil 80 y no promedio? ¿Por qué la clave compuesta de resultado_tramo?", "¿Qué valida la prueba A6? ¿Cómo se genera el SVG?"],
      ["Infraestructura, seguridad y gestión", "¿Por qué basta una laptop? ¿Qué pasa sin internet?", "¿Cómo se protege y respalda puntual.db?", "¿Cómo se conecta el celular a la laptop y qué datos viajan?"],
      ["Riesgos, ética, innovación", "¿Cuánto cuesta la ruta segura?", "¿Por qué guardar la zona y no la dirección? ¿Qué exige la Ley 29733?", "¿Qué gana la universidad con Campus?"],
      ["Reflexión", "La dificultad registrada en tu bitácora", "La dificultad registrada en tu bitácora", "La dificultad registrada en tu bitácora"],
    ],
    [1700, 2860, 2860, 2862]
  )
);

// ================================================================================
// Ensamblado
// ================================================================================
const pie = f.piePagina("CodeJAM · Puntual · III Hackathon UPLA 2026");
const documento = new d.Document({
  creator: "Equipo CodeJAM",
  title: "Puntual: hora de salida, transbordo óptimo y simulación colectiva de llegadas",
  description: "Informe en formato IEEE del proyecto Puntual (Track 1)",
  styles: f.estilos(),
  numbering: f.numeracion(),
  sections: [
    { properties: f.propiedadesSeccion(1), footers: pie, children: encabezado },
    { properties: f.propiedadesSeccion(2, d.SectionType.CONTINUOUS), footers: pie, children: cuerpo },
    { properties: f.propiedadesSeccion(1, d.SectionType.NEXT_PAGE), footers: pie, children: apendices },
    { properties: f.propiedadesSeccion(2, d.SectionType.NEXT_PAGE), footers: pie, children: [f.seccionSinNumero("Referencias"), ...f.referencias(CATALOGO)] },
  ],
});

if (figurasPuestas !== ORDEN_FIGURAS.length) throw new Error("Faltan figuras por colocar");
if (tablasPuestas !== ORDEN_TABLAS.length) throw new Error("Faltan tablas por colocar");

d.Packer.toBuffer(documento).then((buffer) => {
  fs.writeFileSync(SALIDA, buffer);
  console.log(`Informe generado: ${SALIDA} (${buffer.length} bytes)`);
});
