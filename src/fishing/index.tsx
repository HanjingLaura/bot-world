import { memo, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Fish } from './Fish'
import { Harbor } from './Harbor'
import {
  act,
  advance,
  BITE_WINDOW,
  fishNames,
  initialRound,
  PERFECT_RADIUS,
  pointer,
  radius,
  rarity,
  REEL_WINDOW,
  type Round,
} from './game'
import './fishing.css'
export { fishNames } from './game'

export type FishingProps = {
  onCatch: (species: number) => void
  counts: number[]
  sound: boolean
}

const verbs = {
  idle: '抛竿',
  cast: '提竿',
  bite: '快提竿',
  reel: '收线',
  landed: '再钓一条',
  lost: '再试一次',
}

function cue(round: Round) {
  switch (round.phase) {
    case 'idle':
      return '浮标下沉时提竿，再对准绿区收线'
    case 'cast':
      return '等一等，看好浮标…'
    case 'bite':
      return '有鱼咬钩了！'
    case 'reel':
      return round.reason || (round.hits ? '命中！再对准绿区收一次' : '绿区收两次，金区一次钓起')
    case 'lost':
      return round.reason
    case 'landed':
      return `${round.perfect ? '正中！' : '钓到了'}${fishNames[round.fish]}${round.isNew ? ' · 新发现' : ''}`
  }
}

const Collection = memo(function Collection({
  counts,
  selection,
  select,
}: {
  counts: number[]
  selection: number | null
  select: (index: number) => void
}) {
  const details = (i: number) => `${fishNames[i]} · ${rarity(i)} × ${counts[i] ?? 0}`
  return (
    <div className="bw-fishing-book">
      <div className="bw-fishing-book-title">
        <span>
          鱼类图鉴　{fishNames.filter((_, i) => counts[i]).length}/{fishNames.length}
        </span>
        <span>{selection === null ? '点击查看' : details(selection)}</span>
      </div>
      <div className="bw-fishing-species">
        {fishNames.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-label={details(i)}
            aria-pressed={selection === i}
            title={details(i)}
            data-found={!!counts[i]}
            onClick={() => select(i)}
          >
            <Fish index={i} />
          </button>
        ))}
      </div>
    </div>
  )
})

function play(context: AudioContext, tones: number[]) {
  tones.forEach((frequency, i) => {
    const note = context.createOscillator()
    const gain = context.createGain()
    const time = context.currentTime + i * 0.09
    note.type = 'triangle'
    note.frequency.value = frequency
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(0.09, time + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.19)
    note.connect(gain).connect(context.destination)
    note.start(time)
    note.stop(time + 0.2)
  })
}

export default function Fishing({ onCatch, counts, sound }: FishingProps) {
  const [round, setRound] = useState(initialRound)
  const [selection, select] = useState<number | null>(null)
  const live = useRef(initialRound)
  const root = useRef<HTMLDivElement>(null)
  const audio = useRef<AudioContext | null>(null)
  const cursor = useRef<HTMLSpanElement>(null)
  const clock = useRef<HTMLSpanElement>(null)

  useEffect(
    () => () => {
      void audio.current?.close()
      audio.current = null
    },
    [],
  )

  const transition = useCallback(
    (next: Round) => {
      live.current = next
      setRound(next)
      if (clock.current) clock.current.style.transform = 'scaleX(1)'
      if (cursor.current) cursor.current.style.left = '0%'
      if (next.phase === 'landed') {
        select(next.fish)
        onCatch(next.fish)
      }
      if (!sound || !window.AudioContext) return
      try {
        const context = (audio.current ??= new AudioContext())
        if (context.state === 'suspended') void context.resume().catch(() => {})
        switch (next.phase) {
          case 'cast':
            play(context, [450, 625, 812])
            break
          case 'bite':
            play(context, [780, 1100, 780, 1100])
            break
          case 'reel':
            play(context, next.reason ? [306, 252] : next.hits ? [760, 988] : [660])
            break
          case 'landed':
            play(context, [523, 659, 784, 1046, 1318])
            break
          case 'lost':
            play(context, [378, 270, 202])
            break
        }
      } catch {
        /* Audio may be disabled by the browser. */
      }
    },
    [sound, onCatch],
  )

  const press = useCallback(() => {
    const next = act(live.current, counts)
    if (next !== live.current) transition(next)
  }, [counts, transition])

  // New props from the live town should never reset a running frame clock.
  const onSpace = useEffectEvent(press)
  const onPhaseChange = useEffectEvent(transition)

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey)
        return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest(
          'button:not(.bw-fishing-action):not(.bw-fishing-canvas), input, textarea, select, [contenteditable="true"], a',
        )
      )
        return
      if (!root.current?.getClientRects().length) return
      event.preventDefault()
      if (!event.repeat) onSpace()
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])

  useEffect(() => {
    if (!['cast', 'bite', 'reel'].includes(round.phase)) return
    let last = performance.now(),
      frame = 0
    const tick = (now: number) => {
      const current = live.current
      if (current.phase !== round.phase) return
      // Bound elapsed time after tab switches. Only two small indicators change per frame.
      const delta = document.hidden ? 0 : Math.max(0, Math.min(60, now - last))
      last = now
      const next = advance(current, delta)
      if (next.phase !== current.phase) return onPhaseChange(next)
      live.current = next
      if (cursor.current) cursor.current.style.left = pointer(next) * 100 + '%'
      if (clock.current)
        clock.current.style.transform = `scaleX(${1 - next.age / (next.phase === 'bite' ? BITE_WINDOW : REEL_WINDOW)})`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [round.phase])

  const size = radius(round.fish)
  const region = (width: number) => ({
    width: width * 200 + '%',
    left: (round.center - width) * 100 + '%',
  })
  return (
    <div className="bw-fishing" data-phase={round.phase} ref={root}>
      <button
        className="bw-fishing-canvas"
        type="button"
        tabIndex={-1}
        aria-label={'点画面' + verbs[round.phase]}
        onClick={press}
      >
        <Harbor phase={round.phase} fish={round.fish} hits={round.hits} />
        {round.phase === 'reel' && (
          <span className="bw-fishing-bar" aria-hidden="true">
            <span className="bw-fishing-zone" style={region(size)} />
            <span className="bw-fishing-center" style={region(PERFECT_RADIUS)} />
            <span className="bw-fishing-needle" ref={cursor} />
          </span>
        )}
        {(round.phase === 'bite' || round.phase === 'reel') && (
          <span className="bw-fishing-clock">
            <span ref={clock} />
          </span>
        )}
      </button>
      <div className="bw-fishing-cue" role="status">
        {cue(round)}
      </div>
      <button
        type="button"
        onClick={press}
        className="bw-fishing-action"
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }}
      >
        <span>
          {verbs[round.phase]}
          {round.phase === 'reel' && `  ${round.hits}/2`}
        </span>
        <kbd>空格</kbd>
      </button>
      <Collection counts={counts} selection={selection} select={select} />
    </div>
  )
}
