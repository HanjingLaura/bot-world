import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { agentRegistry } from './agents.mjs'
import { createBridge } from './index.mjs'

const fixture = String.raw
const echo = fixture`
  const fs = require('node:fs')
  let prompt = ''
  process.stdin.setEncoding('utf8').on('data', value => prompt += value).on('end', () => {
    if (process.argv[1] === 'edit') fs.writeFileSync('result.txt', prompt)
    if (process.argv[1] === 'relay') return process.stdout.write(JSON.stringify('bot: ' + JSON.parse(prompt)))
    if (prompt === 'fail') {
      process.stderr.write('api_key=hidden-value')
      process.exitCode = 1
      return
    }
    console.log(JSON.stringify({type:'delta',text:'已接收'}))
    if (prompt === 'hang') return setInterval(() => {}, 60_000)
    console.log(JSON.stringify({type:'result',result:prompt,usage:{input_tokens:31,output_tokens:9}}))
  })
`

function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'bot-world-test-'))
  const workspace = join(home, 'workspace')
  const dist = join(home, 'dist')
  for (const path of [workspace, dist]) mkdirSync(path)
  writeFileSync(join(dist, 'index.html'), '<p>hello</p>')
  writeFileSync(join(dist, 'world.webp'), Buffer.from([1, 2, 3]))
  writeFileSync(
    join(home, 'agents.json'),
    JSON.stringify([
      {
        id: 'fixture',
        name: '命令测试',
        command: process.execPath,
        args: ['-e', echo],
        editArgs: ['-e', echo, 'edit'],
        format: 'jsonl',
      },
      {
        id: 'relay',
        name: '远端中继',
        command: process.execPath,
        args: ['-e', echo, 'relay'],
        format: 'grokbot',
      },
      {
        id: 'missing',
        name: '不可用',
        command: join(home, 'missing' + (process.platform === 'win32' ? '.exe' : '')),
      },
    ]),
  )
  const registry = agentRegistry(home, { PATH: '' })
  const roots = { codex: join(home, 'codex'), claude: join(home, 'claude') }
  const instances = []
  t.after(async () => {
    for (const instance of instances) if (instance.server.listening) await instance.close()
    rmSync(home, { recursive: true, force: true })
  })
  return async (options = {}) => {
    const bridge = createBridge({ home, dist, workspace, registry, roots, ...options })
    instances.push(bridge)
    const port = await bridge.listen(0)
    const url = 'http://127.0.0.1:' + port
    const state = () => fetch(url + '/api/state').then((r) => r.json())
    const initial = await state()
    const send = (path, data, headers = {}) =>
      fetch(url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bot-key': initial.key, origin: url, ...headers },
        body: typeof data === 'string' ? data : JSON.stringify(data),
      })
    return { home, workspace, port, url, initial, state, send, bridge }
  }
}

async function until(predicate) {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (await predicate()) return
    await delay(30)
  }
  assert.fail('未观察到预期的任务状态')
}

