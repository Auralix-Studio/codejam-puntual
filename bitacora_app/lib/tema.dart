// Identidad visual de Puntual para la app Flutter: la misma de las láminas y la web
// (papel crema #F1EFE7, tinta #0F1A16, verde #0B6E4F, Instrument Sans e IBM Plex Mono,
// reloj en baldosas y fichas técnicas). Responsable del módulo de datos: Maricielo Cerrón.
import 'package:flutter/material.dart';

import 'logo.dart';
import 'modelo.dart';

const papelPuntual = Color(0xFFF1EFE7);
const superficiePuntual = Color(0xFFFBFAF6);
const mapaFondoPuntual = Color(0xFFEBE8DD);
const tenuePuntual = Color(0xFF5B6862);
const lineaPuntual = Color(0xFFD6DBD1);
const verdeHondoPuntual = Color(0xFF08513A);
const azulPuntual = Color(0xFF1F5FBF);
const ambarPuntual = Color(0xFFD69300);
const naranjaPuntual = Color(0xFFE8590C);
const rojoPuntual = Color(0xFFB3261E);
const moradoPuntual = Color(0xFF7A2FB5);
const avisoFondoPuntual = Color(0xFFFBF0CC);

const fuenteTexto = 'InstrumentSans';
const fuenteMono = 'IBMPlexMono';

const colorTramo = <String, Color>{
  'pie': azulPuntual,
  'espera': ambarPuntual,
  'vehiculo': verdePuntual,
};

const iconoTramo = <String, IconData>{
  'pie': Icons.directions_walk,
  'espera': Icons.schedule,
  'vehiculo': Icons.directions_bus_filled,
};

IconData iconoVehiculo(String? v) => switch (v) {
      'combi' => Icons.airport_shuttle,
      'colectivo' => Icons.local_taxi,
      'taxi' => Icons.local_taxi,
      'auto' => Icons.directions_car,
      'moto' => Icons.two_wheeler,
      _ => Icons.directions_bus,
    };

TextStyle estiloMono({
  double size = 12,
  FontWeight weight = FontWeight.w400,
  Color color = tintaPuntual,
  double? letterSpacing,
  double? height,
}) =>
    TextStyle(
      fontFamily: fuenteMono,
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: letterSpacing,
      height: height,
      fontFeatures: const [FontFeature.tabularFigures()],
    );

