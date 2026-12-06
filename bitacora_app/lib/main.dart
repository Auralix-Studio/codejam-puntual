// Puntual · Bitácora: app para registrar viajes reales con su recorrido GPS, mapa en vivo
// (OpenStreetMap + red vial real de Huancayo offline), bitácora de aprendizaje y líneas de combi.
// Todo se guarda en el teléfono sin internet; al final se exporta un JSON que se carga en puntual.db
// con «npm run bitacora». Responsable del módulo de datos: Maricielo Cerrón.
import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import 'almacen.dart';
import 'grabador.dart';
import 'logo.dart';
import 'mapa_puntual.dart';
import 'modelo.dart';
import 'revision.dart';
import 'tema.dart';
import 'tramos.dart';

void main() => runApp(const AppBitacora());

class AppBitacora extends StatelessWidget {
  const AppBitacora({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Puntual · Bitácora',
        debugShowCheckedModeBanner: false,
        theme: temaPuntual(),
        home: const Inicio(),
      );
}

class Inicio extends StatefulWidget {
  const Inicio({super.key});
  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  Bitacora? b;
  Catalogo? cat;
  MapaOffline? red;
  LatLng? ubicacionInicial;
  int pestana = 0;
  final grabador = Grabador();
  int _sinGuardar = 0;

  @override
  void initState() {
    super.initState();
    () async {
      final datos = await Almacen.cargar();
      final c = await Almacen.catalogo();
      MapaOffline? m;
      try {
        m = await MapaOffline.cargar();
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        b = datos;
        cat = c;
        red = m;
        if (datos.alias.isEmpty) pestana = 4; // primera vez: empezar por el perfil
      });
      // Si la app se cerró en pleno viaje, sigue grabando donde quedó.
      if (datos.enCurso != null) _grabar();
    }();
  }

  @override
  void dispose() {
    grabador.detener();
    super.dispose();
  }

  /// Aplica un cambio, redibuja y guarda en el teléfono.
  Future<void> cambiar(void Function(Bitacora b) f) async {
    setState(() => f(b!));
    await Almacen.guardar(b!);
  }

  /// Cada punto GPS se agrega al viaje en curso; se guarda en el teléfono cada 5 puntos.
  void _grabar() {
    Geolocator.getLastKnownPosition().then((pos) {
      if (pos != null && mounted) {
        setState(() => ubicacionInicial = LatLng(pos.latitude, pos.longitude));
      }
    }).catchError((_) {});
    grabador.empezar((p) {
      final e = b?.enCurso;
      if (e == null) return;
      setState(() {
        e.puntos.add(p);
        ubicacionInicial = LatLng(p.lat, p.lon);
      });
      if (++_sinGuardar >= 5) {
        _sinGuardar = 0;
        Almacen.guardar(b!);
      }
    });
  }

  Future<void> salir(String claseId) async {
    final bb = b!;
    if (bb.clases.isEmpty) return _avisar('Primero agrega tus clases.');
    final error = await Grabador.prepararPermisos();
    if (error != null) return _avisar(error);
    final ahora = DateTime.now();
    final hora = hhmm(ahora.hour, ahora.minute);
    await cambiar((b) => b.enCurso = ViajeEnCurso(claseId, aaaammdd(ahora), hora, [], ahora.millisecondsSinceEpoch));
    _grabar();
  }

  Future<void> llegar() async {
    await grabador.detener();
    final e = b!.enCurso!;
    final ahora = DateTime.now();
    final recorrido = filtrar(e.puntos);
    final v = Viaje(
      clase: e.clase,
      fecha: e.fecha,
      salida: e.salida,
      llegada: hhmm(ahora.hour, ahora.minute),
      modo: b!.modo,
      linea: b!.linea,
      lluvia: 'sin',
      recorrido: recorrido,
      tramos: Tramo.deDetectados(recorrido, detectarTramos(recorrido), vehiculoDeModo(b!.modo)),
    );
    for (final t in v.tramos) {
      if (usaLinea(t.vehiculo)) t.linea = b!.linea;
    }
    if (!mounted) return;
    final listo = await Navigator.push<ResultadoRevision>(
      context,
      MaterialPageRoute(builder: (_) => PantallaRevision(b: b!, viaje: v, red: red)),
    );
    if (listo == null) {
      _grabar(); // volvió sin guardar: el viaje sigue en curso
      return;
    }
    await cambiar((b) {
      b.viajes.add(listo.viaje);
      b.enCurso = null;
      for (final l in listo.lineas) {
        b.lineas.removeWhere((x) => x.nombre == l.nombre);
        b.lineas.add(l);
      }
    });
  }

  Future<void> descartar() async {
    final confirmar = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('¿Descartar viaje en curso?'),
        content: const Text('Se perderán los puntos GPS grabados hasta ahora.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Seguir grabando')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: rojoPuntual),
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Descartar'),
          ),
        ],
      ),
    );
    if (confirmar != true) return;
    await grabador.detener();
    await cambiar((b) => b.enCurso = null);
  }

  void _avisar(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> exportar() async {
    final problemas = b!.problemas();
    if (problemas.isNotEmpty) {
      await showDialog(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Antes de exportar'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final p in problemas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('• ', style: TextStyle(color: rojoPuntual, fontWeight: FontWeight.bold)),
                      Expanded(child: Text(p)),
                    ],
                  ),
                ),
            ],
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text('Entendido'))],
        ),
      );
      return;
    }
    await Almacen.exportar(b!);
  }

  @override
  Widget build(BuildContext context) {
    if (b == null || cat == null) {
      return const Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              LogoPuntual(lado: 56),
              SizedBox(height: 16),
              CircularProgressIndicator(color: verdePuntual),
            ],
          ),
        ),
      );
    }
    final grabando = b!.enCurso != null;
    final listoExportar = b!.problemas().isEmpty;
    final pantallas = [
      PantallaViajes(
        b: b!,
        cat: cat!,
        red: red,
        grabador: grabador,
        ubicacionInicial: ubicacionInicial,
        cambiar: cambiar,
        salir: salir,
        llegar: llegar,
        descartar: descartar,
        irAClases: () => setState(() => pestana = 1),
        irAPerfil: () => setState(() => pestana = 4),
      ),
      PantallaClases(b: b!, cat: cat!, cambiar: cambiar),
      PantallaCombi(b: b!, red: red, cambiar: cambiar),
      PantallaAprendizaje(b: b!, cambiar: cambiar),
      PantallaPerfil(b: b!, cat: cat!, red: red, cambiar: cambiar),
    ];

    return Scaffold(
      appBar: AppBar(
        leading: const Padding(padding: EdgeInsets.all(12), child: LogoPuntual()),
        title: Row(
          children: [
            const Text('Puntual'),
            const SizedBox(width: 8),
            if (grabando)
              const Ficha('EN VIVO', fondo: verdePuntual, tinta: Colors.white)
            else
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                decoration: BoxDecoration(
                  color: superficiePuntual,
                  borderRadius: BorderRadius.circular(5),
                  border: Border.all(color: lineaPuntual),
                ),
                child: Text('BITÁCORA', style: estiloMono(size: 9.5, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 1.3)),
              ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: InkWell(
              onTap: exportar,
              borderRadius: BorderRadius.circular(9),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: BoxDecoration(
                  color: superficiePuntual,
                  borderRadius: BorderRadius.circular(9),
                  border: Border.all(color: listoExportar ? verdePuntual : lineaPuntual, width: 1.2),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(shape: BoxShape.circle, color: listoExportar ? verdePuntual : ambarPuntual),
                    ),
                    const SizedBox(width: 6),
                    Text('EXPORTAR', style: estiloMono(size: 10, weight: FontWeight.w700, color: tintaPuntual, letterSpacing: 1)),
                    const SizedBox(width: 4),
                    const Icon(Icons.ios_share, size: 15, color: tintaPuntual),
                  ],
                ),
              ),
            ),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(height: 1, color: tintaPuntual.withValues(alpha: 0.14)),
        ),
      ),
      body: pantallas[pestana],
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: superficiePuntual,
          border: Border(top: BorderSide(color: tintaPuntual.withValues(alpha: 0.16), width: 1)),
        ),
        child: NavigationBar(
          height: 66,
          backgroundColor: superficiePuntual,
          surfaceTintColor: Colors.transparent,
          indicatorColor: verdePuntual.withValues(alpha: 0.15),
          selectedIndex: pestana,
          onDestinationSelected: (i) => setState(() => pestana = i),
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          destinations: [
            NavigationDestination(
              icon: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Icon(Icons.route_outlined),
                  if (grabando) const Positioned(right: -4, top: -3, child: PuntoPulsante(color: verdePuntual, lado: 8)),
                ],
              ),
              selectedIcon: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Icon(Icons.route, color: verdePuntual),
                  if (grabando) const Positioned(right: -4, top: -3, child: PuntoPulsante(color: verdePuntual, lado: 8)),
                ],
              ),
              label: 'Viajes',
            ),
            const NavigationDestination(
              icon: Icon(Icons.school_outlined),
              selectedIcon: Icon(Icons.school, color: verdePuntual),
              label: 'Clases',
            ),
            const NavigationDestination(
              icon: Icon(Icons.directions_bus_outlined),
              selectedIcon: Icon(Icons.directions_bus, color: verdePuntual),
              label: 'Combi',
            ),
            const NavigationDestination(
              icon: Icon(Icons.menu_book_outlined),
              selectedIcon: Icon(Icons.menu_book, color: verdePuntual),
              label: 'Bitácora',
            ),
            const NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person, color: verdePuntual),
              label: 'Perfil',
            ),
          ],
        ),
      ),
    );
  }
}

