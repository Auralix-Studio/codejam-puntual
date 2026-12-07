// Genera el informe de Puntual (CodeJAM) en Word, con normas APA 7 (trabajo de estudiante).
// Ejecutar desde la carpeta docs:
//   NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_informe.cjs
const fs = require("fs");
const path = require("path");
const f = require("./formato_apa.cjs");
const { d, T, FUENTE, TEXTO, m } = f;

const RAIZ = path.resolve(__dirname, "..");
const SALIDA = process.env.SALIDA_INFORME ?? path.join(RAIZ, "CodeJAM_Puntual_Informe_APA.docx");

// --- Referencias APA 7: cita en el texto (Autor, año) y entrada de la lista ----------------
// En el texto: [@clave] → (Autor, año); [@!clave] → Autor (año).
const CATALOGO = {
  correo: { cita: "Rojas Ferrer, 2025", ref: "Rojas Ferrer, G. (2025, 23 de octubre). Unos 1632 accidentes cobran 165 vidas en Junín en los primeros siete meses del año. *Diario Correo*. https://diariocorreo.pe/edicion/huancayo/unos-1632-accidentes-cobran-165-vidas-en-junin-en-los-primeros-siete-meses-del-ano-noticia/" },
  pmus: { cita: "Perú Construye, 2026", ref: "Perú Construye. (2026, 14 de mayo). *Huancayo avanza en la construcción de su modelo de movilidad urbana sostenible con apoyo del MTC*. https://peruconstruye.net/2026/05/14/huancayo-construccion-movilidad-urbana-sostenible-mtc/" },
  calmell: { cita: "Bonifacio Caso y Carrasco Bendezú, 2019", ref: "Bonifacio Caso, F., y Carrasco Bendezú, A. C. (2019). *Estudio de impacto vial y propuesta de mitigación en la Av. Calmell del Solar, debido a la apertura del Hospital Regional El Carmen y sede del Poder Judicial – Huancayo* [Tesis de bachiller, Universidad Continental]. Repositorio Institucional Continental. https://hdl.handle.net/20.500.12394/7477" },
  dijkstra: { cita: "Dijkstra, 1959", ref: "Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik, 1*, 269–271." },
  cormen: { cita: "Cormen et al., 2009", ref: "Cormen, T. H., Leiserson, C. E., Rivest, R. L., y Stein, C. (2009). *Introduction to algorithms* (3.ª ed.). MIT Press." },
  googlemaps: { cita: "Google, 2026", ref: "Google. (2026). *Discover helpful features in Google Maps*. Ayuda de Google Maps. Recuperado el 19 de noviembre de 2026, de https://support.google.com/maps/answer/6291839" },
  independencia: { cita: "Condor Buitron y Taipe Paucar, 2025", ref: "Condor Buitron, A., y Taipe Paucar, R. (2025). *Mejoramiento del tránsito vehicular y nivel de servicio en la Av. Independencia - carretera central margen derecha, tramo Av. Evitamiento e intersección con Av. Coronel Parra, Junín - 2024* [Tesis, Universidad Continental]. Repositorio Institucional Continental. https://hdl.handle.net/20.500.12394/17698" },
  osm: { cita: "OpenStreetMap contributors, 2026", ref: "OpenStreetMap contributors. (2026). *OpenStreetMap* [Base de datos, licencia ODbL]. Recuperado el 18 de noviembre de 2026, de https://www.openstreetmap.org" },
  sharir: { cita: "Sharir, 1981", ref: "Sharir, M. (1981). A strong-connectivity algorithm and its applications in data flow analysis. *Computers & Mathematics with Applications, 7*(1), 67–72." },
  ley29733: { cita: "Ley N.° 29733, 2011", ref: "Ley N.° 29733. Ley de Protección de Datos Personales. (2011, 3 de julio). *Diario Oficial El Peruano*." },
  hyndman: { cita: "Hyndman y Fan, 1996", ref: "Hyndman, R. J., y Fan, Y. (1996). Sample quantiles in statistical packages. *The American Statistician, 50*(4), 361–365." },
  sqlite: { cita: "Hipp, 2026", ref: "Hipp, D. R. (2026). *SQLite* (Versión 3.54.1) [Software]. https://sqlite.org" },
  nodejs: { cita: "OpenJS Foundation, 2026", ref: "OpenJS Foundation. (2026). *Node.js v22 documentation: SQLite*. Recuperado el 1 de diciembre de 2026, de https://nodejs.org/docs/latest-v22.x/api/sqlite.html" },
  openmeteo: { cita: "Open-Meteo, 2026", ref: "Open-Meteo. (2026). *Open-Meteo: free weather API* [Software y datos, licencia CC BY 4.0]. Recuperado el 6 de diciembre de 2026, de https://open-meteo.com" },
  typescript: { cita: "Microsoft, 2026", ref: "Microsoft. (2026). *TypeScript documentation*. Recuperado el 1 de diciembre de 2026, de https://www.typescriptlang.org/docs/" },
};
f.usarCatalogo(CATALOGO);
const C = d.AlignmentType.CENTER;
const P = (texto, op) => f.parrafo(texto, op);
const V = (texto) => f.vineta(texto);
const N = (texto, lista) => f.vineta(texto, { numerada: true, lista });

// --- Numeración de figuras y tablas por identificador ---------------------------
// El orden de estas listas es el orden de aparición; el texto las cita con FIG() y TAB().
const ORDEN_FIGURAS = ["mapa", "actores", "proceso", "flujo", "er", "arquitectura"];
const ORDEN_TABLAS = [
  "encuesta", "causas", "etica", "variables", "parametros", "eps", "consultas", "restricciones",
  "componentes", "casos", "resultados", "roles", "plan", "previos", "declaracion",
  "matriz", "bitacora", "csv",
];
const FIG = (id) => `Figura ${ORDEN_FIGURAS.indexOf(id) + 1}`;
const TAB = (id) => `Tabla ${ORDEN_TABLAS.indexOf(id) + 1}`;

let figurasPuestas = 0;
function figura(id, anchoCss, altoCss, titulo, nota) {
  if (ORDEN_FIGURAS[figurasPuestas++] !== id) throw new Error(`Figura fuera de orden: ${id}`);
  return f.figura(path.join(RAIZ, "figuras", `${id}.png`), anchoCss, altoCss, titulo, nota);
}
let tablasPuestas = 0;
function tabla(id, ...args) {
  if (ORDEN_TABLAS[tablasPuestas++] !== id) throw new Error(`Tabla fuera de orden: ${id}`);
  return f.tabla(...args);
}

// ================================================================================
// Encabezado (una columna)
// ================================================================================
const TITULO = "Puntual: hora de salida, transbordo óptimo y ruta segura para llegar a tiempo a la Ciudad Universitaria de la UPLA";
const C_ = (texto, op = {}) =>
  new d.Paragraph({
    alignment: C,
    spacing: { before: op.antes ?? 0, after: 0, line: f.DOBLE },
    children: [new d.TextRun({ text: texto, font: FUENTE, size: T.cuerpo, bold: op.negrita })],
  });

