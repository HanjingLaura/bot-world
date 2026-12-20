import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, realpathSync, statSync } from 'node:fs'
import { realpath, readdir, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { agentRegistry } from './agents.mjs'
import { SessionMonitor } from './monitor.mjs'
import { createRelay } from './relay.mjs'
import { RequestError, workspaceStorage } from './storage.mjs'
import { TaskBook, taskDirectory } from './tasks.mjs'

const project = dirname(dirname(fileURLToPath(import.meta.url)))
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
}

function checkRequest(req, port, key) {
  const host = req.headers.host?.toLowerCase()
  if (host !== '127.0.0.1:' + port && host !== 'localhost:' + port) {
    throw new RequestError(403, '请从本机地址访问')
  }
  // A user may follow the front-page link from another site. Restrict
  // request origins for the API while letting the browser navigate to dist.
  if ((req.method === 'GET' || req.method === 'HEAD') && !req.url.startsWith('/api/')) return
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') throw new RequestError(403, '不接受跨站请求')
  const origin = req.headers.origin
  // Vite's changeOrigin proxy rewrites Host while retaining the browser's
  // original Origin and same-origin fetch metadata. CORS stays disabled.
  const proxied =
    site === 'same-origin' && /^http:\/\/(?:127\.0\.0\.1|localhost):(?:517[345]|4173)$/.test(origin)
  if (origin && origin !== 'http://' + host && !proxied) throw new RequestError(403, '请使用同源页面')
  if (req.method === 'POST') {
    if (req.headers['x-bot-key'] !== key) throw new RequestError(403, '页面已过期，请刷新后重试')
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      throw new RequestError(415, '请使用 JSON 请求')
    }
  } else if (req.method !== 'GET' && req.method !== 'HEAD') throw new RequestError(405, '不支持的请求方式')
}

async function readBody(req) {
  const limit = 96 * 1024
  if (Number(req.headers['content-length']) > limit) throw new RequestError(413, '请求过长')
  let length = 0
  const buffers = []
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) throw new RequestError(413, '请求过长')
    buffers.push(chunk)
  }
  let value
  try {
    value = JSON.parse(Buffer.concat(buffers).toString('utf8'))
  } catch {
    throw new RequestError(400, 'JSON 格式错误')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RequestError(400, '请传入 JSON 对象')
  return value
}

function etag(content) {
  return '"' + createHash('sha256').update(content).digest('base64url') + '"'
}

function json(res, code, value, req, revision) {
  const content = revision ? undefined : JSON.stringify(value)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (req?.method === 'GET' && code === 200) {
    const tag = revision ?? etag(content)
    res.setHeader('ETag', tag)
    if (req.headers['if-none-match'] === tag) {
      res.writeHead(304).end()
      return
    }
  }
  res.writeHead(code).end(content ?? JSON.stringify(value))
}

async function staticFile(req, res, dist, pathname) {
  if (req.method === 'POST') throw new RequestError(404, '未找到接口')
  let path
  try {
    path = decodeURIComponent(pathname)
  } catch {
    throw new RequestError(400, '无效路径')
  }
  if (path === '/') path = '/index.html'
  if (/[\\:\0]/.test(path) || path.split('/').some((segment) => segment.startsWith('.'))) {
    throw new RequestError(404, '未找到文件')
  }
  const base = await realpath(dist).catch(() => null)
  if (!base) throw new RequestError(503, '请先运行 npm run build，或从 Vite 地址打开页面')
  const file = await realpath(join(base, path)).catch(() => null)
  if (!file) throw new RequestError(404, '未找到文件')
  const local = relative(base, file)
  if (isAbsolute(local) || local === '..' || local.startsWith('..' + sep))
    throw new RequestError(404, '未找到文件')
  const info = await stat(file)
  if (!info.isFile()) throw new RequestError(404, '未找到文件')
  const tag = '"' + info.size + '-' + info.mtimeMs + '"'
  const immutable = /^\/assets\/[^/]+-[a-z0-9_-]{8,}\.[a-z0-9]+$/i.test(path)
  res.setHeader('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache')
  res.setHeader('ETag', tag)
  if (req.headers['if-none-match'] === tag) return res.writeHead(304).end()
  res.setHeader('Content-Type', mimeTypes[extname(file).toLowerCase()] || 'application/octet-stream')
  res.setHeader('Content-Length', info.size)
  if (req.method === 'HEAD') return res.writeHead(200).end()
  const stream = createReadStream(file)
  stream.once('error', () => res.destroy())
  res.once('close', () => stream.destroy())
  stream.pipe(res)
}

