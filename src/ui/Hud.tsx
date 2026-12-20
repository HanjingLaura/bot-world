import { useEffect, useRef, useState } from 'react'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Crosshair from 'lucide-react/icons/crosshair'
import Home from 'lucide-react/icons/home'
import Minus from 'lucide-react/icons/minus'
import Moon from 'lucide-react/icons/moon'
import Plus from 'lucide-react/icons/plus'
import Settings from 'lucide-react/icons/settings'
import Volume2 from 'lucide-react/icons/volume-2'
import VolumeX from 'lucide-react/icons/volume-x'
import X from 'lucide-react/icons/x'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import Monitor from 'lucide-react/icons/monitor'
import { agentNames, costume, goods, icon, plots, rate } from '../game/catalog'
import { build, cost, day, live } from '../game/model'
import { perks, readyIn } from '../game/production'
import { useTown, type Page } from './context'
import { Button, Meter } from './Controls'
import type { Camera } from '../world/camera'
import { chime } from './sound'

export function Money({ amount }: { amount: number }) {
  return (
    <span className="money">
      <img src={icon(5)} alt="Bolt" />
      {amount.toLocaleString('en-US')}
    </span>
  )
}
function Clock() {
  const { night, setGame } = useTown()
  const [now, set] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 15000)
    return () => clearInterval(id)
  }, [])
  return (
    <button
      className="clock bevel"
      title="切换昼夜"
      aria-label="切换昼夜"
      onClick={() => setGame((g) => ({ ...g, theme: night ? 'day' : 'night' }))}
    >
      {night ? <Moon fill="#a0d5ff" /> : <img src={icon(9)} alt="晴" />}
      {now.toTimeString().slice(0, 5)}
    </button>
  )
}
function Wallet() {
  const { game, open } = useTown()
  const redeemed = Math.floor(game.tokens / rate)
  const previous = useRef(redeemed)
  const [gain, show] = useState(0)
  useEffect(() => {
    const added = redeemed - previous.current
    previous.current = redeemed
    if (added <= 0) return
    if (game.sound) chime('bolt')
    show(added)
    const id = setTimeout(() => show(0), 3000)
    return () => clearTimeout(id)
  }, [redeemed, game.sound])
  return (
    <button className="wallet bevel" aria-label="Bolt 账本" onClick={() => open('ledger')}>
      <Money amount={game.bolt} />
      <span className="gold-plus">
        <Plus size={17} strokeWidth={4} />
      </span>
      {!!gain && (
        <span className="payout" role="status" key={redeemed}>
          {game.effects &&
            [0, 1, 2, 3, 4].map((i) => (
              <img
                key={i}
                alt=""
                src={icon(5)}
                style={{ animationDelay: i * 85 + 'ms', left: i * 23 + '%' }}
              />
            ))}
          +{gain.toLocaleString('en-US')} Bolt
        </span>
      )}
    </button>
  )
}
function Pantry() {
  const { game, open } = useTown()
  return (
    <button className="pantry bevel" aria-label="面包储备" title="去面包店" onClick={() => open('bakery')}>
      <img src={icon(6)} alt="" />
      <span>{game.bread}</span>
    </button>
  )
}
function LiveMission() {
  const { link, game, open, go, scene } = useTown()
  const runningTasks = link.data?.tasks.filter((t) => t.status === 'running') || []
  const [, bump] = useState(0)
  useEffect(() => {
    if (!runningTasks.length) return
    const id = setInterval(() => bump((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [runningTasks.length])
  if (!runningTasks.length) return null
  const first = runningTasks[0]
  const bot =
    live(game).find((b) => b.agent === first.agentId) ?? game.bots.find((b) => b.agent === first.agentId)
  const name = bot?.name || agentNames[first.agentId] || first.agentId
  const secs = Math.max(0, Math.floor((Date.now() - first.createdAt) / 1000))
  const timer = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')
  return (
    <div className="live-mission bevel" role="status">
      <button
        type="button"
        className="live-mission-main"
        onClick={() => (runningTasks.length > 1 ? open('monitor') : open('job', first.id))}
      >
        <img src={costume(bot?.skin ?? 0)} alt="" />
        <i className="dot doing" />
        <span className="live-mission-text">
          {runningTasks.length > 1
            ? runningTasks.length + ' 项任务执行中'
            : name + ' · ' + (first.activity || '工作中')}
        </span>
        <span className="live-mission-time">{timer}</span>
      </button>
      {scene !== 'room' && (
        <button
          type="button"
          className="live-mission-room"
          aria-label="去工作室看工位"
          title="去工作室"
          onClick={() => go('room')}
        >
          <Monitor size={16} />
        </button>
      )}
    </div>
  )
}
function Header() {
  const { game, open, scene, go, setGame, link } = useTown()
  return (
    <header className="hud">
      {scene === 'map' ? (
        <button className="island bevel" aria-label="小岛信息" onClick={() => open('profile')}>
          <img src={icon(8)} className="avatar" alt="" />
          <span className="isle-text">
            <span className="isle-title">
              {game.name}
              <ChevronDown size={18} strokeWidth={3} />
            </span>
            <span className="level">
              <span>Lv.{Math.floor(game.xp / 100) + 1}</span>
              <Meter label="经验" value={game.xp % 100} />
            </span>
          </span>
        </button>
      ) : (
        <Button className="return" onClick={() => go('map')}>
          <ArrowLeft size={20} />
          回主岛
        </Button>
      )}
      <div className="hud-right">
        <Clock />
        <Pantry />
        <Wallet />
        <button
          className="bevel square audio"
          onClick={() => {
            if (!game.sound) chime('open')
            setGame((g) => ({ ...g, sound: !g.sound }))
          }}
          aria-label={game.sound ? '关闭音效' : '开启音效'}
        >
          {game.sound ? <Volume2 /> : <VolumeX />}
        </button>
        <button className="bevel square" onClick={() => open('settings')} aria-label="设置">
          <Settings />
          {link.offline && <b className="alert" />}
        </button>
      </div>
    </header>
  )
}
const dock: [string, Page, number][] = [
  ['居民', 'residents', 0],
  ['任务', 'jobs', 1],
  ['派任务', 'compose', 2],
  ['建造', 'shop', 3],
  ['背包', 'bag', 4],
]
function Dock() {
  const { link, open } = useTown()
  const n = link.data?.tasks.filter((t) => t.status === 'running').length || 0
  return (
    <nav className="dock bevel" aria-label="主菜单">
      {dock.map(([label, page, img], i) => (
        <button key={page} className={i === 2 ? 'dispatch bevel' : ''} onClick={() => open(page)}>
          <img src={icon(img)} alt="" />
          {label}
          {i === 1 && n > 0 && (
            <b className="alert" aria-hidden="true">
              {n}
            </b>
          )}
        </button>
      ))}
    </nav>
  )
}
function ConfirmBuild() {
  const { game, setGame, placement: p, place, scene, open, tell } = useTown()
  if (!p || scene === 'room') return null
  const item = goods[p.item]
  const confirm = () => {
    if (p.slot === undefined) return
    if (p.from?.slot === p.slot && p.from.area === scene) {
      place()
      return
    }
    const next = build(game, { area: scene, slot: p.slot, item: p.item }, p.from)
    if (next === game) return tell('这里暂时不能建造')
    setGame(next)
    place()
    tell('已放置' + item.name, true)
  }
  const full = plots[scene].every((_, i) =>
    game.placed.some((q) => q.area === scene && q.slot === i && q !== p.from),
  )
  return (
    <div className="build-strip bevel">
      <button
        className="square"
        aria-label="取消建造"
        onClick={() => {
          place()
          open('shop')
        }}
      >
        <X />
      </button>
      <img src={item.src} alt="" />
      <div>
        {item.name}
        <small>{full ? '地块已满' : p.slot === undefined ? '点 + 选择位置' : '确认放在这里？'}</small>
      </div>
      <Button disabled={p.slot === undefined || full} className="primary" onClick={confirm}>
        <Check size={18} />
        {p.from || !cost(game, p.item) ? '放置' : <Money amount={item.price} />}
      </Button>
    </div>
  )
}
export default function Hud({ camera }: { camera: Camera }) {
  const { view, zoomBy, focus } = camera
  const { game, open, placement, scene, go, link, night } = useTown()
  const alert = game.goals.some((i) => !game.claimed.includes(i)) || game.gift !== day()
  const meadowReady =
    game.unlocked &&
    scene !== 'meadow' &&
    game.placed.some(
      (p) =>
        p.area === 'meadow' &&
        perks[p.item] &&
        readyIn(game, p, Date.now()) === 0 &&
        (p.item !== 11 || night),
    )
  return (
    <>
      <Header />
      {!placement && <LiveMission />}
      {!placement && (
        <>
          <aside className="side-left">
            <button className="mail bevel square" aria-label="岛民手册" onClick={() => open('goals')}>
              <img src={icon(10)} alt="" />
              {alert && <b className="alert" />}
            </button>
            <button className="square bevel" aria-label="岛屿地图" onClick={() => open('travel')}>
              <img src={icon(8)} alt="" />
              {meadowReady && <b className="alert gold" />}
            </button>
          </aside>
          <button className="link-status bevel" onClick={() => open('agents')} aria-label="接入 Agent">
            <i className={'dot ' + (!link.offline && link.data ? 'ready' : '')} />
            {link.offline
              ? '服务离线'
              : link.data
                ? '发现 ' + link.data.agents.filter((a) => a.available).length + ' 个 Agent'
                : '连接中'}
          </button>
          <Dock />
        </>
      )}
      {placement && <ConfirmBuild />}
      <aside className="side-right">
        <div className="zoom bevel">
          <button title="放大" aria-label="放大" disabled={view.zoom >= 2.6} onClick={() => zoomBy(1.25)}>
            <Plus />
          </button>
          <button
            title="缩小"
            aria-label="缩小"
            disabled={view.zoom <= view.minZoom}
            onClick={() => zoomBy(0.8)}
          >
            <Minus />
          </button>
        </div>
        <button className="square bevel" aria-label="地图回正" onClick={() => focus()}>
          <Crosshair />
        </button>
        {scene !== 'map' && !placement && (
          <button className="square bevel home" aria-label="返回主岛" onClick={() => go('map')}>
            <Home />
          </button>
        )}
      </aside>
    </>
  )
}
