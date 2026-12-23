# In the virtual machine, as the player: does what vm.mjs asks, one thing at a time, and says what came of it.
$at = 'http://10.0.2.2:8191'
$ProgressPreference = 'SilentlyContinue'
while ($true) {
  try {
    $ask = Invoke-RestMethod "$at/next" -TimeoutSec 60
    if ($ask.id) {
      $file = "$env:TEMP\ask.ps1"
      [IO.File]::WriteAllText($file, $ask.script, (New-Object Text.UTF8Encoding $true))
      $said = (& powershell -NoProfile -ExecutionPolicy Bypass -File $file 2>&1 | Out-String)
      $body = @{ id = $ask.id; code = $LASTEXITCODE; said = $said } | ConvertTo-Json
      Invoke-RestMethod "$at/said" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) | Out-Null
    }
  } catch { Start-Sleep 1 }
}
