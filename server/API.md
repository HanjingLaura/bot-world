# 本机任务接口

需要 Node.js 22。先运行 `npm run build`，再运行 `npm start`，打开 `http://127.0.0.1:4317/`。开发时可另启 `npm run dev`，让 Vite 转发同源的 `/api` 请求。

```powershell
npm start -- --workspace "D:\projects\my-app" --port 4317
```

默认工作目录为启动时的当前目录。也可设置 `BOT_WORLD_WORKSPACE` 和 `PORT`。每个工作目录的任务记录独立存放。只在信任的目录执行任务，派发会消耗所选 CLI 对应账户的额度。页面里的可用状态表示已找到命令，登录与额度由 CLI 在执行时检查。

## 已支持的命令

| Agent | 命令 | 普通任务 | 允许编辑时 |
| --- | --- | --- | --- |
| Codex | `codex exec` | 只读沙箱 | 工作目录可写 |
| Claude Code | `claude -p` | 计划模式，仅提供读取、搜索工具 | 允许读取、编辑和写入文件 |
| Antigravity | `agy -p` | 沙箱、计划模式 | 沙箱、接受编辑 |
| Grok Build | `grok -p` | 计划模式，仅提供读取、搜索工具 | 允许编辑工作目录内的文件 |
| OpenCode | `opencode run` | `plan` | `build` |
| Pi | `pi -p` | 仅提供读取、搜索工具 | 暂不支持 |
| Grok Bot | 自行授权的 Ani 中继 | 发送远程消息 | 暂不支持 |

OpenCode 和 Pi 仅在发现命令时显示。Windows 也会检查 Ani 的托管运行时。页面的 `access` 标识权限来源。`cli` 使用命令本身的权限控制，`custom` 由本机配置决定，`remote` 发送给远程 Bot。各 CLI 的计划模式、沙箱、插件与可读文件范围各有不同。服务只固定启动目录和参数，使用前请核对 CLI 自身设置。

## 前端调用

- `GET /api/state` 返回下列 JSON，任务按最新在前排列。时间戳为 Unix 毫秒。任务执行中可每 1–3 秒刷新。携带上次响应的 ETag 作为 `If-None-Match`，数据未更新时返回 304。
- `GET /api/state?summary=1` 只包含任务摘要，省略完整回复和错误，提示词预览限 128 字符。加上 `&detail=<任务 ID>` 可同时返回指定任务的全文。
- `POST /api/tasks` 传 `{agentId, prompt, directory?: string, mode?: "read" | "edit"}`，立即返回新任务。默认为 `read`，同一 Agent 只同时执行一项任务。提示词最多 16,000 个字符。可传本机已有项目的绝对目录，独立指定该次运行的工作目录。历史和用量仍归当前服务启动时的工作目录。
- `POST /api/tasks/:id/cancel` 传 `{}`，返回取消后的任务。已经写入磁盘的文件会保留。
- `GET /api/tasks/:id` 返回指定任务。
- `GET /api/dirs?path=<目录>` 浏览本机子目录，返回 `{current, parent, entries, roots}`，省略 `path` 时默认当前工作目录。跳过隐藏目录与 `node_modules`，最多返回 60 个子目录。
- `POST /api/agents/refresh` 传 `{}`，重新扫描本机已安装的 Agent 命令与 `agents.json`（不影响正在执行的任务），返回 `{agents, relay}`。
- `POST /api/monitor` 传 `{enabled: true}` 或 `{enabled: false}`，返回更新后的 `monitor`。
- `POST /api/grokbot` 传 `{id: "已授权的 Bot UUID"}` 或 `{id: null}`，保存或解除当前工作区的绑定。只接受 Bot ID，不运行中继。返回更新后的 `relay`。
- 所有 POST 请求需发送 `Content-Type: application/json` 和 `X-Bot-Key: <state.key>`。服务重启时 key 更换。错误格式为 `{error: string}`，异常请求返回非 2xx。

```ts
interface State {
  key: string
  workspace: string
  relay?: { path: string, bun: string, suffix: string }
  agents: Array<{
    id: string
    name: string
    available: boolean
    status: 'ready' | 'busy' | 'missing'
    hint: string
    canEdit: boolean
    access: 'cli' | 'custom' | 'remote'
  }>
  tasks: Array<{
    id: string
    agentId: string
    directory?: string
    summary?: boolean
    prompt: string
    mode: 'read' | 'edit'
    status: 'running' | 'completed' | 'failed' | 'cancelled'
    createdAt: number
    endedAt: number | null
    output: string
    error: string
    activity: string
    steps?: Array<{at: number, text: string}>
    usage: {input: number, output: number, cached: number, total: number}
  }>
  totalTokens: number
  monitor: {
    enabled: boolean
    since: number | null
    totalTokens: number
    sources: Array<{
      agentId: 'codex' | 'claude'
      available: boolean
      totalTokens: number
      lastActivity: number | null
      recentSessions: number
    }>
  }
}
```

