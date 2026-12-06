// Pruebas del modelo y de la detección de tramos. Los recorridos son sintéticos (inventados para
// probar el código), no viajes reales.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:puntual_bitacora/mapa_puntual.dart';
import 'package:puntual_bitacora/modelo.dart';
import 'package:puntual_bitacora/tramos.dart';

/// Recorrido sintético hacia el norte: [velocidad m/s, segundos] por trozo, un punto cada 2 s.
/// Precisión de 8 m, con un poco de ruido de ±3 m en cada punto.
List<PuntoGps> recorrido(List<(double, int)> trozos, {int t0 = 0}) {
  final azar = Random(7);
  final puntos = <PuntoGps>[];
  var lat = -12.0700;
  var t = t0;
  for (final (v, seg) in trozos) {
    for (var s = 0; s < seg; s += 2) {
      final ruido = (azar.nextDouble() - .5) * 6 / 111320;
      puntos.add(PuntoGps(lat + ruido, -75.2100, t, 8));
      lat += v * 2 / 111320;
      t += 2000;
    }
  }
  return puntos;
}

Bitacora ejemplo() => Bitacora()
  ..consentimiento = true
  ..alias = 'prueba-app'
  ..integrante = 'Prueba'
  ..modo = 'taxi'
  ..zona = {'lat': -12.0686, 'lon': -75.2103}
  ..clases = [Clase(id: 'c1', curso: 'Algoritmos', destino: 'Universidad Peruana Los Andes', dia: 3, hora: '07:00')]
  ..viajes = [
    Viaje(clase: 'c1', fecha: '2026-12-03', salida: '06:40', llegada: '06:58', modo: 'taxi', lluvia: 'sin'),
    Viaje(clase: 'c1', fecha: '2026-12-04', salida: '06:30', llegada: '06:51', modo: 'taxi', lluvia: 'ligera', incidentes: 'obra'),
  ];

