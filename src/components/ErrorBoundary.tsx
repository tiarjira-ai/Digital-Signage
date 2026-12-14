import React from 'react';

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
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        readable = `${parsed.error} (${parsed.operationType || 'op'} · ${parsed.path || '-'})`;
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCF9F2] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E5DEC9] rounded-xl p-6">
            <h1 className="text-xl font-bold text-[#222822]">Terjadi Kendala Aplikasi</h1>
            <p className="mt-2 text-sm text-[#737B75]">
              Operasi dihentikan untuk melindungi integritas data dan izin akses.
            </p>
            <div className="mt-4 p-3 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] font-mono text-xs text-[#C7473A] break-all">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-medium hover:bg-[#1D4A36] transition-colors"
            >
              Muat Ulang Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
