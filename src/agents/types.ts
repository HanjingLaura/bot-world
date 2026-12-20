export type Agent = {
  id: string
  name: string
  available: boolean
  status: 'missing' | 'ready' | 'busy'
  hint: string
  canEdit: boolean
  access: 'cli' | 'custom' | 'remote'
}
export type TaskStep = { at: number; text: string }
export type DirListing = {
  current: string
  parent: string | null
  entries: { name: string; path: string }[]
  roots: { label: string; path: string }[]
}
export type Task = {
  id: string
  agentId: string
  directory?: string
  summary?: boolean
  prompt: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  mode: 'read' | 'edit'
  createdAt: number
  endedAt: number | null
  output: string
  error: string
  usage: { input: number; output: number; cached: number; total: number }
  activity: string
  steps?: TaskStep[]
}
export type Monitor = {
  enabled: boolean
  since: number | null
  totalTokens: number
  sources: {
    agentId: string
    available: boolean
    totalTokens: number
    lastActivity: number | null
    recentSessions: number
  }[]
}
export type Bridge = {
  key: string
  workspace: string
  agents: Agent[]
  tasks: Task[]
  totalTokens: number
  monitor: Monitor
  relay?: { path: string; bun: string; suffix: string }
}
