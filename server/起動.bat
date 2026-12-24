@echo off
rem ============================================================
rem   Shahon-kobo 5  -  start
rem   Put this file next to shahon_server.py
rem ============================================================
cd /d "%~dp0"
if not exist "shahon_server.py" goto nofile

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

:nofile
echo.
echo   shahon_server.py was not found next to this file.
echo.
echo   Extract the whole zip first [ Subete Tenkai ], then open this file again.
echo.
pause
exit /b 1

:usepy
py -3 shahon_server.py %*
goto done

:usepython
python shahon_server.py %*

:done
if errorlevel 1 pause
