export const fishNames = ['小丑鱼', '蓝吊鱼', '柠檬鲀', '红狮鱼', '锦鲤', '月光鳐', '星空鲸', '金龙鱼']

export function rarity(i: number) {
  return i < 3 ? '常见' : i < 5 ? '少见' : i < 7 ? '稀有' : '传说'
}

type Phase = 'idle' | 'cast' | 'bite' | 'reel' | 'landed' | 'lost'

export type Round = {
  phase: Phase
  age: number
  fish: number
  center: number
  hits: number
  misses: number
  perfect: boolean
  isNew: boolean
  reason: string
  wait: number
}

export const initialRound: Round = {
  phase: 'idle',
  age: 0,
  fish: 0,
  center: 0,
  hits: 0,
  misses: 0,
  perfect: false,
  isNew: false,
  reason: '',
  wait: 0,
}

export const BITE_WINDOW = 2200
export const REEL_WINDOW = 8200
export const PERFECT_RADIUS = 0.042
export const radius = (fish: number) => 0.178 - fish * 0.008

// One complete sweep per direction. Evaluate the last rendered position on input.
export function pointer(round: Round) {
  const t = round.age / (1510 - round.fish * 40)
  return 1 - Math.abs((t % 2) - 1)
}

function chooseFish(counts: number[], random: number) {
  // Unseen species get a small advantage to keep the collection moving.
  const weights = [20, 19, 17, 14, 12, 8, 6, 4].map((weight, i) => (counts[i] ? weight : weight * 1.6))
  let value = weights.reduce((a, b) => a + b) * random
  for (const [id, weight] of weights.entries()) {
    value -= weight
    if (value < 0) return id
  }
  return weights.length - 1
}

function lose(r: Round, reason: string): Round {
  return { ...r, phase: 'lost', age: 0, reason }
}

export function advance(r: Round, ms: number): Round {
  const age = r.age + ms
  if (r.phase === 'cast' && age >= r.wait) return { ...r, phase: 'bite', age: 0 }
  if (r.phase === 'bite' && age >= BITE_WINDOW) return lose(r, '鱼游走了，下次早点提竿')
  if (r.phase === 'reel' && age >= REEL_WINDOW) return lose(r, '鱼挣脱了，下次快点收线')
  return { ...r, age }
}

export function act(r: Round, counts: number[], random = Math.random): Round {
  switch (r.phase) {
    case 'idle':
    case 'lost':
    case 'landed': {
      const fish = chooseFish(counts, random())
      return {
        ...initialRound,
        phase: 'cast',
        fish,
        isNew: !counts[fish],
        wait: 1450 + random() * 1450,
        center: 0.36 + random() * 0.38,
      }
    }
    case 'cast':
      // Ignore a double-tap on cast before the bobber has settled.
      return r.age < 480 ? r : lose(r, '提早了，等浮标下沉再提竿')
    case 'bite':
      return { ...r, phase: 'reel', age: 0 }
    case 'reel': {
      if (r.age < 200) return r
      const distance = Math.abs(pointer(r) - r.center)
      const perfect = distance <= PERFECT_RADIUS
      if (distance > radius(r.fish)) {
        if (r.misses) return lose(r, '鱼线松了，指针到绿区再收线')
        return { ...r, misses: 1, age: 0, reason: '没对准，再试一次' }
      }
      if (r.hits || perfect) return { ...r, phase: 'landed', age: 0, perfect }
      // Change the mark on the second pull without jumping too close to zero.
      return { ...r, hits: 1, age: 0, center: 1.1 - r.center, reason: '' }
    }
  }
}
