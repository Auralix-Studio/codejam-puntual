// Detección de tramos a partir del recorrido GPS: a pie, espera y vehículo.
// Responsable del módulo de datos: Maricielo Cerrón.
//
// Idea: la velocidad de cada punto es el desplazamiento neto en una ventana de ±30 s (no punto a
// punto, porque el GPS salta). Con esa velocidad cada punto se clasifica como quieto, a pie o en vehículo; luego se unen
// los trozos muy cortos (ruido) y se decide qué significa estar quieto según lo que hay alrededor:
//   - quieto entre dos trozos en vehículo  → sigue en el vehículo (semáforo, paradero, tráfico);
//   - quieto justo antes de un vehículo    → espera (paradero o esperando el taxi);
//   - quieto en cualquier otro lugar       → a pie (cruce, semáforo peatonal).
// El GPS no distingue combi, colectivo o taxi: eso lo elige la persona al revisar el viaje.
import 'dart:math';

/// Un punto del recorrido. t = milisegundos desde 1970 (hora del teléfono); precision = radio en metros.
class PuntoGps {
  final double lat;
  final double lon;
  final int t;
  final double precision;
  const PuntoGps(this.lat, this.lon, this.t, this.precision);

  /// Formato compacto para el archivo: [lat, lon, segundos desde el inicio, precisión].
  List<num> aLista(int t0) => [
        double.parse(lat.toStringAsFixed(6)),
        double.parse(lon.toStringAsFixed(6)),
        ((t - t0) / 1000).round(),
        precision.round(),
      ];
  Map<String, dynamic> aJson() => {'lat': lat, 'lon': lon, 't': t, 'p': precision};
  factory PuntoGps.deJson(Map<String, dynamic> j) =>
      PuntoGps((j['lat'] as num).toDouble(), (j['lon'] as num).toDouble(), j['t'] as int, (j['p'] as num).toDouble());
}

enum TipoTramo { pie, espera, vehiculo }

/// Tramo detectado: va del punto [desde] al punto [hasta] (índices del recorrido filtrado).
class TramoDetectado {
  TipoTramo tipo;
  int desde;
  int hasta;
  TramoDetectado(this.tipo, this.desde, this.hasta);
}

// Umbrales (m/s). 0,5 m/s = 1,8 km/h; 2,2 m/s ≈ 8 km/h (caminar rápido); 3,3 m/s = 12 km/h.
const quietoMax = 0.5;
const pieMax = 2.2;
const vehiculoMin = 3.3;
const ventanaMs = 30000;
const precisionMaxima = 35.0;
const trozoCortoMs = 45000;
const trozoCortoMetros = 80.0;

double distanciaMetros(double lat1, double lon1, double lat2, double lon2) {
  const r = 6371000.0;
  double rad(double g) => g * pi / 180;
  final dLat = rad(lat2 - lat1);
  final dLon = rad(lon2 - lon1);
  final a = sin(dLat / 2) * sin(dLat / 2) + cos(rad(lat1)) * cos(rad(lat2)) * sin(dLon / 2) * sin(dLon / 2);
  return 2 * r * asin(sqrt(a));
}

double distanciaEntre(PuntoGps a, PuntoGps b) => distanciaMetros(a.lat, a.lon, b.lat, b.lon);

/// Metros recorridos entre los puntos i y j (siguiendo el recorrido).
double metrosEntre(List<PuntoGps> p, int i, int j) {
  var m = 0.0;
  for (var k = i; k < j; k++) {
    m += distanciaEntre(p[k], p[k + 1]);
  }
  return m;
}

/// Quita los puntos imprecisos y los repetidos en el mismo instante.
List<PuntoGps> filtrar(List<PuntoGps> puntos) {
  final r = <PuntoGps>[];
  for (final p in puntos) {
    if (p.precision > precisionMaxima) continue;
    if (r.isNotEmpty && p.t <= r.last.t) continue;
    r.add(p);
  }
  return r;
}

