// Runs against a temporary isolated bridge. No cloud agent, credentials or user save are used.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBridge } from '../server/index.mjs'

const root = await mkdtemp(join(tmpdir(), 'isle-ui-'))
const project = join(root, 'other project')
await mkdir(project)
const assistant = `
 const fs=require('node:fs')
 let s=''
 process.stdin.on('data',c=>s+=c).on('end',()=>{
  if(s==='wait')return setInterval(()=>{},60000)
  if(process.argv[1]==='edit')fs.writeFileSync('answer.txt',s)
  setTimeout(()=>console.log(JSON.stringify({type:'result',result:'来自小岛 '+s,usage:{input_tokens:1300,output_tokens:200}})),400)
 })
`
const registry = new Map([
  ['grokbot', { id: 'grokbot', name: 'Grok Bot', format: 'grokbot' }],
  [
    'codex',
    {
      id: 'codex',
      name: 'Codex',
      target: { file: process.execPath, prefix: [] },
      args: ['-e', assistant],
      editArgs: ['-e', assistant, 'edit'],
      format: 'jsonl',
    },
  ],
])
const roots = { codex: join(root, 'codex'), claude: join(root, 'claude') }
await Promise.all(Object.values(roots).map((x) => mkdir(x)))
const relay = join(root, 'scripts', 'grok-bot-bridge')
await mkdir(relay, { recursive: true })
await writeFile(join(relay, 'relay-turn.ts'), '')
const bridge = createBridge({
  workspace: root,
  home: root,
  roots,
  registry,
  timeout: 60000,
  ani: root,
  bun: { file: process.execPath, prefix: [] },
})
const port = await bridge.listen(0)
const app = 'http://127.0.0.1:' + port + '/'
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const errors = []
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => errors.push(e.message))
const dialog = page.locator('dialog')
const button = (name, root = page) => root.getByRole('button', { name, exact: true }).last()
const click = async (name) => button(name).click()
const inside = async (name) => button(name, dialog).click()
const close = () => inside('关闭')
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('botworld.save.v1')))
const wait = async (fn) => page.waitForFunction(fn)
const shot = async (name) => {
  await page.waitForTimeout(240)
  await page.screenshot({ path: 'output/playwright/check-' + name + '.png' })
}
async function dragBot(name, facility) {
  const source = await page.locator('button[aria-label="查看 ' + name + '"] .person').boundingBox()
  const dest = await button(facility).boundingBox()
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 12 })
  await page.waitForTimeout(160)
  await page.mouse.up()
}
try {
  await page.goto(app, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  assert.equal((await save()).bolt, 360)
  await dragBot('Claude', '面包店')
  await wait(() => JSON.parse(localStorage.getItem('botworld.save.v1')).bread === 7)
  assert.equal((await save()).bots[1].food, 94)
  await dragBot('Codex', '工作室')
  await dialog.getByLabel('任务内容').fill('任务一')
  await inside('切换目录')
  await dialog.getByLabel('工作目录').fill(project)
  await dialog.getByRole('checkbox').check()
  await inside('确认派发并允许修改')
  await dialog.getByText('来自小岛 任务一', { exact: true }).waitFor()
  await dialog.getByText('本次到账 +3 Bolt', { exact: true }).waitFor()
  assert.equal(await page.locator('.payout').textContent(), '+3 Bolt')
  assert.equal(await readFile(join(project, 'answer.txt'), 'utf8'), '任务一')
  assert.equal((await save()).bolt, 363)
  await close()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal((await save()).bolt, 363)
  await click('派任务')
  await dialog.getByLabel('任务内容').fill('wait')
  await inside('派发任务')
  await inside('取消任务')
  await dialog.getByText('Codex · 已取消', { exact: true }).waitFor()
  await close()
  await click('接入 Agent')
  await inside('绑定 ID')
  await dialog.getByLabel('Bot ID').fill('wrong-id')
  assert.ok(await button('保存绑定', dialog).isDisabled())
  await dialog.getByLabel('Bot ID').fill('01234567-1234-1234-1234-123456789abc')
  await inside('保存绑定')
  await dialog.getByText('已保存 ID · 尾号 789abc').waitFor()
  await inside('管理绑定')
  await inside('解除绑定')
  await button('绑定 ID', dialog).waitFor()
  assert.equal(bridge.tasks.tasks.length, 2)
  console.log('PASS local Ani relay bind, validate, unbind without dispatch')
  await inside('开启监听')
  await dialog.getByText('停止监听').waitFor()
  await writeFile(
    join(roots.codex, 'test.jsonl'),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: { total_token_usage: { total_tokens: 1550 }, last_token_usage: { total_tokens: 1550 } },
      },
    }) + '\n',
  )
  await bridge.monitor.scan()
  await wait(() => JSON.parse(localStorage.getItem('botworld.save.v1')).bolt === 366)
  await inside('停止监听')
  await dialog.getByText('开启监听').waitFor()
  await close()
  console.log('PASS carry, task, custom project, credits, refresh, cancellation, monitor')
  await click('建造')
  await dialog.getByText('樱花树').click()
  await click('地块 7')
  await shot('place')
  await page.locator('.build-strip .primary').click()
  assert.equal((await save()).bolt, 281)
  await click('樱花树')
  await inside('移动')
  await click('地块 8')
  await insideOrStrip()
  assert.equal((await save()).placed[0].slot, 7)
  await click('樱花树')
  await inside('收回背包')
  await click('背包')
  await dialog.getByText('樱花树').click()
  await click('地块 7')
  await insideOrStrip()
  assert.equal((await save()).bolt, 281)
  await click('岛屿地图')
  await dialog.locator('.destination').nth(2).click()
  await page.locator('.meadow').waitFor()
  assert.equal((await save()).bolt, 21)
  await shot('meadow')
  await click('回主岛')
  await click('居民')
  await dialog.locator('.entry').last().click()
  await inside('送到纪念园')
  await inside('确认送别')
  await click('纪念园')
  await inside('接回')
  assert.equal((await save()).bots.filter((b) => !b.retired).length, 4)
  await click('岛民手册')
  await dialog.getByRole('button', { name: '领取' }).first().click()
  assert.equal((await save()).bread, 10)
  await close()
  await click('背包')
  await inside('查看图鉴')
  await dialog.getByText('抛竿', { exact: true }).first().waitFor()
  await shot('fish')
  await close()
  await click('游乐场')
  await inside('玩记忆挑战')
  await page.evaluate(() => {
    window.priorRandom = Math.random
    Math.random = () => 0.1
  })
  await inside('开始挑战')
  await shot('memory')
  for (let length = 3; length <= 6; length++) {
    await dialog.getByText('轮到你了，按顺序点它们').waitFor()
    for (let n = 0; n < length; n++) await page.keyboard.press('1')
  }
  await dialog.getByText('全对！四轮都通过了').waitFor()
  assert.equal((await save()).bread, 12)
  await page.evaluate(() => {
    Math.random = window.priorRandom
    delete window.priorRandom
  })
  await close()
  console.log('PASS memory game, keyboard input and reward')
  console.log('PASS building, storage, island, retirement, return, mail, fishing')
  // Seed funds in this disposable browser only. The exchange path above
  // runs against the actual bridge and the initial wallet without seeding.
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('botworld.save.v1'))
    g.bolt = 1000
    localStorage.setItem('botworld.save.v1', JSON.stringify(g))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await click('岛屿地图')
  await dialog.locator('.destination').nth(2).click()
  await click('建造')
  await dialog.getByText('风车磨坊').click()
  await click('地块 3')
  await insideOrStrip()
  await page.locator('.ready-flag').waitFor()
  await click('风车磨坊')
  await inside('取面包')
  assert.equal((await save()).bread, 15)
  await page.locator('.ready-flag').waitFor({ state: 'hidden' })
  await click('风车磨坊')
  await dialog.getByRole('button', { name: /^升级/ }).click()
  await dialog.getByText('风车磨坊 · Lv.2').waitFor()
  assert.equal((await save()).bolt, 720)
  assert.equal((await save()).levels[8], 2)
  await close()
  await click('回主岛')
  console.log('PASS production, harvesting, upgrades and payment')
  for (const [width, height] of [
    [320, 600],
    [390, 844],
    [844, 390],
    [1366, 768],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.reload({ waitUntil: 'networkidle' })
    for (const name of ['居民', '任务', '派任务', '建造', '背包', '设置', '岛屿地图']) {
      await click(name)
      assert.ok(
        await dialog.evaluate(
          (d) =>
            d.scrollWidth <= d.clientWidth + 1 &&
            d.querySelector('.panel-body').scrollWidth <= d.querySelector('.panel-body').clientWidth + 1,
        ),
        width + ' overflow ' + name,
      )
      await close()
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight))
    console.log('PASS panels ' + width + 'x' + height)
  }
  assert.deepEqual(errors, [])
  const touch = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  touch.on('pageerror', (e) => errors.push(e.message))
  await touch.goto(app, { waitUntil: 'networkidle' })
  const cdp = await touch.context().newCDPSession(touch)
  const sendTouch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ id, x, y })) })
  const worldPosition = () => touch.locator('.world').boundingBox()
  const initial = await worldPosition()
  await sendTouch('touchStart', [[320, 574]])
  await sendTouch('touchMove', [[270, 574]])
  await sendTouch('touchMove', [[70, 570]])
  await sendTouch('touchEnd', [])
  await touch.waitForTimeout(400)
  assert.ok((await worldPosition()).x < initial.x - 150, 'horizontal touch pan')
  await button('地图回正', touch).tap()
  await touch.waitForTimeout(350)
  const position = await worldPosition()
  assert.ok(Math.abs(position.x - initial.x) < 2)
  await sendTouch('touchStart', [
    [140, 574],
    [250, 574],
  ])
  await sendTouch('touchMove', [
    [80, 574],
    [300, 574],
  ])
  await sendTouch('touchEnd', [])
  await touch.waitForTimeout(400)
  assert.ok((await worldPosition()).width > initial.width * 1.4, 'two-finger zoom')
  await button('地图回正', touch).tap()
  await touch.waitForTimeout(350)
  await button('派任务', touch).tap()
  await touch.getByLabel('任务内容').fill('手机任务')
  await button('派发任务', touch).tap()
  await touch.getByText('来自小岛 手机任务', { exact: true }).waitFor()
  await button('关闭', touch).tap()
  await touch.close()
  assert.deepEqual(errors, [])
  console.log('PASS touch pan, pinch zoom, reset and dispatch')
} catch (e) {
  console.log('Failed at', page.url(), errors, (await page.locator('body').innerText()).slice(-600))
  await shot('failure')
  throw e
} finally {
  await browser.close()
  await bridge.close()
  await rm(root, { recursive: true, force: true })
}
async function insideOrStrip() {
  await page.locator('.build-strip .primary').click()
}
