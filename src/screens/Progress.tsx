import { useState } from 'react'
import type { Start } from '../App'
import { WORDS, useStore } from '../store'
import { forecast, statsFor, summitAt, weakest } from '../engine/plan'
import { recall } from '../engine/memory'
import { dayNum } from '../engine/time'
import { Details } from '../ui'

const day = (k: string, o: Intl.DateTimeFormatOptions) => new Date(dayNum(k) * 86_400_000).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })

export function Progress({ start }: { start: Start }) {
  const st = useStore()
  const now = Date.now()
  const [hover, setHover] = useState<number | null>(null)
  const seen = WORDS.filter(w => st.cards[w.id]?.n)
  const held = seen.reduce((n, w) => n + recall(st.cards[w.id], now), 0)
  const all = Object.keys(st.days).map(k => statsFor(st, k))
  const n = all.reduce((a, d) => a + d.n, 0), ok = all.reduce((a, d) => a + d.ok, 0), ms = all.reduce((a, d) => a + d.ms, 0)
  const fc = forecast(st, now, 14)
  const max = Math.max(10, ...fc.map(f => f.n))
  const weak = weakest(st, WORDS, now, 12)
  const mix = Object.entries(st.mix).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const word = new Map(WORDS.map(w => [w.id, w]))
  const summit = summitAt(st, WORDS)
  const swept = summit ? WORDS.filter(w => (st.cards[w.id]?.t ?? 0) > summit).length : 0
  if (!seen.length) return <div className="progress"><h1>Progress</h1><p className="lede">Learn your first few words and this page will show what you remember, what is fading and what is coming up.</p></div>
  return (
    <div className="progress">
      <h1>Progress</h1>
      <p className="hero"><b>{Math.round(held)}</b> of {WORDS.length.toLocaleString('en-US')} words you would likely remember right now</p>
      {summit && <p className="lede">Exam sweep: {swept} of {WORDS.length.toLocaleString('en-US')} words retested since you reached the summit.</p>}
      <dl className="tiles">
        <div><dt>Words started</dt><dd>{seen.length}</dd></div>
        <div><dt>Correct answers</dt><dd>{n ? Math.round((ok / n) * 100) : 0}%</dd></div>
        <div><dt>Time spent</dt><dd>{ms < 3.6e6 ? `${Math.round(ms / 6e4)}m` : `${(ms / 3.6e6).toFixed(1)}h`}</dd></div>
      </dl>
      <section>
        <h2>Reviews coming up</h2>
        <p className="note" aria-live="polite">{hover === null ? 'Words already learned, by the day they are due.' : `${day(fc[hover].key, { weekday: 'long', month: 'short', day: 'numeric' })}: ${fc[hover].n} words`}</p>
        <div className="chart" onPointerLeave={() => setHover(null)}>
          {fc.map((f, i) => (
            <button key={f.key} aria-label={`${day(f.key, { month: 'short', day: 'numeric' })}: ${f.n} due`} className={hover === i ? 'on' : ''} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}>
              <span>{f.n === max || i === 0 ? f.n : ''}</span><i style={{ height: `${(f.n / max) * 110}px` }} /><small>{i === 0 ? 'Now' : i % 2 ? '' : day(f.key, { day: 'numeric' })}</small>
            </button>
          ))}
        </div>
      </section>
      {mix.length > 0 && (
        <section><h2>Words you mix up</h2>
          <ul className="mix">{mix.map(([k, c]) => { const [a, b] = k.split('|').map(id => word.get(id)); return a && b && <li key={k}><b>{a.w}</b> and <b>{b.w}</b><em>{c}×</em></li> })}</ul>
          <button className="btn" onClick={() => start({ type: 'mixups' })}>Drill mix-ups</button>
        </section>
      )}
      <section className="list"><h2>Hardest for you</h2>
        {weak.map(({ w, r }) => <details key={w.id}><summary><b>{w.w}</b><span>{w.m}</span><em>{Math.round(r * 100)}%</em></summary><Details w={w} /></details>)}
      </section>
    </div>
  )
}
