import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Start } from '../App'
import { Session, type Outcome, type SessionKind } from '../engine/session'
import { PASS, dayPlan, dueIds, levelOf, totalXp } from '../engine/plan'
import { distractors, quizSentence, shuffle, typedOk } from '../engine/quiz'
import type { Item, Rating, Word } from '../engine/types'
import { WORDS, commit, state, track } from '../store'
import { bad, confetti, fanfare, good } from '../fx'
import { Bar, Details, Icon, Sentence, writing } from '../ui'
import { campStep } from './Home'

const RATES: { r: Rating; label: string }[] = [{ r: 1, label: 'Forgot' }, { r: 2, label: 'Hard' }, { r: 3, label: 'Good' }, { r: 4, label: 'Easy' }]

export function Play({ kind, start, exit }: { kind: SessionKind; start: Start; exit: () => void }) {
  const [s] = useState(() => new Session(kind, WORDS, state, Date.now()))
  const [lvl0] = useState(() => levelOf(totalXp(state)).lvl)
  const [it, setIt] = useState<Item | undefined>(s.current)
  const [turn, setTurn] = useState(0)
  const [fb, setFb] = useState<(Outcome & { picked?: Word }) | null>(null)
  const [over, setOver] = useState(!s.current)
  const shownAt = useRef(Date.now())
  // New words shown since the last question, so they can be paged back through.
  const [block, setBlock] = useState<string[]>(s.current?.mode === 'intro' ? [s.current.id] : [])

  // Fixed for the whole turn: answering moves the rotation on.
  const asked = useMemo(() => (it ? quizSentence(s.word(it.id), state) : ''), [turn])

  const next = useCallback(() => {
    setFb(null)
    if (!s.current) setOver(true)
    const c = s.current
    setIt(c)
    setBlock(b => (c?.mode === 'intro' ? [...b, c.id] : []))
    setTurn(t => t + 1)
    shownAt.current = Date.now()
    scrollTo(0, 0)
  }, [s])

  const answer = useCallback((r: Rating, picked?: Word, half = false) => {
    if (!it || fb) return
    const now = Date.now(), ms = now - shownAt.current
    // A slow multiple-choice answer was probably worked out, not known.
    const rating: Rating = r === 3 && it.mode !== 'flip' && it.mode !== 'intro' && ms > (it.mode === 'pair' ? 60_000 : 14_000) ? 2 : r
    const o = s.answer(rating, now, picked?.id, half)
    track(o, s.combo, ms, it.mode !== 'intro', now)
    commit()
    if (it.mode === 'intro') { next(); return }
    if (o.correct) good(s.combo); else bad()
    // The flip card already showed the answer.
    if (it.mode === 'flip') { next(); return }
    setFb({ ...o, picked })
  }, [it, fb, s, next])

  // Right answers move on by themselves; wrong ones wait to be read.
  useEffect(() => {
    if (!fb?.correct || it?.mode === 'pair') return // pair answers come with an explanation to read
    const t = setTimeout(next, 1300)
    return () => clearTimeout(t)
  }, [fb, next, it])

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (writing(e)) return
      if (e.key === 'Escape') { if (over) exit(); else setOver(true) }
      if (fb && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next() }
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [fb, next, over, exit])

  if (over || !it) return <Summary s={s} kind={kind} start={start} exit={exit} levelUp={levelOf(totalXp(state)).lvl > lvl0} />
  const w = s.word(it.id)
  const bySentence = it.mode === 'cloze' || it.mode === 'type'
  const pair = it.mode === 'pair'
  const tag = it.mode === 'intro' ? 'New word' : it.kind === 'retry' ? 'Once more' : it.kind === 'review' ? `From camp ${w.g}` : it.kind === 'test' ? 'Camp test' : pair ? 'Sentence Equivalence' : ''
  return (
    <div className="play">
      <header>
        <button className="iconbtn" aria-label="End session" onClick={() => setOver(true)}><Icon name="close" /></button>
        {s.progress === null ? <span className="count">{s.answered} answered</span> : <Bar v={s.progress} label="Session progress" />}
        <span className={`combo ${s.combo >= 5 ? 'hot' : ''}`} key={s.combo} aria-label={`Combo ${s.combo}`}><Icon name="flame" />{s.combo}</span>
      </header>
      <main key={it.mode === 'intro' ? 'intro' : turn} className="stage">
        {tag && <p className="tag">{tag}</p>}
        {it.mode === 'intro' ? <Intro seen={block.map(id => s.word(id))} left={s.queue.findIndex(q => q.mode !== 'intro') < 0 ? s.queue.length - 1 : s.queue.findIndex(q => q.mode !== 'intro') - 1} done={() => answer(3)} />
          : <Question it={it} w={w} ex={asked} fb={fb} answer={answer} />}
      </main>
      {fb && (
        <div className={`feedback ${fb.correct ? 'yes' : 'no'}`} role="status">
          <div className="inner">
            <div className="fbhead"><b>{fb.correct ? `+${fb.xp} XP` : w.w}</b>{fb.old && <span>Remembered after days away</span>}</div>
            {pair && <p className="why"><b>{w.eq.a.join(' and ')}</b>{w.eq.why}</p>}
            {!fb.correct && <Details w={w} ex={bySentence ? asked : undefined} />}
            {fb.picked && <p className="picked"><b>{fb.picked.w}</b> means {fb.picked.m}</p>}
            <button className="btn primary" autoFocus onClick={next}>Continue</button>
          </div>
        </div>
      )}
    </div>
  )
}

