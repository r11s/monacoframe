# test-and-build.ps1: runs the tests, and builds monacoframe.exe only if all of them pass (PowerShell on Windows).
# Close MonacoFrame first, otherwise the exe cannot be written.
#
#   .\test-and-build.ps1              tests, then build
#   .\test-and-build.ps1 -TestsOnly   tests only
#   .\test-and-build.ps1 -SkipTests   build only (the same as .\build-windows.ps1)
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\test-and-build.ps1
param(
    [switch]$TestsOnly,
    [switch]$SkipTests
)
$ErrorActionPreference = 'Stop'

# Runs a command and stops the script if it fails.
function Step($title, [scriptblock]$command) {
    Write-Host ""
    Write-Host "== $title" -ForegroundColor Cyan
    & $command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED: $title (exit code $LASTEXITCODE)" -ForegroundColor Red
        exit 1
    }
}

if (-not $SkipTests) {
    # The tests of the interface (fuzzy search, logic, Vim coloring) need Node.js.
    if (Get-Command node -ErrorAction SilentlyContinue) {
        Step 'Tests of the interface (npm test)' { npm --prefix $PSScriptRoot test }
    } else {
        Write-Host "Node.js not found: the tests of the interface are skipped." -ForegroundColor Yellow
    }
    Step 'go vet' { go -C $PSScriptRoot vet ./... }
    Step 'go test' { go -C $PSScriptRoot test -count=1 ./... }
    Write-Host ""
    Write-Host "All tests passed." -ForegroundColor Green
}

if (-not $TestsOnly) {
    Step 'Build' { & "$PSScriptRoot\build-windows.ps1" }
}