// ================================================================================
// Portada APA 7 (trabajo de estudiante): título en negrita, autores, institución, curso y fecha
// ================================================================================
const encabezado = [
  C_(TITULO, { negrita: true, antes: 2400 }),
  C_(""),
  C_("Alessandro Villogas Gaspar (U01025B), Maricielo Sarai Cerrón Villar (U03322B) y Jhonstyn Vega Muñoz (U01024A)"),
  C_("Escuela Profesional de Ingeniería de Sistemas y Computación, Universidad Peruana Los Andes"),
  C_("III Hackathon en Ingeniería de Sistemas y Computación 2026, Track 1: Soluciones algorítmicas"),
  C_("Equipo CodeJAM"),
  C_("7 de diciembre de 2026"),
];

// ================================================================================
// Cuerpo
// ================================================================================
const cuerpo = [];
const agregar = (...elementos) => elementos.flat().forEach((e) => cuerpo.push(e));

agregar(
  f.seccion("Resumen", { nuevaPagina: true }),
  P("Los estudiantes que viajan a la Ciudad Universitaria de la Universidad Peruana Los Andes (UPLA), en Huancayo, conocen su horario pero no saben a qué hora salir: el tiempo de viaje cambia con la hora punta, la lluvia y los desvíos. En una encuesta a 27 estudiantes, 26 llegaron tarde al menos una vez en dos semanas y el 64 % de quienes viajan en vehículo baja antes de la puerta y camina el resto. Este trabajo presenta Puntual, una solución algorítmica para el estudiante y para cualquier persona que viaje a la zona universitaria. Calcula la hora de salida más tardía que llega a tiempo, con un margen del percentil 80 que se aprende de los viajes de cada persona, la ruta y el punto óptimo para bajar del vehículo y continuar a pie, mediante el algoritmo de Dijkstra sobre un grafo vehicular dirigido y un grafo peatonal construidos con datos de OpenStreetMap. Los tiempos dependen de la hora punta y de la lluvia, que se toma del pronóstico de Open-Meteo, y el tramo a pie puede priorizar la seguridad o la accesibilidad. Puntual está implementado en TypeScript sobre Node.js, con un servidor publicado en Azure, una base de datos SQLite y una app Flutter para Android que ubica al usuario con el GPS; supera 108 pruebas automáticas del servidor y 4 de la app.", { sinSangria: true }),
  new d.Paragraph({
    indent: { firstLine: f.SANGRIA },
    spacing: { before: 0, after: 0, line: f.DOBLE },
    children: [
      new d.TextRun({ text: "Palabras clave: ", font: FUENTE, size: T.cuerpo, italics: true }),
      new d.TextRun({
        text: "algoritmo de Dijkstra, aplicación móvil, encuesta de movilidad, Huancayo, predicción de tiempos de viaje, seguridad vial",
        font: FUENTE,
        size: T.cuerpo,
      }),
    ],
  })
);

// --- I. Introducción -----------------------------------------------------------------
agregar(
  f.seccion(TITULO, { nuevaPagina: true }),
  P(
    "Huancayo concentra buena parte de los siniestros de tránsito de la región Junín. Entre enero y julio de 2025 se registraron 1632 accidentes de tránsito en la región, con 165 fallecidos y 1532 heridos, y el casco urbano de Huancayo concentró el 51 % de los casos, según el Consejo Regional de Seguridad Vial con datos de la Policía Nacional [@correo]. La ciudad formula su Plan de Movilidad Urbana Sostenible con apoyo del Ministerio de Transportes y Comunicaciones [@pmus], y estudios locales evalúan el impacto vial de nuevos equipamientos y el nivel de servicio de sus avenidas [@calmell]."
  ),
  P(
    "En ese contexto, un estudiante puede conocer su horario y aun así llegar tarde: el tiempo de viaje cambia con la franja horaria, la lluvia, los desvíos y el modo de transporte. Cerca de una zona congestionada, bajar del vehículo antes y caminar puede ser más rápido que llegar hasta la puerta, pero ese tramo a pie obliga a cruzar avenidas con prisa."
  ),
  P(
    "**Problema.** En los horarios de entrada a clases, los estudiantes que llegan a la zona universitaria de Huancayo no saben cuándo salir, dónde bajar ni por dónde caminar para llegar a tiempo y de forma segura."
  ),
  P(
    "**Pregunta.** ¿Puede un algoritmo de caminos mínimos con costos dependientes de la hora, el clima y el riesgo recomendar horas de salida que lleguen a tiempo en al menos el 80 % de los casos, con un tramo a pie que reduzca la exposición del peatón?"
  ),
  P("Las contribuciones de este trabajo son:"),
  N("dos grafos (vehicular dirigido y peatonal) construidos con la red vial real del sector de estudio, con el modelo de transbordo listo para incorporar las líneas de transporte público (combi, colectivo, bus y mototaxi) cuando se mapeen;", "contribuciones"),
  N("el punto óptimo de transbordo, que en cada franja horaria decide dónde bajar del vehículo con una búsqueda vehicular y una peatonal;", "contribuciones"),
  N("la hora de salida con un margen del percentil 80, aprendido de los viajes de cada estudiante;", "contribuciones"),
  N("una encuesta a 27 estudiantes que caracteriza el problema y orienta los parámetros del modelo;", "contribuciones"),
  N("una implementación en TypeScript con 108 pruebas automáticas, un servidor publicado en Azure, una base de datos SQLite y una app Flutter para Android con GPS, pronóstico de lluvia automático y tráfico estimado de hora punta.", "contribuciones")
);

// --- II. Antecedentes -----------------------------------------------------------------
agregar(
  f.seccion("Antecedentes"),
  f.subseccion("Caminos mínimos"),
  P(
    "El algoritmo de Dijkstra calcula los caminos de costo mínimo desde un origen en un grafo con pesos no negativos [@dijkstra]. Con una cola de prioridad implementada como montículo binario, su costo es O((V + E) log V) [@cormen]."
  ),
  f.subseccion("Aplicaciones de navegación"),
  P(
    "Google Maps permite planificar un viaje en auto o en transporte público indicando la hora de llegada [@googlemaps]. Sin embargo, estima el tiempo con datos agregados de todos sus usuarios: no aprenden el margen de puntualidad de una persona a partir de sus propios viajes, no evalúan bajar del vehículo en un punto intermedio y seguir a pie como alternativa al viaje hasta la puerta."
  ),
  f.subseccion("Estudios locales"),
  P(
    "En Huancayo se han evaluado el impacto vial en la Av. Calmell del Solar [@calmell] y el nivel de servicio en la Av. Independencia [@independencia], con aforos y microsimulación de tramos concretos. El primero evalúa el efecto de la apertura de un hospital y una sede judicial y propone medidas de mitigación; el segundo mide el nivel de servicio de un corredor y propone mejoras de tránsito. Ninguno ofrece al estudiante una recomendación de cuándo salir ni dónde bajar."
  ),
  f.subseccion("Diferenciación"),
  P(
    "Puntual combina tres elementos que no aparecen juntos en los antecedentes revisados: el cálculo hacia atrás desde la hora de entrada con un margen aprendido por persona, la elección del punto de transbordo entre la red vehicular y la red peatonal, y un tramo a pie que se elige por su riesgo, con la hora punta y la lluvia del pronóstico aplicadas solas."
  )
);

