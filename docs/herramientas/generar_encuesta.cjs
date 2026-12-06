// Genera el instrumento de la encuesta a estudiantes (documento aparte del informe).
// Ejecutar desde la carpeta docs:
//   NODE_PATH="$APPDATA/npm/node_modules" node herramientas/generar_encuesta.cjs
const fs = require("fs");
const path = require("path");
const f = require("./formato_ieee.cjs");
const { d, T, FUENTE } = f;

const SALIDA = path.resolve(__dirname, "..", "CodeJAM_Puntual_Encuesta.docx");
const P = (texto, op = {}) => f.parrafo(texto, { sinSangria: true, despues: 80, ...op });
const N = (texto) => f.vineta(texto, { numerada: true, lista: "numeros" });

const contenido = [
  new d.Paragraph({
    alignment: d.AlignmentType.CENTER,
    spacing: { after: 120 },
    children: [new d.TextRun({ text: "Encuesta a estudiantes: cómo llegas a la Ciudad Universitaria", font: FUENTE, size: 32 })],
  }),
  new d.Paragraph({
    alignment: d.AlignmentType.CENTER,
    spacing: { after: 240 },
    children: [new d.TextRun({ text: "Proyecto Puntual · Equipo CodeJAM · Universidad Peruana Los Andes", font: FUENTE, size: T.cuerpo, italics: true })],
  }),
  P("**Finalidad.** Conocer cómo y a qué hora llegan los estudiantes a la Ciudad Universitaria de la UPLA para calibrar el cálculo de la hora de salida y la simulación de llegadas del proyecto Puntual."),
  P("**Aplicación.** Formulario de Google Forms, anónimo, voluntario y sin inicio de sesión, aplicado del [[fecha de inicio]] al [[fecha de cierre]], con [[número]] respuestas válidas. No se pregunta nombre, código de estudiante, DNI, correo, teléfono ni dirección."),
  P("**Versiones.** Esta es la versión 2 del instrumento (36 preguntas), aplicada en un formulario nuevo. La versión 1 (11 preguntas, desde el 2 de diciembre de 2026) no distinguía mototaxi, combi y bus, ni preguntaba la causa de la tardanza; sus respuestas se conservan y se analizan aparte, sin mezclarlas con las de la versión 2."),
  P("**Texto de consentimiento.** «Encuesta del proyecto académico Puntual, del equipo CodeJAM de la Escuela Profesional de Ingeniería de Sistemas y Computación de la UPLA. Finalidad: conocer cómo y a qué hora llegan los estudiantes a la Ciudad Universitaria para calibrar un modelo de rutas y horarios. Es voluntaria y anónima: no pedimos nombre, código, DNI, correo, teléfono ni dirección; no escribas datos que te identifiquen en las respuestas abiertas. Toma unos 7 minutos. Las respuestas se guardan en Google Forms y Hojas de cálculo en servidores de Google fuera del Perú; solo las ven los 3 integrantes del equipo; se publican únicamente totales de grupos de 5 o más personas y se eliminan a más tardar el 31 de marzo de 2027. Puedes dejar de responder en cualquier momento antes de enviar. Para solicitar la eliminación de tu respuesta luego de enviarla, escribe una palabra clave al final y envíanosla por correo. Responsable: Jhonstyn Vega Muñoz, u01024a@ms.upla.edu.pe. Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento.»"),
  P("**Preguntas**", { despues: 40 }),
  N("¿Aceptas participar y que tus respuestas anónimas se usen solo para este proyecto?"),
  N("¿Qué edad tienes?"),
  N("¿Tienes clases presenciales en la Ciudad Universitaria de la UPLA este semestre?"),
  N("¿En qué facultad estudias?"),
  N("¿En qué año de estudios estás?"),
  N("Género. Solo se usa para analizar la percepción de seguridad."),
  N("¿En qué distrito empieza tu viaje?"),
  N("Referencia cercana: barrio, mercado, parque o colegio."),
  N("¿Cuántos días a la semana vas a la Ciudad Universitaria?"),
  N("¿A qué hora empieza tu primera clase el día que entras más temprano?"),
  N("¿Tu hora de entrada cambia según el día?"),
  N("¿Qué medios usas en ese viaje?"),
  N("¿Cuál es tu medio principal?"),
  N("¿Cómo reconoces la unidad que tomas? Solo si vas en combi, bus o colectivo."),
  N("Escribe cómo la reconoces."),
  N("¿En qué paradero o esquina subes?"),
  N("¿Cuántos vehículos tomas en total en ese viaje?"),
  N("¿Cuántos minutos esperas normalmente el vehículo?"),
  N("Ese día, ¿a qué hora sales de tu casa?"),
  N("¿Cuántos minutos dura tu viaje desde casa hasta el aula?"),
  N("¿Con cuánta anticipación sueles llegar a tu aula?"),
  N("Cuando llueve, ¿cuánto más tardas?"),
  N("¿Dónde bajas del vehículo?"),
  N("Si bajas antes, ¿por qué?"),
  N("¿En qué lugar bajas?"),
  N("En las últimas dos semanas de clases, ¿cuántas veces llegaste tarde a tu primera clase?"),
  N("Si llegaste tarde, ¿cuál fue la causa principal?"),
  N("En tu camino, ¿con qué frecuencia sientes riesgo de ser atropellado al cruzar una calle?"),
  N("¿En qué cruce o calle?"),
  N("¿Te sientes inseguro por robos o acoso en algún tramo del viaje?"),
  N("¿Prefieres rutas sin escaleras ni pendientes fuertes?"),
  N("¿Tienes celular con internet móvil durante el viaje?"),
  N("Si una app te dijera a qué hora salir y dónde bajar, ¿qué tan probable es que la uses?"),
  N("Si tu facultad adelantara o atrasara 15 minutos la hora de entrada de algunos grupos, ¿cómo te afectaría?"),
  N("Si te perjudicaría, ¿por qué?"),
  N("Palabra clave opcional para pedir que borremos tu respuesta."),
  P("**Uso de las respuestas en Puntual.** Las preguntas 1 a 3 verifican consentimiento, mayoría de edad y alcance presencial. Las preguntas 7 a 13 y 19 a 20 reemplazan los supuestos de la población simulada: zonas de origen, horarios, días por semana, mezcla de modos y duración. Las preguntas 14 a 18 y 23 a 25 permiten identificar las unidades de transporte, los tiempos de espera y el lugar real de bajada frente al recomendado por Puntual. Las preguntas 26 a 32 describen la puntualidad, la percepción de seguridad vial y personal, la accesibilidad y el acceso a internet móvil. Las preguntas 33 a 35 miden la adopción estimada y el impacto del horario escalonado.", { despues: 0 }),
];

const documento = new d.Document({
  creator: "Equipo CodeJAM",
  title: "Encuesta a estudiantes - Puntual",
  styles: f.estilos(),
  numbering: f.numeracion(),
  sections: [{ properties: f.propiedadesSeccion(1), footers: f.piePagina("CodeJAM · Puntual · Instrumento de la encuesta"), children: contenido }],
});

d.Packer.toBuffer(documento).then((buffer) => {
  fs.writeFileSync(SALIDA, buffer);
  console.log(`Encuesta generada: ${SALIDA} (${buffer.length} bytes)`);
});
