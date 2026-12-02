import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'read'} on ${parsed.path})` : ''}`;
        }
      } catch {
        // Not JSON
      }
      return (
        <div className="min-h-screen bg-[#08080A] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#111115] border border-white/10 rounded-xl p-8">
            <h1 className="text-xl font-bold text-white mb-2">XTRIO MOVIES encountered an error</h1>
            <p className="text-sm text-zinc-400 mb-6 break-words">{readable}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-medium rounded-lg transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
