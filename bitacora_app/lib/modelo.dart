// Modelo de la bitácora: lo que se guarda en el teléfono y lo que se exporta.
// El archivo exportado sigue el formato «puntual-bitacora» versión 2, el mismo que revisa
// src/datos/bitacora.ts (validarBitacora) antes de cargarlo en puntual.db.
//
// Privacidad: cada viaje guarda su recorrido GPS completo, pero solo en el teléfono y en el archivo
// que la propia persona decide exportar. Al cargarlo, puntual.db guarda los tramos (horas, tipo,
// dónde subió y dónde bajó) y la zona de 250 m, nunca el punto de la casa.
import 'tramos.dart';

const modos = ['pie', 'combi', 'taxi', 'auto'];
const nombresModo = {'pie': 'A pie', 'combi': 'Combi', 'taxi': 'Taxi', 'auto': 'Auto'};
const perfiles = ['rapida', 'equilibrada', 'segura', 'accesible'];
const nombresPerfil = {
  'rapida': 'Rápida',
  'equilibrada': 'Equilibrada',
  'segura': 'Segura',
  'accesible': 'Accesible',
};

/// Vehículos que la persona puede elegir para un tramo. Combi y colectivo van por una línea fija.
const vehiculos = ['combi', 'colectivo', 'taxi', 'auto', 'moto'];
const nombresVehiculo = {'combi': 'Combi', 'colectivo': 'Colectivo', 'taxi': 'Taxi', 'auto': 'Auto', 'moto': 'Moto'};
const nombresTipo = {'pie': 'A pie', 'espera': 'Espera', 'vehiculo': 'Vehículo'};
bool usaLinea(String? vehiculo) => vehiculo == 'combi' || vehiculo == 'colectivo';

/// Modo del modelo de Puntual para cada vehículo: combi y colectivo van por línea fija (modo combi);
/// auto y moto se estacionan (modo auto).
String modoDeVehiculo(String v) => switch (v) {
      'combi' || 'colectivo' => 'combi',
      'taxi' => 'taxi',
      _ => 'auto',
    };

/// Vehículo que se propone por defecto según el modo habitual del perfil.
String vehiculoDeModo(String modo) => switch (modo) {
      'combi' => 'combi',
      'auto' => 'auto',
      _ => 'taxi',
    };

const lluvias = ['sin', 'ligera', 'intensa'];
const nombresLluvia = {'sin': 'Sin lluvia', 'ligera': 'Lluvia ligera', 'intensa': 'Lluvia intensa'};
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/// «07:05» a partir de una hora y minuto.
String hhmm(int hora, int minuto) =>
    '${hora.toString().padLeft(2, '0')}:${minuto.toString().padLeft(2, '0')}';

/// «06:31:05» a partir de milisegundos desde 1970 (hora local del teléfono).
String hhmmss(int ms) {
  final f = DateTime.fromMillisecondsSinceEpoch(ms);
  return '${hhmm(f.hour, f.minute)}:${f.second.toString().padLeft(2, '0')}';
}

/// «2026-12-03» a partir de una fecha.
String aaaammdd(DateTime f) =>
    '${f.year}-${f.month.toString().padLeft(2, '0')}-${f.day.toString().padLeft(2, '0')}';

class Clase {
  String id;
  String curso;
  String destino;
  int dia; // 0 = lunes … 6 = domingo
  String hora; // hora de entrada, «HH:MM»
  Clase({required this.id, required this.curso, required this.destino, required this.dia, required this.hora});

  Map<String, dynamic> aJson() => {'id': id, 'curso': curso, 'destino': destino, 'dia': dia, 'hora': hora};
  factory Clase.deJson(Map<String, dynamic> j) =>
      Clase(id: j['id'], curso: j['curso'], destino: j['destino'], dia: j['dia'], hora: j['hora']);
}

/// Un tramo del viaje, ya revisado por la persona.
class Tramo {
  String tipo; // pie, espera o vehiculo
  String? vehiculo; // solo si tipo = vehiculo
  String? linea; // combi o colectivo
  String inicio; // «HH:MM:SS»
  String fin;
  double metros;
  Map<String, double> desde; // {lat, lon}
  Map<String, double> hasta;
  String? lugar; // dónde esperó (espera) o dónde bajó (vehículo), por ejemplo «Urano»
  Tramo({
    required this.tipo,
    this.vehiculo,
    this.linea,
    required this.inicio,
    required this.fin,
    required this.metros,
    required this.desde,
    required this.hasta,
    this.lugar,
  });

  static int _segundosDe(String h) {
    final p = h.split(':').map(int.parse).toList();
    return p[0] * 3600 + p[1] * 60 + p[2];
  }

  int get segundos => _segundosDe(fin) - _segundosDe(inicio);

