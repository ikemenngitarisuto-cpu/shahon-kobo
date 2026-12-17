@echo off
rem ============================================================
rem   Scriptorium / grimoire writer  -  launcher
rem   Put this file next to grimoire_launcher.py
rem ============================================================
cd /d "%~dp0"

py -3 --version >nul 2>&1
if %errorlevel% equ 0 goto usepy

python --version >nul 2>&1
if %errorlevel% equ 0 goto usepython

echo.
echo   Python 3 was not found on this machine.
echo.
echo   Install it from  https://www.python.org/downloads/
echo   and tick "Add python.exe to PATH" during setup.
echo.
pause
exit /b 1

:usepy
py -3 grimoire_launcher.py %*
goto done

:usepython
python grimoire_launcher.py %*

:done
if errorlevel 1 pause
