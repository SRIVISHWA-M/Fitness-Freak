import React from 'react';
import { resetAllData } from '../utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  handleRecover = () => {
    resetAllData();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="app-shell"
          style={{
            padding: 24,
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 16,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="btn-primary"
            style={{ maxWidth: 240 }}
            onClick={this.handleRecover}
          >
            Reset &amp; Reload App
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

