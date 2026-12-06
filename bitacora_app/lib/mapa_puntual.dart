// Mapa interactivo híbrido de Puntual: teselas de OpenStreetMap cuando hay internet + red vial
// real de Huancayo (assets/mapa.json.gz, 9 668 vías) siempre cargada como respaldo 100 % offline.
// Se usa en viaje en vivo, revisión de tramos, mapeo de combi y vista previa de zona en el perfil.
// Responsable del módulo de datos: Maricielo Cerrón.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' hide Path;

import 'logo.dart';
import 'modelo.dart';
import 'tema.dart';
import 'tramos.dart';

/// Centro por defecto: Ciudad Universitaria UPLA / Huancayo.
const centroHuancayo = LatLng(-12.0650, -75.2060);

class ViaOffline {
  final int clase; // 0 peatonal, 1 local, 2 principal
  final double minLat, maxLat, minLon, maxLon;
  final List<LatLng> puntos;
  const ViaOffline(this.clase, this.minLat, this.maxLat, this.minLon, this.maxLon, this.puntos);
}

class EtiquetaCalle {
  final String nombre;
  final LatLng punto;
  const EtiquetaCalle(this.nombre, this.punto);
}

class LugarOffline {
  final String tipo; // 'u' universidad, 'p' paradero, 'e' estacionamiento
  final String nombre;
  final LatLng punto;
  const LugarOffline(this.tipo, this.nombre, this.punto);
}

/// Red vial compacta de Huancayo cargada una sola vez en memoria desde assets/mapa.json.gz.
class MapaOffline {
  final LatLngBounds limites;
  final List<ViaOffline> vias;
  final List<EtiquetaCalle> calles;
  final List<LugarOffline> lugares;

  const MapaOffline({
    required this.limites,
    required this.vias,
    required this.calles,
    required this.lugares,
  });

  static Future<MapaOffline>? _cache;

  static Future<MapaOffline> cargar() => _cache ??= _leer();

  static Future<MapaOffline> _leer() async {
    final raw = await rootBundle.load('assets/mapa.json.gz');
    final bytes = gzip.decode(raw.buffer.asUint8List());
    final j = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
    final lim = (j['limites'] as List).cast<num>();
    final vias = <ViaOffline>[];
    for (final v in j['vias'] as List) {
      final par = v as List;
      final clase = (par[0] as num).toInt();
      final nums = (par[1] as List).cast<num>();
      final pts = <LatLng>[];
      var minLat = double.infinity, maxLat = -double.infinity;
      var minLon = double.infinity, maxLon = -double.infinity;
      for (var i = 0; i + 1 < nums.length; i += 2) {
        final lat = nums[i] / 1e5;
        final lon = nums[i + 1] / 1e5;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        pts.add(LatLng(lat, lon));
      }
      if (pts.length >= 2) vias.add(ViaOffline(clase, minLat, maxLat, minLon, maxLon, pts));
    }
    final calles = <EtiquetaCalle>[
      for (final c in j['calles'] as List)
        EtiquetaCalle(c[0] as String, LatLng((c[1] as num) / 1e5, (c[2] as num) / 1e5)),
    ];
    final lugares = <LugarOffline>[
      for (final l in j['lugares'] as List)
        LugarOffline(l[0] as String, l[1] as String, LatLng((l[2] as num) / 1e5, (l[3] as num) / 1e5)),
    ];
    return MapaOffline(
      limites: LatLngBounds(LatLng(lim[0].toDouble(), lim[2].toDouble()), LatLng(lim[1].toDouble(), lim[3].toDouble())),
      vias: vias,
      calles: calles,
      lugares: lugares,
    );
  }
}

/// Un segmento de recorrido listo para pintar sobre el mapa.
class TrazoMapa {
  final List<LatLng> puntos;
  final Color color;
  final double grosor;
  final bool resaltado;
  final bool punteado;
  const TrazoMapa({
    required this.puntos,
    required this.color,
    this.grosor = 5,
    this.resaltado = false,
    this.punteado = false,
  });
}

/// Pin nombrado sobre el mapa (salida, llegada, destino, paradero, bajada).
class PinMapa {
  final LatLng punto;
  final String? etiqueta;
  final Color color;
  final IconData? icono;
  final bool grande;
  const PinMapa({
    required this.punto,
    this.etiqueta,
    required this.color,
    this.icono,
    this.grande = false,
  });
}

