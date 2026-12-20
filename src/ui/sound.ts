let ctx: AudioContext | undefined
export type ChimeKind = 'tap' | 'open' | 'ok' | 'pet' | 'eat' | 'build' | 'bolt' | 'heal' | 'flower' | 'err'
const motifs: Record<ChimeKind, { notes: number[]; step: number; dur: number; wave?: OscillatorType }> = {
  tap: { notes: [740], step: 0.075, dur: 0.095 },
  open: { notes: [520, 780], step: 0.075, dur: 0.24 },
  ok: { notes: [523, 659, 784, 1047], step: 0.075, dur: 0.26 },
  pet: { notes: [660, 880, 1047], step: 0.06, dur: 0.19, wave: 'sine' },
  eat: { notes: [440, 554, 659], step: 0.07, dur: 0.16, wave: 'triangle' },
  build: { notes: [330, 440, 587], step: 0.065, dur: 0.18, wave: 'triangle' },
  bolt: { notes: [784, 1047, 1319], step: 0.055, dur: 0.22, wave: 'sine' },
  heal: { notes: [523, 659, 784, 988], step: 0.08, dur: 0.26, wave: 'sine' },
  flower: { notes: [587, 740, 880], step: 0.1, dur: 0.34, wave: 'sine' },
  err: { notes: [340, 260], step: 0.11, dur: 0.24, wave: 'triangle' },
}
export function playNote(hz: number, offset = 0, duration = 0.33, wave: OscillatorType = 'triangle') {
  try {
    const audio = (ctx ??= new AudioContext())
    if (audio.state === 'suspended') void audio.resume()
    const osc = audio.createOscillator(),
      gain = audio.createGain()
    const t = audio.currentTime + offset
    osc.type = wave
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.exponentialRampToValueAtTime(0.115, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + duration + 0.02)
  } catch {
    /* Audio is optional. */
  }
}
export function chime(kind: ChimeKind = 'tap') {
  const { notes, step, dur, wave } = motifs[kind]
  notes.forEach((hz, i) => playNote(hz, i * step, dur, wave))
}

let bgmTimer = 0
let bgmStep = 0
let bgmEnabled = false
let bgmNight = false
const dayScale = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 783.99, 1046.5]
const nightScale = [440, 523.25, 659.25, 523.25, 349.23, 440, 523.25, 659.25]

function playBgmNote() {
  if (!bgmEnabled || typeof document === 'undefined' || document.hidden) return
  try {
    const audio = (ctx ??= new AudioContext())
    if (audio.state === 'suspended') return
    const scale = bgmNight ? nightScale : dayScale
    const hz = scale[bgmStep % scale.length]
    bgmStep++
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const t = audio.currentTime
    const dur = bgmNight ? 0.9 : 0.62
    osc.type = 'sine'
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.028, t + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + dur + 0.04)
  } catch {
    /* Audio is optional. */
  }
}

function restartBgmInterval() {
  if (bgmTimer) {
    window.clearInterval(bgmTimer)
    bgmTimer = 0
  }
  if (!bgmEnabled || typeof window === 'undefined') return
  bgmTimer = window.setInterval(playBgmNote, bgmNight ? 920 : 620)
}

export function syncBgm(enabled: boolean, night: boolean) {
  const changed = enabled !== bgmEnabled || night !== bgmNight
  bgmEnabled = enabled
  bgmNight = night
  if (!changed) return
  if (enabled && ctx?.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  restartBgmInterval()
}
