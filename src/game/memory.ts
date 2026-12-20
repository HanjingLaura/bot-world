import { day, markDaily, type Game } from './model'

export type Round = {
  pattern: number[]
  progress: number
  stage: 'ready' | 'show' | 'repeat' | 'lost' | 'won'
}
export const initial: Round = { pattern: [], progress: 0, stage: 'ready' }
export const finalLength = 6

export function begin(previous: number[] = [], random = Math.random): Round {
  const pattern = previous.slice()
  const count = pattern.length ? 1 : 3
  for (let i = 0; i < count; i++) pattern.push(Math.floor(random() * 4))
  return { pattern, progress: 0, stage: 'show' }
}
export function repeat(r: Round, choice: number): Round {
  if (r.stage !== 'repeat') return r
  if (choice !== r.pattern[r.progress]) return { ...r, stage: 'lost' }
  const progress = r.progress + 1
  if (progress < r.pattern.length) return { ...r, progress }
  if (progress === finalLength) return { ...r, progress, stage: 'won' }
  return begin(r.pattern)
}
export function memoryPrize(g: Game, today = day()) {
  if (g.memoryDay === today) return g
  return markDaily(
    {
      ...g,
      xp: g.xp + 35,
      bread: g.bread + 2,
      memoryDay: today,
      bots: g.bots.map((b) => (b.retired ? b : { ...b, mood: 100 })),
    },
    1,
    today,
  )
}
