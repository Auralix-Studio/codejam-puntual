
var RESPONSABLE = 'Jhonstyn Vega Muñoz';
var CORREO = 'u01024a@ms.upla.edu.pe';
var BORRADO = '31 de marzo de 2027';

function crearEncuestaPuntual() {
  [RESPONSABLE, CORREO, BORRADO].forEach(function (v) {
    if (v.indexOf('[[') === 0) throw new Error('Completa RESPONSABLE, CORREO y BORRADO al inicio del script.');
  });

  var form = FormApp.create('Puntual · Cómo llegas a la Ciudad Universitaria de la UPLA');
  form.setDescription(
    'Encuesta del proyecto académico Puntual, del equipo CodeJAM de la Escuela Profesional de Ingeniería de Sistemas y Computación de la UPLA. ' +
    'Finalidad: conocer cómo y a qué hora llegan los estudiantes a la Ciudad Universitaria para calibrar un modelo de rutas y horarios. ' +
    'Es voluntaria y anónima: no pedimos nombre, código, DNI, correo, teléfono ni dirección; no escribas datos que te identifiquen en las respuestas abiertas. ' +
    'Toma unos 7 minutos.\n\n' +
    'Responsable: ' + RESPONSABLE + ', ' + CORREO + '. ' +
    'Las respuestas se guardan en Google Forms y Hojas de cálculo en servidores de Google fuera del Perú; solo las ven los 3 integrantes del equipo; ' +
    'se publican únicamente totales de grupos de 5 o más personas y se eliminan a más tardar el ' + BORRADO + '. ' +
    'Puedes dejar de responder en cualquier momento antes de enviar. Para solicitar la eliminación de tu respuesta luego de enviarla, ' +
    'escribe una palabra clave al final y envíanosla por correo. ' +
    'Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento.'
  );
  form.setCollectEmail(false);
  form.setLimitOneResponsePerUser(false); // no exige iniciar sesión; los duplicados se depuran al analizar
  form.setAllowResponseEdits(false);
  form.setPublishingSummary(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('¡Gracias! Tus respuestas ayudan a calcular mejor la hora de salida.');

  var opcion = function (titulo, opciones, obligatoria, ayuda) {
    var item = form.addMultipleChoiceItem().setTitle(titulo).setChoiceValues(opciones).setRequired(!!obligatoria);
    if (ayuda) item.setHelpText(ayuda);
    return item;
  };
  var casillas = function (titulo, opciones, obligatoria, otro, ayuda) {
    var item = form.addCheckboxItem().setTitle(titulo).setChoiceValues(opciones).setRequired(!!obligatoria).showOtherOption(!!otro);
    if (ayuda) item.setHelpText(ayuda);
    return item;
  };
  var corta = function (titulo, ayuda) {
    var item = form.addTextItem().setTitle(titulo);
    if (ayuda) item.setHelpText(ayuda);
    return item;
  };
  var fin = FormApp.PageNavigationType.SUBMIT;

  // ---- Sección 1. Consentimiento y alcance.
  var p1 = form.addMultipleChoiceItem().setTitle('1. ¿Aceptas participar y que tus respuestas anónimas se usen solo para este proyecto?').setRequired(true);
  var sEdad = form.addPageBreakItem().setTitle('Tu edad');
  p1.setChoices([p1.createChoice('Sí, acepto', sEdad), p1.createChoice('No acepto', fin)]);

  var p2 = form.addMultipleChoiceItem().setTitle('2. ¿Qué edad tienes?').setRequired(true);
  var sAlcance = form.addPageBreakItem().setTitle('Tus clases');
  p2.setChoices([
    p2.createChoice('Menos de 18', fin),
    p2.createChoice('18 a 20', sAlcance),
    p2.createChoice('21 a 24', sAlcance),
    p2.createChoice('25 a 29', sAlcance),
    p2.createChoice('30 o más', sAlcance),
  ]);

  var p3 = form.addMultipleChoiceItem().setTitle('3. ¿Tienes clases presenciales en la Ciudad Universitaria de la UPLA este semestre?').setRequired(true);
  var sTi = form.addPageBreakItem().setTitle('Sobre ti');
  p3.setChoices([p3.createChoice('Sí', sTi), p3.createChoice('No', fin)]);

  // ---- Sección 2. Sobre ti.
  form.addListItem().setTitle('4. ¿En qué facultad estudias?').setRequired(true).setChoiceValues([
    'Ingeniería', 'Ciencias de la Salud', 'Medicina Humana', 'Derecho y Ciencias Políticas',
    'Ciencias Administrativas y Contables', 'Educación y Ciencias Humanas', 'Otra',
  ]);
  opcion('5. ¿En qué año de estudios estás?', [
    '1.er año · ciclos I–II', '2.º año · ciclos III–IV', '3.er año · ciclos V–VI', '4.º año · ciclos VII–VIII', '5.º año o más',
  ], true);
  opcion('6. Género', ['Mujer', 'Hombre', 'Prefiero no decir', 'Otro'], false, 'Solo se usa para analizar la percepción de seguridad.');

  // ---- Sección 3. Desde dónde viajas.
  form.addPageBreakItem().setTitle('Desde dónde viajas');
  form.addListItem().setTitle('7. ¿En qué distrito empieza tu viaje?').setRequired(true).setChoiceValues([
    'Huancayo', 'El Tambo', 'Chilca', 'Pilcomayo', 'San Agustín de Cajas', 'Huancán', 'Sapallanga', 'Huayucachi',
    'Viques', 'San Jerónimo de Tunán', 'Hualhuas', 'Sicaya', 'Chupaca', 'Concepción', 'Otro',
  ]);
  corta('8. Referencia cercana: barrio, mercado, parque o colegio', 'No escribas tu dirección. Ejemplo: «cerca del mercado de Chilca».');

  // ---- Sección 4. Horario.
  form.addPageBreakItem().setTitle('Tu horario')
    .setHelpText('Desde aquí, responde pensando en el día en que entras más temprano.');
  form.addListItem().setTitle('9. ¿Cuántos días a la semana vas a la Ciudad Universitaria?').setRequired(true)
    .setChoiceValues(['1', '2', '3', '4', '5', '6', '7']);
  form.addTimeItem().setTitle('10. ¿A qué hora empieza tu primera clase el día que entras más temprano?').setRequired(true);
  opcion('11. ¿Tu hora de entrada cambia según el día?', ['No, casi siempre es la misma', 'Menos de 1 hora', '1 hora o más'], false);

  // ---- Sección 5. Tu viaje ese día.
  form.addPageBreakItem().setTitle('Tu viaje ese día');
  casillas('12. ¿Qué medios usas en ese viaje?', [
    'A pie más de 5 minutos', 'Combi', 'Bus o coaster', 'Colectivo', 'Taxi', 'Mototaxi',
    'Auto propio', 'Me llevan en auto', 'Moto propia', 'Bicicleta o scooter',
  ], true, true, 'Marca todos los que uses.');
  var p13 = form.addMultipleChoiceItem().setTitle('13. ¿Cuál es tu medio principal?').setHelpText('El medio en el que pasas más tiempo.').setRequired(true);
  var sRuta = form.addPageBreakItem().setTitle('Solo si vas en combi, bus o colectivo');
  // ---- Sección 6. Solo combi, bus o colectivo.
  casillas('14. ¿Cómo reconoces la unidad que tomas?',
    ['Número o código de ruta', 'Nombre de la empresa', 'Letrero con la ruta o el destino', 'Color'], false, true, 'Marca todo lo que uses.');
  corta('15. Escribe cómo la reconoces', 'Ejemplo: «empresa X, letrero Chilca – Ciudad Universitaria, blanca con franja roja».');
  corta('16. ¿En qué paradero o esquina subes?', 'No escribas la dirección de tu casa.');
  opcion('17. ¿Cuántos vehículos tomas en total en ese viaje?', ['1', '2', '3 o más'], true);
  opcion('18. ¿Cuántos minutos esperas normalmente el vehículo?', ['0 a 5', '6 a 10', '11 a 15', 'Más de 15'], false);
  // ---- Sección 7. Tiempos.
  var sTiempos = form.addPageBreakItem().setTitle('Tiempos');
  var conRuta = ['Combi', 'Bus o coaster', 'Colectivo'];
  p13.setChoices([
    'A pie todo el camino', 'Combi', 'Bus o coaster', 'Colectivo', 'Taxi', 'Mototaxi',
    'Auto propio', 'Me llevan en auto', 'Moto propia', 'Bicicleta o scooter', 'Otro',
  ].map(function (m) { return p13.createChoice(m, conRuta.indexOf(m) !== -1 ? sRuta : sTiempos); }));

  form.addTimeItem().setTitle('19. Ese día, ¿a qué hora sales de tu casa?').setRequired(true);
  form.addTextItem().setTitle('20. ¿Cuántos minutos dura tu viaje desde casa hasta el aula?').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireNumberBetween(1, 180)
      .setHelpText('Escribe solo un número de minutos, entre 1 y 180.').build());
  opcion('21. ¿Con cuánta anticipación sueles llegar a tu aula?', ['Suelo llegar tarde', '0 a 5 minutos', '6 a 10', '11 a 20', 'Más de 20'], true);
  opcion('22. Cuando llueve, ¿cuánto más tardas?', ['Casi lo mismo', '5 a 10 minutos más', '11 a 20 más', 'Más de 20', 'No sé'], false);

  // ---- Sección 8. Dónde bajas.
  form.addPageBreakItem().setTitle('Dónde bajas');
  opcion('23. ¿Dónde bajas del vehículo?', ['En una puerta de la universidad', 'Antes, y camino el resto', 'Llego a pie todo el camino', 'Depende del día'], true);
  casillas('24. Si bajas antes, ¿por qué?', ['Hay tráfico cerca de la puerta', 'El vehículo no llega a la puerta', 'Es más rápido caminar', 'Es más seguro'], false, true);
  corta('25. ¿En qué lugar bajas?', 'Ejemplo: «Urano», «puerta principal».');

  // ---- Sección 9. Puntualidad.
  form.addPageBreakItem().setTitle('Puntualidad');
  opcion('26. En las últimas dos semanas de clases, ¿cuántas veces llegaste tarde a tu primera clase?', ['Ninguna', '1', '2', '3 o 4', '5 o más'], true);
  opcion('27. Si llegaste tarde, ¿cuál fue la causa principal?', ['Tráfico', 'No pasaba el vehículo o venía lleno', 'Lluvia', 'Obras o desvío', 'Salí tarde', 'Otra'], false);

  // ---- Sección 10. Seguridad e inclusión.
  form.addPageBreakItem().setTitle('Seguridad e inclusión');
  form.addScaleItem().setTitle('28. En tu camino, ¿con qué frecuencia sientes riesgo de ser atropellado al cruzar una calle?')
    .setBounds(1, 5).setLabels('Nunca', 'Siempre').setRequired(true);
  corta('29. ¿En qué cruce o calle?', 'Nombres de las calles o una referencia.');
  opcion('30. ¿Te sientes inseguro por robos o acoso en algún tramo del viaje?', ['Nunca', 'A veces', 'Con frecuencia'], false);
  opcion('31. ¿Prefieres rutas sin escaleras ni pendientes fuertes?', ['Sí', 'A veces', 'No'], false, 'Por ejemplo, por una lesión, carga o coche de bebé.');
  opcion('32. ¿Tienes celular con internet móvil durante el viaje?', ['Siempre', 'A veces', 'No'], true);

  // ---- Sección 11. Opinión.
  form.addPageBreakItem().setTitle('Tu opinión');
  form.addScaleItem().setTitle('33. Si una app te dijera a qué hora salir y dónde bajar, ¿qué tan probable es que la uses?')
    .setBounds(1, 5).setLabels('Nada probable', 'Muy probable').setRequired(true);
  opcion('34. Si tu facultad adelantara o atrasara 15 minutos la hora de entrada de algunos grupos, ¿cómo te afectaría?',
    ['Me beneficiaría', 'No me afectaría', 'Me perjudicaría', 'No sé'], true);
  casillas('35. Si te perjudicaría, ¿por qué?', ['Trabajo', 'Otro curso o actividad', 'Cuido a un familiar', 'Hay poco transporte a esa hora', 'Inseguridad al salir más temprano'], false, true);
  corta('36. Palabra clave opcional para pedir que borremos tu respuesta', 'No uses tu nombre, DNI ni código.');

  Logger.log('EDITAR (solo el equipo): ' + form.getEditUrl());
  Logger.log('RESPONDER (compartir):  ' + form.getPublishedUrl());
}
