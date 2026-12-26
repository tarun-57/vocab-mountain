import type { DayStats, State, Word } from './types'
import { addDays, dayKey, daysBetween, endOfDay } from './time'
import { newCard, recall } from './memory'

export const GROUP_SIZE = 30
export const PASS = 26
export const EVEREST = 8848
export const DAILY_MIN = 30 // answers that keep a streak alive

export const groupsOf = (words: readonly Word[]) => [...new Set(words.map(w => w.g))].sort((a, b) => a - b)
export const known = (st: State, id: string) => st.cards[id]?.st === 3

export const dueIds = (st: State, now: number) => {
  const end = endOfDay(now)
  return Object.keys(st.cards)
    .filter(id => st.cards[id].st === 3 && st.cards[id].due < end)
    .sort((a, b) => recall(st.cards[a], now) - recall(st.cards[b], now))
}

export const nextGroup = (st: State, words: readonly Word[]) =>
  groupsOf(words).find(g => !st.cleared[g]) ?? null

/** When every group was cleared, or null. From here on the exam sweep runs. */
export const summitAt = (st: State, words: readonly Word[]) => {
  const gs = groupsOf(words)
  return gs.every(g => st.cleared[g]) ? Math.max(...gs.map(g => st.cleared[g])) : null
}

export interface Plan {
  group: number | null
  quota: number // groups to clear today
  done: number // groups cleared today
  due: number
  reviewFirst: boolean
  daysLeft: number
  examIn: number
  behind: number // groups behind an even pace (negative: ahead)
}

export function dayPlan(st: State, words: readonly Word[], now: number): Plan {
  const today = dayKey(now)
  const gs = groupsOf(words)
  const cfg = st.cfg!
  const done = gs.filter(g => st.cleared[g] && dayKey(st.cleared[g]) === today).length
  const left = gs.filter(g => !st.cleared[g]).length
  const daysLeft = daysBetween(today, cfg.target)
  // The last day before the target is kept free of new words.
  const quota = left + done === 0 ? 0 : Math.ceil((left + done) / Math.max(1, daysLeft - 1))
  const due = dueIds(st, now).length
  const span = Math.max(1, daysBetween(cfg.start, cfg.target) - 1)
  const elapsed = Math.max(0, Math.min(span, daysBetween(cfg.start, today)))
  const expected = Math.floor((gs.length * elapsed) / span)
  return {
    group: nextGroup(st, words), quota, done, due, reviewFirst: due >= 40, daysLeft,
    examIn: daysBetween(today, cfg.exam), behind: expected - (gs.length - left - done),
  }
}

const zero = (): DayStats => ({ xp: 0, n: 0, ok: 0, fresh: 0, old: 0, combo: 0, ms: 0 })
export const statsFor = (st: State, key: string): DayStats =>
  Object.values(st.days[key] ?? {}).reduce((a, b) => ({
    xp: a.xp + b.xp, n: a.n + b.n, ok: a.ok + b.ok, fresh: a.fresh + b.fresh, old: a.old + b.old,
    combo: Math.max(a.combo, b.combo), ms: a.ms + b.ms,
  }), zero())

export const totalXp = (st: State) => Object.keys(st.days).reduce((n, k) => n + statsFor(st, k).xp, 0)

/** Level n needs 150·n·(n-1) XP: quick early, slower later. */
export const levelOf = (xp: number) => {
  const lvl = Math.floor((1 + Math.sqrt(1 + (4 * xp) / 150)) / 2)
  const at = (n: number) => 150 * n * (n - 1)
  return { lvl, into: xp - at(lvl), need: at(lvl + 1) - at(lvl) }
}

/** Every 5 active days banks a freeze (max 2); a missed day spends one instead of ending the streak. */
export function streakOf(st: State, now: number) {
  const today = dayKey(now)
  const keys = Object.keys(st.days).sort()
  let streak = 0, freezes = 0, frozenToday = false
  if (keys.length)
    for (let k = keys[0]; daysBetween(k, today) >= 0; k = addDays(k, 1)) {
      if (statsFor(st, k).n >= DAILY_MIN) {
        streak++
        if (streak % 5 === 0) freezes = Math.min(2, freezes + 1)
      } else if (k !== today) {
        if (streak && freezes) freezes--
        else { streak = 0; freezes = 0 }
      } else frozenToday = true
    }
  return { streak, freezes, pending: frozenToday || !keys.length }
}

/** Height climbed is expected words remembered: forgetting lowers it, review wins it back. */
export const altitude = (st: State, words: readonly Word[], now: number) =>
  Math.round((words.reduce((n, w) => n + recall(st.cards[w.id], now), 0) / words.length) * EVEREST)

export const forecast = (st: State, now: number, days: number) => {
  const today = dayKey(now)
  const out = Array.from({ length: days }, (_, i) => ({ key: addDays(today, i), n: 0 }))
  for (const c of Object.values(st.cards)) {
    if (c.st !== 3) continue
    const i = Math.max(0, daysBetween(today, dayKey(c.due)))
    if (i < days) out[i].n++
  }
  return out
}

export const weakest = (st: State, words: readonly Word[], now: number, n: number) =>
  words
    .filter(w => st.cards[w.id]?.n)
    .map(w => {
      const c = st.cards[w.id] ?? newCard()
      return { w, r: recall(c, now), score: (1 - recall(c, now)) * 2 + c.l * 0.4 + c.d / 10 }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n)

export function quests(st: State, words: readonly Word[], now: number) {
  const d = statsFor(st, dayKey(now))
  const p = dayPlan(st, words, now)
  const list = [
    p.quota
      ? { label: `Clear ${p.quota} camp${p.quota > 1 ? 's' : ''}`, have: p.done, need: p.quota }
      : { label: 'Answer 100 cards', have: d.n, need: 100 },
    { label: 'Reach a 15 combo', have: d.combo, need: 15 },
    { label: 'Recall 25 words after 3+ days', have: d.old, need: 25 },
  ]
  // Nothing can be 3 days old yet at the start, so offer a goal that is possible.
  if (daysBetween(st.cfg!.start, dayKey(now)) < 4) list[2] = { label: 'Get 60 answers right', have: d.ok, need: 60 }
  return list
}
