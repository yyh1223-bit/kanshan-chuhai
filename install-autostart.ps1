# 看山出海 · 开机自启安装脚本（Windows Server，管理员 PowerShell 运行）
# 作用：把 Node 服务注册成“开机自动启动”的计划任务，服务器重启后自动拉起。
# 前提：代码已解压到 C:\kanshan\kanshan-app，且 Node 已安装（node -v 能出版本号）。
# 注意：本文件必须以 UTF-8 with BOM 保存，否则 PowerShell 5.1 会按 GBK 解析导致中文报错。

$ErrorActionPreference = 'Stop'
$appDir = 'C:\kanshan\kanshan-app'
$bat = Join-Path $appDir 'start-daemon.bat'

if (-not (Test-Path $bat)) {
  Write-Host "找不到 $bat" -ForegroundColor Red
  Write-Host "请先把 kanshan-app 解压到 C:\kanshan\kanshan-app 再运行本脚本。" -ForegroundColor Yellow
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "这台机器上找不到 node 命令，请先安装 Node 22 LTS 并确认 node -v 可用。" -ForegroundColor Red
  exit 1
}

# 1) 停掉可能残留的手工进程
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# 2) 注册计划任务：开机启动 + SYSTEM 身份 + 失败重试
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $bat + '"')
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName 'KanshanApp' -Action $action -Trigger $trigger `
  -Principal $principal -Settings $settings -Description 'Kanshan Chuhai Node service (127.0.0.1:4173)' -Force | Out-Null

# 3) 立刻启动一次
Start-ScheduledTask -TaskName 'KanshanApp'
Start-Sleep -Seconds 4

# 4) 自检
$ok = $false
for ($i = 1; $i -le 5; $i++) {
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:4173/api/health' -TimeoutSec 8
    Write-Host ("服务已启动：" + $health.data.status + " " + $health.data.version) -ForegroundColor Green
    $ok = $true
    break
  } catch {
    Start-Sleep -Seconds 2
  }
}
if (-not $ok) {
  Write-Host "计划任务已注册，但健康检查没通。看 C:\kanshan\app.log 排查。" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "查看状态：Get-ScheduledTask -TaskName KanshanApp | Get-ScheduledTaskInfo" -ForegroundColor Cyan
Write-Host "停止服务：Stop-ScheduledTask -TaskName KanshanApp" -ForegroundColor Cyan
Write-Host "重新启动：Start-ScheduledTask -TaskName KanshanApp" -ForegroundColor Cyan
