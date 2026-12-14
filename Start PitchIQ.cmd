@echo off
setlocal
cd /d "%~dp0"
title PitchIQ - Local football analytics
if exist "runtime\python.exe" (
    "runtime\python.exe" -B run.py %*
    goto :done
)
py -3 -c "import sys;sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 (
    py -3 run.py %*
    goto :done
)
python -c "import sys;sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 (
    python run.py %*
    goto :done
)
echo Install Python 3.10 or newer from https://www.python.org/downloads/windows/
echo Then double-click Start PitchIQ again.
pause
exit /b 1
:done
if errorlevel 1 pause