/// Mapa híbrido reutilizable (OSM online + red vial real de Huancayo offline debajo).
class MapaPuntual extends StatefulWidget {
  final MapaOffline? red;
  final List<TrazoMapa> trazos;
  final List<PinMapa> pines;
  final LatLng? ubicacionActual;
  final double? precisionMetros;
  final double? rumboGrados;
  final LatLng? zonaCentro; // círculo de 250 m (Perfil)
  final LatLng? centroInicial;
  final double zoomInicial;
  final bool seguirUbicacion;
  final bool encuadrarAlInicio;
  final List<LatLng>? encuadreForzado; // cambia para re-encuadrar (ej. tramo seleccionado)
  final bool interactivo;
  final bool mostrarControles;
  final VoidCallback? alExpandir;
  final bool expandido;

  const MapaPuntual({
    super.key,
    this.red,
    this.trazos = const [],
    this.pines = const [],
    this.ubicacionActual,
    this.precisionMetros,
    this.rumboGrados,
    this.zonaCentro,
    this.centroInicial,
    this.zoomInicial = 15.5,
    this.seguirUbicacion = false,
    this.encuadrarAlInicio = false,
    this.encuadreForzado,
    this.interactivo = true,
    this.mostrarControles = true,
    this.alExpandir,
    this.expandido = false,
  });

  @override
  State<MapaPuntual> createState() => _MapaPuntualState();
}

class _MapaPuntualState extends State<MapaPuntual> {
  final MapController _ctrl = MapController();
  late bool _seguir = widget.seguirUbicacion;
  bool _usarOsm = true;
  bool _listo = false;
  bool _encuadrado = false;

  List<LatLng> _todosLosPuntos() {
    final pts = <LatLng>[];
    for (final t in widget.trazos) {
      pts.addAll(t.puntos);
    }
    for (final p in widget.pines) {
      pts.add(p.punto);
    }
    if (widget.ubicacionActual != null) pts.add(widget.ubicacionActual!);
    if (widget.zonaCentro != null) pts.add(widget.zonaCentro!);
    return pts;
  }

  LatLng _centroPorDefecto() {
    if (widget.centroInicial != null) return widget.centroInicial!;
    if (widget.ubicacionActual != null) return widget.ubicacionActual!;
    if (widget.zonaCentro != null) return widget.zonaCentro!;
    final pts = _todosLosPuntos();
    if (pts.isNotEmpty) return pts.last;
    return centroHuancayo;
  }

  void _encuadrar(List<LatLng> pts) {
    if (!_listo || pts.isEmpty) return;
    if (pts.length == 1) {
      _ctrl.move(pts.first, max(_ctrl.camera.zoom, 16.0));
      return;
    }
    final bounds = LatLngBounds.fromPoints(pts);
    // Si todos los puntos caen casi en el mismo sitio, evita zoom excesivo.
    final dLat = (bounds.north - bounds.south).abs();
    final dLon = (bounds.east - bounds.west).abs();
    if (dLat < 0.0004 && dLon < 0.0004) {
      _ctrl.move(bounds.center, 16.5);
      return;
    }
    _ctrl.fitCamera(CameraFit.bounds(bounds: bounds, padding: const EdgeInsets.all(36), maxZoom: 17.5));
  }

