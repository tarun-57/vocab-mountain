import { describe, expect, it } from 'vitest'
import raw from '../data/words.json'
import { grade, intervalCap, newCard, recall } from './memory'
import { dayPlan, dueIds, levelOf, streakOf, summitAt } from './plan'
import { distractors, quizSentence, tooClose, typedOk } from './quiz'
import { Session } from './session'
import { merge } from './sync'
import { addDays, DAY, dayKey } from './time'
import type { State, Word } from './types'

const words = raw as Word[]
const T0 = new Date(2027, 0, 4, 10).getTime()
const fresh = (): State => ({ v: 1, epoch: 0, device: 'a', cards: {}, cleared: {}, days: {}, mix: {}, sent: {}, notes: {}, cfg: { start: '2027-01-04', target: '2027-01-18', exam: '2027-01-28', sound: false, u: 1 } })
const play = (s: Session, now: number, right = true, max = 5000) => { let n = 0; while (s.current && n++ < max) s.answer(right || s.current.mode === 'intro' ? 3 : 1, now); return n }
const clear = (st: State, g: number, now: number) => { play(new Session({ type: 'learn', group: g }, words, st, now), now); const t = new Session({ type: 'test', group: g }, words, st, now); play(t, now); return t }

describe('word data', () => {
  it('has 37 groups of 30 complete words', () => {
    expect(words).toHaveLength(1110)
    for (let g = 1; g <= 37; g++) expect(words.filter(w => w.g === g)).toHaveLength(30)
    expect(new Set(words.map(w => w.id)).size).toBe(1110)
    for (const w of words) { expect(w.ex.split('*'), w.w).toHaveLength(3); expect(w.m && w.hook && w.syn.length, w.w).toBeTruthy() }
  })
})
describe('memory', () => {
  it('fades over time and strengthens with success', () => {
    const a = grade('1.1', undefined, 3, null, T0)
    expect(recall(a, T0)).toBeCloseTo(1)
    expect(recall(a, T0 + 5 * DAY)).toBeLessThan(recall(a, T0 + DAY))
    expect(grade('1.1', a, 3, null, T0 + 3 * DAY).s).toBeGreaterThan(a.s)
  })
  it('brings lapses back the next day and counts them', () => {
    const a = grade('1.1', grade('1.1', undefined, 3, null, T0), 1, null, T0 + 3 * DAY)
    expect([a.due - a.t, a.l]).toEqual([DAY, 1])
  })
  it('never schedules past the exam while there is time left', () => {
    const cfg = fresh().cfg
    for (let d = 0; d < 18; d++) for (const w of words.slice(0, 200)) {
      const now = T0 + d * DAY
      expect(dayKey(now + intervalCap(w.id, cfg, now, d) * DAY) < cfg!.exam).toBe(true)
    }
  })
})
describe('sessions', () => {
  it('teaches 30 words, then the test clears the camp and opens the next', () => {
    const st = fresh()
    expect(clear(st, 1, T0).passed).toBe(true)
    expect(dayPlan(st, words, T0)).toMatchObject({ group: 2, done: 1, quota: 3 })
  })
  it('shows each set of new words as one unbroken block', () => {
    for (const miss of [0, 3]) {
      const st = fresh(); clear(st, 1, T0)
      const now = T0 + 8 * DAY, s = new Session({ type: 'learn', group: 2 }, words, st, now), runs: number[] = []
      let run = 0, i = 0
      while (s.current) {
        if (s.current.mode === 'intro') run++
        else if (run) { runs.push(run); run = 0 }
        s.answer(s.current.mode !== 'intro' && miss && i++ % miss === 0 ? 1 : 3, now)
      }
      expect(runs).toEqual([6, 6, 6, 6, 6])
    }
  })
  it('resumes a half-finished camp', () => {
    const st = fresh(), s = new Session({ type: 'learn', group: 1 }, words, st, T0)
    for (let i = 0; i < 25; i++) s.answer(3, T0)
    play(new Session({ type: 'learn', group: 1 }, words, st, T0), T0)
    expect(words.filter(w => w.g === 1).every(w => st.cards[w.id].st === 3)).toBe(true)
  })
  it('fails the test below 26 and does not clear', () => {
    const st = fresh(), s = new Session({ type: 'test', group: 1 }, words, st, T0)
    for (let i = 0; i < 30; i++) s.answer(i < 25 ? 3 : 1, T0)
    expect([s.passed, st.cleared[1]]).toEqual([false, undefined])
  })
  it('lets known words be tested out of', () => {
    const st = fresh(), s = new Session({ type: 'test', group: 1 }, words, st, T0)
    for (let i = 0; i < 30; i++) s.answer(i < 27 ? 3 : 1, T0)
    expect(s.passed).toBe(true)
    expect(dueIds(st, T0 + 1.5 * DAY)).toHaveLength(3)
  })
  it('mixes due words from old camps into a new one', () => {
    const st = fresh(); clear(st, 1, T0)
    const now = T0 + 8 * DAY, s = new Session({ type: 'learn', group: 2 }, words, st, now)
    let old = 0
    while (s.current) { if (s.current.kind === 'review') old++; s.answer(3, now) }
    expect(old).toBeGreaterThan(15)
  })
  it('repeats a missed review until it is right, grading it once', () => {
    const st = fresh(); clear(st, 1, T0)
    const now = T0 + 9 * DAY, s = new Session({ type: 'review' }, words, st, now), id = s.current!.id
    s.answer(1, now)
    const n = st.cards[id].n
    expect(s.queue.some(q => q.id === id && q.kind === 'retry')).toBe(true)
    play(s, now)
    expect(st.cards[id].n).toBe(n)
  })
  it('endless never ends, spaces repeats and covers every word', () => {
    const st = fresh()
    for (let g = 1; g <= 37; g++) clear(st, g, T0)
    expect(summitAt(st, words)).toBe(T0)
    const s = new Session({ type: 'endless', scope: 'all' }, words, st, T0 + DAY), seen = new Map<string, number>()
    let gap = Infinity
    for (let i = 0; i < 1500; i++) { const id = s.current!.id; if (seen.has(id)) gap = Math.min(gap, i - seen.get(id)!); seen.set(id, i); s.answer(3, T0 + DAY + i * 8000) }
    expect(s.current).toBeDefined()
    expect(seen.size).toBe(1110)
    expect(gap).toBeGreaterThan(50)
  })
  it('endless works with a handful of words, and is empty with none', () => {
    const st = fresh()
    expect(new Session({ type: 'endless', scope: 'known' }, words, st, T0).current).toBeUndefined()
    st.cards['1.1'] = { ...grade('1.1', newCard(), 3, null, T0), st: 3 }
    expect(play(new Session({ type: 'endless', scope: 'known' }, words, st, T0), T0, true, 50)).toBeGreaterThan(49)
  })
})
describe('quiz', () => {
  it('always offers three fair wrong answers', () => {
    const st = fresh()
    for (const w of words) { const d = distractors(w, words, st); expect(d).toHaveLength(3); expect(d.some(o => tooClose(w, o))).toBe(false) }
  }, 30_000)
  it('rotates through fresh sentences, never the one on the study card', () => {
    for (const w of words) {
      const st = fresh(), got = [0, 1, 2, 3].map(n => { st.sent[w.id] = n; return quizSentence(w, st) })
      expect(new Set([w.ex, ...got]).size, w.w).toBe(5)
      for (const s of got) expect(s.split('*'), w.w).toHaveLength(3)
    }
  })
  it('counts only sentence questions towards the rotation', () => {
    const st = fresh(); clear(st, 1, T0)
    const asked = Object.values(st.sent).reduce((a, b) => a + b, 0)
    expect(asked).toBeGreaterThanOrEqual(10)
    expect(asked).toBeLessThan(60)
  })
  it('offers options close in meaning', () => {
    const st = fresh()
    for (const w of words) expect(distractors(w, words, st).filter(o => w.near.includes(o.id)).length, w.w).toBe(3)
  }, 30_000)
  it('has a complete Sentence Equivalence question for every word', () => {
    for (const { w, eq } of words) {
      expect(eq.s.split('___'), w).toHaveLength(2)
      expect(new Set([...eq.a, ...eq.x]).size, w).toBe(6)
      expect(eq.why, w).toBeTruthy()
    }
  })
  it('gives no credit for half a pair, but does not treat the word as forgotten', () => {
    const st = fresh(); clear(st, 1, T0)
    const now = T0 + 4 * DAY, s = new Session({ type: 'pairs' }, words, st, now), id = s.current!.id, before = st.cards[id].s
    const o = s.answer(2, now, undefined, true)
    expect([o.correct, o.xp, st.cards[id].l]).toEqual([false, 0, 0])
    expect(st.cards[id].s).toBeGreaterThan(before)
    expect(s.queue.some(q => q.kind === 'retry')).toBe(false)
  })
  it('GRE practice asks every learned word once before repeating', () => {
    const st = fresh(); clear(st, 1, T0); clear(st, 2, T0)
    const s = new Session({ type: 'pairs' }, words, st, T0 + DAY), ids = new Set<string>()
    for (let i = 0; i < 57; i++) { expect(s.current!.mode).toBe('pair'); ids.add(s.current!.id); s.answer(3, T0 + DAY) }
    expect(ids.size).toBe(57)
  })
  it('forgives one typo', () => { expect([typedOk('loquacius', 'loquacious'), typedOk('loqush', 'loquacious'), typedOk('bot', 'boor')]).toEqual([true, false, false]) })
})
describe('progress', () => {
  it('spends a freeze on a missed day', () => {
    const st = fresh(), day = { xp: 1, n: 40, ok: 30, fresh: 0, old: 0, combo: 3, ms: 1 }
    for (const i of [0, 1, 2, 3, 4, 6]) st.days[addDays('2027-01-04', i)] = { a: day }
    expect(streakOf(st, T0 + 6 * DAY)).toMatchObject({ streak: 6, freezes: 0 })
    expect(streakOf(st, T0 + 9 * DAY).streak).toBe(0)
  })
  it('levels are continuous', () => { expect([levelOf(0).lvl, levelOf(299).lvl, levelOf(300).lvl, levelOf(900).lvl]).toEqual([1, 1, 2, 3]) })
})
describe('sync', () => {
  it('merges two devices in any order without losing work', () => {
    const a = fresh(), b = { ...fresh(), device: 'b' }
    clear(a, 1, T0); clear(b, 1, T0 + 5000); clear(b, 2, T0 + 9000)
    a.days['2027-01-04'] = { a: { xp: 5, n: 5, ok: 5, fresh: 0, old: 0, combo: 1, ms: 1 } }
    b.days['2027-01-04'] = { b: { xp: 7, n: 7, ok: 7, fresh: 0, old: 0, combo: 1, ms: 1 } }
    const strip = (s: State) => ({ ...s, device: '' })
    expect(strip(merge(a, b))).toEqual(strip(merge(b, a)))
    expect(strip(merge(merge(a, b), b))).toEqual(strip(merge(a, b)))
    expect(Object.keys(merge(a, b).cleared)).toEqual(['1', '2'])
    expect(Object.keys(merge(a, b).days['2027-01-04'])).toHaveLength(2)
  })
  it('keeps the newest note, syncs deletions and survives a reset', () => {
    const a = fresh(), b = { ...fresh(), device: 'b', epoch: 1 }
    a.notes = { '1.1': { x: 'old', u: 1 }, '1.2': { x: 'only a', u: 1 }, '1.3': { x: 'gone soon', u: 1 } }
    b.notes = { '1.1': { x: 'new', u: 2 }, '1.3': { x: '', u: 2 } }
    for (const m of [merge(a, b), merge(b, a)]) expect([m.notes['1.1'].x, m.notes['1.2'].x, m.notes['1.3'].x]).toEqual(['new', 'only a', ''])
  })
  it('accepts saves made before notes existed', () => {
    const old = fresh() as Partial<State>; delete old.notes
    expect(merge(fresh(), old as State).notes).toEqual({})
  })
  it('a reset beats older progress', () => {
    const a = fresh(); clear(a, 1, T0)
    expect(merge(a, { ...fresh(), epoch: 1 }).cards).toEqual({})
  })
})
