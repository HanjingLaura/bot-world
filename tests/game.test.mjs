import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addDiary,
  bondLevel,
  build,
  buyTreat,
  care,
  catchFish,
  claimDaily,
  collect,
  deleteSnippet,
  exportSave,
  expressTreat,
  feedAllBread,
  feedTreat,
  giveFlower,
  hungry,
  ill,
  importSave,
  islandCharm,
  makeWish,
  markDaily,
  petBot,
  retireBot,
  saveSnippet,
  startGame,
  sync,
  tick,
  unlock,
} from '../src/game/model.ts'
import {
  advanceBake,
  bakePrize,
  DAILY_FREE_BAKES,
  heatPointer,
  pullTray,
  startBake,
} from '../src/game/baking.ts'
import { Walker, route, network } from '../src/world/routes.ts'
import { facility, harvest, readyIn, upgrade } from '../src/game/production.ts'
import { begin, repeat, memoryPrize } from '../src/game/memory.ts'

const bridge = (totalTokens, tasks = [], workspace = 'test') => ({ totalTokens, tasks, workspace })
const task = (id, status = 'completed', total = 0, endedAt = 1) => ({
  id,
  status,
  agentId: 'codex',
  usage: { total },
  endedAt,
})
test('task receipts share the token remainder and only issue credit once on concurrent completion', () => {
  const first = sync(startGame(), bridge(420))
  const tasks = [
    task('new', 'completed', 601, 30),
    task('old', 'completed', 20, 10),
    task('part', 'cancelled', 390, 20),
  ]
  const next = sync(first, bridge(1531, tasks))
  assert.equal(next.bolt, 363)
  assert.deepEqual(next.receipts, { old: 0, part: 0, new: 2 })
  assert.equal(next.bots[0].jobs, 2)
  assert.equal(sync(next, bridge(1531, tasks)), next)
  const later = sync(next, bridge(2000, [task('one', 'completed', 469, 40), ...tasks]))
  assert.equal(later.receipts.one, 1)
  assert.equal(later.bolt, 364)
})
test('memory game locks during cues, checks input and awards once a day', () => {
  let r = begin([], () => 0)
  assert.equal(repeat(r, 0), r)
  assert.equal(repeat({ ...r, stage: 'repeat' }, 1).stage, 'lost')
  for (let size = 3; size <= 6; size++) {
    assert.equal(r.pattern.length, size)
    r = { ...r, stage: 'repeat' }
    for (const i of r.pattern) r = repeat(r, i)
  }
  assert.equal(r.stage, 'won')
  const g = memoryPrize(startGame(), 'today')
  assert.equal(memoryPrize(g, 'today'), g)
  assert.equal(memoryPrize(g, 'tomorrow').bread, 12)
})
test('upgrades keep production progress and persist through storage without exceeding level three', () => {
  const built = build(unlock({ ...startGame(), bolt: 1000 }), { area: 'meadow', slot: 0, item: 8 })
  const mill = built.placed[0]
  assert.equal(facility(built, 8).duration, 30)
  const busy = harvest(built, mill, 0, false).next
  const half = 15 * 60000
  const two = upgrade(busy, mill, half)
  assert.equal(two.bolt, 460)
  assert.equal(readyIn(two, mill, half), 10 * 60000)
  const three = upgrade(two, mill, half)
  assert.equal(readyIn(three, mill, half), 5 * 60000)
  assert.equal(three.bolt, 180)
  assert.equal(upgrade(three, mill, half), three)
  const again = build(collect(three, mill), { ...mill, slot: 1 })
  assert.equal(facility(again, 8).level, 3)
  assert.equal(harvest(again, again.placed[0], half + 1, false), null)
  const ready = harvest(again, again.placed[0], 20 * 60000, false).next
  assert.equal(readyIn(ready, again.placed[0], 20 * 60000), 10 * 60000)
  const poor = { ...built, bolt: 139 }
  assert.equal(upgrade(poor, mill, half), poor)
})

