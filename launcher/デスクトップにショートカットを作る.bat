@echo off
rem ============================================================
rem   Make a desktop shortcut (with the icon) for this launcher.
rem   Files dropped on the shortcut are opened in the window.
rem ============================================================
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=(Get-Location).Path; $ico=Get-ChildItem -LiteralPath $d -Filter *.ico | Select-Object -First 1; $bat=Get-ChildItem -LiteralPath $d -Filter *.bat | Where-Object { (Get-Content -LiteralPath $_.FullName -Raw) -match ('grimoire_' + 'launcher') } | Select-Object -First 1; $name=[IO.Path]::GetFileNameWithoutExtension($ico.Name); $lnk=Join-Path ([Environment]::GetFolderPath('Desktop')) ($name + '.lnk'); $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($lnk); $s.TargetPath=$bat.FullName; $s.WorkingDirectory=$d; $s.IconLocation=$ico.FullName; $s.WindowStyle=7; $s.Save(); Write-Host ('OK: ' + $lnk)"
echo.
pause
