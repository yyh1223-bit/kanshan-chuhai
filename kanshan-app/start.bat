@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto :need_node
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 goto :need_node
set "HOST=127.0.0.1"
set "PORT=4173"
set "KANSHAN_OPEN_BROWSER=1"
echo 正在启动看山出海演示。请保持这个窗口打开。
echo 工作台 http://localhost:4173/workbench.html#radar
node --experimental-sqlite server/index.js
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" pause
exit /b %RESULT%

:need_node
echo 请安装 Node.js 24 LTS，再重新打开本窗口。
echo https://nodejs.org/en/download
pause
exit /b 1
