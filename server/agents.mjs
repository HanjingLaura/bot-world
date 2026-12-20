import { accessSync, constants, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, extname, isAbsolute, join, resolve } from 'node:path'

const windows = process.platform === 'win32'
const suffix = windows ? '.exe' : ''

function executable(file) {
  try {
    if (!statSync(file).isFile()) return null
    if (/\.[cm]?js$/i.test(file)) return { file: process.execPath, prefix: [file] }
    if (windows && extname(file).toLowerCase() !== '.exe') return null
    accessSync(file, constants.X_OK)
    return { file, prefix: [] }
  } catch {
    return null
  }
}

// Resolve the installed entry points directly. Passing text to cmd.exe would
// turn user prompts into shell syntax on Windows.
const npmEntries = {
  codex: ['@openai/codex/bin/codex.js'],
  claude: ['@anthropic-ai/claude-code/bin/claude.exe', '@anthropic-ai/claude-code/cli.js'],
}

function aniRuntime(command, env) {
  if (!windows || !env.APPDATA) return null
  const name = command === 'agy' ? 'antigravity' : command
  const root = join(env.APPDATA, 'Ani', 'provider-runtimes', name, process.platform + '-' + process.arch)
  try {
    const versions = readdirSync(root)
      .filter((v) => /^\d+(\.\d+)+$/.test(v))
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    for (const version of versions) {
      const path = executable(join(root, version, 'bin', name + '.exe'))
      if (path) return path
    }
  } catch {
    // A managed Ani installation is optional.
  }
  return null
}

export function findExecutable(command, env = process.env) {
  if (isAbsolute(command)) return executable(command)
  if (!/^[a-z0-9_][a-z0-9._-]*$/i.test(command)) return null
  const directories = (env.PATH ?? env.Path ?? '')
    .split(delimiter)
    .map((dir) => dir.replace(/^"|"$/g, ''))
    .filter((dir) => isAbsolute(dir) && resolve(dir) !== process.cwd())
  directories.push(join(homedir(), '.local', 'bin'), join(homedir(), '.' + command, 'bin'))
  if (windows && env.LOCALAPPDATA) {
    directories.push(
      join(env.LOCALAPPDATA, command, 'bin'),
      join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'),
    )
  }
  for (const dir of new Set(directories)) {
    const filename = windows && !extname(command) ? command + suffix : command
    const direct = executable(join(dir, filename))
    if (direct) return direct
    if (windows && Object.hasOwn(npmEntries, command)) {
      for (const relative of npmEntries[command]) {
        const target = executable(join(dir, 'node_modules', relative))
        if (target) return target
      }
    }
  }
  return aniRuntime(command, env)
}

const codex = ['exec', '--json', '--skip-git-repo-check', '--ephemeral', '--sandbox']
const claude = [
  '-p',
  '--output-format',
  'stream-json',
  '--verbose',
  '--include-partial-messages',
  '--no-session-persistence',
  '--disable-slash-commands',
  '--strict-mcp-config',
]
const agy = ['-p', '--output-format', 'stream-json', '--sandbox', '--disable-slash-commands', '--mode']
const grok = ['-p', '--no-auto-update', '--output-format', 'stream-json', '--deny', 'MCPTool(*)']
const pi = ['-p', '--mode', 'json', '--no-session', '--no-extensions', '--no-mcp', '--no-approve', '--tools']
const opencode = ['run', '--standalone', '--format', 'json', '--agent']

