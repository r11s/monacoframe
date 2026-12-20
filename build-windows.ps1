# build-windows.ps1: builds monacoframe.exe on Windows (run in PowerShell).
# Close MonacoFrame first, otherwise the exe cannot be written.
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\build-windows.ps1
$ErrorActionPreference = 'Stop'           # stop at the first error
# The script does not change the folder of the shell: go and git are told where to work (-C).

# Time and commit for the version (see version.go). Without Git only the time.
$built = Get-Date -Format 'yyyy-MM-dd HH:mm'
$commit = ''
if (Get-Command git -ErrorAction SilentlyContinue) {
    $ErrorActionPreference = 'Continue'   # a message of git must not stop the script
    $commit = (git -C $PSScriptRoot rev-parse --short HEAD 2>$null)
    if ($LASTEXITCODE -ne 0) { $commit = '' }
    if ($commit -and (git -C $PSScriptRoot status --porcelain --untracked-files=no 2>$null)) {
        $commit = "$commit+"
    }
    $ErrorActionPreference = 'Stop'
}

$ldflags = "-w -s -H windowsgui -X 'main.built=$built' -X 'main.commit=$commit'"
go build -C $PSScriptRoot -tags production -trimpath -ldflags $ldflags
if ($LASTEXITCODE -ne 0) {
    Write-Error "go build failed (exit code $LASTEXITCODE)"
}
Write-Host "Done: monacoframe.exe"