  Map<String, dynamic> aJson() => {
        'tipo': tipo,
        if (tipo == 'vehiculo') 'vehiculo': vehiculo,
        if (tipo == 'vehiculo' && usaLinea(vehiculo) && linea != null && linea!.trim().isNotEmpty) 'linea': linea!.trim(),
        'inicio': inicio,
        'fin': fin,
        'metros': metros.round(),
        'desde': desde,
        'hasta': hasta,
        if (lugar != null && lugar!.trim().isNotEmpty) 'lugar': lugar!.trim(),
      };

  factory Tramo.deJson(Map<String, dynamic> j) {
    Map<String, double> punto(dynamic x) => {'lat': (x['lat'] as num).toDouble(), 'lon': (x['lon'] as num).toDouble()};
    return Tramo(
      tipo: j['tipo'],
      vehiculo: j['vehiculo'],
      linea: j['linea'],
      inicio: j['inicio'],
      fin: j['fin'],
      metros: (j['metros'] as num).toDouble(),
      desde: punto(j['desde']),
      hasta: punto(j['hasta']),
      lugar: j['lugar'],
    );
  }

  /// Convierte los tramos detectados en tramos editables.
  static List<Tramo> deDetectados(List<PuntoGps> p, List<TramoDetectado> d, String vehiculoHabitual) => [
        for (final t in d)
          Tramo(
            tipo: t.tipo.name,
            vehiculo: t.tipo == TipoTramo.vehiculo ? vehiculoHabitual : null,
            inicio: hhmmss(p[t.desde].t),
            fin: hhmmss(p[t.hasta].t),
            // En la espera, el temblor del GPS sumaría metros falsos: se usa el desplazamiento neto.
            metros: t.tipo == TipoTramo.espera ? distanciaEntre(p[t.desde], p[t.hasta]) : metrosEntre(p, t.desde, t.hasta),
            desde: {'lat': p[t.desde].lat, 'lon': p[t.desde].lon},
            hasta: {'lat': p[t.hasta].lat, 'lon': p[t.hasta].lon},
          )
      ];
}

class Viaje {
  String clase; // id de la clase
  String fecha;
  String salida;
  String llegada;
  String modo;
  String? linea; // obligatoria si el modo es combi
  String lluvia;
  String? bajoEn; // dónde bajó del vehículo, si no fue en la puerta
  String? incidentes;
  List<PuntoGps> recorrido; // vacío si el viaje se anotó a mano
  List<Tramo> tramos;
  Viaje({
    required this.clase,
    required this.fecha,
    required this.salida,
    required this.llegada,
    required this.modo,
    this.linea,
    required this.lluvia,
    this.bajoEn,
    this.incidentes,
    List<PuntoGps>? recorrido,
    List<Tramo>? tramos,
  })  : recorrido = recorrido ?? [],
        tramos = tramos ?? [];

  /// Modo, línea y lugar de bajada que salen de los tramos: manda el vehículo con más minutos.
  void resumirTramos() {
    final enVehiculo = tramos.where((t) => t.tipo == 'vehiculo').toList();
    if (enVehiculo.isEmpty) {
      modo = 'pie';
      linea = null;
      bajoEn = null;
      return;
    }
    enVehiculo.sort((a, b) => b.segundos.compareTo(a.segundos));
    final principal = enVehiculo.first;
    modo = modoDeVehiculo(principal.vehiculo ?? 'taxi');
    linea = usaLinea(principal.vehiculo) ? principal.linea : null;
    bajoEn = tramos.lastWhere((t) => t.tipo == 'vehiculo').lugar;
  }

  /// Para el archivo exportado: el recorrido va en formato compacto [lat, lon, segundos, precisión].
  Map<String, dynamic> aExportar() => {
        ...aJson(sinRecorrido: true),
        if (recorrido.isNotEmpty) 'recorrido': recorrido.map((p) => p.aLista(recorrido.first.t)).toList(),
        if (tramos.isNotEmpty) 'tramos': tramos.map((t) => t.aJson()).toList(),
      };

  Map<String, dynamic> aJson({bool sinRecorrido = false}) => {
        'clase': clase,
        'fecha': fecha,
        'salida': salida,
        'llegada': llegada,
        'modo': modo,
        if (linea != null && linea!.isNotEmpty) 'linea': linea,
        'lluvia': lluvia,
        if (bajoEn != null && bajoEn!.isNotEmpty) 'bajoEn': bajoEn,
        if (incidentes != null && incidentes!.isNotEmpty) 'incidentes': incidentes,
        if (!sinRecorrido && recorrido.isNotEmpty) 'recorrido': recorrido.map((p) => p.aJson()).toList(),
        if (!sinRecorrido && tramos.isNotEmpty) 'tramos': tramos.map((t) => t.aJson()).toList(),
      };

