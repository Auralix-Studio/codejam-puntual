// Dirección del servidor Puntual, guardada en el teléfono. Así la misma app sirve con el servidor
// publicado en internet o con la laptop en la red Wi-Fi local, sin recompilar. Responsable: Jhonstyn Vega.
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'tema.dart';

/// Servidor publicado. Se puede cambiar al compilar: flutter build apk --dart-define=SERVIDOR=https://...
const servidorPorDefecto = String.fromEnvironment('SERVIDOR', defaultValue: 'https://puntual.aurx.pro');
const _clave = 'servidor';

class Ajustes extends ChangeNotifier {
  String servidor = servidorPorDefecto;

  ClientePuntual get cliente => ClientePuntual(servidor);

  Future<void> cargar() async {
    final p = await SharedPreferences.getInstance();
    servidor = p.getString(_clave) ?? servidorPorDefecto;
  }

  Future<void> cambiar(String nuevo) async {
    servidor = nuevo.trim().replaceAll(RegExp(r'/+$'), '');
    final p = await SharedPreferences.getInstance();
    await p.setString(_clave, servidor);
    notifyListeners();
  }
}

class PantallaAjustes extends StatefulWidget {
  final Ajustes ajustes;
  const PantallaAjustes({super.key, required this.ajustes});
  @override
  State<PantallaAjustes> createState() => _PantallaAjustesState();
}

class _PantallaAjustesState extends State<PantallaAjustes> {
  late final _campo = TextEditingController(text: widget.ajustes.servidor);
  String? _estado;
  bool _probando = false;

  Future<void> _probar() async {
    setState(() {
      _probando = true;
      _estado = null;
    });
    final inicio = DateTime.now();
    try {
      final m = await ClientePuntual(_campo.text).mapa();
      final ms = DateTime.now().difference(inicio).inMilliseconds;
      await widget.ajustes.cambiar(_campo.text);
      _estado = 'Conectado: red de ${m.tramos.length} tramos recibida en $ms ms. Guardado.';
    } on ErrorPuntual catch (e) {
      _estado = e.mensaje;
    }
    if (mounted) setState(() => _probando = false);
  }

  @override
  void dispose() {
    _campo.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(18),
        children: [
          const Rotulo('Servidor', acento: '01'),
          const SizedBox(height: 10),
          const Text(
            'El algoritmo de Puntual corre en el servidor (TypeScript). La app le envía tu pedido y muestra la respuesta.',
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _campo,
            keyboardType: TextInputType.url,
            autocorrect: false,
            decoration: const InputDecoration(labelText: 'Dirección del servidor'),
          ),
          const SizedBox(height: 8),
          Text(
            'Publicado: $servidorPorDefecto\nLaptop en la misma Wi-Fi: http://IP-de-la-laptop:3000 (la muestra npm start).',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: _probando ? null : _probar,
            icon: _probando
                ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : const Icon(Icons.wifi_tethering),
            label: const Text('Probar y guardar'),
          ),
          if (_estado != null) ...[
            const SizedBox(height: 12),
            TarjetaPuntual(child: Text(_estado!)),
          ],
          const SizedBox(height: 28),
          const Rotulo('Acerca de', acento: '02'),
          const SizedBox(height: 10),
          const Text(
            'Puntual · equipo CodeJAM, Universidad Peruana Los Andes. III Hackathon de Ingeniería de Sistemas 2026, '
            'Track 1. Mapa: © colaboradores de OpenStreetMap (ODbL).',
          ),
        ],
      );
}
