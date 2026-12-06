# 服务器部署与替换步骤

目标机器：阿里云 Windows Server（公网 IP `8.136.158.235`），代码目录 `C:\kanshan\kanshan-app`，服务监听 `127.0.0.1:4173`，公网入口是 Cloudflare 隧道 `https://kanshan.rgsga.xyz`。

## 0. 现在的服务器状态（已确认过）

| 项目 | 状态 |
|---|---|
| Node | 已装 v22.12.0，`node -v` 可用 |
| cloudflared | 已装成 Windows 服务（`Get-Service cloudflared` = Running，开机自启） |
| 隧道路由 | `kanshan.rgsga.xyz → http://localhost:4173` |
| 旧代码 | 已删除（所以现在访问是 502：隧道通，后端没起） |
| 待做 | 上传本包 → 起 Node → 502 变 200 → 配知乎回调 |

## 1. 上传并解压

把 `kanshan-chuhai-20261207.zip` 复制到服务器（RDP 直接拖拽即可），假设放在 `C:\kanshan\`。

```powershell
# 用 tar 解压（Windows 10/2019 自带，能正确处理中文文件名；7-Zip 也可以）
cd C:\kanshan
tar -xf kanshan-chuhai-20261207.zip
```

解压后得到 `C:\kanshan\kanshan-chuhai-20261207\kanshan-app\`。

## 2. 停旧服务 + 备份旧 .env（如果旧目录还在）

```powershell
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
if (Test-Path C:\kanshan\kanshan-app) {
  if (Test-Path C:\kanshan\kanshan-app\.env) { Copy-Item C:\kanshan\kanshan-app\.env C:\kanshan\.env.bak -Force }
  Rename-Item C:\kanshan\kanshan-app "kanshan-app.old-$(Get-Date -Format yyyyMMdd-HHmm)"
}
```

> 旧目录不存在就跳过。新包内已带按线上环境配好的 `.env`，正常**不需要**把旧 `.env` 拷回来；只有你之后自己改过密钥才用得上 `.env.bak`。

## 3. 放到固定路径并启动

```powershell
Move-Item C:\kanshan\kanshan-chuhai-20261207\kanshan-app C:\kanshan\kanshan-app
cd C:\kanshan\kanshan-app
node --experimental-sqlite server/index.js
```

> 服务器上的 Node 是 22.12.0，`node:sqlite` 在 22.13 之前必须带 `--experimental-sqlite`，否则日报页会报「No such built-in module: node:sqlite」并回退样本数据。`start.bat` / `start-daemon.bat` 已经带上了这个参数。

看到下面这段就说明起来了：

```
看山 · 出海问答 v1.0.0
卖家端      http://localhost:4173/
工作台      http://localhost:4173/workbench.html
AI 编排     已启用（deepseek-chat）
知乎接口    即時檢索
```

保持这个窗口开着，或者用第 5 步装成开机自启（推荐）。

## 4. 两级验证

```powershell
# 服务器本机
Invoke-RestMethod http://127.0.0.1:4173/api/health | ConvertTo-Json -Depth 3

# 公网（返回 {"data":{"status":"ok"...}} 即通）
Invoke-RestMethod https://kanshan.rgsga.xyz/api/health | ConvertTo-Json -Depth 3
```

公网还返回 502 的话，按顺序查：
1. `netstat -ano | findstr ":4173"` 有没有 `LISTENING`；
2. `Get-Service cloudflared` 是否 Running；
3. `Get-Content C:\kanshan\app.log -Tail 30` 看 Node 报错。

## 5. 装开机自启（服务器重启也不掉线）

```powershell
powershell -ExecutionPolicy Bypass -File C:\kanshan\kanshan-chuhai-20261207\install-autostart.ps1
```

脚本会注册计划任务 `KanshanApp`（开机启动、SYSTEM 身份、失败自动重试 3 次），并立刻拉起服务再自检一次。

常用命令：

```powershell
Get-ScheduledTask -TaskName KanshanApp | Get-ScheduledTaskInfo
Stop-ScheduledTask -TaskName KanshanApp      # 停
Start-ScheduledTask -TaskName KanshanApp     # 起
Get-Content C:\kanshan\app.log -Tail 50      # 看日志
```

## 6. 知乎 OAuth 回调（最后一步）

`.env` 里已经写好：

```
ZHIHU_OAUTH_REDIRECT_URI=https://kanshan.rgsga.xyz/api/zhihu/oauth/callback
ZHIHU_OAUTH_APP_ID=1302
ZHIHU_OAUTH_APP_KEY=（已填）
```

需要去知乎开放平台（应用 1302）把**回调地址**登记成上面那条 https 地址。登记完在页面上点「知乎登录」，能走完授权并回到站内就通了。

> 知乎只接受 https 回调，所以必须走 `kanshan.rgsga.xyz` 这个域名，不能用 IP。

## 7. 关于 HOST

`.env` 里 `HOST=127.0.0.1`：只给本机隧道回源用，外网无法直接访问 4173，更安全。
如果你还想保留「IP:4173 直连」的备用入口，把 `HOST` 改成 `0.0.0.0` 并重启服务——但注意本项目**没有登录鉴权**，暴露到公网要自己权衡。

## 8. 更新代码的标准动作（以后再传新包时照做）

1. 停服务：`Stop-ScheduledTask -TaskName KanshanApp`（或 `Get-Process node | Stop-Process -Force`）
2. 备份 `.env` 与 `data\runtime.json`
3. 旧目录改名留档
4. 解压新包到 `C:\kanshan\kanshan-app`
5. 如新包 `.env` 缺项，从备份补
6. `Start-ScheduledTask -TaskName KanshanApp`
7. `Invoke-RestMethod https://kanshan.rgsga.xyz/api/health`
