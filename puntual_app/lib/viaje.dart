// Pantalla «Mi viaje»: la persona marca de dónde sale, su hora de entrada y cómo viaja; el servidor
// devuelve a qué hora salir, por dónde ir y dónde bajar. El mapa ocupa toda la pantalla y el resultado
// va en un panel que se desliza desde abajo. Responsable: Jhonstyn Vega (interfaz).
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import 'ajustes.dart';
import 'api.dart';
import 'logo.dart';
import 'lugares.dart';
import 'mapa.dart';
import 'tema.dart';

const _origenInicial = LatLng(-12.0686, -75.2103); // centro de Huancayo, de ejemplo
const _destinoInicial = 'Universidad Peruana Los Andes';

const nombrePerfil = {
  'rapida': 'La más rápida',
  'equilibrada': 'Equilibrada',
  'segura': 'La más segura',
  'accesible': 'Accesible',
};

const _iconoPerfil = {
  'rapida': Icons.bolt,
  'equilibrada': Icons.balance,
  'segura': Icons.shield_outlined,
  'accesible': Icons.accessible,
};

const _verdeClaro = Color(0xFFDCEEE6);

String minutos(double m) => '${m.toStringAsFixed(m < 10 ? 1 : 0).replaceAll('.', ',')} min';

/// «06:40» + 12,4 min → «06:52».
String sumarMinutos(String hhmm, double m) {
  final p = hhmm.split(':');
  final total = (int.parse(p[0]) * 60 + int.parse(p[1]) + m.round()) % (24 * 60);
  return '${(total ~/ 60).toString().padLeft(2, '0')}:${(total % 60).toString().padLeft(2, '0')}';
}

/// Cuánto falta para salir, contando desde [ahora]. Si la hora ya pasó hoy, es la de mañana.
String faltaParaSalir(String salida, DateTime ahora) {
  final p = salida.split(':');
  final hoy = DateTime(ahora.year, ahora.month, ahora.day, int.parse(p[0]), int.parse(p[1]));
  final cuando = hoy.isBefore(ahora) ? hoy.add(const Duration(days: 1)) : hoy;
  final m = cuando.difference(ahora).inMinutes;
  if (m < 1) return '¡Sal ahora!';
  final dia = cuando.day != ahora.day ? ' (mañana)' : '';
  if (m < 60) return 'Faltan $m min$dia';
  return 'Faltan ${m ~/ 60} h ${(m % 60).toString().padLeft(2, '0')} min$dia';
}

class PantallaViaje extends StatefulWidget {
  final ClientePuntual cliente;
  final Mapa mapa;
  final Ajustes ajustes;
  final Preferencias preferencias;
  const PantallaViaje({super.key, required this.cliente, required this.mapa, required this.ajustes, required this.preferencias});
  @override
  State<PantallaViaje> createState() => _PantallaViajeState();
}

class _PantallaViajeState extends State<PantallaViaje> {
  LatLng _origen = _origenInicial;
  String _origenTexto = 'Ejemplo: centro de Huancayo';
  String _origenTipo = 'ejemplo'; // ejemplo, gps, casa, lugar, mapa
  bool _buscandoGps = false;
  LatLng? _gps; // posición en vivo (punto azul)
  double _precision = 0;
  StreamSubscription<Position>? _seguimiento;
  Enfoque? _enfoque;
  bool _lluviaManual = false;
  Trafico? _trafico;
  bool _verTrafico = true;
  late final List<int> _avenidas = [for (final t in widget.mapa.tramos) if (t.clase == 'principal') t.id];
  String? _climaTexto;
  late final List<Lugar> _indice = indiceDeLugares(widget.mapa);
  Preferencias get _prefs => widget.preferencias;
  late String _destino = widget.mapa.destinos.contains(_prefs.destino)
      ? _prefs.destino!
      : (widget.mapa.destinos.contains(_destinoInicial) ? _destinoInicial : widget.mapa.destinos.first);
  late TimeOfDay _entrada = _leerHora(_prefs.entrada) ?? const TimeOfDay(hour: 7, minute: 0);
  late String _modo = const ['taxi', 'auto', 'pie'].contains(_prefs.modo) ? _prefs.modo! : 'taxi';
  String _perfil = 'equilibrada';
  String _lluvia = 'sin';

  Plan? _plan;
  List<LatLng>? _encuadre;
  String? _error;
  bool _cargando = false;
  int _pedidoActual = 0;
  Timer? _espera;
  late final Timer _reloj;
  DateTime _ahora = DateTime.now();

  @override
  void initState() {
    super.initState();
    final casa = _prefs.casa;
    if (casa != null && widget.mapa.contiene(casa)) {
      _origen = casa;
      _origenTexto = 'Casa';
      _origenTipo = 'casa';
      _calcular();
    } else {
      _calcular();
      _usarUbicacion(silencioso: true); // si hay permiso y estás en el área, parte de tu posición
    }
    _consultarClima();
    _reloj = Timer.periodic(const Duration(seconds: 20), (_) => setState(() => _ahora = DateTime.now()));
  }

  @override
  void dispose() {
    _espera?.cancel();
    _reloj.cancel();
    _seguimiento?.cancel();
    super.dispose();
  }

