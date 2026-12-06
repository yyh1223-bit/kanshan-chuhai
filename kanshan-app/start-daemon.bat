@echo off
rem Daemon launcher for the Windows scheduled task (no interactive console).
rem Logs go to C:\kanshan\app.log
cd /d "%~dp0"
rem Node 22.13 之前的版本需要 --experimental-sqlite 才允许 require('node:sqlite')
node --experimental-sqlite server\index.js >> "%~dp0..\app.log" 2>&1
