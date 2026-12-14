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

if (-not $env:TAURI_SIGNING_PRIVATE_KEY) {
  $defaultKey = Join-Path $env:USERPROFILE '.tauri\juyuan.key'
  if (Test-Path -LiteralPath $defaultKey) {
    $env:TAURI_SIGNING_PRIVATE_KEY = $defaultKey
  }
}

if (-not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
  $encryptedPassword = Join-Path $env:USERPROFILE '.tauri\juyuan-key-password.dpapi'
  if (Test-Path -LiteralPath $encryptedPassword) {
    $encryptedText = (Get-Content -Raw -LiteralPath $encryptedPassword).Trim()
    $securePassword = ConvertTo-SecureString $encryptedText
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try {
      $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR(
        $passwordPointer
      )
    }
    finally {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
  }
}

if (-not $env:TAURI_SIGNING_PRIVATE_KEY -or -not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
  throw @'
Tauri updater signing credentials are required.
Set TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD, or place
the local key at %USERPROFILE%\.tauri\juyuan.key and its DPAPI-encrypted password
at %USERPROFILE%\.tauri\juyuan-key-password.dpapi.
'@
}

if (-not $SkipSidecars) {
  & (Join-Path $PSScriptRoot 'build-sidecars.ps1')
  if ($LASTEXITCODE -ne 0) {
    throw 'Sidecar build failed.'
  }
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

Get-ChildItem (Join-Path $Root 'src-tauri\target\release\bundle\msi') `
  -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Extension -in @('.msi', '.sig', '.sha256') } |
  Select-Object Name, Length, LastWriteTime |
  Format-Table -AutoSize
