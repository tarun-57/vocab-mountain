import type { Card, Item, Kind, Mode, Rating, State, Word } from './types'
import { grade, newCard, recall } from './memory'
import { mixKey, pairKey, pickMode, shuffle, type Rng } from './quiz'
import { PASS, dueIds, summitAt } from './plan'
import { DAY } from './time'

export type SessionKind =
  | { type: 'learn'; group: number }
  | { type: 'test'; group: number }
  | { type: 'review' }
  | { type: 'practice'; group: number }
  | { type: 'mixups' }
  | { type: 'endless'; scope: 'known' | 'all' }
  | { type: 'pairs' }

export interface Outcome { xp: number; correct: boolean; graduated: boolean; old: boolean }

const SET = 6 // new words juggled at once
const RETRY_GAP = 6

/**
 * Runs one sitting. Mutates the State it is given; the caller persists it.
 * `queue[0]` is the card on screen, or the queue is empty when the sitting is over.
 */
export class Session {
  queue: Item[] = []
  combo = 0
  best = 0
  answered = 0
  right = 0
  xp = 0
  fresh = 0
  missed = new Map<string, number>()
  passed: boolean | null = null
  readonly total: number
  private byId: Map<string, Word>
  private pending: string[] = []
  private due: string[] = []
  private sinceReview = 0
  private recent: string[] = []

  constructor(
    readonly kind: SessionKind, readonly words: readonly Word[], private st: State,
    now: number, private rnd: Rng = Math.random,
  ) {
    this.byId = new Map(words.map(w => [w.id, w]))
    const ids = (g: number) => words.filter(w => w.g === g).map(w => w.id)
    switch (kind.type) {
      case 'learn':
        this.pending = ids(kind.group).filter(id => (st.cards[id]?.st ?? 0) < 3)
        this.due = dueIds(st, now)
        this.total = this.pending.length
        this.refill()
        break
      case 'test': {
        const modes: Mode[] = ['meaning', 'word', 'cloze']
        this.queue = shuffle(ids(kind.group), rnd).map((id, i) => ({ id, mode: modes[i % 3], kind: 'test' }))
        this.total = this.queue.length
        break
      }
      case 'review':
        // Weakest first, lightly shuffled so groups interleave.
        this.queue = this.chunkShuffle(dueIds(st, now)).map(id => this.item(id, 'review'))
        this.total = this.queue.length
        break
      case 'practice':
        this.queue = shuffle(ids(kind.group), rnd).map(id => this.item(id, 'free'))
        this.total = this.queue.length
        break
      case 'mixups': {
        const pairs = Object.entries(st.mix).sort((a, b) => b[1] - a[1]).slice(0, 15)
        const pick = [...new Set(pairs.flatMap(([k]) => k.split('|')))].filter(id => this.byId.has(id))
        this.queue = shuffle(pick, rnd).map((id, i) => ({ id, mode: i % 2 ? 'word' : 'meaning', kind: 'free' }))
        this.total = this.queue.length
        break
      }
      case 'endless':
      case 'pairs':
        this.total = 0
        for (let i = 0; i < 3; i++) this.pushEndless(now)
    }
  }

  private get endless() { return this.kind.type === 'endless' || this.kind.type === 'pairs' }
  get current(): Item | undefined { return this.queue[0] }
  word(id: string) { return this.byId.get(id)! }

  /** 0-1, or null when there is no end. */
  get progress(): number | null {
    if (this.endless) return null
    if (!this.total) return 1
    if (this.kind.type === 'learn') {
      const g = this.kind.group
      const ids = this.words.filter(w => w.g === g).map(w => w.id)
      return ids.reduce((n, id) => n + (this.st.cards[id]?.st ?? 0), 0) / (ids.length * 3)
    }
    return 1 - new Set(this.queue.map(q => q.id)).size / this.total
  }

  /** `half`: the word was picked but its partner was not. No credit, as in the exam, yet not forgotten either. */
  answer(r: Rating, now: number, confusedWith?: string, half = false): Outcome {
    const it = this.queue.shift()!
    const before = this.st.cards[it.id]
    const out: Outcome = { xp: 0, correct: r > 1 && !half, graduated: false, old: false }

    if (it.mode === 'intro') {
      this.save(it.id, { ...(before ?? newCard()), st: 1, u: now })
      this.queue.push({ id: it.id, mode: 'meaning', kind: 'learn' }) // quizzed once the whole set was shown
      out.xp = 2
      this.xp += 2
      this.after(it.kind, now)
      return out
    }

    this.answered++
    if (it.mode === 'cloze' || it.mode === 'type') this.st.sent[it.id] = (this.st.sent[it.id] ?? 0) + 1
    if (it.mode === 'pair') this.st.sent[pairKey(it.id)] = (this.st.sent[pairKey(it.id)] ?? 0) + 1
    if (out.correct) {
      this.right++
      this.combo++
      this.best = Math.max(this.best, this.combo)
    } else {
      this.combo = 0
      this.missed.set(it.id, (this.missed.get(it.id) ?? 0) + 1)
      if (confusedWith) {
        const k = mixKey(it.id, confusedWith)
        this.st.mix[k] = (this.st.mix[k] ?? 0) + 1
      }
    }

    if (it.kind === 'learn') this.learnStep(it, r, now, out)
    else if (it.kind === 'retry') {
      // Already graded as forgotten today; repeat until it sticks without inflating its memory.
      if (!out.correct) this.insert({ ...it, mode: 'meaning' }, RETRY_GAP)
    } else {
      out.old = out.correct && !!before?.n && now - before.t >= 3 * DAY
      this.save(it.id, grade(it.id, before, r, this.st.cfg, now))
      if (r === 1 && it.kind !== 'test') this.insert({ id: it.id, mode: 'meaning', kind: 'retry' }, RETRY_GAP)
    }

    if (out.correct) out.xp = this.score(it, before, now)
    this.xp += out.xp
    this.after(it.kind, now)
    return out
  }

