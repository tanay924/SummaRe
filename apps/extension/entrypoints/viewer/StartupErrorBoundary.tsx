import { Component, type ErrorInfo, type ReactNode } from 'react';

type StartupErrorBoundaryProps = {
  children: ReactNode;
};

type StartupErrorBoundaryState = {
  error: Error | null;
};

export class StartupErrorBoundary extends Component<
  StartupErrorBoundaryProps,
  StartupErrorBoundaryState
> {
  override state: StartupErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): StartupErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Research Skimmer failed to start.', error, errorInfo);
  }

  override render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <main className="startup-error" role="alert">
        <div className="startup-error__panel">
          <p className="eyebrow">VIEWER STARTUP ERROR</p>
          <h1>Research Skimmer couldn't start</h1>
          <p>
            Reload the unpacked extension on <strong>chrome://extensions</strong>, then reopen this
            paper. Rebuilding the extension can change its bundled file names, so Chrome must reload
            it before the new build can run.
          </p>
          <details>
            <summary>Technical details</summary>
            <code>{this.state.error.message || this.state.error.name}</code>
          </details>
          <button type="button" onClick={() => window.location.reload()}>
            Try this page again
          </button>
        </div>
      </main>
    );
  }
}
