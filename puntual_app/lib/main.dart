// Puntual (app Flutter): la cara visible del algoritmo. Pide al servidor TypeScript la red vial y el plan
// de salida, y los muestra. Equipo CodeJAM, UPLA.
// Responsable: Jhonstyn Vega (interfaz), con Alessandro Villogas (servidor).
import 'package:flutter/material.dart';

import 'ajustes.dart';
import 'api.dart';
import 'logo.dart';
import 'lugares.dart';
import 'tema.dart';
import 'viaje.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final ajustes = Ajustes();
  await ajustes.cargar();
  final preferencias = await Preferencias.cargar();
  runApp(AppPuntual(ajustes: ajustes, preferencias: preferencias));
}

class AppPuntual extends StatelessWidget {
  final Ajustes ajustes;
  final Preferencias preferencias;
  const AppPuntual({super.key, required this.ajustes, required this.preferencias});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Puntual',
        debugShowCheckedModeBanner: false,
        theme: temaPuntual(),
        home: Inicio(ajustes: ajustes, preferencias: preferencias),
      );
}

class Inicio extends StatefulWidget {
  final Ajustes ajustes;
  final Preferencias preferencias;
  const Inicio({super.key, required this.ajustes, required this.preferencias});
  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  late Future<Mapa> _mapa = widget.ajustes.cliente.mapa();

  @override
  void initState() {
    super.initState();
    widget.ajustes.addListener(_recargar);
  }

  @override
  void dispose() {
    widget.ajustes.removeListener(_recargar);
    super.dispose();
  }

  /// Al cambiar de servidor se vuelve a pedir la red.
  void _recargar() => setState(() => _mapa = widget.ajustes.cliente.mapa());

  @override
  Widget build(BuildContext context) => Scaffold(
        body: FutureBuilder<Mapa>(
          future: _mapa,
          builder: (context, s) {
            if (s.hasError) return _sinConexion(s.error.toString());
            final mapa = s.data;
            if (mapa == null) return const _Bienvenida();
            final cliente = widget.ajustes.cliente;
            // La clave con el servidor rehace la pantalla si cambia la dirección.
            return PantallaViaje(key: ValueKey(cliente.base), cliente: cliente, mapa: mapa, ajustes: widget.ajustes, preferencias: widget.preferencias);
          },
        ),
      );

  Widget _sinConexion(String mensaje) => SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.cloud_off_rounded, size: 46, color: tenuePuntual),
              const SizedBox(height: 12),
              Text(mensaje, textAlign: TextAlign.center),
              const SizedBox(height: 6),
              Text('Servidor: ${widget.ajustes.servidor}', style: estiloMono(size: 11.5, color: tenuePuntual)),
              const SizedBox(height: 16),
              Wrap(spacing: 10, children: [
                FilledButton(onPressed: _recargar, child: const Text('Reintentar')),
                OutlinedButton(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => Scaffold(appBar: AppBar(title: const Text('Ajustes')), body: PantallaAjustes(ajustes: widget.ajustes)),
                  )),
                  child: const Text('Cambiar servidor'),
                ),
              ]),
            ]),
          ),
        ),
      );
}

/// Pantalla de carga con la marca mientras llega la red vial.
class _Bienvenida extends StatelessWidget {
  const _Bienvenida();
  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [verdeHondoPuntual, verdePuntual]),
        ),
        child: Center(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: papelPuntual, borderRadius: BorderRadius.circular(24)),
              child: const LogoPuntual(lado: 64),
            ),
            const SizedBox(height: 18),
            const Text('Puntual', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w700, color: Colors.white, letterSpacing: -0.8)),
            const SizedBox(height: 4),
            Text('Sal a tiempo, llega a tiempo', style: TextStyle(fontSize: 14, color: Colors.white.withValues(alpha: 0.8))),
            const SizedBox(height: 28),
            const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: mentaPuntual)),
          ]),
        ),
      );
}