  factory Viaje.deJson(Map<String, dynamic> j) => Viaje(
        clase: j['clase'],
        fecha: j['fecha'],
        salida: j['salida'],
        llegada: j['llegada'],
        modo: j['modo'],
        linea: j['linea'],
        lluvia: j['lluvia'],
        bajoEn: j['bajoEn'],
        incidentes: j['incidentes'],
        recorrido: [for (final p in j['recorrido'] ?? []) PuntoGps.deJson(p)],
        tramos: [for (final t in j['tramos'] ?? []) Tramo.deJson(t)],
      );
}

class Aprendizaje {
  String fecha;
  String necesitaba;
  String fuente;
  String hice;
  String dificultad;
  Aprendizaje({required this.fecha, required this.necesitaba, required this.fuente, required this.hice, required this.dificultad});

  Map<String, dynamic> aJson() =>
      {'fecha': fecha, 'necesitaba': necesitaba, 'fuente': fuente, 'hice': hice, 'dificultad': dificultad};
  factory Aprendizaje.deJson(Map<String, dynamic> j) => Aprendizaje(
      fecha: j['fecha'], necesitaba: j['necesitaba'], fuente: j['fuente'], hice: j['hice'], dificultad: j['dificultad']);
}

class PuntoLinea {
  double lat;
  double lon;
  bool paradero;
  PuntoLinea(this.lat, this.lon, this.paradero);

  Map<String, dynamic> aJson() => {'lat': lat, 'lon': lon, 'paradero': paradero};
  factory PuntoLinea.deJson(Map<String, dynamic> j) =>
      PuntoLinea((j['lat'] as num).toDouble(), (j['lon'] as num).toDouble(), j['paradero']);
}

class LineaMapeada {
  String nombre;
  String? empresa;
  int frecuencia; // minutos entre combis
  List<PuntoLinea> puntos;
  LineaMapeada({required this.nombre, this.empresa, required this.frecuencia, required this.puntos});

  Map<String, dynamic> aJson() => {
        'nombre': nombre,
        if (empresa != null && empresa!.isNotEmpty) 'empresa': empresa,
        'frecuencia': frecuencia,
        'puntos': puntos.map((p) => p.aJson()).toList(),
      };
  factory LineaMapeada.deJson(Map<String, dynamic> j) => LineaMapeada(
        nombre: j['nombre'],
        empresa: j['empresa'],
        frecuencia: j['frecuencia'],
        puntos: (j['puntos'] as List).map((p) => PuntoLinea.deJson(p)).toList(),
      );

  /// Una línea a partir de un tramo en combi o colectivo: sube y baja son paraderos.
  static LineaMapeada deTramo(String nombre, int frecuencia, List<PuntoGps> p, int desde, int hasta) => LineaMapeada(
        nombre: nombre,
        frecuencia: frecuencia,
        puntos: [for (var i = desde; i <= hasta; i++) PuntoLinea(p[i].lat, p[i].lon, i == desde || i == hasta)],
      );
}

/// Viaje empezado con «Salgo ahora» y todavía sin llegada. Graba el recorrido mientras dura.
class ViajeEnCurso {
  String clase;
  String fecha;
  String salida;
  int? inicioMs; // instante exacto de inicio (para cronómetro en segundos)
  List<PuntoGps> puntos;
  ViajeEnCurso(this.clase, this.fecha, this.salida, [List<PuntoGps>? puntos, this.inicioMs])
      : puntos = puntos ?? [];
  Map<String, dynamic> aJson() => {
        'clase': clase,
        'fecha': fecha,
        'salida': salida,
        if (inicioMs != null) 'inicioMs': inicioMs,
        'puntos': puntos.map((p) => p.aJson()).toList(),
      };
  factory ViajeEnCurso.deJson(Map<String, dynamic> j) => ViajeEnCurso(
        j['clase'],
        j['fecha'],
        j['salida'],
        [for (final p in j['puntos'] ?? []) PuntoGps.deJson(p)],
        j['inicioMs'] as int?,
      );
}

class Bitacora {
  bool consentimiento = false;
  String alias = '';
  String integrante = '';
  String modo = 'taxi';
  String perfil = 'equilibrada';
  String? linea;
  Map<String, double>? zona; // centro de la zona de 250 m: {lat, lon}
  String? nombreZona;
  List<Clase> clases = [];
  List<Viaje> viajes = [];
  List<Aprendizaje> aprendizaje = [];
  List<LineaMapeada> lineas = [];
  ViajeEnCurso? enCurso; // solo vive en el teléfono, no se exporta

  /// Lo que se guarda en el teléfono (incluye el viaje en curso y los recorridos completos).
  Map<String, dynamic> aJsonLocal() => {
        ...aExportar(),
        'viajes': viajes.map((v) => v.aJson()).toList(),
        'nombreZona': nombreZona,
        'enCurso': enCurso?.aJson(),
      };

