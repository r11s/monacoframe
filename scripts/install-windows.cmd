@echo off
rem install-windows.cmd: starts install-windows.ps1 with a double click.
rem A .ps1 file opens in an editor when you double-click it; this file starts PowerShell for it.
rem -ExecutionPolicy Bypass is for this one start only; it changes no setting of the system.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-windows.ps1"
echo.
pause
