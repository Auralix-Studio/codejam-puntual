// Revisión de un viaje grabado: mapa híbrido interactivo (OSM + red offline de Huancayo) con el
// recorrido coloreado por tramo, barra proporcional de tiempos y edición de cada tramo (vehículo,
// línea, lugar de bajada/espera y opción de mapear la línea).
// Responsable del módulo de datos: Maricielo Cerrón.
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import 'logo.dart';
import 'mapa_puntual.dart';
import 'modelo.dart';
import 'tema.dart';
import 'tramos.dart';

class ResultadoRevision {
  final Viaje viaje;
  final List<LineaMapeada> lineas; // líneas que se guardan a partir de tramos del viaje
  ResultadoRevision(this.viaje, this.lineas);
}

class PantallaRevision extends StatefulWidget {
  final Bitacora b;
  final Viaje viaje;
  final MapaOffline? red;
  const PantallaRevision({super.key, required this.b, required this.viaje, this.red});
  @override
  State<PantallaRevision> createState() => _PantallaRevisionState();
}

class _PantallaRevisionState extends State<PantallaRevision> {
  late final Viaje v = widget.viaje;
  late final incidentes = TextEditingController(text: v.incidentes ?? '');

  /// Tramos en vehículo que también se guardan como línea: índice del tramo → frecuencia.
  final comoLinea = <int, int>{};
  int? tramoActivo;
  List<LatLng>? encuadreForzado;
  bool mapaExpandido = false;
  String? error;

  @override
  void dispose() {
    incidentes.dispose();
    super.dispose();
  }

  /// Índices del recorrido que caen dentro del tramo k (por su hora).
  (int, int) indicesDe(int k) {
    final t = v.tramos[k];
    var desde = -1;
    var hasta = -1;
    for (var i = 0; i < v.recorrido.length; i++) {
      final h = hhmmss(v.recorrido[i].t);
      if (h.compareTo(t.inicio) >= 0 && h.compareTo(t.fin) <= 0) {
        if (desde == -1) desde = i;
        hasta = i;
      }
    }
    return (max(desde, 0), max(hasta, 0));
  }

  void enfocarTramo(int k) {
    final (d, h) = indicesDe(k);
    final pts = <LatLng>[];
    if (v.recorrido.isNotEmpty && h > d) {
      for (var i = d; i <= h; i++) {
        pts.add(LatLng(v.recorrido[i].lat, v.recorrido[i].lon));
      }
    } else {
      final t = v.tramos[k];
      pts.add(LatLng(t.desde['lat']!, t.desde['lon']!));
      pts.add(LatLng(t.hasta['lat']!, t.hasta['lon']!));
    }
    setState(() {
      tramoActivo = k;
      encuadreForzado = pts;
    });
  }

  /// Une el tramo k con el siguiente (cuando la app cortó de más).
  void unir(int k) => setState(() {
        final a = v.tramos[k];
        final b = v.tramos.removeAt(k + 1);
        a.fin = b.fin;
        a.hasta = b.hasta;
        a.metros += b.metros;
        if (a.tipo == 'vehiculo') a.lugar = b.lugar ?? a.lugar;
        comoLinea.clear();
        tramoActivo = k;
      });

  void guardar() {
    for (final t in v.tramos) {
      if (t.tipo != 'vehiculo') {
        t.vehiculo = null;
        t.linea = null;
      } else {
        t.vehiculo ??= 'taxi';
        if (!usaLinea(t.vehiculo)) t.linea = null;
        if (usaLinea(t.vehiculo) && (t.linea == null || t.linea!.trim().isEmpty)) {
          return setState(() => error = 'Escribe la línea del tramo en ${nombresVehiculo[t.vehiculo]}.');
        }
      }
    }
    if (v.recorrido.length >= 2) {
      v.salida = hhmmss(v.recorrido.first.t).substring(0, 5);
      v.llegada = hhmmss(v.recorrido.last.t).substring(0, 5);
    }
    if (v.llegada.compareTo(v.salida) <= 0) return setState(() => error = 'El viaje duró menos de un minuto.');
    v.resumirTramos();
    v.incidentes = incidentes.text.trim();
    final lineas = <LineaMapeada>[];
    comoLinea.forEach((k, frecuencia) {
      final (d, h) = indicesDe(k);
      if (h > d) lineas.add(LineaMapeada.deTramo(v.tramos[k].linea!.trim(), frecuencia, v.recorrido, d, h));
    });
    Navigator.pop(context, ResultadoRevision(v, lineas));
  }

