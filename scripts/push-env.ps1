# Copies the model keys from this PC to the Vercel project. Shows names only, never values.
# Run it yourself, from the project folder, after `npx vercel link`.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
foreach ($name in 'GEMINI_API_KEYS', 'AMD_API_KEYS') {
  $value = node --input-type=module -e "await import('./scripts/load-env.js'); process.stdout.write(process.env.$name || '')"
  if (-not $value) { Write-Host "$name : nothing found, skipped"; continue }
  $value | npx vercel env add $name production --force | Out-Null
  if ($LASTEXITCODE -eq 0) { Write-Host "$name : added" } else { Write-Host "$name : FAILED" }
}
