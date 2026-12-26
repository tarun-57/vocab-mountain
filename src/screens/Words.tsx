import { useState } from 'react'
import type { Start } from '../App'
import { WORDS, noteOf, useStore } from '../store'
import { groupsOf, known, nextGroup } from '../engine/plan'
import { recall } from '../engine/memory'
import type { State, Word } from '../engine/types'
import { Bar, Details } from '../ui'

const strength = (st: State, w: Word, now: number) => {
  const c = st.cards[w.id]
  if (!c?.n) return { cls: 'none', label: c ? 'learning' : 'new' }
  const r = recall(c, now)
  return r < 0.8 ? { cls: 'low', label: 'fading' } : c.s < 10 ? { cls: 'mid', label: 'settling' } : { cls: 'high', label: 'strong' }
}

export function Words({ start }: { start: Start }) {
  const st = useStore()
  const now = Date.now()
  const next = nextGroup(st, WORDS)
  const [g, setG] = useState<number>(() => {
    const v = Number(sessionStorage.getItem('camp'))
    sessionStorage.removeItem('camp')
    return v || next || 1
  })
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const list = t ? WORDS.filter(w => w.w.includes(t) || w.m.toLowerCase().includes(t) || w.syn.some(s => s.includes(t)) || noteOf(w.id).toLowerCase().includes(t)) : WORDS.filter(w => w.g === g)
  const have = list.filter(w => known(st, w.id)).length
  const locked = !st.cleared[g] && g !== next
  return (
    <div className="words">
      <h1>Words</h1>
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search words or meanings" aria-label="Search words or meanings" />
      {!t && (
        <>
          <div className="camps" role="group" aria-label="Camps">
            {groupsOf(WORDS).map(n => <button key={n} aria-pressed={n === g} aria-label={`Camp ${n}${st.cleared[n] ? ', cleared' : ''}`} className={st.cleared[n] ? 'lit' : n === next ? 'now' : ''} onClick={() => setG(n)}>{n}</button>)}
          </div>
          <section className="camphead">
            <div><h2>Camp {g}</h2><p className="note">{st.cleared[g] ? 'Cleared' : `${have} of 30 learned`}</p></div>
            <Bar v={have / 30} label={`Camp ${g} learned`} />
            <div className="row">
              {st.cleared[g] ? <><button className="btn primary" onClick={() => start({ type: 'practice', group: g })}>Practise camp {g}</button><button className="btn" onClick={() => start({ type: 'test', group: g })}>Retake test</button></>
                : locked ? <p className="note">Opens when you clear camp {g - 1}.</p>
                : <>{have < 30 && <button className="btn primary" onClick={() => start({ type: 'learn', group: g })}>Learn camp {g}</button>}<button className={have < 30 ? 'btn' : 'btn primary'} onClick={() => start({ type: 'test', group: g })}>{have < 30 ? 'I know these: skip to test' : 'Take the test'}</button></>}
            </div>
          </section>
        </>
      )}
      <section className="list">
        {t && <p className="note">{list.length} match{list.length === 1 ? '' : 'es'}</p>}
        {list.slice(0, 100).map(w => {
          const s = strength(st, w, now)
          return <details key={w.id}><summary><b>{w.w}</b><span>{w.m}</span><em className={`str ${s.cls}`}>{s.label}</em></summary><Details w={w} /></details>
        })}
      </section>
    </div>
  )
}
