import { useEffect, useRef, useLayoutEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { costume, goods, icon, plots, type Scene } from '../game/catalog'
import { type Bot, type Placed, live, running, ill, hungry } from '../game/model'
import { perks, readyIn } from '../game/production'
import { useTown, type Page } from '../ui/context'
import { distance, Walker } from './routes'
import Weather from './Weather'
import type { Camera } from './camera'
import { dropLabel, useCarry } from './useCarry'
import Plus from 'lucide-react/icons/plus'

const chatterPairs: [string, string][] = [
  ['早安呀！', '早安～'],
  ['今天天气真好', '想去钓鱼！'],
  ['代码写完啦？', '再检查一遍～'],
  ['闻到面包香了', '走，去吃！'],
  ['樱花好漂亮', '拍张照吧！'],
  ['喝杯拿铁不？', '好主意～'],
]
const rainChatterPairs: [string, string][] = [
  ['下雨啦～', '听雨写代码最舒服'],
  ['带伞了嘛？', '我们有防水外壳！'],
]
function elapsed(start: number) {
  const s = Math.max(0, Math.floor((Date.now() - start) / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

type Spot = [string, number, number, number, number, Page | 'room' | 'map' | 'lights']
const spots: Record<Scene, Spot[]> = {
  map: [
    ['工作室', 590, 42, 500, 334, 'room'],
    ['医院', 267, 199, 286, 166, 'clinic'],
    ['面包店', 1120, 178, 289, 205, 'bakery'],
    ['游乐场', 261, 507, 323, 185, 'play'],
    ['纪念园', 1195, 414, 349, 279, 'grave'],
    ['许愿池', 773, 415, 129, 125, 'fountain'],
    ['码头', 727, 753, 390, 130, 'harbor'],
    ['切换昼夜', 72, 61, 119, 187, 'lights'],
    ['出海钓鱼', 1533, 116, 117, 114, 'fish'],
  ],
  meadow: [
    ['回主岛', 723, 741, 376, 137, 'map'],
    ['营地', 1300, 74, 156, 141, 'play'],
    ['瀑布钓鱼', 718, 40, 265, 223, 'fish'],
    ['仓库', 199, 65, 178, 144, 'bag'],
  ],
  room: [
    ['回主岛', 704, 781, 260, 137, 'map'],
    ['任务记录', 1426, 225, 179, 257, 'jobs'],
    ['居民休息区', 10, 464, 267, 186, 'residents'],
    ['接入 Agent', 702, 60, 285, 142, 'agents'],
  ],
}
function Hotspots() {
  const { open, go, scene, setGame, night, game } = useTown()
  const hasIll = scene === 'map' && live(game).some((b) => ill(b) && b.act !== 'treat')
  return spots[scene].map(([name, x, y, width, height, to]) => (
    <button
      className="hotspot"
      key={name}
      aria-label={name}
      data-drop={dropLabel(to, scene) ? to : undefined}
      data-hint={dropLabel(to, scene)}
      data-alert={to === 'clinic' && hasIll ? 'clinic' : undefined}
      style={{ left: x, top: y, width, height }}
      onClick={() => {
        if (to === 'room' || to === 'map') go(to)
        else if (to === 'lights') setGame((g) => ({ ...g, theme: night ? 'day' : 'night' }))
        else open(to)
      }}
    >
      <span>{name}</span>
      {to === 'clinic' && hasIll && (
        <em className="spot-alert" aria-hidden="true">
          +
        </em>
      )}
    </button>
  ))
}
function Actor({
  b,
  index,
  register,
  chat,
  camera,
}: {
  b: Bot
  index: number
  register: {
    walkers: Map<string, Walker>
    els: Map<string, HTMLButtonElement>
    actions: Map<string, Walker['action']>
    indices: Map<string, number>
  }
  chat?: string
  camera: Camera
}) {
  const { game, scene, link, petBubbles, floats } = useTown()
  const carry = useCarry(b, camera)
  const data = link.data
  const agent = data?.agents.find((a) => a.id === b.agent)
  const active = running(data?.tasks || [], b)
  const onDuty = active && !link.offline
  const finished = data?.tasks.find((t) => t.agentId === b.agent && t.endedAt)
  const [cheer, setCheer] = useState<'ok' | 'fail' | false>(false)
  const [, bump] = useState(0)
  useEffect(() => {
    if (!onDuty || scene !== 'room') return
    const timer = setInterval(() => bump((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [onDuty, scene])
  useEffect(() => {
    const duration = finished?.status === 'completed' ? 8500 : finished?.status === 'failed' ? 6000 : 0
    const left = duration && finished?.endedAt ? finished.endedAt + duration - Date.now() : 0
    if (left <= 0) {
      setCheer(false)
      return
    }
    setCheer(finished!.status === 'completed' ? 'ok' : 'fail')
    const timer = setTimeout(() => setCheer(false), left)
    return () => clearTimeout(timer)
  }, [finished?.id, finished?.endedAt, finished?.status])
  const external =
    data?.monitor.enabled && data.monitor.sources.find((s) => s.agentId === b.agent && s.recentSessions > 0)
  const action = onDuty ? 'work' : b.act
  const actor = useRef<HTMLButtonElement>(null)
  const room = scene === 'room'
  register.actions.set(b.id, action)
  register.indices.set(b.id, index)
  useLayoutEffect(() => {
    const el = actor.current
    if (room || !el) return
    register.els.set(b.id, el)
    let w = register.walkers.get(b.id)
    if (!w || w.area !== scene) {
      w = new Walker(scene, index, window.innerWidth < window.innerHeight)
      register.walkers.set(b.id, w)
    }
    el.style.transform = 'translate3d(' + Math.round(w.x) + 'px,' + Math.round(w.y) + 'px,0)'
    el.style.zIndex = String(Math.round(w.y))
    el.style.setProperty('--face', String(w.facing))
    if (w.action === 'work') el.style.setProperty('--inset-x', Math.round((836 - w.x) * 0.14) + 'px')
    return () => {
      register.els.delete(b.id)
      register.actions.delete(b.id)
      register.indices.delete(b.id)
      register.walkers.delete(b.id)
    }
  }, [scene, index, register, b.id, room])
  const petLine = petBubbles[b.id]
  const notice = onDuty
    ? (active.activity || '工作中') + (room ? ' · ' + elapsed(active.createdAt) : '')
    : petLine
      ? petLine
      : cheer === 'ok'
        ? '完成啦！'
        : cheer === 'fail'
          ? '遇到状况啦'
          : b.act === 'treat'
            ? '治疗中'
            : ill(b)
              ? '生病了'
              : b.act === 'play'
                ? '玩耍中'
                : b.act === 'meal'
                  ? '好吃！'
                  : b.act === 'nap'
                    ? 'Zzz'
                    : b.act === 'fish'
                      ? '钓鱼中'
                      : hungry(b)
                        ? '肚子饿'
                        : chat
                          ? chat
                          : external && !link.offline
                            ? '最近活跃'
                            : null
  const ready = agent?.available && !link.offline
  const x = [475, 839, 1206][index % 3],
    y = index < 3 ? 474 : 714
  const stateClasses = [
    room ? 'at-desk' : '',
    onDuty ? 'busy' : '',
    b.act || '',
    ill(b) && b.act !== 'treat' && !onDuty ? 'ill' : '',
    hungry(b) && !ill(b) && !onDuty && !b.act ? 'hungry' : '',
    petLine ? 'petting' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      {...carry}
      ref={actor}
      aria-label={'查看 ' + b.name}
      className={'actor ' + stateClasses}
      style={
        {
          '--delay': -index * 0.71 + 's',
          ...(room ? { transform: 'translate3d(' + x + 'px,' + y + 'px,0)', zIndex: y } : {}),
        } as CSSProperties
      }
    >
      <span className="person">
        {room && onDuty && <span className="desk-screen-glow" aria-hidden="true" />}
        <span className="feet" />
        <img
          className="sprite"
          src={
            onDuty
              ? '/art/work' + b.skin + '.webp'
              : cheer === 'ok' || petLine || b.act === 'meal' || b.act === 'play'
                ? '/art/joy' + b.skin + '.webp'
                : costume(b.skin)
          }
          alt=""
          draggable="false"
        />
        {!room && (
          <img className="sprite stride" src={'/art/stride' + b.skin + '.webp'} alt="" draggable="false" />
        )}
        {(game.labels || notice) && (
          <span
            className={'nameplate ' + (!notice && !b.agent && live(game).length > 6 && !room ? 'quiet' : '')}
          >
            <i
              className={
                onDuty
                  ? 'doing'
                  : ill(b) && b.act !== 'treat'
                    ? 'ill-dot'
                    : ready
                      ? 'ready'
                      : !b.agent
                        ? 'friend'
                        : ''
              }
            />
            <span>{b.name}</span>
          </span>
        )}
        {notice ? (
          <span className={'thought ' + (cheer === 'fail' && !onDuty && !petLine ? 'failed-bubble' : '')}>
            {notice}
          </span>
        ) : !room && b.food <= 55 ? (
          <span className="thought small">
            <img src={icon(6)} alt="想吃面包" />
          </span>
        ) : null}
        {floats
          .filter((f) => f.botId === b.id)
          .map((f) => (
            <em key={f.id} className="float-pop" aria-hidden="true">
              {f.text}
            </em>
          ))}
      </span>
    </button>
  )
}
function Actors({ camera, second, more }: { camera: Camera; second: boolean; more: (v: boolean) => void }) {
  const { game, scene, open } = useTown()
  const registry = useRef({
    walkers: new Map<string, Walker>(),
    els: new Map<string, HTMLButtonElement>(),
    actions: new Map<string, Walker['action']>(),
    indices: new Map<string, number>(),
  })
  const effectsRef = useRef(game.effects)
  effectsRef.current = game.effects
  const weatherRef = useRef(game.weather)
  weatherRef.current = game.weather
  const [chats, setChats] = useState<Record<string, string>>({})
  const chatsRef = useRef(chats)
  chatsRef.current = chats
  const full = live(game)
  const hasFloors = scene === 'room' && full.length > 6
  const residents = hasFloors && second ? full.slice(6) : full
  useEffect(() => {
    if (scene === 'room') return
    const area = scene
    const reg = registry.current
    let frame = 0,
      last = 0,
      nextChat = 8 + Math.random() * 4,
      chatTimer = 0
    const draw = (el: HTMLButtonElement, w: Walker) => {
      el.style.transform = 'translate3d(' + Math.round(w.x) + 'px,' + Math.round(w.y) + 'px,0)'
      el.style.zIndex = String(Math.round(w.y))
      el.style.setProperty('--face', String(w.facing))
      if (w.action === 'work') el.style.setProperty('--inset-x', Math.round((836 - w.x) * 0.14) + 'px')
    }
    function animate(ts: number) {
      frame = requestAnimationFrame(animate)
      if (document.hidden || ts - last < 1000 / 45 - 1) return
      const dt = Math.min(0.1, last ? (ts - last) / 1000 : 0.022)
      last = ts
      const entries = Array.from(reg.els.entries())
      for (const [id, el] of entries) {
        let w = reg.walkers.get(id)
        if (!w) {
          w = new Walker(area, reg.indices.get(id) ?? 0, window.innerWidth < window.innerHeight)
          reg.walkers.set(id, w)
          draw(el, w)
        }
        const action = reg.actions.get(id)
        if (el.classList.contains('carrying') || (!action && el.matches(':hover'))) continue
        const taken = new Set<number>()
        if (w.action !== action || (!w.path.length && w.waiting <= dt)) {
          reg.walkers.forEach((other) => {
            if (other !== w) taken.add(other.path.at(-1) ?? other.spot)
          })
        }
        const next = w.advance(dt, action, taken)
        el.classList.toggle('walking', next)
        if (next) draw(el, w)
      }
      if (effectsRef.current && entries.length >= 2) {
        nextChat -= dt
        if (nextChat <= 0) {
          nextChat = 9 + Math.random() * 4
          const idle = entries.filter(([id, el]) => {
            const w = reg.walkers.get(id)
            return (
              w &&
              !w.action &&
              !reg.actions.get(id) &&
              !chatsRef.current[id] &&
              !el.classList.contains('carrying')
            )
          })
          for (let i = 0; i < idle.length; i++) {
            const [idA, elA] = idle[i]
            const wA = reg.walkers.get(idA)!
            const partner = idle.slice(i + 1).find(([idB]) => {
              const wB = reg.walkers.get(idB)!
              return distance([wA.x, wA.y], [wB.x, wB.y]) < 175
            })
            if (partner) {
              const [idB, elB] = partner
              const wB = reg.walkers.get(idB)!
              const pool =
                weatherRef.current === 'rain' ? [...chatterPairs, ...rainChatterPairs] : chatterPairs
              const [lineA, lineB] = pool[Math.floor(Math.random() * pool.length)]
              wA.facing = Math.sign(wB.x - wA.x) || 1
              wB.facing = -wA.facing
              wA.path = []
              wB.path = []
              wA.waiting = 4.2
              wB.waiting = 4.2
              draw(elA, wA)
              draw(elB, wB)
              elA.classList.remove('walking')
              elB.classList.remove('walking')
              setChats({ [idA]: lineA, [idB]: lineB })
              clearTimeout(chatTimer)
              chatTimer = window.setTimeout(() => setChats({}), 3800)
              break
            }
          }
        }
      }
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(chatTimer)
      setChats({})
    }
  }, [scene])
  return (
    <>
      {hasFloors && (
        <button className="floor bevel" onClick={() => more(!second)}>
          {second ? '返回一楼' : '前往二楼'}
        </button>
      )}
      {residents.slice(0, scene === 'room' ? 6 : 12).map((b, index) => (
        <Actor
          key={b.id}
          b={b}
          index={index}
          register={registry.current}
          chat={chats[b.id]}
          camera={camera}
        />
      ))}
      {scene === 'room' &&
        Array.from(
          { length: 6 },
          (_, i) =>
            i >= residents.length && (
              <button
                className="desk"
                key={i}
                style={{ left: [475, 839, 1206][i % 3], top: i < 3 ? 430 : 668 }}
                onClick={() => open('add')}
                aria-label="添加居民"
              >
                <Plus />
              </button>
            ),
        )}
    </>
  )
}
function Decorations() {
  const { game, scene, inspect, placement, place, night } = useTown()
  const [time, refresh] = useState(Date.now)
  useEffect(() => {
    if (scene !== 'meadow') return
    const now = Date.now()
    const next = Math.min(...Object.values(game.cooldowns).filter((t) => t > now))
    if (!Number.isFinite(next)) return
    const timer = window.setTimeout(() => refresh(Date.now()), next - now + 50)
    return () => clearTimeout(timer)
  }, [game.cooldowns, scene, time])
  if (scene === 'room') return null
  return (
    <>
      {game.placed
        .filter((p) => p.area === scene && p !== placement?.from)
        .map((p) => {
          const [x, y] = plots[scene][p.slot],
            item = goods[p.item]
          return (
            <button
              key={p.slot}
              className={'object ' + (night && p.item === 1 ? 'lamp-lit' : '')}
              disabled={!!placement}
              style={{ left: x, top: y, zIndex: y - 1, width: item.width }}
              onClick={() => inspect(p)}
            >
              <img src={item.src} alt={item.name} />
              {!placement &&
                perks[p.item] &&
                readyIn(game, p, Date.now()) === 0 &&
                (p.item !== 11 || night) && (
                  <span className="ready-flag" aria-hidden="true">
                    <img src={icon(perks[p.item].icon)} alt="" />
                  </span>
                )}
            </button>
          )
        })}
      {placement &&
        plots[scene].map(([x, y], i) => {
          if (game.placed.some((p) => p.area === scene && p.slot === i && p !== placement.from)) return null
          return (
            <button
              key={i}
              className={'plot ' + (placement.slot === i ? 'preview' : '')}
              style={{ left: x, top: y }}
              aria-label={'地块 ' + (i + 1)}
              onClick={() => place({ ...placement, slot: i })}
            >
              {placement.slot === i ? (
                <img src={goods[placement.item].src} width={goods[placement.item].width} alt="建造预览" />
              ) : (
                <Plus />
              )}
            </button>
          )
        })}
    </>
  )
}
function Life({ placed, activeDesks }: { placed: Placed[]; activeDesks: number[] }) {
  const { scene, game, night } = useTown()
  if (!game.effects) return null
  return (
    <>
      <Weather scene={scene} night={night} weather={game.weather} placed={placed} activeDesks={activeDesks} />
      {scene === 'map' && (
        <>
          <i className="light beacon" />
          <i className="light antenna" />
          <i className="blink eye-one" />
          <i className="blink eye-two" />
          <div className="smoke">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} style={{ animationDelay: -i * 1.2 + 's' }} />
            ))}
          </div>
          <div className="gulls">
            {[0, 1, 2].map((i) => (
              <svg key={i} viewBox="0 0 42 22">
                <path
                  d="M1 10 Q11 4 20 14 Q29 2 40 4 L35 7 Q26 8 22 18 L18 18 Q13 10 1 10Z"
                  stroke="#34527a"
                  fill="#fcffff"
                  strokeWidth="1.6"
                />
              </svg>
            ))}
          </div>
        </>
      )}
      {scene === 'room' && (
        <div className="terminal-lights">
          <i />
          <i />
          <i />
        </div>
      )}
    </>
  )
}
export default function World({ camera }: { camera: Camera }) {
  const { night, scene, game, placement, link, floats } = useTown()
  const { view, events, moving } = camera
  const [second, more] = useState(false)
  const viewport = useRef<HTMLElement>(null)
  const placed = scene === 'room' ? [] : game.placed.filter((p) => p.area === scene)
  const full = live(game)
  const floorBots = scene === 'room' ? (full.length > 6 && second ? full.slice(6, 12) : full.slice(0, 6)) : []
  const activeDesks =
    scene === 'room' && !link.offline
      ? floorBots.flatMap((b, i) => (running(link.data?.tasks || [], b) ? [i] : []))
      : []
  useEffect(() => {
    // Pointer events own map gestures. A native fling can consume the following HUD tap.
    const root = viewport.current!
    function preventFling(e: TouchEvent) {
      if (e.cancelable) e.preventDefault()
    }
    root.addEventListener('touchmove', preventFling, { passive: false })
    return () => root.removeEventListener('touchmove', preventFling)
  }, [])
  useEffect(() => {
    const img = new Image()
    img.src = '/art/' + (night ? 'map' : 'night') + '.webp'
  }, [night])
  return (
    <main
      ref={viewport}
      aria-label="小镇地图"
      className={
        'viewport ' +
        (moving ? 'moving ' : '') +
        (view.canPan ? 'pannable ' : '') +
        (placement ? 'editing ' : '') +
        (night ? 'night ' : '') +
        (game.weather === 'rain' && scene !== 'room' ? 'rain ' : '') +
        (!game.effects ? 'calm' : '')
      }
      {...events}
    >
      <div
        className={'world ' + scene}
        style={{ transform: view.transform, '--unit': view.unit } as CSSProperties}
      >
        <img
          draggable="false"
          className="land"
          src={'/art/' + (night ? (scene === 'map' ? 'night' : 'moon' + scene) : scene) + '.webp'}
          alt=""
        />
        <Life placed={placed} activeDesks={activeDesks} />
        {!placement && <Hotspots />}
        <Decorations />
        {!placement && <Actors camera={camera} second={second} more={more} />}
        {floats
          .filter((f) => !f.botId && f.x != null && f.y != null)
          .map((f) => (
            <em key={f.id} className="float-pop world-pop" style={{ left: f.x, top: f.y }} aria-hidden="true">
              {f.text}
            </em>
          ))}
      </div>
    </main>
  )
}
