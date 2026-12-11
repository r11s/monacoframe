# build-windows.ps1: builds monacoframe.exe on Windows (run in PowerShell).
# Close MonacoFrame first, otherwise the exe cannot be written.
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\build-windows.ps1
$ErrorActionPreference = 'Stop'           # stop at the first error
Set-Location -LiteralPath $PSScriptRoot   # go to the script's folder

# Time and commit for the version (see version.go). Without Git only the time.
$built = Get-Date -Format 'yyyy-MM-dd HH:mm'
$commit = ''
if (Get-Command git -ErrorAction SilentlyContinue) {
    $ErrorActionPreference = 'Continue'   # a message of git must not stop the script
    $commit = (git rev-parse --short HEAD 2>$null)
    if ($LASTEXITCODE -ne 0) { $commit = '' }
    if ($commit -and (git status --porcelain --untracked-files=no 2>$null)) {
        $commit = "$commit+"
    }
    $ErrorActionPreference = 'Stop'
}

$ldflags = "-w -s -H windowsgui -X 'main.built=$built' -X 'main.commit=$commit'"
go build -tags production -trimpath -ldflags $ldflags
if ($LASTEXITCODE -ne 0) {
    Write-Error "go build failed (exit code $LASTEXITCODE)"
}
Write-Host "Done: monacoframe.exe"