  static TimeOfDay? _leerHora(String? hhmm) {
    final p = hhmm?.split(':');
    if (p == null || p.length != 2) return null;
    final h = int.tryParse(p[0]), m = int.tryParse(p[1]);
    return h == null || m == null ? null : TimeOfDay(hour: h, minute: m);
  }

  /// Pide el pronóstico de lluvia para la hora de entrada y, si la persona no lo eligió a mano, lo aplica.
  Future<void> _consultarClima() async {
    final hora = _horaEntrada;
    try {
      final c = await widget.cliente.clima(hora);
      if (!mounted || hora != _horaEntrada) return;
      final mm = c.mm.toStringAsFixed(1).replaceAll('.', ',');
      setState(() => _climaTexto = 'Pronóstico para las ${hora.substring(0, 2)}:00: $mm mm de lluvia (${c.fuente}).');
      if (!_lluviaManual && c.lluvia != _lluvia) _cambiar(() => _lluvia = c.lluvia);
    } on ErrorPuntual {
      if (mounted) setState(() => _climaTexto = 'No se pudo consultar el pronóstico; elige la lluvia a mano.');
    }
  }

  /// Tráfico que estima el modelo a la hora en que estarás en la calle (la de salida).
  Future<void> _consultarTrafico(String hora) async {
    try {
      final t = await widget.cliente.trafico(hora, _lluvia);
      if (mounted) setState(() => _trafico = t);
    } on ErrorPuntual {
      if (mounted) setState(() => _trafico = null);
    }
  }

  static Color colorTrafico(double factor) =>
      factor >= 1.5 ? rojoPuntual : (factor >= 1.15 ? ambarPuntual : const Color(0xFF2E9E5B));

  String get _horaEntrada => '${_entrada.hour.toString().padLeft(2, '0')}:${_entrada.minute.toString().padLeft(2, '0')}';
  String get _vehiculo => _modo == 'taxi' ? 'taxi' : 'auto';

  /// Recalcula poco después del último cambio; si llegan respuestas viejas, se descartan.
  void _programar() {
    _espera?.cancel();
    _espera = Timer(const Duration(milliseconds: 250), _calcular);
  }

  Future<void> _calcular() async {
    final numero = ++_pedidoActual;
    setState(() => _cargando = true);
    Plan? plan;
    String? error;
    try {
      plan = await widget.cliente.plan(Pedido(
        origen: _origen,
        destino: _destino,
        entrada: _horaEntrada,
        modo: _modo,
        perfil: _perfil,
        lluvia: _lluvia,
      ));
    } on ErrorPuntual catch (e) {
      error = e.mensaje;
    }
    if (!mounted || numero != _pedidoActual) return;
    _prefs.guardarViaje(destino: _destino, entrada: _horaEntrada, modo: _modo);
    setState(() {
      _cargando = false;
      _plan = plan;
      _error = error;
      if (plan != null) _encuadre = _puntosDeRuta(plan);
    });
    if (plan != null) _consultarTrafico(plan.recomendada.salida);
  }

  void _cambiar(VoidCallback cambio) {
    setState(cambio);
    _programar();
  }

  Future<void> _elegirHora() async {
    final h = await showTimePicker(context: context, initialTime: _entrada, helpText: 'Hora de entrada');
    if (h == null) return;
    _cambiar(() => _entrada = h);
    _consultarClima();
  }

