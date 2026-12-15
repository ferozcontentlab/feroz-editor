#!/usr/bin/env bash
# Prepara la publicación de una versión del Feroz Editor fijada a un commit revisado de main.
# Uso: scripts/publicar.sh <version>        (por ejemplo: scripts/publicar.sh 0.9.1)
#
# Qué hace (todo local: no hace push ni abre el PR):
#   1. Exige estar en main, sin cambios y exactamente igual a origin/main.
#   2. Exige que plugins/feroz-editor/.claude-plugin/plugin.json ya diga <version> en ese commit
#      (lo que se instala es ese commit: si su plugin.json dijera otra versión, la persona vería otra).
#   3. En .claude-plugin/marketplace.json pone <version> y cambia el source del plugin por
#      git-subdir fijado al SHA completo de ese commit.
#   4. Deja el cambio en un commit en la rama publicar/<version>, lista para abrir el PR.
# Ver PUBLICAR.md.
set -euo pipefail

VERSION="${1:-}"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Uso: scripts/publicar.sh <version>   (por ejemplo 0.9.1)" >&2
  exit 1
fi

RAIZ="$(git rev-parse --show-toplevel)"
cd "$RAIZ"
MARKET=".claude-plugin/marketplace.json"
PLUGIN="plugins/feroz-editor/.claude-plugin/plugin.json"
URL="https://github.com/ferozcontentlab/feroz-editor.git"
RAMA="publicar/$VERSION"

falla() { echo "✗ $*" >&2; exit 1; }

command -v node >/dev/null || falla "Hace falta Node para editar los JSON."
[[ "$(git symbolic-ref --quiet --short HEAD || true)" == "main" ]] || falla "Tienes que estar en main (git switch main)."
[[ -z "$(git status --porcelain)" ]] || falla "main tiene cambios sin guardar. Guárdalos o descártalos primero."

echo "Trayendo origin/main…"
git fetch --quiet origin main
SHA="$(git rev-parse HEAD)"
[[ "$SHA" == "$(git rev-parse origin/main)" ]] || falla "Tu main no es igual a origin/main. Haz git pull (o revisa qué commits tienes de más)."
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || falla "SHA inesperado: $SHA"

git show-ref --verify --quiet "refs/heads/$RAMA" && falla "Ya existe la rama $RAMA."
git ls-remote --exit-code --heads origin "$RAMA" >/dev/null 2>&1 && falla "Ya existe la rama $RAMA en origin."

EN_PLUGIN="$(node -p "require('./$PLUGIN').version")"
[[ "$EN_PLUGIN" == "$VERSION" ]] || falla "$PLUGIN dice $EN_PLUGIN, no $VERSION. Sube la versión en un PR a main antes de publicar: lo que se instala es el commit $SHA, con su plugin.json."

git switch --quiet -c "$RAMA"

node - "$MARKET" "$VERSION" "$URL" "$SHA" <<'NODE'
const fs = require('fs');
const [f, version, url, sha] = process.argv.slice(2);
const m = JSON.parse(fs.readFileSync(f, 'utf8'));
const p = (m.plugins || []).find((x) => x.name === 'feroz-editor');
if (!p) { console.error('✗ No encuentro el plugin feroz-editor en ' + f); process.exit(1); }
m.metadata = { ...(m.metadata || {}), version };
p.version = version;
p.source = { source: 'git-subdir', url, path: 'plugins/feroz-editor', ref: 'main', sha };
fs.writeFileSync(f, JSON.stringify(m, null, 2) + '\n');
NODE

if command -v claude >/dev/null; then
  claude plugin validate . || { git checkout -- "$MARKET"; git switch --quiet main; git branch -D "$RAMA" >/dev/null; falla "claude plugin validate falló; no se creó la rama."; }
fi

git add "$MARKET"
git commit --quiet -m "Publicar $VERSION fijada a ${SHA:0:12}" -m "El marketplace instala plugins/feroz-editor del commit $SHA."
echo
echo "✓ Rama $RAMA lista: $MARKET instala la $VERSION desde el commit $SHA."
echo "  Revisa el cambio:   git show"
echo "  Para publicarla:    git push -u origin $RAMA   y abre el PR hacia main."
echo "  Al fusionar ese PR (lo aprueba CODEOWNERS), las personas reciben esta versión."
