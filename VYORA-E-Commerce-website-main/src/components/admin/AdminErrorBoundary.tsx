import React from 'react';

type State = { failed: boolean };

export class AdminErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('VYORA admin panel render error', error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="grid min-h-[60vh] place-items-center bg-[#F6F1EC] px-6 py-16 text-[#32101E]">
          <section className="max-w-lg rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-[.22em] text-[#742D49]">VYORA Admin</p>
            <h1 className="mt-3 font-serif text-2xl font-semibold">The workspace hit a display error</h1>
            <p className="mt-3 text-sm text-neutral-600">Your account and store data are still protected. Reload the workspace to try again.</p>
            <button onClick={() => this.setState({ failed: false })} className="mt-6 rounded-xl bg-[#5B112B] px-5 py-3 text-sm font-semibold text-white">Try again</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
