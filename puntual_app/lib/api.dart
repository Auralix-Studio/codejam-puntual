// Cliente de la API del servidor Puntual (TypeScript). La app no calcula nada: el algoritmo
// (Dijkstra, punto de transbordo y hora de salida) corre solo en el servidor.
//   GET  /api/mapa    red vial para dibujar
//   POST /api/plan    hora de salida, ruta y punto de bajada
// Los tipos siguen a src/compartido/api.ts. Responsable: Jhonstyn Vega (interfaz).
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

const tiempoMaximo = Duration(seconds: 25);

class ErrorPuntual implements Exception {
  final String mensaje;
  const ErrorPuntual(this.mensaje);
  @override
  String toString() => mensaje;
}

// --- Mapa ------------------------------------------------------------------------------------

class TramoMapa {
  final int id;
  final String clase; // principal, local, peatonal
  final String nombre;
  final List<LatLng> puntos;
  const TramoMapa(this.id, this.clase, this.nombre, this.puntos);
}

class LugarMapa {
  final String nombre;
  final String tipo; // paradero, estacionamiento, universidad
  final LatLng punto;
  const LugarMapa(this.nombre, this.tipo, this.punto);
}

class Mapa {
  final List<TramoMapa> tramos;
  final List<LugarMapa> lugares;
  final List<String> destinos;
  final String atribucion;
  final double latMin, latMax, lonMin, lonMax;
  const Mapa(this.tramos, this.lugares, this.destinos, this.atribucion, this.latMin, this.latMax, this.lonMin, this.lonMax);

  LatLng get centro => LatLng((latMin + latMax) / 2, (lonMin + lonMax) / 2);

  /// El punto está dentro del área que cubre la red vial del servidor.
  bool contiene(LatLng p) => p.latitude >= latMin && p.latitude <= latMax && p.longitude >= lonMin && p.longitude <= lonMax;

  factory Mapa.desdeJson(Map<String, dynamic> j) {
    final tramos = <TramoMapa>[];
    for (final t in j['tramos'] as List) {
      final n = (t['puntos'] as List).cast<num>();
      tramos.add(TramoMapa(
        (t['id'] as num).toInt(),
        t['clase'] as String,
        t['nombre'] as String,
        [for (var i = 0; i + 1 < n.length; i += 2) LatLng(n[i].toDouble(), n[i + 1].toDouble())],
      ));
    }
    final l = j['limites'] as Map<String, dynamic>;
    double n(String k) => (l[k] as num).toDouble();
    return Mapa(
      tramos,
      [
        for (final x in (j['lugares'] as List?) ?? const [])
          LugarMapa(x['nombre'] as String, x['tipo'] as String, LatLng((x['lat'] as num).toDouble(), (x['lon'] as num).toDouble())),
      ],
      (j['destinos'] as List).cast<String>(),
      j['atribucion'] as String,
      n('latMin'),
      n('latMax'),
      n('lonMin'),
      n('lonMax'),
    );
  }
}

// --- Plan --------------------------------------------------------------------------------------

class Pedido {
  final LatLng origen;
  final String destino;
  final String entrada; // hh:mm
  final String modo; // taxi, auto, pie
  final String perfil; // rapida, equilibrada, segura, accesible
  final String lluvia; // sin, ligera, intensa
  const Pedido({
    required this.origen,
    required this.destino,
    required this.entrada,
    required this.modo,
    required this.perfil,
    required this.lluvia,
  });

  Map<String, dynamic> aJson() => {
        'origen': {'lat': origen.latitude, 'lon': origen.longitude},
        'destino': destino,
        'entrada': entrada,
        'modo': modo,
        'perfil': perfil,
        'lluvia': lluvia,
      };
}

LatLng _coord(dynamic c) => LatLng((c['lat'] as num).toDouble(), (c['lon'] as num).toDouble());
List<int> _ids(dynamic l) => [for (final x in l as List) (x as num).toInt()];

class Viaje {
  final String salida;
  final String llegada;
  final double pieInicio, transbordo, vehiculo, pieFinal, total;
  final double riesgo;
  final bool directo;
  final LatLng bajada;
  final List<int> tramosPie;
  final List<int> tramosVehiculo;
  final List<String> calles;

