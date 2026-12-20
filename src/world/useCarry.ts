import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import type { Camera } from './camera'
import type { Scene } from '../game/catalog'
import { useTown } from '../ui/context'
import { blocked, care, running, type Bot } from '../game/model'

const labels: Record<string, string> = {
  room: '派任务',
  clinic: '治疗',
  bakery: '喂食',
  play: '玩耍',
  grave: '休息',
  harbor: '钓鱼',
  fountain: '休息',
}
const meadowLabels: Record<string, string> = {
  play: '露营玩耍',
  fish: '瀑布钓鱼',
}
export const dropLabel = (key: string, scene?: Scene) =>
  scene === 'meadow' ? meadowLabels[key] : labels[key]

// Carry within the map layer, converting screen space back to map pixels.
// Pointer capture keeps touch drags active outside the sprite's bounds.
export function useCarry(bot: Bot, camera: Camera) {
  const { game, setGame, scene, open, tell, link, emitFloat } = useTown()
  const press = useRef<{ x: number; y: number; id: number } | undefined>(undefined)
  const frame = useRef(0)
  const moved = useRef(false)
  const latest = useRef(camera)
  latest.current = camera
  const carried = useRef<HTMLButtonElement | null>(null)
  const target = useRef<HTMLElement | null>(null)
  function end() {
    cancelAnimationFrame(frame.current)
    press.current = undefined
    const el = carried.current
    if (!el) return
    el.classList.remove('carrying')
    el.closest('.viewport')?.classList.remove('carrying-bot')
    target.current?.classList.remove('over')
    carried.current = null
    target.current = null
  }
  useEffect(() => end, [])
  function down(e: PointerEvent<HTMLButtonElement>) {
    if ((scene !== 'map' && scene !== 'meadow') || e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    latest.current.resetClick()
    press.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    moved.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const p = press.current
    if (!p || e.pointerId !== p.id) return
    e.stopPropagation()
    if (!moved.current && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 8) return
    p.x = e.clientX
    p.y = e.clientY
    if (moved.current) return
    moved.current = true
    const el = (carried.current = e.currentTarget)
    const world = el.closest<HTMLElement>('.world')!
    const view = world.parentElement!
    const spots = Array.from(world.querySelectorAll<HTMLElement>('[data-drop]'))
    view.classList.add('carrying-bot')
    el.classList.add('carrying')
    function draw() {
      const rect = world.getBoundingClientRect()
      const x = ((p!.x - rect.left) * 1672) / rect.width,
        y = ((p!.y - rect.top) * 941) / rect.height
      if (latest.current.view.canPan) {
        const edge = (v: number, size: number) => (v < 34 ? 6 : v > size - 34 ? -6 : 0)
        const dx = edge(p!.x, innerWidth),
          dy = edge(p!.y, innerHeight)
        if (dx || dy) latest.current.pan(dx, dy)
      }
      el.style.setProperty('--carry', 'translate3d(' + x + 'px,' + (y + 30) + 'px,0)')
      const hit = spots.find(
        (s) =>
          x >= s.offsetLeft &&
          y >= s.offsetTop &&
          x <= s.offsetLeft + s.offsetWidth &&
          y <= s.offsetTop + s.offsetHeight,
      )
      if (target.current !== hit) {
        target.current?.classList.remove('over')
        target.current = hit ?? null
        hit?.classList.add('over')
      }
      frame.current = requestAnimationFrame(draw)
    }
    draw()
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    if (press.current?.id !== e.pointerId) return
    const hit = target.current?.dataset.drop
    end()
    if (!moved.current || !hit) return
    const task = running(link.data?.tasks || [], bot)
    if (task) return open('job', task.id)
    if (hit === 'room') return open(bot.agent ? 'compose' : 'binding', bot.id)
    if (hit === 'harbor' || hit === 'fish') return open('fish')
    if (hit === 'bakery' && !game.bread) return open('bakery')
    const action = hit === 'clinic' ? 'treat' : hit === 'bakery' ? 'meal' : hit === 'play' ? 'play' : 'nap'
    const next = care(game, bot.id, action)
    if (next === game) return tell(blocked(bot) || '现在还不需要')
    setGame(next)
    const hint =
      action === 'meal'
        ? '+40 饱腹'
        : action === 'play'
          ? '玩耍 +30 心情'
          : action === 'treat'
            ? '开始治疗'
            : '休息 +15 心情'
    emitFloat(hint, { botId: bot.id })
    tell(bot.name + ' · ' + (dropLabel(hit, scene) ?? labels[hit]), true)
  }
  return {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onClick: (e: React.MouseEvent) => {
      if (!moved.current || !e.detail) {
        const job = running(link.data?.tasks || [], bot)
        if (job) open('job', job.id)
        else open('bot', bot.id)
      }
      moved.current = false
    },
  }
}
