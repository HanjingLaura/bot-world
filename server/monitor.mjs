import { existsSync, watch } from 'node:fs'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import { usageOf } from './output.mjs'
import { loadJson, RequestError, saveJson } from './storage.mjs'

const RECENT = 15 * 60 * 1000
const MAX_READ = 4 * 1024 * 1024
const ids = ['codex', 'claude']

export function sessionRoots(env = process.env) {
  return {
    codex: join(env.CODEX_HOME || join(homedir(), '.codex'), 'sessions'),
    claude: join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects'),
  }
}

function recordUsage(id, record, cursor, since, now) {
  const at = Date.parse(record?.timestamp)
  if (!Number.isFinite(at) || at > now + 60_000) return 0
  const fresh = at >= since
  let delta = 0
  if (id === 'codex') {
    if (record.type !== 'event_msg') return 0
    const payload = record.payload
    if (
      !['task_started', 'task_complete', 'agent_message', 'user_message', 'token_count'].includes(
        payload?.type,
      )
    )
      return 0
    if (payload.type === 'token_count') {
      const info = payload.info
      const total = usageOf(info?.total_token_usage).total
      // Codex repeats snapshots for context and quota events. For a running
      // session first observed halfway through, credit only the latest turn.
      if (total > 0) {
        const last = usageOf(info?.last_token_usage).total
        delta = cursor.total == null ? Math.min(total, last) : Math.max(0, total - cursor.total)
        cursor.total = Math.max(cursor.total || 0, total)
      }
    }
  } else {
    if (record.type !== 'assistant' && record.type !== 'user') return 0
    const msg = record.message
    if (record.type === 'assistant' && msg?.usage) {
      const key = msg.id || record.requestId || record.uuid
      if (!key || typeof key !== 'string' || key.length > 256) return 0
      const total = usageOf(msg.usage).total
      const previous = cursor.messages.get(key) || 0
      if (total > previous) {
        delta = total - previous
        cursor.messages.set(key, total)
        if (cursor.messages.size > 512) cursor.messages.delete(cursor.messages.keys().next().value)
      }
    }
  }
  if (!fresh) return 0
  cursor.lastActivity = Math.max(cursor.lastActivity || 0, at)
  return delta
}

// Keep only offsets, message IDs and aggregate numbers in memory. Raw JSONL
// and paths are never copied to the monitor file or exposed to the client.
async function readUpdates(source, file, since) {
  const files = source.files
  const resolved = await realpath(file)
  const root = await realpath(source.root)
  const path = relative(root, resolved)
  if (isAbsolute(path) || path === '..' || path.startsWith('..' + sep) || !path.endsWith('.jsonl')) return 0
  const handle = await open(resolved, 'r')
  try {
    const { size, mtimeMs } = await handle.stat()
    if (mtimeMs < since || !size) return 0
    let cursor = files.get(resolved)
    if (!cursor || cursor.offset > size) {
      cursor = { offset: 0, messages: new Map(), lastActivity: null }
      files.set(resolved, cursor)
    }
    if (size === cursor.offset) return 0
    const start = Math.max(cursor.offset, size - MAX_READ)
    const buffer = Buffer.allocUnsafe(size - start)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start)
    const data = buffer.subarray(0, bytesRead)
    // Never advance past an unterminated line. A later change can complete it.
    const end = data.lastIndexOf(10)
    if (end < 0) return 0
    const first = start === cursor.offset ? 0 : data.indexOf(10) + 1
    let delta = 0
    const now = Date.now()
    for (const line of data.toString('utf8', first, end + 1).split('\n')) {
      if (!line.includes('"timestamp"')) continue
      if (source.agentId === 'codex' && !line.includes('"event_msg"')) continue
      if (source.agentId === 'claude' && !line.includes('"assistant"') && !line.includes('"user"')) continue
      let record
      try {
        record = JSON.parse(line)
      } catch {
        continue
      }
      delta += recordUsage(source.agentId, record, cursor, since, now)
    }
    cursor.offset = start + end + 1
    return delta
  } finally {
    await handle.close()
  }
}

