import { useEffect, useRef } from 'react'
import { plots, type Scene } from '../game/catalog'
import type { Placed, WeatherMode } from '../game/model'

// One transparent, pointer-free layer, independent of React and the camera.
export default function Weather({
  scene,
  night,
  weather = 'clear',
  placed = [],
  activeDesks = [],
}: {
  scene: Scene
  night: boolean
  weather?: WeatherMode
  placed?: Placed[]
  activeDesks?: number[]
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const placedRef = useRef(placed)
  const desksRef = useRef(activeDesks)
  const weatherRef = useRef<WeatherMode>(weather)
  placedRef.current = placed
  desksRef.current = activeDesks
  weatherRef.current = weather
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let frame = 0,
      last = 0
    const dots = Array.from({ length: 145 }, () => [
      Math.random() * 1672,
      Math.random() * 941,
      Math.random() * 8,
      Math.random(),
    ])
    const room = scene === 'room'
    const drawSpark = (c: CanvasRenderingContext2D, x: number, y: number, intensity: number, r: number) => {
      c.globalAlpha = intensity
      c.beginPath()
      c.moveTo(x, y - r)
      c.lineTo(x + 1, y - 1)
      c.lineTo(x + r * 1.5, y)
      c.lineTo(x + 1, y + 1)
      c.lineTo(x, y + r)
      c.lineTo(x - 1, y + 1)
      c.lineTo(x - r * 1.5, y)
      c.lineTo(x - 1, y - 1)
      c.closePath()
      c.fill()
    }
    const drawCloud = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
      c.beginPath()
      c.arc(x, y, 24 * s, 0, Math.PI * 2)
      c.arc(x + 22 * s, y - 9 * s, 28 * s, 0, Math.PI * 2)
      c.arc(x + 48 * s, y - 2 * s, 22 * s, 0, Math.PI * 2)
      c.arc(x + 26 * s, y + 8 * s, 22 * s, 0, Math.PI * 2)
      c.fill()
    }
    function draw(ts: number) {
      frame = requestAnimationFrame(draw)
      if (document.hidden || ts - last < 1000 / 30 - 1) return
      last = ts
      const c = ctx!
      c.clearRect(0, 0, 1672, 941)
      const t = ts / 1000

      // Rotating lighthouse beam on map at night
      if (scene === 'map' && night) {
        const sweep = -0.35 + Math.sin(t * 0.55) * 0.55
        const lx = 126
        const ly = 105
        const len = 390
        c.save()
        c.translate(lx, ly)
        c.rotate(sweep)
        const grad = c.createLinearGradient(0, 0, len, 0)
        grad.addColorStop(0, 'rgba(255, 243, 170, 0.42)')
        grad.addColorStop(0.55, 'rgba(255, 232, 130, 0.14)')
        grad.addColorStop(1, 'rgba(255, 232, 130, 0)')
        c.fillStyle = grad
        c.beginPath()
        c.moveTo(0, -3)
        c.lineTo(len, -58)
        c.lineTo(len, 58)
        c.lineTo(0, 3)
        c.closePath()
        c.fill()
        c.restore()
      }

      // Soft daytime drifting clouds near top edges
      const mode = weatherRef.current
      if (!night && !room) {
        c.fillStyle = mode === 'rain' ? 'rgba(205, 224, 244, 0.42)' : 'rgba(255, 255, 255, 0.34)'
        for (let i = 0; i < 3; i++) {
          const cx = ((t * (10 + i * 3.5) + i * 590) % 1920) - 130
          const cy = 48 + i * 26
          drawCloud(c, cx, cy, 0.8 + (i % 2) * 0.25)
        }
      }

      // Periodic night shooting star
      if (night && !room) {
        const cycle = t % 6.2
        if (cycle < 0.72) {
          const p = cycle / 0.72
          const sx = 240 + (Math.floor(t / 6.2) % 3) * 420 + p * 260
          const sy = 28 + p * 98
          const tail = c.createLinearGradient(sx, sy, sx - 90, sy - 34)
          tail.addColorStop(0, 'rgba(255, 252, 210, ' + (1 - p) * 0.95 + ')')
          tail.addColorStop(1, 'rgba(138, 249, 255, 0)')
          c.strokeStyle = tail
          c.lineWidth = 2.6
          c.beginPath()
          c.moveTo(sx, sy)
          c.lineTo(sx - 90, sy - 34)
          c.stroke()
          c.fillStyle = '#fffee2'
          drawSpark(c, sx, sy, (1 - p) * 0.95, 5.5)
        }
      }

      // Waterfall mist & delicate daytime rainbow prism on meadow
      if (scene === 'meadow') {
        if (!night) {
          c.save()
          c.globalAlpha = 0.16 + Math.sin(t * 0.8) * 0.04
          const colors = ['#ff85a2', '#ffd166', '#72efdd', '#8ecae6']
          for (let i = 0; i < colors.length; i++) {
            c.strokeStyle = colors[i]
            c.lineWidth = 5
            c.beginPath()
            c.arc(836, 205, 86 + i * 6, Math.PI * 1.12, Math.PI * 1.88)
            c.stroke()
          }
          c.restore()
        }
        c.fillStyle = night ? 'rgba(195, 232, 255, 0.22)' : 'rgba(255, 255, 255, 0.36)'
        for (let i = 0; i < 6; i++) {
          const p = (t * 0.38 + i * 0.166) % 1
          c.globalAlpha = Math.sin(p * Math.PI) * 0.38
          c.beginPath()
          c.arc(792 + i * 18 + Math.sin(t + i) * 12, 206 - p * 34, 15 + p * 18, 0, Math.PI * 2)
          c.fill()
        }
        // Weather overlays: global cherry blossom shower or island drizzle
        if (!room && mode === 'petals') {
          for (let i = 0; i < 60; i++) {
            const [bx, , phase, w] = dots[i]
            const life = (t * (0.12 + w * 0.07) + phase) % 1
            const px = (bx + t * 28 + Math.sin(t * 1.4 + phase) * 32) % 1672
            const py = life * 941
            c.globalAlpha = Math.sin(life * Math.PI) * 0.85
            c.fillStyle = i % 3 === 0 ? '#fff0f6' : i % 2 ? '#ffd4e8' : '#ff96bd'
            c.save()
            c.translate(px, py)
            c.rotate(t * 2.1 + phase)
            c.beginPath()
            c.ellipse(0, 0, 2.5 + w * 1.6, 5.2 + w * 2, 0, 0, Math.PI * 2)
            c.fill()
            c.restore()
          }
          c.globalAlpha = 1
        } else if (!room && mode === 'rain') {
          c.strokeStyle = night ? 'rgba(175, 222, 255, 0.42)' : 'rgba(220, 242, 255, 0.56)'
          c.lineWidth = 1.6
          c.beginPath()
          for (let i = 0; i < 70; i++) {
            const [bx, by, phase, w] = dots[i]
            const rx = (bx - t * 210 + 16720) % 1672
            const ry = ((by + t * (620 + w * 180) + phase * 90) % 960) - 20
            c.moveTo(rx, ry)
            c.lineTo(rx - 9, ry + 26)
          }
          c.stroke()
          c.strokeStyle = night ? 'rgba(160, 232, 255, 0.35)' : 'rgba(255, 255, 255, 0.45)'
          c.lineWidth = 1.4
          for (let i = 0; i < 14; i++) {
            const [bx, by, phase] = dots[i + 70]
            const k = (t * 0.9 + phase) % 1
            c.globalAlpha = (1 - k) * 0.65
            c.beginPath()
            c.ellipse(bx, 180 + (by % 690), 4 + k * 18, 1.5 + k * 6, 0, 0, Math.PI * 2)
            c.stroke()
          }
          c.globalAlpha = 1
        }

        c.globalAlpha = 1
      }

      // Placed decoration lights and cherry petals
      if (!room) {
        const areaPlots = plots[scene]
        const list = placedRef.current
        for (let i = 0; i < list.length; i++) {
          const p = list[i]
          const pos = areaPlots[p.slot]
          if (!pos) continue
          const [px, py] = pos
          if (night && (p.item === 1 || p.item === 10)) {
            const gy = p.item === 1 ? py - 52 : py - 34
            const r = p.item === 1 ? 68 + Math.sin(t * 2 + i) * 5 : 86 + Math.sin(t * 1.6 + i) * 6
            const glow = c.createRadialGradient(px, gy, 3, px, gy, r)
            glow.addColorStop(0, p.item === 1 ? 'rgba(255, 224, 130, 0.42)' : 'rgba(255, 196, 110, 0.36)')
            glow.addColorStop(1, 'rgba(255, 210, 120, 0)')
            c.fillStyle = glow
            c.beginPath()
            c.arc(px, gy, r, 0, Math.PI * 2)
            c.fill()
          }
          if (p.item === 4) {
            for (let k = 0; k < 4; k++) {
              const life = (t * 0.24 + k * 0.25 + i * 0.13) % 1
              c.globalAlpha = Math.sin(life * Math.PI) * 0.9
              c.fillStyle = k % 2 ? '#ffd4e8' : '#ff96bd'
              c.save()
              c.translate(px - 36 + k * 24 + Math.sin(t * 2 + k + i) * 14, py - 88 + life * 96)
              c.rotate(t * 1.9 + k)
              c.beginPath()
              c.ellipse(0, 0, 2.2, 4.4, 0, 0, Math.PI * 2)
              c.fill()
              c.restore()
            }
          }
        }
        // Weather overlays: global cherry blossom shower or island drizzle
        if (!room && mode === 'petals') {
          for (let i = 0; i < 60; i++) {
            const [bx, , phase, w] = dots[i]
            const life = (t * (0.12 + w * 0.07) + phase) % 1
            const px = (bx + t * 28 + Math.sin(t * 1.4 + phase) * 32) % 1672
            const py = life * 941
            c.globalAlpha = Math.sin(life * Math.PI) * 0.85
            c.fillStyle = i % 3 === 0 ? '#fff0f6' : i % 2 ? '#ffd4e8' : '#ff96bd'
            c.save()
            c.translate(px, py)
            c.rotate(t * 2.1 + phase)
            c.beginPath()
            c.ellipse(0, 0, 2.5 + w * 1.6, 5.2 + w * 2, 0, 0, Math.PI * 2)
            c.fill()
            c.restore()
          }
          c.globalAlpha = 1
        } else if (!room && mode === 'rain') {
          c.strokeStyle = night ? 'rgba(175, 222, 255, 0.42)' : 'rgba(220, 242, 255, 0.56)'
          c.lineWidth = 1.6
          c.beginPath()
          for (let i = 0; i < 70; i++) {
            const [bx, by, phase, w] = dots[i]
            const rx = (bx - t * 210 + 16720) % 1672
            const ry = ((by + t * (620 + w * 180) + phase * 90) % 960) - 20
            c.moveTo(rx, ry)
            c.lineTo(rx - 9, ry + 26)
          }
          c.stroke()
          c.strokeStyle = night ? 'rgba(160, 232, 255, 0.35)' : 'rgba(255, 255, 255, 0.45)'
          c.lineWidth = 1.4
          for (let i = 0; i < 14; i++) {
            const [bx, by, phase] = dots[i + 70]
            const k = (t * 0.9 + phase) % 1
            c.globalAlpha = (1 - k) * 0.65
            c.beginPath()
            c.ellipse(bx, 180 + (by % 690), 4 + k * 18, 1.5 + k * 6, 0, 0, Math.PI * 2)
            c.stroke()
          }
          c.globalAlpha = 1
        }

        c.globalAlpha = 1
      }

      // Studio active desk holographic sparks
      if (room) {
        const desks = desksRef.current
        for (let d = 0; d < desks.length; d++) {
          const di = desks[d]
          const dx = [475, 839, 1206][di % 3]
          const dy = di < 3 ? 410 : 650
          for (let s = 0; s < 4; s++) {
            const k = (t * 0.95 + s * 0.25 + di * 0.17) % 1
            c.fillStyle = s % 2 ? '#6ef8ff' : '#ffd863'
            drawSpark(
              c,
              dx + Math.sin(t * 3 + s * 2 + di) * 34,
              dy - k * 58,
              Math.sin(k * Math.PI) * 0.85,
              3 + (1 - k) * 3.5,
            )
          }
        }
      }

      for (let i = 0; i < dots.length; i++) {
        const [x, y, phase, w] = dots[i]
        if (room) {
          c.fillStyle = '#fffbd8'
          drawSpark(
            c,
            x + Math.sin(t + w) * 15,
            ((y + t * 8) % 600) + 255,
            Math.max(0, Math.sin(t + phase)) * 0.55,
            1 + w * 2.8,
          )
          continue
        }
        const sx = 47 + x * 0.94,
          sy = y < 448 ? (y / 448) * 350 : 789 + (y - 448) * 0.316
        if (
          sy > 876 ||
          (sy < 260 && (sx < 161 || sx > 1525)) ||
          sy < 24 ||
          (sy > 812 && (sx < 310 || sx > 1305))
        ) {
          const r = Math.max(0, Math.sin(t * 2.8 + phase * 5))
          c.fillStyle = night ? '#8af9ff' : '#ffffff'
          drawSpark(c, sx + Math.sin(t + phase) * 6, sy, r * r, 3 + 7.5 * w)
        }
        if (night && i < 48) {
          c.fillStyle = '#fff898'
          drawSpark(
            c,
            200 + x * 0.76 + Math.cos(t * 0.7 + phase) * 14,
            355 + y * 0.38 + Math.sin(t + phase) * 22,
            0.5 + 0.45 * Math.cos(t * 1.5 + i),
            3.2,
          )
        }
        if (scene === 'map' && i < 30) {
          const life = (t * 0.18 + phase) % 1
          c.globalAlpha = Math.sin(life * Math.PI)
          c.fillStyle = i % 2 ? '#ffd4e8' : '#ff96bd'
          c.save()
          c.translate(1250 + 260 * w - 165 * life + Math.cos(phase + t * 2) * 18, 440 + 284 * life)
          c.rotate(t * 2 + phase)
          c.beginPath()
          c.ellipse(0, 0, 2 + Math.sin(t * 4 + phase), 5, 0, 0, Math.PI * 2)
          c.fill()
          c.restore()
        }
        if (i < 42) {
          c.fillStyle = '#efffff'
          const k = (t * 1.35 + phase * 2) % 1
          if (scene === 'map') {
            c.globalAlpha = Math.sin(k * Math.PI) * 0.85
            const dir = i % 2 ? 1 : -1
            const y0 = i < 22 ? 429 : 455
            c.beginPath()
            c.arc(
              839 + dir * ((i < 22 ? 7 : 22) + k * (21 + w * 14)),
              y0 + (i < 22 ? 22 : 37) * k * k - 11 * Math.sin(k * Math.PI),
              1.2 + w * 1.4,
              0,
              Math.PI * 2,
            )
            c.fill()
          } else {
            c.globalAlpha = 0.55 * Math.sin(k * Math.PI)
            c.beginPath()
            c.ellipse(760 + w * 150, 50 + 145 * k * k, 2, 7 + 7 * k, 0, 0, Math.PI * 2)
            c.fill()
          }
        }
      }
      // Weather overlays: global cherry blossom shower or island drizzle
      if (!room && mode === 'petals') {
        for (let i = 0; i < 60; i++) {
          const [bx, , phase, w] = dots[i]
          const life = (t * (0.12 + w * 0.07) + phase) % 1
          const px = (bx + t * 28 + Math.sin(t * 1.4 + phase) * 32) % 1672
          const py = life * 941
          c.globalAlpha = Math.sin(life * Math.PI) * 0.85
          c.fillStyle = i % 3 === 0 ? '#fff0f6' : i % 2 ? '#ffd4e8' : '#ff96bd'
          c.save()
          c.translate(px, py)
          c.rotate(t * 2.1 + phase)
          c.beginPath()
          c.ellipse(0, 0, 2.5 + w * 1.6, 5.2 + w * 2, 0, 0, Math.PI * 2)
          c.fill()
          c.restore()
        }
        c.globalAlpha = 1
      } else if (!room && mode === 'rain') {
        c.strokeStyle = night ? 'rgba(175, 222, 255, 0.42)' : 'rgba(220, 242, 255, 0.56)'
        c.lineWidth = 1.6
        c.beginPath()
        for (let i = 0; i < 70; i++) {
          const [bx, by, phase, w] = dots[i]
          const rx = (bx - t * 210 + 16720) % 1672
          const ry = ((by + t * (620 + w * 180) + phase * 90) % 960) - 20
          c.moveTo(rx, ry)
          c.lineTo(rx - 9, ry + 26)
        }
        c.stroke()
        c.strokeStyle = night ? 'rgba(160, 232, 255, 0.35)' : 'rgba(255, 255, 255, 0.45)'
        c.lineWidth = 1.4
        for (let i = 0; i < 14; i++) {
          const [bx, by, phase] = dots[i + 70]
          const k = (t * 0.9 + phase) % 1
          c.globalAlpha = (1 - k) * 0.65
          c.beginPath()
          c.ellipse(bx, 180 + (by % 690), 4 + k * 18, 1.5 + k * 6, 0, 0, Math.PI * 2)
          c.stroke()
        }
        c.globalAlpha = 1
      }

      c.globalAlpha = 1
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [scene, night])
  return <canvas className="weather" aria-hidden="true" ref={ref} width="1672" height="941" />
}
