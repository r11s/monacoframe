# test-and-build.ps1: runs the tests, and builds monacoframe.exe only if all of them pass (PowerShell on Windows).
# Close MonacoFrame first, otherwise the exe cannot be written.
#
#   .\scripts\test-and-build.ps1              tests, then build
#   .\scripts\test-and-build.ps1 -TestsOnly   tests only
#   .\scripts\test-and-build.ps1 -SkipTests   build only (the same as .\scripts\build-windows.ps1)
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\scripts\test-and-build.ps1
param(
    [switch]$TestsOnly,
    [switch]$SkipTests
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot   # the project folder, above scripts/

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
        Step 'Tests of the interface (npm test)' { npm --prefix $root test }
        Step 'Rules of the code (node tools/check-rules.mjs)' { node (Join-Path $root 'tools/check-rules.mjs') }
        Step 'Syntax of the files (node tools/check-syntax.mjs)' { node (Join-Path $root 'tools/check-syntax.mjs') }
    } else {
        Write-Host "Node.js not found: the tests of the interface are skipped." -ForegroundColor Yellow
    }
    Step 'go vet' { go -C $root vet ./... }
    Step 'go test' { go -C $root test -count=1 ./... }
    Write-Host ""
    Write-Host "All tests passed." -ForegroundColor Green
}

if (-not $TestsOnly) {
    Step 'Build' { & "$PSScriptRoot\build-windows.ps1" }
}
