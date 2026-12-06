// Graba el recorrido del viaje en curso con el GPS del teléfono.
// En Android usa un servicio en primer plano (la notificación «Puntual está grabando tu viaje»), así
// el GPS sigue funcionando con la pantalla apagada y el teléfono en el bolsillo.
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import 'tramos.dart';

class Grabador {
  StreamSubscription<Position>? _gps;
  final _avisos = StreamController<PuntoGps>.broadcast();
  double? ultimaVelocidadMs;
  double? ultimoRumbo;

  /// Cada punto nuevo (para redibujar la pantalla).
  Stream<PuntoGps> get puntos => _avisos.stream;
  bool get grabando => _gps != null;

  /// Pide los permisos. Devuelve un mensaje de error, o null si se puede grabar.
  static Future<String?> prepararPermisos() async {
    if (!await Geolocator.isLocationServiceEnabled()) return 'Activa la ubicación (GPS) del teléfono.';
    var permiso = await Geolocator.checkPermission();
    if (permiso == LocationPermission.denied) permiso = await Geolocator.requestPermission();
    if (permiso == LocationPermission.denied || permiso == LocationPermission.deniedForever) {
      return 'Sin permiso de ubicación no se puede grabar el recorrido.';
    }
    return null;
  }

  LocationSettings _ajustes() {
    if (!kIsWeb && Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.best,
        distanceFilter: 0,
        intervalDuration: const Duration(seconds: 2),
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'Puntual está grabando tu viaje',
          notificationText: 'Toca «Llegué» en la app al llegar al aula.',
          enableWakeLock: true,
          setOngoing: true,
        ),
      );
    }
    return const LocationSettings(accuracy: LocationAccuracy.best, distanceFilter: 0);
  }

  /// Empieza a grabar. [alPunto] recibe cada punto (para guardarlo en el viaje en curso).
  void empezar(void Function(PuntoGps p) alPunto) {
    if (_gps != null) return;
    _gps = Geolocator.getPositionStream(locationSettings: _ajustes()).listen(
      (pos) {
        if (pos.speed >= 0) ultimaVelocidadMs = pos.speed;
        if (pos.heading >= 0) ultimoRumbo = pos.heading;
        final p = PuntoGps(pos.latitude, pos.longitude, pos.timestamp.millisecondsSinceEpoch, pos.accuracy);
        alPunto(p);
        _avisos.add(p);
      },
      onError: (_) {},
    );
  }

  Future<void> detener() async {
    await _gps?.cancel();
    _gps = null;
    ultimaVelocidadMs = null;
    ultimoRumbo = null;
  }
}
