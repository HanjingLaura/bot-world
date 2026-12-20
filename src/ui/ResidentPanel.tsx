import { useState } from 'react'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Plus from 'lucide-react/icons/plus'
import HeartPulse from 'lucide-react/icons/heart-pulse'
import Send from 'lucide-react/icons/send'
import { agentNames, costume, icon, skins } from '../game/catalog'
import {
  bondLevel,
  botTrait,
  buyTreat,
  care,
  expressTreat,
  feedAllBread,
  feedTreat,
  giveFlower,
  live,
  resident,
  retireBot,
  treatCatalog,
  blocked,
  updateBot,
  running,
  ill,
  hungry,
  type Bot,
  type Activity,
  type TreatKind,
} from '../game/model'
import { useTown } from './context'
import { Button, Meter, Row } from './Controls'
import { Money } from './Hud'
import { chime } from './sound'

function useCare() {
  const { game, setGame, link, tell, close, go, scene, emitFloat } = useTown()
  function act(b: Bot, a: Activity) {
    if (running(link.data?.tasks || [], b)) return tell('等任务结束再来吧')
    const next = care(game, b.id, a)
    if (next === game) return tell('现在还不需要')
    setGame(next)
    emitFloat(
      {
        meal: '+40 饱腹',
        treat: '开始治疗',
        nap: '+15 心情',
        play: '+30 心情',
        fish: '钓鱼去咯',
      }[a],
      { botId: b.id },
    )
    if (scene !== 'map') go('map')
    else close()
    tell(
      b.name +
        {
          meal: ' 吃了一只牛角包',
          treat: ' 正在接受治疗',
          nap: ' 去休息了',
          play: ' 去玩滑梯了',
          fish: ' 去钓鱼了',
        }[a],
      true,
    )
  }
  return act
}
function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className={'bar row ' + (value < 36 ? 'low' : '')}>
      <span>{label}</span>
      <Meter label={label} value={value} />
      <strong>{value}</strong>
    </div>
  )
}
function Summary({ b }: { b: Bot }) {
  const { link } = useTown()
  const agent = link.data?.agents.find((a) => a.id === b.agent)
  const job = running(link.data?.tasks || [], b)
  const state = job
    ? '执行中'
    : blocked(b) || (!b.agent ? '岛上伙伴' : !agent?.available || link.offline ? '未连接' : '空闲')
  return (
    <>
      <img src={costume(b.skin)} alt="" />
      <div className="flex">
        <strong>{b.name}</strong>
        <small>
          {b.agent ? (agent?.name || agentNames[b.agent] || b.agent) + ' · ' : ''}
          {state}
        </small>
      </div>
    </>
  )
}
function Residents() {
  const { game, open } = useTown()
  return (
    <>
      <Row>
        <h3 className="flex">居民 {live(game).length} / 12</h3>
        <Button onClick={() => open('agents')}>接入 Agent</Button>
      </Row>
      <div className="list">
        {live(game).map((b) => (
          <button key={b.id} className="entry row" onClick={() => open('bot', b.id)}>
            <Summary b={b} />
            <small>{b.jobs} 次任务</small>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
      <Button className="primary" disabled={live(game).length >= 12} onClick={() => open('add')}>
        <Plus size={18} />
        邀请居民
      </Button>
      <button className="text" onClick={() => open('grave')}>
        查看纪念园
      </button>
    </>
  )
}
function Editor({ b }: { b?: Bot }) {
  const { panel, game, setGame, link, close, tell, open } = useTown()
  const bots = live(game)
  const taken = bots.filter((r) => r.id !== b?.id)
  const available = link.data?.agents.filter((a) => a.available && !taken.some((b) => b.agent === a.id)) || []
  const [agent, pick] = useState(b?.agent || panel?.id || '')
  const [name, rename] = useState(
    b?.name || agentNames[agent] || available.find((a) => a.id === agent)?.name.slice(0, 10) || '',
  )
  const defaultSkin = skins.findIndex((_, i) => !bots.some((b) => b.skin === i))
  const [skin, setSkin] = useState(b?.skin ?? Math.max(0, defaultSkin))
  const save = () => {
    if (!name.trim() || skin < 0 || taken.length >= 12) return
    if (taken.some((x) => x.name === name.trim())) return tell('这个名字已被用过')
    if (agent && taken.some((x) => x.agent === agent)) return tell('这个 Agent 已绑定')
    if (b && running(link.data?.tasks || [], b)) return tell('任务结束后再更换')
    const bot = b ? { ...b, name: name.trim(), skin, agent } : resident(name.trim(), skin, agent)
    setGame(b ? updateBot(game, bot) : { ...game, bots: [...game.bots, bot] })
    close()
    tell(b ? '档案已更新' : bot.name + ' 来到岛上了', true)
  }
  return (
    <>
      <label>
        名字
        <input
          maxLength={12}
          placeholder="给它取个名字"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <label>
        绑定 Agent
        <select
          value={agent}
          onChange={(e) => {
            pick(e.target.value)
            if (!name) rename((agentNames[e.target.value] || '').slice(0, 12))
          }}
        >
          <option value="">岛上伙伴 · 仅参与游戏</option>
          {b?.agent && !available.some((a) => a.id === b.agent) && (
            <option value={b.agent}>{b.agent} · 未连接</option>
          )}
          {available.map((a) => (
            <option value={a.id} key={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <small>
        每个 Agent 同时绑定一位居民。
        <button className="text" onClick={() => open('agents')}>
          查看接入
        </button>
      </small>
      <h3>外观 · {skins[skin]}</h3>
      <div className="skins">
        {skins.map((label, i) => (
          <button key={i} aria-pressed={i === skin} onClick={() => setSkin(i)}>
            <img src={costume(i)} alt={label} />
          </button>
        ))}
      </div>
      <Button disabled={!name.trim() || skin < 0 || taken.length >= 12} onClick={save} className="primary">
        {b ? '保存' : '邀请上岛'}
      </Button>
      {taken.length >= 12 && <small>岛上住满了，先送别一位居民。</small>}
    </>
  )
}
function Profile({ b }: { b: Bot }) {
  const { game, setGame, open, link, pet, tell } = useTown()
  const act = useCare()
  const current = running(link.data?.tasks || [], b)
  const busy = !!current || b.act === 'treat'
  const agent = link.data?.agents.find((a) => a.id === b.agent)
  const bond = bondLevel(b.bond)
  const trait = botTrait(b)
  const treats = game.treats ?? { latte: 0, cake: 0 }
  const recent = (link.data?.tasks || []).filter((t) => b.agent && t.agentId === b.agent).slice(0, 3)
  const giveTreat = (kind: 'latte' | 'cake') => {
    const next = feedTreat(game, b.id, kind)
    if (next === game) return
    setGame(next)
    if (game.sound) chime('eat')
    tell(b.name + ' 享用了' + treatCatalog[kind].name, true)
  }
  return (
    <>
      <div className="bot-intro">
        <img src={costume(b.skin)} alt="" />
        <div className="flex">
          <div className="bond-row">
            <h2>{b.name}</h2>
            <span className="trait-pill">{trait.label}</span>
          </div>
          <small>
            {b.agent ? agent?.name || b.agent : '岛上伙伴'} · {b.jobs} 次任务 · 累计{' '}
            {(b.tokens ?? 0).toLocaleString('en-US')} tokens
          </small>
          <div className="bond-row" style={{ marginTop: 6 }}>
            <small style={{ color: 'var(--ink)', fontWeight: 700 }}>
              亲密 Lv.{bond.level} {bond.title}
            </small>
            <Meter
              label="亲密度"
              value={bond.isMax ? 100 : bond.current}
              max={bond.isMax ? 100 : bond.next}
            />
          </div>
          <button className="text" disabled={!!current} onClick={() => open('binding', b.id)}>
            改名、换装或更换 Agent
          </button>
        </div>
      </div>
      <section className="stats">
        <Bar label="饱腹" value={b.food} />
        <Bar label="健康" value={b.health} />
        <Bar label="心情" value={b.mood} />
      </section>
      {blocked(b) && <small>{blocked(b)} · 恢复后可以派发任务。</small>}
      <div className="care-row">
        <Button className="flex" onClick={() => pet(b.id)}>
          摸摸头
        </Button>
        <Button
          className="flex"
          disabled={busy || b.food === 100}
          onClick={() => (game.bread ? act(b, 'meal') : open('bakery'))}
        >
          <img className="tiny" src={icon(6)} alt="" />
          {game.bread ? '喂食 ' + game.bread : '买面包'}
        </Button>
        <Button
          className="flex"
          disabled={busy || hungry(b) || ill(b) || b.act === 'play'}
          onClick={() => act(b, 'play')}
        >
          玩耍
        </Button>
        <Button className="flex" disabled={busy || b.health === 100} onClick={() => act(b, 'treat')}>
          治疗
        </Button>
      </div>
      {!busy && (treats.latte > 0 || treats.cake > 0) && (
        <div className="quick-treats">
          {treats.latte > 0 && <Button onClick={() => giveTreat('latte')}>抹茶拿铁 × {treats.latte}</Button>}
          {treats.cake > 0 && <Button onClick={() => giveTreat('cake')}>草莓蛋糕 × {treats.cake}</Button>}
        </div>
      )}
      {current ? (
        <Button className="primary" onClick={() => open('job', current.id)}>
          查看运行中的任务
        </Button>
      ) : b.agent && agent?.available ? (
        <Button disabled={!!blocked(b)} className="primary" onClick={() => open('compose', b.id)}>
          <Send size={16} />
          派任务
        </Button>
      ) : (
        <Button className="primary" onClick={() => open(b.agent ? 'agents' : 'binding', b.id)}>
          {b.agent ? '查看接入状态' : '绑定 Agent'}
        </Button>
      )}
      {recent.length > 0 && (
        <>
          <h3>近期任务</h3>
          <div className="list">
            {recent.map((t) => (
              <button key={t.id} className="entry row" onClick={() => open('job', t.id)}>
                <strong className="flex cut">{t.prompt}</strong>
                <small>{t.usage.total ? t.usage.total.toLocaleString('en-US') + ' tok' : t.activity}</small>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      )}
      <button className="text muted" disabled={!!current} onClick={() => open('retire', b.id)}>
        送到纪念园
      </button>
    </>
  )
}
function Facilities() {
  const { game, setGame, panel, link, open, tell } = useTown()
  const activity = panel?.page === 'clinic' ? 'treat' : panel?.page === 'play' ? 'play' : 'meal'
  const act = useCare()
  const [treat, pickTreat] = useState<TreatKind>('bread')
  const treats = game.treats ?? { latte: 0, cake: 0 }
  const stockOf = (kind: TreatKind) => (kind === 'bread' ? game.bread : treats[kind])
  const buy = (kind: TreatKind) => {
    const spec = treatCatalog[kind]
    if (game.bolt < spec.price) return tell('Bolt 不够，去钓鱼也能获得面包')
    const next = buyTreat(game, kind)
    if (next === game) return
    setGame(next)
    if (game.sound) chime('ok')
    tell('买到一份' + spec.name, true)
  }
  const feedSelected = (b: Bot) => {
    if (treat === 'bread') return act(b, 'meal')
    const next = feedTreat(game, b.id, treat)
    if (next === game) return tell('现在还不需要')
    setGame(next)
    if (game.sound) chime('eat')
    tell(b.name + ' 享用了' + treatCatalog[treat].name, true)
  }
  const busyIds = new Set(
    live(game)
      .filter((b) => !!running(link.data?.tasks || [], b))
      .map((b) => b.id),
  )
  const canFeedAll =
    activity === 'meal' &&
    game.bread > 0 &&
    live(game).some((b) => b.act !== 'treat' && !busyIds.has(b.id) && b.food < 90)
  const feedAll = () => {
    const { next, fed } = feedAllBread(game, Date.now(), busyIds)
    if (!fed) return tell('大家都不饿或正在忙')
    setGame(next)
    if (game.sound) chime('eat')
    tell('已喂食 ' + fed + ' 位居民', true)
  }
  const rushTreat = (b: Bot) => {
    if (game.bolt < 10) return tell('Bolt 不够，可选择免费检修')
    const next = expressTreat(game, b.id)
    if (next === game) return
    setGame(next)
    if (game.sound) chime('heal')
    tell(b.name + ' 已开启加急检修（5秒）', true)
  }
  return (
    <>
      <img className="banner" src={'/art/' + panel?.page + '.webp'} alt="" />
      {activity === 'play' && (
        <Button className="primary" onClick={() => open('memory')}>
          玩记忆挑战
        </Button>
      )}
      {activity === 'meal' && (
        <Button className="primary" onClick={() => open('bake')}>
          亲自烤面包
        </Button>
      )}
      {activity === 'meal' ? (
        <>
          <div className="treat-grid" aria-label="点心菜单">
            {(['bread', 'latte', 'cake'] as TreatKind[]).map((kind) => {
              const spec = treatCatalog[kind]
              return (
                <button
                  key={kind}
                  type="button"
                  className="treat-card"
                  aria-pressed={treat === kind}
                  onClick={() => pickTreat(kind)}
                >
                  <strong>{spec.name}</strong>
                  <small>{spec.desc}</small>
                  <small>库存 × {stockOf(kind)}</small>
                  <Money amount={spec.price} />
                </button>
              )
            })}
          </div>
          <Row>
            <Button className="flex" onClick={() => buy(treat)}>
              购买{treatCatalog[treat].name} <Money amount={treatCatalog[treat].price} />
            </Button>
            {canFeedAll && (
              <Button className="primary" onClick={feedAll}>
                一键喂饱
              </Button>
            )}
          </Row>
        </>
      ) : activity === 'treat' ? (
        <Row>
          <HeartPulse size={30} />
          <p>免费检修 30 秒恢复全部健康；也可用 10 Bolt 加急 5 秒完成。</p>
        </Row>
      ) : (
        <p>玩一轮滑梯，消耗 5 点饱腹，恢复 30 点心情。心情好，工作时更不容易生病。</p>
      )}
      <div className="list">
        {live(game).map((b) => {
          const active = !!running(link.data?.tasks || [], b)
          const label = active
            ? '工作中'
            : b.act === 'treat'
              ? '治疗中'
              : activity === 'treat'
                ? b.health < 100
                  ? '治疗'
                  : '健康'
                : activity === 'meal'
                  ? treat === 'bread'
                    ? b.food < 100
                      ? '喂食'
                      : '吃饱了'
                    : '投喂'
                  : blocked(b) || (b.act === 'play' ? '玩耍中' : '去玩')
          const canFeed =
            activity === 'meal' &&
            stockOf(treat) > 0 &&
            (label === '喂食' || label === '投喂') &&
            !active &&
            b.act !== 'treat'
          return (
            <div key={b.id} className="row entry">
              <img src={costume(b.skin)} alt="" />
              <div className="flex">
                <strong>{b.name}</strong>
                <small>
                  {activity === 'meal'
                    ? '饱腹 ' + b.food + ' · 心情 ' + b.mood
                    : activity === 'treat'
                      ? '健康 ' + b.health
                      : '心情 ' + b.mood}{' '}
                  / 100
                </small>
              </div>
              {activity === 'treat' && label === '治疗' && (
                <Button onClick={() => rushTreat(b)} disabled={game.bolt < 10}>
                  加急 10⚡
                </Button>
              )}
              <Button
                disabled={activity === 'meal' ? !canFeed : !['治疗', '去玩'].includes(label)}
                onClick={() => (activity === 'meal' ? feedSelected(b) : act(b, activity))}
              >
                {label}
              </Button>
            </div>
          )
        })}
      </div>
      {activity === 'meal' && (
        <button className="text" onClick={() => open('fish')}>
          去码头钓鱼，换免费面包
        </button>
      )}
    </>
  )
}
function Garden() {
  const { game, setGame, close, tell } = useTown()
  const retired = game.bots.filter((b) => b.retired)
  const restore = (b: Bot) => {
    const conflict = live(game).some((x) => x.agent === b.agent)
    if (live(game).length >= 12) return tell('居民已满')
    setGame(updateBot(game, { ...b, retired: 0, agent: conflict ? '' : b.agent }))
    close()
    tell(conflict && b.agent ? '已回岛，原 Agent 被占用，可重新绑定' : b.name + ' 回来了', true)
  }
  const flower = (b: Bot) => {
    setGame((g) => giveFlower(g, b.id))
    if (game.sound) chime('flower')
    tell('为 ' + b.name + ' 献上了一朵樱花')
  }
  return (
    <>
      <img className="banner" src="/art/grave.webp" alt="" />
      <div className="empty">
        <h3>{retired.length ? '曾经的伙伴' : '还没有离岛的居民'}</h3>
        <p>离岛后会留下名字、外观、墓志铭和工作记录。随时可以邀请它们回来。</p>
      </div>
      {retired.map((b) => {
        const bond = bondLevel(b.bond)
        return (
          <div className="memorial-card" key={b.id}>
            <Row>
              <img src={costume(b.skin)} alt="" style={{ width: 52, height: 52, objectFit: 'contain' }} />
              <div className="flex">
                <strong>{b.name}</strong>
                <small>
                  {new Date(b.retired).toLocaleDateString()} · Lv.{bond.level} {bond.title}
                </small>
                <small>
                  {b.jobs} 次任务 · {(b.tokens ?? 0).toLocaleString('en-US')} tokens
                </small>
              </div>
              <span className="trait-pill">🌸 {b.flowers ?? 0}</span>
            </Row>
            {b.epitaph && <p className="memorial-quote">“{b.epitaph}”</p>}
            <Row>
              <Button className="flex" onClick={() => flower(b)}>
                献花
              </Button>
              <Button className="flex primary" onClick={() => restore(b)}>
                接回
              </Button>
            </Row>
          </div>
        )
      })}
    </>
  )
}
function Retire({ b }: { b: Bot }) {
  const { game, setGame, link, close, tell } = useTown()
  const [epitaph, setEpitaph] = useState('')
  const bond = bondLevel(b.bond)
  return (
    <>
      <div className="memorial-card">
        <Row>
          <img src={costume(b.skin)} alt="" style={{ width: 56, height: 56, objectFit: 'contain' }} />
          <div className="flex">
            <strong>{b.name}</strong>
            <small>
              Lv.{bond.level} {bond.title} · {b.jobs} 次任务 · {(b.tokens ?? 0).toLocaleString('en-US')}{' '}
              tokens
            </small>
          </div>
        </Row>
      </div>
      <p>送别 {b.name} 后会腾出居民名额，不会删除本机 Agent 或任务。可以去樱花树下接它回来。</p>
      <label>
        墓志铭（可选）
        <input
          maxLength={60}
          placeholder="留下一句纪念的话…"
          value={epitaph}
          onChange={(e) => setEpitaph(e.target.value)}
        />
      </label>
      <Button
        disabled={!!running(link.data?.tasks || [], b)}
        onClick={() => {
          setGame(retireBot(game, b.id, epitaph))
          close()
          tell(b.name + ' 已入住纪念园')
        }}
      >
        确认送别
      </Button>
    </>
  )
}
export default function ResidentPanel() {
  const { game, panel } = useTown()
  const b = live(game).find((x) => x.id === panel?.id)
  switch (panel?.page) {
    case 'bot':
      return b ? <Profile b={b} /> : <Garden />
    case 'residents':
      return <Residents />
    case 'add':
    case 'binding':
      return <Editor b={b} />
    case 'grave':
      return <Garden />
    case 'retire':
      return b ? <Retire b={b} /> : null
    default:
      return <Facilities />
  }
}