/// Velocidad suavizada (m/s) de cada punto, con los puntos de ±30 s.
List<double> velocidades(List<PuntoGps> p) {
  final v = List<double>.filled(p.length, 0);
  var ini = 0;
  var fin = 0;
  for (var i = 0; i < p.length; i++) {
    while (p[i].t - p[ini].t > ventanaMs) {
      ini++;
    }
    while (fin + 1 < p.length && p[fin + 1].t - p[i].t <= ventanaMs) {
      fin++;
    }
    // Desplazamiento neto (no la suma de saltos): parado, el GPS «tiembla» unos metros de un lado a
    // otro y la suma haría parecer que camina.
    final segundos = (p[fin].t - p[ini].t) / 1000;
    v[i] = segundos <= 0 ? 0 : distanciaEntre(p[ini], p[fin]) / segundos;
  }
  return v;
}

enum _Clase { quieto, pie, vehiculo }

class _Trozo {
  _Clase clase;
  int desde;
  int hasta;
  _Trozo(this.clase, this.desde, this.hasta);
}

/// Divide el recorrido (ya filtrado) en tramos.
List<TramoDetectado> detectarTramos(List<PuntoGps> p) {
  if (p.length < 2) return p.isEmpty ? [] : [TramoDetectado(TipoTramo.pie, 0, 0)];
  final v = velocidades(p);

  // 1. Clase de cada punto. Las velocidades dudosas (entre pie y vehículo) toman la del punto anterior.
  final clases = <_Clase>[];
  for (var i = 0; i < p.length; i++) {
    final c = v[i] < quietoMax
        ? _Clase.quieto
        : v[i] <= pieMax
            ? _Clase.pie
            : v[i] >= vehiculoMin
                ? _Clase.vehiculo
                : (clases.isEmpty ? _Clase.pie : clases.last);
    clases.add(c);
  }

  // 2. Trozos de puntos seguidos con la misma clase.
  var trozos = <_Trozo>[];
  for (var i = 0; i < p.length; i++) {
    if (trozos.isNotEmpty && trozos.last.clase == clases[i]) {
      trozos.last.hasta = i;
    } else {
      trozos.add(_Trozo(clases[i], i, i));
    }
  }

  // 3. Los trozos cortos (menos de 45 s y 80 m) son ruido: pasan al trozo anterior (o al siguiente).
  bool corto(_Trozo z) => p[z.hasta].t - p[z.desde].t < trozoCortoMs && metrosEntre(p, z.desde, z.hasta) < trozoCortoMetros;
  var cambio = true;
  while (cambio && trozos.length > 1) {
    cambio = false;
    for (var k = 0; k < trozos.length; k++) {
      if (!corto(trozos[k])) continue;
      final vecino = k > 0 ? k - 1 : k + 1;
      trozos[vecino].desde = min(trozos[vecino].desde, trozos[k].desde);
      trozos[vecino].hasta = max(trozos[vecino].hasta, trozos[k].hasta);
      trozos.removeAt(k);
      cambio = true;
      break;
    }
    trozos = _unir(trozos);
  }

  // 4. Qué significa estar quieto, según los trozos de alrededor.
  final tramos = <TramoDetectado>[];
  for (var k = 0; k < trozos.length; k++) {
    final z = trozos[k];
    final antes = k > 0 ? trozos[k - 1].clase : null;
    final despues = k + 1 < trozos.length ? trozos[k + 1].clase : null;
    final TipoTramo tipo;
    if (z.clase == _Clase.vehiculo) {
      tipo = TipoTramo.vehiculo;
    } else if (z.clase == _Clase.pie) {
      tipo = TipoTramo.pie;
    } else if (antes == _Clase.vehiculo && despues == _Clase.vehiculo) {
      tipo = TipoTramo.vehiculo;
    } else if (despues == _Clase.vehiculo) {
      tipo = TipoTramo.espera;
    } else {
      tipo = TipoTramo.pie;
    }
    if (tramos.isNotEmpty && tramos.last.tipo == tipo) {
      tramos.last.hasta = z.hasta;
    } else {
      tramos.add(TramoDetectado(tipo, z.desde, z.hasta));
    }
  }
  // Los tramos quedan contiguos: cada uno empieza donde termina el anterior.
  for (var k = 1; k < tramos.length; k++) {
    tramos[k].desde = tramos[k - 1].hasta;
  }
  return tramos;
}

List<_Trozo> _unir(List<_Trozo> t) {
  final r = <_Trozo>[];
  for (final z in t) {
    if (r.isNotEmpty && r.last.clase == z.clase) {
      r.last.hasta = z.hasta;
    } else {
      r.add(z);
    }
  }
  return r;
}
