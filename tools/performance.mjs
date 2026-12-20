import { chromium } from 'playwright'
import { createBridge } from '../server/index.mjs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = await mkdtemp(join(tmpdir(), 'isle-perf-'))
const service = createBridge({ workspace: root, home: root, registry: new Map() })
const url = 'http://127.0.0.1:' + (await service.listen(0))
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const session = await page.context().newCDPSession(page)
await session.send('Performance.enable')
const metrics = async () =>
  Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
async function measure(label) {
  await page.waitForTimeout(700)
  const before = await metrics()
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [],
          start = performance.now()
        let last = 0
        const frame = (t) => {
          if (last) times.push(t - last)
          last = t
          if (t - start < 5000) requestAnimationFrame(frame)
          else {
            times.sort((a, b) => a - b)
            resolve({
              fps: Math.round((times.length * 1000) / (t - start)),
              p95ms: times[Math.floor(times.length * 0.95)].toFixed(1),
              over50ms: times.filter((x) => x > 50).length,
            })
          }
        }
        requestAnimationFrame(frame)
      }),
  )
  const now = await metrics()
  console.log(label, {
    ...frames,
    mainThreadMs: Math.round((now.TaskDuration - before.TaskDuration) * 1000),
    layouts: now.LayoutCount - before.LayoutCount,
    jsHeapMiB: (now.JSHeapUsedSize / 1048576).toFixed(1),
  })
}
try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await measure('4 residents')
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('botworld.save.v1'))
    for (let i = 4; i < 12; i++)
      g.bots.push({ ...g.bots[0], name: '居民' + i, id: 'test-' + i, agent: '', skin: i })
    localStorage.setItem('botworld.save.v1', JSON.stringify(g))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await measure('12 residents')
  await page.screenshot({ path: 'output/playwright/full.png' })
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('switch', { name: '环境动效' }).click()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await measure('12 residents, effects off')
} finally {
  await browser.close()
  await service.close()
  await rm(root, { recursive: true, force: true })
}
