import type { Start } from '../App'
import { WORDS, saveFailed, useStore } from '../store'
import { EVEREST, altitude, dayPlan, groupsOf, known, levelOf, quests, streakOf, totalXp } from '../engine/plan'
import type { State } from '../engine/types'
import { cloudReady, status } from '../cloud'
import { Bar, Icon } from '../ui'

const GROUPS = groupsOf(WORDS)
// The route: switchbacks that narrow towards the peak.
const POINTS = GROUPS.map((_, i) => {
  const t = i / (GROUPS.length - 1)
  const row = i / 5
  const k = Math.floor(row) % 2 ? 1 - (row % 1) : row % 1
  const half = 150 * (1 - t) ** 0.8 + 6
  return { x: 200 + (k * 2 - 0.8) * half * 0.86, y: 398 - t * 334 }
})

export function Mountain({ st, onPick }: { st: State; onPick: (g: number) => void }) {
  const next = GROUPS.find(g => !st.cleared[g])
  const reached = next ? GROUPS.indexOf(next) : GROUPS.length - 1
  const line = (a: typeof POINTS) => a.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
  return (
    <svg className="mountain" viewBox="0 0 400 430" role="group" aria-label={`Mountain route, ${Object.keys(st.cleared).length} of 37 camps cleared`}>
      <circle cx="322" cy="66" r="21" fill="#ffd9a0" />
      {[[40, 60], [92, 118], [68, 26], [262, 24], [362, 140], [28, 172], [374, 26], [130, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.1 : 1.7} fill="#fff3e2" opacity=".7" />)}
      <path d="M-10 430 70 236l38 52 60-92 92 120 62-86 88 200z" fill="#2c2050" />
      <path d="M-14 430 128 170l30 24 42-154 34 104 30 18L414 430z" fill="#432f7e" />
      <path d="M200 40 128 170 -14 430h180l-22-118 40-88-14-70z" fill="#50399a" />
      <path d="m200 40 21 64-15-9-9 17-10-14-10 11z" fill="#fff3e2" />
      <path d={line(POINTS)} className="route" />
      <path d={line(POINTS.slice(0, reached + 1))} className="route lit" />
      {GROUPS.map((g, i) => {
        const p = POINTS[i], cls = st.cleared[g] ? 'lit' : g === next ? 'now' : 'dark'
        const open = cls !== 'dark'
        return (
          <g key={g} className={`camp ${cls}`} transform={`translate(${p.x} ${p.y})`} onClick={open ? () => onPick(g) : undefined}>
            <title>{`Camp ${g}: ${st.cleared[g] ? 'cleared' : open ? 'current' : 'locked'}`}</title>
            {open && <circle r="13" fill="transparent" />}
            {cls === 'now' && <circle className="pulse" r="9" />}
            <circle className="dot" r={cls === 'now' ? 7 : cls === 'lit' ? 5 : 3} />
          </g>
        )
      })}
    </svg>
  )
}

/** The best next step for a camp: finish learning it, or take its test. */
export const campStep = (st: State, g: number) => {
  const ws = WORDS.filter(w => w.g === g)
  const have = ws.filter(w => known(st, w.id)).length
  const begun = ws.some(w => st.cards[w.id])
  return { have, begun, ready: have === ws.length }
}