// --- III. Objetivos ---------------------------------------------------------------------
agregar(
  f.seccion("Objetivos"),
  P(
    "**Objetivo general.** Desarrollar un algoritmo funcional que recomiende rutas, puntos de transbordo y horas de salida seguras a los estudiantes de la UPLA y a cualquier persona que viaje a la zona universitaria."
  ),
  P("**Objetivos específicos.**", { sinSangria: true }),
  N("Modelar la red vial y peatonal del sector como dos grafos con datos de OpenStreetMap, preparados para agregar las líneas de transporte público.", "objetivos"),
  N("Implementar Dijkstra con costos que combinan tiempo, clima y riesgo vial.", "objetivos"),
  N("Calcular la hora de salida más tardía que llega a tiempo con un margen del percentil 80.", "objetivos"),
  N("Identificar los tramos críticos de la hora punta y los cruces que los estudiantes perciben como riesgosos.", "objetivos"),
  N("Entregar la solución en una app móvil que use la ubicación del usuario y el pronóstico de lluvia.", "objetivos"),
  N("Validar el algoritmo con casos de prueba, una implementación de referencia, viajes reales del equipo y una encuesta a estudiantes.", "objetivos")
);

// --- IV. Contexto -----------------------------------------------------------------------
agregar(
  f.seccion("Contexto, actores y ética"),
  f.subseccion("Área de estudio"),
  P(
    `El sector abarca unos 9,6 km de oeste a este por 8,0 km de norte a sur, entre el centro de Huancayo y la Ciudad Universitaria de la UPLA (${FIG("mapa")}). La red vial se descargó de OpenStreetMap [@osm] y se simplificó en 6645 nodos y 9668 tramos, cortando cada calle en sus intersecciones. Para ubicar a un usuario en el grafo vehicular solo se usan nodos de su componente fuertemente conexa más grande (algoritmo de Kosaraju-Sharir [@sharir]), de modo que nadie quede en una calle de un solo sentido sin salida. Las escaleras se toman de la etiqueta highway=steps y la superficie, de surface; los tramos sin ese dato se suponen pavimentados. Los paraderos y estacionamientos que sí registra OpenStreetMap se usan como puntos de bajada posibles del taxi, y los estacionamientos, del auto; en la base de datos los paraderos se guardan solo por línea de combi (linea_parada). OpenStreetMap no registra las rutas de combi del sector. La herramienta para mapearlas está implementada y probada: en campo, la app Puntual Bitácora registra con el GPS los puntos de paso y los paraderos, y el servidor completa el recorrido con el camino vehicular más corto entre ellos y ubica cada paradero en el nodo más cercano. El mapeo en campo de las líneas queda como trabajo futuro; mientras no haya líneas cargadas, la interfaz no ofrece la combi.`
  ),
  figura("mapa", 500, 596, "Red vial del sector de estudio", "Generada con un script en TypeScript a partir de OpenStreetMap: vías principales (negro), vías locales (gris), pasajes peatonales (punteado), la UPLA como destino y otras universidades cercanas. Datos de OpenStreetMap contributors (2026), licencia ODbL."),
  f.subseccion("Población de estudio y datos"),
  P(
    `Los datos de viajes reales provienen de la bitácora de viajes de los integrantes, registrada en el teléfono con la app Puntual Bitácora (Flutter, funciona sin internet), que graba con GPS el recorrido de la casa a la universidad y lo divide en tramos a pie, de espera y en vehículo, y de una encuesta anónima en Google Forms a estudiantes de la UPLA. La encuesta, de 36 preguntas, pregunta la zona de origen, el horario, el medio de transporte, la hora de salida y la duración del viaje, las tardanzas y su causa, el lugar de bajada y los cruces percibidos como inseguros; su instrumento y el texto de consentimiento se entregan como documento aparte. Las respuestas se resumen solo en totales con \`npm run encuesta\`, y solo se cuentan quienes aceptaron participar y tienen clases presenciales. La ${TAB("encuesta")} reúne los resultados. Con 27 respuestas, la muestra es pequeña y no probabilística: describe el problema, no a toda la población universitaria.`
  ),
  tabla(
    "encuesta",
    "Resultados de la encuesta a estudiantes (27 respuestas válidas)",
    ["Aspecto", "Resultado"],
    [
      ["Medio principal", "combi 41 %, colectivo 37 %, bus o coaster 11 %, a pie 7 %, taxi 4 %"],
      ["Primera hora de entrada", "7:45 (30 %), 7:00 (19 %), 8:15 (15 %)"],
      ["Duración del viaje", "mediana 40 min; percentil 80, 54 min; salida mediana a las 7:00"],
      ["Tardanzas", "26 de 27 (96 %) llegaron tarde al menos una vez en dos semanas; causa: tráfico 41 %, el vehículo no pasaba o venía lleno 30 %, salieron tarde 26 %, lluvia 4 %"],
      ["Anticipación al llegar", "56 % llega con 5 min o menos de anticipación, o tarde"],
      ["Lluvia", "74 % tarda 5 min o más cuando llueve"],
      ["Bajada", "64 % de quienes viajan en vehículo baja antes de la puerta; motivo principal: el vehículo no llega a la puerta"],
      ["Riesgo de atropello", "22 % lo siente con frecuencia; cruce más citado: Av. San Carlos con Av. Calmell del Solar (3 menciones)"],
      ["Uso de la app", "85 % la usaría (4 o 5 de 5); 56 % tiene internet móvil durante todo el viaje"],
    ],
    [1600, 3421]
  ),
  f.subseccion("Mapa de actores"),
  P(
    `La ${FIG("actores")} muestra lo que cada actor aporta y lo que recibe. El estudiante es el usuario directo; la municipalidad y la Policía Nacional aportan cierres y tramos riesgosos y reciben los cruces que los estudiantes señalan como peligrosos, y la universidad aporta los horarios de entrada.`
  ),
  figura("actores", 500, 420, "Mapa de actores de Puntual", "Lo que cada actor aporta (negro) y lo que recibe (azul). La línea punteada indica fuentes de datos abiertos."),
  f.subseccion("Análisis de causas"),
  P(`La ${TAB("causas")} resume las causas del problema, sus efectos y cómo responde Puntual a cada una.`),
  tabla(
    "causas",
    "Causas, efectos y respuesta de Puntual",
    ["Causa", "Efecto", "Respuesta"],
    [
      ["Salir por costumbre, con poco margen", "56 % llega con 5 min o menos, o tarde", "Hora de salida calculada hacia atrás desde la entrada"],
      ["Tiempo de viaje variable (hora, lluvia)", "96 % llegó tarde al menos una vez", "Margen P80; hora punta y pronóstico de lluvia automáticos"],
      ["Desvíos y obras sin aviso", "Rutas habituales bloqueadas", "Calles cerradas y recálculo"],
      ["El vehículo no llega a la puerta", "64 % baja antes y camina sin plan", "Punto óptimo de transbordo y ruta a pie"],
      ["Cruces de avenidas con prisa", "Exposición de peatones", "Ruta segura e índice de exposición"],
    ],
    [1700, 1600, 1721]
  ),
  f.subseccion("Proceso actual y propuesto"),
  P(
    `Hoy cada estudiante decide solo y por costumbre. Con Puntual la decisión usa la red real, el clima y los cierres; cada viaje registrado ajusta el margen de puntualidad (${FIG("proceso")}).`
  ),
  figura("proceso", 500, 440, "Proceso actual y proceso propuesto con Puntual", "Incluye el ciclo de calibración del margen de puntualidad."),
  f.subseccion("Recursos, sostenibilidad y gobierno de datos"),
  P(
    "Puntual no requiere licencias: el servidor corre en Azure Container Apps con el crédito de Azure for Students, o en una laptop con Node.js, y la app se instala como APK. Para sostenerse después del evento, cada dato tiene un responsable: el equipo mantiene la red y la revisa cada semestre; la municipalidad informa cierres y obras; la Policía Nacional o los reportes de los estudiantes marcan tramos riesgosos (evento_vial de tipo riesgo); y la dirección académica de la UPLA entrega los horarios de entrada por facultad. La adopción propuesta es un piloto con los estudiantes de una facultad: instalan la app, registran sus viajes con Puntual Bitácora y se mide si llegan a tiempo."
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
      ["Privacidad", "Rastrear la ubicación del usuario", "El GPS solo fija el origen en el teléfono; el servidor recibe las coordenadas del pedido, responde y no las guarda"],
      ["Inclusión", "Equipos sin datos móviles (44 % no los tiene en todo el viaje)", "La interfaz web también funciona desde la laptop por la red Wi-Fi local, sin internet"],
      ["Seguridad vial", "Enviar peatones por avenidas", "Ruta segura siempre disponible, con su costo en minutos"],
      ["Seguridad personal", "Salir de noche por pasajes solitarios", "Antes de las 6:00, el perfil seguro penaliza pasajes peatonales"],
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
    ],
    [850, 2300, 1871]
  ),
  tabla(
    "parametros",
    "Parámetros por tipo de vía",
    ["Tipo de vía", "v (km/h)", "Riesgo peatonal r"],
    [
      ["Troncal (trunk)", "40", "1"],
      ["Primaria", "35", "1"],
      ["Secundaria", "30", "1"],
      ["Terciaria", "30", "0 (1 si toca avenida)"],
      ["Residencial", "20", "0 (1 si toca avenida)"],
      ["Servicio", "15", "0"],
      ["Sin clasificar; calle de convivencia; trocha", "20; 10; 10", "0 (1 si toca avenida); trocha 0"],
      ["Pasaje o escalera", "4,8 (a pie)", "0; 1 antes de las 6:00"],
    ],
    [1900, 1100, 2021]
  ),
  f.subseccion("Ecuaciones"),
  P("Cualquier tramo reportado como peligroso (evento_vial de tipo riesgo, con datos de la Policía o de los estudiantes) tiene r = 2. La velocidad se convierte a metros por minuto: v [m/min] = v [km/h] × 1000/60. Un tipo de vía que no figura en la tabla usa 20 km/h. El factor de hora solo se aplica a los vehículos. La app elige F_{c} sola con el pronóstico de Open-Meteo para la hora de entrada [@openmeteo]: menos de 0,2 mm de lluvia en la hora, sin lluvia; hasta 2,5 mm, ligera; más, intensa. La persona puede cambiarlo. El tiempo, en minutos, y el costo de recorrer el tramo e son", { sinSangria: true }),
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
  P("La precisión se mide con el error absoluto medio (EAM) sobre n viajes de prueba:", { sinSangria: true }),
  f.ecuacion(7, [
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
  )
);