export function createBridge({
  workspace = process.env.BOT_WORLD_WORKSPACE || process.cwd(),
  home = process.env.BOT_WORLD_HOME || join(homedir(), '.bot-world'),
  dist = join(project, 'dist'),
  registry,
  ani = process.env.BOT_WORLD_ANI_DIR || resolve(project, '..', 'Ani-2.0'),
  bun,
  roots,
  timeout,
} = {}) {
  workspace = realpathSync(workspace)
  if (!statSync(workspace).isDirectory()) throw new Error('工作目录无效')
  const root = workspaceStorage(home, workspace)
  const key = randomBytes(32).toString('base64url')
  const tasks = new TaskBook({
    workspace,
    registry: registry ? new Map(registry) : agentRegistry(home),
    root,
    timeout,
  })
  let relay = createRelay(root, tasks, { ani, bun })
  const refreshAgents = () => {
    tasks.reloadRegistry(registry ? new Map(registry) : agentRegistry(home))
    if (!tasks.running.has('grokbot')) relay = createRelay(root, tasks, { ani, bun })
    return { agents: tasks.snapshot().agents, relay: relay?.snapshot }
  }
  const monitor = new SessionMonitor({ root, roots })
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    try {
      checkRequest(req, server.address()?.port, key)
      const path = req.url.split('?')[0]
      if (!path.startsWith('/api/')) return await staticFile(req, res, dist, path)
      if (req.method === 'GET' && path === '/api/state') {
        const state = tasks.snapshot()
        state.relay = relay?.snapshot
        const stats = monitor.snapshot()
        const query = new URLSearchParams(req.url.slice(path.length))
        const view = query.has('summary') ? query.get('detail') || '' : null
        if (view !== null) {
          // The map needs activity and accounting, not every answer ever received.
          state.tasks = state.tasks.map((task) =>
            task.id === view
              ? task
              : {
                  ...task,
                  prompt: task.prompt.slice(0, 128),
                  output: '',
                  error: '',
                  steps: undefined,
                  summary: true,
                },
          )
        }
        // Polling an idle bridge must not serialize the entire task archive.
        const tag = etag(JSON.stringify([key, tasks.revision, stats, view]))
        return json(
          res,
          200,
          { key, workspace, ...state, monitor: stats, totalTokens: state.totalTokens + stats.totalTokens },
          req,
          tag,
        )
      }
      if (req.method === 'GET' && path === '/api/dirs') {
        const query = new URLSearchParams(req.url.slice(path.length))
        const requested = query.get('path') || workspace
        if (
          typeof requested !== 'string' ||
          !isAbsolute(requested) ||
          (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(requested)) ||
          requested.includes('\0')
        ) {
          throw new RequestError(400, '请填写有效的本机目录路径')
        }
        const current = await realpath(requested).catch(() => null)
        if (!current || !(await stat(current).catch(() => null))?.isDirectory()) {
          throw new RequestError(400, '无法打开此目录，请检查路径是否存在')
        }
        const items = await readdir(current, { withFileTypes: true }).catch(() => {
          throw new RequestError(400, '没有权限读取此目录')
        })
        const entries = items
          .filter(
            (entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules',
          )
          .map((entry) => ({ name: entry.name, path: join(current, entry.name) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
          .slice(0, 60)
        const up = dirname(current)
        const parent = up === current ? null : up
        const userHome = homedir()
        const desktop = join(userHome, 'Desktop')
        const candidateRoots = [
          { label: '当前项目', path: workspace },
          { label: '桌面', path: desktop },
          { label: '用户目录', path: userHome },
        ]
        const seen = new Set()
        const rootList = []
        for (const item of candidateRoots) {
          const resolved = await realpath(item.path).catch(() => null)
          if (!resolved || seen.has(resolved)) continue
          if (!(await stat(resolved).catch(() => null))?.isDirectory()) continue
          seen.add(resolved)
          rootList.push({ label: item.label, path: resolved })
        }
        let recentCount = 0
        for (const t of tasks.tasks) {
          if (recentCount >= 3) break
          if (!t.directory) continue
          const resolved = await realpath(t.directory).catch(() => null)
          if (!resolved || seen.has(resolved)) continue
          if (!(await stat(resolved).catch(() => null))?.isDirectory()) continue
          seen.add(resolved)
          recentCount++
          rootList.push({
            label: '近期: ' + (resolved.split(/[\\/]/).filter(Boolean).at(-1) || resolved),
            path: resolved,
          })
        }
        return json(res, 200, { current, parent, entries, roots: rootList })
      }
      const taskPath = /^\/api\/tasks\/([a-f0-9-]+)(\/cancel)?$/.exec(path)
      if (req.method === 'GET' && taskPath && !taskPath[2]) return json(res, 200, tasks.get(taskPath[1]), req)
      if (req.method === 'POST') {
        const body = await readBody(req)
        if (path === '/api/agents/refresh') return json(res, 200, refreshAgents())
        if (path === '/api/grokbot') {
          if (!relay) throw new RequestError(409, '未找到可绑定的 Ani 中继，请检查配置')
          return json(res, 200, relay.bind(body.id))
        }
        if (path === '/api/tasks') {
          const directory = await taskDirectory(body.directory, workspace)
          return json(res, 201, tasks.start(body, directory))
        }
        if (taskPath?.[2]) return json(res, 200, await tasks.cancel(taskPath[1]))
        if (path === '/api/monitor') return json(res, 200, await monitor.toggle(body.enabled))
      }
      throw new RequestError(404, '未找到接口')
    } catch (error) {
      if (error instanceof RequestError) return json(res, error.status, { error: error.message })
      console.error('处理本机请求时发生错误', error.code ?? error.name)
      json(res, 500, { error: '本机服务无法完成请求，请检查记录目录和运行日志' })
    }
  })

  return {
    tasks,
    monitor,
    server,
    listen(port = 4317) {
      return new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', () => {
          server.off('error', reject)
          resolve(server.address().port)
        })
      })
    },
    async close() {
      monitor.close()
      const closed = new Promise((done) => server.close(done))
      await Promise.all([closed, tasks.close(), monitor.pending])
    },
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      workspace: { type: 'string' },
      port: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) {
    console.log('npm start -- [--workspace <工作目录>] [--port 4317]')
    return
  }
  const port = Number(values.port || process.env.PORT || 4317)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('端口号须在 1 至 65535 之间')
  const service = createBridge({ workspace: values.workspace })
  await service.listen(port)
  console.log('Bot World  http://127.0.0.1:' + port + '/')
  console.log('工作目录  ' + service.tasks.workspace)
  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
    await service.close()
  }
  process.on('SIGINT', close)
  process.on('SIGTERM', close)
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(
      error.code === 'EADDRINUSE' ? '端口已占用，请检查已有服务或使用 --port 指定其他端口。' : error.message,
    )
    process.exitCode = 1
  })
}
