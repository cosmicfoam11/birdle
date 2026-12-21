export const players = ['Dad', 'Karis'] as const
export type Player = (typeof players)[number]
export type Seats<Value> = Record<Player, Value>
export type Tile = { id: number; letter: string }
export type Category = { name: string; advantage?: Player }
export type Phase = 'lobby' | 'poison' | 'draft' | 'play' | 'review' | 'discard' | 'results' | 'finished'
export type Outcome = 'skipped' | 'poisoned' | 'valid' | 'category'
export type RoundResult = {
  category: Category
  plays: Seats<{ word: string | null; points: number; outcome: Outcome }>
}

export type RoomView = {
  code: string
  revision: number
  me: Player
  opponent: Player
  joined: boolean
  round: number
  phase: Phase
  category: Category
  board: Tile[]
  hand: Tile[]
  turn: Player
  bonus: Player | null
  poison: string[] | null
  opponentPoisonReady: boolean
  submission: { word: string | null } | null
  opponentPlayed: boolean
  review: { player: Player; word: string } | null
  voted: boolean
  history: RoundResult[]
  scores: Seats<number>
}

export type Move =
  | { type: 'poison'; words: string[] }
  | { type: 'draft'; tile: number }
  | { type: 'play'; tiles: number[]; word: string }
  | { type: 'pass'; tiles: number[] }
  | { type: 'vote'; fits: boolean }
  | { type: 'discard'; tiles: number[] }
  | { type: 'next' }

export const otherPlayer = (player: Player): Player => player === 'Dad' ? 'Karis' : 'Dad'
