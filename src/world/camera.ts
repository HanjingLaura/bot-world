import { useState, useRef, useLayoutEffect } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import type { Scene } from '../game/catalog'
type Pos = { x: number; y: number }
const clamp = (n: number, bound: number) => Math.max(-bound, Math.min(n, bound))
function camera(scene: Scene, zoom = 1, x = 0, y = 0) {
  const w = window.innerWidth,
    h = window.innerHeight
  const inside = scene === 'room'
  const portrait = w < h
  const width = inside ? Math.max(w, h * 1.61) : Math.max(h * (portrait ? 1.39 : 1.53), Math.min(w, h * 1.82))
  const height = inside ? Math.max(h, w / 1.95) : h * (portrait ? 0.83 : 0.91)
  const minZoom = inside ? 1 : Math.min(0.9, Math.max(0.5, w / width))
  zoom = Math.max(minZoom, Math.min(2.6, zoom))
  const sx = (width / 1672) * zoom,
    sy = (height / 941) * zoom
  const dx = clamp(x, Math.max(0, (width * zoom - w) / 2))
  const dy = clamp(y, Math.max(0, (height * zoom - h) / 2))
  const offset = inside ? 0 : Math.min(27, h * 0.031)
  return {
    zoom,
    minZoom,
    sx,
    sy,
    x: dx,
    y: dy,
    transform: 'translate3d(' + dx + 'px,' + (dy - offset) + 'px,0) scale(' + sx + ',' + sy + ')',
    unit: Math.max(0.85, Math.min(1.9, 1 / sx)),
    canPan: width * zoom > w + 1 || height * zoom > h + 1,
  }
}
export function useCamera(scene: Scene) {
  const [view, set] = useState(() => camera(scene))
  const active = useRef(new Map<number, Pos>())
  const drag = useRef(false)
  const first = useRef<Pos>({ x: 0, y: 0 })
  const [moving, move] = useState(false)
  useLayoutEffect(() => {
    set(camera(scene))
    const resize = () => set((v) => camera(scene, v.zoom, v.x, v.y))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [scene])
  function zoomBy(factor: number, x = innerWidth / 2, y = innerHeight / 2) {
    set((v) => {
      const z = Math.max(v.minZoom, Math.min(2.6, v.zoom * factor)),
        k = z / v.zoom
      return camera(
        scene,
        z,
        v.x * k + (x - innerWidth / 2) * (1 - k),
        v.y * k + (y - innerHeight / 2) * (1 - k),
      )
    })
  }
  function focus(x = 836, y = 470, zoom = 1) {
    const v = camera(scene, zoom)
    set(camera(scene, zoom, (836 - x) * v.sx, (470 - y) * v.sy))
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return
    const { clientX: x, clientY: y } = e
    if (!active.current.size) {
      drag.current = false
      first.current = { x, y }
    }
    active.current.set(e.pointerId, { x, y })
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  function motion(e: PointerEvent) {
    const p = active.current,
      old = p.get(e.pointerId)
    if (!old) return
    const { clientX: x, clientY: y } = e
    if (p.size === 1 && !drag.current && Math.hypot(first.current.x - x, first.current.y - y) < 6) return
    drag.current = true
    move(true)
    if (p.size === 2) {
      const next = Array.from(p.entries()).find(([id]) => id !== e.pointerId)![1]
      const ratio =
        Math.hypot(x - next.x, y - next.y) / Math.max(1, Math.hypot(old.x - next.x, old.y - next.y))
      zoomBy(ratio, (x + next.x) / 2, (y + next.y) / 2)
    } else if (view.canPan) set((v) => camera(scene, v.zoom, v.x + x - old.x, v.y + y - old.y))
    p.set(e.pointerId, { x, y })
  }
  function up(e: PointerEvent) {
    active.current.delete(e.pointerId)
    if (!active.current.size) move(false)
  }
  const events = {
    onPointerDown: down,
    onPointerMove: motion,
    onPointerUp: up,
    onPointerCancel: up,
    onLostPointerCapture: up,
    onWheel: (e: WheelEvent) => zoomBy(Math.exp(-Math.sign(e.deltaY) * 0.12), e.clientX, e.clientY),
    onClickCapture: (e: React.MouseEvent) => {
      if (drag.current && e.detail) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
  }
  function pan(x: number, y: number) {
    set((v) => camera(scene, v.zoom, v.x + x, v.y + y))
  }
  return {
    view,
    events,
    focus,
    zoomBy,
    moving,
    pan,
    resetClick: () => {
      drag.current = false
    },
  }
}
export type Camera = ReturnType<typeof useCamera>