void main() {
  group('Detección de tramos', () {
    test('a pie → espera → colectivo (con una parada de 60 s) → a pie', () {
      final p = recorrido([(1.3, 420), (0, 180), (6.0, 400), (0, 60), (7.0, 440), (1.2, 360)]);
      final tipos = detectarTramos(filtrar(p)).map((t) => t.tipo).toList();
      expect(tipos, [TipoTramo.pie, TipoTramo.espera, TipoTramo.vehiculo, TipoTramo.pie]);
    });

    test('un semáforo a pie no corta la caminata', () {
      final p = recorrido([(1.3, 300), (0, 40), (1.3, 300)]);
      expect(detectarTramos(filtrar(p)).map((t) => t.tipo), [TipoTramo.pie]);
    });

    test('taxi desde la puerta: un solo tramo en vehículo y la caminata final', () {
      final p = recorrido([(8.0, 900), (1.3, 120)]);
      expect(detectarTramos(filtrar(p)).map((t) => t.tipo), [TipoTramo.vehiculo, TipoTramo.pie]);
    });

    test('descarta puntos imprecisos y los tramos quedan contiguos', () {
      final p = recorrido([(1.3, 200), (6.0, 300)]);
      p.insert(10, PuntoGps(-12.2, -75.4, p[9].t + 1, 500)); // salto de 500 m de error
      final f = filtrar(p);
      expect(f.length, p.length - 1);
      final d = detectarTramos(f);
      for (var k = 1; k < d.length; k++) {
        expect(d[k].desde, d[k - 1].hasta);
      }
    });

    test('el viaje resume modo, línea y lugar de bajada desde el vehículo principal', () {
      final p = filtrar(recorrido([(1.3, 420), (0, 180), (6.0, 800), (1.2, 360)]));
      final v = Viaje(clase: 'c1', fecha: '2026-12-03', salida: '06:31', llegada: '07:02', modo: 'taxi', lluvia: 'sin',
          recorrido: p, tramos: Tramo.deDetectados(p, detectarTramos(p), 'colectivo'));
      final enVehiculo = v.tramos.firstWhere((t) => t.tipo == 'vehiculo')
        ..linea = 'Linea 21'
        ..lugar = 'Urano';
      v.resumirTramos();
      expect(v.modo, 'combi');
      expect(v.linea, 'Linea 21');
      expect(v.bajoEn, 'Urano');
      expect(enVehiculo.segundos, greaterThan(700));
    });
  });

  test('un archivo completo no tiene problemas y sobrevive guardar y leer', () {
    final b = ejemplo()..enCurso = ViajeEnCurso('c1', '2026-12-05', '06:35');
    // Un viaje grabado con GPS: a pie, espera, colectivo y a pie.
    final t0 = DateTime(2026, 12, 5, 6, 31).millisecondsSinceEpoch;
    final p = filtrar(recorrido([(1.3, 420), (0, 180), (6.0, 800), (1.2, 360)], t0: t0));
    final grabado = Viaje(clase: 'c1', fecha: '2026-12-05', salida: '06:31', llegada: '07:01', modo: 'taxi', lluvia: 'sin',
        recorrido: p, tramos: Tramo.deDetectados(p, detectarTramos(p), 'colectivo'));
    grabado.tramos.firstWhere((t) => t.tipo == 'vehiculo')
      ..linea = 'Linea 21'
      ..lugar = 'Urano';
    grabado.resumirTramos();
    b.viajes.add(grabado);
    // El tramo en colectivo se guarda también como la línea (así el viaje entra en la validación).
    final d = detectarTramos(p).firstWhere((t) => t.tipo == TipoTramo.vehiculo);
    b.lineas.add(LineaMapeada.deTramo('Linea 21', 8, p, d.desde, d.hasta));

    expect(b.problemas(), isEmpty);
    final leida = Bitacora.deJson(jsonDecode(jsonEncode(b.aJsonLocal())));
    expect(jsonEncode(leida.aExportar()), jsonEncode(b.aExportar()));
    expect(leida.enCurso!.salida, '06:35');
    expect(b.aExportar().containsKey('enCurso'), isFalse); // el viaje en curso no se exporta
    final exportado = b.aExportar()['viajes'][2] as Map<String, dynamic>;
    expect((exportado['recorrido'] as List).first, hasLength(4)); // [lat, lon, segundos, precisión]
    expect((exportado['tramos'] as List).map((t) => t['tipo']), ['pie', 'espera', 'vehiculo', 'pie']);
    final destino = Platform.environment['EXPORTAR_A'];
    if (destino != null) File(destino).writeAsStringSync(jsonEncode(b.aExportar()));
  });

  test('avisa lo mismo que el servidor rechazaría', () {
    final b = ejemplo()
      ..consentimiento = false
      ..zona = null;
    b.viajes.add(Viaje(clase: 'c9', fecha: '2026-12-05', salida: '07:00', llegada: '06:50', modo: 'combi', lluvia: 'sin'));
    final p = b.problemas().join('\n');
    expect(p, contains('consentimiento'));
    expect(p, contains('zona'));
    expect(p, contains('después de la salida'));
    expect(p, contains('clase ya no existe'));
    expect(p, contains('línea de combi'));
  });

  test('el mapa offline de Huancayo y los trazos coloreados cargan correctamente', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final red = await MapaOffline.cargar();
    expect(red.vias.length, greaterThan(9000));
    expect(red.calles, isNotEmpty);
    expect(red.lugares, isNotEmpty);

    final t0 = DateTime(2026, 12, 5, 6, 31).millisecondsSinceEpoch;
    final pts = filtrar(recorrido([(1.3, 420), (0, 180), (6.0, 600), (1.2, 240)], t0: t0));
    final det = detectarTramos(pts);
    expect(trazosEnVivo(pts, det).length, det.length);
    final tr = Tramo.deDetectados(pts, det, 'colectivo');
    expect(trazosDeRecorrido(pts, tr, tramoResaltado: 2).where((x) => x.resaltado), hasLength(1));
  });

  test('Catalogo conserva coordenadasDestinos y ViajeEnCurso guarda inicioMs', () {
    final cat = Catalogo.deJson({
      'destinos': ['Universidad Peruana Los Andes'],
      'coordenadasDestinos': {
        'Universidad Peruana Los Andes': {'lat': -12.042342, 'lon': -75.190293},
      },
      'zonas': [
        {'nombre': 'Chilca', 'lat': -12.08, 'lon': -75.21},
      ],
      'lineas': <String>[],
    });
    expect(cat.coordenadasDestinos['Universidad Peruana Los Andes']?.lat, closeTo(-12.042342, 1e-6));
    final e = ViajeEnCurso.deJson(ViajeEnCurso('c1', '2026-12-05', '06:35', [], 1733398500000).aJson());
    expect(e.inicioMs, 1733398500000);
  });
}
