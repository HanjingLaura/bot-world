import { useEffect, useRef, useState } from 'react'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Copy from 'lucide-react/icons/copy'
import Download from 'lucide-react/icons/download'
import Folder from 'lucide-react/icons/folder'
import FolderOpen from 'lucide-react/icons/folder-open'
import CornerLeftUp from 'lucide-react/icons/corner-left-up'
import Activity from 'lucide-react/icons/activity'
import RefreshCw from 'lucide-react/icons/refresh-cw'
import Send from 'lucide-react/icons/send'
import Square from 'lucide-react/icons/square'
import Unplug from 'lucide-react/icons/unplug'
import { agentNames, costume, icon, rate } from '../game/catalog'
import { blocked, day, deleteSnippet, hungry, ill, live, running, saveSnippet } from '../game/model'
import type { DirListing, Task } from '../agents/types'
import { useTown } from './context'
import { Button, Meter, Row } from './Controls'
import { Money } from './Hud'
import MarkdownView from './MarkdownView'

const templates: [string, string][] = [
  ['项目速览', '简要浏览当前项目的目录结构、核心脚本与启动方式，用清晰要点回复，不修改文件。'],
  ['代码体检', '检查当前项目最值得关注的 3 个潜在问题或改进点，注明文件位置和建议，不修改文件。'],
  ['补充测试', '分析当前项目现有的测试覆盖情况，列出最值得补充的测试用例清单。'],
  ['排查报错', '帮我排查最近遇到的报错，先列出可能原因、需要确认的信息和下一步检查步骤。'],
]

