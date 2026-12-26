/** Plays the whole plan with a simulated learner. Usage: npm run simulate -- 14 [examDays] [seed] */
import { Session, type SessionKind } from '../src/engine/session'
import { recall } from '../src/engine/memory'
import { dayPlan, dueIds, groupsOf } from '../src/engine/plan'
import { addDays, DAY, dayKey } from '../src/engine/time'
import type { State, Word } from '../src/engine/types'

const target = Number(process.argv[2] ?? 14), extra = Number(process.argv[3] ?? 10), seed = Number(process.argv[4] ?? 1)
let x = seed * 7919
const rnd = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
const words: Word[] = Array.from({ length: 1110 }, (_, i) => ({ id: `${Math.floor(i / 30) + 1}.${(i % 30) + 1}`, g: Math.floor(i / 30) + 1, w: 'w' + i, m: 'm', syn: [], ex: '', hook: '', more: [''], near: [], eq: { s: '', a: ['', ''], x: [], why: '' } }))
let now = new Date(2027, 0, 4, 9).getTime()
const start = dayKey(now)
const st: State = { v: 1, epoch: 0, device: 'sim', cards: {}, cleared: {}, days: {}, mix: {}, sent: {}, notes: {}, cfg: { start, target: addDays(start, target), exam: addDays(start, target + extra), sound: false, u: 0 } }
const SEC = { intro: 9, meaning: 6, word: 6, cloze: 9, flip: 7, type: 10, pair: 28 }

function run(kind: SessionKind, max = 1e5) {
  const s = new Session(kind, words, st, now, rnd)
  const reviews = { n: 0, ok: 0 }
  let secs = 0, cards = 0
  while (s.current && cards < max) {
    const it = s.current, c = st.cards[it.id]
    const p = it.kind === 'learn' ? 0.82 : it.kind === 'retry' ? 0.9 : recall(c, now)
    const guess = ['meaning', 'word', 'cloze'].includes(it.mode) ? 0.25 : 0
    const ok = rnd() < p + (1 - p) * guess
    if (it.kind === 'review' || it.kind === 'free') { reviews.n++; if (ok) reviews.ok++ }
    s.answer(it.mode === 'intro' || ok ? 3 : 1, now)
    secs += SEC[it.mode] + (ok ? 1 : 5); now += (SEC[it.mode] + 2) * 1000; cards++
  }
  return { s, secs, cards, reviews }
}

let peak = 0, cum = 0
for (let d = 0; d < target + extra; d++) {
  now = new Date(2027, 0, 4 + d, 9).getTime()
  const p = dayPlan(st, words, now)
  let secs = 0, cards = 0, n = 0, ok = 0
  const add = (r: ReturnType<typeof run>) => { secs += r.secs; cards += r.cards; n += r.reviews.n; ok += r.reviews.ok }
  if (p.due) add(run({ type: 'review' }))
  for (let i = 0; i < p.quota; i++) {
    const g = groupsOf(words).find(g => !st.cleared[g])
    if (!g) break
    add(run({ type: 'learn', group: g }))
    for (let k = 0; k < 6 && !st.cleared[g]; k++) add(run({ type: 'test', group: g }))
  }
  if (dayPlan(st, words, now).group === null) add(run({ type: 'endless', scope: 'all' }, 150))
  peak = Math.max(peak, secs / 60); cum += secs / 60
  const held = words.reduce((a, w) => a + recall(st.cards[w.id], now), 0)
  console.log(`day ${String(d + 1).padStart(2)}  due ${String(p.due).padStart(3)}  camps ${String(Object.keys(st.cleared).length).padStart(2)}  cards ${String(cards).padStart(4)}  ${String(Math.round(secs / 60)).padStart(3)} min  review ok ${n ? Math.round((ok / n) * 100) : '-'}%  held ${Math.round(held)}  left-due ${dueIds(st, now).length}`)
}
const exam = new Date(2027, 0, 4 + target + extra, 9).getTime()
const r = words.map(w => recall(st.cards[w.id], exam))
const sum = summitTouched()
function summitTouched() { const t = Math.max(...Object.values(st.cleared)); return words.filter(w => st.cards[w.id]?.t > t).length }
console.log(`EXAM DAY: expect ${Math.round(r.reduce((a, b) => a + b, 0))}/1110 recalled, ${r.filter(v => v < 0.7).length} below 70%, ${sum} retested after summit; peak ${Math.round(peak)} min, average ${Math.round(cum / (target + extra))} min; ${(exam - now) / DAY > 0 ? 'ok' : ''}`)