type Answer = (r: Rating, picked?: Word, half?: boolean) => void

function Question({ it, w, ex, fb, answer }: { it: Item; w: Word; ex: string; fb: Outcome | null; answer: Answer }) {
  if (it.mode === 'pair') return <Pair w={w} fb={fb} answer={answer} />
  if (it.mode === 'flip') return <Flip w={w} answer={answer} />
  if (it.mode === 'type') return <Typed w={w} ex={ex} fb={fb} answer={answer} />
  return <Choice it={it} w={w} ex={ex} fb={fb} answer={answer} />
}

/** Pages through a set of new words. Going back is free; only the newest card moves the session on. */
function Intro({ seen, left, done }: { seen: Word[]; left: number; done: () => void }) {
  const [back, setBack] = useState(0)
  const from = useRef<number | null>(null)
  const at = seen.length - 1 - back, w = seen[at], last = back === 0 && left === 0
  const prev = useCallback(() => { if (at > 0) { setBack(b => b + 1); scrollTo(0, 0) } }, [at])
  const next = useCallback(() => { if (back) { setBack(b => b - 1); scrollTo(0, 0) } else done() }, [back, done])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (writing(e)) return
      const onButton = e.target instanceof HTMLButtonElement
      if (e.key === 'ArrowLeft') prev()
      else if ((e.key === 'ArrowRight' && !last) || ((e.key === 'Enter' || e.key === ' ') && !onButton)) { e.preventDefault(); next() }
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [prev, next, last])
  const end = (x: number) => {
    const dx = from.current === null ? 0 : x - from.current
    from.current = null
    if (dx > 60) prev()
    else if (dx < -60 && !last) next()
  }
  return (
    <>
      <p className="note center" aria-live="polite">{at + 1} of {seen.length + left}</p>
      <div key={w.id} className="card" onPointerDown={e => { if (e.pointerType !== 'mouse') from.current = e.clientX }} onPointerUp={e => end(e.clientX)} onPointerCancel={() => { from.current = null }}>
        <h1 className="word">{w.w}</h1><Details w={w} />
      </div>
      <div className="pager"><button className="btn big" disabled={at === 0} onClick={prev}>Previous</button><button className="btn primary big" onClick={next}>{last ? 'Quiz me' : 'Next'}</button></div>
    </>
  )
}

function Choice({ it, w, ex, fb, answer }: { it: Item; w: Word; ex: string; fb: Outcome | null; answer: (r: Rating, p?: Word) => void }) {
  const opts = useMemo(() => shuffle([w, ...distractors(w, WORDS, state)]), [w])
  const [pick, setPick] = useState<Word | null>(null)
  const choose = useCallback((o: Word) => { if (!fb) { setPick(o); answer(o === w ? 3 : 1, o === w ? undefined : o) } }, [fb, w, answer])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (writing(e)) return
      if (fb) return
      if (opts[+e.key - 1]) choose(opts[+e.key - 1])
      if (e.key === '0') answer(1)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [opts, choose, fb, answer])
  const byMeaning = it.mode === 'meaning'
  return (
    <>
      {byMeaning ? <div className="prompt head"><h1 className="word">{w.w}</h1></div>
        : it.mode === 'word' ? <h1 className="prompt def">{w.m}</h1>
        : <h1 className="prompt sentence"><Sentence ex={ex} blank={!fb} /></h1>}
      <div className={`opts ${byMeaning ? '' : 'short'}`}>
        {opts.map((o, i) => (
          <button key={o.id} disabled={!!fb} onClick={() => choose(o)}
            className={fb ? (o === w ? 'opt right' : o === pick ? 'opt wrong' : 'opt faded') : 'opt'}>
            <kbd>{i + 1}</kbd>{byMeaning ? o.m : o.w}
          </button>
        ))}
      </div>
      <button className="btn quiet" disabled={!!fb} onClick={() => answer(1)}>I don’t know</button>
    </>
  )
}

