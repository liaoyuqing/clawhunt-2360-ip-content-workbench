param([string]$Title)
Add-Type -AssemblyName System.Windows.Forms
$p = Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like "*$Title*" } | Select-Object -First 1
if (-not $p) { Write-Output 'found=0'; exit 1 }
Write-Output ("found=" + $p.Id + " title=" + $p.MainWindowTitle)
$ws = New-Object -ComObject WScript.Shell
$ok = $ws.AppActivate($p.Id)
Write-Output ("activate=" + $ok)
Start-Sleep -Milliseconds 600
[System.Windows.Forms.SendKeys]::SendWait('{F5}')
Write-Output 'f5=sent'
