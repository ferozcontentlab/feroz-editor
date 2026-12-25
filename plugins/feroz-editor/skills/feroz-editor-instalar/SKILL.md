---
name: feroz-editor-instalar
description: Deja la computadora lista para usar Feroz Editor, el editor de reels de Feroz Content Lab (Node, FFmpeg, Python con sus piezas de transcripción y la carpeta de trabajo). Úsala la primera vez, o cuando digan "instala Feroz Editor", "configura el editor", "prepara mi computadora" o "el editor no me abre". Funciona en Mac y en Windows.
---

# Instalar Feroz Editor

La carpeta del plugin es la **base directory** de esta skill subiendo dos niveles (`../..`). El programa está en `<plugin>/editor/` (`servidor.mjs`, `app/`, `tools/`, `requirements.txt`).

Habla en español, simple, sin tecnicismos. La persona puede ser principiante. Haz tú todo lo que puedas y no le pidas que escriba comandos.

## 1. Explica en dos líneas y pide un solo permiso
Dile que vas a instalar el editor en la carpeta `FerozEditor`, que te deja un ícono «Feroz Editor» para abrirlo, que baja cerca de 700 MB, que tarda unos minutos y que **no pide la contraseña del computador**. Pregunta «¿Lo instalo?» y sigue con su sí.

## 2. Corre el instalador
Es un solo programa que lo hace todo (Python, Node, FFmpeg, transcripción y recorte). Córrelo en segundo plano y cuéntale en qué paso va, porque puede tardar más de 2 minutos:

- Mac: `bash "<plugin>/instalar.sh"`
- Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File "<plugin>\instalar.ps1"`

Terminó bien si la última línea empieza por `LISTO:`. Si sale `ERROR:`, explícalo en simple y vuelve a correrlo: sigue desde donde iba.

No instales Homebrew, winget, Xcode ni nada por fuera del instalador, y no uses el `python3` ni el `git` del Mac: hacen salir una ventana de Apple que confunde. Si a la persona le sale una ventana «Install Command Line Developer Tools», que le dé **Cancelar**: no hace falta. **Nunca pidas la contraseña del computador**; si la persona la escribe en el chat, dile que la cambie.

## 3. Abre el editor
Ábrelo con el ícono, antes de conectar la cuenta: Mac `open "$HOME/Applications/Feroz Editor.app"`, Windows `Start-Process 'feroz-editor://abrir'`. Si no abre, hazlo como explica la skill `feroz-editor`. Para los comandos de abajo, `node` es `~/FerozEditor/programas/bin/node` (Windows: `%USERPROFILE%\FerozEditor\programas\bin\node.exe`).

## 4. Conectar la cuenta de Feroz
El editor solo abre para miembros activos de Feroz Content Lab: pide la llave que cada persona crea en el laboratorio. Es la misma que usa la skill `feroz-laboratorio`, así que si ya la conectó, no hay que hacer nada.

1. Corre `node "<plugin>/editor/llave.mjs" estado`. Si responde `Conectado como …`, sigue al paso 5.
2. Si no hay llave (sale con código 3) o ya no sirve: pídele a la persona que entre al laboratorio, en **Mi cuenta › Conectar con Claude Code**, cree una llave con el nombre de este computador y la copie. Si el mensaje dice que su acceso está pausado por un pago, explícaselo en simple y no sigas con este paso: el editor abre solo cuando se renueve.
3. Ofrécele dos caminos para guardarla:
   - **En el editor (recomendado):** al abrirlo con `/feroz-editor` aparece una pantalla que la pide. La pega ahí y listo.
   - **Pegándola en el chat:** corre tú `printf '%s' '<llave>' | node "<plugin>/editor/llave.mjs" login`. Solo esa vez; después no la vuelvas a escribir ni la repitas.
4. Debe responder `Conectado como <email>.` La llave queda en el llavero del computador (Llavero en Mac, cifrada con la cuenta en Windows).

Nunca imprimas, repitas ni guardes la llave en archivos o en el chat fuera de ese único `login`.

## 5. Prueba
1. Comprueba que `http://localhost:4320/api/acceso` responde con `"ok": true` (si dice `false`, falta el paso 4).
2. Comprueba las piezas: `<python del entorno> -c "import faster_whisper, mediapipe, cv2, numpy; print('ok')"`.

## 6. Conectar el editor con el Claude de la persona
El editor propone el hook, elige los apoyos y resalta palabras usando el Claude de la persona, llamándolo por dentro. Para eso necesita dos cosas: saber dónde está el programa `claude` y que ese programa tenga la sesión iniciada. Quien solo usa la app de escritorio normalmente **no** la tiene iniciada ahí, aunque esté usando Claude ahora mismo.

1. Con el editor abierto, pide `http://localhost:4320/api/claude?probar=1`. Si responde `"responde": true`, ya está: sigue al resumen.
2. Si dice `"hay": false`: busca el programa. Es la variable de entorno `CLAUDE_CODE_EXECPATH` de esta sesión; si no existe, lo que devuelva `command -v claude` (Mac) o `where claude` (Windows). Mándaselo al editor: `POST http://localhost:4320/api/claude` con `{"ruta": "<ruta completa>"}`.
3. Si hay programa pero `"responde": false` (falta la sesión): explícale a la persona, en simple, que hay que iniciar sesión una sola vez para que el editor pueda usar su Claude, y que se va a abrir el navegador para que entre con **su misma cuenta**. Luego corre `"<ruta del programa>" auth login` y espera a que termine. La persona es quien inicia sesión en el navegador: nunca le pidas ni escribas su contraseña.
4. Vuelve a pedir `http://localhost:4320/api/claude?probar=1` y confirma que ahora responde.

Si la persona no quiere iniciar sesión, dile que el editor sigue sirviendo para cortar, editar a mano y exportar, y que el hook se lo puedes proponer tú con `/feroz-hook`.

Muestra una lista con ✓ o ✗ para: Node, FFmpeg, Python, piezas de Python, carpeta de trabajo, cuenta de Feroz conectada, editor abierto y Claude conectado al editor. Si algo falla, explícalo en simple y propone cómo arreglarlo.

Avísale a la persona: un video de 2 minutos tarda cerca de 9 minutos en prepararse.

Al terminar dile que **no tiene que volver a Claude para usarlo**: abre el ícono «Feroz Editor» (Mac: Cmd + espacio y escribe Feroz; Windows: en el Escritorio). En Mac ofrécele mostrarle el ícono en Finder (`open -R "$HOME/Applications/Feroz Editor.app"`) para que lo arrastre al Dock. Cuéntale también que `/feroz-hook` le propone el hook de texto de su reel.
