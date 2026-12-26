import { useEffect, useState } from 'react'
import type { SessionKind } from './engine/session'
import { useStore } from './store'
import { needsAccount } from './cloud'
import { Icon } from './ui'
import { Welcome } from './screens/Account'
import { Home } from './screens/Home'
import { Setup } from './screens/Setup'
import { Words } from './screens/Words'
import { Progress } from './screens/Progress'
import { Notes } from './screens/Notes'
import { Settings } from './screens/Settings'
import { Play } from './screens/Play'

export type Tab = 'climb' | 'words' | 'notes' | 'progress' | 'settings'
export type Start = (k: SessionKind) => void
const TABS: { id: Tab; label: string }[] = [
  { id: 'climb', label: 'Climb' }, { id: 'words', label: 'Words' }, { id: 'notes', label: 'Notes' },
  { id: 'progress', label: 'Progress' }, { id: 'settings', label: 'Settings' },
]
const fromHash = () => TABS.find(t => '#' + t.id === location.hash)?.id ?? 'climb'

export function App() {
  const st = useStore()
  const [tab, setTab] = useState<Tab>(fromHash)
  const [play, setPlay] = useState<{ kind: SessionKind; n: number } | null>(null)
  useEffect(() => {
    const f = () => { setTab(fromHash()); setPlay(null) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const start: Start = kind => { setPlay(p => ({ kind, n: (p?.n ?? 0) + 1 })); scrollTo(0, 0) }

  if (needsAccount()) return <Welcome />
  if (!st.cfg) return <Setup />
  if (play) return <Play key={play.n} kind={play.kind} start={start} exit={() => setPlay(null)} />
  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        {TABS.map(t => (
          <a key={t.id} href={'#' + t.id} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.id} />{t.label}
          </a>
        ))}
      </nav>
      <main className="page">
        {tab === 'climb' && <Home start={start} />}
        {tab === 'words' && <Words start={start} />}
        {tab === 'notes' && <Notes />}
        {tab === 'progress' && <Progress start={start} />}
        {tab === 'settings' && <Settings />}
      </main>
    </div>
  )
}
