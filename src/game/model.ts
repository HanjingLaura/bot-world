import { goods, islandPrice, plots, rate, type Area } from './catalog'
import type { Bridge, Task } from '../agents/types'
export type Activity = 'play' | 'meal' | 'treat' | 'nap' | 'fish'
export type Bot = {
  id: string
  name: string
  skin: number
  agent: string
  food: number
  health: number
  mood: number
  jobs: number
  retired: number
  act?: Activity
  until: number
  bond?: number
  tokens?: number
  joinedAt?: number
  epitaph?: string
  flowers?: number
  lastPet?: number
}
export type Treats = { latte: number; cake: number }
export type DailyState = { day: string; done: number[]; claimed: number[] }
export type WeatherMode = 'clear' | 'petals' | 'rain'
export type DiaryEntry = { at: number; text: string }
export type PromptSnippet = { id: string; label: string; text: string }
export type Placed = { area: Area; slot: number; item: number }
export type Game = {
  name: string
  bots: Bot[]
  bread: number
  bolt: number
  xp: number
  tokens: number
  updated: number
  credits: Record<string, number>
  settled: string[]
  receipts: Record<string, number>
  counts: number[]
  unlocked: boolean
  items: number[]
  placed: Placed[]
  goals: number[]
  claimed: number[]
  gift: string
  cooldowns: Record<number, number>
  levels: Record<number, number>
  memoryDay?: string
  treats?: Treats
  daily?: DailyState
  weather?: WeatherMode
  bgm?: boolean
  wishDay?: string
  bakeDay?: string
  bakesDate?: string
  bakesToday?: number
  diary?: DiaryEntry[]
  snippets?: PromptSnippet[]
  sound: boolean
  effects: boolean
  labels: boolean
  theme: 'day' | 'night' | 'auto'
}
export function addDiary(g: Game, text: string, at = Date.now()): Game {
  const prev = Array.isArray(g.diary) ? g.diary : []
  return { ...g, diary: [{ at, text }, ...prev].slice(0, 36) }
}
const charmThresholds = [0, 120, 280, 500, 800]
const charmRanks = ['宁静礁石', '阳光小港', '繁花小镇', '机械乐园', '传说浮空岛']
export function islandCharm(g: Game) {
  const uniquePlaced = new Set(g.placed.map((p) => p.item)).size
  const upgradeScore = Object.values(g.levels).reduce((sum, lvl) => sum + Math.max(0, (lvl || 1) - 1) * 35, 0)
  const fishScore = g.counts.filter(Boolean).length * 20
  const bondScore = live(g).reduce((sum, b) => sum + bondLevel(b.bond).level * 15, 0)
  const score =
    uniquePlaced * 25 + g.placed.length * 10 + upgradeScore + fishScore + (g.unlocked ? 80 : 0) + bondScore
  let index = 0
  while (index < charmThresholds.length - 1 && score >= charmThresholds[index + 1]) index++
  return {
    score,
    rank: charmRanks[index],
    nextScore: index === charmThresholds.length - 1 ? 0 : charmThresholds[index + 1],
  }
}
export function makeWish(
  g: Game,
  today = day(),
  random = Math.random(),
): { next: Game; fortune: string; rewardText: string; already: boolean } {
  if (g.wishDay === today) return { next: g, fortune: '', rewardText: '', already: true }
  const roll = Math.floor(Math.min(0.9999, Math.max(0, random)) * 3)
  let next: Game = { ...g, wishDay: today, xp: g.xp + 15 }
  let fortune = ''
  let rewardText = ''
  if (roll === 0) {
    fortune = '大吉 · 代码一遍过'
    rewardText = '牛角包 × 2，经验 +15'
    next.bread += 2
  } else if (roll === 1) {
    fortune = '中吉 · 灵感如泉涌'
    rewardText = '抹茶拿铁 × 1，经验 +15'
    next.treats = { latte: (g.treats?.latte ?? 0) + 1, cake: g.treats?.cake ?? 0 }
  } else {
    fortune = '吉 · 诸事顺遂'
    rewardText = '全员心情 +20，经验 +15'
    next.bots = g.bots.map((b) => (b.retired ? b : { ...b, mood: Math.min(100, b.mood + 20) }))
  }
  next = markDaily(next, 1, today)
  next = addDiary(next, '许愿池抽到「' + fortune + '」')
  return { next, fortune, rewardText, already: false }
}
export function saveSnippet(g: Game, label: string, text: string): Game {
  const cleanLabel = label.trim().slice(0, 12)
  const cleanText = text.trim().slice(0, 4000)
  if (!cleanLabel || !cleanText) return g
  const prev = Array.isArray(g.snippets) ? g.snippets : []
  const item: PromptSnippet = {
    id: crypto.randomUUID(),
    label: cleanLabel,
    text: cleanText,
  }
  return { ...g, snippets: [item, ...prev].slice(0, 8) }
}
export function deleteSnippet(g: Game, id: string): Game {
  const prev = Array.isArray(g.snippets) ? g.snippets : []
  return { ...g, snippets: prev.filter((s) => s.id !== id) }
}
export const bondThresholds = [0, 30, 70, 120, 200, 320]
export const bondTitles = ['见习萌新', '岛上新星', '得力助手', '资深工匠', '首席搭档', '岛屿传奇']
export function bondLevel(bond = 0) {
  const safe = Math.max(0, bond)
  let index = 0
  while (index < bondThresholds.length - 1 && safe >= bondThresholds[index + 1]) index++
  const isMax = index === bondThresholds.length - 1
  const floor = bondThresholds[index]
  return {
    level: index + 1,
    title: bondTitles[index],
    current: isMax ? 0 : safe - floor,
    next: isMax ? 0 : bondThresholds[index + 1] - floor,
    isMax,
  }
}
export const botTraits: { label: string; petLines: string[] }[] = [
  { label: '星海旅人', petLines: ['风帆已升好，今天也一起出发吧～', '灯塔在闪，灵感也在闪！'] },
  { label: '午睡专家', petLines: ['呼噜噜…再摸一下我就继续干活！', '阳光暖烘烘的，好舒服喵～'] },
  { label: '森系绿手指', petLines: ['芽芽悄悄长高了一厘米呢！', '听，花瓣落在石灯笼上了～'] },
  { label: '甜品鉴赏家', petLines: ['牛角包配海风，满分！', '耳朵抖了抖，被你夸开心啦～'] },
  { label: '机甲工匠', petLines: ['螺丝都拧紧啦，随时可以开工！', '扳手就位，效率 +10%！'] },
  { label: '暖心应援官', petLines: ['给你比个大大桃心！', '今天也辛苦啦，记得喝水哦～'] },
  { label: '暗夜疾行', petLines: ['唰——任务交给我，悄无声息搞定。', '围巾被海风吹起来啦！'] },
  { label: '元气值班员', petLines: ['体温正常，活力满满！', '记得劳逸结合，我随时照看大家～'] },
  { label: '雨季小歌手', petLines: ['荷叶伞借你一半，呱～', '潮湿的海风很适合写代码呢！'] },
  { label: '露营达人', petLines: ['篝火和棉花糖都准备好了！', '走累了就到我这里靠一会儿吧～'] },
  { label: '烘焙主厨', petLines: ['刚出炉的牛角包，香喷喷！', '今天的火候刚刚好～'] },
  { label: '竹林哲学家', petLines: ['慢慢来，有时反而更快哦。', '来片小竹叶，陪你思考一会儿～'] },
]
export function botTrait(b: Bot) {
  return botTraits[((b.skin % botTraits.length) + botTraits.length) % botTraits.length]
}
export type TreatKind = 'bread' | 'latte' | 'cake'
export const treatCatalog: Record<
  TreatKind,
  { name: string; price: number; food: number; mood: number; health: number; bond: number; desc: string }
