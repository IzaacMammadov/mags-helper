import { Component, Fragment, type ReactNode } from 'react'
import Notice from './Notice'

/** Stands between a case that cannot be drawn and a blank page. An answer is only saved once what
 * follows from it has been drawn, so going back to what was saved undoes the one that could not be
 * and nothing else. */
export default class Guard extends Component<
  { children: ReactNode },
  { failed: boolean; undone: boolean; turn: number }
> {
  state = { failed: false, undone: false, turn: 0 }
  /** It has gone back to what was saved, and that has not been drawn yet. */
  private back = false

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    if (this.back) return
    this.back = true
    this.setState((s) => ({ failed: false, undone: true, turn: s.turn + 1 }))
  }

  componentDidUpdate(_: unknown, before: { undone: boolean }) {
    if (!this.state.failed) this.back = false
    // Said until something else is pressed.
    if (this.state.undone && !before.undone)
      window.addEventListener('pointerdown', () => this.setState({ undone: false }), { once: true })
  }

  render() {
    if (this.state.failed) return <Notice>This case can no longer be shown. Clear the current case and enter it again.</Notice>
    return (
      <>
        {this.state.undone && <Notice>Your last answer could not be taken, and has been undone.</Notice>}
        <Fragment key={this.state.turn}>{this.props.children}</Fragment>
      </>
    )
  }
}