  void _abrirAjustes() => Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => Scaffold(appBar: AppBar(title: const Text('Ajustes')), body: PantallaAjustes(ajustes: widget.ajustes)),
      ));

  // --- Origen: GPS, búsqueda, casa o toque en el mapa --------------------------------------------

  void _ponerOrigen(LatLng p, String texto, String tipo) => _cambiar(() {
        _origen = p;
        _origenTexto = texto;
        _origenTipo = tipo;
      });

  void _avisar(String texto) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(texto), behavior: SnackBarBehavior.floating));
  }

  Future<void> _usarUbicacion({bool silencioso = false}) async {
    setState(() => _buscandoGps = true);
    try {
      if (!await Geolocator.isLocationServiceEnabled()) throw 'Activa la ubicación (GPS) del celular.';
      var permiso = await Geolocator.checkPermission();
      if (permiso == LocationPermission.denied) permiso = await Geolocator.requestPermission();
      if (permiso == LocationPermission.denied || permiso == LocationPermission.deniedForever) {
        throw 'Sin permiso de ubicación. Puedes buscar una calle o tocar el mapa.';
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.best, timeLimit: Duration(seconds: 25)),
      );
      final p = LatLng(pos.latitude, pos.longitude);
      setState(() {
        _gps = p;
        _precision = pos.accuracy;
        _enfoque = Enfoque(p); // acerca el mapa a tu posición
      });
      _seguir();
      if (!widget.mapa.contiene(p)) {
        throw 'Estás fuera del área que cubre el mapa de Puntual. Busca una calle o toca el mapa.';
      }
      _ponerOrigen(p, 'Mi ubicación', 'gps');
      if (!silencioso && pos.accuracy > 60) {
        _avisar('Ubicación aproximada (± ${pos.accuracy.round()} m). Al aire libre el GPS se afina en unos segundos.');
      }
    } catch (e) {
      if (!silencioso) _avisar(e is String ? e : 'No se pudo obtener tu ubicación. Intenta de nuevo al aire libre.');
    } finally {
      if (mounted) setState(() => _buscandoGps = false);
    }
  }

  /// Sigue la posición en vivo: mueve el punto azul y, si sales desde tu ubicación, la afina.
  void _seguir() {
    _seguimiento ??= Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.best, distanceFilter: 5),
    ).listen((pos) {
      if (!mounted) return;
      final p = LatLng(pos.latitude, pos.longitude);
      final mejora = _origenTipo == 'gps' && const Distance().as(LengthUnit.Meter, p, _origen) > 25;
      setState(() {
        _gps = p;
        _precision = pos.accuracy;
      });
      if (mejora && widget.mapa.contiene(p)) _ponerOrigen(p, 'Mi ubicación', 'gps');
    }, onError: (_) {});
  }

  /// Nombre de la calle más cercana a un punto tocado en el mapa.
  String _calleCercana(LatLng p) {
    const d = Distance();
    var mejor = double.infinity;
    var nombre = '';
    for (final t in widget.mapa.tramos) {
      if (t.nombre.isEmpty) continue;
      for (final q in t.puntos) {
        final m = d.as(LengthUnit.Meter, p, q);
        if (m < mejor) {
          mejor = m;
          nombre = t.nombre;
        }
      }
    }
    return mejor < 150 ? 'Cerca de $nombre' : 'Punto en el mapa';
  }

  Future<void> _guardarCasa() async {
    await _prefs.guardarCasa(_origen);
    setState(() {
      _origenTexto = 'Casa';
      _origenTipo = 'casa';
    });
    _avisar('Guardado. La próxima vez Puntual partirá de tu casa.');
  }

  Future<void> _elegirOrigen() async {
    final elegido = await showModalBottomSheet<Lugar>(
      context: context,
      isScrollControlled: true,
      backgroundColor: papelPuntual,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _BuscadorOrigen(indice: _indice, casa: _prefs.casa),
    );
    if (elegido == null) return;
    if (elegido.tipo == 'gps') return _usarUbicacion();
    _ponerOrigen(elegido.punto, elegido.tipo == 'casa' ? 'Casa' : elegido.nombre, elegido.tipo == 'casa' ? 'casa' : 'lugar');
  }

  // --- Mapa -------------------------------------------------------------------------------------

  /// Origen, destino y todos los puntos de la ruta, para que el mapa los muestre completos.
  List<LatLng> _puntosDeRuta(Plan p) {
    final porId = {for (final t in widget.mapa.tramos) t.id: t};
    return [
      _origen,
      p.destino,
      for (final id in [...p.recomendada.tramosVehiculo, ...p.recomendada.tramosPie]) ...?porId[id]?.puntos,
    ];
  }

  List<Capa> get _capas {
    final p = _plan;
    if (p == null) return const [];
    final v = p.recomendada;
    final h = p.minutosAntes != null ? p.habitual : null;
    final tr = _trafico;
    return [
      if (_verTrafico && tr != null) Capa(_avenidas, colorTrafico(tr.principal).withValues(alpha: 0.6), grosor: 4),
      if (h != null) Capa([...h.tramosVehiculo, ...h.tramosPie], colorHabitual, grosor: 4, punteada: true),
      Capa(v.tramosVehiculo, Colors.white, grosor: 9), // borde blanco para que la ruta resalte
      Capa(v.tramosVehiculo, colorVehiculo, grosor: 5.5),
      Capa(v.tramosPie, colorPie, grosor: 4.5, punteada: true),
    ];
  }

  List<Marca> get _marcas {
    final p = _plan;
    return [
      // Si sales desde tu ubicación, el punto azul en vivo ya marca el origen.
      if (_origenTipo != 'gps' || _gps == null)
        Marca(_origen, tintaPuntual, _origenTipo == 'casa' ? Icons.home_rounded : Icons.trip_origin),
      if (p != null) Marca(p.destino, verdePuntual, Icons.school_rounded),
      if (p != null && _modo != 'pie' && !p.recomendada.directo) Marca(p.recomendada.bajada, azulPuntual, Icons.place),
    ];
  }

  // --- Interfaz ---------------------------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    final alto = MediaQuery.sizeOf(context).height;
    final arriba = MediaQuery.paddingOf(context).top;
    return Stack(children: [
      Positioned.fill(
        child: MapaPuntual(
          mapa: widget.mapa,
          capas: _capas,
          marcas: _marcas,
          encuadre: _encuadre,
          posicion: _gps,
          precision: _precision,
          enfoque: _enfoque,
          relleno: EdgeInsets.fromLTRB(36, arriba + 130, 36, alto * 0.5 + 16),
          alTocar: (p) => _ponerOrigen(p, _calleCercana(p), 'mapa'),
        ),
      ),
      // Barra superior flotante: marca, indicación y ajustes.
      Positioned(
        left: 12,
        right: 12,
        top: arriba + 10,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            _Pastilla(
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const LogoPuntual(lado: 26),
                const SizedBox(width: 8),
                Text('Puntual', style: Theme.of(context).textTheme.titleMedium),
              ]),
            ),
            const Spacer(),
            _Pastilla(
              redonda: true,
              child: IconButton(
                tooltip: _verTrafico ? 'Ocultar tráfico estimado' : 'Ver tráfico estimado',
                onPressed: () => setState(() => _verTrafico = !_verTrafico),
                icon: Icon(Icons.traffic_rounded, color: _verTrafico ? naranjaPuntual : tenuePuntual),
              ),
            ),
            const SizedBox(width: 8),
            _Pastilla(
              redonda: true,
              child: IconButton(
                tooltip: 'Usar mi ubicación',
                onPressed: _buscandoGps ? null : _usarUbicacion,
                icon: _buscandoGps
                    ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.my_location_rounded, color: azulPuntual),
              ),
            ),
            const SizedBox(width: 8),
            _Pastilla(
              redonda: true,
              child: IconButton(
                tooltip: 'Ajustes',
                onPressed: _abrirAjustes,
                icon: const Icon(Icons.tune_rounded, color: tintaPuntual),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          GestureDetector(
            onTap: _elegirOrigen,
            child: _Pastilla(
              child: Row(children: [
                Container(
                  padding: const EdgeInsets.all(7),
                  decoration: const BoxDecoration(color: _verdeClaro, shape: BoxShape.circle),
                  child: const Icon(Icons.search_rounded, size: 18, color: verdePuntual),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('SALES DESDE', style: estiloMono(size: 9.5, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 1.2)),
                    Text(_origenTexto, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700)),
                  ]),
                ),
                if (_cargando)
                  const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                else
                  const Icon(Icons.edit_location_alt_outlined, size: 20, color: tenuePuntual),
              ]),
            ),
          ),
        ]),
      ),
      DraggableScrollableSheet(
        initialChildSize: 0.5,
        minChildSize: 0.22,
        maxChildSize: 0.93,
        snap: true,
        snapSizes: const [0.5],
        builder: (context, desplazar) => DecoratedBox(
          decoration: const BoxDecoration(
            color: papelPuntual,
            borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
            boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 24, offset: Offset(0, -4))],
          ),
          child: ListView(
            controller: desplazar,
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
            children: [
              Center(
                child: Container(
                  width: 42,
                  height: 5,
                  decoration: BoxDecoration(color: lineaPuntual, borderRadius: BorderRadius.circular(3)),
                ),
              ),
              const SizedBox(height: 14),
              _resultado(context),
              if (_origenTipo == 'ejemplo')
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text('Este es un viaje de ejemplo. Toca el buscador de arriba, el botón de ubicación o el mapa para poner tu punto de partida.',
                      style: Theme.of(context).textTheme.bodySmall),
                )
              else if (_origenTipo != 'casa')
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: _guardarCasa,
                      icon: const Icon(Icons.home_outlined),
                      label: const Text('Guardar este punto como mi casa'),
                    ),
                  ),
                ),
              const SizedBox(height: 22),
              const Rotulo('Tu viaje', acento: '02'),
              const SizedBox(height: 12),
              _formulario(context),
              const SizedBox(height: 18),
              Text(
                'Estimaciones del modelo sobre la red vial de OpenStreetMap, no mediciones. '
                'El transporte público (combi, colectivo, bus) se agregará cuando se mapeen sus líneas.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    ]);
  }

  // --- Resultado --------------------------------------------------------------------------------

  Widget _resultado(BuildContext context) {
    final p = _plan;
    if (_error != null) {
      return TarjetaPuntual(
        acentoIzquierdo: rojoPuntual,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_error!),
          const SizedBox(height: 8),
          OutlinedButton.icon(onPressed: _calcular, icon: const Icon(Icons.refresh), label: const Text('Reintentar')),
        ]),
      );
    }
    if (p == null) return const Center(child: Padding(padding: EdgeInsets.all(28), child: CircularProgressIndicator()));
    final v = p.recomendada;
    return AnimatedOpacity(
      opacity: _cargando ? 0.55 : 1,
      duration: const Duration(milliseconds: 200),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _tarjetaSalida(context, p, v),
        if (_trafico case final tr?) ...[const SizedBox(height: 12), _tarjetaTrafico(tr)],
        const SizedBox(height: 4),
        _comoSeCalcula(context, p, v),
        if (p.minutosAntes != null && p.habitual != null) ...[const SizedBox(height: 12), _aviso(p)],
        const SizedBox(height: 22),
        const Rotulo('Tu recorrido', acento: '01'),
        const SizedBox(height: 12),
        _recorrido(context, p, v),
        if (p.perfiles.isNotEmpty) ...[const SizedBox(height: 20), _perfiles(context, p)],
      ]),
    );
  }

  Widget _tarjetaSalida(BuildContext context, Plan p, Viaje v) => Container(
        padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [verdeHondoPuntual, verdePuntual],
          ),
          boxShadow: const [BoxShadow(color: Color(0x400B6E4F), blurRadius: 18, offset: Offset(0, 8))],
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text('SAL A LAS', style: estiloMono(size: 11, weight: FontWeight.w700, color: mentaPuntual, letterSpacing: 1.6)),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(20)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.timer_outlined, size: 14, color: Colors.white),
                const SizedBox(width: 5),
                Text(faltaParaSalir(v.salida, _ahora), style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
              ]),
            ),
          ]),
          const SizedBox(height: 10),
          RelojBaldosas(v.salida, tamano: 40, fondo: Colors.white, tinta: verdeHondoPuntual, separador: Colors.white),
          const SizedBox(height: 16),
          Container(height: 1, color: Colors.white.withValues(alpha: 0.18)),
          const SizedBox(height: 12),
          Row(children: [
            _datoClaro(Icons.flag_rounded, v.llegada, 'llegas'),
            _datoClaro(Icons.school_rounded, p.entrada, 'entrada'),
            _datoClaro(Icons.route_rounded, minutos(v.total), 'de viaje'),
          ]),
        ]),
      );

  Widget _tarjetaTrafico(Trafico tr) {
    final c = colorTrafico(tr.principal);
    final veces = tr.principal.toStringAsFixed(2).replaceAll(RegExp(r'0$'), '').replaceAll('.', ',');
    final estado = tr.horaPunta
        ? 'Hora punta (${tr.franja}): las avenidas van $veces veces más lento.'
        : (tr.principal > 1 ? 'Sin hora punta, pero la lluvia hace las avenidas $veces veces más lentas.' : 'Fuera de hora punta: tráfico fluido.');
    return TarjetaPuntual(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(children: [
        Container(
          padding: const EdgeInsets.all(7),
          decoration: BoxDecoration(color: c.withValues(alpha: 0.15), shape: BoxShape.circle),
          child: Icon(Icons.traffic_rounded, size: 18, color: c),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Tráfico estimado a las ${tr.hora}', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
            Text('$estado Modelo, no tráfico en vivo.', style: Theme.of(context).textTheme.bodySmall),
          ]),
        ),
      ]),
    );
  }

  /// Explica de dónde sale la hora: ruta con Dijkstra, tiempo por calle y la fórmula de salida.
  Widget _comoSeCalcula(BuildContext context, Plan p, Viaje v) {
    final t = Theme.of(context).textTheme;
    final q = p.margen.toString().replaceAll('.', ',');
    final conMargen = minutos(v.total * p.margen);
    Widget punto(String n, String texto) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              width: 20,
              height: 20,
              alignment: Alignment.center,
              decoration: const BoxDecoration(color: _verdeClaro, shape: BoxShape.circle),
              child: Text(n, style: estiloMono(size: 11, weight: FontWeight.w700, color: verdePuntual)),
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(texto, style: t.bodyMedium)),
          ]),
        );
    return Theme(
      data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
      child: ExpansionTile(
        tilePadding: const EdgeInsets.symmetric(horizontal: 4),
        childrenPadding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
        leading: const Icon(Icons.calculate_outlined, color: verdePuntual),
        title: Text('¿De dónde sale esta hora?', style: t.titleSmall),
        children: [
          punto('1', 'Puntual busca la ruta más rápida por las calles reales de Huancayo (OpenStreetMap) con el algoritmo de Dijkstra.'),
          punto('2', 'Cada calle tarda su largo entre la velocidad de su tipo de vía. En hora punta (6:30–8:15, 12:30–14:00 y 17:30–19:30) las avenidas cuentan 1,6 veces más lento; la lluvia suma hasta 30 %.'),
          punto('3', 'Hora de salida = entrada − viaje × q − 5 min de colchón. Aquí: ${p.entrada} − ${minutos(v.total)} × $q ($conMargen) − 5 min → sal a las ${v.salida}.'),
          Text(
            'Las velocidades y los factores son supuestos iniciales del modelo, no mediciones en vivo; se calibran con los viajes '
            'registrados en Puntual Bitácora. q = 1,15 cuando no hay historial; con 10 viajes o más, el modelo lo toma del percentil 80 de esos viajes.',
            style: t.bodySmall,
          ),
        ],
      ),
    );
  }

  Widget _datoClaro(IconData icono, String valor, String etiqueta) => Expanded(
        child: Row(children: [
          Icon(icono, size: 16, color: mentaPuntual),
          const SizedBox(width: 6),
          Flexible(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(valor, style: estiloMono(size: 14, weight: FontWeight.w700, color: Colors.white)),
              Text(etiqueta, style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.75))),
            ]),
          ),
        ]),
      );

  Widget _aviso(Plan p) => TarjetaPuntual(
        fondo: avisoFondoPuntual,
        borde: ambarPuntual,
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.warning_amber_rounded, color: ambarPuntual),
          const SizedBox(width: 10),
          Expanded(
            child: Text.rich(TextSpan(children: [
              TextSpan(text: 'Sal ${p.minutosAntes} min antes de lo habitual. ', style: const TextStyle(fontWeight: FontWeight.w700)),
              TextSpan(text: 'Sin estas condiciones saldrías a las ${p.habitual!.salida}. Motivo: ${p.causas.join('; ')}.'),
            ])),
          ),
        ]),
      );

  /// Línea de tiempo del viaje: cada paso con su hora, ícono y duración.
  Widget _recorrido(BuildContext context, Plan p, Viaje v) {
    final pasos = <_Paso>[];
    var hora = v.salida;
    void agregar(IconData i, Color c, String titulo, String? detalle, double duracion) {
      pasos.add(_Paso(i, c, hora, titulo, detalle, duracion));
      hora = sumarMinutos(hora, duracion);
    }

    final calles = v.calles.take(4).join(' → ') + (v.calles.length > 4 ? ' …' : '');
    if (_modo == 'pie') {
      agregar(_origenTipo == 'casa' ? Icons.home_rounded : Icons.trip_origin, tintaPuntual, _origenTipo == 'casa' ? 'Sales de casa' : 'Sales de $_origenTexto', null, 0);
      agregar(Icons.directions_walk_rounded, colorPie, 'Caminas', calles.isEmpty ? null : 'Por $calles', v.total);
    } else {
      agregar(_origenTipo == 'casa' ? Icons.home_rounded : Icons.trip_origin, tintaPuntual, _origenTipo == 'casa' ? 'Sales de casa' : 'Sales de $_origenTexto', null, 0);
      if (v.pieInicio >= 0.05) agregar(Icons.directions_walk_rounded, colorPie, 'Caminas hasta la pista', null, v.pieInicio);
      agregar(_modo == 'taxi' ? Icons.local_taxi_rounded : Icons.directions_car_rounded, colorVehiculo,
          _modo == 'taxi' ? 'Tomas el taxi' : 'Vas en auto', calles.isEmpty ? null : 'Por $calles', v.vehiculo);
      if (v.directo) {
        if (v.transbordo >= 0.05) agregar(Icons.door_front_door_outlined, ambarPuntual, 'Te deja en la puerta', null, v.transbordo);
      } else {
        agregar(Icons.place, azulPuntual, _modo == 'taxi' ? 'Bajas en el punto azul' : 'Estacionas en el punto azul',
            'Es el punto de bajada más conveniente', v.transbordo);
        if (v.pieFinal >= 0.05) agregar(Icons.directions_walk_rounded, colorPie, 'Caminas hasta la puerta', null, v.pieFinal);
      }
    }
    pasos.add(_Paso(Icons.school_rounded, verdePuntual, v.llegada, 'Llegas a $_destino', 'Entrada a las ${p.entrada}', 0));

    return Column(children: [
      _barraDesglose(v),
      const SizedBox(height: 14),
      for (var i = 0; i < pasos.length; i++) _filaPaso(context, pasos[i], ultimo: i == pasos.length - 1),
    ]);
  }

  Widget _barraDesglose(Viaje v) {
    final partes = <(double, Color)>[
      if (_modo == 'pie')
        (v.total, colorPie)
      else ...[
        (v.pieInicio, colorPie),
        (v.vehiculo, colorVehiculo),
        (v.transbordo, ambarPuntual),
        (v.pieFinal, colorPie),
      ],
    ].where((p) => p.$1 >= 0.05).toList();
    return ClipRRect(
      borderRadius: BorderRadius.circular(6),
      child: SizedBox(
        height: 12,
        child: Row(children: [
          for (var i = 0; i < partes.length; i++) ...[
            if (i > 0) const SizedBox(width: 2),
            Expanded(flex: (partes[i].$1 * 100).round().clamp(1, 1 << 30), child: Container(color: partes[i].$2)),
          ],
        ]),
      ),
    );
  }

  Widget _filaPaso(BuildContext context, _Paso p, {required bool ultimo}) => IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(
            width: 48,
            child: Padding(
              padding: const EdgeInsets.only(top: 7),
              child: Text(p.hora, style: estiloMono(size: 12.5, weight: FontWeight.w700)),
            ),
          ),
          SizedBox(
            width: 34,
            child: Column(children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(color: p.color, shape: BoxShape.circle),
                child: Icon(p.icono, size: 17, color: Colors.white),
              ),
              if (!ultimo) Expanded(child: Container(width: 3, color: p.color.withValues(alpha: 0.35))),
            ]),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(top: 6, bottom: ultimo ? 0 : 16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(p.titulo, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700))),
                  if (p.duracion >= 0.05)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(color: p.color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)),
                      child: Text(minutos(p.duracion), style: estiloMono(size: 11.5, weight: FontWeight.w700, color: p.color)),
                    ),
                ]),
                if (p.detalle != null) ...[
                  const SizedBox(height: 2),
                  Text(p.detalle!, style: Theme.of(context).textTheme.bodySmall),
                ],
              ]),
            ),
          ),
        ]),
      );

  Widget _perfiles(BuildContext context, Plan p) {
    final primero = p.perfiles.first;
    final iguales = p.perfiles.every((x) => x.minutos == primero.minutos && x.riesgo == primero.riesgo);
    final riesgoMax = p.perfiles.map((x) => x.riesgo).fold<double>(0.001, (a, b) => b > a ? b : a);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('¿Rápida o segura?', style: Theme.of(context).textTheme.titleSmall),
      const SizedBox(height: 4),
      Text(
        iguales ? 'En este viaje todas las prioridades dan la misma ruta.' : 'Lo que cuesta cada prioridad en los tramos a pie.',
        style: Theme.of(context).textTheme.bodySmall,
      ),
      if (!iguales) ...[
        const SizedBox(height: 10),
        Row(children: [
          for (var i = 0; i < p.perfiles.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(child: _tarjetaPerfil(p.perfiles[i], riesgoMax)),
          ],
        ]),
      ],
    ]);
  }

  Widget _tarjetaPerfil(ComparacionPerfil x, double riesgoMax) {
    final elegido = x.perfil == _perfil;
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => _cambiar(() => _perfil = x.perfil),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: elegido ? _verdeClaro : superficiePuntual,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: elegido ? verdePuntual : lineaPuntual, width: elegido ? 1.6 : 1.2),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(_iconoPerfil[x.perfil] ?? Icons.alt_route, size: 18, color: elegido ? verdePuntual : tenuePuntual),
          const SizedBox(height: 6),
          Text(nombrePerfil[x.perfil] ?? x.perfil, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(minutos(x.minutos), style: estiloMono(size: 13, weight: FontWeight.w700)),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(3),
            child: LinearProgressIndicator(
              value: (x.riesgo / riesgoMax).clamp(0.04, 1),
              minHeight: 5,
              backgroundColor: lineaPuntual,
              color: Color.lerp(ambarPuntual, rojoPuntual, (x.riesgo / riesgoMax).clamp(0, 1)),
            ),
          ),
          const SizedBox(height: 3),
          Text('riesgo ${x.riesgo.toStringAsFixed(1).replaceAll('.', ',')}', style: estiloMono(size: 10, color: tenuePuntual)),
        ]),
      ),
    );
  }

  // --- Formulario -------------------------------------------------------------------------------

  Widget _formulario(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(children: [
            Expanded(
              flex: 3,
              child: _Casilla(
                icono: Icons.school_rounded,
                etiqueta: 'Destino',
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: _destino,
                    isExpanded: true,
                    isDense: true,
                    style: const TextStyle(fontFamily: fuenteTexto, fontSize: 14, fontWeight: FontWeight.w700, color: tintaPuntual),
                    items: [for (final d in widget.mapa.destinos) DropdownMenuItem(value: d, child: Text(d, overflow: TextOverflow.ellipsis))],
                    onChanged: (d) => _cambiar(() => _destino = d!),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 2,
              child: _Casilla(
                icono: Icons.alarm_rounded,
                etiqueta: 'Entrada',
                alTocar: _elegirHora,
                child: Text(_horaEntrada, style: estiloMono(size: 17, weight: FontWeight.w700)),
              ),
            ),
          ]),
          const SizedBox(height: 16),
          Text('¿Cómo vas?', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Row(children: [
            for (final (valor, icono, texto) in const [
              ('taxi', Icons.local_taxi_rounded, 'Taxi'),
              ('auto', Icons.directions_car_rounded, 'Auto'),
              ('pie', Icons.directions_walk_rounded, 'A pie'),
            ]) ...[
              if (valor != 'taxi') const SizedBox(width: 8),
              Expanded(
                child: _Opcion(
                  icono: icono,
                  texto: texto,
                  elegida: _modo == valor,
                  alTocar: () => _cambiar(() => _modo = valor),
                ),
              ),
            ],
          ]),
          const SizedBox(height: 16),
          Text('¿Lloverá a esa hora?', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (valor, icono, texto) in const [
              ('sin', Icons.wb_sunny_rounded, 'Sin lluvia'),
              ('ligera', Icons.grain_rounded, 'Ligera'),
              ('intensa', Icons.thunderstorm_rounded, 'Intensa'),
            ])
              ChoiceChip(
                avatar: Icon(icono, size: 16, color: _lluvia == valor ? Colors.white : tenuePuntual),
                label: Text(texto),
                selected: _lluvia == valor,
                showCheckmark: false,
                selectedColor: valor == 'sin' ? verdePuntual : azulPuntual,
                backgroundColor: superficiePuntual,
                side: BorderSide(color: _lluvia == valor ? Colors.transparent : lineaPuntual),
                labelStyle: TextStyle(fontWeight: FontWeight.w700, color: _lluvia == valor ? Colors.white : tintaPuntual),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                onSelected: (_) => _cambiar(() {
                  _lluvia = valor;
                  _lluviaManual = true;
                }),
              ),
            if (_lluviaManual)
              ActionChip(
                avatar: const Icon(Icons.autorenew_rounded, size: 16),
                label: const Text('Automático'),
                onPressed: () {
                  setState(() => _lluviaManual = false);
                  _consultarClima();
                },
              ),
          ]),
          if (_climaTexto != null) ...[
            const SizedBox(height: 6),
            Row(children: [
              Icon(_lluviaManual ? Icons.touch_app_outlined : Icons.cloud_sync_outlined, size: 14, color: tenuePuntual),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  _lluviaManual ? 'Elegido a mano. $_climaTexto' : 'Automático. $_climaTexto',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            ]),
          ],
          const SizedBox(height: 16),
          Text('Prioridad en los tramos a pie', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final e in nombrePerfil.entries)
              ChoiceChip(
                avatar: Icon(_iconoPerfil[e.key], size: 16, color: _perfil == e.key ? Colors.white : tenuePuntual),
                label: Text(e.value),
                selected: _perfil == e.key,
                showCheckmark: false,
                selectedColor: tintaPuntual,
                backgroundColor: superficiePuntual,
                side: BorderSide(color: _perfil == e.key ? Colors.transparent : lineaPuntual),
                labelStyle: TextStyle(fontWeight: FontWeight.w700, color: _perfil == e.key ? Colors.white : tintaPuntual),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                onSelected: (_) => _cambiar(() => _perfil = e.key),
              ),
          ]),
          if (_modo != 'pie') ...[
            const SizedBox(height: 6),
            Text('En $_vehiculo, la prioridad se aplica a lo que caminas.', style: Theme.of(context).textTheme.bodySmall),
          ],
        ],
      );
}

