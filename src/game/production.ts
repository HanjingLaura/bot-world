import { day, markDaily, type Game, type Placed } from './model'
import { goods } from './catalog'

export const perks: Record<number, { label: string; desc: string; minutes: number[]; icon: number }> = {
  8: { label: '取面包', desc: '烤好 3 个牛角包。', minutes: [30, 20, 10], icon: 6 },
  9: { label: '采草药', desc: '全体居民恢复 20 点健康。', minutes: [20, 15, 10], icon: 11 },
  10: { label: '开野餐会', desc: '全体居民恢复 25 点心情和 10 点饱腹。', minutes: [15, 10, 5], icon: 7 },
  11: { label: '观星', desc: '夜间可以发现一件随机装饰。', minutes: [1440, 720, 360], icon: 4 },
}
export function facility(g: Game, i: number) {
  const level = g.levels[i] || 1
  const { minutes } = perks[i]
  return {
    level,
    duration: minutes[level - 1],
    next: minutes[level],
    price: level < minutes.length ? goods[i].price * level : 0,
  }
}
export function upgrade(g: Game, p: Placed, now: number) {
  if (!perks[p.item] || !g.placed.includes(p)) return g
  const { price, next, level, duration } = facility(g, p.item)
  if (!price || g.bolt < price) return g
  const remaining = readyIn(g, p, now)
  return {
    ...g,
    xp: g.xp + 20,
    bolt: g.bolt - price,
    levels: { ...g.levels, [p.item]: level + 1 },
    cooldowns: { ...g.cooldowns, [p.item]: now + Math.ceil((remaining * next) / duration) },
  }
}
export function readyIn(g: Game, p: Placed, now: number) {
  return Math.max(0, (g.cooldowns[p.item] ?? 0) - now)
}
export function harvest(g: Game, p: Placed, now: number, night: boolean, random = Math.random()) {
  const perk = perks[p.item]
  if (!perk || !g.placed.includes(p) || readyIn(g, p, now) > 0 || (p.item === 11 && !night)) return null
  const { duration } = facility(g, p.item)
  const next = markDaily(
    { ...g, xp: g.xp + 5, cooldowns: { ...g.cooldowns, [p.item]: now + duration * 60_000 } },
    2,
    day(new Date(now)),
  )
  let message = ''
  if (p.item === 8) {
    next.bread += 3
    message = '牛角包 +3'
  } else if (p.item === 9) {
    next.bots = g.bots.map((b) => (b.retired ? b : { ...b, health: Math.min(100, b.health + 20) }))
    message = '全员健康 +20'
  } else if (p.item === 10) {
    next.bots = g.bots.map((b) =>
      b.retired ? b : { ...b, mood: Math.min(100, b.mood + 25), food: Math.min(100, b.food + 10) },
    )
    message = '野餐结束，心情 +25，饱腹 +10'
  } else {
    const i = Math.floor(random * 8)
    next.items = g.items.slice()
    next.items[i]++
    message = '在星光中发现了' + goods[i].name
  }
  return { next, message }
}