const builtins = [
  {
    id: 'codex',
    name: 'Codex',
    command: 'codex',
    format: 'codex',
    args: [...codex, 'read-only', '-'],
    editArgs: [...codex, 'workspace-write', '-'],
    missing: '安装 Codex CLI，运行 codex login 后重启服务',
  },
  {
    id: 'claude',
    name: 'Claude Code',
    command: 'claude',
    format: 'claude',
    args: [...claude, '--permission-mode', 'plan', '--tools', 'Read,Glob,Grep'],
    editArgs: [...claude, '--permission-mode', 'acceptEdits', '--tools', 'Read,Glob,Grep,Edit,Write'],
    missing: '安装 Claude Code，登录后重启服务',
  },
  {
    id: 'agy',
    name: 'Antigravity',
    command: 'agy',
    format: 'claude',
    args: [...agy, 'plan'],
    editArgs: [...agy, 'accept-edits'],
    missing: '安装并登录 Antigravity CLI（agy），再重启服务',
  },
  {
    id: 'grok',
    name: 'Grok Build',
    command: 'grok',
    format: 'claude',
    args: [...grok, '--permission-mode', 'plan', '--tools', 'read_file,grep,list_dir'],
    editArgs: [
      ...grok,
      '--permission-mode',
      'default',
      '--tools',
      'read_file,grep,list_dir,write,search_replace',
      '--allow',
      'Edit(./**)',
      '--allow',
      'Write(./**)',
    ],
    missing: '安装并登录 Grok CLI，确认可运行 grok 后重启服务',
  },
  {
    id: 'grokbot',
    name: 'Grok Bot',
    format: 'grokbot',
    missing: '在 agents.json 中配置已授权的 Ani Grok Bot 中继',
  },
  {
    id: 'pi',
    name: 'Pi',
    command: 'pi',
    format: 'jsonl',
    optional: true,
    args: [...pi, 'read,grep,find,ls'],
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    command: 'opencode',
    format: 'jsonl',
    optional: true,
    args: [...opencode, 'plan'],
    editArgs: [...opencode, 'build'],
  },
]

function loadCustom(file) {
  let entries
  try {
    entries = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw new Error('无法读取 agents.json，请检查文件权限和 JSON 格式。')
  }
  const validArgs = (list) =>
    Array.isArray(list) && list.every((a) => typeof a === 'string' && !a.includes('\0'))
  if (!Array.isArray(entries) || entries.length > 32) throw new Error('agents.json 须为最多 32 项的数组。')
  const ids = new Set()
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !/^[a-z][a-z0-9_-]{0,39}$/.test(entry.id) ||
      Object.hasOwn(Object.prototype, entry.id) ||
      ids.has(entry.id) ||
      typeof entry.name !== 'string' ||
      !entry.name.trim() ||
      entry.name.length > 60 ||
      typeof entry.command !== 'string' ||
      !entry.command ||
      entry.command.includes('\0') ||
      !validArgs(entry.args ?? []) ||
      (entry.editArgs !== undefined && !validArgs(entry.editArgs)) ||
      (entry.format === 'grokbot' && entry.editArgs !== undefined) ||
      !['text', 'codex', 'claude', 'grokbot', 'jsonl'].includes(entry.format ?? 'text')
    ) {
      throw new Error(
        'agents.json 第 ' + (ids.size + 1) + ' 项无效，请检查 id、name、command、args、editArgs 和 format。',
      )
    }
    ids.add(entry.id)
  }
  return entries.map(({ id, name, command, args, editArgs, format }) => ({
    id,
    name,
    command,
    args: args ?? [],
    editArgs,
    format: format ?? 'text',
    custom: true,
  }))
}

export function agentRegistry(home, env = process.env) {
  const registry = new Map()
  for (const definition of [...builtins, ...loadCustom(join(home, 'agents.json'))]) {
    const target = definition.command && findExecutable(definition.command, env)
    if (definition.optional && !target) continue
    registry.set(definition.id, { ...definition, target })
  }
  return registry
}

export function publicAgents(registry, busy) {
  return Array.from(registry.values(), ({ id, name, target, missing, editArgs, custom, format }) => {
    const available = Boolean(target)
    const status = available ? (busy.has(id) ? 'busy' : 'ready') : 'missing'
    let hint = missing ?? '未找到可执行程序，请检查 agents.json 并重启服务'
    if (available) {
      if (format === 'grokbot') hint = '消息发往远程 Bot，取消本机等待不会中断远程工作'
      else if (custom) hint = '自定义命令，文件权限由本机配置决定'
      else hint = '已找到命令，派发时由 CLI 检查登录状态'
    }
    const access = format === 'grokbot' ? 'remote' : custom ? 'custom' : 'cli'
    return { id, name, available, status, hint, canEdit: Boolean(editArgs), access }
  })
}