test('buildings give non-token rewards, moving one cannot reset its timer', () => {
  let g = unlock({ ...startGame(), bolt: 1000 })
  g = build(g, { item: 8, slot: 0, area: 'meadow' })
  const mill = g.placed[0]
  const { next } = harvest(g, mill, 1000, false)
  assert.equal(next.bread, 11)
  const moved = build(next, { ...mill, slot: 2 }, mill)
  assert.equal(harvest(moved, moved.placed[0], 1100, true), null)
  const island = build(moved, { item: 11, slot: 3, area: 'meadow' })
  const scope = island.placed[1]
  assert.equal(harvest(island, scope, 2000, false), null)
  assert.equal(harvest(island, scope, 2000, true, 0.5).next.items[4], 1)
  assert.equal(island.bolt, 400)
})
test('only redeem confirmed token deltas, carry remainders across service restarts and workspaces', () => {
  let g = startGame()
  g = sync(g, bridge(499, [task('job', 'running')]))
  assert.equal(g.bolt, 360)
  g = sync(g, bridge(1501, [task('job')]))
  assert.equal(g.bolt, 363)
  assert.equal(g.bots[0].jobs, 1)
  const same = sync(g, bridge(1501, [task('job')]))
  assert.equal(same, g)
  assert.equal(sync(g, bridge(20, [])), g)
  g = sync(g, bridge(499, [task('x', 'cancelled')], 'elsewhere'))
  assert.equal(g.bolt, 364)
  assert.equal(g.tokens, 2000)
  assert.equal(g.bots[0].jobs, 1)
})
test('hunger and illness block working, treatment restores health after 30s, no involuntary retirement', () => {
  let g = startGame(0)
  for (let i = 0; i < 6; i++) g = sync(g, bridge(0, [task('job' + i)]))
  assert.equal(hungry(g.bots[0]), true)
  assert.equal(ill(g.bots[0]), true)
  g = care(g, 'blue', 'treat', 0)
  assert.equal(tick(g, 29000).bots[0].health, g.bots[0].health)
  assert.equal(care(g, 'blue', 'meal', 1000), g)
  g = tick(g, 30000)
  assert.equal(g.bots[0].health, 100)
  g = care(g, 'blue', 'meal', 30001)
  assert.equal(g.bread, 7)
  assert.equal(hungry(g.bots[0]), false)
  assert.equal(tick(g, 5e12).bots[0].retired, 0)
})
test('placement charges once, rejects occupied plots, moving and storing preserve ownership', () => {
  let g = startGame()
  const p = { area: 'map', item: 4, slot: 1 }
  g = build(g, p)
  assert.equal(g.bolt, 275)
  assert.equal(build(g, p), g)
  g = build(g, { ...p, slot: 2 }, g.placed[0])
  assert.equal(g.bolt, 275)
  g = collect(g, g.placed[0])
  assert.equal(g.items[4], 1)
  g = build(g, p)
  assert.equal(g.items[4], 0)
  assert.equal(g.bolt, 275)
  assert.equal(build(g, { area: 'meadow', item: 9, slot: 2 }), g)
  g = unlock(g)
  assert.equal(g.unlocked, true)
  assert.equal(g.bolt, 15)
  assert.equal(build(g, { area: 'meadow', item: 9, slot: 2 }), g)
  assert.equal(unlock(g), g)
})
test('fishing awards food and progress without simulated usage', () => {
  let g = startGame()
  for (let i = 0; i < 8; i++) g = catchFish(g, i)
  assert.equal(g.bread, 16)
  assert.ok(g.goals.includes(6))
  assert.equal(g.tokens, 0)
  assert.equal(g.bolt, 360)
})
test('four simultaneous workers have separate spots with room for activity labels on both islands', () => {
  for (const area of ['map', 'meadow']) {
    const team = Array.from({ length: 4 }, (_, i) => new Walker(area, i))
    for (let i = 0; i < 660; i++) {
      for (const w of team) {
        const taken = new Set(
          team.filter((other) => w !== other).map((other) => other.path.at(-1) ?? other.spot),
        )
        w.advance(0.02, 'work', taken)
      }
    }
    const xs = team.map((w) => w.x).sort((a, b) => a - b)
    assert.ok(team.every((w) => !w.path.length))
    assert.ok(xs.slice(1).every((x, i) => x - xs[i] >= 150))
  }
})

