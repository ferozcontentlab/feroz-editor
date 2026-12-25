#!/bin/bash
# Arma feroz-editor.zip, el archivo que se sube en Claude > Plugins > Agregar > Subir plugin.
# Sale del ultimo commit (HEAD), sin las pruebas. Uso: scripts/empacar.sh [destino.zip]
set -euo pipefail
cd "$(dirname "$0")/.."
SALIDA="${1:-feroz-editor.zip}"
rm -f "$SALIDA"
git archive --format=zip -o "$SALIDA" HEAD:plugins/feroz-editor
zip -qd "$SALIDA" 'editor/test/*'
echo "$SALIDA · $(du -h "$SALIDA" | cut -f1) · version $(unzip -p "$SALIDA" .claude-plugin/plugin.json | sed -n 's/.*"version": "\(.*\)".*/\1/p')"
