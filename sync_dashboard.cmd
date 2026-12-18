@echo off
setlocal
python -X utf8 -B "%~dp0sync_dashboard.py" --push %*
exit /b %ERRORLEVEL%