  List<PinMapa> _pinesMapa() {
    final pines = <PinMapa>[];
    if (v.recorrido.isNotEmpty) {
      pines.add(PinMapa(
        punto: LatLng(v.recorrido.first.lat, v.recorrido.first.lon),
        etiqueta: 'Salida ${v.salida}',
        color: tintaPuntual,
        icono: Icons.play_arrow,
        grande: true,
      ));
      pines.add(PinMapa(
        punto: LatLng(v.recorrido.last.lat, v.recorrido.last.lon),
        etiqueta: 'Llegada ${v.llegada}',
        color: moradoPuntual,
        icono: Icons.flag,
        grande: true,
      ));
    }
    for (final t in v.tramos.where((t) => t.tipo == 'vehiculo')) {
      pines.add(PinMapa(
        punto: LatLng(t.desde['lat']!, t.desde['lon']!),
        etiqueta: 'Subida',
        color: verdePuntual,
        icono: iconoVehiculo(t.vehiculo),
      ));
      pines.add(PinMapa(
        punto: LatLng(t.hasta['lat']!, t.hasta['lon']!),
        etiqueta: (t.lugar != null && t.lugar!.trim().isNotEmpty) ? t.lugar!.trim() : 'Bajada',
        color: azulPuntual,
        icono: Icons.directions_walk,
      ));
    }
    return pines;
  }

  @override
  Widget build(BuildContext context) {
    final totalMetros = v.recorrido.length >= 2 ? metrosEntre(v.recorrido, 0, v.recorrido.length - 1) : 0.0;
    final totalSeg = v.tramos.fold<int>(0, (s, t) => s + max(0, t.segundos));
    final totalMin = totalSeg > 0 ? (totalSeg / 60).round() : 0;
    final sugerencias = [for (final l in widget.b.lineas) l.nombre];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Revisa tu viaje'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton(
              onPressed: guardar,
              style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 14)),
              child: const Text('Guardar'),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 36),
        children: [
          if (v.recorrido.length >= 2) ...[
            SizedBox(
              height: mapaExpandido ? MediaQuery.of(context).size.height * 0.62 : 250,
              child: MapaPuntual(
                red: widget.red,
                trazos: trazosDeRecorrido(v.recorrido, v.tramos, tramoResaltado: tramoActivo),
                pines: _pinesMapa(),
                encuadrarAlInicio: true,
                encuadreForzado: encuadreForzado,
                expandido: mapaExpandido,
                alExpandir: () => setState(() => mapaExpandido = !mapaExpandido),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                for (final e in colorTramo.entries) ...[
                  Container(
                    width: 14,
                    height: 4,
                    decoration: BoxDecoration(color: e.value, borderRadius: BorderRadius.circular(2)),
                  ),
                  const SizedBox(width: 5),
                  Text(nombresTipo[e.key]!, style: estiloMono(size: 10.5, weight: FontWeight.w700, color: tenuePuntual)),
                  const SizedBox(width: 14),
                ],
              ],
            ),
            const SizedBox(height: 10),
          ],
          TarjetaPuntual(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Rotulo('RESUMEN DEL RECORRIDO', acento: v.fecha),
                    Ficha('${v.salida} → ${v.llegada}', fondo: tintaPuntual),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: MetricaPuntual(valor: '$totalMin min', etiqueta: 'Duración', colorValor: verdePuntual)),
                    Expanded(child: MetricaPuntual(valor: '${(totalMetros / 1000).toStringAsFixed(2)} km', etiqueta: 'Distancia')),
                    Expanded(child: MetricaPuntual(valor: '${v.tramos.length}', etiqueta: 'Tramos')),
                  ],
                ),
                if (v.tramos.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  BarraTramos(tramos: v.tramos, altura: 9),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: v.clase,
            decoration: const InputDecoration(labelText: 'Clase destino'),
            items: [
              for (final c in widget.b.clases)
                DropdownMenuItem(value: c.id, child: Text('${c.curso} (${dias[c.dia]} ${c.hora})', overflow: TextOverflow.ellipsis)),
            ],
            onChanged: (x) => setState(() => v.clase = x!),
          ),
          const SizedBox(height: 18),
          const Rotulo('Tramos detectados', acento: 'GPS'),
          const SizedBox(height: 4),
          Text(
            'Toca un tramo para ubicarlo en el mapa y corrige el vehículo, la línea o dónde bajaste.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 10),
          for (var k = 0; k < v.tramos.length; k++) ...[
            _TarjetaTramo(
              key: ValueKey(v.tramos[k]),
              indice: k,
              tramo: v.tramos[k],
              activo: tramoActivo == k,
              modoHabitual: widget.b.modo,
              lineasMapeadas: sugerencias,
              mapearComoLinea: comoLinea.containsKey(k),
              frecuenciaLinea: comoLinea[k] ?? 10,
              puedeUnir: k + 1 < v.tramos.length,
              alEnfocar: () => enfocarTramo(k),
              alCambiar: () => setState(() {}),
              alCambiarMapear: (activo, freq) => setState(() {
                if (activo) {
                  comoLinea[k] = freq;
                } else {
                  comoLinea.remove(k);
                }
              }),
              alUnir: () => unir(k),
            ),
            const SizedBox(height: 10),
          ],
          const SizedBox(height: 8),
          const Rotulo('Condiciones del viaje'),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: [for (final l in lluvias) ButtonSegment(value: l, label: Text(nombresLluvia[l]!))],
            selected: {v.lluvia},
            onSelectionChanged: (s) => setState(() => v.lluvia = s.first),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: incidentes,
            decoration: const InputDecoration(labelText: 'Incidentes (tráfico, obra, desvío…)'),
          ),
          if (error != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: TarjetaPuntual(
                fondo: const Color(0xFFF8E1DE),
                borde: rojoPuntual,
                padding: const EdgeInsets.all(10),
                child: Text(error!, style: const TextStyle(color: rojoPuntual, fontWeight: FontWeight.w700)),
              ),
            ),
          const SizedBox(height: 18),
          FilledButton.icon(onPressed: guardar, icon: const Icon(Icons.check), label: const Text('Guardar viaje revisado')),
        ],
      ),
    );
  }
}

