# install-windows.ps1: puts MonacoFrame in place for the current user (run in
# PowerShell, after scripts\build-windows.ps1; in a package of a release the script is next to monacoframe.exe).
#
#   .\install-windows.ps1
#
# It asks what it needs to know, there are no options (q cancels at the first question). It copies monacoframe.exe to a
# folder of the current user (no administrator rights), makes the entry in the
# Start menu, and on request a shortcut on the desktop. If MonacoFrame is installed
# already, it offers to update or remove it. Settings (%AppData%\MonacoFrame) are
# never touched. Afterwards the monacoframe folder can be deleted.
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
$ErrorActionPreference = 'Stop'           # stop at the first error
# The script does not change the folder of the shell: it uses full paths ($PSScriptRoot).

# The program is next to this script (the package of a release) or in the project folder, above scripts/ (after the build).
$programFolder = if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'monacoframe.exe')) { $PSScriptRoot } else { Split-Path -Parent $PSScriptRoot }
$source = Join-Path $programFolder 'monacoframe.exe'
$defaultFolder = Join-Path $env:LOCALAPPDATA 'Programs\MonacoFrame'
$menuLink = Join-Path ([Environment]::GetFolderPath('Programs')) 'MonacoFrame.lnk'
$desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) 'MonacoFrame.lnk'

# Asks a yes/no question. Enter gives the default.
function Ask-YesNo($question, $default) {
    $hint = if ($default) { 'Y/n' } else { 'y/N' }
    while ($true) {
        $answer = (Read-Host "$question [$hint]").Trim().ToLower()
        if ($answer -eq '') { return $default }
        if ($answer -in 'y', 'yes', 'j', 'ja') { return $true }
        if ($answer -in 'n', 'no', 'nein') { return $false }
    }
}

# Runs the action. A file is often locked for a moment on Windows (a virus
# scanner that checks a file that was just written, a program that is just
# closing), so a failure is tried again a few times with a short wait.
function Invoke-Retry($action) {
    for ($try = 1; ; $try++) {
        try { & $action; return }
        catch {
            if ($try -ge 5) { throw }
            Start-Sleep -Milliseconds 400
        }
    }
}

# The target of a shortcut, or $null if there is no such shortcut.
function Get-LinkTarget($path) {
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    $shell = New-Object -ComObject WScript.Shell
    return $shell.CreateShortcut($path).TargetPath
}

function New-Link($path, $target) {
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $target
    $link.WorkingDirectory = Split-Path -Parent $target
    $link.IconLocation = "$target,0"
    $link.Description = 'MonacoFrame'
    $link.Save()
}

# A running monacoframe.exe cannot be replaced or deleted. The script never closes
# it itself, because files that are open in it would be lost: you close it, and
# the script waits.
function Wait-Closed($exe) {
    $full = [IO.Path]::GetFullPath($exe)
    while ($true) {
        $running = @(Get-Process -Name monacoframe -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -and ([IO.Path]::GetFullPath($_.Path) -eq $full) })
        if ($running.Count -eq 0) { return }
        $answer = Read-Host 'MonacoFrame is running. Save your files and close it, then press Enter (q = cancel)'
        if ($answer.Trim().ToLower() -eq 'q') { throw 'Cancelled: MonacoFrame is still open.' }
    }
}

function Install-MonacoFrame($folder) {
    if (-not (Test-Path -LiteralPath $source)) {
        throw "monacoframe.exe was not found next to this script. Build it first: .\scripts\build-windows.ps1"
    }
    $target = Join-Path $folder 'monacoframe.exe'
    $same = (Test-Path -LiteralPath $target) -and
        ([IO.Path]::GetFullPath($target) -eq [IO.Path]::GetFullPath($source))
    $desktop = Ask-YesNo 'Put a shortcut on the desktop?' $true

    if ($same) {
        Write-Host 'The program is in place already.'
    } else {
        Wait-Closed $target
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        # Copy beside the target and rename, so that a failed copy leaves the old
        # file as it was.
        $temp = Join-Path $folder ('.monacoframe-' + [guid]::NewGuid().ToString('N') + '.tmp')
        try {
            Copy-Item -LiteralPath $source -Destination $temp
            Invoke-Retry { Move-Item -LiteralPath $temp -Destination $target -Force }
        } finally {
            if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
        }
        Write-Host "Copied: $target"
    }

    New-Link $menuLink $target
    Write-Host "Start menu: $menuLink"
    if ($desktop) {
        New-Link $desktopLink $target
        Write-Host "Desktop: $desktopLink"
    } elseif (Test-Path -LiteralPath $desktopLink) {
        # An update without the wish for a shortcut takes the old one away.
        Remove-Item -LiteralPath $desktopLink -Force
        Write-Host "Removed: $desktopLink"
    }
    Write-Host 'Done. Settings are in %AppData%\MonacoFrame and stay as they are.'
    if (Ask-YesNo 'Start MonacoFrame now?' $false) {
        Start-Process -FilePath $target
    }
}

function Remove-MonacoFrame($exe) {
    Wait-Closed $exe
    foreach ($link in $desktopLink, $menuLink) {
        if (Test-Path -LiteralPath $link) {
            Invoke-Retry { Remove-Item -LiteralPath $link -Force }
            Write-Host "Removed: $link"
        }
    }
    if (Test-Path -LiteralPath $exe) {
        Invoke-Retry { Remove-Item -LiteralPath $exe -Force }
        Write-Host "Removed: $exe"
    }
    # The folder goes too, if it is the one that the installer proposes and empty.
    $folder = Split-Path -Parent $exe
    if ((Split-Path -Leaf $folder) -eq 'MonacoFrame' -and
        -not (Get-ChildItem -LiteralPath $folder -Force -ErrorAction SilentlyContinue)) {
        Remove-Item -LiteralPath $folder -Force
    }
    Write-Host 'Done. Settings are in %AppData%\MonacoFrame and stay as they are.'
}

try {
    # Is MonacoFrame installed already? The Start menu entry says where.
    $installed = Get-LinkTarget $menuLink
    if (-not $installed -or -not (Test-Path -LiteralPath $installed)) {
        $candidate = Join-Path $defaultFolder 'monacoframe.exe'
        $installed = if (Test-Path -LiteralPath $candidate) { $candidate } else { $null }
    }

    if ($installed) {
        Write-Host "MonacoFrame is installed: $installed"
        $choice = (Read-Host '[U]pdate, [R]emove or [C]ancel? [U]').Trim().ToLower()
        if ($choice -eq '' -or $choice -eq 'u') {
            Install-MonacoFrame (Split-Path -Parent $installed)
        } elseif ($choice -eq 'r') {
            if (Ask-YesNo 'Remove MonacoFrame?' $false) { Remove-MonacoFrame $installed }
        } else {
            Write-Host 'Nothing was changed.'
        }
    } else {
        $answer = (Read-Host "Install to [$defaultFolder] (Enter = this folder, q = cancel)").Trim()
        if ($answer.ToLower() -eq 'q') {
            Write-Host 'Cancelled. Nothing was changed.'
            return
        }
        $folder = if ($answer -eq '') { $defaultFolder } else { [Environment]::ExpandEnvironmentVariables($answer) }
        if (-not [IO.Path]::IsPathRooted($folder)) {
            throw 'Please give the folder with its full path.'
        }
        Install-MonacoFrame $folder
    }
} catch {
    Write-Host "Failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
