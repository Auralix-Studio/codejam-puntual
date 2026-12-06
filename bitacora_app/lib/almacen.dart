// Guarda la bitácora en un archivo JSON dentro del teléfono (funciona sin internet) y la exporta.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart' show rootBundle;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import 'modelo.dart';

class Almacen {
  static Future<File> _archivo() async {
    final carpeta = await getApplicationDocumentsDirectory();
    return File('${carpeta.path}/bitacora_puntual.json');
  }

  static Future<Bitacora> cargar() async {
    final f = await _archivo();
    if (!await f.exists()) return Bitacora();
    return Bitacora.deJson(jsonDecode(await f.readAsString()));
  }

  /// Se llama después de cada cambio: si el teléfono se apaga, no se pierde nada.
  /// Escribe primero en un archivo temporal y luego lo renombra, para no dejar un archivo a medias.
  static Future<void> guardar(Bitacora b) async {
    final f = await _archivo();
    final temporal = File('${f.path}.tmp');
    await temporal.writeAsString(jsonEncode(b.aJsonLocal()), flush: true);
    await temporal.rename(f.path);
  }

  static Future<Catalogo> catalogo() async =>
      Catalogo.deJson(jsonDecode(await rootBundle.loadString('assets/catalogo.json')));

  /// Escribe el archivo para puntual.db y abre el menú de compartir (WhatsApp, Drive, correo…).
  static Future<String> exportar(Bitacora b) async {
    final carpeta = await getApplicationDocumentsDirectory();
    final alias = b.alias.trim().replaceAll(RegExp(r'[^A-Za-z0-9_-]'), '_');
    final f = File('${carpeta.path}/bitacora_${alias}_${aaaammdd(DateTime.now())}.json');
    await f.writeAsString(const JsonEncoder.withIndent('  ').convert(b.aExportar()), flush: true);
    await SharePlus.instance.share(ShareParams(
      files: [XFile(f.path, mimeType: 'application/json')],
      text: 'Bitácora Puntual de ${b.alias}: copiar en datos/bitacora/ y ejecutar npm run bitacora',
    ));
    return f.path;
  }
}
