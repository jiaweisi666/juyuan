param(
  [switch]$SkipSidecars
)

$ErrorActionPreference = 'Stop'
$env:CARGO_HOME = [Environment]::GetEnvironmentVariable('CARGO_HOME', 'User')
$env:RUSTUP_HOME = [Environment]::GetEnvironmentVariable('RUSTUP_HOME', 'User')
if (-not $env:CARGO_HOME) { $env:CARGO_HOME = 'D:\APP\Rust\cargo' }
if (-not $env:RUSTUP_HOME) { $env:RUSTUP_HOME = 'D:\APP\Rust\rustup' }
$env:Path = "$env:CARGO_HOME\bin;" + $env:Path
$Root = Split-Path -Parent $PSScriptRoot
$TauriCli = Join-Path $Root 'frontend\node_modules\.bin\tauri.cmd'

if (-not $SkipSidecars) {
  & (Join-Path $PSScriptRoot 'build-sidecars.ps1')
}

Push-Location $Root
try {
  & $TauriCli build
  if ($LASTEXITCODE -ne 0) {
    throw 'Tauri build failed.'
  }
} finally {
  Pop-Location
}

Get-ChildItem (Join-Path $Root 'src-tauri\target\release\bundle\nsis') `
  -File -ErrorAction SilentlyContinue |
  Select-Object FullName, Length, LastWriteTime |
  Format-Table -AutoSize