/// Tarjeta con estado propio para cada tramo: conserva el cursor de los TextEditingController.
class _TarjetaTramo extends StatefulWidget {
  final int indice;
  final Tramo tramo;
  final bool activo;
  final String modoHabitual;
  final List<String> lineasMapeadas;
  final bool mapearComoLinea;
  final int frecuenciaLinea;
  final bool puedeUnir;
  final VoidCallback alEnfocar;
  final VoidCallback alCambiar;
  final void Function(bool activo, int frecuencia) alCambiarMapear;
  final VoidCallback alUnir;

  const _TarjetaTramo({
    super.key,
    required this.indice,
    required this.tramo,
    required this.activo,
    required this.modoHabitual,
    required this.lineasMapeadas,
    required this.mapearComoLinea,
    required this.frecuenciaLinea,
    required this.puedeUnir,
    required this.alEnfocar,
    required this.alCambiar,
    required this.alCambiarMapear,
    required this.alUnir,
  });

  @override
  State<_TarjetaTramo> createState() => _TarjetaTramoState();
}

class _TarjetaTramoState extends State<_TarjetaTramo> {
  late final TextEditingController _linea = TextEditingController(text: widget.tramo.linea ?? '');
  late final TextEditingController _lugar = TextEditingController(text: widget.tramo.lugar ?? '');
  late final TextEditingController _freq = TextEditingController(text: '${widget.frecuenciaLinea}');

  @override
  void didUpdateWidget(covariant _TarjetaTramo oldWidget) {
    super.didUpdateWidget(oldWidget);
    if ((widget.tramo.linea ?? '') != _linea.text) _linea.text = widget.tramo.linea ?? '';
    if ((widget.tramo.lugar ?? '') != _lugar.text) _lugar.text = widget.tramo.lugar ?? '';
  }

