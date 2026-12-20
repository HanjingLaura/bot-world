import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  advanceBake,
  bakePrize,
  bakeZone,
  DAILY_FREE_BAKES,
  heatPointer,
  initialBake,
  pullTray,
  startBake,
  TOTAL_TRAYS,
  type BakeResult,
  type BakeRound,
} from '../game/baking'
import { day } from '../game/model'
import { useTown } from './context'
import { Button } from './Controls'
import { chime } from './sound'

const labels: Record<BakeResult, string> = {
  perfect: '完美！',
  good: '出炉',
  burn: '烤糊啦',
}

export default function Baking() {
  const { game, setGame, tell } = useTown()
  const [round, setRound] = useState<BakeRound>(initialBake)
  const [summary, setSummary] = useState('')
  const live = useRef<BakeRound>(initialBake)
  const needle = useRef<HTMLSpanElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const today = day()
  const used = game.bakesDate === today ? (game.bakesToday ?? 0) : 0
  const remaining = Math.max(0, DAILY_FREE_BAKES - used)

  const transition = useCallback(
    (next: BakeRound) => {
      live.current = next
      setRound(next)
      if (needle.current) needle.current.style.left = '0%'
      if (next.phase === 'done') {
        const res = bakePrize(game, next.results, day())
        if (res.next !== game) setGame((g) => bakePrize(g, next.results, day()).next)
        if (res.breadGain > 0 || res.perfectBonus) {
          if (game.sound) chime(res.perfectBonus ? 'ok' : 'eat')
          const text =
            '收获牛角包 × ' + res.breadGain + (res.perfectBonus ? '！满分额外赠送拿铁 + 草莓蛋糕！' : '')
          setSummary(text)
          tell(text, true)
        } else if (used >= DAILY_FREE_BAKES) {
          const text = '今日免费出炉次数已用完（练习模式）'
          setSummary(text)
        } else {
          if (game.sound) chime('err')
          setSummary('全部烤糊啦，下次早点出炉！')
        }
      }
    },
    [game, setGame, tell, used],
  )

  const act = useCallback(() => {
    const cur = live.current
    if (cur.phase === 'baking') {
      const next = pullTray(cur)
      const latest = next.results.at(-1)
      if (game.sound && next.phase !== 'done') {
        chime(latest === 'burn' ? 'err' : latest === 'perfect' ? 'ok' : 'tap')
      }
      transition(next)
    } else {
      setSummary('')
      if (game.sound) chime('open')
      transition(startBake())
    }
  }, [game.sound, transition])

  const onSpace = useEffectEvent(act)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
      const target = e.target
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      )
        return
      if (!root.current?.getClientRects().length) return
      e.preventDefault()
      if (!e.repeat) onSpace()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  useEffect(() => {
    if (round.phase !== 'baking') return
    let last = performance.now()
    let frame = 0
    const step = (now: number) => {
      const cur = live.current
      if (cur.phase !== 'baking') return
      const delta = document.hidden ? 0 : Math.max(0, Math.min(60, now - last))
      last = now
      const next = advanceBake(cur, delta)
      live.current = next
      if (needle.current) needle.current.style.left = heatPointer(next) * 100 + '%'
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [round.phase, round.tray])

  const zone = bakeZone(round.tray)
  const zoneStyle = (radius: number) => ({
    left: (round.center - radius) * 100 + '%',
    width: radius * 200 + '%',
  })

  return (
    <div className="bake-stage" ref={root}>
      <img className="banner" src="/art/bakery.webp" alt="" />
      <div className="bake-status" role="status">
        <h3>
          {round.phase === 'ready'
            ? '看好火候，连烤 3 盘牛角包'
            : round.phase === 'baking'
              ? '第 ' + (round.tray + 1) + ' / ' + TOTAL_TRAYS + ' 盘 · 对准金黄区出炉！'
              : '烘焙完成！'}
        </h3>
        <small>
          今日剩余免费出炉 {remaining} / {DAILY_FREE_BAKES} 次（不消耗 Bolt）
        </small>
      </div>
      <div className="bake-trays" aria-label="烤盘进度">
        {Array.from({ length: TOTAL_TRAYS }, (_, i) => {
          const r = round.results[i]
          return (
            <div key={i} className={'bake-tray ' + (r || '')}>
              <span>{r === 'burn' ? '🔥' : r ? '🥐' : '⬜'}</span>
              <small>{r ? labels[r] : '第' + (i + 1) + '盘'}</small>
            </div>
          )
        })}
      </div>
      {round.phase === 'baking' && (
        <div className="bake-meter" aria-hidden="true">
          <span className="bake-zone" style={zoneStyle(zone.good)} />
          <span className="bake-perfect" style={zoneStyle(zone.perfect)} />
          <span className="bake-needle" ref={needle} />
        </div>
      )}
      {summary && <p className="bake-summary">{summary}</p>}
      <Button className="primary" onClick={act}>
        {round.phase === 'ready'
          ? '开始烘焙（空格）'
          : round.phase === 'baking'
            ? '出炉！（空格）'
            : '再烤一炉'}
      </Button>
      <small>烤出即可获得对应数量牛角包；每日首次三盘全完美，额外赠送抹茶拿铁与草莓蛋糕各一份。</small>
    </div>
  )
}