test('all graph points reachable and walkers run to destinations during activity changes', () => {
  for (const [area, graph] of Object.entries(network)) {
    graph.nodes.forEach((_, i) => {
      if (i) assert.equal(route(graph, 0, i).at(-1), i)
    })
    const w = new Walker(area, 0)
    for (let i = 0; i < 900; i++) w.advance(0.02, i < 42 ? 'play' : 'meal', new Set())
    assert.equal(w.path.length, 0)
    assert.equal(w.spot, area === 'map' ? 12 : 7)
  }
})

test('bond progression grants fatigue discount at Lv.4+, petting obeys cooldown, zero fake bolts', () => {
  let g = startGame(0)
  const first = petBot(g, 'blue', 100_000)
  assert.equal(first.cooled, false)
  assert.equal(first.next.bots[0].bond, 3)
  assert.equal(first.next.bots[0].mood, 93)
  assert.equal(first.next.bolt, 360)
  assert.equal(first.next.tokens, 0)
  const second = petBot(first.next, 'blue', 120_000)
  assert.equal(second.cooled, true)
  assert.equal(second.next, first.next)
  const after = petBot(first.next, 'blue', 165_000)
  assert.equal(after.cooled, false)
  assert.equal(after.next.bots[0].bond, 6)

  assert.equal(bondLevel(0).level, 1)
  assert.equal(bondLevel(120).level, 4)
  assert.equal(bondLevel(320).isMax, true)

  const veteran = {
    ...startGame(0),
    bots: startGame(0).bots.map((b, i) => (i === 0 ? { ...b, bond: 120, health: 100, mood: 85 } : b)),
  }
  const done = sync(veteran, bridge(500, [task('v1', 'completed', 500, 10)]))
  assert.equal(done.bots[0].mood, 75)
  assert.equal(done.bots[0].health, 92)
  assert.equal(done.bots[0].tokens, 500)
  assert.equal(done.bolt, 361)
})

test('treats, feedAllBread, expressTreat, memorial epitaph/flowers, daily quests, and save import/export', () => {
  let g = startGame(0)
  g = buyTreat(g, 'latte')
  g = buyTreat(g, 'cake')
  assert.equal(g.bolt, 330)
  assert.deepEqual(g.treats, { latte: 1, cake: 1 })
  g = feedTreat(g, 'cat', 'latte', 1000)
  assert.equal(g.treats.latte, 0)
  assert.equal(g.bots[1].food, 74)
  assert.equal(g.bots[1].mood, 100)
  g = feedTreat(g, 'cat', 'cake', 2000)
  assert.equal(g.treats.cake, 0)

  const hungryGame = {
    ...g,
    bread: 2,
    bots: g.bots.map((b, i) => (i === 0 ? { ...b, food: 10 } : i === 1 ? { ...b, food: 25 } : b)),
  }
  const bulk = feedAllBread(hungryGame, 3000, new Set())
  assert.equal(bulk.fed, 2)
  assert.equal(bulk.next.bread, 0)
  assert.equal(bulk.next.bots[0].food, 50)
  assert.equal(bulk.next.bots[1].food, 65)

  const sick = { ...g, bots: g.bots.map((b, i) => (i === 0 ? { ...b, health: 30 } : b)) }
  const rushed = expressTreat(sick, 'blue', 1000)
  assert.equal(rushed.bolt, sick.bolt - 10)
  assert.equal(tick(rushed, 5999).bots[0].health, 30)
  assert.equal(tick(rushed, 6000).bots[0].health, 100)

  const retired = retireBot(rushed, 'bunny', '  再见小兔  ', 9000)
  assert.equal(retired.bots[3].epitaph, '再见小兔')
  const flowered = giveFlower(retired, 'bunny')
  assert.equal(flowered.bots[3].flowers, 1)

  const q = markDaily(markDaily(startGame(0), 0, 'd1'), 1, 'd1')
  const c0 = claimDaily(q, 0, 'd1')
  assert.equal(c0.bread, 9)
  assert.equal(c0.bolt, 360)
  assert.equal(c0.tokens, 0)
  assert.equal(claimDaily(c0, 0, 'd1'), c0)
  const c1 = claimDaily(c0, 1, 'd1')
  assert.equal(c1.treats.latte, 1)
  assert.equal(c1.bolt, 360)

  const raw = exportSave(flowered)
  const loaded = importSave(raw)
  assert.ok(loaded)
  assert.equal(loaded.bots[3].epitaph, '再见小兔')
  assert.equal(importSave('not-json'), null)
  assert.equal(importSave(JSON.stringify({ bots: [], items: [] })), null)
})