ThemeData temaPuntual() {
  final scheme = ColorScheme.fromSeed(
    seedColor: verdePuntual,
    brightness: Brightness.light,
  ).copyWith(
    primary: verdePuntual,
    onPrimary: Colors.white,
    primaryContainer: const Color(0xFFDCEEE6),
    onPrimaryContainer: tintaPuntual,
    secondary: tintaPuntual,
    onSecondary: papelPuntual,
    surface: superficiePuntual,
    onSurface: tintaPuntual,
    onSurfaceVariant: tenuePuntual,
    outline: lineaPuntual,
    outlineVariant: lineaPuntual,
    error: rojoPuntual,
    onError: Colors.white,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    fontFamily: fuenteTexto,
    scaffoldBackgroundColor: papelPuntual,
    dividerColor: lineaPuntual,
    dividerTheme: const DividerThemeData(color: lineaPuntual, thickness: 1, space: 24),
    appBarTheme: const AppBarTheme(
      backgroundColor: papelPuntual,
      foregroundColor: tintaPuntual,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleSpacing: 6,
      surfaceTintColor: Colors.transparent,
      titleTextStyle: TextStyle(
        fontFamily: fuenteTexto,
        fontSize: 19,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.4,
        color: tintaPuntual,
      ),
    ),
    cardTheme: CardThemeData(
      color: superficiePuntual,
      elevation: 0,
      margin: EdgeInsets.zero,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: lineaPuntual, width: 1.2),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: verdePuntual,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        textStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 15, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        elevation: 0,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: tintaPuntual,
        minimumSize: const Size(0, 46),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        side: const BorderSide(color: tintaPuntual, width: 1.3),
        textStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 14, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: verdePuntual,
        textStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 14, fontWeight: FontWeight.w700),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: tintaPuntual,
      foregroundColor: papelPuntual,
      elevation: 2,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      extendedTextStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 14, fontWeight: FontWeight.w700),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: superficiePuntual,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      labelStyle: const TextStyle(color: tenuePuntual, fontSize: 13.5),
      hintStyle: const TextStyle(color: tenuePuntual, fontSize: 13.5),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: lineaPuntual, width: 1.2),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: lineaPuntual, width: 1.2),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: verdePuntual, width: 1.8),
      ),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? tintaPuntual : superficiePuntual,
        ),
        foregroundColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? papelPuntual : tintaPuntual,
        ),
        side: WidgetStateProperty.all(const BorderSide(color: tintaPuntual, width: 1.1)),
        shape: WidgetStateProperty.all(RoundedRectangleBorder(borderRadius: BorderRadius.circular(8))),
        textStyle: WidgetStateProperty.all(
          const TextStyle(fontFamily: fuenteTexto, fontSize: 12.5, fontWeight: FontWeight.w700),
        ),
        padding: WidgetStateProperty.all(const EdgeInsets.symmetric(horizontal: 8, vertical: 8)),
        visualDensity: VisualDensity.compact,
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: papelPuntual,
      selectedColor: tintaPuntual,
      labelStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 12.5, fontWeight: FontWeight.w700, color: tintaPuntual),
      secondaryLabelStyle: const TextStyle(fontFamily: fuenteTexto, fontSize: 12.5, fontWeight: FontWeight.w700, color: papelPuntual),
      side: const BorderSide(color: lineaPuntual, width: 1.1),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      showCheckmark: false,
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: tintaPuntual,
      contentTextStyle: const TextStyle(fontFamily: fuenteTexto, color: papelPuntual, fontSize: 14),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: superficiePuntual,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: tintaPuntual, width: 1.2),
      ),
    ),
    textTheme: const TextTheme(
      headlineSmall: TextStyle(fontFamily: fuenteTexto, fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: tintaPuntual),
      titleLarge: TextStyle(fontFamily: fuenteTexto, fontSize: 19, fontWeight: FontWeight.w700, letterSpacing: -0.35, color: tintaPuntual),
      titleMedium: TextStyle(fontFamily: fuenteTexto, fontSize: 16, fontWeight: FontWeight.w700, letterSpacing: -0.2, color: tintaPuntual),
      titleSmall: TextStyle(fontFamily: fuenteTexto, fontSize: 14, fontWeight: FontWeight.w700, color: tintaPuntual),
      bodyMedium: TextStyle(fontFamily: fuenteTexto, fontSize: 14, height: 1.4, color: tintaPuntual),
      bodySmall: TextStyle(fontFamily: fuenteTexto, fontSize: 12.5, height: 1.35, color: tenuePuntual),
      labelSmall: TextStyle(fontFamily: fuenteMono, fontSize: 10.5, letterSpacing: 1.1, color: tenuePuntual),
    ),
  );
}

/// Rótulo editorial en mayúsculas monoespaciada (como el cajetín de las láminas y la web).
class Rotulo extends StatelessWidget {
  final String texto;
  final String? acento;
  final Color? color;
  const Rotulo(this.texto, {super.key, this.acento, this.color});

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (acento != null) ...[
            Text(
              acento!.toUpperCase(),
              style: estiloMono(size: 11, weight: FontWeight.w700, color: verdePuntual, letterSpacing: 1.4),
            ),
            const SizedBox(width: 6),
          ],
          Flexible(
            child: Text(
              texto.toUpperCase(),
              overflow: TextOverflow.ellipsis,
              style: estiloMono(size: 11, weight: FontWeight.w700, color: color ?? tenuePuntual, letterSpacing: 1.4),
            ),
          ),
        ],
      );
}

/// Ficha compacta de estado (EN VIVO, A PIE, VEHÍCULO, A TIEMPO, etc.).
class Ficha extends StatelessWidget {
  final String texto;
  final Color fondo;
  final Color tinta;
  final IconData? icono;
  const Ficha(
    this.texto, {
    super.key,
    this.fondo = tintaPuntual,
    this.tinta = papelPuntual,
    this.icono,
  });

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(5)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icono != null) ...[
              Icon(icono, size: 12, color: tinta),
              const SizedBox(width: 4),
            ],
            Text(
              texto.toUpperCase(),
              style: estiloMono(size: 10, weight: FontWeight.w700, color: tinta, letterSpacing: 1.2),
            ),
          ],
        ),
      );
}

/// Reloj o cronómetro en baldosas oscuras («06:40» → [0][6] : [4][0]), igual que en las láminas y la web.
class RelojBaldosas extends StatelessWidget {
  final String texto;
  final double tamano;
  final Color fondo;
  final Color tinta;
  final Color separador;
  const RelojBaldosas(
    this.texto, {
    super.key,
    this.tamano = 26,
    this.fondo = tintaPuntual,
    this.tinta = papelPuntual,
    this.separador = tintaPuntual,
  });