  /// El archivo que se entrega para cargar en puntual.db.
  Map<String, dynamic> aExportar() => {
        'formato': 'puntual-bitacora',
        'version': 2,
        'consentimiento': consentimiento,
        'alias': alias.trim(),
        'integrante': integrante.trim(),
        'modo': modo,
        'perfil': perfil,
        if (linea != null && linea!.isNotEmpty) 'linea': linea,
        'zona': zona,
        'clases': clases.map((c) => c.aJson()).toList(),
        'viajes': viajes.map((v) => v.aExportar()).toList(),
        'aprendizaje': aprendizaje.map((a) => a.aJson()).toList(),
        'lineas': lineas.map((l) => l.aJson()).toList(),
      };

  static Bitacora deJson(Map<String, dynamic> j) {
    final b = Bitacora()
      ..consentimiento = j['consentimiento'] ?? false
      ..alias = j['alias'] ?? ''
      ..integrante = j['integrante'] ?? ''
      ..modo = j['modo'] ?? 'taxi'
      ..perfil = j['perfil'] ?? 'equilibrada'
      ..linea = j['linea']
      ..nombreZona = j['nombreZona'];
    final z = j['zona'];
    if (z != null) b.zona = {'lat': (z['lat'] as num).toDouble(), 'lon': (z['lon'] as num).toDouble()};
    b.clases = [for (final c in j['clases'] ?? []) Clase.deJson(c)];
    b.viajes = [for (final v in j['viajes'] ?? []) Viaje.deJson(v)];
    b.aprendizaje = [for (final a in j['aprendizaje'] ?? []) Aprendizaje.deJson(a)];
    b.lineas = [for (final l in j['lineas'] ?? []) LineaMapeada.deJson(l)];
    if (j['enCurso'] != null) b.enCurso = ViajeEnCurso.deJson(j['enCurso']);
    return b;
  }

  /// Las mismas reglas que validarBitacora en el servidor, para avisar antes de exportar.
  /// Devuelve la lista de problemas; vacía si el archivo está listo.
  List<String> problemas() {
    final p = <String>[];
    if (!consentimiento) p.add('Falta aceptar el consentimiento (Perfil).');
    if (alias.trim().isEmpty) p.add('Falta el alias (Perfil).');
    if (viajes.isNotEmpty && zona == null) p.add('Falta la zona de origen (Perfil).');
    final ids = clases.map((c) => c.id).toSet();
    for (final v in viajes) {
      final nombre = 'Viaje del ${v.fecha} ${v.salida}';
      if (v.llegada.compareTo(v.salida) <= 0) p.add('$nombre: la llegada debe ser después de la salida.');
      if (!ids.contains(v.clase)) p.add('$nombre: su clase ya no existe.');
      if (v.modo == 'combi' && (v.linea == null || v.linea!.trim().isEmpty)) p.add('$nombre: falta la línea de combi.');
      for (final t in v.tramos) {
        if (t.tipo == 'vehiculo' && t.vehiculo == null) p.add('$nombre: un tramo en vehículo no dice cuál.');
        if (t.tipo == 'vehiculo' && usaLinea(t.vehiculo) && (t.linea == null || t.linea!.trim().isEmpty)) {
          p.add('$nombre: falta la línea del tramo en ${nombresVehiculo[t.vehiculo]}.');
        }
      }
    }
    for (final l in lineas) {
      if (l.puntos.length < 2) p.add('Línea ${l.nombre}: tiene menos de 2 puntos.');
    }
    return p;
  }
}

/// Lo que la app conoce de la red (assets/catalogo.json, generado con «npm run catalogo-app»).
class Catalogo {
  final List<String> destinos;
  final Map<String, ({double lat, double lon})> coordenadasDestinos;
  final List<({String nombre, double lat, double lon})> zonas;
  final List<String> lineas;
  Catalogo(this.destinos, this.zonas, this.lineas, [this.coordenadasDestinos = const {}]);

  factory Catalogo.deJson(Map<String, dynamic> j) {
    final coords = <String, ({double lat, double lon})>{};
    final raw = j['coordenadasDestinos'];
    if (raw is Map<String, dynamic>) {
      for (final e in raw.entries) {
        final v = e.value as Map<String, dynamic>;
        coords[e.key] = (lat: (v['lat'] as num).toDouble(), lon: (v['lon'] as num).toDouble());
      }
    }
    return Catalogo(
      List<String>.from(j['destinos']),
      [
        for (final z in j['zonas'])
          (nombre: z['nombre'] as String, lat: (z['lat'] as num).toDouble(), lon: (z['lon'] as num).toDouble())
      ],
      List<String>.from(j['lineas']),
      coords,
    );
  }
}