> = {
  bread: { name: '牛角包', price: 8, food: 40, mood: 0, health: 0, bond: 5, desc: '饱腹 +40，亲密 +5' },
  latte: {
    name: '抹茶拿铁',
    price: 12,
    food: 20,
    mood: 28,
    health: 0,
    bond: 8,
    desc: '饱腹 +20，心情 +28，亲密 +8',
  },
  cake: {
    name: '草莓蛋糕',
    price: 18,
    food: 35,
    mood: 25,
    health: 18,
    bond: 12,
    desc: '饱腹 +35，心情 +25，健康 +18',
  },
}
export const dailyQuests = [
  { label: '照料一位居民', hint: '摸摸头、喂食或治疗', reward: '牛角包 × 1', xp: 10 },
  { label: '享受岛上休闲', hint: '玩滑梯、钓鱼或记忆挑战', reward: '抹茶拿铁 × 1', xp: 15 },
  { label: '建设小岛或完成任务', hint: '放置装饰、收获或完成任务', reward: '草莓蛋糕 × 1', xp: 20 },
]
export const storageKey = 'botworld.save.v1'
export const day = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-')
export function markDaily(g: Game, idx: number, today = day()): Game {
  if (idx < 0 || idx >= dailyQuests.length) return g
  const cur = g.daily?.day === today ? g.daily : { day: today, done: [], claimed: [] }
  if (cur.done.includes(idx)) return g.daily === cur ? g : { ...g, daily: cur }
  return { ...g, daily: { ...cur, done: [...cur.done, idx] } }
}
export function claimDaily(g: Game, idx: number, today = day()): Game {
  const cur = g.daily?.day === today ? g.daily : { day: today, done: [], claimed: [] }
  if (!cur.done.includes(idx) || cur.claimed.includes(idx)) return g
  const quest = dailyQuests[idx]
  if (!quest) return g
  const treats = { latte: g.treats?.latte ?? 0, cake: g.treats?.cake ?? 0 }
  let bread = g.bread
  if (idx === 0) bread += 1
  else if (idx === 1) treats.latte += 1
  else treats.cake += 1
  return {
    ...g,
    bread,
    treats,
    xp: g.xp + quest.xp,
    daily: { ...cur, claimed: [...cur.claimed, idx] },
  }
}
export function resident(
  name: string,
  skin: number,
  agent: string,
  id = crypto.randomUUID() as string,
  joinedAt = Date.now(),
): Bot {
  return {
    id,
    name,
    skin,
    agent,
    food: 90,
    health: 100,
    mood: 85,
    jobs: 0,
    retired: 0,
    until: 0,
    bond: 0,
    tokens: 0,
    joinedAt,
    flowers: 0,
    lastPet: 0,
  }
}
export function startGame(now = Date.now()): Game {
  const bots = [
    resident('Codex', 0, 'codex', 'blue', now),
    resident('Claude', 1, 'claude', 'cat', now),
    resident('Antigravity', 2, 'agy', 'leaf', now),
    resident('糯米', 3, '', 'bunny', now),
  ]
  bots[1].food = 54
  bots[3].mood = 58
  return {
    name: '晴空岛',
    bots,
    bread: 8,
    bolt: 360,
    xp: 0,
    tokens: 0,
    updated: now,
    credits: {},
    settled: [],
    receipts: {},
    counts: Array(8).fill(0),
    unlocked: false,
    items: goods.map(() => 0),
    placed: [],
    goals: [],
    claimed: [],
    gift: '',
    cooldowns: {},
    levels: {},
    treats: { latte: 0, cake: 0 },
    daily: { day: day(new Date(now)), done: [], claimed: [] },
    weather: 'clear',
    bgm: false,
    diary: [],
    snippets: [],
    sound: true,
    effects: true,
    labels: true,
    theme: 'day',
  }
}
function normalizeGame(raw: Partial<Game>, now = Date.now()): Game {
  const base = startGame(now)
  const treats = {
    latte: typeof raw.treats?.latte === 'number' && raw.treats.latte >= 0 ? Math.floor(raw.treats.latte) : 0,
    cake: typeof raw.treats?.cake === 'number' && raw.treats.cake >= 0 ? Math.floor(raw.treats.cake) : 0,
  }
  const daily =
    raw.daily &&
    typeof raw.daily.day === 'string' &&
    Array.isArray(raw.daily.done) &&
    Array.isArray(raw.daily.claimed)
      ? raw.daily
      : base.daily
  const weather: WeatherMode =
    raw.weather === 'petals' || raw.weather === 'rain' || raw.weather === 'clear' ? raw.weather : 'clear'
  const diary = Array.isArray(raw.diary)
    ? raw.diary
        .filter((d): d is DiaryEntry => !!d && typeof d.at === 'number' && typeof d.text === 'string')
        .slice(0, 36)
    : []
  const snippets = Array.isArray(raw.snippets)
    ? raw.snippets
        .filter(
          (s): s is PromptSnippet =>
            !!s && typeof s.id === 'string' && typeof s.label === 'string' && typeof s.text === 'string',
        )
        .slice(0, 8)
    : []
  return {
    ...base,
    ...raw,
    treats,
    daily,
    weather,
    bgm: Boolean(raw.bgm),
    bakesToday: typeof raw.bakesToday === 'number' && raw.bakesToday >= 0 ? Math.floor(raw.bakesToday) : 0,
    diary,
    snippets,
  }
}
export function loadGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (saved?.bots?.length && Array.isArray(saved.items)) return tick(normalizeGame(saved), Date.now())
  } catch {
    /* Storage can be disabled by the browser. */
  }
  return startGame()
}
export function exportSave(g: Game) {
  return JSON.stringify(g, null, 2)
}
export function importSave(raw: string): Game | null {
  try {
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !Array.isArray(parsed.bots) ||
      parsed.bots.length === 0 ||
      !Array.isArray(parsed.items) ||
      typeof parsed.bolt !== 'number' ||
      !Number.isFinite(parsed.bolt) ||
      parsed.bolt < 0 ||
      typeof parsed.bread !== 'number' ||
      !Number.isFinite(parsed.bread) ||
      parsed.bread < 0 ||
      typeof parsed.xp !== 'number' ||
      !Number.isFinite(parsed.xp) ||
      parsed.xp < 0 ||
      typeof parsed.tokens !== 'number' ||
      !Number.isFinite(parsed.tokens) ||
      parsed.tokens < 0
    ) {
      return null
    }
    const validBots = parsed.bots.every(
      (b: unknown) =>
        b &&
        typeof b === 'object' &&
        typeof (b as Bot).id === 'string' &&
        typeof (b as Bot).name === 'string' &&
        typeof (b as Bot).skin === 'number',
    )
    if (!validBots) return null
    return tick(normalizeGame(parsed), Date.now())
  } catch {
    return null
  }
}
export const progress = (g: Game, i: number) => (g.goals.includes(i) ? g : { ...g, goals: [...g.goals, i] })
export const updateBot = (g: Game, b: Bot) => ({
  ...g,
  bots: g.bots.map((old) => (old.id === b.id ? b : old)),
})
export const live = (g: Game) => g.bots.filter((b) => !b.retired)
export const ill = (b: Bot) => b.health <= 35
export const hungry = (b: Bot) => b.food < 20
export const blocked = (b: Bot) =>
  b.retired
    ? '已离岛'
    : b.act === 'treat'
      ? '治疗中'
      : ill(b)
        ? '需要治疗'
        : hungry(b)
          ? '需要吃饭'
          : b.act === 'nap'
            ? '休息中'
            : ''
