#!/bin/bash
# Lo que corre al tocar el icono de Feroz Editor o un enlace feroz-editor://
# Del enlace no se usa nada: solo abre el editor, asi ninguna pagina puede darle ordenes.
DATOS="$(cat "$(dirname "$0")/../Resources/datos")"
DIR=http://localhost:4320
responde() { curl -fsS -m 3 -o /dev/null "$DIR/api/acceso" 2>/dev/null; }
if ! responde; then
  FEROZ_DATOS="$DATOS" nohup /bin/bash "$DATOS/programas/app/abrir.sh" > "$DATOS/programas/editor.log" 2>&1 < /dev/null &
  disown
  for _ in $(seq 40); do responde && break; sleep 0.5; done
fi
if responde; then open "$DIR"; else
  osascript -e 'display alert "Feroz Editor no pudo abrir" message "Abre Claude y escribe: instala feroz editor. Eso lo repara sin borrar tus videos."' >/dev/null
fi
