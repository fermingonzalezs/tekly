#!/bin/bash
# Junta varias capturas en una sola imagen para revisarlas de una (ImageMagick).
#   scripts/qa-ui-hoja.sh fila  <salida.png> <alto> <capturas…>   una al lado de la otra, recortadas
#   scripts/qa-ui-hoja.sh cuadro <salida.png> <capturas…>         modales, de a 2 por fila
set -e
modo=$1; salida=$2; shift 2
mkdir -p "$(dirname "$salida")"
case $modo in
  fila) alto=$1; shift
    magick "$@" -gravity north -background '#f0f' -crop "x$alto+0+0" +repage -gravity northwest -splice 12x0 +append -resize '2000x2000>' "$salida" ;;
  cuadro) magick montage "$@" -background '#f0f' -tile 2x -geometry '1000x720>+6+6' "$salida" ;;
  *) echo "modo: fila | cuadro" >&2; exit 1 ;;
esac