export const running = (tasks: Task[], b: Bot) =>
  tasks.find((t) => t.agentId === b.agent && t.status === 'running')
export function tick(g: Game, now: number) {
  // A long absence never kills or retires a resident.
  const periods = Math.floor((now - g.updated) / 900000)
  if (periods < 1 && !g.bots.some((b) => b.act && b.until <= now)) return g
  const drain = Math.min(12, Math.max(0, periods))
  const bots = g.bots.map((b) => {
    if (b.retired) return b
    const finished = b.act && b.until <= now
    return {
      ...b,
      food: Math.max(0, b.food - drain),
      mood: Math.max(0, b.mood - drain),
      health: finished && b.act === 'treat' ? 100 : b.health,
      act: finished ? undefined : b.act,
    }
  })
  return { ...g, bots, updated: g.updated + Math.max(0, periods) * 900000 }
}
export function care(g: Game, id: string, activity: Activity, now = Date.now()) {
  const b = g.bots.find((b) => b.id === id)
  if (!b || b.retired || b.act === 'treat') return g
  let next = { ...b, act: activity, until: now + 15000 }
  let result = { ...g }
  if (activity === 'meal') {
    if (!g.bread || b.food >= 100) return g
    result.bread--
    next.food = Math.min(100, b.food + 40)
    next.bond = (b.bond ?? 0) + 5
    next.until = now + 8000
    result = markDaily(progress(result, 0), 0, day(new Date(now)))
  } else if (activity === 'play') {
    if (ill(b) || hungry(b) || b.act === 'play') return g
    next.mood = Math.min(100, b.mood + 30)
    next.food -= 5
    next.bond = (b.bond ?? 0) + 6
    next.until = now + 25000
    result = markDaily(progress(result, 1), 1, day(new Date(now)))
  } else if (activity === 'treat') {
    if (b.health === 100) return g
    next.bond = (b.bond ?? 0) + 5
    next.until = now + 30000
    result = markDaily(result, 0, day(new Date(now)))
  } else if (activity === 'nap') {
    next.mood = Math.min(100, b.mood + 15)
    next.bond = (b.bond ?? 0) + 2
  } else {
    next.bond = (b.bond ?? 0) + 2
  }
  return updateBot(result, next)
}
export function petBot(g: Game, id: string, now = Date.now()): { next: Game; line: string; cooled: boolean } {
  const b = g.bots.find((x) => x.id === id)
  if (!b || b.retired) return { next: g, line: '', cooled: false }
  if (now - (b.lastPet ?? 0) < 60_000) {
    return { next: g, line: '刚刚摸过啦，开心得直冒泡～', cooled: true }
  }
  const lines = botTrait(b).petLines
  const line = lines[Math.floor(now / 1000 + b.skin) % lines.length]
  const updated: Bot = {
    ...b,
    mood: Math.min(100, b.mood + 8),
    bond: (b.bond ?? 0) + 3,
    lastPet: now,
  }
  return { next: markDaily(updateBot(g, updated), 0, day(new Date(now))), line, cooled: false }
}
export function buyTreat(g: Game, kind: TreatKind): Game {
  const spec = treatCatalog[kind]
  if (g.bolt < spec.price) return g
  if (kind === 'bread') return { ...g, bread: g.bread + 1, bolt: g.bolt - spec.price }
  const treats = { latte: g.treats?.latte ?? 0, cake: g.treats?.cake ?? 0 }
  treats[kind]++
  return { ...g, treats, bolt: g.bolt - spec.price }
}
export function feedTreat(g: Game, id: string, kind: 'latte' | 'cake', now = Date.now()): Game {
  const b = g.bots.find((x) => x.id === id)
  const treats = { latte: g.treats?.latte ?? 0, cake: g.treats?.cake ?? 0 }
  if (!b || b.retired || b.act === 'treat' || treats[kind] <= 0) return g
  const spec = treatCatalog[kind]
  treats[kind]--
  const updated: Bot = {
    ...b,
    food: Math.min(100, b.food + spec.food),
    mood: Math.min(100, b.mood + spec.mood),
    health: Math.min(100, b.health + spec.health),
    bond: (b.bond ?? 0) + spec.bond,
    act: 'meal',
    until: now + 8000,
  }
  return markDaily(progress(updateBot({ ...g, treats }, updated), 0), 0, day(new Date(now)))
}
export function feedAllBread(
  g: Game,
  now = Date.now(),
  busyIds = new Set<string>(),
): { next: Game; fed: number } {
  let bread = g.bread
  if (bread <= 0) return { next: g, fed: 0 }
  const targets = live(g)
    .filter((b) => b.act !== 'treat' && !busyIds.has(b.id) && b.food < 90)
    .sort((a, b) => a.food - b.food)
  if (!targets.length) return { next: g, fed: 0 }
  const updates = new Map<string, Bot>()
  let fed = 0
  for (const b of targets) {
    if (bread <= 0) break
    bread--
    fed++
    updates.set(b.id, {
      ...b,
      food: Math.min(100, b.food + 40),
      bond: (b.bond ?? 0) + 5,
      act: 'meal',
      until: now + 8000,
    })
  }
  if (!fed) return { next: g, fed: 0 }
  const next: Game = {
    ...g,
    bread,
    bots: g.bots.map((b) => updates.get(b.id) ?? b),
  }
  return { next: markDaily(progress(next, 0), 0, day(new Date(now))), fed }
}
export function expressTreat(g: Game, id: string, now = Date.now()): Game {
  const b = g.bots.find((x) => x.id === id)
  if (!b || b.retired || b.act === 'treat' || b.health >= 100 || g.bolt < 10) return g
  const updated: Bot = {
    ...b,
    act: 'treat',
    until: now + 5000,
    bond: (b.bond ?? 0) + 5,
  }
  return markDaily(updateBot({ ...g, bolt: g.bolt - 10 }, updated), 0, day(new Date(now)))
}
export function retireBot(g: Game, id: string, epitaph = '', now = Date.now()): Game {
  const b = g.bots.find((x) => x.id === id)
  if (!b || b.retired) return g
  return addDiary(
    updateBot(g, {
      ...b,
      act: undefined,
      retired: now,
      epitaph: epitaph.trim().slice(0, 60),
    }),
    b.name + ' 入住了樱花纪念园',
    now,
  )
}
export function giveFlower(g: Game, id: string): Game {
  const b = g.bots.find((x) => x.id === id)
  if (!b || !b.retired) return g
  return updateBot(g, { ...b, flowers: (b.flowers ?? 0) + 1 })
}
export function sync(g: Game, s: Bridge) {
  const last = g.credits[s.workspace] || 0
  const diff = Math.max(0, s.totalTokens - last)
  let result = g
  if (diff) {
    const earn = Math.floor((g.tokens + diff) / rate) - Math.floor(g.tokens / rate)
    result = {
      ...g,
      tokens: g.tokens + diff,
      credits: { ...g.credits, [s.workspace]: s.totalTokens },
      bolt: g.bolt + earn,
      xp: g.xp + Math.min(earn, 100),
    }
  }
  const settled = new Set(g.settled)
  const finished = s.tasks
    .filter((t) => t.status !== 'running' && !settled.has(t.id))
    .sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0))
  if (!finished.length) return result
  // Allocate the shared remainder once. Settle external usage first, then
  // receipts from this poll in completion order, including partial paid runs.
  const receipts = { ...g.receipts }
  const tracked = finished.reduce((n, t) => n + t.usage.total, 0)
  let offset = result.tokens - tracked
  for (const task of finished) {
    settled.add(task.id)
    const amount = task.usage.total
    if (amount && tracked <= diff) {
      receipts[task.id] = Math.floor((offset + amount) / rate) - Math.floor(offset / rate)
      offset += amount
    }
    if (task.status !== 'completed') continue
    const b = live(result).find((b) => b.agent === task.agentId)
    if (b) {
      const veteran = bondLevel(b.bond).level >= 4
      const moodDrain = veteran ? 10 : 12
      const healthDrain = b.mood < 40 ? (veteran ? 22 : 25) : veteran ? 8 : 10
      result = addDiary(
        updateBot(result, {
          ...b,
          jobs: b.jobs + 1,
          tokens: (b.tokens ?? 0) + amount,
          bond: (b.bond ?? 0) + 15,
          food: Math.max(0, b.food - 14),
          mood: Math.max(0, b.mood - moodDrain),
          health: Math.max(0, b.health - healthDrain),
        }),
        b.name + ' 完成了任务',
        task.endedAt ?? Date.now(),
      )
    }
    result = markDaily(progress({ ...result, xp: result.xp + 30 }, 4), 2)
  }
  const ids = [...settled]
  for (const id of ids.slice(0, -500)) delete receipts[id]
  return { ...result, settled: ids.slice(-500), receipts }
}
export function catchFish(g: Game, i: number) {
  if (i < 0 || i >= g.counts.length) return g
  const counts = g.counts.slice()
  const fresh = !counts[i]++
  let result = markDaily(progress({ ...g, counts, bread: g.bread + 1, xp: g.xp + (fresh ? 15 : 3) }, 3), 1)
  if (fresh) result = addDiary(result, '钓到了新鱼种！')
  return counts.every(Boolean) ? progress(result, 6) : result
}
export function unlock(g: Game) {
  return g.unlocked || g.bolt < islandPrice
    ? g
    : addDiary(
        progress({ ...g, unlocked: true, bolt: g.bolt - islandPrice, xp: g.xp + 40 }, 5),
        '开通了瀑布岛航线！',
      )
}
export function cost(g: Game, i: number) {
  return g.items[i] > 0 ? 0 : goods[i].price
}
export function build(g: Game, p: Placed, from?: Placed) {
  const price = from ? 0 : cost(g, p.item)
  if (
    !plots[p.area][p.slot] ||
    g.bolt < price ||
    (p.area === 'meadow' && !g.unlocked) ||
    (p.item >= 8 && p.area === 'map') ||
    g.placed.some((x) => x.area === p.area && x.slot === p.slot)
  )
    return g
  if (from && (!g.placed.includes(from) || from.item !== p.item)) return g
  const items = g.items.slice()
  if (!from && !price) items[p.item]--
  const result = {
    ...g,
    items,
    placed: [...g.placed.filter((x) => x !== from), p],
    bolt: g.bolt - price,
    xp: g.xp + (price ? 10 : 0),
  }
  return p.area === 'map'
    ? !from
      ? markDaily(progress(result, 2), 2)
      : progress(result, 2)
    : !from
      ? markDaily(result, 2)
      : result
}
export function collect(g: Game, p: Placed) {
  if (!g.placed.includes(p)) return g
  const items = g.items.slice()
  items[p.item]++
  return { ...g, items, placed: g.placed.filter((x) => x !== p) }
}
