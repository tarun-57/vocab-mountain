import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/index.css'
import '@fontsource-variable/figtree/index.css'
import './styles.css'
import { App } from './App'
import { startCloud } from './cloud'

class Guard extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false }
  static getDerivedStateFromError() { return { err: true } }
  render() {
    return this.state.err
      ? <main className="crash"><h1>Something slipped</h1><p>Your progress is saved on this device.</p><button className="btn primary" onClick={() => location.reload()}>Reload</button></main>
      : this.props.children
  }
}

createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
void startCloud()
void navigator.storage?.persist?.()
