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
    # The order is the one of the task "Check everything": the quick checks first, the slow tests last.
    # The checks and the tests of the interface need Node.js.
    $haveNode = [bool](Get-Command node -ErrorAction SilentlyContinue)
    if ($haveNode) {
        Step 'Tests of the checker of the rules (node tools/test-rules.mjs)' { node (Join-Path $root 'tools/test-rules.mjs') }
        Step 'Rules of the code (node tools/check-rules.mjs)' { node (Join-Path $root 'tools/check-rules.mjs') }
        Step 'Syntax of the files (node tools/check-syntax.mjs)' { node (Join-Path $root 'tools/check-syntax.mjs') }
        Step 'Go formatting (node tools/check-gofmt.mjs)' { node (Join-Path $root 'tools/check-gofmt.mjs') }
    } else {
        Write-Host "Node.js not found: the checks and the tests of the interface are skipped." -ForegroundColor Yellow
    }
    Step 'go vet' { go -C $root vet ./... }
    if ($haveNode) {
        Step 'Tests of the interface (npm test)' { npm --prefix $root test }
    }
    Step 'go test' { go -C $root test -count=1 ./... }
    Write-Host ""
    Write-Host "All tests passed." -ForegroundColor Green
}

if (-not $TestsOnly) {
    Step 'Build' { & "$PSScriptRoot\build-windows.ps1" }
}
