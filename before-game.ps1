param(
  [Parameter(Mandatory)][string]$Config,
  [Parameter(Mandatory)][string]$AppDirectory,
  [switch]$ConfirmExit
)
$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent (Resolve-Path -LiteralPath $Config).Path
$folder = (Resolve-Path -LiteralPath $AppDirectory).Path.TrimEnd('\')
if (!(Test-Path -LiteralPath (Join-Path $folder 'NekoTrak.exe') -PathType Leaf)) { throw 'Check app directory' }
function Get-MusicStatusProcesses {
  foreach ($item in Get-Process -Name NekoTrak,NekoTrakLauncher,NekoTrakHelper -ErrorAction SilentlyContinue) {
    if (!$item.Path) { throw 'Cannot verify process path' }
    if ((Split-Path -Parent $item.Path) -ne $folder) { throw 'Unexpected process path' }
    $item
  }
}
$apps = @(Get-MusicStatusProcesses)
if (!$ConfirmExit) { Write-Output "Preview only. Matching processes = $($apps.Count)"; return }
Set-Content -LiteralPath (Join-Path $base '.music-hold') -Value 'paused'
foreach ($app in $apps) {
  if ($app.MainWindowHandle -ne 0) { [void]$app.CloseMainWindow() }
}
for ($i=0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 500
  if (@(Get-MusicStatusProcesses).Count -eq 0) {
    Start-Sleep -Seconds 1
    if (@(Get-MusicStatusProcesses).Count -eq 0) {
      Write-Output 'Listed processes exited. Verify Steam status before launching.'
      return
    }
  }
}
throw 'Do not launch yet. Exit the tray app manually and check again.'
