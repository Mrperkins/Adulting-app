import { Component, type ReactNode } from 'react';

/** Shows a readable message instead of a blank screen if rendering fails. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[app] render failed', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="center"><div className="inner">
        <h1 style={{ fontSize: 24 }}>Something broke on this screen</h1>
        <p className="meta" style={{ marginTop: 10, wordBreak: 'break-word' }}>{this.state.error.message}</p>
        <button className="btn primary" style={{ marginTop: 16 }} onClick={() => this.setState({ error: null })}>Try again</button>
      </div></div>
    );
  }
}
