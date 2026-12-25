#!/bin/bash
# Instalador unico de Feroz Editor para Mac. Deja todo dentro de ~/FerozEditor:
# sin Homebrew, sin contraseña del Mac y sin tocar los programas que la persona ya tenga.
# Se puede correr varias veces: lo que ya quedo listo no se vuelve a bajar.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
DATOS="${FEROZ_DATOS:-$HOME/FerozEditor}"
PROG="$DATOS/programas"; BIN="$PROG/bin"; PY="$DATOS/.venv/bin/python"
UV_VERSION=0.14.0
paso() { printf '\n[%s de 5] %s\n' "$1" "$2"; }
fallo() { printf '\nERROR: %s\n' "$1" >&2; exit 1; }
trap 'printf "\nERROR: la instalacion se detuvo en la linea %s. Puedes volver a correrla: sigue desde donde iba.\n" "$LINENO" >&2' ERR

case "$(uname -m)" in
  arm64) UV_ARCH=aarch64-apple-darwin; PIEZAS=mac-arm; UV_SHA=9f29a3f22aff771cb5695eb5e3f77e359177e6d09ea0278b0aa3928ec6b63fb1 ;;
  x86_64) UV_ARCH=x86_64-apple-darwin; PIEZAS=mac-intel; UV_SHA=07fdb9ee2c47f75a690aa112499a47795d16f4d4c6003e1fb039d129a7f75f45 ;;
  *) fallo "este computador no es compatible." ;;
esac
mkdir -p "$BIN" "$DATOS/proyectos" "$DATOS/canciones"
LIBRE=$(df -g "$DATOS" | awk 'NR==2 {print $4}')
[ "$LIBRE" -ge 5 ] || fallo "quedan $LIBRE GB libres y se necesitan al menos 5."
# todo lo que baje uv se queda en la carpeta del editor
export UV_CACHE_DIR="$PROG/cache" UV_PYTHON_INSTALL_DIR="$PROG/python" UV_NO_CONFIG=1 UV_PYTHON_PREFERENCE=only-managed

paso 1 "Preparando el instalador"
if [ "$("$BIN/uv" --version 2>/dev/null | awk '{print $2}')" != "$UV_VERSION" ]; then
  T="$(mktemp -d)"
  curl -fsSL --retry 3 -o "$T/uv.tar.gz" "https://github.com/astral-sh/uv/releases/download/$UV_VERSION/uv-$UV_ARCH.tar.gz"
  echo "$UV_SHA  $T/uv.tar.gz" | shasum -a 256 -c - >/dev/null || fallo "la descarga llego dañada. Vuelve a intentarlo."
  tar -xzf "$T/uv.tar.gz" -C "$T"; mv -f "$T/uv-$UV_ARCH/uv" "$BIN/uv"; rm -rf "$T"
fi

paso 2 "Instalando Python"
# uv ajusta Python con install_name_tool, que solo sirve para programar. En un Mac sin las herramientas
# de Apple eso abre una ventana que pide instalarlas: se reemplaza por uno vacio solo en este paso.
SIN_APPLE="$(mktemp -d)"; printf '#!/bin/sh\nexit 0\n' > "$SIN_APPLE/install_name_tool"; chmod +x "$SIN_APPLE/install_name_tool"
PATH="$SIN_APPLE:$PATH" "$BIN/uv" python install 3.12 --no-bin --quiet
rm -rf "$SIN_APPLE"
if ! "$PY" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 12))' 2>/dev/null; then
  "$BIN/uv" venv --quiet --clear --python 3.12 "$DATOS/.venv"
fi

paso 3 "Instalando lo que corta, transcribe y exporta (es lo mas pesado)"
"$BIN/uv" pip install --quiet --only-binary :all: --python "$PY" -r "$AQUI/editor/piezas/$PIEZAS.txt"
FF="$("$PY" -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())')"
NODO="$("$PY" -c 'import nodejs_wheel, os; print(os.path.join(os.path.dirname(nodejs_wheel.__file__), "bin", "node"))')"
ln -sf "$FF" "$BIN/ffmpeg"; ln -sf "$NODO" "$BIN/node"

paso 4 "Bajando los modelos de voz y de recorte (unos 500 MB, una sola vez)"
"$PY" "$AQUI/editor/tools/ingest.py" modelos

paso 5 "Revisando que todo funcione"
"$BIN/node" --version >/dev/null; "$BIN/ffmpeg" -version >/dev/null
"$PY" -c 'import faster_whisper, av, numpy' 2>/dev/null || fallo "no cargaron las piezas de transcripcion."
"$PY" -c 'import mediapipe, cv2' 2>/dev/null || fallo "no cargaron las piezas de recorte."
"$BIN/uv" cache clean --quiet || true
# si quedo abierto uno de antes, se cierra (salvo que este trabajando en un video)
[ -n "${FEROZ_SIN_REGISTRO:-}" ] || curl -fsS -m 3 -o /dev/null -X POST http://localhost:4320/api/cerrar 2>/dev/null || true
FEROZ_DATOS="$DATOS" /bin/bash "$AQUI/icono/instalar-icono.sh"
echo "$UV_VERSION" > "$PROG/listo"
printf '\nLISTO: Feroz Editor quedo instalado en %s\n' "$DATOS"
