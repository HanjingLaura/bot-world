import { spawn } from 'node:child_process'
import { createBridge } from './index.mjs'

const port = Number(process.env.PORT || 4317)
const url = 'http://127.0.0.1:' + port + '/'

async function online() {
  try {
    const response = await fetch(url + 'api/state?summary=1', { signal: AbortSignal.timeout(2500) })
    const state = await response.json()
    return Boolean(state.key && state.workspace && state.agents && state.tasks && state.monitor)
  } catch {
    return false
  }
}

if (!(await online())) {
  const service = createBridge()
  await service.listen(port)
  console.log('小岛已启动，关闭此窗口会停止本机服务。')
  const stop = () => service.close()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}
console.log(url)
const [program, args] =
  process.platform === 'win32'
    ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]]
const opener = spawn(program, args, { windowsHide: true, stdio: 'ignore' })
opener.on('error', () => console.log('请用浏览器打开 ' + url))
opener.unref()