// --- VI. Diseño algorítmico ------------------------------------------------------------------
agregar(
  f.seccion("Diseño algorítmico"),
  f.subseccion("Entradas, procesos y salidas"),
  P(`La ${TAB("eps")} resume las entradas, los procesos y las salidas.`, { despues: 40 }),
  tabla(
    "eps",
    "Entradas, procesos y salidas",
    ["", "Puntual (implementado)"],
    [
      ["Entradas", "Origen (GPS, búsqueda de calle o toque en el mapa), destino, hora de entrada, modo, perfil, lluvia (pronóstico automático o elegida) y cierres"],
      ["Proceso", "Dijkstra en dos grafos, punto de transbordo, margen P80 y búsqueda de la salida por franjas"],
      ["Salidas", "Hora de salida con cuenta regresiva, ruta, punto de bajada, recorrido paso a paso, tráfico estimado y aviso con su causa"],
    ],
    [900, 4121]
  ),
  f.subseccion("Algoritmo de Dijkstra"),
  P(
    "Puntual implementa Dijkstra en TypeScript con un montículo binario propio. La variante admite varios orígenes, cada uno con un costo inicial; equivale a agregar un nodo virtual unido a todos ellos (Algoritmo 1)."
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
  figura("flujo", 500, 800, "Diagrama de flujo del cálculo de la hora de salida", "Con resultados guardados por franja, caso sin solución y aviso."),
  f.subseccion("Puntos críticos"),
  P(
    "Puntual identifica dos tipos de puntos críticos. Los primeros son los tramos de hora punta: el modelo multiplica por F_{h} el tiempo de las avenidas, y la app las pinta en el mapa según la hora de salida (verde, ámbar o rojo, rotulado como tráfico estimado, no medido). Los segundos son los cruces que los estudiantes perciben como riesgosos (pregunta 29 de la encuesta); el más citado es el de la Av. San Carlos con la Av. Calmell del Solar. Un cruce así puede registrarse como evento_vial de tipo riesgo, con r = 2, para que la ruta segura lo evite en el tramo a pie."
  ),
  f.subseccion("Organización del código"),
  P(
    "El programa se divide en módulos de TypeScript (archivos .ts) con una responsabilidad cada uno. Implementados: el núcleo en `src/nucleo` (`red`, `grafo`, `monticulo`, `dijkstra`, `costos`, `contexto`, `transbordo`, `salida`, `horas`) y el servidor en `src/servidor`, con el pronóstico de lluvia (`clima`) y el tráfico estimado (`trafico`) (Alessandro Villogas); `prediccion`, el modelo de datos en `bd/` y `src/datos`, que guarda la red y los viajes en puntual.db, y la carga de la bitácora (`src/datos/bitacora.ts`, `npm run bitacora`) con los archivos que exporta la app móvil `bitacora_app` (Maricielo Cerrón); la app Flutter `puntual_app`, la interfaz web en `web/` y las pruebas en `pruebas/` (Jhonstyn Vega). Los algoritmos no dependen del servidor ni de la interfaz, así que se prueban por separado. Cada archivo indica en su encabezado su responsable y la ecuación que aplica."
  )
);

// --- VII. Modelo de datos ----------------------------------------------------------------------
const sqlConsultas = fs.readFileSync(path.join(RAIZ, "..", "bd", "consultas.sql"), "utf8").replace(/\r/g, "");
// Extrae una consulta del archivo (el bloque que empieza con «-- Qn.»), sin sus comentarios.
const consulta = (id) => {
  const bloque = sqlConsultas.split(/\n\s*\n/).find((b) => b.startsWith("-- " + id + "."));
  if (!bloque) throw new Error("No está la consulta " + id);
  return bloque.split("\n").filter((l) => !l.startsWith("--"));
};
agregar(
  f.seccion("Modelo de datos"),
  f.subseccion("Requerimientos"),
  V("Representar la red: nodos, tramos con sentido, capacidad, riesgo, escaleras y superficie."),
  V("Representar las líneas de combi con su recorrido ordenado, sus paraderos (solo en linea_parada) y su frecuencia."),
  V("Guardar clases, viajes reales y sus estimaciones para aprender el margen, sin guardar direcciones."),
  V("Registrar cierres y tramos riesgosos con su intervalo de tiempo."),
  f.subseccion("Modelo lógico"),
  P(
    `La ${FIG("er")} muestra las 15 entidades y sus relaciones. Todas tienen clave primaria; \`linea_parada\` y \`viaje_tramo\` usan claves compuestas, de modo que cada tramo de un viaje grabado con GPS se identifica por el viaje y su orden. El esquema conserva además las tablas de escenarios de un análisis colectivo que no forma parte de esta entrega. Las claves foráneas impiden, por ejemplo, registrar un viaje de una clase inexistente, y las restricciones CHECK validan dominios como la lluvia, el perfil, el formato de las horas o que la llegada sea posterior a la salida. El esquema completo está en el repositorio, en \`bd/esquema.sql\`.`
  ),
  figura("er", 510, 700, "Modelo entidad-relación de Puntual", "Dos barras: uno y solo uno; barra y círculo: cero o uno; tridente: muchos. Entre nodo y tramo hay dos relaciones (origen y destino)."),
  f.subseccion("Implementación"),
  P(
    "La base de datos es SQLite [@sqlite], que se usa con el módulo `node:sqlite` incluido en Node.js [@nodejs]: el motor oficial viene dentro del entorno de ejecución, sin servidor de base de datos ni dependencias externas, y la base completa es un solo archivo, `puntual.db`. El esquema activa las claves foráneas con `PRAGMA foreign_keys = ON`, y los valores se pasan siempre como parámetros, nunca concatenados en el SQL, lo que evita la inyección SQL (Listado 1)."
  ),
  f.codigo("**Listado 1.** Uso de SQLite en src/datos/bitacora.ts (resumido): esquema, inserción con parámetros y consulta Q2", [
    "import { DatabaseSync } from \"node:sqlite\";",
    "const bd = new DatabaseSync(\"puntual.db\");",
    "bd.exec(leer(\"esquema.sql\"));",
    "const fila = bd.prepare(`INSERT INTO viaje",
    "  (clase_id, fecha, salida, llegada, modo, ...,",
    "  min_estimado, min_basico, min_real)",
    "  VALUES (?, ?, ?, ?, ?, ..., ?, ?, ?)`);",
    "fila.run(clase, \"2026-11-20\", \"06:22\", \"06:58\", ...);",
    "const filas = bd.prepare(consultaSql(\"Q2\")).all(param);",
  ]),
  f.subseccion("Consultas"),
  P("Las consultas están en `bd/consultas.sql` y producen la información de la solución (" + TAB("consultas") + "). En Q2, un viaje cuenta como a tiempo con Puntual si el estudiante, al salir a la hora recomendada H − (q·T_{est} + B), habría llegado antes de H. Las consultas Q4 y Q5 del archivo corresponden al análisis colectivo y no se usan en esta entrega. El Listado 2 muestra dos de ellas."),
  tabla(
    "consultas",
    "Consultas SQL de Puntual",
    ["ID", "Qué responde", "Quién la usa"],
    [
      ["Q1", "Razones tiempo real / estimado de un estudiante, en orden temporal", "prediccion.ts (percentil 80)"],
      ["Q2", "Porcentaje de llegadas a tiempo con Puntual, con el cálculo básico y con la hora habitual", "Validación"],
      ["Q3", "Tiempo real promedio según la lluvia", "Calibración del factor F_{c}"],
      ["Q6", "Calles cerradas en una fecha y hora", "Plan de salida"],
      ["Q7", "Paraderos de una línea en orden de recorrido", "Transbordo en combi (trabajo futuro)"],
      ["Q8", "Minutos y metros promedio por tipo de tramo (a pie, espera, vehículo)", "Bitácora con GPS"],
      ["Q9", "Dónde bajó el estudiante frente a dónde recomendaba Puntual", "Validación del transbordo"],
      ["B1", "Borra a un estudiante con sus clases y viajes (en cascada)", "Derecho de cancelación (Ley 29733)"],
    ],
    [500, 2900, 1621]
  ),
  f.codigo("**Listado 2.** Consultas Q1 y Q2 (bd/consultas.sql)", ["-- Q1", ...consulta("Q1"), "", "-- Q2", ...consulta("Q2")]),
  f.subseccion("Verificación del esquema"),
  P(
    `El esquema y las consultas se ejecutaron con \`node:sqlite\` (script \`bd/probar_sql.ts\`) sobre una base en memoria con datos de ejemplo cuyos resultados se calcularon antes a mano. Q1 devolvió las razones 1,100 y 1,175 (33/30 y 47/40); Q2, 100 %, 0 % y 50 %; Q8, con un viaje de cuatro tramos, 6,5 min y 450 m en promedio a pie, 3 min de espera y 17 min en combi; Q9, el nodo donde bajó y el que recomendaba Puntual; y B1 borró en cascada la clase, los dos viajes y sus cuatro tramos. Todos coinciden con lo esperado. La ${TAB("restricciones")} muestra que el motor rechaza las filas inválidas.`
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
      ["Hora de entrada \"29:59\"", "CHECK 00:00 a 23:59", "Rechazada"],
      ["Viaje en combi sin línea", "CHECK modo y línea", "Rechazada"],
      ["Cierre con fecha \"20/11/2026\"", "CHECK formato de fecha", "Rechazada"],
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
    `Puntual es una aplicación cliente-servidor (${FIG("arquitectura")}). El servidor, escrito en TypeScript sobre Node.js 22 solo con el módulo \`node:http\`, carga la red, ejecuta los algoritmos del núcleo y expone una API HTTP: \`GET /api/mapa\` entrega la red para dibujarla; \`POST /api/plan\` valida el pedido y devuelve la hora de salida, la ruta, el punto de bajada, el aviso y la comparación entre perfiles; \`GET /api/clima\` consulta el pronóstico de lluvia de Open-Meteo para la hora de entrada, y \`GET /api/trafico\`, el tráfico que estima el modelo a la hora de salida. El servidor se publica en Azure Container Apps como imagen Docker, con HTTPS en puntual.aurx.pro; la misma versión corre en una laptop con \`npm start\` para trabajar sin internet. El cliente principal es la app Flutter Puntual para Android: ubica al usuario con el GPS, busca calles por nombre, guarda la casa en el teléfono y muestra el mapa de OpenStreetMap con la ruta, la cuenta regresiva y el recorrido paso a paso. El servidor también entrega una interfaz web en TypeScript (Vite), útil desde la laptop. Los viajes reales llegan desde la app Puntual Bitácora como archivos JSON que \`npm run bitacora\` revisa y guarda en \`puntual.db\`. La carga del horario de la universidad está en desarrollo y lleva un asterisco en la figura.`
  ),
  figura("arquitectura", 500, 560, "Arquitectura e infraestructura de Puntual", "Componentes físicos (celular, laptop y proyector), lógicos (app Flutter, servidor en Azure, núcleo y base de datos) y servicios externos."),
  P(
    `La ${TAB("componentes")} lista los componentes. Una laptop de 8 GB basta para la red del sector (6645 nodos y 9668 tramos): medido con \`npm run medir\` en una laptop del equipo, leer y preparar la red toma unos 35 ms, tres búsquedas de Dijkstra sobre toda la red unos 9 ms, dos planes de salida completos unos 41 ms, y el proceso ocupa unos 79 MB de memoria. En Azure, el servidor corre con 0,5 vCPU y 1 GB de memoria. Se guarda una copia de puntual.db en el repositorio de datos del equipo después de cada sesión de registro.`,
    { despues: 40 }
  ),
  tabla(
    "componentes",
    "Componentes de la solución",
    ["Componente", "Tipo", "Función"],
    [
      ["Celular Android del usuario", "Físico", "Ejecuta la app Puntual; GPS e internet móvil"],
      ["Laptop del equipo", "Físico", "Desarrollo, servidor local sin internet y carga de la bitácora"],
      ["Proyector", "Físico", "Demostración ante el jurado"],
      ["Node.js 22 LTS", "Lógico", "Ejecuta TypeScript; incluye SQLite (node:sqlite)"],
      ["Azure Container Apps", "Externo", "Aloja el servidor (imagen Docker) con HTTPS en puntual.aurx.pro"],
      ["Servidor Puntual", "Lógico", "API HTTP (/api/mapa, /api/plan, /api/clima y /api/trafico) que expone los cálculos y entrega la interfaz web"],
      ["App Puntual (Flutter, Android)", "Lógico", "Interfaz principal: GPS, buscador de calles, mapa, hora de salida y recorrido"],
      ["Núcleo Puntual", "Lógico", "Módulos .ts con los algoritmos"],
      ["Interfaz web", "Lógico", "Mapa SVG y resultados en el navegador de la laptop"],
      ["puntual.db", "Datos", "Base de datos SQLite (15 tablas): red, clases y viajes de la bitácora"],
      ["red.json y archivos de la bitácora (JSON); horario.csv (en desarrollo)", "Datos", "Entradas del programa"],
      ["Internet (datos móviles o Wi-Fi)", "Externo", "Conecta la app con el servidor"],
      ["Open-Meteo", "Externo", "Pronóstico de lluvia por hora (gratuito, sin clave)"],
      ["Repositorio Git", "Externo", "Código, commits por módulo con coautores y README"],
      ["App Puntual Bitácora (Flutter, Android)", "Lógico", "Graba el recorrido con GPS (también con la pantalla apagada), detecta tramos a pie, de espera y en vehículo, y registra aprendizaje y líneas de combi sin internet; exporta un JSON"],
      ["Google Forms", "Externo", "Encuesta anónima con consentimiento"],
      ["OpenStreetMap", "Externo", "Fuente de red.json y teselas del mapa de la app"],
    ],
    [2000, 800, 2221]
  )
);

// --- IX. Pruebas y validación -------------------------------------------------------------------
agregar(
  f.seccion("Plan de pruebas y validación"),
  f.subseccion("Casos de prueba"),
  P(`Las pruebas se escriben en TypeScript con Vitest y se ejecutan con un solo comando, \`npm test\`: 108 pruebas en ocho archivos, todas correctas; la app de bitácora suma 7 pruebas con \`flutter test\`, con recorridos sintéticos, que comprueban la detección de tramos, y la app Puntual, 4. La tabla registra el resultado de cada caso (${TAB("casos")}); los casos A2, A6, S1 e I1 usan la red real del sector.`, { despues: 40 }),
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
      ["I1", "Plan por la API en la red real", "Salida antes de H; un cierre obliga a otra ruta; aviso con sus causas", "Correcto"],
      ["I2", "13 pedidos inválidos a la API", "Respuesta 400 con mensaje en español", "Correcto"],
      ["I3", "Pronóstico de lluvia (Open-Meteo)", "Clasifica sin, ligera e intensa; busca la próxima hora de entrada en hora de Lima", "Correcto"],
      ["I4", "Tráfico estimado", "En hora punta, avenidas × 1,6 y calles × 1,25; fuera de ella, flujo libre", "Correcto"],
      ["D1", "Consultas con datos de ejemplo", "Valores calculados a mano", "Correcto (ver Verificación del esquema)"],
      ["D2", "Filas inválidas", "SQLite las rechaza", `Correcto (${TAB("restricciones")})`],
      ["V1", "Archivo de la app con errores (sin consentimiento, hora o clase inválida, combi sin línea)", "Se rechaza antes de tocar la base, con la causa", "Correcto"],
      ["V2", "Cargar viajes en puntual.db", "Guarda minutos reales, estimados y básicos; cargar dos veces no duplica", "Correcto"],
      ["V3", "Línea de combi mapeada con la app", "Se traza en la red y permite cargar viajes en combi", "Correcto"],
      ["V4", "Métricas de la validación", "EAM, porcentaje e intervalo de Wilson iguales al cálculo a mano", "Correcto"],
      ["V5", "Viaje grabado con GPS (a pie, espera, colectivo, a pie)", "Guarda los tramos con sus nodos de subida y bajada, sin la casa; los tramos inválidos se rechazan y B1 los borra", "Correcto"],
      ["F1–F4", "App Puntual: pedido, lectura del plan, horas y buscador de calles", "Formato de la API; «av giral» encuentra Av. Giráldez", "Correcto"],
      ["E1–E4", "Resumen de la encuesta, versiones 1 y 2 (CSV inventado)", "Solo cuenta a quienes aceptaron y están en alcance; totales iguales al cálculo a mano; sin porcentajes con menos de 5 respuestas", "Correcto"],
      ["U1", "Persona externa usa la interfaz", "Obtiene su salida sin ayuda", "[[pendiente]]"],
    ],
    [380, 1700, 1841, 1100]
  ),
  f.subseccion("Validación con datos reales"),
  P(
    "Los integrantes registran cada viaje real en la app Puntual Bitácora: tocan «Salgo ahora» al salir y «Llegué» al llegar; mientras tanto la app graba el recorrido con GPS cada 2 s y, al llegar, propone los tramos (a pie, espera y vehículo) según la velocidad, que el integrante confirma o corrige indicando el vehículo (combi, colectivo, taxi, auto o moto), la línea y dónde bajó; también anota lluvia e incidentes. Al importar el archivo con `npm run bitacora`, Puntual calcula para cada viaje su estimación y la del cálculo básico (distancia entre velocidad fija). La validación es temporal: el margen q se calibra con el 70 % de viajes más antiguos y se prueba con el 30 % más reciente; los factores de hora y clima no se ajustan con los viajes de prueba. Se reportan el EAM (7), el porcentaje de llegadas antes de la hora de entrada (Q2; objetivo: 80 % o más) y la mediana de minutos sobrantes, frente a dos referencias: el cálculo básico y lo que realmente ocurrió con la hora habitual de salida. Con menos de 10 viajes por persona se usa q = 1,15; como referencia también se calcula un q por modo con los viajes de los tres integrantes."
  ),
  P(
    "Con pocos viajes de prueba la incertidumbre es alta: con diez viajes, 8 a tiempo es compatible con una puntualidad real entre 49 % y 94 % (intervalo de Wilson al 95 %). Por eso los resultados se presentan como evidencia preliminar, con su intervalo."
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
    "**Evidencia preliminar.** El esquema y las consultas ya se verificaron con datos de ejemplo (ver Modelo de datos). El Dijkstra en TypeScript se comparó con una implementación de referencia en Python (heapq) sobre la red real: desde tres orígenes alcanzó 5982 nodos y las distancias coincidieron en todos, con diferencia 0; además coincidió con Bellman-Ford en 100 pares de un grafo aleatorio de 300 nodos (A2). Como ejemplo de salida del modelo, que no es una medición: para un viaje en taxi del centro de Huancayo a la UPLA con entrada a las 7:00, sin historial y sin lluvia, Puntual recomienda salir a las 6:40 con un viaje estimado de 12,2 min; con lluvia intensa, a las 6:36."
  ),
  P(
    `**Lo que aporta la encuesta.** Las respuestas confirman los supuestos de partida: el tiempo de viaje varía (mediana de 40 min y percentil 80 de 54 min), la lluvia lo alarga (74 % tarda 5 min o más) y bajar antes de la puerta es la norma (64 %). Esa variabilidad es la razón para aprender el margen q de los viajes de cada persona en lugar de usar un valor fijo. También muestran el límite principal: el 89 % usa combi, colectivo o bus, que Puntual aún no modela (${TAB("encuesta")}).`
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
      ["Alessandro Villogas Gaspar (líder, U01025B)", "grafo, dijkstra, transbordo, salida y servidor (clima y tráfico estimado); despliegue en Azure; integración", "CES01, CES03"],
      ["Maricielo Sarai Cerrón Villar (U03322B)", "datos (esquema, consultas, carga de la bitácora), prediccion y app Puntual Bitácora; actores y protección de datos", "CES02, CG05, CG04"],
      ["Jhonstyn Vega Muñoz (U01024A)", "modelo matemático (ecuaciones, ejemplo a mano, P80 y métricas); interfaz (app Flutter Puntual y web) y pruebas; encuesta y causas", "CE01, CES04"],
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
      ["3–5 dic.", "Pruebas, métricas con la bitácora, resumen de la encuesta, app Flutter Puntual", "App y validación"],
      ["6 dic.", "Despliegue en Azure, pronóstico de lluvia, informe final, README, ensayo de la defensa", "Entregables"],
      ["7 dic.", "Demostración y defensa individual", "Presentación"],
    ],
    [950, 2850, 1221]
  ),
  f.subseccion("Aprendizaje, bitácora y reflexión"),
  P(
    "Cada integrante registra en la bitácora (Apéndice B) qué necesitó aprender, la fuente que usó, qué hizo y cómo resolvió cada dificultad, y figura en los commits de su módulo, como autor o coautor, en el repositorio https://github.com/Auralix-Studio/codejam-puntual. Al cierre, cada uno escribe qué aprendió, qué cambió en la solución por ese aprendizaje y qué mejoraría. [[Completar con la reflexión de cada integrante.]]"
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
      ["Flutter con flutter_map, latlong2, http, shared_preferences y geolocator", "App Puntual (Android)", "BSD-3 y MIT"],
      ["Open-Meteo [@openmeteo]", "Pronóstico de lluvia por hora", "CC BY 4.0; atribución en la app"],
      ["Azure Container Apps (Azure for Students) y GitHub Pages", "Publicar el servidor y las láminas", "Servicios en la nube; sin datos personales"],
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
  P("Se usó Claude (Anthropic), vía Claude Code, como herramienta de apoyo para generar código, láminas, la interfaz web y borradores de documentación. El problema, el diseño del modelo, las decisiones, los datos de campo y la verificación son del equipo; cada integrante revisó, probó y puede explicar su parte. Con autorización del equipo, la inteligencia artificial procesó el archivo de respuestas de la encuesta para obtener los totales y porcentajes que se reportan; no recibió los archivos de la bitácora.")
);

