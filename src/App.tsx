import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useBridge } from './agents/useBridge'
import { agentNames, type Scene } from './game/catalog'
import { live, loadGame, petBot, storageKey, sync, tick, type Placed } from './game/model'
import { TownContext, type FloatNote, type Page, type Panel, type Placement } from './ui/context'
import Hud from './ui/Hud'
import Panels from './ui/Panels'
import { chime, syncBgm } from './ui/sound'
import { useCamera } from './world/camera'
import World from './world/World'

export default function App() {
  const [game, setGame] = useState(loadGame)
  const [scene, setScene] = useState<Scene>('map')
  const [stack, setStack] = useState<Panel[]>([])
  const [placement, setPlacement] = useState<Placement>()
  const [selected, select] = useState<Placed>()
  const [draft, setDraft] = useState('')
  const [directory, setDirectory] = useState<string>()
  const panel = stack.at(-1)
  const link = useBridge(panel?.page === 'job' ? panel.id : undefined)
  const camera = useCamera(scene)
  const [message, setMessage] = useState('')
  const [petBubbles, setPetBubbles] = useState<Record<string, string>>({})
  const [floats, setFloats] = useState<FloatNote[]>([])
  const petTimers = useRef<Record<string, number>>({})
  const floatSeq = useRef(0)
  const floatTimers = useRef<Set<number>>(new Set())
  const gameRef = useRef(game)
  gameRef.current = game
  const serializedRef = useRef('')
  const timer = useRef(0)
  const [hour, setHour] = useState(() => new Date().getHours())
  const night = game.theme === 'auto' ? hour >= 19 || hour < 6 : game.theme === 'night'
  const emitFloat = useCallback((text: string, target?: { botId?: string; x?: number; y?: number }) => {
    const id = ++floatSeq.current
    setFloats((prev) => [...prev.slice(-7), { id, text, ...target }])
    const t = window.setTimeout(() => {
      floatTimers.current.delete(t)
      setFloats((prev) => prev.filter((f) => f.id !== id))
    }, 1600)
    floatTimers.current.add(t)
  }, [])
  const tell = useCallback((text: string, success = false) => {
    clearTimeout(timer.current)
    setMessage(text)
    if (gameRef.current.sound && success) chime('ok')
    timer.current = window.setTimeout(() => setMessage(''), 2800)
  }, [])
  const pet = useCallback(
    (botId: string) => {
      const result = petBot(gameRef.current, botId)
      if (!result.line) return
      if (!result.cooled) {
        setGame((g) => petBot(g, botId).next)
        if (gameRef.current.sound) chime('pet')
        emitFloat('❤ +8 心情', { botId })
      } else {
        tell(result.line)
      }
      setPetBubbles((prev) => ({ ...prev, [botId]: result.line }))
      clearTimeout(petTimers.current[botId])
      petTimers.current[botId] = window.setTimeout(() => {
        setPetBubbles((prev) => {
          const copy = { ...prev }
          delete copy[botId]
          return copy
        })
      }, 3200)
    },
    [tell, emitFloat],
  )
  useEffect(() => {
    syncBgm(Boolean(game.bgm && game.sound), night)
  }, [game.bgm, game.sound, night])
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      Object.values(petTimers.current).forEach(clearTimeout)
      floatTimers.current.forEach(clearTimeout)
      syncBgm(false, false)
    },
    [],
  )
  const close = () => {
    setStack([])
    link.clear()
  }
  const back = () => {
    setStack((s) => s.slice(0, -1))
    link.clear()
  }
  function open(page: Page, id?: string) {
    setMessage('')
    link.clear()
    if (game.sound) chime('tap')
    setStack((s) => [...s, { page, id }])
  }
  function go(s: Scene) {
    setScene(s)
    setPlacement(undefined)
    camera.focus()
    close()
    if (game.sound) chime('open')
  }
  function place(p?: Placement) {
    if (p && !placement) camera.focus()
    if (p) close()
    setPlacement(p)
  }
  const inspect = (p: Placed) => {
    select(p)
    open('item')
  }
  useEffect(() => {
    const id = setInterval(() => {
      setGame((g) => tick(g, Date.now()))
      setHour(new Date().getHours())
    }, 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    try {
      const serialized = JSON.stringify(game)
      serializedRef.current = serialized
      localStorage.setItem(storageKey, serialized)
    } catch {
      tell('浏览器无法保存进度，请检查存储权限')
    }
  }, [game, tell])
  useEffect(() => {
    function read(e: StorageEvent) {
      if (e.key === storageKey && e.newValue && e.newValue !== serializedRef.current) setGame(loadGame())
    }
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [])
  const previous = useRef(new Set<string>())
  useEffect(() => {
    const data = link.data
    if (!data) return
    const finished = data.tasks.filter((t) => previous.current.has(t.id) && t.status !== 'running')
    previous.current = new Set(data.tasks.filter((t) => t.status === 'running').map((t) => t.id))
    const prevGame = gameRef.current
    const nextGame = sync(prevGame, data)
    const gain = nextGame.bolt - prevGame.bolt
    if (finished.length) {
      if (finished.length === 1) {
        const done = finished[0]
        const botName =
          live(prevGame).find((b) => b.agent === done.agentId)?.name ||
          agentNames[done.agentId] ||
          done.agentId
        if (done.status === 'completed') {
          tell(botName + ' 完成任务！' + (gain > 0 ? ' +' + gain + ' Bolt' : ''), true)
        } else if (done.status === 'failed') {
          if (prevGame.sound) chime('err')
          tell(botName + ' 任务失败，点任务查看原因')
        } else {
          tell(botName + ' 任务已取消')
        }
      } else {
        const completedCount = finished.filter((t) => t.status === 'completed').length
        tell(
          finished.length + ' 项任务已结束' + (gain > 0 ? ' · +' + gain + ' Bolt' : ''),
          completedCount > 0,
        )
      }
    }
    if (nextGame !== prevGame) setGame((g) => sync(g, data))
  }, [link.data, tell])
  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || panel) return
    if (e.key === 'Escape') {
      if (placement) setPlacement(undefined)
      else if (scene !== 'map') go('map')
      else camera.focus()
    } else if (!placement && e.key.toLowerCase() === 'n') open('compose')
    else if (e.key === '=' || e.key === '+') camera.zoomBy(1.25)
    else if (e.key === '-') camera.zoomBy(0.8)
  })
  useEffect(() => {
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])
  return (
    <TownContext.Provider
      value={{
        game,
        setGame,
        link,
        scene,
        go,
        night,
        panel,
        open,
        back,
        close,
        tell,
        placement,
        place,
        selected,
        inspect,
        draft,
        setDraft,
        directory,
        setDirectory,
        petBubbles,
        pet,
        floats,
        emitFloat,
      }}
    >
      <World camera={camera} />
      <Hud camera={camera} />
      {panel && <Panels nested={stack.length > 1} message={message} />}
      {!panel && message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </TownContext.Provider>
  )
}
