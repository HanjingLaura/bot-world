import type { Activity } from '../game/model'
import type { Area } from '../game/catalog'
export type Point = [number, number]
type Graph = { nodes: Point[]; edges: number[][] }
function graph(nodes: Point[], paths: number[][]): Graph {
  const edges: number[][] = nodes.map(() => [])
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      edges[a].push(b)
      edges[b].push(a)
    }
  return { nodes, edges }
}
const town = graph(
  [
    [195, 503],
    [305, 490],
    [423, 494],
    [570, 494],
    [694, 495],
    [746, 558],
    [838, 576],
    [936, 559],
    [985, 495],
    [1100, 491],
    [1238, 493],
    [421, 397],
    [1241, 405],
    [838, 394],
    [838, 447],
    [760, 454],
    [921, 452],
    [838, 641],
    [836, 700],
    [837, 794],
    [437, 582],
    [540, 611],
    [1146, 520],
    [1210, 559],
    [1326, 657],
    [1460, 633],
    [250, 493],
    [149, 537],
    [677, 499],
    [1013, 493],
    [760, 386],
    [757, 493],
    [916, 496],
    [914, 386],
    [607, 386],
    [1067, 386],
    [1280, 709],
    [1430, 688],
    [518, 666],
    [446, 654],
    [1197, 696],
    [384, 424],
    [479, 427],
    [1194, 425],
    [1300, 426],
    [1375, 408],
  ],
  [
    [27, 0, 26, 1, 2, 3, 28, 4, 5, 6, 7, 8, 29, 9, 10, 12],
    [2, 11],
    [4, 15, 14, 16, 8],
    [13, 14],
    [6, 17, 18, 19],
    [2, 20, 21],
    [9, 22, 23, 24, 25],
    [15, 31, 5],
    [16, 32, 7],
    [34, 30, 13, 33, 35],
    [40, 36, 24, 37],
    [20, 39, 38, 21],
    [41, 11, 42],
    [43, 12, 44, 45],
  ],
)
const meadow = graph(
  [
    [150, 491],
    [340, 487],
    [550, 486],
    [730, 485],
    [838, 487],
    [950, 485],
    [1123, 486],
    [1340, 487],
    [1513, 477],
    [837, 291],
    [836, 391],
    [836, 612],
    [836, 743],
    [839, 805],
    [836, 249],
    [838, 546],
    [760, 279],
    [914, 279],
    [607, 279],
    [1067, 279],
  ],
  [
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
    [14, 9, 10, 4, 15, 11, 12, 13],
    [18, 16, 9, 17, 19],
  ],
)
const spawns = {
  map: [3, 9, 17, 2, 12, 0, 24, 19, 22, 39, 13, 25],
  meadow: [2, 6, 11, 9, 7, 1, 3, 5, 8, 0, 12, 10],
}
const stops: Record<Area, Record<Activity | 'work', number>> = {
  map: { treat: 11, meal: 12, play: 21, nap: 24, fish: 19, work: 30 },
  meadow: { treat: 1, meal: 7, play: 14, nap: 0, fish: 13, work: 13 },
}
const parking: Record<Activity | 'work', number[]> = {
  treat: [11, 41, 42, 2],
  meal: [12, 44, 43, 45],
  play: [21, 39, 20, 38],
  nap: [24, 25, 40, 36, 37, 23, 22, 9, 17, 18, 19, 6],
  fish: [19, 18],
  work: [30, 33, 34, 35],
}
const meadowWork = [16, 17, 18, 19]
const districts = {
  map: [
    [3, 13, 5, 14],
    [9, 12, 7, 10],
    [17, 18, 19, 6],
    [11, 2, 1, 0],
    [10, 9, 12, 23],
    [0, 1, 2, 27],
    [23, 24, 25],
    [19, 18, 17],
    [7, 8, 16, 22],
    [39, 21, 2],
    [13, 14, 15],
    [24, 25, 37],
  ],
  meadow: [
    [2, 3, 1],
    [6, 7, 8],
    [11, 12, 13],
    [9, 10, 14],
    [6, 7],
    [1, 0],
    [3, 2],
    [5, 6],
    [7, 8],
    [0, 1],
    [12, 11],
    [10, 9],
  ],
}
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const network = { map: town, meadow }
export function route(g: Graph, from: number, to: number) {
  const costs = g.nodes.map(() => Infinity),
    prev: number[] = [],
    unseen = new Set(g.nodes.map((_, i) => i))
  costs[from] = 0
  while (unseen.size) {
    let u = -1,
      min = Infinity
    for (const v of unseen)
      if (costs[v] < min) {
        u = v
        min = costs[v]
      }
    if (u === -1) return []
    if (u === to) break
    unseen.delete(u)
    for (const v of g.edges[u]) {
      const c = min + distance(g.nodes[u], g.nodes[v])
      if (costs[v] > c) {
        costs[v] = c
        prev[v] = u
      }
    }
  }
  const path: number[] = []
  for (let v = to; v !== from; v = prev[v]) path.unshift(v)
  return path
}
export class Walker {
  area: Area
  spot: number
  path: number[] = []
  x: number
  y: number
  facing = 1
  waiting = 0
  action?: Activity | 'work'
  constructor(
    area: Area,
    public index: number,
    narrow = false,
  ) {
    this.area = area
    this.spot = spawns[area][index % 12]
    if (narrow && area === 'map' && index < 4) this.spot = [4, 8, 17, 13][index]
    ;[this.x, this.y] = network[area].nodes[this.spot]
    this.facing = this.x > 840 ? -1 : 1
    this.waiting = 1.7 + index * 1.6
  }
  advance(dt: number, action: Activity | 'work' | undefined, occupied: Set<number>) {
    const g = network[this.area]
    if (this.action !== action) {
      this.action = action
      this.waiting = 0
      const anchor = this.path[0] ?? this.spot
      const slots = action && this.area === 'map' ? parking[action] : action === 'work' ? meadowWork : []
      const end = slots.find((n) => !occupied.has(n))
      this.path = [
        ...this.path.slice(0, 1),
        ...(action ? route(g, anchor, end ?? stops[this.area][action]) : []),
      ]
    }
    if (!this.path.length && !action && (this.waiting -= dt) <= 0) {
      const nearby = districts[this.area][this.index % 12].filter(
        (n) =>
          n !== this.spot &&
          !Array.from(occupied).some((other) => distance(g.nodes[n], g.nodes[other]) < 110),
      )
      if (nearby.length) this.path = route(g, this.spot, nearby[Math.floor(Math.random() * nearby.length)])
      this.waiting = 4 + Math.random() * 8
    }
    if (!this.path.length) return false
    const step = this.path[0],
      goal = g.nodes[step],
      d = distance(goal, [this.x, this.y]),
      speed = (action ? 145 : 41) * dt
    const dx = goal[0] - this.x,
      dy = goal[1] - this.y
    if (Math.abs(dx) > 1) this.facing = Math.sign(dx)
    if (d <= speed) {
      ;[this.x, this.y] = goal
      this.spot = step
      this.path.shift()
    } else {
      this.x += (dx * speed) / d
      this.y += (dy * speed) / d
    }
    return true
  }
}
