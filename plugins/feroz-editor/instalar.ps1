# Instalador unico de Feroz Editor para Windows. Deja todo dentro de %USERPROFILE%\FerozEditor:
# sin winget, sin permisos de administrador y sin tocar los programas que la persona ya tenga.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Aqui = $PSScriptRoot
$Datos = if ($env:FEROZ_DATOS) { $env:FEROZ_DATOS } else { Join-Path $env:USERPROFILE 'FerozEditor' }
$Prog = Join-Path $Datos 'programas'; $Bin = Join-Path $Prog 'bin'; $Py = Join-Path $Datos '.venv\Scripts\python.exe'
$Uv = Join-Path $Bin 'uv.exe'; $UvVersion = '0.14.0'
$UvSha = '4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f'
function Paso($n, $t) { Write-Output "`n[$n de 5] $t" }
function Fallo($t) { Write-Output "`nERROR: $t"; exit 1 }
# Los programas escriben avisos por stderr: solo cuenta el codigo de salida
function Correr($que, $exe, $argumentos) {
  $ErrorActionPreference = 'Continue'
  & $exe @argumentos 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable sal | Out-Null
  if ($LASTEXITCODE -ne 0) { $sal | Select-Object -Last 15; Fallo $que }
}
if (-not [Environment]::Is64BitOperatingSystem) { Fallo 'este computador no es compatible (se necesita Windows de 64 bits).' }
New-Item -ItemType Directory -Force $Bin, (Join-Path $Datos 'proyectos'), (Join-Path $Datos 'canciones') | Out-Null
$libre = [math]::Floor((Get-Item $Datos).PSDrive.Free / 1GB)
if ($libre -lt 5) { Fallo "quedan $libre GB libres y se necesitan al menos 5." }
$env:UV_CACHE_DIR = Join-Path $Prog 'cache'; $env:UV_PYTHON_INSTALL_DIR = Join-Path $Prog 'python'
$env:UV_NO_CONFIG = '1'; $env:UV_PYTHON_PREFERENCE = 'only-managed'

Paso 1 'Preparando el instalador'
if (-not ((Test-Path $Uv) -and ((& $Uv --version) -match [regex]::Escape($UvVersion)))) {
  $t = Join-Path ([IO.Path]::GetTempPath()) ('feroz-' + [guid]::NewGuid()); New-Item -ItemType Directory $t | Out-Null
  $zip = Join-Path $t 'uv.zip'
  Invoke-WebRequest -UseBasicParsing "https://github.com/astral-sh/uv/releases/download/$UvVersion/uv-x86_64-pc-windows-msvc.zip" -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $UvSha) { Fallo 'la descarga llego danada. Vuelve a intentarlo.' }
  Expand-Archive $zip $t -Force; Copy-Item (Get-ChildItem $t -Recurse -Filter uv.exe | Select-Object -First 1).FullName $Uv -Force
  Remove-Item $t -Recurse -Force
}

Paso 2 'Instalando Python'
Correr 'no se pudo instalar Python.' $Uv @('python', 'install', '3.12', '--no-bin', '--quiet')
$sirve = $false
if (Test-Path $Py) { $sirve = ((& $Py -c 'import sys; print(sys.version_info[1])') -eq '12') }
if (-not $sirve) { Correr 'no se pudo preparar Python.' $Uv @('venv', '--quiet', '--clear', '--python', '3.12', (Join-Path $Datos '.venv')) }

Paso 3 'Instalando lo que corta, transcribe y exporta (es lo mas pesado)'
Correr 'no se pudieron instalar las piezas.' $Uv @('pip', 'install', '--quiet', '--only-binary', ':all:', '--python', $Py, '-r', (Join-Path $Aqui 'editor\piezas\windows.txt'))
$Sitio = Join-Path $Datos '.venv\Lib\site-packages'
$ff = Get-ChildItem (Join-Path $Sitio 'imageio_ffmpeg\binaries') -Filter 'ffmpeg*.exe' | Select-Object -First 1
$nodo = Get-ChildItem (Join-Path $Sitio 'nodejs_wheel') -Recurse -Filter 'node.exe' | Select-Object -First 1
if (-not $ff -or -not $nodo) { Fallo 'faltan programas despues de instalar.' }
Copy-Item $ff.FullName (Join-Path $Bin 'ffmpeg.exe') -Force; Copy-Item $nodo.FullName (Join-Path $Bin 'node.exe') -Force

Paso 4 'Bajando los modelos de voz y de recorte (unos 500 MB, una sola vez)'
Correr 'no se pudieron bajar los modelos.' $Py @((Join-Path $Aqui 'editor\tools\ingest.py'), 'modelos')

Paso 5 'Revisando que todo funcione'
Correr 'Node no arranca.' (Join-Path $Bin 'node.exe') @('--version')
Correr 'FFmpeg no arranca.' (Join-Path $Bin 'ffmpeg.exe') @('-version')
Correr 'no cargaron las piezas de transcripcion.' $Py @('-c', 'import faster_whisper, av, numpy')
Correr 'no cargaron las piezas de recorte.' $Py @('-c', 'import mediapipe, cv2')
& $Uv cache clean --quiet
# si quedo abierto uno de antes, se cierra (salvo que este trabajando en un video)
try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Method Post http://localhost:4320/api/cerrar | Out-Null; Start-Sleep 1 } catch {}
$env:FEROZ_DATOS = $Datos
& (Join-Path $Aqui 'icono\instalar-icono.ps1')
Set-Content (Join-Path $Prog 'listo') $UvVersion
Write-Output "`nLISTO: Feroz Editor quedo instalado en $Datos"