  private learnStep(it: Item, r: Rating, now: number, out: Outcome) {
    const c = this.st.cards[it.id] ?? newCard()
    if (r === 1) {
      this.save(it.id, { ...c, st: 1, u: now })
      this.insert({ ...it, mode: 'meaning' }, 3)
    } else if (c.st < 2) {
      this.save(it.id, { ...c, st: 2, u: now })
      this.insert({ ...it, mode: this.rnd() < 0.5 ? 'word' : 'cloze' }, 6)
    } else {
      const misses = this.missed.get(it.id) ?? 0
      this.save(it.id, { ...grade(it.id, c, misses > 1 ? 1 : misses ? 2 : 3, this.st.cfg, now), st: 3 })
      this.fresh++
      out.graduated = true
    }
  }

  /** Pays for remembering what was hard to remember, not for tapping through easy cards. */
  private score(it: Item, before: Card | undefined, now: number) {
    const base = { intro: 2, meaning: 6, word: 7, cloze: 8, flip: 8, type: 14, pair: 18 }[it.mode]
    const risk = before?.n && it.kind !== 'learn' ? 1 - recall(before, now) : 0
    const age = before?.n ? Math.min(1, before.s / 14) : 0
    return Math.round(base * (1 + Math.min(1, this.combo / 20)) * (1 + risk * 3 + age))
  }

  private after(kind: Kind, now: number) {
    if (this.kind.type === 'learn') {
      this.sinceReview = kind === 'learn' ? this.sinceReview + 1 : 0
      this.refill()
      if (this.sinceReview >= 3 && this.due.length && this.queue.length && this.queue[0].mode !== 'intro') {
        this.queue.unshift(this.item(this.due.shift()!, 'review'))
        this.sinceReview = 0
      }
    } else if (this.endless) {
      while (this.queue.length < 3) this.pushEndless(now)
    } else if (this.kind.type === 'test' && !this.queue.length) {
      this.passed = this.right >= Math.min(PASS, this.total)
      if (this.passed) {
        this.st.cleared[this.kind.group] ??= now
        for (const w of this.words) {
          const c = this.st.cards[w.id]
          if (w.g === this.kind.group && c && c.st < 3) { this.save(w.id, { ...c, st: 3, u: now }); this.fresh++ }
        }
      }
    }
  }

  private save(id: string, c: Card) { this.st.cards[id] = c }
  private item(id: string, kind: Kind): Item { return { id, kind, mode: pickMode(this.st.cards[id], this.rnd, !this.st.sent[pairKey(id)]) } }
  private insert(it: Item, gap: number) {
    let at = Math.min(gap, this.queue.length)
    while (this.queue[at]?.mode === 'intro') at++ // never split a block of new words
    this.queue.splice(at, 0, it)
  }

  /** Bring in the next set once the current one is thin, so repeats keep some distance. */
  private refill() {
    if (this.queue.filter(q => q.kind === 'learn').length > 2 || !this.pending.length) return
    const stageOf = (id: string) => this.st.cards[id]?.st ?? 0
    for (const id of this.pending.splice(0, SET).sort((a, b) => Math.min(1, stageOf(a)) - Math.min(1, stageOf(b)))) {
      const stage = stageOf(id)
      this.queue.push({ id, kind: 'learn', mode: stage === 0 ? 'intro' : stage === 1 ? 'meaning' : 'word' })
    }
  }

  private chunkShuffle(ids: string[]) {
    const out: string[] = []
    for (let i = 0; i < ids.length; i += 12) out.push(...shuffle(ids.slice(i, i + 12), this.rnd))
    return out
  }

  /** Endless: likely-forgotten and hard words first, and every word gets a turn before the exam. */
  private pushEndless(now: number) {
    const all = this.kind.type === 'endless' && this.kind.scope === 'all'
    const pairs = this.kind.type === 'pairs'
    const pool = this.words.filter(w => all || this.st.cards[w.id]?.st === 3)
    if (!pool.length) return
    const block = new Set([...this.recent.slice(-Math.min(60, Math.floor(pool.length * 0.6))), ...this.queue.map(q => q.id)])
    const since = summitAt(this.st, this.words) ?? now - 7 * DAY
    let best: Word | null = null, top = -Infinity
    for (const w of pool) {
      if (block.has(w.id)) continue
      const c = this.st.cards[w.id]
      const score = (1 - recall(c, now)) * 2 + (c?.d ?? 5) / 20 + Math.min(4, c?.l ?? 0) * 0.1 +
        (!c || c.t <= since ? 1 : 0) + this.rnd() * 0.8 -
        (pairs ? 4 * (this.st.sent[pairKey(w.id)] ?? 0) : 0) // unseen questions first
      if (score > top) { top = score; best = w }
    }
    const pick = best ?? pool[Math.floor(this.rnd() * pool.length)]
    this.recent.push(pick.id)
    this.queue.push(pairs ? { id: pick.id, mode: 'pair', kind: 'free' } : this.item(pick.id, 'free'))
  }
}