// --- XII. Limitaciones ---------------------------------------------------------------------------
agregar(
  f.seccion("Limitaciones"),
  N("Los factores de hora y lluvia y las velocidades por tipo de vía son supuestos hasta calibrarlos.", "limites"),
  N("La bitácora tiene pocos viajes de tres personas; la validación es preliminar.", "limites"),
  N("El tiempo del viaje se evalúa con los factores de la franja de salida.", "limites"),
  N("La encuesta tiene 27 respuestas y no es una muestra probabilística.", "limites"),
  N("Los atributos de escaleras y superficie de OpenStreetMap están incompletos en Huancayo.", "limites"),
  N("Se cubre un sector de Huancayo; el tráfico es estimado por el modelo, no medido en tiempo real.", "limites"),
  N("La app ofrece taxi, auto y a pie: el transporte público, que usa el 89 % de los encuestados, no está modelado.", "limites")
);

// --- Trabajo futuro ----------------------------------------------------------------------------------
agregar(
  f.subseccion("Trabajo futuro"),
  P(
    "El paso siguiente es mapear el transporte público de Huancayo: las líneas de combi, colectivo y bus, y las zonas de mototaxi. El esquema (linea, linea_parada), la validación de la app y el transbordo ya los admiten (casos L1 y V3); falta el trabajo de campo. La encuesta pregunta cómo reconocen los estudiantes la unidad que toman (número, empresa, letrero o color) y dónde suben y bajan, lo que indica qué líneas mapear primero. También quedan la carga del horario real de la universidad y el tráfico en tiempo real con un proveedor externo."
  )
);

