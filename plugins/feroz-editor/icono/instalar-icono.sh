#!/bin/bash
# Deja el icono de Feroz Editor en Aplicaciones del usuario y registra los enlaces feroz-editor://
# Copia el editor a FerozEditor/programas/app para que el icono sirva aunque Claude mueva el plugin al actualizarlo.
set -euo pipefail
PLUGIN="$(cd "$(dirname "$0")/.." && pwd)"
DATOS="${FEROZ_DATOS:-$HOME/FerozEditor}"
DESTINO="$DATOS/programas/app"
APP="${FEROZ_APLICACIONES:-$HOME/Applications}/Feroz Editor.app"
if [ "$PLUGIN" != "$DESTINO" ]; then
  rm -rf "$DESTINO.nuevo"; mkdir -p "$DESTINO.nuevo"
  cp -R "$PLUGIN/editor" "$PLUGIN/icono" "$PLUGIN/abrir.sh" "$PLUGIN/.claude-plugin" "$DESTINO.nuevo/"
  rm -rf "$DESTINO"; mv "$DESTINO.nuevo" "$DESTINO"
fi
VERSION="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$PLUGIN/.claude-plugin/plugin.json" | head -1)"
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$PLUGIN/icono/lanzar.sh" "$APP/Contents/MacOS/feroz-editor"; chmod +x "$APP/Contents/MacOS/feroz-editor"
cp "$PLUGIN/icono/feroz.icns" "$APP/Contents/Resources/feroz.icns"
printf '%s' "$DATOS" > "$APP/Contents/Resources/datos"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Feroz Editor</string>
<key>CFBundleDisplayName</key><string>Feroz Editor</string>
<key>CFBundleIdentifier</key><string>com.ferozcontentlab.editor</string>
<key>CFBundleVersion</key><string>$VERSION</string>
<key>CFBundleShortVersionString</key><string>$VERSION</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleExecutable</key><string>feroz-editor</string>
<key>CFBundleIconFile</key><string>feroz</string>
<key>LSUIElement</key><true/>
<key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>
<key>CFBundleURLTypes</key><array><dict>
<key>CFBundleURLName</key><string>Feroz Editor</string>
<key>CFBundleURLSchemes</key><array><string>feroz-editor</string></array>
</dict></array>
</dict></plist>
P
[ -n "${FEROZ_SIN_REGISTRO:-}" ] || /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP" || true
echo "Icono: $APP"
