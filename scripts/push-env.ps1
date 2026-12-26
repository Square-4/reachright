# Copies the model keys from this PC to the Vercel project. Shows names only, never values.
# Run it yourself. It asks you to sign in to Vercel first if this window is not signed in.
Set-Location (Split-Path $PSScriptRoot)
npx --yes vercel whoami
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nThis window is not signed in to Vercel. Approve the sign-in in your browser.`n"
  npx --yes vercel login
  if ($LASTEXITCODE -ne 0) { Write-Host 'Sign-in did not finish. Run this script again.'; exit 1 }
}
foreach ($name in 'GEMINI_API_KEYS', 'AMD_API_KEYS') {
  $value = node --input-type=module -e "await import('./scripts/load-env.js'); process.stdout.write(process.env.$name || '')"
  if (-not $value) { Write-Host "$name : nothing found, skipped"; continue }
  $value | npx --yes vercel env add $name production --force | Out-Null
  if ($LASTEXITCODE -eq 0) { Write-Host "$name : added" } else { Write-Host "$name : FAILED" }
}