  @override
  Widget build(BuildContext context) {
    final chars = texto.split('');
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        for (var i = 0; i < chars.length; i++) ...[
          if (chars[i] == ':')
            Padding(
              padding: EdgeInsets.symmetric(horizontal: tamano * 0.12),
              child: Text(':', style: estiloMono(size: tamano * 0.9, weight: FontWeight.w700, color: separador)),
            )
          else
            Container(
              width: tamano * 0.92,
              height: tamano * 1.24,
              margin: EdgeInsets.only(right: i + 1 < chars.length && chars[i + 1] != ':' ? 3 : 0),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(5)),
              child: Text(chars[i], style: estiloMono(size: tamano, weight: FontWeight.w700, color: tinta, height: 1)),
            ),
        ],
      ],
    );
  }
}

/// Tarjeta limpia de Puntual con borde nítido y opción de franja lateral de color.
class TarjetaPuntual extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? borde;
  final double grosorBorde;
  final Color fondo;
  final Color? acentoIzquierdo;
  const TarjetaPuntual({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(14),
    this.borde,
    this.grosorBorde = 1.2,
    this.fondo = superficiePuntual,
    this.acentoIzquierdo,
  });

  @override
  Widget build(BuildContext context) {
    final contenido = Padding(padding: padding, child: child);
    return Container(
      decoration: BoxDecoration(
        color: fondo,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: borde ?? lineaPuntual, width: grosorBorde),
      ),
      clipBehavior: Clip.antiAlias,
      child: acentoIzquierdo == null
          ? contenido
          : IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(width: 5, color: acentoIzquierdo),
                  Expanded(child: contenido),
                ],
              ),
            ),
    );
  }
}

/// Cifra técnica en IBM Plex Mono con rótulo debajo.
class MetricaPuntual extends StatelessWidget {
  final String valor;
  final String etiqueta;
  final Color? colorValor;
  final double tamanoValor;
  const MetricaPuntual({
    super.key,
    required this.valor,
    required this.etiqueta,
    this.colorValor,
    this.tamanoValor = 20,
  });

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            valor,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: estiloMono(size: tamanoValor, weight: FontWeight.w700, color: colorValor ?? tintaPuntual, height: 1.1),
          ),
          const SizedBox(height: 3),
          Text(
            etiqueta.toUpperCase(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: estiloMono(size: 9.5, weight: FontWeight.w700, color: tenuePuntual, letterSpacing: 1.1),
          ),
        ],
      );
}

/// Barra horizontal proporcional de tramos (a pie, espera, vehículo), como en la web de Puntual.
class BarraTramos extends StatelessWidget {
  final List<Tramo> tramos;
  final double altura;
  const BarraTramos({super.key, required this.tramos, this.altura = 8});

  @override
  Widget build(BuildContext context) {
    final total = tramos.fold<int>(0, (s, t) => s + (t.segundos > 0 ? t.segundos : 1));
    if (total <= 0) return const SizedBox.shrink();
    return ClipRRect(
      borderRadius: BorderRadius.circular(altura / 2),
      child: SizedBox(
        height: altura,
        child: Row(
          children: [
            for (var i = 0; i < tramos.length; i++) ...[
              Expanded(
                flex: tramos[i].segundos > 0 ? tramos[i].segundos : 1,
                child: Container(color: colorTramo[tramos[i].tipo] ?? verdePuntual),
              ),
              if (i + 1 < tramos.length) const SizedBox(width: 2),
            ],
          ],
        ),
      ),
    );
  }
}

/// Indicador animado pulsante para estado EN VIVO (grabando GPS).
class PuntoPulsante extends StatefulWidget {
  final Color color;
  final double lado;
  const PuntoPulsante({super.key, this.color = mentaPuntual, this.lado = 10});
  @override
  State<PuntoPulsante> createState() => _PuntoPulsanteState();
}

class _PuntoPulsanteState extends State<PuntoPulsante> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _ctrl,
        builder: (_, _) => Container(
          width: widget.lado,
          height: widget.lado,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: widget.color,
            boxShadow: [
              BoxShadow(
                color: widget.color.withValues(alpha: 0.25 + 0.45 * _ctrl.value),
                blurRadius: 4 + 6 * _ctrl.value,
                spreadRadius: 1 + 2.5 * _ctrl.value,
              ),
            ],
          ),
        ),
      );
}
