import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Campus map error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[100dvh] w-full items-center justify-center bg-slate-100 p-6 text-center dark:bg-slate-950">
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Usha Martin Campus 3D
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              The 3D view encountered an unexpected graphics interruption. Tap below to reload cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
            >
              Reload Campus Map
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
