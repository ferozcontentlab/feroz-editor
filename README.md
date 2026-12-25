# Feroz Editor

Asistente de rodaje y editor de reels de **Feroz Content Lab**, como plugin de Claude Code. Subes lo que grabaste y sale un MP4 de 1080 × 1920 con el formato elegido. Todo corre en tu computador: tus videos no se suben a ningún lado.

Funciona en **Mac** y **Windows**. No funciona en celulares (Android o iPhone): necesita Node, Python y FFmpeg.

## Instalarlo

Necesitas [Claude Code](https://claude.com/claude-code) (app de escritorio, pestaña Code, o la terminal) y una **cuenta activa de Feroz Content Lab**: el editor pide tu llave del laboratorio (Mi cuenta › Conectar con Claude Code) la primera vez que lo abres.

```
/plugin marketplace add ferozcontentlab/feroz-editor
/plugin install feroz-editor@feroz-content-lab-editor
```

Reinicia Claude Code y escribe `/feroz-editor-instalar`: un solo instalador deja todo (Node, FFmpeg, Python y la transcripción) en tu carpeta `FerozEditor`, sin Homebrew y sin pedir la contraseña del computador.

Si prefieres bajarlo como ZIP, sigue [INSTALAR.md](INSTALAR.md).

## Comandos

| Comando | Qué hace |
|---|---|
| `/feroz-editor-instalar` | Prepara tu computadora (solo la primera vez) |
| `/feroz-editor` | Abre el editor en tu navegador |
| `/feroz-hook` | Propone el hook de texto de tu reel según la clase Psicología del Hook |

## Qué trae

- **Asistente de rodaje:** cómo grabar cada formato.
- **Tres formatos**, cada uno con su edición:
  - **Talking Head Raw:** hook de texto, subtítulos y zooms suaves. Sin imágenes.
  - **Maxing 101:** hook con imágenes, filas de 2 o 3 fotos sobre la cabeza, B-roll a pantalla completa, zooms y palabras resaltadas.
  - **Storytelling Maxing:** título fijo y una imagen que cambia con cada idea.
- **«Que el editor lo edite solo»:** un botón arma el reel según el formato; después corriges lo que quieras.
- **Corte automático** de pausas, muletillas y tomas repetidas; se corrige palabra por palabra o marcando silencios sobre la onda del audio.
- **Hook** propuesto con la clase Psicología del Hook: un pop-up muestra las variantes ya dibujadas sobre tu video (con y sin imágenes). Fuentes, colores y espaciado a elección; puedes subir tus propias fuentes.
- **Apoyos sin banco que administrar:** señalas tus carpetas una vez (Asistente de rodaje → Tus fotos y videos). El editor anota qué hay en cada archivo sin copiarlo y propone lo que encaja con cada video. La búsqueda en Pinterest viene apagada; se enciende arrancando el editor con `FEROZ_PINTEREST=1`.
- **Banco de B-roll:** el Asistente de rodaje te dice qué tomas grabar en cada lugar (gimnasio, cocina, calle, casa, escritorio), con una foto de ejemplo de cada una. Las guardas en tu carpeta y el editor mira cada clip para usarlo donde cuadra con lo que dices.
- **Repaso de la transcripción** antes de cortar: tu Claude corrige las palabras mal oídas y quita frases repetidas o intentos fallidos.
- **Subtítulos** en minúsculas, mayúsculas o como lo dijiste, con la palabra clave resaltada aparte, en su propia línea.
- **Línea de tiempo** para mover textos, imágenes, B-roll y zooms pegados a tus palabras.
- **Canción** bajita con la voz nivelada y **revisión final** del MP4.

El hook, la elección de apoyos y las palabras clave usan tu propio Claude (el comando `claude` de Claude Code). Si enciendes Pinterest, las imágenes que el editor baja de ahí son de terceros: revisa que puedas usarlas antes de publicar.

Todavía no: proyecto de CapCut, prueba de encuadre antes de grabar, carruseles.

**Novedades de la 0.11.0:** un solo instalador para Mac y Windows (`instalar.sh`, `instalar.ps1`) con versiones fijas; el corte automático ya no quita contrastes como «no es esto, es esto otro»; `scripts/empacar.sh` arma el ZIP que se sube en Plugins › Subir plugin.

**Novedades de la 0.10.0:** el editor solo abre con una cuenta activa del laboratorio: pide la llave de Mi cuenta › Conectar con Claude Code y la comprueba cada 6 horas (sin internet sigue abriendo hasta 3 días). La clase Psicología del Hook ya no vive en este repo: el laboratorio se la entrega al editor con esa llave.

**Novedades de la 0.9.1:** el editor solo atiende a su propia página y a la terminal; otra web abierta en tu navegador ya no puede usarlo, leer tus videos ni cambiar el Claude que usa. La búsqueda en Pinterest viene apagada.

## Para desarrollar

Todo el código está en [`plugins/feroz-editor/`](plugins/feroz-editor):

| Carpeta | Qué es |
|---|---|
| `editor/servidor.mjs` | Programa local (Node, sin dependencias): sube videos, guarda el plan, mezcla el audio y revisa el MP4 |
| `editor/app/` | Interfaz. `motor.js` dibuja cada formato sobre el video; `app.js` son las pantallas y la línea de tiempo |
| `editor/tools/ingest.py` | Transcripción (faster-whisper), propuesta de corte y recorte de la persona (mediapipe) |
| `skills/` | Los tres comandos del plugin |
| `editor/llave.mjs` | La llave de Feroz: el editor solo abre con una cuenta activa del laboratorio, que además le entrega la clase Psicología del Hook (vive en el laboratorio, no aquí) |

Para probar cambios sin reinstalar el plugin:

```
FEROZ_DATOS=~/FerozEditor node plugins/feroz-editor/editor/servidor.mjs
```

y abre `http://localhost:4320`. En Windows (PowerShell): `$env:FEROZ_DATOS="$env:USERPROFILE\FerozEditor"; node plugins\feroz-editor\editor\servidor.mjs`.

Usa tu propia llave del laboratorio: el editor te la pide al abrir. Para la clase del hook, edítala en el laboratorio (`backend/data/editor/conocimiento/` de feroz-app); aquí ya no está. Para probar contra una copia local del laboratorio, arranca el editor con `FEROZ_URL=http://localhost:8090`.

La idea de fondo: **Claude decide qué va** (hook, puntos, apoyos: queda en `plan.json` de cada reel) y **una plantilla fija por formato decide cómo se ve** (`motor.js`). Las medidas de cada plantilla y de dónde salieron están en [`docs/`](docs).
