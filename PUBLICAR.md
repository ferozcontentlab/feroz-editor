# Publicar una versión del Feroz Editor

Las personas instalan el editor desde el marketplace de este repo (`.claude-plugin/marketplace.json` en `main`). Para que nada de lo que entra a `main` les llegue sin revisión, el marketplace no apunta a la carpeta del plugin sino a **un commit fijo**:

```json
"source": {
  "source": "git-subdir",
  "url": "https://github.com/ferozcontentlab/feroz-editor.git",
  "path": "plugins/feroz-editor",
  "ref": "main",
  "sha": "<sha completo, 40 caracteres>"
}
```

Claude Code instala exactamente ese commit. Lo que se fusione en `main` después no llega a nadie hasta que se publique otra versión, y publicar es cambiar ese `sha` en un PR que aprueba Gabriel (`.github/CODEOWNERS`).

> Hasta la primera publicación fijada, el marketplace sigue con `"source": "./plugins/feroz-editor"`: cada cambio en `main` llega directo a quien actualice.

## Pasos

1. **Sube la versión en `main`** con un PR normal: `version` en `plugins/feroz-editor/.claude-plugin/plugin.json` y en `.claude-plugin/marketplace.json` (`metadata.version` y la del plugin), más una nota en el README. Espera a que pase la revisión (`Revisar`) y fusiónalo.
2. **Prepara la publicación**, desde `main` actualizado y sin cambios:
   ```
   git switch main && git pull
   scripts/publicar.sh 0.9.1
   ```
   El script:
   - se niega si no estás en `main`, si hay cambios sin guardar o si tu `main` no es igual a `origin/main`;
   - se niega si `plugin.json` de ese commit no dice ya esa versión (lo que se instala es ese commit con su `plugin.json`);
   - pone la versión en `.claude-plugin/marketplace.json` y cambia el `source` del plugin por el de arriba, con el SHA de `HEAD`;
   - corre `claude plugin validate .` si tienes `claude`;
   - deja todo en un commit en la rama local `publicar/<versión>`. No hace push.
3. **Revisa y abre el PR**: `git show` para ver el cambio, luego `git push -u origin publicar/0.9.1` y abre el PR hacia `main`. Antes de aprobarlo, mira el diff entre la versión publicada y la nueva (`git diff <sha anterior> <sha nuevo> -- plugins/feroz-editor`): eso es lo que van a recibir las personas.
4. **Al fusionar ese PR**, quien actualice el plugin recibe la versión nueva.

Para volver atrás: un PR que deje el `sha` anterior (y su versión) en `marketplace.json`.

## Ajustes de GitHub que esto necesita (los hace Gabriel)

Este repo no los cambia; sin ellos, CODEOWNERS solo pide revisión y no la exige.

- Regla de protección para `main`: exigir PR, exigir **review from Code Owners**, exigir que pase el check `Revisar` y no permitir push directo (ni forzado).
- `.github/CODEOWNERS` está cerrado por defecto: todo necesita la aprobación de Gabriel salvo lo que queda libre para Alejo (la interfaz `plugins/feroz-editor/editor/app/`, `plugins/feroz-editor/conocimiento/`, `docs/`, `README.md`, `INSTALAR.md` y `plugins/feroz-editor/README.md`). Una ruta nueva queda cerrada hasta que se libere a propósito en ese archivo.

## Pendientes

Necesitan datos de Alejo y Gabriel; no se hicieron a propósito:

- **LICENSE.** No hay licencia. `claude plugin validate` lo avisa (la pasa igual) y el directorio de plugins de Claude la exige si algún día se envía ahí. Hay que decidir cuál y quién figura como titular.
- **Versiones fijas en `plugins/feroz-editor/editor/requirements.txt`.** Hoy `faster-whisper`, `mediapipe`, `opencv-python` y `numpy` van sin versión, así que cada instalación puede traer algo distinto. Hay que fijar las que funcionan en las máquinas de Alejo y Gabriel (Mac y Windows, Python 3.10 a 3.12).
- **Pinterest** viene apagado (`FEROZ_PINTEREST=1` lo enciende). Falta decidir si se queda así; está en un commit aparte para quitarlo fácil.
- **Instalación por ZIP** (INSTALAR.md): con el `source` fijado, el marketplace local del ZIP también baja el plugin desde GitHub, así que necesita internet y el repo público. Si se quiere que el ZIP funcione solo, hay que dejarle su propio `marketplace.json` con `"./plugins/feroz-editor"`.
