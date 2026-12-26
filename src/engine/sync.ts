import type { Note, State } from './types'

const mergeNotes = (a: Record<string, Note> = {}, b: Record<string, Note> = {}) => {
  const out = { ...a }
  for (const [id, n] of Object.entries(b)) if (!out[id] || n.u > out[id].u) out[id] = n
  return out
}

/** Conflict-free merge: order does not matter, and merging twice changes nothing. */
export function merge(a: State, b: State): State {
  const notes = mergeNotes(a.notes, b.notes) // notes outlive a progress reset
  if (a.epoch !== b.epoch) return { ...(a.epoch > b.epoch ? a : b), device: a.device, notes }
  const cards = { ...a.cards }
  for (const [id, c] of Object.entries(b.cards)) if (!cards[id] || c.u > cards[id].u) cards[id] = c
  const cleared = { ...a.cleared }
  for (const [g, t] of Object.entries(b.cleared)) cleared[g] = Math.min(t, cleared[g] ?? t)
  const days = { ...a.days }
  for (const [k, devs] of Object.entries(b.days)) {
    const m = { ...days[k] }
    for (const [d, s] of Object.entries(devs)) if (!m[d] || s.n > m[d].n || s.xp > m[d].xp) m[d] = s
    days[k] = m
  }
  const mix = { ...a.mix }
  for (const [k, n] of Object.entries(b.mix)) mix[k] = Math.max(n, mix[k] ?? 0)
  const sent = { ...a.sent }
  for (const [k, n] of Object.entries(b.sent ?? {})) sent[k] = Math.max(n, sent[k] ?? 0)
  const cfg = !a.cfg ? b.cfg : !b.cfg ? a.cfg : b.cfg.u > a.cfg.u ? b.cfg : a.cfg
  return { ...a, cfg, cards, cleared, days, mix, sent, notes }
}
