# Feroz Editor · cómo instalarlo

Funciona en **Mac** y en **Windows**, dentro de Claude Code (app de escritorio, pestaña Code, o la terminal).

1. Baja `feroz-editor.zip`. No lo descomprimas.
2. Abre la app de **Claude** (con plan de pago), toca `</>` y entra a **Plugins › Agregar › Subir plugin**. Escoge el archivo y toca **Subir**.
3. En una sesión nueva escribe `instala feroz editor` y di que sí. El instalador deja Python, Node, FFmpeg y los modelos dentro de tu carpeta `FerozEditor`. No usa Homebrew ni winget y **no pide la contraseña del computador**.
4. Pega tu llave del laboratorio en el editor y autoriza a Claude en el navegador cuando te lo ofrezca.

Si en Mac sale la ventana «Install Command Line Developer Tools», toca **Cancel**: no hace falta.

También se puede instalar desde la terminal con `/plugin marketplace add ferozcontentlab/feroz-editor`, `/plugin install feroz-editor@feroz-content-lab-editor` y `/feroz-editor-instalar`.

## Comandos
| Comando | Qué hace |
|---|---|
| `/feroz-editor-instalar` | Prepara tu computadora (solo la primera vez) |
| `/feroz-editor` | Abre el editor en tu navegador |
| `/feroz-hook` | Te propone el hook de texto de tu reel, con variantes y el porqué |

## Qué trae el editor
- **Asistente de rodaje:** cómo grabar cada formato.
- **Tres formatos:** Talking Head Raw (hook, subtítulos y zooms), Maxing 101 (además, imágenes en filas y B-roll) y Storytelling Maxing (título fijo y una imagen por idea). Un botón edita el reel solo según el formato.
- **Corte automático** de pausas, muletillas y tomas repetidas, que puedes corregir palabra por palabra.
- **Línea de tiempo** con la onda del audio: mueves textos, imágenes y B-roll, y cortas silencios marcándolos.
- **Hook automático** con la clase Psicología del Hook: tres propuestas y la recomendada puesta.
- **Apoyos sin banco que administrar:** señalas tus carpetas una vez (Asistente de rodaje → Tus fotos y videos); el editor anota qué hay sin copiar nada y propone lo que encaja con cada video. Pinterest viene apagado (se enciende con `FEROZ_PINTEREST=1`).
- **Canción** bajita con la voz nivelada, y **revisión final** del MP4.

Tus videos se quedan en tu computador, en la carpeta `FerozEditor/proyectos`.

## Para quien sigue desarrollándolo
El código vive en `plugins/feroz-editor/editor/`: `servidor.mjs` (programa local, sin dependencias de Node), `app/` (interfaz y `motor.js`, donde está cada formato) y `tools/ingest.py` (transcripción, corte y recorte de la persona). Para probar cambios sin reinstalar: `FEROZ_DATOS=~/FerozEditor node plugins/feroz-editor/editor/servidor.mjs`.
