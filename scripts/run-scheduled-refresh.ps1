# Runs one scheduled refresh. Registered by schedule-refresh.ps1.
# The refresh gets its own hidden console, so closing the task's window cannot stop it.
param([Parameter(Mandatory)][string]$Node,[string]$Script='scripts/refresh-local-data.mjs',[string]$LogDirectory='.tools',[int]$Keep=14)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$logs=Join-Path $root $LogDirectory
$archive=Join-Path $logs 'refresh-logs'
New-Item -ItemType Directory -Force $archive | Out-Null
$log=Join-Path $logs 'refresh-last.log'
if(Test-Path -LiteralPath $log){
  $stamp=(Get-Item -LiteralPath $log).LastWriteTime.ToString('yyyyMMdd-HHmmss')
  Move-Item -LiteralPath $log -Destination (Join-Path $archive "refresh-$stamp.log") -Force
}
Get-ChildItem -LiteralPath $archive -Filter 'refresh-*.log' | Sort-Object Name -Descending | Select-Object -Skip $Keep | Remove-Item -Force
# The same console writes the last line, so the log is complete even if this launcher is gone.
$command="`"$Node`" `"$Script`" > `"$log`" 2>&1 & set code=!errorlevel!& echo Finished !date! !time! with exit code !code!>> `"$log`"& exit !code!"
$process=Start-Process -FilePath $env:ComSpec -ArgumentList "/d /v:on /s /c `"$command`"" -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait
exit $process.ExitCode