// --- XIII. Conclusiones ---------------------------------------------------------------------------
agregar(
  f.seccion("Conclusiones"),
  P(
    "Puntual responde las cuatro dimensiones del reto: rutas eficientes con Dijkstra en dos grafos, puntos críticos en los tramos de hora punta y en los cruces que señalan los estudiantes, congestión y horarios mediante la hora de salida con un margen aprendido, y seguridad vial con la ruta segura para el tramo a pie. Funciona sobre la red real del sector y se usa desde una app Android conectada a un servidor publicado: parte de la ubicación del usuario, toma la lluvia del pronóstico, calcula la salida, la ruta y el punto de bajada, y avisa la causa cuando hay que salir antes. La encuesta muestra que el problema es real (26 de 27 estudiantes llegaron tarde al menos una vez en dos semanas) y que el 85 % usaría una app así, y señala el siguiente paso: incorporar el transporte público, que usa el 89 %. La solución supera 108 pruebas automáticas del servidor y 4 de la app. El Apéndice A relaciona cada competencia de la rúbrica con su evidencia. [[Completar con los resultados de la validación con la bitácora.]]"
  )
);

// ================================================================================
// Apéndices (una columna)
// ================================================================================
const apendices = [];
const apendice = (...e) => e.flat().forEach((x) => apendices.push(x));

