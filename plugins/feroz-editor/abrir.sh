#!/bin/bash
# Arranca Feroz Editor con los programas de ~/FerozEditor (o con los del computador si se instalo de la forma anterior).
AQUI="$(cd "$(dirname "$0")" && pwd)"
export FEROZ_DATOS="${FEROZ_DATOS:-$HOME/FerozEditor}"
export PATH="$FEROZ_DATOS/programas/bin:$PATH:/opt/homebrew/bin:/usr/local/bin"
exec node "$AQUI/editor/servidor.mjs"
