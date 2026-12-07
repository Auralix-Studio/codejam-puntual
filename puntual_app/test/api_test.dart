// Pruebas de la app: el cliente lee bien las respuestas del servidor (formato de src/compartido/api.ts).
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:puntual/api.dart';
import 'package:puntual/lugares.dart';
import 'package:puntual/viaje.dart';

void main() {
  test('F1: el pedido se envía con el formato que espera /api/plan', () {
    const p = Pedido(
      origen: LatLng(-12.07, -75.21),
      destino: 'Universidad Peruana Los Andes',
      entrada: '07:00',
      modo: 'taxi',
      perfil: 'segura',
      lluvia: 'ligera',
    );
    expect(p.aJson(), {
      'origen': {'lat': -12.07, 'lon': -75.21},
      'destino': 'Universidad Peruana Los Andes',
      'entrada': '07:00',
      'modo': 'taxi',
      'perfil': 'segura',
      'lluvia': 'ligera',
    });
  });

  test('F2: lee un plan con aviso y une los tramos a pie del inicio y del final', () {
    Map<String, dynamic> viaje(String salida) => {
          'salida': salida,
          'llegadaEstimada': '06:55',
          'minutos': {'pieInicio': 1, 'transbordo': 0.5, 'vehiculo': 12, 'pieFinal': 3, 'total': 16.5},
          'riesgo': 0.4,
          'directo': false,
          'subida': null,
          'bajada': {'lat': -12.05, 'lon': -75.20},
          'tramosPieInicio': [1],
          'tramosVehiculo': [2, 3],
          'tramosPieFinal': [4],
          'calles': ['Av. Huancavelica'],
        };
    final plan = Plan.desdeJson({
      'ok': true,
      'entrada': '07:00',
      'margen': 1.15,
      'recomendada': viaje('06:30'),
      'habitual': viaje('06:36'),
      'aviso': {'minutosAntes': 6, 'causas': ['lluvia intensa']},
      'perfiles': [
        {'perfil': 'rapida', 'minutos': 16.5, 'riesgo': 0.4},
      ],
      'origenUbicado': {'lat': -12.07, 'lon': -75.21},
      'destinoUbicado': {'lat': -12.04, 'lon': -75.19},
    });
    expect(plan.recomendada.salida, '06:30');
    expect(plan.recomendada.tramosPie, [1, 4]);
    expect(plan.minutosAntes, 6);
    expect(plan.causas, ['lluvia intensa']);
    expect(plan.destino.latitude, -12.04);
  });

  test('F3: suma minutos a una hora y calcula cuánto falta para salir', () {
    expect(sumarMinutos('06:40', 12.4), '06:52');
    expect(sumarMinutos('23:55', 10), '00:05');
    expect(faltaParaSalir('06:40', DateTime(2026, 12, 7, 6, 10)), 'Faltan 30 min');
    expect(faltaParaSalir('06:40', DateTime(2026, 12, 7, 5, 0)), 'Faltan 1 h 40 min');
    expect(faltaParaSalir('06:40', DateTime(2026, 12, 7, 6, 40)), '¡Sal ahora!');
    expect(faltaParaSalir('06:40', DateTime(2026, 12, 7, 20, 0)), 'Faltan 10 h 40 min (mañana)');
  });

  test('F4: el buscador encuentra calles sin tildes y con abreviaturas', () {
    const indice = [
      Lugar('Avenida Giráldez', 'calle', LatLng(-12.06, -75.20)),
      Lugar('Jirón Junín', 'calle', LatLng(-12.07, -75.21)),
      Lugar('Universidad Peruana Los Andes', 'universidad', LatLng(-12.04, -75.19)),
      Lugar('Pasaje Los Andes', 'calle', LatLng(-12.05, -75.19)),
    ];
    expect(buscarLugares(indice, 'av giral').map((l) => l.nombre), ['Avenida Giráldez']);
    expect(buscarLugares(indice, 'jiron junin').single.nombre, 'Jirón Junín');
    expect(buscarLugares(indice, 'andes').first.tipo, 'universidad'); // lugares conocidos primero
    expect(buscarLugares(indice, '   '), isEmpty);
    expect(normalizar('Jr. Áncash Ñ'), 'jr ancash n');
  });
}