async function discover(root, depth, files, since) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    const path = join(root, entry.name)
    if (entry.isDirectory() && depth > 0) await discover(path, depth - 1, files, since)
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      const info = await stat(path).catch(() => null)
      if (info && info.mtimeMs >= since) files.add(path)
    }
  }
}

export class SessionMonitor {
  enabled = false
  since = null
  watchers = []
  timer = null
  debounce = null
  pending = Promise.resolve()

  constructor({ root, roots = sessionRoots() }) {
    this.file = join(root, 'monitor.json')
    const saved = loadJson(this.file, {})
    this.sources = ids.map((agentId) => ({
      agentId,
      root: roots[agentId],
      files: new Map(),
      changed: new Set(),
      totalTokens: saved[agentId] || 0,
      available: existsSync(roots[agentId]),
    }))
    // A previously enabled service resumes from the new process start.
    // No replay or attribution of activity while the bridge was offline.
    if (saved.enabled) this.start()
  }

  snapshot() {
    const threshold = Date.now() - RECENT
    const sources = this.sources.map(({ agentId, available, totalTokens, files }) => {
      let recentSessions = 0
      let lastActivity = null
      for (const cursor of files.values()) {
        if (cursor.lastActivity > threshold) recentSessions++
        if (cursor.lastActivity && cursor.lastActivity > (lastActivity || 0))
          lastActivity = cursor.lastActivity
      }
      return { agentId, available, totalTokens, recentSessions, lastActivity }
    })
    return {
      enabled: this.enabled,
      since: this.since,
      sources,
      totalTokens: sources.reduce((sum, s) => sum + s.totalTokens, 0),
    }
  }

  persist() {
    const saved = { enabled: this.enabled }
    for (const source of this.sources) saved[source.agentId] = source.totalTokens
    saveJson(this.file, saved)
  }

  async toggle(enabled) {
    if (typeof enabled !== 'boolean') throw new RequestError(400, '请指定是否开启本机监听')
    if (enabled !== this.enabled) {
      if (enabled) this.start()
      else this.close()
      this.persist()
    }
    return this.snapshot()
  }

  start() {
    this.enabled = true
    this.since = Date.now()
    for (const source of this.sources) {
      try {
        const watcher = watch(source.root, { recursive: true, persistent: false }, (_, name) => {
          if (!this.enabled || !name?.endsWith('.jsonl')) return
          source.changed.add(join(source.root, name))
          if (!this.debounce) {
            this.debounce = setTimeout(() => {
              this.debounce = null
              this.scan(false)
            }, 400).unref()
          }
        })
        watcher.on('error', () => watcher.close())
        this.watchers.push(watcher)
      } catch {
        // A provider can create its directory after the service starts.
        // Polling also reconciles missed native filesystem notifications.
      }
    }
    this.timer = setInterval(() => this.scan(true), 60_000).unref()
  }

  scan(full = true) {
    if (!this.enabled) return Promise.resolve()
    const since = this.since
    this.pending = this.pending
      .then(async () => {
        let changed = false
        for (const source of this.sources) {
          if (this.since !== since) return
          source.available = existsSync(source.root)
          if (!source.available) continue
          const queue = source.changed
          source.changed = new Set()
          if (full) await discover(source.root, source.agentId === 'codex' ? 3 : 1, queue, since)
          for (const file of queue) {
            if (this.since !== since) return
            const delta = await readUpdates(source, file, since).catch(() => 0)
            if (this.since !== since) return
            if (delta) {
              source.totalTokens += delta
              changed = true
            }
          }
        }
        if (changed) this.persist()
      })
      .catch(() => console.error('本机用量更新失败，请检查记录目录权限。'))
    return this.pending
  }

  close() {
    this.enabled = false
    this.since = null
    clearTimeout(this.debounce)
    clearInterval(this.timer)
    this.debounce = null
    for (const watcher of this.watchers) watcher.close()
    this.watchers = []
    for (const source of this.sources) {
      // Any pending read belongs to the previous opt-in period. Discard
      // its maps so that late completions cannot repopulate the next one.
      source.files = new Map()
      source.changed = new Set()
    }
  }
}