/** GRE Sentence Equivalence: choose the two options that fit and mean the same. */
function Pair({ w, fb, answer }: { w: Word; fb: Outcome | null; answer: Answer }) {
  const opts = useMemo(() => shuffle([...w.eq.a, ...w.eq.x]), [w])
  const [pick, setPick] = useState<string[]>([])
  const toggle = useCallback((o: string) => { if (!fb) setPick(p => (p.includes(o) ? p.filter(x => x !== o) : p.length < 2 ? [...p, o] : p)) }, [fb])
  const check = useCallback(() => {
    if (fb || pick.length !== 2) return
    const [own, partner] = w.eq.a, hasOwn = pick.includes(own)
    if (hasOwn && pick.includes(partner)) answer(3)
    else if (hasOwn) answer(2, undefined, true)
    else answer(1, WORDS.find(x => x.id !== w.id && w.eq.x.includes(x.w) && pick.includes(x.w)))
  }, [fb, pick, w, answer])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (fb || writing(e)) return
      if (opts[+e.key - 1]) toggle(opts[+e.key - 1])
      if (e.key === '0') answer(1)
      if (e.key === 'Enter' && pick.length === 2) { e.preventDefault(); check() }
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [opts, toggle, check, answer, fb, pick])
  const [a, b] = w.eq.s.split('___')
  return (
    <>
      <h1 className="prompt sentence pairs">{a}<span className="blank" aria-label="blank" />{b}</h1>
      <p className="note center">Pick the two words that fit and give the same meaning.</p>
      <div className="opts short">
        {opts.map((o, i) => (
          <button key={o} disabled={!!fb} aria-pressed={pick.includes(o)} onClick={() => toggle(o)}
            className={fb ? (w.eq.a.includes(o) ? 'opt right' : pick.includes(o) ? 'opt wrong' : 'opt faded') : 'opt'}>
            <kbd>{i + 1}</kbd>{o}
          </button>
        ))}
      </div>
      <button className="btn primary big" disabled={pick.length !== 2 || !!fb} onClick={check}>Check</button>
      <button className="btn quiet" disabled={!!fb} onClick={() => answer(1)}>I don’t know</button>
    </>
  )
}

function Typed({ w, ex, fb, answer }: { w: Word; ex: string; fb: Outcome | null; answer: (r: Rating) => void }) {
  const [v, setV] = useState('')
  return (
    <form className="typed" onSubmit={e => { e.preventDefault(); if (v.trim() && !fb) answer(typedOk(v, w.w) ? 3 : 1) }}>
      <h1 className="prompt def">{w.m}</h1>
      <p className="ex"><Sentence ex={ex} blank={!fb} /></p>
      <input value={v} onChange={e => setV(e.target.value)} readOnly={!!fb} autoFocus autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
        aria-label="Type the word" placeholder={`${w.w[0]}… (${w.w.length} letters)`} />
      <button className="btn primary big" disabled={!v.trim() || !!fb}>Check</button>
      <button type="button" className="btn quiet" disabled={!!fb} onClick={() => answer(1)}>I don’t know</button>
    </form>
  )
}

