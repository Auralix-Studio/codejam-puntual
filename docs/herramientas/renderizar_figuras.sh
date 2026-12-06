#!/usr/bin/env bash
# Convierte cada figura HTML/SVG de figuras/fuentes en PNG (3x) con Chrome sin interfaz.
# Uso: bash herramientas/renderizar_figuras.sh   (desde la carpeta docs)
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
RAIZ="$(pwd -W 2>/dev/null || pwd)"

# nombre:ancho:alto (en píxeles CSS, igual que el viewBox de cada figura)
FIGURAS="actores:500:420 proceso:500:440 arquitectura:500:560 er:510:700 flujo:500:800 mapa:500:596"

for figura in $FIGURAS; do
  IFS=: read -r nombre ancho alto <<< "$figura"
  # En Windows Chrome devuelve el control antes de terminar de escribir la captura: se espera el
  # archivo (hasta 30 s) y, si no aparece, se reintenta con un perfil nuevo.
  temporal="figuras/_$nombre.png"
  rm -f "$temporal"
  for intento in 1 2 3; do
    "$CHROME" --headless=new --disable-gpu --user-data-dir="$(mktemp -d)" --hide-scrollbars --force-device-scale-factor=3       --window-size="$ancho,$alto"       --screenshot="$RAIZ/$temporal"       "file:///$RAIZ/figuras/fuentes/$nombre.html" > /dev/null 2>&1 || true
    for _ in $(seq 60); do [ -s "$temporal" ] && break; sleep 0.5; done
    [ -s "$temporal" ] && break
  done
  sleep 1  # que termine de escribirse
  if [ -s "$temporal" ]; then
    mv "$temporal" "figuras/$nombre.png"
    echo "figuras/$nombre.png"
  else
    echo "No se pudo capturar figuras/$nombre.png" >&2
    exit 1
  fi
done