test('Ani relay only binds an ID, pins both local paths and restores or forgets the binding', async (t) => {
  const start = setup(t)
  const missing = await start({ bun: null })
  assert.equal(missing.initial.relay, undefined)
  assert.equal((await missing.send('/api/grokbot', { id: null })).status, 409)
  await missing.bridge.close()
  const dir = join(missing.home, 'scripts', 'grok-bot-bridge')
  mkdirSync(dir, { recursive: true })
  const script = join(dir, 'relay-turn.ts')
  writeFileSync(script, '')
  const options = { ani: missing.home, bun: { file: process.execPath, prefix: ['-e', echo, 'relay'] } }
  const { initial, send, bridge, state } = await start(options)
  assert.equal(initial.relay.suffix, '')
  const id = '01234567-1234-5678-abcd-0123456789ab'
  for (const bad of [id + ' !!', 'abc', 42, false, undefined]) {
    assert.equal((await send('/api/grokbot', { id: bad })).status, 400)
  }
  assert.equal((await send('/api/grokbot', { id: id.toUpperCase(), path: 'ignore' })).status, 200)
  assert.equal((await state()).relay.suffix, '6789ab')
  assert.deepEqual(bridge.tasks.registry.get('grokbot').args, [script, id])
  assert.equal((await state()).tasks.length, 0)
  assert.ok(!JSON.stringify(await state()).includes(id))
  await bridge.close()
  const moved = await start({ ...options, bun: { file: 'different', prefix: [] } })
  assert.equal(moved.initial.relay.suffix, '')
  await moved.bridge.close()
  const resumed = await start(options)
  assert.equal(resumed.initial.relay.suffix, '6789ab')
  const task = { agentId: 'grokbot', prompt: '小岛测试' }
  assert.equal((await resumed.send('/api/tasks', { ...task, mode: 'edit' })).status, 400)
  assert.equal((await resumed.send('/api/tasks', task)).status, 201)
  await until(async () => (await resumed.state()).tasks[0].status === 'completed')
  assert.equal((await resumed.state()).tasks[0].output, 'bot: 小岛测试')
  assert.equal((await resumed.send('/api/grokbot', { id: null })).status, 200)
  assert.equal((await resumed.send('/api/tasks', task)).status, 409)
  await resumed.bridge.close()
  const blank = await start(options)
  assert.equal(blank.initial.relay.suffix, '')
})

test('uses a task-specific project directory and rejects invalid folders before launching', async (t) => {
  const { home, send, workspace, state } = await setup(t)()
  const project = join(home, '另一个项目')
  mkdirSync(project)
  const job = { agentId: 'fixture', mode: 'edit', prompt: 'test' }
  for (const directory of ['..', 3, join(home, 'missing'), join(home, 'agents.json')]) {
    assert.equal((await send('/api/tasks', { ...job, directory })).status, 400)
  }
  assert.equal((await state()).tasks.length, 0)
  const response = await send('/api/tasks', { ...job, directory: project })
  assert.equal(response.status, 201)
  await until(async () => (await state()).tasks[0].status === 'completed')
  assert.equal(readFileSync(join(project, 'result.txt'), 'utf8'), 'test')
  assert.equal((await state()).workspace, workspace)
})

test('map polling omits long conversations and conditional requests distinguish the selected task', async (t) => {
  const { send, url, state } = await setup(t)()
  const prompt = 'a'.repeat(2000)
  const { id } = await (await send('/api/tasks', { agentId: 'fixture', prompt })).json()
  await until(async () => (await state()).tasks[0].status === 'completed')
  const response = await fetch(url + '/api/state?summary=1')
  const preview = (await response.json()).tasks[0]
  assert.equal(preview.output, '')
  assert.equal(preview.prompt.length, 128)
  const detail = await fetch(url + '/api/state?summary=1&detail=' + id, {
    headers: { 'if-none-match': response.headers.get('etag') },
  })
  assert.equal(detail.status, 200)
  assert.equal((await detail.json()).tasks[0].output, prompt)
})