  Viaje.desdeJson(Map<String, dynamic> j)
      : salida = j['salida'] as String,
        llegada = j['llegadaEstimada'] as String,
        pieInicio = (j['minutos']['pieInicio'] as num).toDouble(),
        transbordo = (j['minutos']['transbordo'] as num).toDouble(),
        vehiculo = (j['minutos']['vehiculo'] as num).toDouble(),
        pieFinal = (j['minutos']['pieFinal'] as num).toDouble(),
        total = (j['minutos']['total'] as num).toDouble(),
        riesgo = (j['riesgo'] as num).toDouble(),
        directo = j['directo'] as bool,
        bajada = _coord(j['bajada']),
        tramosPie = [..._ids(j['tramosPieInicio']), ..._ids(j['tramosPieFinal'])],
        tramosVehiculo = _ids(j['tramosVehiculo']),
        calles = (j['calles'] as List).cast<String>();
}

class ComparacionPerfil {
  final String perfil;
  final double minutos, riesgo;
  const ComparacionPerfil(this.perfil, this.minutos, this.riesgo);
}

class Plan {
  final String entrada;
  final double margen;
  final Viaje recomendada;
  final Viaje? habitual;
  final int? minutosAntes;
  final List<String> causas;
  final List<ComparacionPerfil> perfiles;
  final LatLng destino;

  Plan.desdeJson(Map<String, dynamic> j)
      : entrada = j['entrada'] as String,
        margen = (j['margen'] as num).toDouble(),
        recomendada = Viaje.desdeJson(j['recomendada'] as Map<String, dynamic>),
        habitual = j['habitual'] == null ? null : Viaje.desdeJson(j['habitual'] as Map<String, dynamic>),
        minutosAntes = j['aviso'] == null ? null : (j['aviso']['minutosAntes'] as num).toInt(),
        causas = j['aviso'] == null ? const [] : (j['aviso']['causas'] as List).cast<String>(),
        perfiles = [
          for (final p in j['perfiles'] as List)
            ComparacionPerfil(p['perfil'] as String, (p['minutos'] as num).toDouble(), (p['riesgo'] as num).toDouble()),
        ],
        destino = _coord(j['destinoUbicado']);
}

// --- Clima ---------------------------------------------------------------------------------------

class Clima {
  final String lluvia; // sin, ligera, intensa
  final double mm; // mm de lluvia en esa hora
  final String fuente;
  Clima.desdeJson(Map<String, dynamic> j)
      : lluvia = j['lluvia'] as String,
        mm = (j['mm'] as num).toDouble(),
        fuente = j['fuente'] as String;
}

// --- Tráfico estimado ---------------------------------------------------------------------------

class Trafico {
  final String hora;
  final bool horaPunta;
  final String? franja;
  final double principal, local; // multiplicador del tiempo en vehículo (1 = flujo libre)
  Trafico.desdeJson(Map<String, dynamic> j)
      : hora = j['hora'] as String,
        horaPunta = j['horaPunta'] as bool,
        franja = j['franja'] as String?,
        principal = (j['factores']['principal'] as num).toDouble(),
        local = (j['factores']['local'] as num).toDouble();
}

// --- Cliente -----------------------------------------------------------------------------------

class ClientePuntual {
  final String base; // p. ej. https://puntual.aurx.pro o http://192.168.1.20:3000
  ClientePuntual(String servidor) : base = servidor.trim().replaceAll(RegExp(r'/+$'), '');

  Uri _uri(String ruta) => Uri.parse('$base$ruta');

  Future<Map<String, dynamic>> _leer(Future<http.Response> pedido) async {
    final http.Response r;
    try {
      r = await pedido.timeout(tiempoMaximo);
    } catch (_) {
      throw const ErrorPuntual('No se pudo conectar con el servidor de Puntual. Revisa la dirección en Ajustes y tu conexión.');
    }
    final Map<String, dynamic> j;
    try {
      j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {
      throw ErrorPuntual('El servidor respondió algo inesperado (código ${r.statusCode}).');
    }
    if (j['ok'] == false) throw ErrorPuntual(j['mensaje'] as String? ?? 'Error del servidor.');
    return j;
  }

  Future<Mapa> mapa() async => Mapa.desdeJson(await _leer(http.get(_uri('/api/mapa'))));

  Future<Plan> plan(Pedido p) async => Plan.desdeJson(await _leer(http.post(
        _uri('/api/plan'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(p.aJson()),
      )));


  /// Lluvia prevista para la hora de entrada (Open-Meteo, a través del servidor).
  Future<Clima> clima(String hora) async =>
      Clima.desdeJson(await _leer(http.get(_uri('/api/clima?hora=${Uri.encodeQueryComponent(hora)}'))));

  /// Tráfico estimado por el modelo (hora punta y lluvia) a una hora dada.
  Future<Trafico> trafico(String hora, String lluvia) async => Trafico.desdeJson(await _leer(
      http.get(_uri('/api/trafico?hora=${Uri.encodeQueryComponent(hora)}&lluvia=${Uri.encodeQueryComponent(lluvia)}'))));
}
