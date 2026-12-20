import { useState, useCallback, useEffect, useRef } from 'react'
import type { Bridge } from './types'

export function useBridge(detail?: string) {
  const [data, setData] = useState<Bridge>()
  const [offline, setOffline] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const tag = useRef('')
  const latest = useRef(0)
  const hasJobs = !!data?.tasks.some((t) => t.status === 'running')
  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const url = '/api/state?summary=1' + (detail ? '&detail=' + encodeURIComponent(detail) : '')
      const res = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(7000),
        headers: tag.current ? { 'If-None-Match': tag.current } : {},
      })
      if (res.status !== 304) {
        if (!res.ok) throw Error()
        const json: Bridge = await res.json()
        if (id !== latest.current || !json.key) return
        tag.current = res.headers.get('etag') || ''
        setData(json)
      }
      if (id === latest.current) setOffline(false)
    } catch {
      if (id === latest.current) setOffline(true)
    }
  }, [detail])
  useEffect(() => {
    let active = true,
      timer = 0
    const poll = async () => {
      clearTimeout(timer)
      if (!document.hidden) await refresh()
      if (active && !document.hidden) timer = window.setTimeout(poll, hasJobs ? 1100 : 4500)
    }
    poll()
    document.addEventListener('visibilitychange', poll)
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [refresh, hasJobs])
  async function post<T>(path: string, body: unknown): Promise<T | undefined> {
    if (busy.current || !data) return
    busy.current = true
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Bot-Key': data.key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25000),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error || '操作失败')
      await refresh()
      return json
    } catch (e) {
      setError(e instanceof Error && e.name === 'Error' ? e.message : '无法确认结果，请先查看任务列表。')
      await refresh()
    } finally {
      busy.current = false
      setSending(false)
    }
  }
  async function postBatch<T>(items: { path: string; body: unknown }[]): Promise<T[]> {
    if (busy.current || !data || !items.length) return []
    busy.current = true
    setSending(true)
    setError('')
    const results: T[] = []
    try {
      for (const item of items) {
        const res = await fetch('/api/' + item.path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Bot-Key': data.key },
          body: JSON.stringify(item.body),
          signal: AbortSignal.timeout(25000),
        })
        const json = await res.json()
        if (!res.ok) throw Error(json.error || '部分任务派发失败')
        results.push(json)
      }
      await refresh()
      return results
    } catch (e) {
      setError(e instanceof Error && e.name === 'Error' ? e.message : '无法确认结果，请先查看任务列表。')
      await refresh()
      return results
    } finally {
      busy.current = false
      setSending(false)
    }
  }
  return { data, offline, sending, post, postBatch, refresh, error, clear: () => setError('') }
}
export type Link = ReturnType<typeof useBridge>
