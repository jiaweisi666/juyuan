param(
  [switch]$SkipVendorPatch
)

$ErrorActionPreference = 'Stop'
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONDONTWRITEBYTECODE = '1'
$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root 'backend'
$VendorDir = Join-Path $Root 'vendor\universal-web-api'
$BackendPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
$VendorPython = Join-Path $VendorDir 'venv\Scripts\python.exe'
$WorkRoot = Join-Path $Root 'build\tauri-sidecars'
$DistRoot = Join-Path $Root 'dist-sidecars'
$Binaries = Join-Path $Root 'src-tauri\binaries'
$Triple = 'x86_64-pc-windows-msvc'

foreach ($path in @($BackendPython, $VendorPython)) {
  if (-not (Test-Path -LiteralPath $path)) {
    throw "Python environment not found: $path"
  }
}

foreach ($python in @($BackendPython, $VendorPython)) {
  & $python -c "import PyInstaller" 2>$null
  if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller is missing in $python. Install build requirements with: $python -m pip install -r build-requirements.txt"
  }
}

New-Item -ItemType Directory -Force -Path $WorkRoot, $DistRoot, $Binaries | Out-Null

if (-not $SkipVendorPatch) {
  & $VendorPython (Join-Path $VendorDir 'patch_drissionpage.py')
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to patch DrissionPage in the vendor environment.'
  }
}

$GatewayWork = Join-Path $WorkRoot 'gateway'
$GatewaySpec = Join-Path $WorkRoot 'gateway-spec'
& $BackendPython -m PyInstaller `
  --noconfirm --clean --onefile --noconsole `
  --name 'juyuan-gateway' `
  --distpath $DistRoot `
  --workpath $GatewayWork `
  --specpath $GatewaySpec `
  --paths $BackendDir `
  --collect-submodules app `
  --collect-data app `
  --add-data "$BackendDir\app\resources;app\resources" `
  (Join-Path $Root 'desktop\gateway_sidecar.py')
if ($LASTEXITCODE -ne 0) {
  throw 'Gateway sidecar build failed.'
}

$BaseWork = Join-Path $WorkRoot 'universal-web-api'
$BaseSpec = Join-Path $WorkRoot 'universal-web-api-spec'
& $VendorPython -m PyInstaller `
  --noconfirm --clean --onefile --noconsole `
  --name 'universal-web-api' `
  --distpath $DistRoot `
  --workpath $BaseWork `
  --specpath $BaseSpec `
  --paths $VendorDir `
  --collect-submodules app `
  --collect-data app `
  --collect-all DrissionPage `
  --add-data "$VendorDir\VERSION;." `
  --add-data "$VendorDir\config;config" `
  --add-data "$VendorDir\static;static" `
  --add-data "$VendorDir\app\core\parsers;app\core\parsers" `
  (Join-Path $Root 'desktop\universal_web_api_sidecar.py')
if ($LASTEXITCODE -ne 0) {
  throw 'universal-web-api sidecar build failed.'
}

Copy-Item -Force (Join-Path $DistRoot 'juyuan-gateway.exe') `
  (Join-Path $Binaries "juyuan-gateway-$Triple.exe")
Copy-Item -Force (Join-Path $DistRoot 'universal-web-api.exe') `
  (Join-Path $Binaries "universal-web-api-$Triple.exe")

Get-ChildItem $Binaries -Filter "*-$Triple.exe" |
  Select-Object Name, Length, LastWriteTime |
  Format-Table -AutoSize
