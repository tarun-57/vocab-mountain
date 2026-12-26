export interface Word {
  id: string // "<group>.<position>"
  g: number
  w: string
  m: string
  syn: string[]
  ex: string // target word wrapped in *asterisks*
  hook: string
  more: string[] // quiz-only sentences, never shown while studying
  near: string[] // ids of words close in meaning but wrong, for multiple choice
  /** Sentence Equivalence: both of `a` fit the blank, none of `x` does. */
  eq: { s: string; a: [string, string]; x: string[]; why: string }
}

/** Memory state of one word. Times are epoch ms. */
export interface Card {
  s: number // FSRS stability, days
  d: number // FSRS difficulty, 1-10
  t: number // last graded review
  due: number
  n: number // graded reviews
  l: number // lapses
  st: number // learning stage: 0 unseen, 1-2 in progress, 3 graduated
  u: number // last update, for sync merging
}

export interface DayStats {
  xp: number
  n: number
  ok: number
  fresh: number // words graduated
  old: number // words recalled after 3+ days away
  combo: number
  ms: number
}

export interface Config {
  start: string
  target: string
  exam: string
  sound: boolean
  u: number
}

/** An emptied note stays as a blank entry, so the deletion reaches other devices. */
export interface Note { x: string; u: number }

export interface State {
  v: 1
  epoch: number // bumped by a reset, so the reset wins on every device
  device: string
  cfg: Config | null
  cards: Record<string, Card>
  cleared: Record<string, number> // group -> time it was cleared
  days: Record<string, Record<string, DayStats>> // date -> device -> stats
  mix: Record<string, number> // "idA|idB" -> times confused
  sent: Record<string, number> // word id -> sentence questions answered, to rotate them; "pair:<id>" -> pair questions
  notes: Record<string, Note> // word id -> the learner's own note
}

export type Rating = 1 | 2 | 3 | 4 // Again, Hard, Good, Easy
export type Mode = 'intro' | 'meaning' | 'word' | 'cloze' | 'type' | 'flip' | 'pair'
export type Kind = 'learn' | 'review' | 'retry' | 'test' | 'free'
export interface Item { id: string; mode: Mode; kind: Kind }
