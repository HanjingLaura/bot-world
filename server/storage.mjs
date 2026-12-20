import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'

export function workspaceStorage(home, workspace) {
  const id = createHash('sha256').update(workspace).digest('hex').slice(0, 24)
  return join(home, 'workspaces', id)
}

export function loadJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw new Error('本机记录无法读取，请检查文件 ' + file)
  }
}

export function saveJson(file, data) {
  mkdirSync(dirname(file), { mode: 0o700, recursive: true })
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, JSON.stringify(data), { mode: 0o600, flag: 'wx' })
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