class _Paso {
  final IconData icono;
  final Color color;
  final String hora, titulo;
  final String? detalle;
  final double duracion;
  const _Paso(this.icono, this.color, this.hora, this.titulo, this.detalle, this.duracion);
}

/// Cápsula blanca con sombra que flota sobre el mapa.
class _Pastilla extends StatelessWidget {
  final Widget child;
  final bool redonda;
  const _Pastilla({required this.child, this.redonda = false});
  @override
  Widget build(BuildContext context) => Container(
        padding: redonda ? EdgeInsets.zero : const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: superficiePuntual,
          borderRadius: BorderRadius.circular(redonda ? 30 : 16),
          boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 12, offset: Offset(0, 3))],
        ),
        child: child,
      );
}

/// Casilla del formulario con ícono y rótulo pequeño.
class _Casilla extends StatelessWidget {
  final IconData icono;
  final String etiqueta;
  final Widget child;
  final VoidCallback? alTocar;
  const _Casilla({required this.icono, required this.etiqueta, required this.child, this.alTocar});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: alTocar,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 9, 10, 10),
          decoration: BoxDecoration(
            color: superficiePuntual,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: lineaPuntual, width: 1.2),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(icono, size: 14, color: verdePuntual),
              const SizedBox(width: 5),
              Text(etiqueta.toUpperCase(), style: estiloMono(size: 9.5, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 1.2)),
            ]),
            const SizedBox(height: 6),
            SizedBox(height: 24, child: Align(alignment: Alignment.centerLeft, child: child)),
          ]),
        ),
      );
}