const format = (n: number) => n.toLocaleString('en-US')
const date = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const statuses = { running: '执行中', failed: '失败', completed: '完成', cancelled: '已取消' }
function Connection() {
  const { link } = useTown()
  return (
    <div className="empty">
      <Unplug size={40} />
      <h3>{link.offline ? '未连上本机服务' : '正在连接本机服务'}</h3>
      {link.offline && (
        <>
          <p>
            在项目目录运行 <code>npm start</code>，从服务给出的网址进入小岛。
          </p>
          <Button onClick={link.refresh}>
            <RefreshCw size={16} />
            重新连接
          </Button>
        </>
      )}
    </div>
  )
}
function Relay() {
  const { link, back, tell } = useTown()
  const [id, setId] = useState('')
  const relay = link.data?.relay
  if (!relay) return <small>未找到 Ani 中继，请返回接入页检查配置。</small>
  const busy =
    link.sending || link.offline || link.data?.agents.some((a) => a.id === 'grokbot' && a.status === 'busy')
  const valid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id.trim())
  const quote = (s: string) => "'" + s.replaceAll("'", "''") + "'"
  const cli = '& ' + quote(relay.bun) + ' ' + quote(relay.path.replace(/relay-turn\.ts$/, 'cli.ts'))
  async function bind(value: string | null) {
    const saved = await link.post('grokbot', { id: value })
    if (!saved) return
    back()
    tell(value ? '已保存 Bot ID，首次派发时验证授权' : '已解除绑定', true)
  }
  return (
    <>
      <h3>{relay.suffix ? '当前 Bot 尾号 ' + relay.suffix : '通过 Ani 中继接入'}</h3>
      <small>只填写你已获授权的 Bot ID。保存时不会发送消息，请勿粘贴登录令牌。</small>
      <label>
        Bot ID
        <input
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
        />
      </label>
      {id && !valid && <small className="warn">请填写带连字符的完整 ID，共 36 个字符。</small>}
      <Row>
        {relay.suffix && (
          <Button disabled={busy} onClick={() => bind(null)}>
            解除绑定
          </Button>
        )}
        <Button className="flex primary" disabled={busy || !valid} onClick={() => bind(id.trim())}>
          {relay.suffix ? '更换绑定' : '保存绑定'}
        </Button>
      </Row>
      <small>派发的内容会进入远程会话。停止等待后，远端可能继续执行。</small>
      <details>
        <summary>在哪里找 Bot ID</summary>
        <p>确认信任下方的 Ani 脚本后，在 PowerShell 中依次运行登录和列表命令。从列表中复制目标 Bot 的 ID。</p>
        <pre>{cli + ' login\n' + cli + ' bots'}</pre>
      </details>
      <small className="path">中继脚本　{relay.path}</small>
    </>
  )
}
function Agents() {
  const { link, game, open, tell } = useTown()
  const state = link.data!
  const { monitor } = state
  async function toggle() {
    const ok = await link.post('monitor', { enabled: !monitor.enabled })
    if (ok) tell(monitor.enabled ? '已停止监听' : '开始记录新增用量', true)
  }
  async function rescan() {
    const ok = await link.post('agents/refresh', {})
    if (ok) tell('已刷新本机 Agent 列表', true)
  }
  return (
    <>
      <Row>
        <h3 className="flex">本机 Agent</h3>
        <Button disabled={link.sending || link.offline} onClick={rescan}>
          <RefreshCw size={15} />
          重新扫描
        </Button>
      </Row>
      <small>找到命令后就能邀请它上岛。首次派发时会检查登录和额度。</small>
      <div className="list">
        {state.agents.map((a) => {
          const bot = live(game).find((b) => b.agent === a.id)
          const relay = a.id === 'grokbot' ? state.relay : undefined
          return (
            <div key={a.id} className="row entry">
              {bot ? (
                <img src={costume(bot.skin)} alt="" />
              ) : (
                <i className={'dot ' + (a.available ? 'ready' : '')} />
              )}
              <div className="flex">
                <strong>{a.name}</strong>
                <small>
                  {relay?.suffix
                    ? '已保存 ID · 尾号 ' + relay.suffix
                    : !a.available || a.access !== 'cli'
                      ? a.hint
                      : bot
                        ? '已绑定 ' + bot.name
                        : '已找到命令'}
                </small>
                {relay?.suffix && (
                  <button className="text" onClick={() => open('relay')}>
                    管理绑定
                  </button>
                )}
              </div>
              {a.available ? (
                <Button onClick={() => (bot ? open('bot', bot.id) : open('add', a.id))}>
                  {bot ? '查看' : '邀请'}
                </Button>
              ) : relay ? (
                <Button onClick={() => open('relay')}>绑定 ID</Button>
              ) : (
                <small>未接入</small>
              )}
            </div>
          )
        })}
      </div>
      <Row>
        <div className="flex">
          <h3>监听其他会话</h3>
          <small>Codex 和 Claude Code</small>
        </div>
        <Button disabled={link.sending || link.offline} onClick={toggle}>
          {monitor.enabled ? '停止监听' : '开启监听'}
        </Button>
      </Row>
      <small>开启后在本机统计所有项目新增的会话用量，不记录外部对话内容。关闭后保留累计数。</small>
      {monitor.enabled && (
        <div className="list">
          {monitor.sources.map((s) => (
            <div key={s.agentId} className="entry">
              <strong>{agentNames[s.agentId]}</strong>
              <small>
                {s.available
                  ? '近 15 分钟 ' + s.recentSessions + ' 个活跃会话 · ' + format(s.totalTokens) + ' tokens'
                  : '未找到会话目录'}
              </small>
              {s.lastActivity && <small>上次活动 {date(s.lastActivity)}</small>}
            </div>
          ))}
        </div>
      )}
      <details>
        <summary>添加自定义 CLI 或 Grok Bot</summary>
        <p>
          在用户目录下创建 <code>.bot-world/agents.json</code>
          ，配置可信程序后重启服务。程序从标准输入读取任务。
        </p>
        <pre>
          {JSON.stringify(
            [{ id: 'my-bot', name: '我的助手', command: 'agent-cli', args: ['--print'], format: 'text' }],
            null,
            2,
          )}
        </pre>
        <small>Grok Bot 需要已授权的 Ani 中继。配置示例和权限范围见项目内的 server/API.md。</small>
      </details>
    </>
  )
}
function Compose() {
  const { link, game, setGame, panel, open, draft, setDraft, tell, close, directory, setDirectory } =
    useTown()
  const data = link.data!
  const [changing, change] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const [listing, setListing] = useState<DirListing | null>(null)
  const [dirError, setDirError] = useState('')
  const [loadingDir, setLoadingDir] = useState(false)
  const [multi, setMulti] = useState(false)
  const [addingSnippet, setAddingSnippet] = useState(false)
  const [snippetLabel, setSnippetLabel] = useState('')
  const project = directory ?? data.workspace
  async function browseDir(target?: string) {
    setLoadingDir(true)
    setDirError('')
    try {
      const q = target ? '?path=' + encodeURIComponent(target) : ''
      const res = await fetch('/api/dirs' + q, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw Error(json.error || '无法读取目录')
      setListing(json)
    } catch (e) {
      setDirError(e instanceof Error ? e.message : '无法读取目录')
    } finally {
      setLoadingDir(false)
    }
  }
  const recent = Array.from(
    new Set([data.workspace, ...data.tasks.map((t) => t.directory).filter((d): d is string => !!d)]),
  ).slice(0, 8)
  const bots = live(game).filter((b) => b.agent)
  const canWork = bots.find(
    (b) => data.agents.some((a) => a.id === b.agent && a.status === 'ready') && !blocked(b),
  )
  const [botId, pick] = useState(bots.find((b) => b.id === panel?.id)?.id || canWork?.id || bots[0]?.id)
  const [team, setTeam] = useState<string[]>(() => {
    const readyIds = bots
      .filter((x) => data.agents.some((a) => a.id === x.agent && a.status === 'ready') && !blocked(x))
      .map((x) => x.id)
    return readyIds.slice(0, 2)
  })
  const [edit, setEdit] = useState(false)
  const b = bots.find((bot) => bot.id === botId)
  const agent = data.agents.find((a) => a.id === b?.agent)
  const issue = b ? blocked(b) : ''
  const current = b && running(data.tasks, b)
  const teamBots = bots.filter((x) => team.includes(x.id))
  const teamAgents = teamBots
    .map((x) => ({ bot: x, agent: data.agents.find((a) => a.id === x.agent) }))
    .filter((x): x is { bot: (typeof bots)[number]; agent: NonNullable<typeof x.agent> } => !!x.agent)
  const teamCanEdit = teamAgents.length > 0 && teamAgents.every((x) => x.agent.canEdit)
  const teamAllLocal = teamAgents.every((x) => x.agent.access !== 'remote')
  const toggleTeam = (id: string) => {
    setEdit(false)
    setTeam((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 4 ? prev : [...prev, id],
    )
  }
  const send = async () => {
    if (!draft.trim() || link.offline) return
    if (multi) {
      const targets = teamAgents.filter(
        ({ bot, agent: ag }) => ag.available && !running(data.tasks, bot) && !blocked(bot),
      )
      if (!targets.length) return
      const created = await link.postBatch<Task>(
        targets.map(({ agent: ag }) => ({
          path: 'tasks',
          body: {
            agentId: ag.id,
            prompt: draft.trim(),
            mode: edit && teamCanEdit ? 'edit' : 'read',
            directory: ag.access === 'remote' ? undefined : project.trim(),
          },
        })),
      )
      if (created.length) {
        setDraft('')
        close()
        open('monitor')
        tell('已同时派发给 ' + created.length + ' 位居民', true)
      }
      return
    }
    if (!b || !agent?.available || current || issue) return
    const task = await link.post<Task>('tasks', {
      agentId: agent.id,
      prompt: draft.trim(),
      mode: edit ? 'edit' : 'read',
      directory: agent.access === 'remote' ? undefined : project.trim(),
    })
    if (task) {
      setDraft('')
      close()
      open('job', task.id)
      tell('已派给 ' + b.name, true)
    }
  }
  const snippets = game.snippets ?? []
  const saveCurrentSnippet = () => {
    if (!snippetLabel.trim() || !draft.trim()) return
    setGame((g) => saveSnippet(g, snippetLabel, draft))
    setSnippetLabel('')
    setAddingSnippet(false)
    tell('已保存自定义模板', true)
  }
  return (
    <>
      <Row>
        <h3 className="flex">交给谁</h3>
        <div className="tabs">
          <button
            aria-pressed={!multi}
            onClick={() => {
              setMulti(false)
              setEdit(false)
            }}
          >
            单人
          </button>
          <button
            aria-pressed={multi}
            onClick={() => {
              setMulti(true)
              setEdit(false)
            }}
          >
            多人协同
          </button>
        </div>
        <button className="text" onClick={() => open('agents')}>
          接入 Agent
        </button>
      </Row>
      <div className="choices">
        {bots.map((bot) => {
          const busy = !!running(data.tasks, bot)
          const low = hungry(bot) || ill(bot)
          const avail = data.agents.some((a) => a.id === bot.agent && a.available)
          const selected = multi ? team.includes(bot.id) : bot.id === botId
          return (
            <button
              key={bot.id}
              aria-pressed={selected}
              onClick={() => {
                if (multi) toggleTeam(bot.id)
                else {
                  pick(bot.id)
                  setEdit(false)
                }
              }}
            >
              <img src={costume(bot.skin)} alt="" />
              <i className={'dot ' + (busy ? 'doing' : low ? 'low' : avail ? 'ready' : '')} />
              {bot.name}
            </button>
          )
        })}
      </div>
      {multi ? (
        <small>
          已选 {teamBots.length} / 4 位居民（同一任务并行发给多位空闲 Agent，完成后在监控台统一查看）。
        </small>
      ) : b && agent ? (
        <small>
          {agent.name}
          {agent.id === 'grokbot' && data.relay?.suffix ? ' · 尾号 ' + data.relay.suffix : ''} · {agent.hint}
        </small>
      ) : (
        <small>请先接入可用的 Agent。</small>
      )}
      {!multi && issue && b && (
        <Row>
          <strong className="flex">
            {b.name} {issue}
          </strong>
          <Button onClick={() => open('bot', b.id)}>照顾它</Button>
        </Row>
      )}
      {!multi && current && <Button onClick={() => open('job', current.id)}>正在执行，查看任务</Button>}
      <div className="template-chips" aria-label="快捷模板">
        {templates.map(([label, text]) => (
          <button key={label} type="button" onClick={() => setDraft(text)}>
            {label}
          </button>
        ))}
        {snippets.map((s) => (
          <span key={s.id} className="snippet-chip">
            <button type="button" onClick={() => setDraft(s.text)}>
              {s.label}
            </button>
            <button
              type="button"
              className="snippet-del"
              aria-label={'删除模板 ' + s.label}
              onClick={() => setGame((g) => deleteSnippet(g, s.id))}
            >
              ×
            </button>
          </span>
        ))}
        {draft.trim() && snippets.length < 8 && !addingSnippet && (
          <button type="button" onClick={() => setAddingSnippet(true)}>
            + 存为模板
          </button>
        )}
      </div>
      {addingSnippet && (
        <Row>
          <input
            aria-label="模板名称"
            maxLength={12}
            placeholder="给模板起个短名（最多12字）"
            value={snippetLabel}
            onChange={(e) => setSnippetLabel(e.target.value)}
          />
          <Button className="primary" disabled={!snippetLabel.trim()} onClick={saveCurrentSnippet}>
            保存
          </Button>
          <Button onClick={() => setAddingSnippet(false)}>取消</Button>
        </Row>
      )}
      <textarea
        rows={5}
        maxLength={16000}
        aria-label="任务内容"
        placeholder="让它做点什么？比如，检查项目的构建脚本并列出启动步骤。"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void send()
        }}
      />
      {agent?.access !== 'remote' && (
        <>
          <Row>
            <small className="path flex">
              <Folder size={15} />
              {changing ? '工作目录' : project}
            </small>
            <button className="text" onClick={() => change(!changing)}>
              {changing ? '收起' : '切换目录'}
            </button>
          </Row>
          {changing && (
            <>
              <input
                aria-label="工作目录"
                list="recent-dirs"
                value={project}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setDirectory(e.target.value)
                  setEdit(false)
                }}
                placeholder="粘贴本机项目的完整路径"
              />
              <datalist id="recent-dirs">
                {recent.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
              <small>
                只在信任的项目中执行任务。
                <button
                  className="text"
                  onClick={() => {
                    setDirectory()
                    setEdit(false)
                  }}
                >
                  恢复默认目录
                </button>
                {' · '}
                <button
                  className="text"
                  onClick={() => {
                    const next = !browsing
                    setBrowsing(next)
                    if (next) void browseDir(project)
                  }}
                >
                  {browsing ? '收起浏览' : '浏览文件夹'}
                </button>
              </small>
              <div className="dir-roots">
                {recent.slice(0, 4).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDirectory(d)
                      setEdit(false)
                    }}
                  >
                    {d.split(/[\\/]/).filter(Boolean).at(-1) || d}
                  </button>
                ))}
              </div>
              {browsing && (
                <div className="dir-browser">
                  {listing && (
                    <div className="dir-roots">
                      {listing.roots.map((r) => (
                        <button key={r.path} type="button" onClick={() => void browseDir(r.path)}>
                          {r.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <Row>
                    <small className="path flex cut">
                      <FolderOpen size={14} />
                      {loadingDir ? '加载中…' : listing?.current || project}
                    </small>
                    {listing?.parent && (
                      <button
                        type="button"
                        className="text"
                        aria-label="上一级目录"
                        onClick={() => void browseDir(listing.parent!)}
                      >
                        <CornerLeftUp size={14} /> 上级
                      </button>
                    )}
                    {listing && (
                      <Button
                        onClick={() => {
                          setDirectory(listing.current)
                          setEdit(false)
                          setBrowsing(false)
                        }}
                      >
                        选用此目录
                      </Button>
                    )}
                  </Row>
                  {dirError && <small className="warn">{dirError}</small>}
                  <div className="dir-entries">
                    {listing?.entries.map((entry) => (
                      <button key={entry.path} type="button" onClick={() => void browseDir(entry.path)}>
                        <Folder size={14} />
                        <span className="cut">{entry.name}</span>
                      </button>
                    ))}
                    {listing && !listing.entries.length && <small>此目录下没有其他子文件夹。</small>}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
      {(multi ? teamCanEdit : agent?.canEdit) ? (
        <label className="check">
          <input type="checkbox" checked={edit} onChange={(e) => setEdit(e.target.checked)} />
          允许本次任务修改文件
        </label>
      ) : null}
      <small className={edit ? 'warn' : ''}>
        {edit
          ? '可能直接改动工作目录。'
          : multi
            ? teamAllLocal
              ? '将以只读或规划模式并行运行。'
              : '包含远程 Agent，各按自身权限运行。'
            : agent?.access === 'cli'
              ? '以只读或规划模式运行。'
              : ''}
        会使用对应账号的额度。任务内容和结果保存在本机。
      </small>
      <Button
        className="primary"
        disabled={
          multi
            ? !teamAgents.some(
                ({ bot, agent: ag }) => ag.available && !running(data.tasks, bot) && !blocked(bot),
              ) ||
              !draft.trim() ||
              link.sending ||
              link.offline
            : !agent?.available || !!issue || !!current || !draft.trim() || link.sending || link.offline
        }
        onClick={send}
      >
        <Send size={18} />
        {link.sending
          ? '派发中…'
          : multi
            ? '协同派发 (' +
              teamAgents.filter(
                ({ bot, agent: ag }) => ag.available && !running(data.tasks, bot) && !blocked(bot),
              ).length +
              ')'
            : edit
              ? '确认派发并允许修改'
              : '派发任务'}
      </Button>
      <small>提示：在输入框按 Ctrl + Enter 可快捷派发。</small>
    </>
  )
}
function Jobs() {
  const { link, open, game } = useTown()
  const { tasks, agents } = link.data!
  const [filter, set] = useState<'all' | 'running' | 'completed' | 'failed'>('all')
  const [query, setQuery] = useState('')
  const kw = query.trim().toLowerCase()
  const list = tasks.filter((t) => {
    if (filter === 'running' && t.status !== 'running') return false
    if (filter === 'completed' && t.status !== 'completed') return false
    if (filter === 'failed' && t.status !== 'failed' && t.status !== 'cancelled') return false
    if (kw) {
      const agentName = (agents.find((a) => a.id === t.agentId)?.name ?? t.agentId).toLowerCase()
      return t.prompt.toLowerCase().includes(kw) || agentName.includes(kw)
    }
    return true
  })
  return (
    <>
      <Row>
        <div className="tabs flex">
          <button aria-pressed={filter === 'all'} onClick={() => set('all')}>
            全部 {tasks.length}
          </button>
          <button aria-pressed={filter === 'running'} onClick={() => set('running')}>
            执行中
          </button>
          <button aria-pressed={filter === 'completed'} onClick={() => set('completed')}>
            已完成
          </button>
          <button aria-pressed={filter === 'failed'} onClick={() => set('failed')}>
            失败
          </button>
        </div>
        <Button onClick={() => open('monitor')}>
          <Activity size={15} />
          监控台
        </Button>
        <Button className="primary" onClick={() => open('compose')}>
          派任务
        </Button>
      </Row>
      {tasks.length > 3 && (
        <input
          className="search-input"
          aria-label="搜索任务"
          placeholder="按任务内容或 Agent 筛选…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {!list.length ? (
        <div className="empty">
          <img src={icon(1)} alt="" />
          <h3>
            {filter === 'running'
              ? '暂无运行中的任务'
              : filter === 'all' && !kw
                ? '还没有任务'
                : '没有符合条件的任务'}
          </h3>
          <p>任务派发后，可以关掉面板回岛上玩。</p>
        </div>
      ) : (
        <div className="list">
          {list.map((t) => {
            const b =
              live(game).find((x) => x.agent === t.agentId) ?? game.bots.find((x) => x.agent === t.agentId)
            return (
              <button key={t.id} className="entry row" onClick={() => open('job', t.id)}>
                <img src={costume(b?.skin ?? 0)} alt="" />
                <div className="flex">
                  <strong className="cut">{t.prompt}</strong>
                  <small>
                    {agents.find((a) => a.id === t.agentId)?.name ?? t.agentId} ·{' '}
                    {t.status === 'running' ? <Duration task={t} /> : date(t.createdAt)}
                  </small>
                </div>
                <span className={'status ' + t.status}>
                  {t.status === 'running' ? (link.offline ? '待确认' : t.activity) : statuses[t.status]}
                </span>
                <ChevronRight size={16} />
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
function Duration({ task: t }: { task: Task }) {
  const [, set] = useState(0)
  useEffect(() => {
    if (!t.endedAt) {
      const id = setInterval(() => set((n) => n + 1), 1000)
      return () => clearInterval(id)
    }
  }, [t.endedAt])
  const s = Math.max(0, Math.floor(((t.endedAt || Date.now()) - t.createdAt) / 1000))
  return (
    <>
      {Math.floor(s / 60)}分{s % 60}秒
    </>
  )
}
function Job() {
  const { link, panel, open, tell, game, setDraft, setDirectory, go } = useTown()
  const [rawMode, setRawMode] = useState(false)
  const outRef = useRef<HTMLDivElement>(null)
  const rawRef = useRef<HTMLPreElement>(null)
  const stickRef = useRef(true)
  const t = link.data!.tasks.find((t) => t.id === panel?.id)
  const outLen = t?.output.length ?? 0
  const isRun = t?.status === 'running'
  useEffect(() => {
    const el = rawMode ? rawRef.current : outRef.current
    if (isRun && el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [isRun, outLen, rawMode])
  if (!t) return <small>记录已归档，请查看近期任务。</small>
  if (t.summary && !link.offline) return <small>正在加载任务详情…</small>
  const agent = link.data!.agents.find((a) => a.id === t.agentId)
  const run = t.status === 'running'
  const receipt = game.receipts[t.id]
  const copy = () =>
    navigator.clipboard.writeText(t.output).then(
      () => tell('已复制结果'),
      () => tell('无法复制，请选中文字'),
    )
  const exportMd = () => {
    const md = [
      '# ' + (agent?.name ?? t.agentId) + ' · 任务报告',
      '',
      '- **状态**：' + statuses[t.status],
      '- **时间**：' + date(t.createdAt),
      '- **用量**：' + t.usage.total + ' tokens',
      t.directory ? '- **目录**：`' + t.directory + '`' : '',
      '',
      '## 任务内容',
      '',
      t.prompt,
      '',
      '## 返回结果',
      '',
      t.output,
    ]
      .filter((line) => line !== undefined)
      .join('\n')
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'bot-world-task-' + day() + '.md'
    a.click()
    URL.revokeObjectURL(url)
    tell('已导出 Markdown 报告', true)
  }
  const again = () => {
    setDraft(t.prompt)
    setDirectory(t.directory)
    open('compose', live(game).find((b) => b.agent === t.agentId)?.id)
  }
  const followUp = () => {
    const excerpt = t.output.slice(0, 1200)
    setDraft('基于上次结果继续：\n' + excerpt + '\n\n请继续补充或完善：')
    setDirectory(t.directory)
    open('compose', live(game).find((b) => b.agent === t.agentId)?.id)
  }
  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }
  return (
    <>
      <Row>
        <div className="flex">
          <h3>
            {agent?.name ?? t.agentId} · {statuses[t.status]}
          </h3>
          <small>
            {date(t.createdAt)} · <Duration task={t} /> ·{' '}
            {agent?.access === 'remote'
              ? '远程'
              : t.mode === 'edit'
                ? '允许修改'
                : agent?.access === 'cli'
                  ? '只读 / 规划'
                  : '本机配置'}
          </small>
        </div>
        <Button onClick={() => open('jobs')}>全部任务</Button>
      </Row>
      {t.summary && <small>当前只能看到任务摘要，重新连接后可查看全文。</small>}
      <p className="prompt">{t.prompt}</p>
      {agent?.access !== 'remote' && (
        <small className="path">
          <Folder size={15} />
          {t.directory || link.data!.workspace}
        </small>
      )}
      {t.steps && t.steps.length > 0 && (
        <div className="step-trail" aria-label="执行轨迹">
          {t.steps.map((s, idx) => (
            <span key={s.at + '-' + idx} className={idx === t.steps!.length - 1 && run ? 'active' : ''}>
              {s.text}
            </span>
          ))}
        </div>
      )}
      {run && (
        <div className="row">
          <i className="dot doing" />
          {link.offline ? '连接中断，状态待确认' : t.activity}
        </div>
      )}
      {t.error && <p className="error">{t.error}</p>}
      {t.output && (
        <>
          <Row>
            <h3 className="flex">返回结果</h3>
            <button className="text" onClick={() => setRawMode((v) => !v)}>
              {rawMode ? '排版' : '原文'}
            </button>
            <button className="text" onClick={exportMd}>
              <Download size={15} /> 导出 .md
            </button>
            <button className="text" onClick={copy}>
              <Copy size={15} /> 复制
            </button>
          </Row>
          {rawMode ? (
            <pre className="result" tabIndex={0} ref={rawRef} onScroll={handleScroll}>
              {t.output}
            </pre>
          ) : (
            <MarkdownView text={t.output} scrollRef={outRef} onScroll={handleScroll} />
          )}
        </>
      )}
      <small>
        {t.usage.total
          ? format(t.usage.total) +
            ' tokens · 输入 ' +
            format(t.usage.input) +
            ' · 输出 ' +
            format(t.usage.output) +
            (t.usage.cached ? ' · 输入含缓存 ' + format(t.usage.cached) : '')
          : run
            ? '等待用量回报'
            : '没有收到用量数据'}
      </small>
      {receipt !== undefined && (
        <Row>
          <strong className="flex">
            {receipt ? '本次到账 +' + format(receipt) + ' Bolt' : '已计入下次兑换'}
          </strong>
          <button className="text" onClick={() => open('ledger')}>
            查看账本
          </button>
        </Row>
      )}
      {run ? (
        <>
          <Row>
            <Button
              className="flex"
              disabled={link.sending || link.offline}
              onClick={() => link.post('tasks/' + t.id + '/cancel', {})}
            >
              <Square size={14} />
              {agent?.access === 'remote' ? '停止等待' : '取消任务'}
            </Button>
            <Button className="primary flex" onClick={() => go('room')}>
              去工作室
            </Button>
          </Row>
          <small>
            {agent?.access === 'remote' ? '停止等待不会取消远程执行。' : '取消后已写入的文件会保留。'}
          </small>
        </>
      ) : (
        <Row>
          <Button className="flex" disabled={!!t.summary} onClick={again}>
            用此内容新建任务
          </Button>
          {t.output && (
            <Button className="flex primary" disabled={!!t.summary} onClick={followUp}>
              基于结果追问
            </Button>
          )}
        </Row>
      )}
    </>
  )
}
function Ledger() {
  const { game, link, open } = useTown()
  const data = link.data
  const ranked = [...game.bots]
    .filter((b) => (b.tokens ?? 0) > 0 || b.jobs > 0)
    .sort((a, b) => (b.tokens ?? 0) - (a.tokens ?? 0) || b.jobs - a.jobs)
  const maxTokens = Math.max(1, ...ranked.map((b) => b.tokens ?? 0))
  return (
    <>
      <div className="hero-number">
        <Money amount={game.bolt} />
        <small>可用 Bolt</small>
      </div>
      <h3>每 {rate} tokens 自动兑换 1 Bolt</h3>
      <Row>
        <Meter value={game.tokens % rate} max={rate} label="兑换进度" />
        <strong>
          {game.tokens % rate} / {rate}
        </strong>
      </Row>
      <div className="list">
        <Row>
          <span className="flex">初始补给</span>
          <Money amount={360} />
        </Row>
        <Row>
          <span className="flex">累计兑换 · {format(game.tokens)} tokens</span>
          <Money amount={Math.floor(game.tokens / rate)} />
        </Row>
        <Row>
          <span className="flex">累计花费</span>
          <Money amount={360 + Math.floor(game.tokens / rate) - game.bolt} />
        </Row>
      </div>
      {data && (
        <small>
          当前项目任务 {format(data.totalTokens - data.monitor.totalTokens)} tokens · 外部会话{' '}
          {format(data.monitor.totalTokens)} tokens
        </small>
      )}
      {ranked.length > 0 && (
        <>
          <h3>各居民 Token 贡献榜</h3>
          <div className="list">
            {ranked.map((b) => (
              <div key={b.id} className="contrib-row">
                <Row>
                  <img src={costume(b.skin)} alt="" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                  <strong className="flex">{b.name}</strong>
                  <small>
                    {format(b.tokens ?? 0)} tokens · {b.jobs} 次
                  </small>
                </Row>
                <Meter label={b.name + ' 贡献'} value={b.tokens ?? 0} max={maxTokens} />
              </div>
            ))}
          </div>
        </>
      )}
      <small>仅按 Agent 回报的实际用量结算，未满一枚会累积。任务结束后到账，用量缺失时不估算。</small>
      <Row>
        <Button className="flex" onClick={() => open('agents')}>
          会话监听
        </Button>
        <Button className="primary flex" onClick={() => open('compose')}>
          派任务
        </Button>
      </Row>
    </>
  )
}
function MonitorDeck() {
  const { link, game, open, tell } = useTown()
  const data = link.data!
  const runningTasks = data.tasks.filter((t) => t.status === 'running')
  const [details, setDetails] = useState<Record<string, Task>>({})
  const runningIds = runningTasks.map((t) => t.id).join(',')
  useEffect(() => {
    if (!runningIds || link.offline) return
    let active = true
    const ids = runningIds.split(',')
    const poll = async () => {
      if (document.hidden) return
      const entries = await Promise.all(
        ids.map(async (id) => {
          try {
            const res = await fetch('/api/tasks/' + id, { cache: 'no-store' })
            if (!res.ok) return null
            return [id, (await res.json()) as Task] as const
          } catch {
            return null
          }
        }),
      )
      if (!active) return
      setDetails((prev) => {
        const next = { ...prev }
        for (const item of entries) if (item) next[item[0]] = item[1]
        return next
      })
    }
    void poll()
    const timer = window.setInterval(poll, 1500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [runningIds, link.offline])
  const boundBots = live(game).filter((b) => b.agent)
  const toggleMonitor = async () => {
    const ok = await link.post('monitor', { enabled: !data.monitor.enabled })
    if (ok) tell(data.monitor.enabled ? '已停止外部监听' : '已开启外部会话监听', true)
  }
  return (
    <>
      <Row>
        <h3 className="flex">执行中 · {runningTasks.length} / 4</h3>
        <Button className="primary" onClick={() => open('compose')}>
          派任务
        </Button>
      </Row>
      {runningTasks.length === 0 ? (
        <div className="empty">
          <img src={icon(1)} alt="" />
          <h3>当前没有运行中的任务</h3>
          <p>可以在「派任务」中开启多人协同，同时调度多位 Agent。</p>
        </div>
      ) : (
        <div className="monitor-grid">
          {runningTasks.map((t) => {
            const detail = details[t.id]
            const bot =
              live(game).find((x) => x.agent === t.agentId) ?? game.bots.find((x) => x.agent === t.agentId)
            const tail = (detail?.output || t.output || '').slice(-500)
            const stepText = detail?.activity || t.activity || '工作中'
            return (
              <div key={t.id} className="monitor-card">
                <Row>
                  <img
                    src={costume(bot?.skin ?? 0)}
                    alt=""
                    style={{ width: 34, height: 34, objectFit: 'contain' }}
                  />
                  <div className="flex">
                    <strong>{bot?.name || agentNames[t.agentId] || t.agentId}</strong>
                    <small>
                      <Duration task={t} /> · {stepText}
                    </small>
                  </div>
                  <i className="dot doing" />
                </Row>
                <small className="cut">{t.prompt}</small>
                <pre className="monitor-tail">{tail || '等待实时输出…'}</pre>
                <Row>
                  <Button className="flex" onClick={() => open('job', t.id)}>
                    查看详情
                  </Button>
                  <Button
                    disabled={link.sending || link.offline}
                    onClick={() => link.post('tasks/' + t.id + '/cancel', {})}
                  >
                    <Square size={13} />
                    取消
                  </Button>
                </Row>
              </div>
            )
          })}
        </div>
      )}
      <h3>居民工位总览</h3>
      <div className="list">
        {boundBots.map((bot) => {
          const ag = data.agents.find((a) => a.id === bot.agent)
          const busy = running(data.tasks, bot)
          const issue = blocked(bot)
          return (
            <div key={bot.id} className="row entry">
              <img src={costume(bot.skin)} alt="" style={{ width: 38, height: 38, objectFit: 'contain' }} />
              <div className="flex">
                <strong>{bot.name}</strong>
                <small>
                  {ag?.name || bot.agent} ·{' '}
                  {busy ? busy.activity : issue || (ag?.available ? '空闲待命' : '未连接')}
                </small>
              </div>
              {busy ? (
                <Button onClick={() => open('job', busy.id)}>查看</Button>
              ) : issue ? (
                <Button onClick={() => open('bot', bot.id)}>照顾</Button>
              ) : (
                <Button disabled={!ag?.available} onClick={() => open('compose', bot.id)}>
                  派任务
                </Button>
              )}
            </div>
          )
        })}
      </div>
      <Row>
        <div className="flex">
          <strong>外部会话监听</strong>
          <small>
            {data.monitor.enabled
              ? '运行中 · 累计 ' + format(data.monitor.totalTokens) + ' tokens'
              : '已关闭（仅按主动派发任务结算）'}
          </small>
        </div>
        <Button disabled={link.sending || link.offline} onClick={toggleMonitor}>
          {data.monitor.enabled ? '停止监听' : '开启监听'}
        </Button>
      </Row>
    </>
  )
}
export default function AgentPanel() {
  const { link, panel } = useTown()
  if (panel?.page === 'ledger') return <Ledger />
  if (!link.data) return <Connection />
  return (
    <>
      {link.offline && <div className="error">本机服务离线，以下是上次同步的记录。</div>}
      {panel?.page === 'compose' ? (
        <Compose />
      ) : panel?.page === 'agents' ? (
        <Agents />
      ) : panel?.page === 'relay' ? (
        <Relay />
      ) : panel?.page === 'jobs' ? (
        <Jobs />
      ) : panel?.page === 'monitor' ? (
        <MonitorDeck />
      ) : (
        <Job />
      )}
    </>
  )
}