test('baking mini-game evaluates trays, enforces daily free quota, awards zero fake bolts', () => {
  let r = startBake(() => 0.5)
  assert.equal(r.phase, 'baking')
  const targetMs = r.center * 1480
  r = advanceBake(r, targetMs)
  assert.ok(Math.abs(heatPointer(r) - r.center) < 0.01)
  r = pullTray(r, () => 0.5)
  assert.equal(r.results[0], 'perfect')
  r = pullTray(advanceBake(r, r.center * (1480 - 150)), () => 0.5)
  assert.equal(r.results[1], 'perfect')
  r = pullTray(advanceBake(r, r.center * (1480 - 300)), () => 0.5)
  assert.equal(r.phase, 'done')
  assert.deepEqual(r.results, ['perfect', 'perfect', 'perfect'])

  let g = startGame(0)
  const first = bakePrize(g, r.results, 'd1')
  assert.equal(first.breadGain, 3)
  assert.equal(first.perfectBonus, true)
  assert.equal(first.remaining, DAILY_FREE_BAKES - 1)
  assert.equal(first.next.bolt, 360)
  assert.equal(first.next.tokens, 0)
  assert.equal(first.next.treats.latte, 1)
  assert.equal(first.next.treats.cake, 1)
  g = first.next
  g = bakePrize(g, ['good', 'burn', 'good'], 'd1').next
  assert.equal(g.bread, 13)
  g = bakePrize(g, ['good', 'good', 'good'], 'd1').next
  assert.equal(g.bread, 16)
  const capped = bakePrize(g, ['perfect', 'perfect', 'perfect'], 'd1')
  assert.equal(capped.breadGain, 0)
  assert.equal(capped.next, g)

  const burned = pullTray(
    startBake(() => 0.9),
    () => 0.5,
  )
  assert.equal(burned.results[0], 'burn')
})

test('daily wish, charm score, diary cap, snippets, and round-2 save import/export', () => {
  let g = startGame(0)
  const w0 = makeWish(g, 'w1', 0.1)
  assert.equal(w0.already, false)
  assert.equal(w0.next.bread, 10)
  assert.equal(w0.next.bolt, 360)
  assert.equal(w0.next.tokens, 0)
  assert.ok(w0.next.diary.length >= 1)
  assert.equal(makeWish(w0.next, 'w1', 0.5).already, true)
  assert.equal(makeWish(g, 'w2', 0.4).next.treats.latte, 1)
  assert.equal(makeWish(g, 'w3', 0.9).next.bots[3].mood, 78)

  const baseCharm = islandCharm(g)
  const grown = build(unlock({ ...g, bolt: 500 }), { area: 'map', slot: 0, item: 4 })
  assert.ok(islandCharm(grown).score > baseCharm.score)

  let diaryGame = g
  for (let i = 0; i < 45; i++) diaryGame = addDiary(diaryGame, 'entry-' + i, i)
  assert.equal(diaryGame.diary.length, 36)
  assert.equal(diaryGame.diary[0].text, 'entry-44')

  let snipGame = saveSnippet(g, '巡检', '请巡检当前目录')
  assert.equal(snipGame.snippets.length, 1)
  const snipId = snipGame.snippets[0].id
  snipGame = { ...snipGame, weather: 'rain', bgm: true }
  const roundtrip = importSave(exportSave(snipGame))
  assert.equal(roundtrip.weather, 'rain')
  assert.equal(roundtrip.bgm, true)
  assert.equal(roundtrip.snippets.length, 1)
  assert.equal(deleteSnippet(roundtrip, snipId).snippets.length, 0)
})
