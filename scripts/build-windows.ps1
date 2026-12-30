# build-windows.ps1: builds monacoframe.exe (in the project folder, above scripts/) on Windows (run in PowerShell).
# Close MonacoFrame first, otherwise the exe cannot be written.
#
# If PowerShell refuses to run the script (execution policy), start it like this:
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1
$ErrorActionPreference = 'Stop'           # stop at the first error
# The script does not change the folder of the shell: go and git are told where to work (-C): the project folder,
# which is the one above scripts/.
$root = Split-Path -Parent $PSScriptRoot

# Time and commit for the version (see cmd/monacoframe/version.go). Without Git only the time.
$built = Get-Date -Format 'yyyy-MM-dd HH:mm'
$commit = ''
if (Get-Command git -ErrorAction SilentlyContinue) {
    $ErrorActionPreference = 'Continue'   # a message of git must not stop the script
    $commit = (git -C $root rev-parse --short HEAD 2>$null)
    if ($LASTEXITCODE -ne 0) { $commit = '' }
    if ($commit -and (git -C $root status --porcelain --untracked-files=no 2>$null)) {
        $commit = "$commit+"
    }
    $ErrorActionPreference = 'Stop'
}

$ldflags = "-w -s -H windowsgui -X 'main.built=$built' -X 'main.commit=$commit'"
go build -C $root -tags production -trimpath -ldflags $ldflags -o monacoframe.exe ./cmd/monacoframe
if ($LASTEXITCODE -ne 0) {
    Write-Error "go build failed (exit code $LASTEXITCODE)"
}
Write-Host "Done: monacoframe.exe"
