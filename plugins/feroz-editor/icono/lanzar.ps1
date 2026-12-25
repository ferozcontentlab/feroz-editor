# Lo que corre al tocar el icono de Feroz Editor o un enlace feroz-editor://
# Del enlace no se usa nada: solo abre el editor, asi ninguna pagina puede darle ordenes.
$App = Split-Path $PSScriptRoot -Parent
$env:FEROZ_DATOS = Split-Path (Split-Path $App -Parent) -Parent
$Dir = 'http://localhost:4320'
$ProgressPreference = 'SilentlyContinue'
function Responde { try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$Dir/api/acceso").StatusCode -eq 200 } catch { $false } }
if (-not (Responde)) {
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $App 'abrir.ps1') + '"')
  for ($i = 0; $i -lt 40 -and -not (Responde); $i++) { Start-Sleep -Milliseconds 500 }
}
if (Responde) { if (-not $env:FEROZ_SIN_NAVEGADOR) { Start-Process $Dir } }
else {
  Add-Type -AssemblyName System.Windows.Forms
  if ($env:FEROZ_SIN_NAVEGADOR) { exit 1 }
  [void][System.Windows.Forms.MessageBox]::Show('Abre Claude y escribe: instala feroz editor. Eso lo repara sin borrar tus videos.', 'Feroz Editor no pudo abrir')
}