  @override
  void dispose() {
    _linea.dispose();
    _lugar.dispose();
    _freq.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tr = widget.tramo;
    final color = colorTramo[tr.tipo] ?? verdePuntual;
    final minutos = (tr.segundos / 60).toStringAsFixed(1);
    final yaMapeada = widget.lineasMapeadas.contains(tr.linea?.trim());

    return TarjetaPuntual(
      acentoIzquierdo: color,
      borde: widget.activo ? tintaPuntual : lineaPuntual,
      grosorBorde: widget.activo ? 1.8 : 1.2,
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: widget.alEnfocar,
            borderRadius: BorderRadius.circular(8),
            child: Row(
              children: [
                Ficha('T${widget.indice + 1}', fondo: color, tinta: Colors.white, icono: iconoTramo[tr.tipo]),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '${tr.inicio.substring(0, 5)} → ${tr.fin.substring(0, 5)}  ·  $minutos min · ${tr.metros.round()} m',
                    style: estiloMono(size: 11.5, weight: FontWeight.w700, color: tintaPuntual),
                  ),
                ),
                Icon(Icons.center_focus_strong, size: 18, color: widget.activo ? verdePuntual : tenuePuntual),
              ],
            ),
          ),
          const SizedBox(height: 10),
          SegmentedButton<String>(
            segments: [for (final e in nombresTipo.entries) ButtonSegment(value: e.key, label: Text(e.value))],
            selected: {tr.tipo},
            onSelectionChanged: (s) {
              tr.tipo = s.first;
              if (tr.tipo == 'vehiculo') tr.vehiculo ??= vehiculoDeModo(widget.modoHabitual);
              widget.alCambiar();
            },
          ),
          if (tr.tipo == 'vehiculo') ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final x in vehiculos)
                  ChoiceChip(
                    avatar: Icon(iconoVehiculo(x), size: 15, color: tr.vehiculo == x ? papelPuntual : tintaPuntual),
                    label: Text(nombresVehiculo[x]!),
                    selected: tr.vehiculo == x,
                    onSelected: (_) {
                      tr.vehiculo = x;
                      widget.alCambiar();
                    },
                  ),
              ],
            ),
            if (usaLinea(tr.vehiculo)) ...[
              const SizedBox(height: 10),
              TextField(
                controller: _linea,
                decoration: const InputDecoration(labelText: 'Línea (ej. Linea 21)'),
                onChanged: (x) {
                  tr.linea = x;
                  widget.alCambiar();
                },
              ),
              if (widget.lineasMapeadas.isNotEmpty) ...[
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    for (final nombre in widget.lineasMapeadas)
                      ActionChip(
                        label: Text(nombre, style: estiloMono(size: 10.5, weight: FontWeight.w700)),
                        onPressed: () {
                          _linea.text = nombre;
                          tr.linea = nombre;
                          widget.alCambiar();
                        },
                      ),
                  ],
                ),
              ],
            ],
            const SizedBox(height: 10),
            TextField(
              controller: _lugar,
              decoration: const InputDecoration(labelText: '¿Dónde bajaste? (ej. Urano, puerta 2)'),
              onChanged: (x) {
                tr.lugar = x;
                widget.alCambiar();
              },
            ),
            if (usaLinea(tr.vehiculo)) ...[
              const SizedBox(height: 6),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                dense: true,
                value: widget.mapearComoLinea,
                onChanged: (x) => widget.alCambiarMapear(x!, max(1, int.tryParse(_freq.text) ?? 10)),
                title: const Text('Usar este tramo para mapear la línea', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                subtitle: widget.mapearComoLinea
                    ? Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Row(
                          children: [
                            const Text('Pasa una cada '),
                            SizedBox(
                              width: 54,
                              child: TextField(
                                controller: _freq,
                                keyboardType: TextInputType.number,
                                textAlign: TextAlign.center,
                                decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 6, vertical: 6)),
                                onChanged: (x) => widget.alCambiarMapear(true, max(1, int.tryParse(x) ?? 10)),
                              ),
                            ),
                            const Text(' min'),
                          ],
                        ),
                      )
                    : Text(
                        yaMapeada
                            ? 'Subida y bajada quedan como paraderos.'
                            : 'Esta línea aún no está mapeada: márcalo o el viaje no entrará en la validación.',
                        style: TextStyle(color: yaMapeada ? tenuePuntual : naranjaPuntual, fontSize: 12),
                      ),
              ),
            ],
          ],
          if (tr.tipo == 'espera') ...[
            const SizedBox(height: 10),
            TextField(
              controller: _lugar,
              decoration: const InputDecoration(labelText: '¿Dónde esperaste? (paradero, esquina)'),
              onChanged: (x) {
                tr.lugar = x;
                widget.alCambiar();
              },
            ),
          ],
          if (widget.puedeUnir)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: widget.alUnir,
                icon: const Icon(Icons.merge_type, size: 18),
                label: const Text('Unir con el siguiente'),
              ),
            ),
        ],
      ),
    );
  }
}
