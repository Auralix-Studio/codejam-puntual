// Buscador de calles y lugares para elegir desde dónde se sale. Usa los nombres de la red vial que ya
// entrega el servidor (/api/mapa, OpenStreetMap): no depende de ningún servicio externo.
// También guarda en el teléfono la casa y las preferencias del viaje. Responsable: Jhonstyn Vega.
import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

class Lugar {
  final String nombre;
  final String tipo; // calle, universidad, paradero, estacionamiento
  final LatLng punto;
  const Lugar(this.nombre, this.tipo, this.punto);
}

IconData iconoLugar(String tipo) => switch (tipo) {
      'universidad' => Icons.school_rounded,
      'paradero' => Icons.directions_bus_rounded,
      'estacionamiento' => Icons.local_parking_rounded,
      _ => Icons.signpost_rounded,
    };

/// Minúsculas y sin tildes, para que «jiron junin» encuentre «Jirón Junín».
String normalizar(String s) {
  const de = 'áéíóúüñàèìòù';
  const a = 'aeiouunaeiou';
  final b = StringBuffer();
  for (final c in s.toLowerCase().split('')) {
    final i = de.indexOf(c);
    b.write(i >= 0 ? a[i] : c);
  }
  return b.toString().replaceAll(RegExp(r'[^a-z0-9 ]'), ' ').replaceAll(RegExp(r'\s+'), ' ').trim();
}

const _abreviaturas = {'av': 'avenida', 'jr': 'jiron', 'psje': 'pasaje', 'pje': 'pasaje', 'ca': 'calle', 'prol': 'prolongacion'};

/// Índice de lugares: cada calle con nombre una sola vez (en el punto medio de su tramo central) y los
/// lugares conocidos del mapa (universidades, paraderos, estacionamientos).
List<Lugar> indiceDeLugares(Mapa m) {
  final porCalle = <String, List<TramoMapa>>{};
  for (final t in m.tramos) {
    if (t.nombre.trim().isEmpty || t.clase == 'peatonal') continue;
    porCalle.putIfAbsent(t.nombre.trim(), () => []).add(t);
  }
  return [
    for (final l in m.lugares) Lugar(l.nombre, l.tipo, l.punto),
    for (final e in porCalle.entries)
      Lugar(e.key, 'calle', e.value[e.value.length ~/ 2].puntos[e.value[e.value.length ~/ 2].puntos.length ~/ 2]),
  ];
}

/// Busca por palabras: cada palabra escrita debe empezar alguna palabra del nombre («av giral» → Avenida Giráldez).
List<Lugar> buscarLugares(List<Lugar> indice, String consulta, {int maximo = 8}) {
  final palabras = [for (final p in normalizar(consulta).split(' ')) if (p.isNotEmpty) _abreviaturas[p] ?? p];
  if (palabras.isEmpty) return const [];
  final encontrados = <(int, Lugar)>[];
  for (final l in indice) {
    final nombre = normalizar(l.nombre);
    final suyas = nombre.split(' ');
    if (!palabras.every((p) => suyas.any((s) => s.startsWith(p)))) continue;
    // Primero los que empiezan igual, luego lugares conocidos antes que calles, luego los nombres cortos.
    final puntaje = (nombre.startsWith(palabras.first) ? 0 : 1000) + (l.tipo == 'calle' ? 100 : 0) + nombre.length;
    encontrados.add((puntaje, l));
  }
  encontrados.sort((a, b) => a.$1.compareTo(b.$1));
  return [for (final e in encontrados.take(maximo)) e.$2];
}

// --- Preferencias del viaje, guardadas en el teléfono -------------------------------------------

class Preferencias {
  LatLng? casa;
  String? destino;
  String? entrada; // hh:mm
  String? modo;

  static Future<Preferencias> cargar() async {
    final p = await SharedPreferences.getInstance();
    final lat = p.getDouble('casa_lat'), lon = p.getDouble('casa_lon');
    return Preferencias()
      ..casa = lat != null && lon != null ? LatLng(lat, lon) : null
      ..destino = p.getString('destino')
      ..entrada = p.getString('entrada')
      ..modo = p.getString('modo');
  }

  Future<void> guardarCasa(LatLng? punto) async {
    casa = punto;
    final p = await SharedPreferences.getInstance();
    if (punto == null) {
      await p.remove('casa_lat');
      await p.remove('casa_lon');
    } else {
      await p.setDouble('casa_lat', punto.latitude);
      await p.setDouble('casa_lon', punto.longitude);
    }
  }

  Future<void> guardarViaje({required String destino, required String entrada, required String modo}) async {
    this.destino = destino;
    this.entrada = entrada;
    this.modo = modo;
    final p = await SharedPreferences.getInstance();
    await p.setString('destino', destino);
    await p.setString('entrada', entrada);
    await p.setString('modo', modo);
  }
}
