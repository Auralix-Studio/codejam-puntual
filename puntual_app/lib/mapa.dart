// Mapa de Puntual: teselas de OpenStreetMap (si hay internet) y, encima, la red vial que entrega el
// servidor (/api/mapa), así las calles se ven aunque las teselas no carguen. Sobre la red se dibujan la
// ruta, los puntos de salida, bajada y destino. Responsable: Jhonstyn Vega.
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import 'api.dart';
import 'logo.dart';
import 'tema.dart';

class Capa {
  final List<int> tramos;
  final Color color;
  final double grosor;
  final bool punteada;
  const Capa(this.tramos, this.color, {this.grosor = 5, this.punteada = false});
}

class Marca {
  final LatLng punto;
  final Color color;
  final IconData icono;
  final String? texto;
  const Marca(this.punto, this.color, this.icono, [this.texto]);
}

class MapaPuntual extends StatefulWidget {
  final Mapa mapa;
  final List<Capa> capas;
  final List<Marca> marcas;
  final void Function(LatLng punto)? alTocar;

  /// Puntos que deben quedar a la vista; cada lista nueva vuelve a encuadrar el mapa.
  final List<LatLng>? encuadre;

  /// Posición GPS en vivo (punto azul) y su precisión en metros.
  final LatLng? posicion;
  final double precision;

  /// Cada objeto nuevo centra el mapa en ese punto con zoom de calle.
  final Enfoque? enfoque;

  /// Espacio libre alrededor del encuadre (p. ej. lo que tapa el panel inferior).
  final EdgeInsets relleno;
  const MapaPuntual({
    super.key,
    required this.mapa,
    this.capas = const [],
    this.marcas = const [],
    this.alTocar,
    this.encuadre,
    this.relleno = const EdgeInsets.fromLTRB(40, 100, 40, 30),
    this.posicion,
    this.precision = 0,
    this.enfoque,
  });

  @override
  State<MapaPuntual> createState() => _MapaPuntualState();
}

class _MapaPuntualState extends State<MapaPuntual> {
  final _control = MapController();
  late final Map<int, TramoMapa> _porId = {for (final t in widget.mapa.tramos) t.id: t};
  bool _listo = false;

  void _encuadrar() {
    final puntos = widget.encuadre;
    if (!_listo || puntos == null || puntos.length < 2) return;
    _control.fitCamera(CameraFit.coordinates(coordinates: puntos, padding: widget.relleno, maxZoom: 16.5));
  }

  @override
  void didUpdateWidget(covariant MapaPuntual viejo) {
    super.didUpdateWidget(viejo);
    if (!identical(widget.encuadre, viejo.encuadre)) _encuadrar();
    if (_listo && widget.enfoque != null && !identical(widget.enfoque, viejo.enfoque)) {
      _control.move(widget.enfoque!.punto, 17);
    }
  }

  List<Polyline> _trazos(Capa c) => [
        for (final id in c.tramos)
          if (_porId[id] case final t?)
            Polyline(
              points: t.puntos,
              color: c.color,
              strokeWidth: c.grosor,
              strokeCap: StrokeCap.round,
              strokeJoin: StrokeJoin.round,
              pattern: c.punteada ? StrokePattern.dashed(segments: const [8, 6]) : const StrokePattern.solid(),
            ),
      ];

  @override
  Widget build(BuildContext context) => FlutterMap(
        mapController: _control,
        options: MapOptions(
          initialCenter: const LatLng(-12.0650, -75.2060),
          initialZoom: 14,
          minZoom: 12,
          maxZoom: 19,
          backgroundColor: mapaFondoPuntual,
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
          onTap: widget.alTocar == null ? null : (_, p) => widget.alTocar!(p),
          onMapReady: () {
            _listo = true;
            _encuadrar();
          },
        ),
        children: [
          TileLayer(
            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            userAgentPackageName: 'pe.codejam.puntual',
            maxNativeZoom: 19,
            keepBuffer: 4,
            panBuffer: 1,
          ),
          if (widget.posicion case final p? when widget.precision > 0)
            CircleLayer(circles: [
              CircleMarker(
                point: p,
                radius: widget.precision,
                useRadiusInMeter: true,
                color: azulPuntual.withValues(alpha: 0.12),
                borderColor: azulPuntual.withValues(alpha: 0.4),
                borderStrokeWidth: 1,
              ),
            ]),
          for (final c in widget.capas) PolylineLayer(polylines: _trazos(c)),
          MarkerLayer(markers: [
            if (widget.posicion case final p?)
              Marker(
                point: p,
                width: 22,
                height: 22,
                child: Container(
                  decoration: BoxDecoration(
                    color: azulPuntual,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 3),
                    boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 5)],
                  ),
                ),
              ),
            for (final m in widget.marcas)
              Marker(
                point: m.punto,
                width: 34,
                height: 34,
                child: Container(
                  decoration: BoxDecoration(
                    color: m.color,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 2.5),
                    boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 4)],
                  ),
                  child: Icon(m.icono, size: 17, color: Colors.white),
                ),
              ),
          ]),
          Align(
            alignment: Alignment.topRight,
            child: Container(
              margin: EdgeInsets.only(top: widget.relleno.top - 18, right: 8),
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              color: superficiePuntual.withValues(alpha: 0.85),
              child: Text(widget.mapa.atribucion, style: const TextStyle(fontSize: 9.5, color: tenuePuntual)),
            ),
          ),
        ],
      );
}

class Enfoque {
  final LatLng punto;
  Enfoque(this.punto);
}

/// Colores de la ruta, iguales a los de la web.
const colorVehiculo = verdePuntual;
const colorPie = azulPuntual;
const colorHabitual = Color(0xFF9AA59F);
