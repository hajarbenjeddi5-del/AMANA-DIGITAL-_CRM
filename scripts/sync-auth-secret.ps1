$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot ".env.local"

if (-not (Test-Path -LiteralPath $envPath)) {
  throw ".env.local was not found in the project root."
}

$line = Get-Content -LiteralPath $envPath | Where-Object { $_ -match '^AMANA_SEED_PASSWORD=' } | Select-Object -First 1
if (-not $line) {
  throw "AMANA_SEED_PASSWORD is missing from .env.local."
}

$value = $line.Substring($line.IndexOf('=') + 1).Trim()
if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
  $value = $value.Substring(1, $value.Length - 2)
}
if ($value.Length -lt 12) {
  throw "AMANA_SEED_PASSWORD must contain at least 12 characters."
}

Write-Host "Syncing AMANA_SEED_PASSWORD to the deployed Worker without printing the secret..."
$value | npx wrangler@latest secret put AMANA_SEED_PASSWORD
if ($LASTEXITCODE -ne 0) { throw "Wrangler failed to save AMANA_SEED_PASSWORD." }
Write-Host "AMANA_SEED_PASSWORD is configured for Cloudflare production."