test('serves only dist and rejects cross-origin, forged hosts and invalid inputs', async (t) => {
  const { url, port, initial, send } = await setup(t)()
  assert.equal(initial.monitor.enabled, false)
  assert.equal(initial.totalTokens, 0)
  assert.equal(initial.agents.find((a) => a.id === 'relay').access, 'remote')
  assert.equal(initial.agents.find((a) => a.id === 'fixture').access, 'custom')
  assert.equal(initial.agents.find((a) => a.id === 'missing').available, false)
  assert.equal(JSON.stringify(initial).includes('process.stdin'), false)
  assert.equal(await fetch(url).then((r) => r.text()), '<p>hello</p>')
  const image = await fetch(url + '/world.webp')
  assert.equal(image.headers.get('content-type'), 'image/webp')
  assert.equal(await image.arrayBuffer().then((b) => b.byteLength), 3)
  assert.equal((await fetch(url + '/..%2fagents.json')).status, 404)
  const snapshot = await fetch(url + '/api/state')
  const etag = snapshot.headers.get('etag')
  assert.ok(etag)
  await snapshot.text()
  assert.equal((await fetch(url + '/api/state', { headers: { 'if-none-match': etag } })).status, 304)
  assert.equal(
    (await fetch(url + '/api/state', { headers: { origin: 'http://attacker.invalid' } })).status,
    403,
  )
  const forged = await new Promise((resolve, reject) => {
    const req = request(url + '/api/state', { headers: { host: 'attacker.invalid:' + port } }, (res) => {
      res.resume()
      resolve(res.statusCode)
    })
    req.once('error', reject).end()
  })
  assert.equal(forged, 403)
  assert.equal((await send('/api/tasks', {}, { 'x-bot-key': 'wrong' })).status, 403)
  assert.equal((await send('/api/tasks', {}, { origin: 'null' })).status, 403)
  assert.equal((await send('/api/tasks', {}, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await send('/api/tasks', 'not json')).status, 400)
  assert.equal((await send('/api/tasks', { agentId: 'fixture', prompt: ' ' })).status, 400)
  assert.equal((await send('/api/tasks', { agentId: 'fixture', prompt: 'x'.repeat(16_001) })).status, 400)
  assert.equal((await send('/api/tasks', { agentId: 'missing', prompt: 'x' })).status, 409)
  assert.equal((await send('/api/tasks', { agentId: 'relay', mode: 'edit', prompt: 'x' })).status, 400)
  assert.equal((await send('/api/tasks', { agentId: 'fixture', mode: 'admin', prompt: 'x' })).status, 400)
  assert.equal((await send('/api/monitor', { enabled: 1 })).status, 400)
  assert.equal((await send('/api/monitor', { enabled: true })).status, 200)
  assert.equal((await send('/api/monitor', { enabled: false })).status, 200)
})

test('runs a real subprocess in the chosen workspace and restores exact usage and results', async (t) => {
  const start = setup(t)
  const { send, state, bridge, workspace, initial, url, home } = await start()
  const prompt = '  引号 " & | %PATH% $HOME $(echo 9)\n第二行 🍙  '
  const r = await send('/api/tasks', {
    agentId: 'fixture',
    prompt,
    mode: 'edit',
    command: 'ignored',
    cwd: 'ignored',
  })
  assert.equal(r.status, 201)
  const first = await r.json()
  await until(async () => (await state()).tasks[0]?.status === 'completed')
  const task = await fetch(url + '/api/tasks/' + first.id).then((r) => r.json())
  assert.equal(task.output, prompt.trim())
  assert.equal(task.prompt, prompt)
  assert.equal(task.usage.total, 40)
  assert.equal(readFileSync(join(workspace, 'result.txt'), 'utf8'), prompt)
  assert.equal(
    (await send('/api/tasks/' + task.id + '/cancel', {}).then((r) => r.json())).status,
    'completed',
  )
  const second = await send('/api/tasks', { agentId: 'relay', prompt }).then((r) => r.json())
  await until(() => bridge.tasks.get(second.id).status === 'completed')
  assert.equal(bridge.tasks.get(second.id).output, 'bot: ' + prompt.trimEnd())
  assert.equal(bridge.tasks.get(second.id).usage.total, 0)
  await bridge.close()
  const resumed = await start()
  assert.notEqual(resumed.initial.key, initial.key)
  assert.equal(resumed.initial.totalTokens, 40)
  assert.equal(resumed.initial.tasks.length, 2)
  assert.equal(resumed.initial.tasks[1].id, task.id)
  const other = await start({ workspace: home })
  assert.deepEqual(other.initial.tasks, [])
})

test('streams output, enforces a busy agent, cancels it and permits a retry', async (t) => {
  const { send, state, url } = await setup(t)()
  const before = await fetch(url + '/api/state')
  const tag = before.headers.get('etag')
  await before.text()
  const hanging = { agentId: 'fixture', prompt: 'hang' }
  const first = await send('/api/tasks', hanging).then((r) => r.json())
  await until(async () => (await state()).tasks[0]?.output === '已接收')
  const changed = await fetch(url + '/api/state', { headers: { 'if-none-match': tag } })
  assert.equal(changed.status, 200)
  assert.notEqual(changed.headers.get('etag'), tag)
  assert.equal((await changed.json()).tasks[0].output, '已接收')
  assert.equal((await state()).agents.find((a) => a.id === 'fixture').status, 'busy')
  assert.equal((await send('/api/tasks', hanging)).status, 409)
  const stopped = await send('/api/tasks/' + first.id + '/cancel', {}).then((r) => r.json())
  assert.equal(stopped.status, 'cancelled')
  assert.equal((await state()).agents.find((a) => a.id === 'fixture').status, 'ready')
  assert.equal((await send('/api/tasks', { agentId: 'fixture', prompt: 'fail' })).status, 201)
  await until(async () => (await state()).tasks[0]?.status === 'failed')
  const failed = (await state()).tasks[0]
  assert.ok(failed.error)
  assert.doesNotMatch(failed.error, /hidden-value/)
  assert.equal((await state()).totalTokens, 0)
})

test('timeouts and interrupted services never manufacture a completion', async (t) => {
  const start = setup(t)
  const { send, bridge, state } = await start({ timeout: 150 })
  await send('/api/tasks', { agentId: 'fixture', prompt: 'hang' })
  await until(async () => (await state()).tasks[0]?.status === 'failed')
  const task = (await state()).tasks[0]
  assert.match(task.error, /超时/)
  await bridge.close()
  writeFileSync(
    bridge.tasks.file,
    JSON.stringify({ tasks: [{ ...task, status: 'running' }], olderTokens: 7 }),
  )
  const restarted = await start()
  assert.equal(restarted.initial.tasks[0].status, 'failed')
  assert.match(restarted.initial.tasks[0].error, /中断/)
  assert.equal(restarted.initial.totalTokens, 7)
})

test('directory browsing, agent refresh endpoint, and task step timeline', async (t) => {
  const { home, workspace, url, send, state } = await setup(t)()
  mkdirSync(join(workspace, 'alpha'))
  mkdirSync(join(workspace, 'beta'))
  mkdirSync(join(workspace, '.hidden'))
  mkdirSync(join(workspace, 'node_modules'))
  const dirs = await fetch(url + '/api/dirs?path=' + encodeURIComponent(workspace)).then((r) => r.json())
  assert.deepEqual(
    dirs.entries.map((e) => e.name),
    ['alpha', 'beta'],
  )
  assert.ok(dirs.parent)
  assert.ok(dirs.roots.length >= 1)
  assert.equal((await fetch(url + '/api/dirs?path=' + encodeURIComponent(join(home, 'missing')))).status, 400)
  assert.equal((await fetch(url + '/api/dirs?path=relative')).status, 400)

  const refreshed = await send('/api/agents/refresh', {}).then((r) => r.json())
  assert.ok(Array.isArray(refreshed.agents))
  assert.ok(refreshed.agents.some((a) => a.id === 'fixture'))

  const { id } = await send('/api/tasks', { agentId: 'fixture', prompt: 'steps-test' }).then((r) => r.json())
  await until(async () => (await state()).tasks[0]?.status === 'completed')
  const detail = await fetch(url + '/api/tasks/' + id).then((r) => r.json())
  assert.ok(Array.isArray(detail.steps) && detail.steps.length >= 2)
  assert.equal(detail.steps[0].text, '正在启动')
  assert.equal(detail.steps.at(-1).text, '已完成')
  const summary = await fetch(url + '/api/state?summary=1').then((r) => r.json())
  assert.equal(summary.tasks[0].steps, undefined)
})
