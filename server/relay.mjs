import { statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { findExecutable } from './agents.mjs'
import { loadJson, RequestError, saveJson } from './storage.mjs'

const validId = (id) => typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/u.test(id)

// Only the bot ID is editable in the browser. Paths are resolved once on
// startup. The Ani process is never started as part of setup or discovery.
export function createRelay(root, tasks, { ani, bun = findExecutable('bun') }) {
  const definition = tasks.registry.get('grokbot')
  if (!definition || definition.custom || definition.target || definition.format !== 'grokbot' || !bun) return
  const path = resolve(ani, 'scripts', 'grok-bot-bridge', 'relay-turn.ts')
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return
  const store = join(root, 'grokbot.json')
  const saved = loadJson(store, null)
  const empty = { ...definition, missing: '已找到 Ani 中继，绑定已授权的 Bot ID 后即可邀请' }
  const snapshot = { path, bun: bun.file, suffix: '' }
  function apply(id) {
    snapshot.suffix = id?.slice(-6) ?? ''
    tasks.registry.set('grokbot', id ? { ...empty, target: bun, args: [path, id] } : empty)
    tasks.revision++
  }
  apply(saved?.path === path && saved.bun === bun.file && validId(saved.id) ? saved.id : null)
  return {
    snapshot,
    bind(id) {
      if (tasks.running.has('grokbot')) throw new RequestError(409, '等待 Grok Bot 完成后再更换绑定')
      if (typeof id === 'string') id = id.trim().toLowerCase()
      if (id !== null && !validId(id)) throw new RequestError(400, '请输入有效的 Grok Bot ID')
      saveJson(store, id ? { id, path, bun: bun.file } : null)
      apply(id)
      return snapshot
    },
  }
}
