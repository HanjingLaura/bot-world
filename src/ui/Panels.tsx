import { useLayoutEffect, useRef } from 'react'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import X from 'lucide-react/icons/x'
import { useTown, type Page } from './context'
import { icon } from '../game/catalog'
import AgentPanel from './AgentPanel'
import ResidentPanel from './ResidentPanel'
import IslandPanel from './IslandPanel'

const titles: Record<Page, string> = {
  residents: '岛上居民',
  bot: '居民档案',
  add: '邀请居民',
  profile: '我的小岛',
  grave: '樱花纪念园',
  retire: '送别居民',
  agents: '接入 Agent',
  relay: '绑定 Grok Bot',
  compose: '派任务',
  jobs: '任务记录',
  job: '任务详情',
  ledger: 'Bolt 账本',
  shop: '建造',
  bag: '背包',
  clinic: '海岛医院',
  bakery: '面包店',
  play: '游乐场',
  fish: '码头钓鱼',
  goals: '岛民手册',
  settings: '设置',
  travel: '岛屿地图',
  item: '布置',
  help: '怎么玩',
  harbor: '码头',
  memory: '记忆挑战',
  fountain: '许愿池',
  binding: '更换 Agent',
  bake: '海岛烘焙坊',
  monitor: '实时监控台',
}
const agentPages = ['agents', 'relay', 'compose', 'job', 'jobs', 'ledger', 'monitor']
const residentPages = ['residents', 'bot', 'add', 'retire', 'grave', 'clinic', 'bakery', 'play', 'binding']
export default function Panels({ nested, message }: { nested: boolean; message: string }) {
  const { panel, back, close, link } = useTown()
  const page = panel!.page
  const ref = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useLayoutEffect(() => {
    content.current!.scrollTop = 0
    ref.current?.focus({ preventScroll: true })
  }, [panel])
  return (
    <dialog
      className={'modal ' + page}
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault()
        back()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect()
          if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) close()
        }
      }}
    >
      <header className="modal-top">
        {nested ? (
          <button aria-label="上一步" onClick={back}>
            <ChevronLeft />
          </button>
        ) : (
          <img
            src={icon(
              agentPages.includes(page)
                ? page === 'compose'
                  ? 2
                  : page === 'ledger'
                    ? 5
                    : 1
                : residentPages.includes(page)
                  ? 0
                  : page === 'shop'
                    ? 3
                    : page === 'bag'
                      ? 4
                      : 8,
            )}
            alt=""
          />
        )}
        <h2 id="panel-title">{titles[page]}</h2>
        <button onClick={close} aria-label="关闭">
          <X />
        </button>
      </header>
      <div ref={content} key={page + panel?.id} className="panel-body">
        {agentPages.includes(page) ? (
          <AgentPanel />
        ) : residentPages.includes(page) ? (
          <ResidentPanel />
        ) : (
          <IslandPanel />
        )}
        {link.error && (
          <p role="alert" className="error">
            {link.error}
          </p>
        )}
      </div>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </dialog>
  )
}
