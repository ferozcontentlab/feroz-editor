# Arranca Feroz Editor con los programas de FerozEditor (o con los del computador si se instalo de la forma anterior).
if (-not $env:FEROZ_DATOS) { $env:FEROZ_DATOS = Join-Path $env:USERPROFILE 'FerozEditor' }
$env:Path = (Join-Path $env:FEROZ_DATOS 'programas\bin') + ';' + $env:Path
& node (Join-Path $PSScriptRoot 'editor\servidor.mjs')
