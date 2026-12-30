@echo off
chcp 65001 >nul
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js（需要 22 或更高版本），请安装 Node.js 后重试。
  pause
  exit /b 1
)
node "%~dp0workbench-launcher.mjs" %*
if errorlevel 1 pause
endlocal