typedef Cambiar = Future<void> Function(void Function(Bitacora b) f);

/// Pide permiso y devuelve la posición actual, o null con un aviso si no se pudo.
Future<Position?> posicionActual(BuildContext context) async {
  final error = await Grabador.prepararPermisos();
  if (error != null) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error)));
    return null;
  }
  return Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high));
}

/// Campo de hora que abre el reloj del teléfono con estilo Puntual.
class CampoHora extends StatelessWidget {
  final String etiqueta;
  final String valor;
  final ValueChanged<String> alCambiar;
  const CampoHora({super.key, required this.etiqueta, required this.valor, required this.alCambiar});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: () async {
          final partes = valor.split(':');
          final t = await showTimePicker(
            context: context,
            initialTime: TimeOfDay(hour: int.parse(partes[0]), minute: int.parse(partes[1])),
            builder: (c, hijo) => MediaQuery(data: MediaQuery.of(c).copyWith(alwaysUse24HourFormat: true), child: hijo!),
          );
          if (t != null) alCambiar(hhmm(t.hour, t.minute));
        },
        borderRadius: BorderRadius.circular(10),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            children: [
              Expanded(child: Text(etiqueta, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5))),
              RelojBaldosas(valor, tamano: 16),
            ],
          ),
        ),
      );
}

Widget estadoVacio(IconData icono, String titulo, String texto, {Widget? accion}) => Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 54,
              height: 54,
              decoration: BoxDecoration(
                color: superficiePuntual,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: lineaPuntual, width: 1.2),
              ),
              child: Icon(icono, color: verdePuntual, size: 26),
            ),
            const SizedBox(height: 14),
            Text(titulo, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            const SizedBox(height: 6),
            Text(texto, textAlign: TextAlign.center, style: const TextStyle(color: tenuePuntual, fontSize: 13.5, height: 1.4)),
            if (accion != null) ...[const SizedBox(height: 16), accion],
          ],
        ),
      ),
    );

int minutosDe(String hhmm) => int.parse(hhmm.substring(0, 2)) * 60 + int.parse(hhmm.substring(3, 5));

String formatearCronometro(int segundosTotales) {
  final s = max(0, segundosTotales);
  final h = s ~/ 3600;
  final m = (s % 3600) ~/ 60;
  final seg = s % 60;
  final mm = m.toString().padLeft(2, '0');
  final ss = seg.toString().padLeft(2, '0');
  return h > 0 ? '$h:$mm:$ss' : '$mm:$ss';
}

// ───────────────────────────── Viajes ─────────────────────────────

class PantallaViajes extends StatefulWidget {
  final Bitacora b;
  final Catalogo cat;
  final MapaOffline? red;
  final Grabador grabador;
  final LatLng? ubicacionInicial;
  final Cambiar cambiar;
  final Future<void> Function(String claseId) salir;
  final Future<void> Function() llegar;
  final Future<void> Function() descartar;
  final VoidCallback irAClases;
  final VoidCallback irAPerfil;

  const PantallaViajes({
    super.key,
    required this.b,
    required this.cat,
    required this.red,
    required this.grabador,
    required this.ubicacionInicial,
    required this.cambiar,
    required this.salir,
    required this.llegar,
    required this.descartar,
    required this.irAClases,
    required this.irAPerfil,
  });

  @override
  State<PantallaViajes> createState() => _PantallaViajesState();
}

class _PantallaViajesState extends State<PantallaViajes> {
  String? _claseElegida;

  Clase? claseDe(String id) => widget.b.clases.where((c) => c.id == id).firstOrNull;

  Clase? _claseSugerida() {
    final clases = widget.b.clases;
    if (clases.isEmpty) return null;
    if (_claseElegida != null) {
      final encontrada = claseDe(_claseElegida!);
      if (encontrada != null) return encontrada;
    }
    final ahora = DateTime.now();
    final hoy = ahora.weekday - 1;
    final hora = hhmm(ahora.hour, ahora.minute);
    final deHoy = clases.where((c) => c.dia == hoy && c.hora.compareTo(hora) >= 0).toList()
      ..sort((x, y) => x.hora.compareTo(y.hora));
    return deHoy.isNotEmpty ? deHoy.first : clases.first;
  }

