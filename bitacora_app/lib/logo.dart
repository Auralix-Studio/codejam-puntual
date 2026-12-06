// Logo de Puntual: el reloj verde de las láminas y una ruta corta que llega a él.
// Es el mismo dibujo de herramientas/logo.py, que genera los íconos de la app y presentacion/logo.svg.
import 'package:flutter/material.dart';

const verdePuntual = Color(0xFF0B6E4F);
const tintaPuntual = Color(0xFF0F1A16);
const mentaPuntual = Color(0xFF3FBF8A);

class LogoPuntual extends StatelessWidget {
  final double lado;
  const LogoPuntual({super.key, this.lado = 32});
  @override
  Widget build(BuildContext context) => CustomPaint(size: Size.square(lado), painter: _PintorLogo());
}

class _PintorLogo extends CustomPainter {
  @override
  void paint(Canvas c, Size s) {
    final u = s.width / 100; // el dibujo está pensado en una caja de 100 × 100
    Offset p(double x, double y) => Offset(x * u, y * u);
    // Ruta: tres tramos que llegan al reloj desde abajo a la izquierda, con un paradero.
    final ruta = Path()
      ..moveTo(6 * u, 96 * u)
      ..lineTo(22 * u, 84 * u)
      ..lineTo(18 * u, 74 * u)
      ..lineTo(27 * u, 70 * u);
    c.drawPath(ruta, Paint()
      ..color = mentaPuntual
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6 * u
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round);
    c.drawCircle(p(6, 96), 4.5 * u, Paint()..color = tintaPuntual);
    // Aro del reloj (como en la portada de las láminas).
    c.drawCircle(p(56, 44), 36 * u, Paint()
      ..color = verdePuntual
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8 * u);
    final aguja = Paint()
      ..color = tintaPuntual
      ..strokeWidth = 6.5 * u
      ..strokeCap = StrokeCap.round;
    c.drawLine(p(56, 44), p(56, 20), aguja);
    c.drawLine(p(56, 44), p(73, 53), aguja);
    c.drawCircle(p(56, 44), 6.5 * u, Paint()..color = mentaPuntual);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
