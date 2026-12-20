import { lazy, Suspense, useRef, useState } from 'react'
import Check from 'lucide-react/icons/check'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Download from 'lucide-react/icons/download'
import Lock from 'lucide-react/icons/lock'
import Ship from 'lucide-react/icons/ship'
import Upload from 'lucide-react/icons/upload'
import { goalLabels, howTo, goods, icon, islandPrice, places, plots, type Scene } from '../game/catalog'
import {
  catchFish,
  claimDaily,
  cost,
  dailyQuests,
  day,
  exportSave,
  importSave,
  islandCharm,
  live,
  makeWish,
  running,
  unlock,
  type Game,
} from '../game/model'
import Baking from './Baking'
import Building from './Building'
import Memory from './Memory'
import { perks } from '../game/production'
import { useTown, type Page } from './context'
import { Button, Meter, Row } from './Controls'
import { Money } from './Hud'
const Fishing = lazy(() => import('../fishing'))
function Shop({ bag = false }: { bag?: boolean }) {
  const { game, open, place, scene, go, tell } = useTown()
  const [large, setLarge] = useState(scene === 'meadow' && !bag)
  const items = goods.filter((x) => (bag ? game.items[x.id] > 0 : large ? x.id >= 8 : x.id < 8))
  function choose(i: number) {
    if (i >= 8 && scene !== 'meadow') return open('travel')
    if (cost(game, i) > game.bolt) return open('ledger')
    const area = scene === 'room' ? 'map' : scene
    if (game.placed.filter((x) => x.area === area).length >= plots[area].length)
      return tell('地块已满，点装饰可收回背包')
    if (scene === 'room') go('map')
    place({ item: i })
  }
  return (
    <>
      {bag ? (
        <Row>
          <img className="thumb" src={icon(6)} alt="" />
          <div className="flex">
            <h3>牛角包 × {game.bread}</h3>
            <small>每只恢复 40 点饱腹</small>
          </div>
          <Button onClick={() => open('bakery')}>喂食</Button>
        </Row>
      ) : (
        <Row>
          <div className="tabs flex">
            <button aria-pressed={!large} onClick={() => setLarge(false)}>
              装饰
            </button>
            <button aria-pressed={large} onClick={() => setLarge(true)}>
              建筑
            </button>
          </div>
          <button onClick={() => open('ledger')}>
            <Money amount={game.bolt} />
          </button>
        </Row>
      )}
      {bag && (
        <Row>
          <h3 className="flex">收纳的装饰</h3>
          <Button onClick={() => open('shop')}>去建造</Button>
        </Row>
      )}
      {large && scene !== 'meadow' && (
        <small>
          大型建筑需要瀑布岛的空地。
          <button className="text" onClick={() => open('travel')}>
            查看航线
          </button>
        </small>
      )}
      <div className="catalog">
        {items.map((x) => (
          <button key={x.id} onClick={() => choose(x.id)}>
            <img src={x.src} alt="" />
            <strong>{x.name}</strong>
            {perks[x.id] && <small>{perks[x.id].label}</small>}
            {game.items[x.id] ? <small>库存 × {game.items[x.id]}</small> : <Money amount={x.price} />}
          </button>
        ))}
      </div>
      {bag && (
        <>
          {!items.length && <small>点岛上的装饰，可以把它收回来。</small>}
          <Row>
            <h3 className="flex">已钓到 {game.counts.filter(Boolean).length} / 8 种鱼</h3>
            <Button onClick={() => open('fish')}>查看图鉴</Button>
          </Row>
        </>
      )}
      {!bag && (
        <button className="text" onClick={() => open('travel')}>
          {game.unlocked ? '切换岛屿' : '扩建瀑布岛'} <ChevronRight size={16} />
        </button>
      )}
    </>
  )
}
function Travel() {
  const { game, setGame, scene, go, open, tell } = useTown()
  function visit(s: Scene) {
    if (s === 'meadow' && !game.unlocked) {
      if (game.bolt < islandPrice) return open('ledger')
      setGame(unlock(game))
      tell('已开通瀑布岛航线！', true)
    }
    go(s)
  }
  return (
    <>
      {(['map', 'room', 'meadow'] as Scene[]).map((s) => (
        <button key={s} className="destination" onClick={() => visit(s)}>
          <img src={'/art/' + s + '.webp'} alt="" />
          <div className="flex">
            <h3>{s === 'map' ? game.name : places[s]}</h3>
            <small>
              {s === 'room'
                ? '查看工位和运行中的任务'
                : s === 'map'
                  ? '医院、面包店、游乐场'
                  : '12 块新土地，可建大型建筑'}
            </small>
          </div>
          {s === 'meadow' && !game.unlocked ? (
            <span>
              <Lock size={15} /> <Money amount={islandPrice} />
            </span>
          ) : scene === s ? (
            '当前'
          ) : (
            <ChevronRight size={18} />
          )}
        </button>
      ))}
      {!game.unlocked && (
        <small>
          开通瀑布岛航线花费 {islandPrice} Bolt，永久解锁。现有 {game.bolt} Bolt。
        </small>
      )}
      <Button onClick={() => open('fish')}>
        <Ship size={19} />
        去钓鱼
      </Button>
    </>
  )
}
function Guide() {
  const { game, setGame, open, tell } = useTown()
  const gift = game.gift !== day()
  function claim(i: number) {
    const items = game.items.slice()
    items[[2, 3, 1, 6, 5, 4, 11][i]]++
    setGame({ ...game, items, xp: game.xp + 20, claimed: [...game.claimed, i] })
    tell('装饰已放入背包，经验 +20', true)
  }
  const actions: Page[] = ['bakery', 'play', 'shop', 'fish', 'compose', 'travel', 'fish']
  const today = day()
  const daily = game.daily?.day === today ? game.daily : { day: today, done: [], claimed: [] }
  return (
    <>
      <Row>
        <img className="thumb" src={icon(4)} alt="" />
        <div className="flex">
          <h3>每日补给</h3>
          <small>牛角包 × 3</small>
        </div>
        <Button
          disabled={!gift}
          className="primary"
          onClick={() => {
            setGame({ ...game, gift: day(), bread: game.bread + 3 })
            tell('牛角包 +3', true)
          }}
        >
          {gift ? '领取' : '已领取'}
        </Button>
      </Row>
      <h3>
        每日委托 · {daily.done.length} / {dailyQuests.length}
      </h3>
      <div className="daily-list">
        {dailyQuests.map((q, i) => {
          const done = daily.done.includes(i)
          const claimed = daily.claimed.includes(i)
          return (
            <div className="row entry" key={q.label}>
              <div className="flex">
                <strong>{q.label}</strong>
                <small>
                  {q.hint} · 奖励 {q.reward}、经验 +{q.xp}
                </small>
              </div>
              {claimed ? (
                <Check />
              ) : done ? (
                <Button
                  className="primary"
                  onClick={() => {
                    setGame((g) => claimDaily(g, i, today))
                    tell('已领取' + q.reward, true)
                  }}
                >
                  领奖励
                </Button>
              ) : (
                <small>未完成</small>
              )}
            </div>
          )
        })}
      </div>
      <h3>
        岛上见闻 · {game.goals.length} / {goalLabels.length}
      </h3>
      <div className="list">
        {goalLabels.map((name, i) => {
          const done = game.goals.includes(i),
            claimed = game.claimed.includes(i)
          const reward = goods[[2, 3, 1, 6, 5, 4, 11][i]]
          return (
            <div className="row entry" key={name}>
              <img src={reward.src} alt="" />
              <div className="flex">
                <strong>{name}</strong>
                <small>{done ? '获得' + reward.name : howTo[i]}</small>
              </div>
              {claimed ? (
                <Check />
              ) : (
                <Button
                  className={done ? 'primary' : ''}
                  onClick={() => (done ? claim(i) : open(actions[i]))}
                >
                  {done ? '领取' : '前往'}
                </Button>
              )}
            </div>
          )
        })}
      </div>
      <button className="text" onClick={() => open('help')}>
        查看玩法
      </button>
    </>
  )
}
function Settings() {
  const { game, setGame, open, tell } = useTown()
  const fileRef = useRef<HTMLInputElement>(null)
  const toggles: [keyof Pick<Game, 'sound' | 'bgm' | 'labels' | 'effects'>, string][] = [
    ['sound', '游戏音效'],
    ['bgm', '海岛音乐'],
    ['labels', '居民名字'],
    ['effects', '环境动效'],
  ]
  const downloadSave = () => {
    const blob = new Blob([exportSave(game)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'bot-world-save-' + day() + '.json'
    a.click()
    URL.revokeObjectURL(url)
    tell('存档已导出', true)
  }
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = importSave(text)
      if (!parsed) return tell('存档格式无效，未导入')
      setGame(parsed)
      tell('存档已导入！', true)
    } catch {
      tell('无法读取此文件')
    }
  }
  return (
    <>
      <Row>
        <h3 className="flex">岛上光照</h3>
        <div className="tabs">
          {(['day', 'night', 'auto'] as const).map((t, i) => (
            <button key={t} aria-pressed={game.theme === t} onClick={() => setGame({ ...game, theme: t })}>
              {['日间', '夜间', '自动'][i]}
            </button>
          ))}
        </div>
      </Row>
      <Row>
        <h3 className="flex">岛上天气</h3>
        <div className="tabs">
          {(['clear', 'petals', 'rain'] as const).map((w, i) => (
            <button
              key={w}
              aria-pressed={(game.weather ?? 'clear') === w}
              onClick={() => setGame({ ...game, weather: w })}
            >
              {['晴朗', '樱花雨', '细雨'][i]}
            </button>
          ))}
        </div>
      </Row>
      {toggles.map(([key, label]) => (
        <Row key={key}>
          <strong className="flex">{label}</strong>
          <button
            role="switch"
            aria-label={label}
            aria-checked={Boolean(game[key])}
            className="switch"
            onClick={() => setGame({ ...game, [key]: !game[key] })}
          >
            <i />
          </button>
        </Row>
      ))}
      <Button onClick={() => open('agents')}>接入 Agent 与会话监听</Button>
      <Row>
        <Button className="flex" onClick={downloadSave}>
          <Download size={16} />
          导出存档
        </Button>
        <Button className="flex" onClick={() => fileRef.current?.click()}>
          <Upload size={16} />
          导入存档
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={onFile}
        />
      </Row>
      <Row>
        <Button className="flex" onClick={() => open('profile')}>
          修改岛名
        </Button>
        <Button className="flex" onClick={() => open('help')}>
          怎么玩
        </Button>
      </Row>
      <small>进度自动保存在当前浏览器。切换浏览器、网址或清除站点数据会使用其他存档。</small>
    </>
  )
}
function Profile() {
  const { game, setGame, open, close, tell } = useTown()
  const [name, set] = useState(game.name)
  const charm = islandCharm(game)
  const diary = game.diary ?? []
  const weatherLabel = { clear: '晴朗', petals: '樱花雨', rain: '细雨' }[game.weather ?? 'clear']
  return (
    <>
      <Row>
        <img className="thumb" src={icon(8)} alt="" />
        <h3>Lv.{Math.floor(game.xp / 100) + 1}</h3>
        <Meter value={game.xp % 100} label="岛屿经验" />
        <small>{game.xp % 100}/100</small>
      </Row>
      <div className="charm-box">
        <Row>
          <strong className="flex">繁荣度 · {charm.rank}</strong>
          <span className="trait-pill">
            {charm.score} {charm.nextScore ? '/ ' + charm.nextScore : '满级'}
          </span>
        </Row>
        <Meter value={charm.nextScore ? charm.score : 100} max={charm.nextScore || 100} label="海岛繁荣度" />
        <small>当前天气：{weatherLabel} · 建造、升级、钓鱼与提升亲密度可提高繁荣度。</small>
      </div>
      <label>
        岛名
        <input maxLength={6} value={name} onChange={(e) => set(e.target.value)} />
      </label>
      <Button
        className="primary"
        disabled={!name.trim() || game.name === name.trim()}
        onClick={() => {
          setGame({ ...game, name: name.trim() })
          close()
          tell('已保存岛名', true)
        }}
      >
        保存岛名
      </Button>
      <small>
        岛上居民 {live(game).length} 位 · 纪念园 {game.bots.filter((b) => b.retired).length} 位 · 已建造{' '}
        {game.placed.length} 件
      </small>
      <small>
        累计完成 {game.bots.reduce((n, b) => n + b.jobs, 0)} 次任务 · 真实用量{' '}
        {game.tokens.toLocaleString('en-US')} tokens · 图鉴 {game.counts.filter(Boolean).length}/8 种鱼
      </small>
      {diary.length > 0 && (
        <>
          <h3>海岛日记</h3>
          <div className="diary-list">
            {diary.slice(0, 12).map((d, idx) => (
              <div key={d.at + '-' + idx} className="diary-entry">
                <small>
                  {new Date(d.at).toLocaleString('zh-CN', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </small>
                <span>{d.text}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <Row>
        <Button className="flex" onClick={() => open('travel')}>
          岛屿地图
        </Button>
        <Button className="flex" onClick={() => open('goals')}>
          岛民手册
        </Button>
      </Row>
    </>
  )
}
function Help() {
  const { open } = useTown()
  return (
    <>
      <h3>到处逛逛</h3>
      <p>
        把居民拖到面包店喂食，拖进工作室派任务。滚轮或双指缩放，拖动查看地图，准星让视角回正。点灯塔切换昼夜。
      </p>
      <h3>让 Agent 工作</h3>
      <p>
        按 N 或点「派任务」，选择已登录的 Agent。任务在本机服务运行，关闭面板后仍会继续。点工作室查看工位。
      </p>
      <h3>照顾居民</h3>
      <p>
        饱腹低于 20 或健康不超过 35 时，居民会暂停接单。面包店能补充体力，医院免费检修。长时间离开也不会死亡。
      </p>
      <h3>建设小岛</h3>
      <p>
        500 tokens 换 1
        Bolt。建造时点击地块预览，确认后才扣费。点装饰可以移动或收回。去海边钓鱼能换面包，完成手册目标可以领取装饰。
      </p>
      <Button onClick={() => open('agents')}>接入 Agent</Button>
    </>
  )
}
export default function IslandPanel() {
  const { game, setGame, panel, selected, close, open, go, tell, link } = useTown()
  switch (panel?.page) {
    case 'shop':
      return <Shop />
    case 'bag':
      return <Shop bag />
    case 'settings':
      return <Settings />
    case 'profile':
      return <Profile />
    case 'travel':
      return <Travel />
    case 'goals':
      return <Guide />
    case 'memory':
      return <Memory />
    case 'bake':
      return <Baking />
    case 'fish':
      return (
        <Suspense fallback={<p>正在准备鱼竿…</p>}>
          <Fishing counts={game.counts} sound={game.sound} onCatch={(i) => setGame((g) => catchFish(g, i))} />
          <small>每钓上一条鱼，获得一个牛角包。</small>
        </Suspense>
      )
    case 'item':
      return selected && <Building p={selected} />
    case 'harbor':
      return (
        <>
          <img className="scenery" src="/art/meadow.webp" alt="瀑布岛" />
          <Row>
            <Button className="flex primary" onClick={() => open('fish')}>
              码头钓鱼
            </Button>
            <Button className="flex" onClick={() => (game.unlocked ? go('meadow') : open('travel'))}>
              {game.unlocked ? '去瀑布岛' : '扩建瀑布岛'}
            </Button>
          </Row>
        </>
      )
    case 'fountain': {
      const wished = game.wishDay === day()
      return (
        <>
          <h3>喷泉边的休息时间</h3>
          <p>让所有空闲居民一起休息 15 秒，心情恢复 15 点。</p>
          <Button
            onClick={() => {
              const until = Date.now() + 15000
              setGame({
                ...game,
                bots: game.bots.map((b) =>
                  b.retired || b.act || running(link.data?.tasks || [], b)
                    ? b
                    : { ...b, act: 'nap', until, mood: Math.min(100, b.mood + 15) },
                ),
              })
              close()
              tell('休息一会儿', true)
            }}
          >
            一起休息
          </Button>
          <div className="charm-box">
            <h3>每日许愿</h3>
            <p>每天可以在喷泉边求一支好运签，获赠小点心或心情祝福（不发放 Bolt）。</p>
            <Button
              className="primary"
              disabled={wished}
              onClick={() => {
                const res = makeWish(game, day())
                if (res.already) return tell('今天已经许过愿啦')
                setGame(res.next)
                tell(res.fortune + '！' + res.rewardText, true)
              }}
            >
              {wished ? '今日已许愿' : '许一个愿'}
            </Button>
          </div>
        </>
      )
    }
    default:
      return <Help />
  }
}
