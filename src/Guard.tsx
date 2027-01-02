import { Component, type ReactNode } from 'react'
import { saveDoc, useStore } from './store'
import { packDoc } from './pieces'
import { saveFile } from './help'

/** Keeps one broken part from blanking the page. Without `instead`, it offers ways to go on and keep the work. */
export class Guard extends Component<{ children: ReactNode; instead?: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.bad) return this.props.children
    if (this.props.instead !== undefined) return this.props.instead
    const d = useStore.getState().doc, file = () => saveFile('My home.myflat101.json', new Blob([packDoc(d!)], { type: 'application/json' }))
    return <div className="oops" role="alert"><h1>Something went wrong</h1><p>{d ? 'Your home is kept in this browser. Reload to carry on, and save a file first if you want to be sure.' : 'Reload the page to carry on. Your homes are kept in this browser.'}</p><div className="row"><button className="primary big" onClick={async () => { if (d) await saveDoc(d).catch(() => {}); location.reload() }}>Reload</button>{d && <button className="big" onClick={file}>Save a project file</button>}</div></div>
  }
}
