import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outputReader, safeError, usageOf } from './output.mjs'

function run(format, events) {
  const task = { usage: usageOf(), output: '', error: '', activity: '' }
  const reader = outputReader(task, format)
  const data = events.map((event) => JSON.stringify(event)).join('\r\n')
  for (let i = 0; i < data.length; i += 7) reader.push(data.slice(i, i + 7))
  reader.finish()
  return task
}

test('Codex streams only replies and counts cached input once', () => {
  const task = run('codex', [
    { type: 'thread.started', thread_id: 'some-id' },
    { type: 'item.completed', item: { type: 'reasoning', text: 'internal' } },
    { type: 'item.completed', item: { type: 'command_execution', aggregated_output: 'sensitive' } },
    { type: 'item.completed', item: { type: 'agent_message', text: '执行完毕' } },
    {
      type: 'turn.completed',
      usage: { input_tokens: 132, cached_input_tokens: 96, output_tokens: 8, reasoning_output_tokens: 5 },
    },
  ])
  assert.equal(task.output, '执行完毕')
  assert.deepEqual(task.usage, { input: 132, output: 8, cached: 96, total: 140 })
})

test('Claude and Grok final results supersede interim replies and usage', () => {
  for (const usage of [
    { input_tokens: 30, output_tokens: 7, cache_read_input_tokens: 60, cache_creation_input_tokens: 10 },
    { inputTokens: 30, outputTokens: 7, cacheReadTokens: 60, cacheWriteTokens: 10, reasoningTokens: 3 },
  ]) {
    const task = run('claude', [
      {
        type: 'assistant',
        message: {
          content: [
            { type: 'text', text: '阶段信息' },
            { type: 'thinking', thinking: 'private' },
          ],
          usage,
        },
      },
      { type: 'result', subtype: 'success', result: '最终回复', usage },
    ])
    assert.equal(task.output, '最终回复')
    assert.deepEqual(task.usage, { input: 100, output: 7, cached: 60, total: 107 })
  }
})

test('Claude text deltas update the live reply and are not repeated on completion', () => {
  const task = { usage: usageOf(), output: '', error: '', activity: '' }
  const reader = outputReader(task, 'claude')
  const send = (event) => reader.push(JSON.stringify(event) + '\n')
  const delta = (text) => send({ type: 'stream_event', event: { delta: { type: 'text_delta', text } } })
  send({ type: 'stream_event', event: { delta: { type: 'thinking_delta', thinking: 'private' } } })
  delta('第一段')
  delta('回答')
  assert.equal(task.output, '第一段回答')
  send({ type: 'assistant', message: { content: [{ type: 'text', text: '第一段回答' }] } })
  delta('第二段')
  assert.equal(task.output, '第一段回答\n\n第二段')
  send({ type: 'result', result: '最终结果' })
  assert.equal(reader.finish(), true)
  assert.equal(task.output, '最终结果')
})

test('adapter parsing supports errors, OpenCode, Pi, and relay JSON strings', () => {
  assert.equal(run('codex', [{ type: 'turn.failed', error: { message: '额度不足' } }]).error, '额度不足')
  assert.equal(run('claude', [{ type: 'result', is_error: true, result: '操作失败' }]).error, '操作失败')
  const open = run('jsonl', [
    { type: 'text', part: { text: 'hello' } },
    { type: 'step_finish', part: { tokens: { input: 4, output: 2, cache: { read: 3, write: 2 } } } },
    { type: 'step_finish', part: { tokens: { input: 1, output: 4 } } },
  ])
  assert.equal(open.output, 'hello')
  assert.equal(open.usage.total, 16)
  const pi = run('jsonl', [
    { type: 'message_end', message: { role: 'user', content: [{ type: 'text', text: 'x' }] } },
    {
      type: 'message_end',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: 'y' }],
        usage: { input: 5, output: 3, cacheRead: 2, totalTokens: 10 },
      },
    },
  ])
  assert.equal(pi.output, 'y')
  assert.equal(pi.usage.total, 10)
  assert.equal(run('grokbot', ['多行\n消息']).output, '多行\n消息')
  assert.doesNotMatch(
    safeError('api_key=test_key_123\nBearer secret123\nghp_0123456789'),
    /test_key|secret123|ghp_/,
  )
})

test('untrusted output cannot expose raw events or create bogus usage', () => {
  const task = run('jsonl', [
    null,
    { type: 'unknown', content: 'not public' },
    { type: 'assistant', message: { content: [null] } },
    { type: 'result', usage: { input_tokens: -20, output_tokens: '123', total_tokens: 1e70 } },
  ])
  assert.equal(task.output, '')
  assert.equal(task.usage.total, 0)
  const reader = outputReader(task, 'jsonl')
  reader.push('x'.repeat(4_200_000) + '\n')
  reader.push('{"type":"delta","text":"a"}\n{"type":"delta","text":"b"}')
  reader.finish()
  assert.equal(task.output, 'ab')
})