function Flip({ w, answer }: { w: Word; answer: (r: Rating) => void }) {
  const [open, setOpen] = useState(false)
  const [dx, setDx] = useState(0)
  const from = useRef<number | null>(null)
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (writing(e)) return
      if (!open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setOpen(true) }
      if (open && RATES[+e.key - 1]) answer(RATES[+e.key - 1].r)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [open, answer])
  const end = () => {
    if (from.current === null) return
    from.current = null
    if (Math.abs(dx) > 90) answer(dx > 0 ? 3 : 1)
    setDx(0)
  }
  return (
    <>
      <div className={`card flip ${dx > 90 ? 'keep' : dx < -90 ? 'drop' : ''}`} style={dx ? { transform: `translateX(${dx}px) rotate(${dx / 24}deg)`, transition: 'none' } : undefined}
        onClick={() => setOpen(true)}
        onPointerDown={e => { if (open) from.current = e.clientX }}
        onPointerMove={e => { if (from.current !== null) setDx(e.clientX - from.current) }}
        onPointerUp={end} onPointerLeave={end} onPointerCancel={() => { from.current = null; setDx(0) }}>
        <div className="head"><h1 className="word">{w.w}</h1></div>
        {open ? <Details w={w} /> : <p className="note">Say the meaning to yourself first.</p>}
      </div>
      {open ? (
        <>
          <div className="rates">{RATES.map((x, i) => <button key={x.r} className={`btn r${x.r}`} onClick={() => answer(x.r)}><kbd>{i + 1}</kbd>{x.label}</button>)}</div>
          <p className="note center touch">Swipe right if you knew it, left if you forgot.</p>
        </>
      ) : <button className="btn primary big" onClick={() => setOpen(true)}>Show meaning</button>}
    </>
  )
}

function Summary({ s, kind, start, exit, levelUp }: { s: Session; kind: SessionKind; start: Start; exit: () => void; levelUp: boolean }) {
  const won = s.passed === true
  useEffect(() => { if (won) { confetti(); fanfare() } else if (levelUp) fanfare() }, [won, levelUp])
  const now = Date.now()
  const missed = [...s.missed].sort((a, b) => b[1] - a[1]).map(([id]) => s.word(id))
  const p = dayPlan(state, WORDS, now)
  const g = 'group' in kind ? kind.group : 0
  const ended = !s.current
  const ready = kind.type === 'learn' && campStep(state, g).ready
  const summit = won && p.group === null

  const title = summit ? 'You reached the summit' : won ? `Camp ${g} is lit` :
    s.passed === false ? 'Not quite yet' : ready ? `Camp ${g} learned` : !s.answered ? (s.total || kind.type === 'endless' || kind.type === 'pairs' ? 'Session ended' : 'Nothing to practise yet') : ended ? 'Session complete' : 'Good stretch'
  const text = summit ? 'All 1,110 words. Endless practice now keeps them sharp until the exam.' : won ? `${s.right} of ${s.total} on the test.` :
    s.passed === false ? `${s.right} of ${s.total}. You need ${PASS}. The misses are below: read them, then go again.` :
    ready ? 'Now prove it: 30 questions, 26 to pass.' : kind.type === 'learn' && !ended ? 'Your place in this camp is saved.' : ''

  const due = dueIds(state, now).length
  const go: { label: string; run: () => void } =
    s.passed === false || ready ? { label: ready ? 'Take the test' : 'Retake the test', run: () => start({ type: 'test', group: g }) } :
    kind.type === 'endless' || kind.type === 'pairs' ? { label: 'Keep going', run: () => start(kind) } :
    kind.type === 'learn' && !ended ? { label: 'Resume', run: () => start(kind) } :
    due >= 40 || (kind.type === 'review' && due) ? { label: `Review ${due} words`, run: () => start({ type: 'review' }) } :
    p.group && p.done < p.quota ? { label: `On to camp ${p.group}`, run: () => start({ type: campStep(state, p.group!).ready ? 'test' : 'learn', group: p.group! }) } :
    { label: 'Endless practice', run: () => start({ type: 'endless', scope: p.group ? 'known' : 'all' }) }

  return (
    <main className="summary">
      {won && <div className="lantern" aria-hidden="true" />}
      <h1>{title}</h1>
      {text && <p className="lede">{text}</p>}
      {levelUp && <p className="levelup">Level {levelOf(totalXp(state)).lvl} reached</p>}
      {s.answered > 0 && (
        <dl className="tiles">
          <div><dt>XP</dt><dd>{s.xp}</dd></div>
          <div><dt>Correct</dt><dd>{Math.round((s.right / s.answered) * 100)}%</dd></div>
          <div><dt>Best combo</dt><dd>{s.best}</dd></div>
        </dl>
      )}
      <div className="row"><button className="btn primary big" onClick={go.run}>{go.label}</button><button className="btn big" onClick={exit}>Back to the mountain</button></div>
      {missed.length > 0 && (
        <section className="list"><h2>Words you missed</h2>
          {missed.slice(0, 30).map(w => <details key={w.id}><summary><b>{w.w}</b><span>{w.m}</span></summary><Details w={w} /></details>)}
        </section>
      )}
    </main>
  )
}
