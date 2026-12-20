import { addDiary, day, markDaily, type Game } from './model'

export const TOTAL_TRAYS = 3
export const DAILY_FREE_BAKES = 3

export type BakeResult = 'perfect' | 'good' | 'burn'
export type BakeRound = {
  phase: 'ready' | 'baking' | 'done'
  tray: number
  age: number
  center: number
  results: BakeResult[]
}

export const initialBake: BakeRound = {
  phase: 'ready',
  tray: 0,
  age: 0,
  center: 0.5,
  results: [],
}

export function heatPointer(round: BakeRound) {
  const t = round.age / (1480 - round.tray * 150)
  return 1 - Math.abs((t % 2) - 1)
}

export function bakeZone(tray: number) {
  return {
    good: 0.17 - tray * 0.015,
    perfect: 0.055 - tray * 0.004,
  }
}

export function startBake(random = Math.random): BakeRound {
  return {
    phase: 'baking',
    tray: 0,
    age: 0,
    center: 0.34 + random() * 0.32,
    results: [],
  }
}

export function advanceBake(r: BakeRound, ms: number): BakeRound {
  if (r.phase !== 'baking') return r
  return { ...r, age: r.age + ms }
}

export function pullTray(r: BakeRound, random = Math.random): BakeRound {
  if (r.phase !== 'baking') return r
  const dist = Math.abs(heatPointer(r) - r.center)
  const zone = bakeZone(r.tray)
  const outcome: BakeResult = dist <= zone.perfect ? 'perfect' : dist <= zone.good ? 'good' : 'burn'
  const results = [...r.results, outcome]
  if (results.length >= TOTAL_TRAYS) {
    return { ...r, phase: 'done', results }
  }
  return {
    phase: 'baking',
    tray: r.tray + 1,
    age: 0,
    center: 0.3 + random() * 0.4,
    results,
  }
}

export function bakePrize(g: Game, results: BakeResult[], today = day()) {
  const baked = results.filter((x) => x !== 'burn').length
  const allPerfect = results.length === TOTAL_TRAYS && results.every((x) => x === 'perfect')
  const used = g.bakesDate === today ? (g.bakesToday ?? 0) : 0
  if (used >= DAILY_FREE_BAKES) {
    return { next: g, breadGain: 0, perfectBonus: false, remaining: 0 }
  }
  const treats = { latte: g.treats?.latte ?? 0, cake: g.treats?.cake ?? 0 }
  let next: Game = {
    ...g,
    bread: g.bread + baked,
    xp: g.xp + baked * 4,
    bakesDate: today,
    bakesToday: used + 1,
  }
  next = markDaily(next, 1, today)
  let perfectBonus = false
  if (allPerfect && g.bakeDay !== today) {
    perfectBonus = true
    treats.latte += 1
    treats.cake += 1
    next = {
      ...next,
      treats,
      xp: next.xp + 30,
      bakeDay: today,
    }
    next = addDiary(next, '在烘焙坊烤出满分牛角包！')
  }
  return {
    next,
    breadGain: baked,
    perfectBonus,
    remaining: Math.max(0, DAILY_FREE_BAKES - (used + 1)),
  }
}
