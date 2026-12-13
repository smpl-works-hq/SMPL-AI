# Launched outside the application tree after signature verification and gateway drain.
param([Parameter(Mandatory)][int]$Owner, [Parameter(Mandatory)][string]$Install)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$Install = [IO.Path]::GetFullPath($Install)
$stage = [IO.Path]::GetFullPath($PSScriptRoot)
$base = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'SMPL AI'
$homePath = Join-Path $base 'agent'
$newApp = Join-Path $stage 'new\SMPL AI'
$oldApp = Join-Path $stage 'previous'
$log = Join-Path $base 'update.log'
$stamp = [Guid]::NewGuid().ToString('N')
$backup = Join-Path $base "backups\$stamp"
$marker = Join-Path $base "ready-$stamp"
$ownerProcess = $null
$switched = $false
$launched = $false
$hasState = Test-Path -LiteralPath $homePath
function Write-UpdateLog([string]$Message) {
    Add-Content -LiteralPath $log -Value ("{0:o} {1}" -f (Get-Date), $Message)
}
function Wait-ForIdle {
    $end = (Get-Date).AddMinutes(15)
    $prefix = $Install + '\'
    do {
        $busy = @(Get-Process -Name 'SMPL AI','python','pythonw','hermes','hermes-agent','node','uv','smpl-ai' -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -and $_.Path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) })
        if (!$busy.Count) {return}
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $end)
    throw 'Active tasks are still running. Installation postponed.'
}
function Start-Desktop {
    Start-Process -FilePath (Join-Path $Install 'SMPL AI.exe') -WorkingDirectory $Install -PassThru
}
try {
    if ((Split-Path $Install -Parent) -ne (Split-Path $stage -Parent) -or
        (Split-Path $stage -Leaf) -notlike '.smpl-update-*' -or
        (Split-Path $Install -Leaf) -ne 'SMPL AI' -or
        !(Test-Path -LiteralPath (Join-Path $Install 'resources\smpl\version.json')) -or
        !(Test-Path -LiteralPath (Join-Path $newApp 'SMPL AI.exe'))) { throw 'Unexpected installation layout.' }
    $ownerProcess = Get-Process -Id $Owner -ErrorAction SilentlyContinue
    if ($ownerProcess -and !$ownerProcess.WaitForExit(120000)) { throw 'Desktop is still open.' }
    Wait-ForIdle
    if ($hasState) {
        # The private account directory contains all profiles, credentials, memory,
        # job definitions, settings and SQLite WALs. Never traverse junctions.
        New-Item -ItemType Directory -Path $backup | Out-Null
        & "$env:SystemRoot\System32\robocopy.exe" $homePath $backup /E /XJ /SL /R:1 /W:1 /NFL /NDL /NJH /NJS | Out-Null
        if ($LASTEXITCODE -ge 8) {throw 'Could not back up local state.'}
    }
    Wait-ForIdle
    [IO.Directory]::Move($Install, $oldApp)
    $switched = $true
    [IO.Directory]::Move($newApp, $Install)
    $env:SMPL_HEALTH_TOKEN = $stamp
    $desktop = Start-Desktop
    $launched = $true
    Remove-Item Env:\SMPL_HEALTH_TOKEN
    $deadline = (Get-Date).AddMinutes(4)
    while ((Get-Date) -lt $deadline) {
        if (Test-Path -LiteralPath $marker) {
            Remove-Item -LiteralPath $marker
            Write-UpdateLog "Verified desktop and backend. Recovery copy at $oldApp. Agent backup at $backup."
            exit 0
        }
        if ($desktop.HasExited) {break}
        Start-Sleep -Seconds 2
    }
    throw 'Updated desktop failed its startup check.'
} catch {
    Write-UpdateLog $_.Exception.Message
    if ($switched) {
        if ($launched -and !$desktop.HasExited) {
            $null = $desktop.CloseMainWindow()
            if (!$desktop.WaitForExit(15000)) { $desktop.Kill() }
        }
        Wait-ForIdle
        if (Test-Path -LiteralPath $Install) {
            [IO.Directory]::Move($Install, (Join-Path $stage 'failed'))
        }
        if ($launched -and (Test-Path -LiteralPath $homePath)) {
            [IO.Directory]::Move($homePath, (Join-Path $base "failed-$stamp"))
        }
        if ($launched -and $hasState) { [IO.Directory]::Move($backup, $homePath) }
        [IO.Directory]::Move($oldApp, $Install)
        Write-UpdateLog 'Restored previous application and state.'
        $null = Start-Desktop
    } elseif ($ownerProcess -and $ownerProcess.HasExited) {
        $null = Start-Desktop
    }
    exit 1
}