apendice(
  f.seccionSinNumero("Apéndice A", { nuevaPagina: true }),
  f.seccionSinNumero("Matriz de la rúbrica y sus evidencias"),
  P(`La ${TAB("matriz")} relaciona cada competencia de la rúbrica del Track 1 con la evidencia que la sustenta y el integrante que la defiende. Se presenta también como diapositiva final.`, { sinSangria: true, despues: 60 }),
  tabla(
    "matriz",
    "Competencias del Track 1 (nivel N1) y evidencias de Puntual",
    ["Competencia", "Qué pide para Excelente", "Evidencia en Puntual", "Dónde", "Defiende"],
    [
      ["CG01 Aprendizaje independiente", "Plan, fuentes, registro de avances y reflexión aplicada", "Plan de trabajo, bitácora de aprendizaje, commits por módulo con coautores, reflexión final", "Organización del trabajo; Apéndice B", "Los tres"],
      ["CG02 Investigación universitaria", "Problema delimitado, fuentes confiables, síntesis", "Formulación, pregunta, fuentes locales, encuesta", "Introducción, Antecedentes, Población de estudio y datos; instrumento de la encuesta", "Los tres"],
      ["CG03 Comunicación integral", "Ideas ordenadas, vocabulario técnico, recursos visuales", "Informe, presentación, demostración y defensa", "Todo el informe; presentación", "Los tres"],
      ["CG04 Ciudadanía y desarrollo", "Actores, inclusión, privacidad, riesgos y medidas", `Mapa de actores, zonas en lugar de direcciones, perfil accesible, ${TAB("etica")}`, "Contexto, actores y ética", "Maricielo"],
      ["CG05 Manejo de información", "Datos organizados, consultas, reportes y visualizaciones", "Bitácora con GPS, encuesta con 27 respuestas, Q1–Q3 y Q6–Q9, mapas", "Modelo de datos; Plan de pruebas", "Maricielo"],
      ["CE01 Matemática", "Variables, restricciones, fórmulas, verificación", "Ecuaciones (1)–(7), ejemplo resuelto a mano, métricas", "Modelo matemático", "Jhonstyn"],
      ["CES01 Desarrollo de software", "Entradas, procesos, salidas; código funcional y legible; pruebas", `Algoritmo 1, ${FIG("flujo")}, servidor en TypeScript, app Flutter, ${TAB("casos")}`, "Diseño algorítmico; Plan de pruebas", "Alessandro"],
      ["CES02 Datos y analítica", "Entidades, claves, implementación, consultas útiles", `Modelo E-R, esquema SQL, SQLite embebido, consultas, ${TAB("restricciones")}`, "Modelo de datos; bd/esquema.sql", "Maricielo"],
      ["CES03 Infraestructura", "Componentes físicos y lógicos y diagrama coherente", `${FIG("arquitectura")} y ${TAB("componentes")}`, "Arquitectura e infraestructura", "Alessandro"],
      ["CES04 Gestión de TI", "Actores, procesos, análisis sistémico, alternativa", `${FIG("actores")}, ${FIG("proceso")}, ${TAB("causas")}, ${TAB("encuesta")}`, "Contexto, actores y ética", "Jhonstyn"],
      ["CES05 Innovación", "Problema, antecedentes, objetivos, diferenciación", "Margen aprendido por persona, punto de transbordo, lluvia y hora punta automáticos, app publicada", "Introducción, Antecedentes, Objetivos", "Los tres"],
    ],
    [1700, 2300, 3182, 1500, 1600]
  )
);

