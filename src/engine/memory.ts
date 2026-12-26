import { fsrs, State as FState, type Card as FCard, type Grade } from 'ts-fsrs'
import type { Card, Config, Rating } from './types'
import { DAY, dayKey, daysBetween } from './time'

// Sessions handle same-day repetition themselves, so FSRS only sets day-level intervals.
const f = fsrs({
  request_retention: 0.9, enable_fuzz: false, enable_short_term: true,
  learning_steps: [], relearning_steps: [],
})

export const newCard = (): Card => ({ s: 0, d: 0, t: 0, due: 0, n: 0, l: 0, st: 0, u: 0 })

/** Probability (0-1) that the word can be recalled right now. */
export const recall = (c: Card | undefined, now: number) =>
  !c || !c.s ? 0 : f.forgetting_curve(Math.max(0, now - c.t) / DAY, c.s)

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 2 ** 32
}

/**
 * Longest allowed interval. Plain FSRS happily schedules a word past the exam; this brings each
 * one back beforehand, at a spread of dates so reviews don't pile up. In the last few days
 * it stops: anything FSRS then places after the exam is already 90%+ likely to be recalled on it.
 */
export const intervalCap = (id: string, cfg: Config | null, now: number, reps = 0) => {
  const left = cfg ? daysBetween(dayKey(now), cfg.exam) : 0
  return left <= 5 ? 365 : Math.max(2, Math.floor((left - 1) * (0.4 + 0.6 * hash(id + reps))))
}

export function grade(id: string, card: Card | undefined, r: Rating, cfg: Config | null, now: number): Card {
  const c = card ?? newCard()
  const input: FCard = {
    due: new Date(c.due || now), stability: c.s, difficulty: c.d, elapsed_days: 0, scheduled_days: 0,
    learning_steps: 0, reps: c.n, lapses: c.l, state: c.n ? FState.Review : FState.New,
    last_review: c.n ? new Date(c.t) : undefined,
  }
  const next = f.next(input, new Date(now), r as unknown as Grade).card
  const wanted = Math.max(1, Math.round((next.due.getTime() - now) / DAY))
  const days = r === 1 ? 1 : Math.min(wanted, intervalCap(id, cfg, now, c.n))
  return {
    s: next.stability, d: next.difficulty, t: now, due: now + days * DAY, n: c.n + 1,
    l: c.l + (r === 1 && c.n ? 1 : 0), st: c.st, u: now,
  }
}
