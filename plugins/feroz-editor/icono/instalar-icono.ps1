# Deja el icono de Feroz Editor en el Escritorio y en el menu Inicio, y registra los enlaces feroz-editor://
# Todo queda en la cuenta de la persona: no pide permisos de administrador.
$ErrorActionPreference = 'Stop'
$Plugin = Split-Path $PSScriptRoot -Parent
$Datos = if ($env:FEROZ_DATOS) { $env:FEROZ_DATOS } else { Join-Path $env:USERPROFILE 'FerozEditor' }
$Destino = Join-Path $Datos 'programas\app'
if ($Plugin -ne $Destino) {
  $nuevo = "$Destino.nuevo"
  if (Test-Path $nuevo) { Remove-Item $nuevo -Recurse -Force }
  New-Item -ItemType Directory -Force $nuevo | Out-Null
  foreach ($x in 'editor', 'icono', 'abrir.ps1', '.claude-plugin') { Copy-Item (Join-Path $Plugin $x) $nuevo -Recurse -Force }
  if (Test-Path $Destino) { Remove-Item $Destino -Recurse -Force }
  Move-Item $nuevo $Destino
}
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$argumentos = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $Destino 'icono\lanzar.ps1') + '"'
$dibujo = Join-Path $Destino 'icono\feroz.ico'
$shell = New-Object -ComObject WScript.Shell
foreach ($c in [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) {
  if (-not $c -or -not (Test-Path $c)) { continue }
  $s = $shell.CreateShortcut((Join-Path $c 'Feroz Editor.lnk'))
  $s.TargetPath = $ps; $s.Arguments = $argumentos; $s.IconLocation = $dibujo; $s.WindowStyle = 7; $s.Description = 'Feroz Editor'; $s.Save()
}
$clave = 'HKCU:\Software\Classes\feroz-editor'
New-Item "$clave\shell\open\command" -Force | Out-Null; New-Item "$clave\DefaultIcon" -Force | Out-Null
Set-ItemProperty $clave '(default)' 'URL:Feroz Editor'; Set-ItemProperty $clave 'URL Protocol' ''
Set-ItemProperty "$clave\DefaultIcon" '(default)' $dibujo
Set-ItemProperty "$clave\shell\open\command" '(default)' ('"' + $ps + '" ' + $argumentos)
Write-Output 'Icono: Feroz Editor, en el Escritorio y en el menu Inicio'