  @override
  void didUpdateWidget(covariant MapaPuntual oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_listo && _seguir && widget.ubicacionActual != null) {
      final prev = oldWidget.ubicacionActual;
      final curr = widget.ubicacionActual!;
      if (prev == null || prev.latitude != curr.latitude || prev.longitude != curr.longitude) {
        _ctrl.move(curr, max(_ctrl.camera.zoom, 15.8));
      }
    }
    if (_listo && widget.encuadreForzado != null && widget.encuadreForzado != oldWidget.encuadreForzado) {
      _encuadrar(widget.encuadreForzado!);
    }
    if (_listo && widget.zonaCentro != null && widget.zonaCentro != oldWidget.zonaCentro) {
      _ctrl.move(widget.zonaCentro!, 15.2);
    }
  }

  @override
  Widget build(BuildContext context) {
    final circulos = <CircleMarker>[
      if (widget.zonaCentro != null)
        CircleMarker(
          point: widget.zonaCentro!,
          radius: 250,
          useRadiusInMeter: true,
          color: verdePuntual.withValues(alpha: 0.16),
          borderColor: verdePuntual,
          borderStrokeWidth: 2,
        ),
      if (widget.ubicacionActual != null && widget.precisionMetros != null && widget.precisionMetros! > 0)
        CircleMarker(
          point: widget.ubicacionActual!,
          radius: widget.precisionMetros!.clamp(4, 150),
          useRadiusInMeter: true,
          color: azulPuntual.withValues(alpha: 0.14),
          borderColor: azulPuntual.withValues(alpha: 0.45),
          borderStrokeWidth: 1.2,
        ),
    ];

    final polilineas = <Polyline>[
      for (final t in widget.trazos)
        if (t.puntos.length >= 2)
          Polyline(
            points: t.puntos,
            color: t.color,
            strokeWidth: t.resaltado ? t.grosor + 3 : t.grosor,
            borderColor: Colors.white.withValues(alpha: t.resaltado ? 0.98 : 0.9),
            borderStrokeWidth: t.resaltado ? 3.5 : 2.2,
            pattern: t.punteado ? StrokePattern.dashed(segments: const [8, 6]) : const StrokePattern.solid(),
          ),
    ];

    final marcadores = <Marker>[
      for (final p in widget.pines)
        Marker(
          point: p.punto,
          width: p.etiqueta != null ? 150 : 34,
          height: p.etiqueta != null ? 54 : 34,
          alignment: p.etiqueta != null ? const Alignment(0, -0.52) : Alignment.center,
          child: _MarcadorPin(pin: p),
        ),
      if (widget.zonaCentro != null)
        Marker(
          point: widget.zonaCentro!,
          width: 28,
          height: 28,
          child: Container(
            decoration: BoxDecoration(
              color: verdePuntual,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 2.5),
            ),
            child: const Icon(Icons.home_outlined, size: 14, color: Colors.white),
          ),
        ),
      if (widget.ubicacionActual != null)
        Marker(
          point: widget.ubicacionActual!,
          width: 44,
          height: 44,
          child: _MarcadorVivo(rumboGrados: widget.rumboGrados),
        ),
    ];

    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: mapaFondoPuntual,
          border: Border.all(color: lineaPuntual, width: 1.2),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Stack(
          children: [
            FlutterMap(
              mapController: _ctrl,
              options: MapOptions(
                initialCenter: _centroPorDefecto(),
                initialZoom: widget.zoomInicial,
                minZoom: 12,
                maxZoom: 18.5,
                backgroundColor: mapaFondoPuntual,
                interactionOptions: InteractionOptions(
                  flags: widget.interactivo
                      ? InteractiveFlag.drag | InteractiveFlag.pinchZoom | InteractiveFlag.doubleTapZoom | InteractiveFlag.scrollWheelZoom
                      : InteractiveFlag.none,
                ),
                onMapReady: () {
                  _listo = true;
                  if (widget.encuadrarAlInicio && !_encuadrado) {
                    _encuadrado = true;
                    final pts = _todosLosPuntos();
                    if (pts.isNotEmpty) _encuadrar(pts);
                  }
                },
                onPositionChanged: (_, hasGesture) {
                  if (hasGesture && _seguir) {
                    setState(() => _seguir = false);
                  }
                },
              ),
              children: [
                // 1. Respaldo 100 % offline: red vial real de Huancayo (siempre lista bajo las teselas).
                if (widget.red != null) _CapaRedOffline(red: widget.red!, mostrarEtiquetas: !_usarOsm),
                // 2. Teselas OpenStreetMap (cuando hay señal y el usuario eligió vista OSM).
                if (_usarOsm)
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'pe.codejam.puntual_bitacora',
                    maxNativeZoom: 19,
                    evictErrorTileStrategy: EvictErrorTileStrategy.dispose,
                    errorTileCallback: (_, _, _) {},
                  ),
                // 3. Zonas / precisión GPS.
                if (circulos.isNotEmpty) CircleLayer(circles: circulos),
                // 4. Recorrido y tramos.
                if (polilineas.isNotEmpty) PolylineLayer(polylines: polilineas),
                // 5. Pines y ubicación actual.
                if (marcadores.isNotEmpty) MarkerLayer(markers: marcadores),
              ],
            ),
            // Atribución discreta arriba a la izquierda o abajo a la izquierda.
            Positioned(
              left: 8,
              bottom: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                decoration: BoxDecoration(
                  color: superficiePuntual.withValues(alpha: 0.9),
                  borderRadius: BorderRadius.circular(5),
                  border: Border.all(color: lineaPuntual),
                ),
                child: Text(
                  _usarOsm ? '© OSM · respaldo UPLA' : 'RED OFFLINE HUANCAYO',
                  style: estiloMono(size: 9, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 0.6),
                ),
              ),
            ),
            // Controles flotantes minimalistas estilo Puntual.
            if (widget.mostrarControles)
              Positioned(
                top: 10,
                right: 10,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    _BotonMapa(
                      etiqueta: _usarOsm ? 'OSM' : 'RED',
                      icono: _usarOsm ? Icons.map_outlined : Icons.hub_outlined,
                      activo: !_usarOsm,
                      onTap: () => setState(() => _usarOsm = !_usarOsm),
                    ),
                    if (widget.ubicacionActual != null) ...[
                      const SizedBox(height: 6),
                      _BotonMapa(
                        icono: _seguir ? Icons.gps_fixed : Icons.my_location,
                        activo: _seguir,
                        onTap: () {
                          setState(() => _seguir = true);
                          if (_listo && widget.ubicacionActual != null) {
                            _ctrl.move(widget.ubicacionActual!, max(_ctrl.camera.zoom, 16.0));
                          }
                        },
                      ),
                    ],
                    if (_todosLosPuntos().length >= 2) ...[
                      const SizedBox(height: 6),
                      _BotonMapa(
                        icono: Icons.fit_screen,
                        onTap: () {
                          setState(() => _seguir = false);
                          _encuadrar(_todosLosPuntos());
                        },
                      ),
                    ],
                    if (widget.alExpandir != null) ...[
                      const SizedBox(height: 6),
                      _BotonMapa(
                        icono: widget.expandido ? Icons.fullscreen_exit : Icons.fullscreen,
                        onTap: widget.alExpandir!,
                      ),
                    ],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Construye los trazos coloreados de un recorrido a partir de puntos GPS y tramos detectados o editados.
List<TrazoMapa> trazosDeRecorrido(List<PuntoGps> puntos, List<Tramo> tramos, {int? tramoResaltado}) {
  if (puntos.length < 2) return const [];
  if (tramos.isEmpty) {
    return [
      TrazoMapa(
        puntos: [for (final p in puntos) LatLng(p.lat, p.lon)],
        color: verdePuntual,
        grosor: 5,
      ),
    ];
  }
  final resultado = <TrazoMapa>[];
  for (var k = 0; k < tramos.length; k++) {
    final t = tramos[k];
    final seg = <LatLng>[];
    for (final p in puntos) {
      final h = hhmmss(p.t);
      if (h.compareTo(t.inicio) >= 0 && h.compareTo(t.fin) <= 0) {
        seg.add(LatLng(p.lat, p.lon));
      }
    }
    if (seg.length < 2) {
      seg
        ..clear()
        ..add(LatLng(t.desde['lat']!, t.desde['lon']!))
        ..add(LatLng(t.hasta['lat']!, t.hasta['lon']!));
    }
    resultado.add(
      TrazoMapa(
        puntos: seg,
        color: colorTramo[t.tipo] ?? verdePuntual,
        grosor: t.tipo == 'vehiculo' ? 5.5 : 4.2,
        resaltado: tramoResaltado == k,
        punteado: t.tipo == 'pie',
      ),
    );
  }
  return resultado;
}

/// Construye trazos coloreados en tiempo real a partir de puntos filtrados y [TramoDetectado].
List<TrazoMapa> trazosEnVivo(List<PuntoGps> puntos, List<TramoDetectado> detectados) {
  if (puntos.length < 2) return const [];
  if (detectados.isEmpty) {
    return [
      TrazoMapa(
        puntos: [for (final p in puntos) LatLng(p.lat, p.lon)],
        color: verdePuntual,
        grosor: 5,
      ),
    ];
  }
  return [
    for (final d in detectados)
      if (d.hasta > d.desde)
        TrazoMapa(
          puntos: [for (var i = d.desde; i <= d.hasta; i++) LatLng(puntos[i].lat, puntos[i].lon)],
          color: colorTramo[d.tipo.name] ?? verdePuntual,
          grosor: d.tipo == TipoTramo.vehiculo ? 5.5 : 4.2,
          punteado: d.tipo == TipoTramo.pie,
        ),
  ];
}

/// Capa vectorial ultra rápida que dibuja las 9 668 vías reales de Huancayo en un solo CustomPaint
/// usando la cámara de FlutterMap, con recorte por viewport.
class _CapaRedOffline extends StatelessWidget {
  final MapaOffline red;
  final bool mostrarEtiquetas;
  const _CapaRedOffline({required this.red, required this.mostrarEtiquetas});

  @override
  Widget build(BuildContext context) {
    final camera = MapCamera.of(context);
    return IgnorePointer(
      child: RepaintBoundary(
        child: CustomPaint(
          size: Size.infinite,
          painter: _PintorRedOffline(red, camera, mostrarEtiquetas),
        ),
      ),
    );
  }
}

class _PintorRedOffline extends CustomPainter {
  final MapaOffline red;
  final MapCamera camera;
  final bool mostrarEtiquetas;
  _PintorRedOffline(this.red, this.camera, this.mostrarEtiquetas);

  @override
  void paint(Canvas canvas, Size size) {
    final bounds = camera.visibleBounds;
    final z = camera.zoom;
    final pathPeatonal = Path();
    final pathLocal = Path();
    final pathPrincipal = Path();

    for (final v in red.vias) {
      if (v.maxLat < bounds.south || v.minLat > bounds.north || v.maxLon < bounds.west || v.minLon > bounds.east) {
        continue;
      }
      if (v.clase == 0 && z < 14.2) continue;
      if (v.clase == 1 && z < 13.0) continue;
      final destino = v.clase == 2
          ? pathPrincipal
          : v.clase == 1
              ? pathLocal
              : pathPeatonal;
      final p0 = camera.latLngToScreenOffset(v.puntos.first);
      destino.moveTo(p0.dx, p0.dy);
      for (var i = 1; i < v.puntos.length; i++) {
        final pi = camera.latLngToScreenOffset(v.puntos[i]);
        destino.lineTo(pi.dx, pi.dy);
      }
    }

    final escalaAncho = ((z - 12) / 4).clamp(0.6, 1.8);
    if (z >= 14.2) {
      canvas.drawPath(
        pathPeatonal,
        Paint()
          ..color = const Color(0xFFB6C7A4)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.1 * escalaAncho
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
    }
    if (z >= 13.0) {
      canvas.drawPath(
        pathLocal,
        Paint()
          ..color = const Color(0xFFC5CCC1)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5 * escalaAncho
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
    }
    canvas.drawPath(
      pathPrincipal,
      Paint()
        ..color = const Color(0xFF96A398)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.8 * escalaAncho
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

    // Lugares de referencia (universidades en morado, paraderos en ámbar).
    for (final l in red.lugares) {
      if (!bounds.contains(l.punto)) continue;
      final o = camera.latLngToScreenOffset(l.punto);
      if (l.tipo == 'u') {
        canvas.drawCircle(o, 5.5, Paint()..color = Colors.white);
        canvas.drawCircle(o, 4, Paint()..color = moradoPuntual);
        if (mostrarEtiquetas && l.nombre.isNotEmpty && z >= 13.6) {
          _dibujarEtiqueta(canvas, l.nombre, o + const Offset(7, -7), moradoPuntual, bold: true);
        }
      } else if (l.tipo == 'p' && z >= 14.5) {
        canvas.drawCircle(o, 3, Paint()..color = ambarPuntual);
      }
    }

    // Nombres de avenidas principales cuando estamos en modo offline o antes de que carguen teselas.
    if (mostrarEtiquetas && z >= 14.0) {
      final ocupados = <Rect>[];
      for (final c in red.calles) {
        if (!bounds.contains(c.punto)) continue;
        final o = camera.latLngToScreenOffset(c.punto);
        final tp = TextPainter(
          text: TextSpan(
            text: c.nombre,
            style: const TextStyle(
              fontFamily: fuenteTexto,
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: Color(0xFF3E4B45),
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        final rect = Rect.fromLTWH(o.dx - tp.width / 2 - 4, o.dy - tp.height / 2 - 2, tp.width + 8, tp.height + 4);
        if (ocupados.any((r) => r.overlaps(rect))) continue;
        ocupados.add(rect);
        canvas.drawRRect(
          RRect.fromRectAndRadius(rect, const Radius.circular(3)),
          Paint()..color = mapaFondoPuntual.withValues(alpha: 0.85),
        );
        tp.paint(canvas, Offset(rect.left + 4, rect.top + 2));
      }
    }
  }

  void _dibujarEtiqueta(Canvas canvas, String texto, Offset o, Color color, {bool bold = false}) {
    final tp = TextPainter(
      text: TextSpan(
        text: texto,
        style: TextStyle(
          fontFamily: fuenteTexto,
          fontSize: 10.5,
          fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
          color: color,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: 160);
    final rect = Rect.fromLTWH(o.dx - 3, o.dy - 1, tp.width + 6, tp.height + 2);
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(4)),
      Paint()..color = superficiePuntual.withValues(alpha: 0.9),
    );
    tp.paint(canvas, o);
  }

  @override
  bool shouldRepaint(covariant _PintorRedOffline old) =>
      old.camera.center != camera.center ||
      old.camera.zoom != camera.zoom ||
      old.camera.rotation != camera.rotation ||
      old.mostrarEtiquetas != mostrarEtiquetas;
}

class _BotonMapa extends StatelessWidget {
  final IconData icono;
  final String? etiqueta;
  final bool activo;
  final VoidCallback onTap;
  const _BotonMapa({required this.icono, this.etiqueta, this.activo = false, required this.onTap});

  @override
  Widget build(BuildContext context) => Material(
        color: activo ? tintaPuntual : superficiePuntual.withValues(alpha: 0.95),
        elevation: 1,
        borderRadius: BorderRadius.circular(9),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(9),
          child: Container(
            padding: EdgeInsets.symmetric(horizontal: etiqueta != null ? 9 : 8, vertical: 8),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(9),
              border: Border.all(color: activo ? tintaPuntual : lineaPuntual, width: 1.1),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icono, size: 17, color: activo ? papelPuntual : tintaPuntual),
                if (etiqueta != null) ...[
                  const SizedBox(width: 4),
                  Text(
                    etiqueta!,
                    style: estiloMono(size: 10, weight: FontWeight.w700, color: activo ? papelPuntual : tintaPuntual),
                  ),
                ],
              ],
            ),
          ),
        ),
      );
}

class _MarcadorPin extends StatelessWidget {
  final PinMapa pin;
  const _MarcadorPin({required this.pin});

  @override
  Widget build(BuildContext context) {
    final radio = pin.grande ? 26.0 : 20.0;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (pin.etiqueta != null && pin.etiqueta!.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(bottom: 3),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: tintaPuntual,
              borderRadius: BorderRadius.circular(4),
              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 4, offset: Offset(0, 1))],
            ),
            child: Text(
              pin.etiqueta!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: estiloMono(size: 9.5, weight: FontWeight.w700, color: papelPuntual),
            ),
          ),
        Container(
          width: radio,
          height: radio,
          decoration: BoxDecoration(
            color: pin.color,
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 2.5),
            boxShadow: const [BoxShadow(color: Color(0x44000000), blurRadius: 5, offset: Offset(0, 2))],
          ),
          child: pin.icono != null ? Icon(pin.icono, size: pin.grande ? 14 : 11, color: Colors.white) : null,
        ),
      ],
    );
  }
}

class _MarcadorVivo extends StatelessWidget {
  final double? rumboGrados;
  const _MarcadorVivo({this.rumboGrados});

  @override
  Widget build(BuildContext context) => Stack(
        alignment: Alignment.center,
        children: [
          const PuntoPulsante(color: azulPuntual, lado: 22),
          Container(
            width: 18,
            height: 18,
            decoration: BoxDecoration(
              color: azulPuntual,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 3),
            ),
          ),
          if (rumboGrados != null && rumboGrados! > 0)
            Transform.rotate(
              angle: rumboGrados! * pi / 180,
              child: const Align(
                alignment: Alignment.topCenter,
                child: Icon(Icons.navigation, size: 13, color: tintaPuntual),
              ),
            ),
        ],
      );
}
