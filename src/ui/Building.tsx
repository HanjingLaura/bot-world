import { useEffect, useState } from 'react'
import { goods } from '../game/catalog'
import { collect, type Placed } from '../game/model'
import { facility, harvest, perks, readyIn, upgrade } from '../game/production'
import { useTown } from './context'
import { Button, Row } from './Controls'
import { Money } from './Hud'

const interval = (minutes: number) => (minutes >= 60 ? minutes / 60 + ' 小时' : minutes + ' 分钟')
function countdown(s: number) {
  return s >= 3600
    ? Math.floor(s / 3600) + ' 小时 ' + (Math.floor(s / 60) % 60) + ' 分'
    : Math.floor(s / 60) + ' 分 ' + (s % 60) + ' 秒'
}

function Production({ p }: { p: Placed }) {
  const { game, setGame, night, tell, close, open } = useTown()
  const { level, duration, price, next } = facility(game, p.item)
  const [now, setNow] = useState(Date.now)
  const s = Math.ceil(readyIn(game, p, now) / 1000)
  const dark = p.item === 11 && !night
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const run = () => {
    if (dark) {
      setGame({ ...game, theme: 'night' })
      return
    }
    const result = harvest(game, p, Date.now(), night)
    if (!result) return
    setGame(result.next)
    close()
    tell(result.message, true)
  }
  function improve() {
    if (game.bolt < price) return open('ledger')
    const n = upgrade(game, p, Date.now())
    if (n === game) return
    setGame(n)
    tell(goods[p.item].name + ' 已升到 ' + (level + 1) + ' 级', true)
  }
  return (
    <>
      <p>
        每 {interval(duration)} 可用一次。{perks[p.item].desc}
      </p>
      <Button className="primary" onClick={run} disabled={s > 0}>
        {s > 0 ? '还需 ' + countdown(s) : dark ? '切换夜间' : perks[p.item].label}
      </Button>
      <Row>
        <div className="flex">
          <strong>{price ? '升级后每 ' + interval(next) + ' 可用一次' : '已达最高等级'}</strong>
          <small>同类建筑共享等级和等待时间。</small>
        </div>
        {!!price && (
          <Button onClick={improve}>
            {game.bolt < price ? '还差' : '升级'}{' '}
            <Money amount={game.bolt < price ? price - game.bolt : price} />
          </Button>
        )}
      </Row>
    </>
  )
}
export default function Building({ p }: { p: Placed }) {
  const { game, setGame, close, tell, place } = useTown()
  return (
    <>
      <div className="empty">
        <img src={goods[p.item].src} alt="" />
        <h3>
          {goods[p.item].name}
          {perks[p.item] && ' · Lv.' + facility(game, p.item).level}
        </h3>
      </div>
      {perks[p.item] && <Production p={p} />}
      <Row>
        <Button
          className="flex"
          onClick={() => {
            setGame(collect(game, p))
            close()
            tell('已放回背包')
          }}
        >
          收回背包
        </Button>
        <Button className="primary flex" onClick={() => place({ from: p, item: p.item })}>
          移动
        </Button>
      </Row>
    </>
  )
}
