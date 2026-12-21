# Bring your PC and Supabase up to date after a new Spendy update.
# Run from the spendy folder:
#   powershell -ExecutionPolicy Bypass -File scripts\update.ps1
# It stops at the first step that fails.

$ErrorActionPreference = 'Stop'

function Step($name, $cmd) {
  Write-Host "`n==> $name" -ForegroundColor Cyan
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$name failed (exit $LASTEXITCODE)" }
}

Step 'Get the latest code'            { git pull }
Step 'Install packages'               { npm install }
Step 'Update the database'            { supabase db push --remote }
Step 'Deploy the bank sync'           { supabase functions deploy sync --no-verify-jwt --remote }
Step 'Deploy the Endute webhook'      { supabase functions deploy endute-webhook --no-verify-jwt --remote }

Write-Host "`nAll up to date. Run 'npx expo start' to test on your phone." -ForegroundColor Green
Write-Host "Only if the update says it needs a new build:" -ForegroundColor Yellow
Write-Host "  eas build --profile development --platform ios   (testing build)"
Write-Host "  eas build --profile production --platform ios    (then eas submit, for TestFlight)"
