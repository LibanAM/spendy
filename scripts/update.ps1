# Updates now deploy themselves on every push (.github/workflows/deploy.yml).
# Use this only if a GitHub run fails, or to bring your PC up to date.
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



Write-Host "`nSupabase is up to date. The app itself updates from GitHub (see README, Updates)." -ForegroundColor Green
