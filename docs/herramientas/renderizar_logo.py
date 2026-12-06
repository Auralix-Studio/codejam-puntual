# Dibuja el logo de Puntual en PNG (las mismas formas que figuras/logo/logo.svg e icono.svg)
# y genera los íconos de la app de bitácora.
# Uso (desde la carpeta docs): python herramientas/renderizar_logo.py   (requiere Pillow)
from pathlib import Path

from PIL import Image, ImageDraw

DOCS = Path(__file__).resolve().parent.parent
RES = DOCS.parent / "bitacora_app" / "android" / "app" / "src" / "main" / "res"
LADO = 512
ESCALA = 4  # se dibuja 4 veces más grande y se reduce, para bordes suaves

MENTA, VERDE, TINTA, CREMA = "#3FBF8A", "#0B6E4F", "#0F1A16", "#F1EFE7"


def logo(dibujo: ImageDraw.ImageDraw, k: float, dx: float = 0, dy: float = 0) -> None:
    """Formas del logo en su caja de 100×100; k = píxeles por unidad."""
    p = lambda x, y: (dx + x * k, dy + y * k)

    def trazo(puntos, ancho, color):
        dibujo.line([p(x, y) for x, y in puntos], fill=color, width=round(ancho * k), joint="curve")
        for x, y in (puntos[0], puntos[-1]):  # puntas redondas
            circulo(x, y, ancho / 2, color)

    def circulo(x, y, r, color):
        cx, cy = p(x, y)
        dibujo.ellipse([cx - r * k, cy - r * k, cx + r * k, cy + r * k], fill=color)

    trazo([(6, 96), (22, 84), (18, 74), (27, 70)], 6, MENTA)
    circulo(6, 96, 4.5, TINTA)
    cx, cy = p(56, 44)
    dibujo.ellipse([cx - 40 * k, cy - 40 * k, cx + 40 * k, cy + 40 * k], outline=VERDE, width=round(8 * k))
    trazo([(56, 44), (56, 20)], 6.5, TINTA)
    trazo([(56, 44), (73, 53)], 6.5, TINTA)
    circulo(56, 44, 6.5, MENTA)


def lienzo(fondo: bool) -> Image.Image:
    grande = LADO * ESCALA
    img = Image.new("RGBA", (grande, grande), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = grande / 100
    if fondo:
        d.rounded_rectangle([0, 0, grande - 1, grande - 1], radius=22 * u, fill=CREMA)
        logo(d, 0.74 * u, 14 * u, 12 * u)  # translate(14 12) scale(0.74), como icono.svg
    else:
        logo(d, u)
    return img.resize((LADO, LADO), Image.LANCZOS)


lienzo(False).save(DOCS / "figuras" / "logo" / "logo.png")
icono = lienzo(True)
icono.save(DOCS / "figuras" / "logo" / "icono.png")
print("figuras/logo/logo.png, figuras/logo/icono.png")
for carpeta, lado in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    icono.resize((lado, lado), Image.LANCZOS).save(RES / f"mipmap-{carpeta}" / "ic_launcher.png")
    print(f"mipmap-{carpeta}/ic_launcher.png ({lado} px)")