  Future<void> editar(BuildContext context, Viaje v) async {
    final copia = Viaje.deJson(v.aJson());
    if (copia.recorrido.isNotEmpty) {
      final r = await Navigator.push<ResultadoRevision>(
        context,
        MaterialPageRoute(builder: (_) => PantallaRevision(b: widget.b, viaje: copia, red: widget.red)),
      );
      if (r == null) return;
      await widget.cambiar((b) {
        b.viajes[b.viajes.indexOf(v)] = r.viaje;
        for (final l in r.lineas) {
          b.lineas.removeWhere((x) => x.nombre == l.nombre);
          b.lineas.add(l);
        }
      });
    } else {
      final listo = await Navigator.push<Viaje>(
        context,
        MaterialPageRoute(builder: (_) => FormularioViaje(b: widget.b, viaje: copia)),
      );
      if (listo != null) await widget.cambiar((b) => b.viajes[b.viajes.indexOf(v)] = listo);
    }
  }

  Future<void> anotarAMano(BuildContext context) async {
    if (widget.b.clases.isEmpty) {
      widget.irAClases();
      return;
    }
    final sugerida = _claseSugerida() ?? widget.b.clases.first;
    final v = Viaje(
      clase: sugerida.id,
      fecha: aaaammdd(DateTime.now()),
      salida: '06:30',
      llegada: '07:00',
      modo: widget.b.modo,
      linea: widget.b.linea,
      lluvia: 'sin',
    );
    final listo = await Navigator.push<Viaje>(
      context,
      MaterialPageRoute(builder: (_) => FormularioViaje(b: widget.b, viaje: v)),
    );
    if (listo != null) await widget.cambiar((b) => b.viajes.add(listo));
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.b;
    final e = b.enCurso;

    // Cuando hay un viaje en curso, toda la pantalla pasa al modo navegación en vivo con mapa protagonista.
    if (e != null) {
      final cl = claseDe(e.clase);
      final destCoord = cl == null ? null : widget.cat.coordenadasDestinos[cl.destino];
      return ViajeEnVivo(
        e: e,
        clase: cl,
        destinoCoord: destCoord == null ? null : LatLng(destCoord.lat, destCoord.lon),
        red: widget.red,
        grabador: widget.grabador,
        ubicacionInicial: widget.ubicacionInicial ??
            (b.zona == null ? null : LatLng(b.zona!['lat']!, b.zona!['lon']!)),
        llegar: widget.llegar,
        descartar: widget.descartar,
      );
    }

    final viajes = b.viajes.reversed.toList();
    final conClase = b.viajes.where((v) => claseDe(v.clase) != null).toList();
    final aTiempo = conClase.where((v) => v.llegada.compareTo(claseDe(v.clase)!.hora) <= 0).length;
    final promedio = conClase.isEmpty
        ? 0.0
        : conClase.map((v) => minutosDe(v.llegada) - minutosDe(v.salida)).reduce((a, c) => a + c) / conClase.length;
    final seleccionada = _claseSugerida();
    final perfilIncompleto = !b.consentimiento || b.alias.trim().isEmpty || b.zona == null;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      children: [
        if (perfilIncompleto) ...[
          InkWell(
            onTap: widget.irAPerfil,
            borderRadius: BorderRadius.circular(14),
            child: TarjetaPuntual(
              fondo: avisoFondoPuntual,
              borde: ambarPuntual,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              child: Row(
                children: [
                  const Icon(Icons.info_outline, color: tintaPuntual, size: 20),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Text(
                      'Completa tu perfil (consentimiento, alias y zona de casa) antes de exportar.',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: tintaPuntual),
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: tintaPuntual),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
        ],
        // Tarjeta protagonista: iniciar grabación GPS hacia una clase.
        TarjetaPuntual(
          borde: tintaPuntual,
          grosorBorde: 1.5,
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Rotulo('REGISTRO DE VIAJE', acento: 'GPS'),
                  Ficha('OSM + OFFLINE', fondo: tintaPuntual),
                ],
              ),
              const SizedBox(height: 12),
              if (seleccionada == null) ...[
                Text('Primero agrega tu horario de clases', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 4),
                Text(
                  'Cada viaje se graba con GPS hacia una clase para comparar tu llegada real con la hora de entrada.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: widget.irAClases,
                  icon: const Icon(Icons.add),
                  label: const Text('Agregar mi primera clase'),
                ),
              ] else ...[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(seleccionada.curso, style: Theme.of(context).textTheme.titleLarge),
                          const SizedBox(height: 3),
                          Text(
                            '${dias[seleccionada.dia]} · ${seleccionada.destino}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 10),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text('ENTRADA', style: estiloMono(size: 9, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 1.2)),
                        const SizedBox(height: 3),
                        RelojBaldosas(seleccionada.hora, tamano: 18),
                      ],
                    ),
                  ],
                ),
                if (b.clases.length > 1) ...[
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: seleccionada.id,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Cambiar clase destino'),
                    items: [
                      for (final c in b.clases)
                        DropdownMenuItem(
                          value: c.id,
                          child: Text('${c.curso} · ${dias[c.dia].substring(0, 3)} ${c.hora}', overflow: TextOverflow.ellipsis),
                        ),
                    ],
                    onChanged: (id) => setState(() => _claseElegida = id),
                  ),
                ],
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: () => widget.salir(seleccionada.id),
                  icon: const Icon(Icons.navigation),
                  label: const Text('Salgo ahora · Grabar en mapa'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => anotarAMano(context),
                  icon: const Icon(Icons.edit_note, size: 19),
                  label: const Text('Anotar viaje a mano'),
                ),
              ],
            ],
          ),
        ),
        if (conClase.isNotEmpty) ...[
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: TarjetaPuntual(
                  padding: const EdgeInsets.all(12),
                  child: MetricaPuntual(valor: '${conClase.length}', etiqueta: 'Viajes'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TarjetaPuntual(
                  padding: const EdgeInsets.all(12),
                  child: MetricaPuntual(
                    valor: '$aTiempo/${conClase.length}',
                    etiqueta: 'A tiempo',
                    colorValor: verdePuntual,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TarjetaPuntual(
                  padding: const EdgeInsets.all(12),
                  child: MetricaPuntual(valor: '${promedio.round()}m', etiqueta: 'Promedio'),
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: 18),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Rotulo('HISTORIAL DE VIAJES', acento: '${viajes.length}'),
            if (viajes.isNotEmpty)
              Text('Toca para ver en mapa', style: estiloMono(size: 10, color: tenuePuntual)),
          ],
        ),
        const SizedBox(height: 10),
        if (viajes.isEmpty)
          estadoVacio(
            Icons.map_outlined,
            'Aún no hay viajes grabados',
            'Al salir de casa, toca «Salgo ahora» para ver tu recorrido en vivo sobre Huancayo y registrar tus tramos reales.',
          ),
        for (final v in viajes) ...[
          _tarjetaViaje(context, v),
          const SizedBox(height: 10),
        ],
      ],
    );
  }

  Widget _tarjetaViaje(BuildContext context, Viaje v) {
    final cl = claseDe(v.clase);
    final duracion = max(0, minutosDe(v.llegada) - minutosDe(v.salida));
    final diffClase = cl == null ? null : minutosDe(v.llegada) - minutosDe(cl.hora);
    final puntual = diffClase != null && diffClase <= 0;
    final resumenTramos = v.tramos.isNotEmpty
        ? v.tramos.map((t) {
            if (t.tipo == 'vehiculo') {
              final nom = nombresVehiculo[t.vehiculo] ?? 'Vehículo';
              return t.linea != null && t.linea!.isNotEmpty ? '$nom ${t.linea}' : nom;
            }
            return nombresTipo[t.tipo]!;
          }).join(' → ')
        : nombresModo[v.modo]!;

    return Dismissible(
      key: ObjectKey(v),
      direction: DismissDirection.endToStart,
      background: Container(
        decoration: BoxDecoration(color: rojoPuntual.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(14)),
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: 20),
        child: const Icon(Icons.delete_outline, color: rojoPuntual),
      ),
      confirmDismiss: (_) => showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('¿Borrar este viaje?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancelar')),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: rojoPuntual),
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Borrar'),
            ),
          ],
        ),
      ),
      onDismissed: (_) => widget.cambiar((b) => b.viajes.remove(v)),
      child: InkWell(
        onTap: () => editar(context, v),
        borderRadius: BorderRadius.circular(14),
        child: TarjetaPuntual(
          acentoIzquierdo: v.recorrido.isNotEmpty ? verdePuntual : tenuePuntual,
          padding: const EdgeInsets.all(13),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Icon(
                    v.recorrido.isNotEmpty ? Icons.gps_fixed : Icons.edit_note,
                    size: 16,
                    color: v.recorrido.isNotEmpty ? verdePuntual : tenuePuntual,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '${v.fecha} · ${v.salida} → ${v.llegada}',
                    style: estiloMono(size: 12, weight: FontWeight.w700, color: tintaPuntual),
                  ),
                  const Spacer(),
                  if (diffClase != null)
                    Ficha(
                      puntual ? 'A TIEMPO' : '+$diffClase MIN',
                      fondo: puntual ? verdePuntual : rojoPuntual,
                      tinta: Colors.white,
                    ),
                ],
              ),
              const SizedBox(height: 6),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      cl?.curso ?? 'Clase borrada',
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                    ),
                  ),
                  Text('$duracion min · ${nombresLluvia[v.lluvia]!}', style: estiloMono(size: 11, color: tenuePuntual)),
                ],
              ),
              const SizedBox(height: 5),
              Text(resumenTramos, style: const TextStyle(fontSize: 12.5, color: tenuePuntual)),
              if (v.tramos.isNotEmpty) ...[
                const SizedBox(height: 8),
                BarraTramos(tramos: v.tramos, altura: 6),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Pantalla completa de navegación del viaje en curso: mapa híbrido en vivo + cronómetro y telemetría.
class ViajeEnVivo extends StatefulWidget {
  final ViajeEnCurso e;
  final Clase? clase;
  final LatLng? destinoCoord;
  final MapaOffline? red;
  final Grabador grabador;
  final LatLng? ubicacionInicial;
  final Future<void> Function() llegar;
  final Future<void> Function() descartar;

  const ViajeEnVivo({
    super.key,
    required this.e,
    required this.clase,
    required this.destinoCoord,
    required this.red,
    required this.grabador,
    required this.ubicacionInicial,
    required this.llegar,
    required this.descartar,
  });

  @override
  State<ViajeEnVivo> createState() => _ViajeEnVivoState();
}

class _ViajeEnVivoState extends State<ViajeEnVivo> {
  late final Timer reloj;
  bool mapaExpandido = false;

  @override
  void initState() {
    super.initState();
    reloj = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    reloj.cancel();
    super.dispose();
  }

  int _segundosTranscurridos() {
    final ahoraMs = DateTime.now().millisecondsSinceEpoch;
    if (widget.e.inicioMs != null) {
      return max(0, ((ahoraMs - widget.e.inicioMs!) / 1000).floor());
    }
    if (widget.e.puntos.isNotEmpty) {
      return max(0, ((ahoraMs - widget.e.puntos.first.t) / 1000).floor());
    }
    final ahora = DateTime.now();
    return max(0, (minutosDe(hhmm(ahora.hour, ahora.minute)) - minutosDe(widget.e.salida)) * 60);
  }

  double _velocidadKmh(List<PuntoGps> filtrados) {
    final vGps = widget.grabador.ultimaVelocidadMs;
    if (vGps != null && vGps >= 0) return vGps * 3.6;
    if (filtrados.length < 2) return 0;
    final a = filtrados[max(0, filtrados.length - 4)];
    final b = filtrados.last;
    final dt = (b.t - a.t) / 1000;
    if (dt <= 0) return 0;
    return (distanciaEntre(a, b) / dt) * 3.6;
  }

  @override
  Widget build(BuildContext context) {
    final brutos = widget.e.puntos;
    final puntos = filtrar(brutos);
    final metros = puntos.length < 2 ? 0.0 : metrosEntre(puntos, 0, puntos.length - 1);
    final tramos = detectarTramos(puntos);
    final actual = tramos.isEmpty ? null : tramos.last.tipo;
    final ultimoPunto = brutos.isNotEmpty ? brutos.last : null;
    final ubicacion = ultimoPunto != null ? LatLng(ultimoPunto.lat, ultimoPunto.lon) : widget.ubicacionInicial;
    final precision = ultimoPunto?.precision;
    final velKmh = _velocidadKmh(puntos);
    final crono = formatearCronometro(_segundosTranscurridos());

    final pines = <PinMapa>[
      if (puntos.isNotEmpty)
        PinMapa(
          punto: LatLng(puntos.first.lat, puntos.first.lon),
          etiqueta: 'Salida ${widget.e.salida}',
          color: tintaPuntual,
          icono: Icons.play_arrow,
        ),
      if (widget.destinoCoord != null)
        PinMapa(
          punto: widget.destinoCoord!,
          etiqueta: widget.clase?.curso ?? 'Destino',
          color: moradoPuntual,
          icono: Icons.school,
          grande: true,
        ),
    ];

    final colorGps = precision == null
        ? ambarPuntual
        : precision <= 20
            ? verdePuntual
            : naranjaPuntual;

    return Column(
      children: [
        // Mapa protagonista en vivo.
        Expanded(
          flex: mapaExpandido ? 8 : 5,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            child: Stack(
              children: [
                Positioned.fill(
                  child: MapaPuntual(
                    red: widget.red,
                    trazos: trazosEnVivo(puntos, tramos),
                    pines: pines,
                    ubicacionActual: ubicacion,
                    precisionMetros: precision,
                    rumboGrados: widget.grabador.ultimoRumbo,
                    centroInicial: ubicacion ?? widget.destinoCoord ?? centroHuancayo,
                    zoomInicial: 16.0,
                    seguirUbicacion: true,
                    expandido: mapaExpandido,
                    alExpandir: () => setState(() => mapaExpandido = !mapaExpandido),
                  ),
                ),
                // Chip de señal GPS arriba a la izquierda.
                Positioned(
                  top: 10,
                  left: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: tintaPuntual.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        PuntoPulsante(color: colorGps, lado: 8),
                        const SizedBox(width: 7),
                        Text(
                          precision == null
                              ? 'BUSCANDO SEÑAL GPS…'
                              : 'GPS ±${precision.round()} m · ${brutos.length} pts',
                          style: estiloMono(size: 10, weight: FontWeight.w700, color: papelPuntual, letterSpacing: 0.8),
                        ),
                      ],
                    ),
                  ),
                ),
                // Leyenda compacta si ya hay trazo.
                if (puntos.length >= 2)
                  Positioned(
                    bottom: 10,
                    right: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: superficiePuntual.withValues(alpha: 0.92),
                        borderRadius: BorderRadius.circular(6),
                        border: Border.all(color: lineaPuntual),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          for (final e in colorTramo.entries) ...[
                            Container(width: 8, height: 8, decoration: BoxDecoration(color: e.value, shape: BoxShape.circle)),
                            const SizedBox(width: 4),
                            Text(nombresTipo[e.key]!, style: estiloMono(size: 9, weight: FontWeight.w700, color: tintaPuntual)),
                            if (e.key != 'vehiculo') const SizedBox(width: 7),
                          ],
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
        // Panel inferior de telemetría y acciones.
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
          child: TarjetaPuntual(
            borde: tintaPuntual,
            grosorBorde: 1.4,
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Rotulo('EN CAMINO', acento: 'ENTRADA ${widget.clase?.hora ?? '—'}'),
                          const SizedBox(height: 2),
                          Text(
                            widget.clase?.curso ?? 'Viaje en curso',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Ficha(
                      actual == null ? 'INICIANDO' : nombresTipo[actual.name]!,
                      fondo: actual == null ? tenuePuntual : colorTramo[actual.name]!,
                      tinta: Colors.white,
                      icono: actual == null ? Icons.gps_not_fixed : iconoTramo[actual.name],
                    ),
                  ],
                ),
                if (!mapaExpandido) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      RelojBaldosas(crono, tamano: 21),
                      const Spacer(),
                      MetricaPuntual(
                        valor: '${(metros / 1000).toStringAsFixed(2)} km',
                        etiqueta: 'Recorrido',
                        tamanoValor: 16,
                      ),
                      const SizedBox(width: 16),
                      MetricaPuntual(
                        valor: '${velKmh.round()} km/h',
                        etiqueta: 'Velocidad',
                        colorValor: verdePuntual,
                        tamanoValor: 16,
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Salió ${widget.e.salida} · ${tramos.length} ${tramos.length == 1 ? 'tramo detectado' : 'tramos detectados'} · graba con pantalla apagada',
                    style: estiloMono(size: 10, color: tenuePuntual),
                  ),
                ],
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: widget.llegar,
                        icon: const Icon(Icons.flag),
                        label: const Text('Llegué al aula'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      onPressed: widget.descartar,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: rojoPuntual,
                        side: const BorderSide(color: rojoPuntual, width: 1.2),
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                      ),
                      child: const Icon(Icons.close, size: 20),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Viaje anotado a mano (sin GPS): por ejemplo, uno de ayer que no se grabó.
class FormularioViaje extends StatefulWidget {
  final Bitacora b;
  final Viaje viaje;
  const FormularioViaje({super.key, required this.b, required this.viaje});
  @override
  State<FormularioViaje> createState() => _FormularioViajeState();
}

class _FormularioViajeState extends State<FormularioViaje> {
  late final Viaje v = widget.viaje;
  late final linea = TextEditingController(text: v.linea ?? '');
  late final bajoEn = TextEditingController(text: v.bajoEn ?? '');
  late final incidentes = TextEditingController(text: v.incidentes ?? '');
  String? error;

  @override
  void dispose() {
    linea.dispose();
    bajoEn.dispose();
    incidentes.dispose();
    super.dispose();
  }

  void guardar() {
    v.linea = v.modo == 'combi' ? linea.text.trim() : null;
    v.bajoEn = bajoEn.text.trim();
    v.incidentes = incidentes.text.trim();
    if (v.llegada.compareTo(v.salida) <= 0) return setState(() => error = 'La llegada debe ser después de la salida.');
    if (v.modo == 'combi' && v.linea!.isEmpty) return setState(() => error = 'Escribe la línea de combi o colectivo.');
    Navigator.pop(context, v);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: const Text('Viaje anotado a mano'),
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
          padding: const EdgeInsets.all(16),
          children: [
            DropdownButtonFormField<String>(
              initialValue: v.clase,
              decoration: const InputDecoration(labelText: 'Clase'),
              items: [
                for (final c in widget.b.clases)
                  DropdownMenuItem(value: c.id, child: Text('${c.curso} (${dias[c.dia]} ${c.hora})', overflow: TextOverflow.ellipsis)),
              ],
              onChanged: (x) => setState(() => v.clase = x!),
            ),
            const SizedBox(height: 12),
            TarjetaPuntual(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
              child: Column(
                children: [
                  InkWell(
                    onTap: () async {
                      final f = await showDatePicker(
                        context: context,
                        initialDate: DateTime.parse(v.fecha),
                        firstDate: DateTime(2026, 11),
                        lastDate: DateTime(2027, 12),
                      );
                      if (f != null) setState(() => v.fecha = aaaammdd(f));
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      child: Row(
                        children: [
                          const Expanded(child: Text('Fecha', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5))),
                          Text(v.fecha, style: estiloMono(size: 14, weight: FontWeight.w700, color: verdePuntual)),
                        ],
                      ),
                    ),
                  ),
                  const Divider(height: 1),
                  CampoHora(etiqueta: 'Salí de casa', valor: v.salida, alCambiar: (x) => setState(() => v.salida = x)),
                  const Divider(height: 1),
                  CampoHora(etiqueta: 'Llegué al aula', valor: v.llegada, alCambiar: (x) => setState(() => v.llegada = x)),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const Rotulo('Modo principal'),
            const SizedBox(height: 8),
            SegmentedButton<String>(
              segments: [for (final m in modos) ButtonSegment(value: m, label: Text(m == 'combi' ? 'Combi' : nombresModo[m]!))],
              selected: {v.modo},
              onSelectionChanged: (s) => setState(() => v.modo = s.first),
            ),
            if (v.modo == 'combi') ...[
              const SizedBox(height: 12),
              TextField(controller: linea, decoration: const InputDecoration(labelText: 'Línea (ej. 5, Linea 21)')),
            ],
            const SizedBox(height: 16),
            const Rotulo('Clima'),
            const SizedBox(height: 8),
            SegmentedButton<String>(
              segments: [for (final l in lluvias) ButtonSegment(value: l, label: Text(nombresLluvia[l]!))],
              selected: {v.lluvia},
              onSelectionChanged: (s) => setState(() => v.lluvia = s.first),
            ),
            if (v.modo != 'pie') ...[
              const SizedBox(height: 12),
              TextField(controller: bajoEn, decoration: const InputDecoration(labelText: '¿Dónde bajaste? (vacío = en la puerta)')),
            ],
            const SizedBox(height: 12),
            TextField(controller: incidentes, decoration: const InputDecoration(labelText: 'Incidentes (tráfico, obra, desvío…)')),
            if (error != null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(error!, style: const TextStyle(color: rojoPuntual, fontWeight: FontWeight.w700)),
              ),
          ],
        ),
      );
}

// ───────────────────────────── Clases ─────────────────────────────

class PantallaClases extends StatelessWidget {
  final Bitacora b;
  final Catalogo cat;
  final Cambiar cambiar;
  const PantallaClases({super.key, required this.b, required this.cat, required this.cambiar});

  Future<void> editar(BuildContext context, [Clase? actual]) async {
    final c = actual == null
        ? Clase(id: 'c${DateTime.now().millisecondsSinceEpoch}', curso: '', destino: cat.destinos.first, dia: 0, hora: '07:00')
        : Clase.deJson(actual.aJson());
    final curso = TextEditingController(text: c.curso);
    final listo = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, redibujar) => AlertDialog(
          title: Text(actual == null ? 'Nueva clase' : 'Editar clase'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: curso, decoration: const InputDecoration(labelText: 'Curso')),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: c.destino,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Universidad (destino)'),
                  items: [for (final d in cat.destinos) DropdownMenuItem(value: d, child: Text(d, overflow: TextOverflow.ellipsis))],
                  onChanged: (x) => redibujar(() => c.destino = x!),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<int>(
                  initialValue: c.dia,
                  decoration: const InputDecoration(labelText: 'Día'),
                  items: [for (var i = 0; i < 7; i++) DropdownMenuItem(value: i, child: Text(dias[i]))],
                  onChanged: (x) => redibujar(() => c.dia = x!),
                ),
                const SizedBox(height: 8),
                CampoHora(etiqueta: 'Hora de entrada', valor: c.hora, alCambiar: (x) => redibujar(() => c.hora = x)),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, curso.text.trim().isNotEmpty),
              child: const Text('Guardar'),
            ),
          ],
        ),
      ),
    );
    if (listo != true) return;
    c.curso = curso.text.trim();
    await cambiar((b) {
      if (actual == null) {
        b.clases.add(c);
      } else {
        b.clases[b.clases.indexOf(actual)] = c;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final clases = [...b.clases]..sort((x, y) => '${x.dia}${x.hora}'.compareTo('${y.dia}${y.hora}'));
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => editar(context),
        icon: const Icon(Icons.add),
        label: const Text('Nueva clase'),
      ),
      body: clases.isEmpty
          ? estadoVacio(
              Icons.school_outlined,
              'Agrega tu horario de clases',
              'Curso, universidad, día y hora de entrada. El punto exacto de llegada (tu facultad o pabellón) lo guarda el GPS al tocar «Llegué al aula».',
              accion: FilledButton.icon(
                onPressed: () => editar(context),
                icon: const Icon(Icons.add),
                label: const Text('Agregar clase'),
              ),
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 88),
              children: [
                Rotulo('HORARIO DE CLASES', acento: '${clases.length}'),
                const SizedBox(height: 10),
                for (final c in clases) ...[
                  InkWell(
                    onTap: () => editar(context, c),
                    borderRadius: BorderRadius.circular(14),
                    child: TarjetaPuntual(
                      padding: const EdgeInsets.all(13),
                      child: Row(
                        children: [
                          Container(
                            width: 44,
                            height: 44,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(color: tintaPuntual, borderRadius: BorderRadius.circular(10)),
                            child: Text(
                              dias[c.dia].substring(0, 2).toUpperCase(),
                              style: estiloMono(size: 13, weight: FontWeight.w700, color: papelPuntual),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(c.curso, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                                const SizedBox(height: 2),
                                Text(
                                  c.destino,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 12.5, color: tenuePuntual),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(c.hora, style: estiloMono(size: 15, weight: FontWeight.w700, color: verdePuntual)),
                              Text(dias[c.dia], style: estiloMono(size: 9.5, color: tenuePuntual)),
                            ],
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline, size: 20, color: tenuePuntual),
                            onPressed: () {
                              if (b.viajes.any((v) => v.clase == c.id) || b.enCurso?.clase == c.id) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('Esta clase tiene viajes anotados.')),
                                );
                              } else {
                                cambiar((b) => b.clases.remove(c));
                              }
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
              ],
            ),
    );
  }
}

// ───────────────────────────── Combi ─────────────────────────────

/// Mapear una línea completa con mapa en vivo: el GPS deja un punto cada ~25 m y cada toque en
/// «Paradero aquí» deja un marcador numerado sobre el mapa.
class PantallaCombi extends StatefulWidget {
  final Bitacora b;
  final MapaOffline? red;
  final Cambiar cambiar;
  const PantallaCombi({super.key, required this.b, required this.red, required this.cambiar});
  @override
  State<PantallaCombi> createState() => _PantallaCombiState();
}

class _PantallaCombiState extends State<PantallaCombi> {
  final nombre = TextEditingController();
  final empresa = TextEditingController();
  final frecuencia = TextEditingController(text: '10');
  final puntos = <PuntoLinea>[];
  StreamSubscription<Position>? gps;
  Position? ultima;
  LineaMapeada? vistaPrevia;
  List<LatLng>? encuadre;

  @override
  void dispose() {
    gps?.cancel();
    nombre.dispose();
    empresa.dispose();
    frecuencia.dispose();
    super.dispose();
  }

  Future<void> empezar() async {
    if (nombre.text.trim().isEmpty || (int.tryParse(frecuencia.text) ?? 0) <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Escribe el nombre de la línea y su frecuencia.')),
      );
      return;
    }
    final p = await posicionActual(context);
    if (p == null) return;
    setState(() {
      vistaPrevia = null;
      puntos.clear();
      ultima = p;
      puntos.add(PuntoLinea(p.latitude, p.longitude, true)); // el inicio es un paradero
    });
    gps = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 20),
    ).listen((p) {
      if (!mounted) return;
      setState(() {
        ultima = p;
        puntos.add(PuntoLinea(p.latitude, p.longitude, false));
      });
    });
  }

  void paradero() {
    final p = ultima;
    if (p == null) return;
    setState(() => puntos.add(PuntoLinea(p.latitude, p.longitude, true)));
  }

  Future<void> terminar() async {
    await gps?.cancel();
    gps = null;
    LineaMapeada? guardada;
    if (puntos.length >= 2) {
      puntos.last.paradero = true; // el final también es un paradero
      guardada = LineaMapeada(
        nombre: nombre.text.trim(),
        empresa: empresa.text.trim(),
        frecuencia: int.parse(frecuencia.text),
        puntos: List.of(puntos),
      );
      await widget.cambiar((b) {
        b.lineas.removeWhere((x) => x.nombre == guardada!.nombre);
        b.lineas.add(guardada!);
      });
    }
    setState(() {
      puntos.clear();
      vistaPrevia = guardada;
      if (guardada != null) {
        encuadre = [for (final q in guardada.puntos) LatLng(q.lat, q.lon)];
      }
    });
  }

  double _metrosLinea(List<PuntoLinea> pts) {
    var m = 0.0;
    for (var i = 0; i + 1 < pts.length; i++) {
      m += distanciaMetros(pts[i].lat, pts[i].lon, pts[i + 1].lat, pts[i + 1].lon);
    }
    return m;
  }

  @override
  Widget build(BuildContext context) {
    final grabando = gps != null;
    final lineaMostrada = grabando
        ? puntos
        : (vistaPrevia?.puntos ?? (widget.b.lineas.isNotEmpty ? widget.b.lineas.last.puntos : const <PuntoLinea>[]));
    final paraderos = lineaMostrada.where((p) => p.paradero).toList();

    final trazos = <TrazoMapa>[
      if (lineaMostrada.length >= 2)
        TrazoMapa(
          puntos: [for (final q in lineaMostrada) LatLng(q.lat, q.lon)],
          color: verdePuntual,
          grosor: 5.5,
        ),
    ];
    final pines = <PinMapa>[
      for (var i = 0; i < paraderos.length; i++)
        PinMapa(
          punto: LatLng(paraderos[i].lat, paraderos[i].lon),
          etiqueta: 'P${i + 1}',
          color: ambarPuntual,
          icono: Icons.directions_bus,
        ),
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
      children: [
        SizedBox(
          height: 250,
          child: MapaPuntual(
            red: widget.red,
            trazos: trazos,
            pines: pines,
            ubicacionActual: grabando && ultima != null ? LatLng(ultima!.latitude, ultima!.longitude) : null,
            precisionMetros: grabando ? ultima?.accuracy : null,
            seguirUbicacion: grabando,
            encuadrarAlInicio: !grabando && lineaMostrada.length >= 2,
            encuadreForzado: encuadre,
          ),
        ),
        const SizedBox(height: 12),
        TarjetaPuntual(
          borde: grabando ? verdePuntual : tintaPuntual,
          grosorBorde: 1.4,
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Rotulo(grabando ? 'MAPEANDO LÍNEA' : 'MAPEAR COMBI O COLECTIVO', acento: grabando ? 'EN VIVO' : 'GPS'),
                  if (grabando) const PuntoPulsante(color: verdePuntual, lado: 9),
                ],
              ),
              const SizedBox(height: 8),
              if (!grabando) ...[
                Text(
                  'Sube a la unidad, toca «Empezar» y marca «Paradero aquí» en cada parada.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                TextField(controller: nombre, decoration: const InputDecoration(labelText: 'Línea (ej. Linea 21)')),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      flex: 2,
                      child: TextField(controller: empresa, decoration: const InputDecoration(labelText: 'Empresa (opcional)')),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: frecuencia,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Cada … min'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: empezar,
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Empezar mapeo en mapa'),
                ),
              ] else ...[
                Text(nombre.text.trim(), style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: MetricaPuntual(valor: '${puntos.length}', etiqueta: 'Puntos')),
                    Expanded(child: MetricaPuntual(valor: '${paraderos.length}', etiqueta: 'Paraderos', colorValor: ambarPuntual)),
                    Expanded(
                      child: MetricaPuntual(
                        valor: '${(_metrosLinea(puntos) / 1000).toStringAsFixed(2)} km',
                        etiqueta: 'Ruta',
                        colorValor: verdePuntual,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: paradero,
                  style: FilledButton.styleFrom(backgroundColor: tintaPuntual),
                  icon: const Icon(Icons.add_location_alt),
                  label: const Text('Paradero aquí'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: terminar,
                  icon: const Icon(Icons.stop),
                  label: const Text('Terminar y guardar línea'),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 18),
        Rotulo('LÍNEAS MAPEADAS', acento: '${widget.b.lineas.length}'),
        const SizedBox(height: 8),
        if (widget.b.lineas.isEmpty)
          const Text('Ninguna todavía. También puedes guardar una línea al revisar un viaje.', style: TextStyle(color: tenuePuntual)),
        for (final l in widget.b.lineas) ...[
          InkWell(
            onTap: () => setState(() {
              vistaPrevia = l;
              encuadre = [for (final q in l.puntos) LatLng(q.lat, q.lon)];
            }),
            borderRadius: BorderRadius.circular(14),
            child: TarjetaPuntual(
              acentoIzquierdo: vistaPrevia == l ? verdePuntual : lineaPuntual,
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  const Icon(Icons.directions_bus, color: verdePuntual),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(l.nombre, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                        Text(
                          '${l.puntos.length} pts · ${l.puntos.where((p) => p.paradero).length} paraderos · cada ${l.frecuencia} min',
                          style: estiloMono(size: 10.5, color: tenuePuntual),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.delete_outline, color: tenuePuntual),
                    onPressed: () => widget.cambiar((b) {
                      b.lineas.remove(l);
                      if (vistaPrevia == l) vistaPrevia = null;
                    }),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ],
    );
  }
}

// ───────────────────────────── Aprendizaje ─────────────────────────────

class PantallaAprendizaje extends StatelessWidget {
  final Bitacora b;
  final Cambiar cambiar;
  const PantallaAprendizaje({super.key, required this.b, required this.cambiar});

  Future<void> editar(BuildContext context, [Aprendizaje? actual]) async {
    final campos = {
      'necesitaba': TextEditingController(text: actual?.necesitaba ?? ''),
      'fuente': TextEditingController(text: actual?.fuente ?? ''),
      'hice': TextEditingController(text: actual?.hice ?? ''),
      'dificultad': TextEditingController(text: actual?.dificultad ?? ''),
    };
    const etiquetas = {
      'necesitaba': '¿Qué necesitaba aprender?',
      'fuente': 'Fuente (libro, documentación, curso, IA…)',
      'hice': '¿Qué hice con eso?',
      'dificultad': 'Dificultad y cómo la resolví',
    };
    final listo = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(actual == null ? 'Entrada de aprendizaje' : 'Editar entrada'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final e in campos.entries) ...[
                TextField(controller: e.value, maxLines: null, decoration: InputDecoration(labelText: etiquetas[e.key])),
                const SizedBox(height: 10),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, campos.values.every((c) => c.text.trim().isNotEmpty)),
            child: const Text('Guardar'),
          ),
        ],
      ),
    );
    if (listo != true) return;
    final nueva = Aprendizaje(
      fecha: actual?.fecha ?? aaaammdd(DateTime.now()),
      necesitaba: campos['necesitaba']!.text.trim(),
      fuente: campos['fuente']!.text.trim(),
      hice: campos['hice']!.text.trim(),
      dificultad: campos['dificultad']!.text.trim(),
    );
    await cambiar((b) {
      if (actual == null) {
        b.aprendizaje.add(nueva);
      } else {
        b.aprendizaje[b.aprendizaje.indexOf(actual)] = nueva;
      }
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () => editar(context),
          icon: const Icon(Icons.add),
          label: const Text('Nueva entrada'),
        ),
        body: b.aprendizaje.isEmpty
            ? estadoVacio(
                Icons.menu_book_outlined,
                'Bitácora de aprendizaje',
                'Anota qué necesitabas aprender, tu fuente, qué implementaste y cómo resolviste dificultades. Se exporta para el Apéndice B del informe.',
                accion: FilledButton.icon(
                  onPressed: () => editar(context),
                  icon: const Icon(Icons.add),
                  label: const Text('Registrar aprendizaje'),
                ),
              )
            : ListView(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 88),
                children: [
                  Rotulo('BITÁCORA DE APRENDIZAJE', acento: '${b.aprendizaje.length}'),
                  const SizedBox(height: 10),
                  for (final a in b.aprendizaje.reversed) ...[
                    InkWell(
                      onTap: () => editar(context, a),
                      borderRadius: BorderRadius.circular(14),
                      child: TarjetaPuntual(
                        acentoIzquierdo: verdePuntual,
                        padding: const EdgeInsets.all(13),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Ficha(a.fecha, fondo: tintaPuntual),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    a.fuente,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: estiloMono(size: 10.5, weight: FontWeight.w700, color: verdePuntual),
                                  ),
                                ),
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(Icons.delete_outline, size: 19, color: tenuePuntual),
                                  onPressed: () => cambiar((b) => b.aprendizaje.remove(a)),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(a.necesitaba, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                            const SizedBox(height: 4),
                            Text(a.hice, style: const TextStyle(fontSize: 13.5, color: tintaPuntual)),
                            if (a.dificultad.isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text('Solución: ${a.dificultad}', style: const TextStyle(fontSize: 12.5, color: tenuePuntual)),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              ),
      );
}

// ───────────────────────────── Perfil ─────────────────────────────

class PantallaPerfil extends StatefulWidget {
  final Bitacora b;
  final Catalogo cat;
  final MapaOffline? red;
  final Cambiar cambiar;
  const PantallaPerfil({super.key, required this.b, required this.cat, required this.red, required this.cambiar});
  @override
  State<PantallaPerfil> createState() => _PantallaPerfilState();
}

class _PantallaPerfilState extends State<PantallaPerfil> {
  late final alias = TextEditingController(text: widget.b.alias);
  late final integrante = TextEditingController(text: widget.b.integrante);
  late final linea = TextEditingController(text: widget.b.linea ?? '');
  bool ubicando = false;

  @override
  void dispose() {
    alias.dispose();
    integrante.dispose();
    linea.dispose();
    super.dispose();
  }

  /// Toma el GPS una vez y guarda el centro de la zona de 250 m más cercana (lo que llega a puntual.db).
  Future<void> elegirZona() async {
    setState(() => ubicando = true);
    try {
      final p = await posicionActual(context);
      if (p == null) return;
      final zonas = widget.cat.zonas;
      var mejor = zonas.first;
      var menor = double.infinity;
      for (final z in zonas) {
        final d = distanciaMetros(p.latitude, p.longitude, z.lat, z.lon);
        if (d < menor) {
          menor = d;
          mejor = z;
        }
      }
      if (!mounted) return;
      if (menor > 500) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Estás fuera del área de estudio de Puntual.')),
        );
        return;
      }
      await widget.cambiar((b) {
        b.zona = {'lat': mejor.lat, 'lon': mejor.lon};
        b.nombreZona = mejor.nombre;
      });
    } finally {
      if (mounted) setState(() => ubicando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.b;
    final problemas = b.problemas();
    final zonaLatLng = b.zona == null ? null : LatLng(b.zona!['lat']!, b.zona!['lon']!);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      children: [
        Row(
          children: [
            const LogoPuntual(lado: 48),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Puntual · Bitácora', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.4)),
                  Text('Equipo CodeJAM · UPLA Huancayo', style: estiloMono(size: 11, color: tenuePuntual)),
                ],
              ),
            ),
            Ficha(
              problemas.isEmpty ? 'LISTO' : '${problemas.length} PEND.',
              fondo: problemas.isEmpty ? verdePuntual : ambarPuntual,
              tinta: Colors.white,
            ),
          ],
        ),
        const SizedBox(height: 16),
        TarjetaPuntual(
          acentoIzquierdo: b.consentimiento ? verdePuntual : ambarPuntual,
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
          child: CheckboxListTile(
            value: b.consentimiento,
            onChanged: (x) => widget.cambiar((b) => b.consentimiento = x!),
            title: const Text('Acepto participar', style: TextStyle(fontWeight: FontWeight.w700)),
            subtitle: const Text(
              'Mis viajes se usan solo para validar Puntual (III Hackathon UPLA). El recorrido GPS queda en mi teléfono '
              'y solo sale si yo exporto el archivo. En puntual.db se guardan los tramos y la zona de 250 m con alias, '
              'sin nombre ni dirección (Ley N.° 29733).',
              style: TextStyle(fontSize: 12.5, height: 1.35),
            ),
          ),
        ),
        const SizedBox(height: 16),
        const Rotulo('DATOS DEL PARTICIPANTE'),
        const SizedBox(height: 8),
        TextField(
          controller: alias,
          decoration: const InputDecoration(labelText: 'Alias (ej. est-07, sin tu nombre)'),
          onChanged: (x) => widget.cambiar((b) => b.alias = x),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: integrante,
          decoration: const InputDecoration(labelText: 'Integrante de CodeJAM que te registra'),
          onChanged: (x) => widget.cambiar((b) => b.integrante = x),
        ),
        const SizedBox(height: 18),
        const Rotulo('MODO HABITUAL'),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: [for (final m in modos) ButtonSegment(value: m, label: Text(m == 'combi' ? 'Combi' : nombresModo[m]!))],
          selected: {b.modo},
          onSelectionChanged: (s) => widget.cambiar((b) => b.modo = s.first),
        ),
        if (b.modo == 'combi') ...[
          const SizedBox(height: 10),
          TextField(
            controller: linea,
            decoration: const InputDecoration(labelText: 'Línea habitual'),
            onChanged: (x) => widget.cambiar((b) => b.linea = x.trim()),
          ),
        ],
        const SizedBox(height: 18),
        const Rotulo('PERFIL DE RUTA'),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: [for (final p in perfiles) ButtonSegment(value: p, label: Text(nombresPerfil[p]!))],
          selected: {b.perfil},
          onSelectionChanged: (s) => widget.cambiar((b) => b.perfil = s.first),
        ),
        const SizedBox(height: 18),
        const Rotulo('ZONA DE ORIGEN (RADIO 250 M)', acento: 'PRIVACIDAD'),
        const SizedBox(height: 8),
        TarjetaPuntual(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                height: 200,
                child: MapaPuntual(
                  red: widget.red,
                  zonaCentro: zonaLatLng,
                  centroInicial: zonaLatLng ?? centroHuancayo,
                  zoomInicial: zonaLatLng != null ? 15.2 : 13.6,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                b.zona == null
                    ? 'Aún sin elegir. Toca el botón estando en casa: solo se guarda el centro de tu zona de 250 m.'
                    : '${b.nombreZona ?? 'Zona elegida'} · centro ${b.zona!['lat']!.toStringAsFixed(4)}, ${b.zona!['lon']!.toStringAsFixed(4)}',
                style: estiloMono(size: 11, color: b.zona == null ? tenuePuntual : tintaPuntual),
              ),
              const SizedBox(height: 10),
              FilledButton.icon(
                onPressed: ubicando ? null : elegirZona,
                icon: ubicando
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.my_location),
                label: Text(b.zona == null ? 'Ubicar mi zona con GPS' : 'Actualizar mi zona con GPS'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        TarjetaPuntual(
          fondo: papelPuntual,
          padding: const EdgeInsets.all(12),
          child: Text(
            'Entrega: toca EXPORTAR arriba, copia el archivo JSON en datos/bitacora/ y ejecuta «npm run bitacora».',
            style: estiloMono(size: 10.5, color: tenuePuntual, height: 1.45),
          ),
        ),
      ],
    );
  }
}
