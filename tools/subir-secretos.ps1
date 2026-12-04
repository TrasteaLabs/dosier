<#
.SYNOPSIS
  Sube a GitHub los cuatro secretos con los que GitHub Actions firma la release de Dosier (encargo 004, decisión 0017).

.DESCRIPTION
  Lo ejecuta quien mantiene la app, en su PC, nunca un asistente, el día de abrir el repositorio público. Lee las
  propiedades DOSIER_* del gradle.properties de su usuario (las mismas con las que firma en el PC; la clave vive en
  ~/.dosier/), crea el repositorio (público y vacío) si no existe y sube con `gh secret set`:
    RELEASE_KEYSTORE_BASE64   el fichero de la clave, en base64
    RELEASE_KEYSTORE_PASSWORD
    RELEASE_KEY_ALIAS
    RELEASE_KEY_PASSWORD
  Los valores van a `gh` por la entrada estándar: no salen en pantalla, en el historial ni en la lista de procesos.
  Necesita GitHub CLI con la sesión iniciada (`gh auth login`) en una cuenta que pueda crear repos en la organización.

.PARAMETER GradleProperties
  El gradle.properties con DOSIER_STORE_FILE, DOSIER_STORE_PASSWORD, DOSIER_KEY_ALIAS y DOSIER_KEY_PASSWORD.
  Por defecto, ~/.gradle/gradle.properties.

.PARAMETER Repo
  Repositorio dueño/nombre. Por defecto, TrasteaLabs/dosier.

.PARAMETER Description
  Descripción del repositorio si hay que crearlo.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\subir-secretos.ps1
#>
param(
    [string]$GradleProperties = (Join-Path $HOME ".gradle\gradle.properties"),
    [string]$Repo = "TrasteaLabs/dosier",
    [string]$Description = "Dosier: el archivador digital de lo que te rodea, en tu móvil y sin cuentas. App de Android de Trastea Labs."
)

$ErrorActionPreference = "Stop"
# Lo que se pasa a gh por la tubería, en UTF-8 (PowerShell 5.1 usa ASCII y estropearía una contraseña con «ñ»).
$OutputEncoding = New-Object System.Text.UTF8Encoding $false

function Fail([string]$message) {
    Write-Host "ERROR: $message" -ForegroundColor Red
    exit 1
}

# Ejecuta una orden de gh sin enseñar su salida. En PowerShell 5.1, con "Stop", cualquier línea que gh escriba en
# la salida de errores y se redirija corta el script: aquí dentro va en "Continue" y se mira $LASTEXITCODE después.
function Invoke-Quiet([scriptblock]$block) {
    $ErrorActionPreference = "Continue"
    & $block *> $null
}

# gh puede no estar en el PATH.
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) {
    $candidate = Join-Path $env:ProgramFiles "GitHub CLI\gh.exe"
    if (Test-Path $candidate) { $gh = $candidate } else { Fail "no encuentro GitHub CLI (gh). Instálalo desde https://cli.github.com/" }
}

Invoke-Quiet { & $gh auth status }
if ($LASTEXITCODE -ne 0) { Fail "GitHub CLI no tiene la sesión iniciada: ejecuta 'gh auth login' y vuelve a probar." }

# Leer gradle.properties sin enseñar nada.
if (-not (Test-Path $GradleProperties)) { Fail "no existe $GradleProperties" }
$props = @{}
foreach ($line in Get-Content -LiteralPath $GradleProperties -Encoding UTF8) {
    $trimmed = $line.Trim()
    if ($trimmed -eq "" -or $trimmed.StartsWith("#") -or $trimmed.StartsWith("!")) { continue }
    $idx = $trimmed.IndexOfAny([char[]]"=:")
    if ($idx -lt 1) { continue }
    # Escapes de .properties más comunes (rutas de Windows escritas como C\:\\Users\\...).
    $value = $trimmed.Substring($idx + 1).Trim() -replace '\\([\\:=!# ])', '$1'
    $props[$trimmed.Substring(0, $idx).Trim()] = $value
}
$missing = @("DOSIER_STORE_FILE", "DOSIER_STORE_PASSWORD", "DOSIER_KEY_ALIAS", "DOSIER_KEY_PASSWORD") | Where-Object { -not $props[$_] }
if ($missing) { Fail "a $GradleProperties le falta: $($missing -join ', ')" }

# DOSIER_STORE_FILE puede llevar ~ (Gradle lo recibe tal cual en file(...), así que en el PC suele ser absoluta;
# la clave está en ~/.dosier/).
$storeFile = $props["DOSIER_STORE_FILE"] -replace '^~', $HOME
if (-not (Test-Path -LiteralPath $storeFile)) { Fail "no existe el fichero de la clave que dice DOSIER_STORE_FILE" }

# Crear el repositorio si no existe (público y vacío: sin README ni licencia, el código llega después).
Invoke-Quiet { & $gh repo view $Repo }
if ($LASTEXITCODE -ne 0) {
    Write-Host "El repositorio $Repo no existe: lo creo (público, vacío)."
    & $gh repo create $Repo --public --description $Description
    if ($LASTEXITCODE -ne 0) { Fail "no he podido crear $Repo. ¿Existe la organización y tu cuenta puede crear repos en ella?" }
} else {
    Write-Host "El repositorio $Repo ya existe."
}

$secrets = [ordered]@{
    "RELEASE_KEYSTORE_BASE64"   = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $storeFile)))
    "RELEASE_KEYSTORE_PASSWORD" = $props["DOSIER_STORE_PASSWORD"]
    "RELEASE_KEY_ALIAS"         = $props["DOSIER_KEY_ALIAS"]
    "RELEASE_KEY_PASSWORD"      = $props["DOSIER_KEY_PASSWORD"]
}

foreach ($name in $secrets.Keys) {
    Invoke-Quiet { $secrets[$name] | & $gh secret set $name --repo $Repo }
    if ($LASTEXITCODE -ne 0) { Fail "no he podido subir $name" }
    Write-Host "Subido $name"
}

# Comprobar que están los cuatro (gh solo lista nombres y fechas, nunca valores).
$listed = & $gh secret list --repo $Repo --json name --jq ".[].name"
$notThere = $secrets.Keys | Where-Object { $listed -notcontains $_ }
if ($notThere) { Fail "GitHub no lista: $($notThere -join ', ')" }

Write-Host ""
Write-Host "Listo: los cuatro secretos están en $Repo." -ForegroundColor Green
