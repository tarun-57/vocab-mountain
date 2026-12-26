import { useSyncExternalStore } from 'react'
import raw from './data/words.json'
import type { Config, DayStats, State, Word } from './engine/types'
import type { Outcome } from './engine/session'
import { dayKey } from './engine/time'
import { merge } from './engine/sync'

export const WORDS = raw as Word[]
const KEY = 'vocab-mountain'

const blank = (): State => ({
  v: 1, epoch: 0, device: Math.random().toString(36).slice(2, 10), cfg: null,
  cards: {}, cleared: {}, days: {}, mix: {}, sent: {}, notes: {},
})
const load = (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s?.v === 1) return { ...s, notes: s.notes ?? {}, sent: s.sent ?? {} }
  } catch { /* unreadable save: start fresh */ }
  return blank()
}

export const state: State = load()
let version = 0
export let saveFailed = false
const subs = new Set<() => void>()
export const onChange = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn) } }

export function commit() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false } catch { saveFailed = true }
  version++
  subs.forEach(f => f())
}
export const useStore = () => { useSyncExternalStore(onChange, () => version); return state }

/** Folds in another copy of the data. Mutates in place because a running session holds `state`. */
export const absorb = (other: State) => { Object.assign(state, merge(state, other)); commit() }

export const setConfig = (c: Partial<Config>) => {
  state.cfg = { ...(state.cfg as Config), ...c, u: Date.now() }
  commit()
}
export const noteOf = (id: string) => state.notes[id]?.x ?? ''
export const setNote = (id: string, x: string) => { state.notes[id] = { x, u: Date.now() }; commit() }

export function resetAll() {
  Object.assign(state, blank(), { device: state.device, epoch: state.epoch + 1, notes: state.notes })
  commit()
}

export function track(o: Outcome, combo: number, ms: number, answered: boolean, now = Date.now()) {
  const day = (state.days[dayKey(now)] ??= {})
  const d: DayStats = (day[state.device] ??= { xp: 0, n: 0, ok: 0, fresh: 0, old: 0, combo: 0, ms: 0 })
  d.xp += o.xp
  d.ms += Math.min(ms, 30_000)
  if (answered) { d.n++; if (o.correct) d.ok++ }
  if (o.graduated) d.fresh++
  if (o.old) d.old++
  d.combo = Math.max(d.combo, combo)
}

export const isState = (x: unknown): x is State => {
  const s = x as State
  return !!s && s.v === 1 && [s.cards, s.cleared, s.days, s.mix].every(o => o && typeof o === 'object')
}
