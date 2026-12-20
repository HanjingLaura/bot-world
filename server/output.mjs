import { stripVTControlCharacters } from 'node:util'

const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0)
const string = (value) => (typeof value === 'string' ? value : '')
const OUTPUT_LIMIT = 65_536

// Codex reports cache hits as a subset of input. Anthropic-style usage
// reports uncached input, writes and hits separately. Reasoning is included
// in output and should never be counted a second time.
export function usageOf(usage = {}) {
  usage ??= {}
  const cached = count(
    usage.cached_input_tokens ??
      usage.cache_read_input_tokens ??
      usage.cacheReadTokens ??
      usage.cacheRead ??
      usage.cache?.read,
  )
  const uncached = count(usage.input_tokens ?? usage.inputTokens ?? usage.input)
  const writes = count(
    usage.cache_creation_input_tokens ?? usage.cacheWriteTokens ?? usage.cacheWrite ?? usage.cache?.write,
  )
  const input = uncached + writes + (usage.cached_input_tokens == null ? cached : 0)
  const output = count(usage.output_tokens ?? usage.outputTokens ?? usage.output)
  const total = count(usage.total_tokens ?? usage.totalTokens ?? usage.total) || count(input + output)
  return { input, output, cached, total }
}

export function safeError(message) {
  return stripVTControlCharacters(string(message))
    .trim()
    .replace(/\b(sk-|xai-|gh[pousr]_|github_pat_)[a-z0-9_-]{8,}/gi, '[已隐藏]')
    .replace(
      /\b(bearer\s+|(?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|password)[\s"':=]+)[^\s"'&,]+/gi,
      '$1[已隐藏]',
    )
    .slice(-1200)
}

function append(task, value, separate = false) {
  if (!value) return
  const text = (separate && task.output ? '\n\n' : '') + value
  task.output = (task.output + text).slice(-OUTPUT_LIMIT)
  task.activity = '正在回复'
}

function addUsage(task, usage) {
  const delta = usageOf(usage)
  for (const key of Object.keys(delta)) task.usage[key] += delta[key]
}

const toolActivities = {
  command_execution: '正在执行命令',
  file_change: '正在编辑文件',
  mcp_tool_call: '正在调用工具',
  web_search: '正在检索',
  reasoning: '正在分析',
  todo_list: '正在整理计划',
  agent_message: '正在回复',
}

// Whitelist response text and progress labels. Tool inputs, file contents
// from tools, and model reasoning never go to the browser as event logs.
function consumeEvent(task, event) {
  if (!event || typeof event !== 'object') return
  const { type, item } = event
  switch (type) {
    case 'thread.started':
    case 'turn.started':
    case 'system':
    case 'init':
      task.activity = '正在处理'
      break
    case 'item.started':
      if (typeof item?.type === 'string' && Object.hasOwn(toolActivities, item.type))
        task.activity = toolActivities[item.type]
      break
    case 'item.completed':
      if (item?.type === 'agent_message') append(task, string(item.text), true)
      else task.activity = '正在处理'
      break
    case 'turn.completed':
      task.error = ''
      task.usage = usageOf(event.usage)
      task.activity = '正在收尾'
      break
    case 'turn.failed':
    case 'error':
      task.error =
        safeError(event.error?.message ?? event.error?.data?.message ?? event.message ?? event.error) ||
        'Agent 执行失败'
      break
    case 'assistant': {
      const content = event.message?.content ?? event.content
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block?.type === 'text') append(task, string(block.text), true)
          if (block?.type === 'tool_use') task.activity = '正在调用工具'
        }
      } else append(task, string(content ?? event.text), true)
      break
    }
    case 'tool_call':
    case 'tool_use':
    case 'tool_execution_start':
      task.activity = '正在调用工具'
      break
    case 'delta':
      append(task, string(event.text ?? event.delta))
      break
    case 'result': {
      const result = string(event.result ?? event.text ?? event.response)
      if (event.usage) task.usage = usageOf(event.usage)
      if (event.is_error || string(event.subtype).startsWith('error') || event.error) {
        task.error =
          safeError(event.error?.message ?? event.error ?? event.errors?.[0] ?? result) || 'Agent 执行失败'
      } else {
        task.error = ''
        if (result) task.output = result.slice(-OUTPUT_LIMIT)
        task.activity = '正在收尾'
      }
      break
    }
    // OpenCode and Pi expose usage per model call, unlike the aggregate
    // result event of Claude Code, Grok or Antigravity.
    case 'text':
      append(task, string(event.part?.text ?? event.text))
      break
    case 'step_finish':
      addUsage(task, event.part?.tokens)
      break
    case 'message_end':
      if (event.message?.role === 'assistant') {
        consumeEvent(task, { type: 'assistant', message: event.message })
        addUsage(task, event.message.usage)
        if (event.message.stopReason === 'error')
          task.error = safeError(event.message.errorMessage) || 'Agent 执行失败'
      }
      break
  }
}

export function outputReader(task, format) {
  let line = ''
  let skipping = false
  let completed = false
  let beforePartial = null
  const consume = (text) => {
    if (!text.trim()) return
    let event
    try {
      event = JSON.parse(text)
    } catch {
      return
    }
    if (format === 'grokbot') return append(task, string(event))
    if (event?.type === 'stream_event') {
      const delta = event.event?.delta
      if (delta?.type === 'text_delta') {
        const first = beforePartial === null
        if (first) beforePartial = task.output
        append(task, string(delta.text), first)
      }
      return
    }
    if (event?.type === 'assistant' && beforePartial !== null) {
      // The completed message is authoritative. Replace its earlier deltas.
      task.output = beforePartial
      beforePartial = null
    }
    if (event?.type === 'result' || event?.type === 'turn.completed') completed = true
    consumeEvent(task, event)
  }
  return {
    push(chunk) {
      if (format === 'text') return append(task, stripVTControlCharacters(chunk))
      const parts = chunk.split('\n')
      for (let i = 0; i < parts.length; i++) {
        if (!skipping) {
          line += parts[i]
          if (line.length > 4 * 1024 * 1024) {
            line = ''
            skipping = true
          }
        }
        if (i < parts.length - 1) {
          if (!skipping) consume(line)
          line = ''
          skipping = false
        }
      }
    },
    finish() {
      if (!skipping && line) consume(line)
      task.output = task.output.trim()
      return completed
    },
  }
}
