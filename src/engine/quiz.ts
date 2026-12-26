import type { Card, Mode, State, Word } from './types'

export type Rng = () => number
export const shuffle = <T,>(a: readonly T[], rnd: Rng = Math.random): T[] => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

export const mixKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

export const editDistance = (a: string, b: string) => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** Near-synonyms would make a question unfair, so they are never offered together. */
export const tooClose = (a: Word, b: Word) =>
  a.w === b.w || a.syn.includes(b.w) || b.syn.includes(a.w) || a.syn.some(s => b.syn.includes(s))

const suffix = (w: string) => w.slice(-3)
const isVerb = (w: Word) => w.m.startsWith('to ')

/** Three wrong options: words close in meaning and words you have confused before come first. */
export function distractors(word: Word, all: readonly Word[], st: State, rnd: Rng = Math.random): Word[] {
  const near = new Set(word.near)
  const scored = all
    .filter(o => o.id !== word.id && !tooClose(word, o))
    .map(o => {
      const mixed = Math.min(3, st.mix[mixKey(word.id, o.id)] ?? 0)
      let score = rnd() * 3 + mixed * 3
      if (near.has(o.id)) score += 9
      if (o.g === word.g) score += 1
      if (st.cards[o.id]?.n) score += 1.2
      if (isVerb(o) === isVerb(word)) score += 2.5 // part of speech must not give it away
      if (suffix(o.w) === suffix(word.w)) score += 0.6
      if (o.w[0] === word.w[0] && editDistance(o.w, word.w) <= 4) score += 1.5
      return { o, score }
    })
    .sort((a, b) => b.score - a.score)
  const out: Word[] = []
  for (const { o } of scored) {
    if (!out.some(p => p.w === o.w)) out.push(o)
    if (out.length === 3) break
  }
  return out
}

export const pairKey = (id: string) => `pair:${id}`

/** Harder kinds of recall as the memory gets stronger. */
export function pickMode(c: Card | undefined, rnd: Rng = Math.random, pairUnused = false): Mode {
  const pool: Mode[] =
    !c || c.s < 2 ? ['meaning', 'word', 'meaning'] :
    c.s < 7 ? ['meaning', 'cloze', 'word', 'flip'] :
    ['cloze', 'type', 'flip', 'cloze', 'word']
  if (pairUnused && c && c.s >= 7) pool.push('pair')
  return pool[Math.floor(rnd() * pool.length)]
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')
/** Accepts one typo in longer words: this is a vocabulary test, not a spelling test. */
export const typedOk = (typed: string, w: string) => {
  const a = norm(typed), b = norm(w)
  return a === b || (b.length >= 6 && editDistance(a, b) <= 1)
}

/** The next unseen quiz sentence; repeats only after all of them were used. */
export const quizSentence = (w: Word, st: State) => w.more[(st.sent[w.id] ?? 0) % w.more.length]

export const splitSentence = (ex: string): [string, string, string] => {
  const p = ex.split('*')
  return [p[0] ?? '', p[1] ?? '', p.slice(2).join('')]
}
