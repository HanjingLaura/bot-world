import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { isAbsolute, join, parse } from 'node:path'
import { realpath, stat } from 'node:fs/promises'
import { publicAgents } from './agents.mjs'
import { outputReader, safeError, usageOf } from './output.mjs'
import { loadJson, RequestError, saveJson } from './storage.mjs'

const windows = process.platform === 'win32'
const MAX_TASKS = 100
const MAX_CONCURRENT = 4

// A task's cwd never changes the server's own working directory, nor the
// workspace used by another task running alongside it.
export async function taskDirectory(requested, fallback) {
  if (requested === undefined || requested === fallback) return fallback
  if (
    typeof requested !== 'string' ||
    !isAbsolute(requested) ||
    (windows && !/^[a-z]:[\\/]/i.test(requested)) ||
    requested.includes('\0')
  ) {
    throw new RequestError(400, '请填写本机项目文件夹的完整路径')
  }
  const path = await realpath(requested).catch(() => null)
  if (
    !path ||
    path === parse(path).root ||
    (windows && !/^[a-z]:[\\/]/i.test(path)) ||
    !(await stat(path).catch(() => null))?.isDirectory()
  ) {
    throw new RequestError(400, '无法进入此目录，请检查项目文件夹路径')
  }
  return path
}

function stopTree(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  if (windows) {
    const file = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe')
    const killer = spawn(file, ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    })
    killer.once('error', () => child.kill())
    killer.once('close', (code) => {
      if (code) child.kill()
    })
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      child.kill('SIGKILL')
    }
  }
}

function failure(agent, code, stderr) {
  if (agent.format === 'grokbot') return 'Grok Bot 未返回结果，请在 Ani 中核对登录状态和 Bot ID'
  const detail = safeError(stderr)
  if (
    /not logged in|unauthorized|invalid (?:api |auth )?key|login required|please (?:log|sign) in|authentication required/i.test(
      detail,
    )
  ) {
    return '请先在终端登录 ' + agent.name + '，再重新派发'
  }
  return detail || agent.name + ' 已退出' + (code == null ? '' : '（' + code + '）')
}

function recordStep(task, text, at = Date.now()) {
  if (!text) return
  if (!Array.isArray(task.steps)) task.steps = []
  const last = task.steps.at(-1)
  if (last && last.text === text) return
  task.steps.push({ at, text })
  if (task.steps.length > 16) task.steps.splice(1, 1)
}

export class TaskBook {
  running = new Map()
  closing = false
  revision = 0

  constructor({ root, workspace, registry, timeout = 30 * 60 * 1000 }) {
    this.registry = registry
    this.workspace = workspace
    this.timeout = timeout
    this.file = join(root, 'tasks.json')
    const saved = loadJson(this.file, { tasks: [], olderTokens: 0 })
    this.tasks = saved.tasks
    this.olderTokens = saved.olderTokens
    let interrupted = false
    for (const task of this.tasks) {
      if (task.status !== 'running') continue
      task.status = 'failed'
      task.error = '本机服务中断，无法确认任务结果'
      task.activity = '执行中断'
      task.endedAt = Date.now()
      interrupted = true
    }
    if (interrupted) this.persist()
  }

  persist() {
    while (this.tasks.length > MAX_TASKS) {
      const index = this.tasks.findLastIndex((task) => task.status !== 'running')
      if (index < 0) break
      const [old] = this.tasks.splice(index, 1)
      this.olderTokens += old.usage.total
    }
    saveJson(this.file, { tasks: this.tasks, olderTokens: this.olderTokens })
  }

  snapshot() {
    return {
      agents: publicAgents(this.registry, this.running),
      tasks: this.tasks,
      totalTokens: this.tasks.reduce(
        (sum, task) => sum + (task.status === 'running' ? 0 : task.usage.total),
        this.olderTokens,
      ),
    }
  }

  get(id) {
    const task = this.tasks.find((task) => task.id === id)
    if (!task) throw new RequestError(404, '没有找到这项任务')
    return task
  }

  start({ agentId, prompt, mode = 'read' }, directory = this.workspace) {
    if (this.closing) throw new RequestError(503, '本机服务正在关闭')
    const agent = this.registry.get(agentId)
    if (!agent) throw new RequestError(404, '请选择已接入的 Agent')
    if (!agent.target) throw new RequestError(409, agent.missing ?? '请检查该 Agent 的本机配置')
    if (mode !== 'read' && mode !== 'edit') throw new RequestError(400, '请指定有效的任务权限')
    if (mode === 'edit' && !agent.editArgs) throw new RequestError(400, '当前 Agent 暂不支持编辑')
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 16_000 || prompt.includes('\0')) {
      throw new RequestError(400, '请输入 1 至 16000 个字符的任务内容')
    }
    if (this.running.has(agentId)) throw new RequestError(409, '该 Agent 正在执行另一项任务')
    if (this.running.size >= MAX_CONCURRENT) throw new RequestError(409, '已有 4 项任务运行中，请稍后再试')

