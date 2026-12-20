import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { begin, finalLength, initial, memoryPrize, repeat } from '../game/memory'
import { day } from '../game/model'
import { costume } from '../game/catalog'
import { useTown } from './context'
import { Button } from './Controls'
import { playNote } from './sound'

export default function Memory() {
  const { game, setGame } = useTown()
  const [round, set] = useState(initial)
  const [lit, light] = useState(-1)
  const [prize, award] = useState(false)
  const timer = useRef(0)
  const { pattern, progress, stage } = round
  function flash(i: number) {
    clearTimeout(timer.current)
    light(i)
    if (game.sound) playNote([392, 494, 587, 784][i])
    timer.current = window.setTimeout(() => light(-1), 325)
  }
  const signal = useEffectEvent(flash)
  useEffect(() => {
    if (stage !== 'show') return
    const flashes = pattern.map((i, n) => window.setTimeout(() => signal(i), 700 + n * 620))
    const done = setTimeout(() => set((old) => ({ ...old, stage: 'repeat' })), 700 + pattern.length * 620)
    return () => {
      flashes.forEach(clearTimeout)
      clearTimeout(done)
    }
  }, [stage, pattern])
  useEffect(() => () => clearTimeout(timer.current), [])
  function choose(i: number) {
    if (stage !== 'repeat') return
    flash(i)
    const next = repeat(round, i)
    set(next)
    if (next.stage === 'won') {
      award(game.memoryDay !== day())
      setGame((g) => memoryPrize(g))
    }
  }
  const press = useEffectEvent(choose)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && /^[1234]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey)
        press(Number(e.key) - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const title = {
    ready: '记住它们跳起的顺序',
    show: '看仔细，轮到它们了',
    repeat: '轮到你了，按顺序点它们',
    lost: '差一点，再来一局？',
    won: '全对！四轮都通过了',
  }[stage]
  return (
    <>
      <img className="banner" src="/art/play.webp" alt="" />
      <div className="memory-status" role="status">
        <h3>{title}</h3>
        {stage !== 'ready' && (
          <small>
            第 {pattern.length - 2} / {finalLength - 2} 轮
          </small>
        )}
      </div>
      <div className="pads">
        {[0, 1, 2, 3].map((i) => (
          <button
            disabled={stage !== 'repeat'}
            aria-label={'第 ' + (i + 1) + ' 只'}
            key={i}
            className={lit === i ? 'lit' : ''}
            onClick={() => choose(i)}
          >
            <img src={lit === i ? '/art/joy' + i + '.webp' : costume(i)} alt="" />
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      {stage === 'lost' ? (
        <p className="memory-answer">正确顺序　{pattern.map((i) => i + 1).join('　')}</p>
      ) : (
        <div className="pips">
          {pattern.map((v, i) => (
            <b key={i}>{i < progress ? v + 1 : '·'}</b>
          ))}
        </div>
      )}
      {stage !== 'repeat' && stage !== 'show' && (
        <Button
          className="primary"
          onClick={() => {
            set(begin())
            award(false)
          }}
        >
          {stage === 'ready' ? '开始挑战' : '再玩一次'}
        </Button>
      )}
      <small>
        {stage === 'won' && prize
          ? '全员心情已满，牛角包 +2，经验 +35。'
          : game.memoryDay === day()
            ? '今日奖励已领取，仍可继续挑战。'
            : '每天首次通关恢复全员心情，获得 2 个牛角包和 35 经验。可使用数字键 1–4。'}
      </small>
    </>
  )
}
