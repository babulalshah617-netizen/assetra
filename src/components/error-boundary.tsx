import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AvronBrand } from '@/components/brand';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AVRON 360 rendering error:', error, info.componentStack);
  }

  private reset = () => { this.setState({ error: null }); };

  render() {
    if (!this.state.error) return this.props.children;
    return <div className="standalone-message" role="alert">
      <AvronBrand />
      <h1>Something went wrong.</h1>
      <p>The screen could not be rendered. This has been logged for review — no sensitive details are shown here.</p>
      <button className="button button-primary" onClick={this.reset}>Try again</button>
      <button className="text-button" onClick={() => window.location.reload()}>Reload application</button>
    </div>;
  }
}
