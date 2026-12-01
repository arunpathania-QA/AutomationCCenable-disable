# Payment UI on Preview 8 (headed). Prefer env/preview8.env.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path "env\preview8.env")) {
  Write-Host "Create env\preview8.env from env\preview8.env.example (BASE_URL=https://aasb.engagifii-preview8.com/)."
  exit 1
}

Remove-Item Env:BASE_URL -ErrorAction SilentlyContinue
Remove-Item Env:TEST_ENV -ErrorAction SilentlyContinue
$env:TEST_ENV = "preview8"
npm exec -- playwright test -c playwright.payment-ui.config.ts --headed --workers=1 @args