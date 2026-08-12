@echo off
setlocal
title PDF Combiner

rem Double-click this file to open PDF Combiner on Windows.
rem It finds Python, makes sure the two small libraries are installed,
rem then opens the app.

cd /d "%~dp0"

set "PY="
where py >nul 2>&1 && set "PY=py -3"
if not defined PY (
  where python >nul 2>&1 && set "PY=python"
)

if not defined PY (
  echo.
  echo Python is not installed on this PC.
  echo.
  echo Install it from https://www.python.org/downloads/windows/
  echo IMPORTANT: tick "Add python.exe to PATH" on the first screen of the installer.
  echo.
  pause
  exit /b 1
)

echo Checking libraries, one moment...
%PY% -m pip install --quiet --disable-pip-version-check pypdf pywin32 >nul 2>&1

rem pythonw runs the app without leaving a black console window behind.
set "PYW=pythonw"
where pythonw >nul 2>&1 || set "PYW=%PY%"

if "%PYW%"=="pythonw" (
  start "" pythonw "%~dp0pdf_combiner.py"
) else (
  %PY% "%~dp0pdf_combiner.py"
)

exit /b 0