/// Botón grande con ícono para elegir cómo se viaja.
class _Opcion extends StatelessWidget {
  final IconData icono;
  final String texto;
  final bool elegida;
  final VoidCallback alTocar;
  const _Opcion({required this.icono, required this.texto, required this.elegida, required this.alTocar});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: alTocar,
        borderRadius: BorderRadius.circular(16),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: elegida ? verdePuntual : superficiePuntual,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: elegida ? verdePuntual : lineaPuntual, width: 1.2),
            boxShadow: elegida ? const [BoxShadow(color: Color(0x330B6E4F), blurRadius: 10, offset: Offset(0, 4))] : null,
          ),
          child: Column(children: [
            Icon(icono, size: 26, color: elegida ? Colors.white : tintaPuntual),
            const SizedBox(height: 4),
            Text(texto, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: elegida ? Colors.white : tintaPuntual)),
          ]),
        ),
      );
}

/// Hoja para elegir el punto de partida: mi ubicación, casa o una calle o lugar por nombre.
class _BuscadorOrigen extends StatefulWidget {
  final List<Lugar> indice;
  final LatLng? casa;
  const _BuscadorOrigen({required this.indice, this.casa});
  @override
  State<_BuscadorOrigen> createState() => _BuscadorOrigenState();
}

class _BuscadorOrigenState extends State<_BuscadorOrigen> {
  String _consulta = '';