    const now = Date.now()
    const task = {
      id: randomUUID(),
      agentId,
      prompt,
      mode,
      directory,
      status: 'running',
      activity: '正在启动',
      steps: [{ at: now, text: '正在启动' }],
      createdAt: now,
      endedAt: null,
      output: '',
      error: '',
      usage: usageOf(),
    }
    this.tasks.unshift(task)
    try {
      this.persist()
    } catch (error) {
      this.tasks.shift()
      throw error
    }
    const args = mode === 'edit' ? agent.editArgs : agent.args
    let child
    try {
      child = spawn(agent.target.file, [...agent.target.prefix, ...args], {
        cwd: directory,
        shell: false,
        windowsHide: true,
        detached: !windows,
        stdio: 'pipe',
      })
    } catch (error) {
      this.finish(task, 'failed', safeError(error.message))
      return task
    }

    const reader = outputReader(task, agent.format)
    const entry = { child, reason: '', done: null }
    this.running.set(agentId, entry)
    this.revision++
    let stderr = ''
    let launchError = ''
    const timer = setTimeout(() => {
      if (entry.reason) return
      entry.reason = 'timeout'
      stopTree(child)
    }, this.timeout)
    timer.unref()
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      const {
        output,
        activity,
        error,
        usage: { total },
      } = task
      reader.push(chunk)
      if (activity !== task.activity) recordStep(task, task.activity)
      if (
        output !== task.output ||
        activity !== task.activity ||
        error !== task.error ||
        total !== task.usage.total
      ) {
        this.revision++
      }
    })
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-4096)
    })
    child.stdin.on('error', (error) => {
      // A CLI can refuse a request and close stdin before Node flushes it.
      // Let its structured error or exit status supply the useful message.
      if (error.code !== 'EPIPE') launchError = safeError(error.message)
    })
    child.once('error', (error) => {
      launchError = safeError(error.message)
    })
    entry.done = new Promise((resolve) =>
      child.once('close', (code) => {
        clearTimeout(timer)
        const completed = reader.finish()
        this.running.delete(agentId)
        if (entry.reason === 'cancel') this.finish(task, 'cancelled')
        else if (entry.reason === 'timeout') this.finish(task, 'failed', '任务超时，已停止本机进程')
        else if (code !== 0 || task.error || launchError) {
          this.finish(task, 'failed', task.error || launchError || failure(agent, code, stderr))
        } else if (!task.output && !completed) {
          this.finish(task, 'failed', '未收到可识别的结果，请检查命令和输出格式')
        } else this.finish(task, 'completed')
        resolve(task)
      }),
    )
    child.stdin.end(agent.format === 'grokbot' ? JSON.stringify(task.prompt) : task.prompt, 'utf8')
    return task
  }

  finish(task, status, error = '') {
    this.revision++
    task.endedAt = Date.now()
    task.status = status
    task.error = error
    task.activity = { completed: '已完成', failed: '执行失败', cancelled: '已取消' }[status]
    recordStep(task, task.activity, task.endedAt)
    try {
      this.persist()
    } catch {
      console.error('无法保存任务结果，请检查本机记录目录的权限和磁盘空间。')
    }
  }

  async cancel(id) {
    const task = this.get(id)
    if (task.status !== 'running') return task
    const entry = this.running.get(task.agentId)
    if (!entry.reason) {
      entry.reason = 'cancel'
      task.activity = '正在停止'
      recordStep(task, task.activity)
      this.revision++
      stopTree(entry.child)
    }
    return entry.done
  }

  reloadRegistry(nextRegistry) {
    const merged = new Map()
    for (const [id, def] of nextRegistry) {
      merged.set(id, this.running.has(id) && this.registry.has(id) ? this.registry.get(id) : def)
    }
    for (const id of this.running.keys()) {
      if (!merged.has(id) && this.registry.has(id)) merged.set(id, this.registry.get(id))
    }
    this.registry = merged
    this.revision++
  }

  async close() {
    this.closing = true
    await Promise.all(this.tasks.filter((t) => t.status === 'running').map((t) => this.cancel(t.id)))
  }
}
