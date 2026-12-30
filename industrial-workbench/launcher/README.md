# 数智江海·工业工作台 · 启动器

零第三方依赖的 Node.js 启动器（Node ≥ 22），用于一键启动/停止/查看数智江海·工业工作台。自动处理依赖检查、前端构建、端口占用检测、后台进程托管、健康检查与打开浏览器。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `workbench-launcher.mjs` | 启动器主程序（Node.js，全部命令实现） |
| `workbench-launcher.sh` | Linux / macOS 包装脚本（自动定位 node，可执行） |
| `workbench-launcher.bat` | Windows 包装脚本 |
| `icon.svg` | 应用图标（桌面入口使用） |

运行时状态保存在 `industrial-workbench/.launcher/`：`state.json`（PID/端口/模式）、`server.log`、`web.log`（已被 `.gitignore` 忽略）。

## 快速使用

```bash
cd industrial-workbench

./launcher/workbench-launcher.sh start            # 一键启动（需要时自动构建前端 + 单口生产模式 8787 + 打开浏览器）
./launcher/workbench-launcher.sh status           # 运行状态
./launcher/workbench-launcher.sh stop             # 停止
./launcher/workbench-launcher.sh restart          # 重启
./launcher/workbench-launcher.sh open             # 打开浏览器
./launcher/workbench-launcher.sh logs -f          # 跟踪日志（Ctrl+C 退出）
./launcher/workbench-launcher.sh reset            # 重置演示数据（-y 跳过确认）
./launcher/workbench-launcher.sh start --dev      # 开发模式（Vite 5173 热更新 + 后端 8787）
./launcher/workbench-launcher.sh install-desktop  # 安装 Linux 桌面 / 应用菜单入口
./launcher/workbench-launcher.sh uninstall-desktop
```

Windows 使用 `launcher\workbench-launcher.bat start`；也可以使用 npm scripts：`npm run launch`、`npm run launch:dev`、`npm run launch:status`、`npm run launch:stop`、`npm run launch:restart`。

## 命令

| 命令 | 行为 |
| --- | --- |
| `start` | 检查 Node 版本 → 检查状态/端口 → 必要时安装依赖 → 需要时构建 `web/dist` → 后台启动服务 → 轮询 `/api/health` → 打开浏览器 |
| `stop` | 读取 `.launcher/state.json`，向进程组发 SIGTERM（4 秒未退再 SIGKILL），清理状态 |
| `restart` | `stop` 后 `start` |
| `status` | 显示模式、地址、PID、运行时长、健康检查、日志位置；能识别非启动器托管的运行实例 |
| `open` | 在浏览器打开当前运行实例 |
| `logs` | 输出后端日志末尾（`-n` 指定行数，`-f` 持续跟踪） |
| `reset` | 运行中调用 `POST /api/dev/reset` 重置种子数据；未运行时确认后删除 `server/data/workbench.db*` |
| `install-desktop` | 写入 `~/.local/share/applications/industrial-ai-workbench.desktop` 与已有桌面目录，Exec 指向 `workbench-launcher.sh start` |
| `uninstall-desktop` | 移除上述桌面入口 |

## 选项

| 选项 | 说明 |
| --- | --- |
| `-p, --port <端口>` | 后端端口，默认 `8787`（也可用环境变量 `WB_PORT`） |
| `--web-port <端口>` | 开发模式 Vite 端口，默认 `5173` |
| `--dev` | 开发模式：后端 + `npm run dev`（Vite 热更新）；`WB_API_TARGET` 自动指向后端端口 |
| `--no-browser` | 不自动打开浏览器（远程/无头环境使用） |
| `--no-build` | 跳过前端构建（要求 `web/dist` 已存在） |
| `--force-build` | 强制重新构建前端 |
| `-n, --lines <行数>` | `logs` 显示行数，默认 80 |
| `-f, --follow` | `logs` 持续跟踪 |
| `-y, --yes` | `reset` 跳过确认 |
| `-h, --help` | 帮助 |

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `WB_PORT` | 同 `--port` |
| `WB_NODE` | 指定 node 可执行文件路径（`workbench-launcher.sh` 使用） |
| `WB_NO_BROWSER=1` | 同 `--no-browser` |
| `WB_API_TARGET` | 开发模式下 Vite `/api` 代理目标（启动器自动设置为当前后端地址） |

## 设计说明

- **生产模式（默认）单口**：`web/dist` 由后端 Express 托管，`/api` 同源，只需一个进程一个端口（8787）。
- **防重复启动**：先看 `.launcher/state.json` 对应进程与健康检查；再探测目标端口上是否已有数智江海·工业工作台（`/api/health` 返回 `service=industrial-workbench-server`）；都没有才启动。端口被其他程序占用会给出明确提示并退出（退出码 1）。
- **构建判定**：`web/dist/index.html` 缺失或 `web/src`、`index.html`、`package.json`、`vite.config.ts`、`tsconfig.json` 更新时间晚于 dist 时自动执行 `npm --prefix web run build`。
- **依赖自动补齐**：`server/node_modules` 缺失或需要构建而 `web/node_modules` 缺失时，自动执行 `npm install --no-audit --no-fund`（首次需要网络）。
- **桌面入口**：桌面环境下双击“数智江海·工业工作台”图标即可启动并打开浏览器；启动失败时可执行 `logs` 查看日志。
- **安全提示**：演示环境为便于体验采用“选择岗位身份”免密登录，后端监听 `0.0.0.0`。请仅在可信内网/本机使用并配合防火墙限制访问；正式部署请接入企业统一身份认证。