  @override
  Widget build(BuildContext context) {
    final resultados = buscarLugares(widget.indice, _consulta);
    final casa = widget.casa;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.75,
        child: Column(children: [
          const SizedBox(height: 10),
          Container(width: 42, height: 5, decoration: BoxDecoration(color: lineaPuntual, borderRadius: BorderRadius.circular(3))),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
            child: TextField(
              autofocus: true,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Busca una calle, avenida o lugar',
                prefixIcon: const Icon(Icons.search_rounded),
                filled: true,
                fillColor: superficiePuntual,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: lineaPuntual)),
              ),
              onChanged: (t) => setState(() => _consulta = t),
            ),
          ),
          Expanded(
            child: ListView(children: [
              _fila(Icons.my_location_rounded, azulPuntual, 'Usar mi ubicación actual', 'GPS del celular', const Lugar('Mi ubicación', 'gps', LatLng(0, 0))),
              if (casa != null) _fila(Icons.home_rounded, tintaPuntual, 'Casa', 'Guardada en este celular', Lugar('Casa', 'casa', casa)),
              if (_consulta.trim().isNotEmpty && resultados.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(20),
                  child: Text('No encontré ese nombre en el mapa. Prueba con otra palabra o toca el mapa.', textAlign: TextAlign.center),
                ),
              for (final l in resultados)
                _fila(iconoLugar(l.tipo), verdePuntual, l.nombre, switch (l.tipo) {
                  'universidad' => 'Universidad',
                  'paradero' => 'Paradero',
                  'estacionamiento' => 'Estacionamiento',
                  _ => 'Calle',
                }, l),
            ]),
          ),
        ]),
      ),
    );
  }

  Widget _fila(IconData icono, Color color, String titulo, String sub, Lugar valor) => ListTile(
        leading: CircleAvatar(backgroundColor: color.withValues(alpha: 0.12), child: Icon(icono, color: color, size: 20)),
        title: Text(titulo, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(sub),
        onTap: () => Navigator.of(context).pop(valor),
      );
}
