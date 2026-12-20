export type Area = 'map' | 'meadow'
export type Scene = Area | 'room'
export const places = { map: '主岛', room: '工作室', meadow: '瀑布岛' }
export const art = (family: 'icons' | 'bots' | 'decor', index: number) => '/art/' + family + index + '.webp'
export const icon = (i: number) => art('icons', i)
export const costume = (i: number) => art('bots', i)
export const skins = [
  '航海家',
  '橘猫',
  '园丁',
  '垂耳兔',
  '工程师',
  '桃心',
  '忍者',
  '小医生',
  '雨蛙',
  '棕熊',
  '主厨',
  '熊猫',
]
export const goods = [
  ['公园长椅', 25, 92],
  ['街灯', 26, 36],
  ['雏菊花箱', 18, 78],
  ['信箱', 25, 40],
  ['樱花树', 85, 137],
  ['小小雕像', 55, 70],
  ['沙滩椅', 60, 105],
  ['冰淇淋车', 75, 94],
  ['风车磨坊', 140, 154],
  ['花房', 160, 158],
  ['露营帐篷', 120, 162],
  ['观星台', 200, 150],
].map(([name, price, width], id) => ({
  name: String(name),
  price: Number(price),
  width: Number(width),
  id,
  src: art('decor', id),
}))
export const plots: Record<Area, [number, number][]> = {
  map: [
    [339, 436],
    [536, 439],
    [675, 444],
    [984, 440],
    [1171, 442],
    [1350, 418],
    [692, 652],
    [985, 637],
    [1117, 580],
    [165, 591],
  ],
  meadow: [
    ...[388, 654].flatMap((y) => [265, 435, 605, 1055, 1225, 1395].map((x) => [x, y] as [number, number])),
  ],
}
export const islandPrice = 260
export const rate = 500
export const goalLabels = [
  '给居民喂一次面包',
  '陪居民去游乐场',
  '在主岛放置装饰',
  '在码头钓到鱼',
  '完成一次真实任务',
  '坐船开通瀑布岛',
  '集齐八种鱼',
]
export const howTo = [
  '去面包店挑选居民',
  '点左边的滑梯',
  '打开建造，选好位置',
  '点击海边的渔船',
  '点派任务，选本机 Agent',
  '从地图开通航线',
  '去码头收集全部鱼种',
]
export const agentNames: Record<string, string> = {
  codex: 'Codex',
  claude: 'Claude',
  agy: 'Antigravity',
  grok: 'Grok Build',
  grokbot: 'Grok Bot',
  pi: 'Pi',
  opencode: 'OpenCode',
}