## 用量与隐私

`totalTokens` 包含已结束任务中经 CLI 确认的用量和本机监听累计用量。缓存读取已包含在输入中，请勿再加。无用量数据时记 0。结果与任务提示词以明文保存在用户主目录下的 `.bot-world/workspaces`。各 CLI 按其本身的账号、配置及权限联系模型服务。服务只监听本机 IPv4 地址。页面使用每次启动随机生成的 key，限制其他网站提交任务。本机其他程序仍可访问该服务。

最多同时执行 4 项任务，每项限时 30 分钟。每个工作目录保留最近 100 项任务，各保留回复末尾的 65,536 个字符。较早任务的总用量继续保留。服务关闭时会停止仍在运行的本机任务，意外中断后不会自动重试。

本机监听默认关闭。启用后，统计本机 Codex 和 Claude Code 会话文件中新增的用量记录，范围覆盖该用户的不同项目。`recentSessions` 为最近 15 分钟内有活动的会话数，不能据此认定进程正在运行。外部会话内容不会返回浏览器或存入任务记录。通过小镇启动的 Codex、Claude Code 分别使用 `--ephemeral`、`--no-session-persistence`，避免重复入账。关闭后保留已经确认的累计值。

默认监听 `~/.codex/sessions`、`~/.claude/projects` 中的 JSONL 文件，可用 `CODEX_HOME` 和 `CLAUDE_CONFIG_DIR` 调整。监听设置在重启后保留。离线期间的用量不补记。没有写入会话文件的命令、无法识别的记录或单次追加过大的日志可能漏计。请以各服务账单为准。

## 添加本机 CLI

将下例保存到用户主目录的 `.bot-world/agents.json`，再重启服务。也可通过 `BOT_WORLD_HOME` 指定保存配置与记录的目录。仅添加自己信任的可执行程序。

```json
[
  {
    "id": "local-agent",
    "name": "本地助手",
    "command": "D:\\bin\\assistant.exe",
    "args": ["--print", "--read-only"],
    "editArgs": ["--print", "--workspace-write"],
    "format": "text"
  }
]
```

程序须从标准输入接收完整提示词，输出到标准输出，完成后退出。命令为绝对路径或 PATH 中的命令名。参数为固定字符串数组。服务直接启动程序，不在 shell 中拼接命令。Windows 下可指定原生可执行文件或 JS 入口文件，禁止直接配置批处理脚本。可选 `editArgs` 是允许编辑时的完整参数列表，缺省时只允许普通调用。自定义 CLI 的权限由配置者控制。输出格式可用 `text`、`codex`、`claude` 或 `jsonl`。自定义 JSONL 可逐行发送 `{"type":"delta","text":"..."}`、`{"type":"result","result":"完整回复","usage":{"input_tokens":12,"output_tokens":6}}`。

## 通过 Ani 连接 Grok Bot

Grok Bot 使用 Ani 的实验性中继，需要已授权的远程 Bot。服务在相邻的 `Ani-2.0` 目录中查找中继，也可用环境变量 `BOT_WORLD_ANI_DIR` 指定可信的 Ani 项目根目录。检测到中继和 Bun 后，进入「接入 Agent → Grok Bot → 绑定 ID」。核对中继路径，展开「在哪里找 Bot ID」可查看本机 PowerShell 命令。保存 ID 后点「邀请」，派发时才启动中继。更换中继或 Bun 路径后需重新绑定。

请先按 Ani 的 `docs/grok-bot-bridge.md` 准备中继，在 Ani 目录中完成登录并取得自己的 Bot ID。

```powershell
bun scripts/grok-bot-bridge/cli.ts login
bun scripts/grok-bot-bridge/cli.ts bots
```

也可以手动在 `agents.json` 数组中加入下列对象，替换为实际的中继路径和 Bot ID。相同 ID 会覆盖内置配置，并关闭页面绑定入口。不要在此文件保存登录令牌。

```json
{
  "id": "grokbot",
  "name": "Grok Bot",
  "command": "bun",
  "args": ["D:/projects/Ani-2.0/scripts/grok-bot-bridge/relay-turn.ts", "00000000-0000-0000-0000-000000000000"],
  "format": "grokbot"
}
```

`grokbot` 模式通过标准输入和输出传递 JSON 字符串。中继自行管理授权。消息进入指定远程 Bot 的会话，取消只会停止本机等待，远端可能继续执行。中继仅返回文本，未提供用量时不发放代币。