export function Home({ start }: { start: Start }) {
  const st = useStore()
  const now = Date.now()
  const p = dayPlan(st, WORDS, now)
  const lv = levelOf(totalXp(st))
  const sk = streakOf(st, now)
  const alt = altitude(st, WORDS, now)
  const c = p.group ? campStep(st, p.group) : null
  const quotaDone = p.done >= p.quota

  const review = { label: `Review ${p.due} word${p.due === 1 ? '' : 's'}`, go: () => start({ type: 'review' }) }
  const camp = p.group && c ? {
    label: c.ready ? `Take the camp ${p.group} test` : `${c.begun ? 'Continue' : 'Learn'} camp ${p.group}`,
    go: () => start({ type: c.ready ? 'test' : 'learn', group: p.group! }),
  } : null
  const endless = { label: 'Endless practice', go: () => start({ type: 'endless', scope: p.group ? 'known' : 'all' }) }
  const anyKnown = Object.values(st.cards).some(k => k.st === 3)
  const pairs = { label: 'GRE questions', go: () => start({ type: 'pairs' }) }

  let title: string, text: string, main: typeof review, side: (typeof review)[]
  if (p.due && (p.reviewFirst || !camp || quotaDone)) {
    title = p.reviewFirst ? 'Old words first' : 'Keep them fresh'
    text = camp && !quotaDone ? 'These are close to slipping. Clear them, then start new words.' : 'These are close to slipping. This is where memory is made.'
    main = review
    side = camp ? [camp, endless] : [endless]
  } else if (!camp) {
    title = p.examIn > 0 ? `${p.examIn} days to the exam` : 'You are at the summit'
    text = 'Endless practice covers all 1,110 words, weakest first, until you stop.'
    main = endless
    side = []
  } else if (quotaDone) {
    title = 'Today’s climb is done'
    text = 'Sleep is what locks these in. If you still have energy, keep going.'
    main = endless
    side = [camp]
  } else {
    title = `Camp ${p.group}`
    text = c!.ready ? 'All 30 words learned. Get 26 right to clear it.' : c!.begun ? `${c!.have} of 30 words learned.` : `30 new words${p.due ? `, with ${p.due} older ones mixed in` : ''}.`
    main = camp
    side = [...(p.due ? [review] : []), ...(anyKnown ? [endless] : [])]
  }

  if (anyKnown) side = [...side, pairs]

  return (
    <div className="home">
      <header className="strip">
        <div className={`streak ${sk.pending ? 'pending' : ''}`} title={sk.pending ? '30 answers today keeps your streak' : 'Streak safe for today'}>
          <Icon name="flame" /><b>{sk.streak}</b> day{sk.streak === 1 ? '' : 's'}
          {sk.freezes > 0 && <span className="freeze"><Icon name="snow" />{sk.freezes}</span>}
        </div>
        <div className="level"><span>Level {lv.lvl}</span><Bar v={lv.into / lv.need} label="Progress to next level" /></div>
      </header>
      <section className="peak">
        <div className="alt"><b>{alt.toLocaleString('en-US')} m</b><span>of {EVEREST.toLocaleString('en-US')} m, {Object.keys(st.cleared).length}/37 camps</span></div>
        <Mountain st={st} onPick={g => { location.hash = 'words'; sessionStorage.setItem('camp', String(g)) }} />
      </section>
      <div className="side">
        {saveFailed && <p className="warn">This browser is blocking storage, so progress will not be saved.</p>}
        {cloudReady && !status.user && <p className="local">Progress is saved in this browser only. <a href="#settings">Sign in to sync</a></p>}
        <section className="next">
          <h1>{title}</h1>
          <p>{text}</p>
          <button className="btn primary big" onClick={main.go}>{main.label}</button>
          {side.length > 0 && <div className="row">{side.map(s => <button key={s.label} className="btn" onClick={s.go}>{s.label}</button>)}</div>}
        </section>
        <section className="quests">
          <h2>Today</h2>
          {quests(st, WORDS, now).map(q => (
            <div key={q.label} className={q.have >= q.need ? 'quest done' : 'quest'}>
              <span>{q.label}</span><em>{q.have >= q.need ? <Icon name="check" /> : `${q.have}/${q.need}`}</em>
              <Bar v={q.have / q.need} label={q.label} />
            </div>
          ))}
          {p.group && <p className="note">{p.behind > 0 ? `${p.behind} camp${p.behind > 1 ? 's' : ''} behind pace. Today’s goal already accounts for it.` : p.daysLeft > 0 ? `On pace, ${p.daysLeft} days to the summit.` : 'Past your target date. Move it in Settings for a gentler pace.'}</p>}
        </section>
      </div>
    </div>
  )
}
