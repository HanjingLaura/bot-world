import { createContext, useContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { Link } from '../agents/useBridge'
import type { Game, Placed } from '../game/model'
import type { Scene } from '../game/catalog'

export type Page =
  | 'residents'
  | 'bot'
  | 'add'
  | 'profile'
  | 'grave'
  | 'retire'
  | 'agents'
  | 'relay'
  | 'compose'
  | 'jobs'
  | 'job'
  | 'ledger'
  | 'shop'
  | 'bag'
  | 'clinic'
  | 'bakery'
  | 'play'
  | 'fish'
  | 'goals'
  | 'settings'
  | 'travel'
  | 'item'
  | 'help'
  | 'harbor'
  | 'memory'
  | 'fountain'
  | 'binding'
  | 'bake'
  | 'monitor'
export type Panel = { page: Page; id?: string }
export type FloatNote = { id: number; text: string; botId?: string; x?: number; y?: number }
export type Placement = { item: number; from?: Placed; slot?: number }
export type Town = {
  game: Game
  setGame: Dispatch<SetStateAction<Game>>
  link: Link
  scene: Scene
  go: (s: Scene) => void
  night: boolean
  panel?: Panel
  open: (page: Page, id?: string) => void
  back: () => void
  close: () => void
  tell: (message: string, success?: boolean) => void
  placement?: Placement
  place: (p?: Placement) => void
  selected?: Placed
  inspect: (p: Placed) => void
  draft: string
  setDraft: (s: string) => void
  directory?: string
  setDirectory: (s?: string) => void
  petBubbles: Record<string, string>
  pet: (botId: string) => void
  floats: FloatNote[]
  emitFloat: (text: string, target?: { botId?: string; x?: number; y?: number }) => void
}
export const TownContext = createContext<Town>(null!)
export function useTown() {
  return useContext(TownContext)
}
