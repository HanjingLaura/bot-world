import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { SessionMonitor } from './monitor.mjs'

function prepare(t) {
  const root = mkdtempSync(join(tmpdir(), 'bot-world-sessions-'))
  const roots = { codex: join(root, 'sessions'), claude: join(root, 'projects') }
  const codex = join(roots.codex, '2026', '12', '20')
  const claude = join(roots.claude, 'demo-project')
  mkdirSync(codex, { recursive: true })
  mkdirSync(claude, { recursive: true })
  const monitor = new SessionMonitor({ root, roots })
  t.after(async () => {
    monitor.close()
    await monitor.pending
    rmSync(root, { recursive: true, force: true })
  })
  return {
    root,
    roots,
    codex: join(codex, 'rollout.jsonl'),
    claude: join(claude, 'conversation.jsonl'),
    monitor,
  }
}

const token = (time, total, last) =>
  JSON.stringify({
    timestamp: new Date(time).toISOString(),
    type: 'event_msg',
    payload: {
      type: 'token_count',
      info: { total_token_usage: { total_tokens: total }, last_token_usage: { total_tokens: last } },
    },
  }) + '\n'
const reply = (time, id, output) =>
  JSON.stringify({
    timestamp: new Date(time).toISOString(),
    type: 'assistant',
    requestId: 'req-' + id,
    message: {
      id,
      content: [{ type: 'text', text: 'PRIVATE BODY' }],
      usage: {
        input_tokens: 5,
        output_tokens: output,
        cache_read_input_tokens: 10,
        cache_creation_input_tokens: 1,
      },
    },
  }) + '\n'

test('opt-in ignores old records, deduplicates incremental usage and excludes external content', async (t) => {
  const { monitor, codex, claude, root, roots } = prepare(t)
  const past = Date.now() - 60_000
  writeFileSync(codex, token(past, 800, 80))
  writeFileSync(claude, reply(past, 'old', 8))
  await monitor.scan()
  assert.equal(monitor.snapshot().enabled, false)
  assert.equal(monitor.snapshot().totalTokens, 0)
  await monitor.toggle(true)
  await delay(10)
  const at = Date.now()
  appendFileSync(codex, token(at, 800, 80) + token(at, 820, 20) + token(at, 820, 20))
  appendFileSync(claude, reply(at, 'new', 4) + reply(at, 'new', 4) + reply(at, 'new', 8))
  await monitor.scan()
  const state = monitor.snapshot()
  assert.equal(state.totalTokens, 44)
  assert.equal(state.sources[0].totalTokens, 20)
  assert.equal(state.sources[1].totalTokens, 24)
  for (const source of state.sources) {
    assert.equal(source.lastActivity, at)
    assert.equal(source.recentSessions, 1)
  }
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 44)
  const incomplete = token(Date.now(), 835, 15)
  appendFileSync(codex, incomplete.slice(0, -1))
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 44)
  appendFileSync(codex, '\n')
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 59)
  await monitor.toggle(false)
  appendFileSync(codex, token(Date.now(), 999, 164))
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 59)
  assert.equal(monitor.snapshot().sources[0].recentSessions, 0)
  const disk = readFileSync(monitor.file, 'utf8')
  assert.doesNotMatch(disk + JSON.stringify(state), /PRIVATE BODY|demo-project|rollout|req-new/)
  const restored = new SessionMonitor({ root, roots })
  assert.equal(restored.snapshot().totalTokens, 59)
  assert.equal(restored.snapshot().enabled, false)
  restored.close()
})

test('new sessions credit only confirmed records and watching stops on disable', async (t) => {
  const { monitor, codex, claude } = prepare(t)
  await monitor.toggle(true)
  await delay(10)
  const at = Date.now()
  writeFileSync(codex, 'not json\n' + token(at, 10_000, 17))
  writeFileSync(claude, reply(at, 'a', 9))
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 42)
  await monitor.toggle(false)
  await delay(10)
  appendFileSync(codex, token(Date.now(), 11_000, 1000))
  await delay(10)
  await monitor.toggle(true)
  await delay(10)
  appendFileSync(codex, token(Date.now(), 11_100, 100))
  await monitor.scan()
  assert.equal(monitor.snapshot().totalTokens, 142)
})

test('native watcher updates the browser snapshot without a manual scan', async (t) => {
  const { monitor, codex } = prepare(t)
  await monitor.toggle(true)
  if (monitor.watchers.length !== 2) return t.skip('Native recursive watcher unavailable on this filesystem')
  await delay(15)
  writeFileSync(codex, token(Date.now(), 51, 51))
  const deadline = Date.now() + 10_000
  while (!monitor.snapshot().totalTokens && Date.now() < deadline) await delay(50)
  assert.equal(monitor.snapshot().totalTokens, 51)
  assert.equal(monitor.snapshot().sources[0].recentSessions, 1)
})