apendice(
  f.seccionSinNumero("Apéndice B", { nuevaPagina: true }),
  f.seccionSinNumero("Plantillas de bitácora"),
  P(`**Bitácora de aprendizaje** (${TAB("bitacora")}). Una fila por bloque de trabajo y por integrante.`, { sinSangria: true, despues: 40 }),
  tabla(
    "bitacora",
    "Bitácora de aprendizaje (ejemplo de fila)",
    ["Fecha y hora", "Integrante", "Qué necesitaba aprender", "Fuente", "Qué hice", "Dificultad y solución"],
    [["[[dd/mm hh:mm]]", "[[nombre]]", "Cómo invertir un grafo dirigido", "[@!cormen]; documentación de TypeScript [@typescript]", "Función invertir() en grafo.ts", "[[completar]]"]],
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

// ================================================================================
// Ensamblado
// ================================================================================
const documento = new d.Document({
  creator: "Equipo CodeJAM",
  title: TITULO,
  description: "Informe en formato APA 7 del proyecto Puntual (Track 1)",
  styles: f.estilos(),
  numbering: f.numeracion(),
  sections: [
    {
      properties: f.propiedadesSeccion(1),
      headers: f.encabezadoPagina(),
      children: [...encabezado, ...cuerpo, f.seccion("Referencias", { nuevaPagina: true }), ...f.referencias(), ...apendices],
    },
  ],
});

if (figurasPuestas !== ORDEN_FIGURAS.length) throw new Error("Faltan figuras por colocar");
if (tablasPuestas !== ORDEN_TABLAS.length) throw new Error("Faltan tablas por colocar");

d.Packer.toBuffer(documento).then((buffer) => {
  fs.writeFileSync(SALIDA, buffer);
  console.log(`Informe generado: ${SALIDA} (${buffer.length} bytes)`);
});
