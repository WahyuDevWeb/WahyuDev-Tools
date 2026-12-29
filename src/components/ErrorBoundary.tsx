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
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada tampilan.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] flex items-center justify-center p-6">
          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] max-w-md w-full p-8 text-center space-y-4">
            <p className="font-mono text-xs font-semibold text-[#D61F26] dark:text-[#F87171]">Pemberitahuan</p>
            <h1 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">Terjadi Kendala Tampilan</h1>
            <p className="text-sm text-[#52504A] dark:text-[#8B95A7] font-medium break-words">{this.state.message}</p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="manga-btn-crimson px-5 py-2.5 text-sm cursor-pointer w-full sm:w-auto"
              >
                Muat Ulang Halaman
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if ('serviceWorker' in navigator) {
                      const regs = await navigator.serviceWorker.getRegistrations();
                      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
                    }
                    if ('caches' in window) {
                      const keys = await window.caches.keys();
                      await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
                    }
                  } catch {
                    // Ignore cleanup errors
                  }
                  window.location.reload();
                }}
                className="manga-btn-paper px-5 py-2.5 text-sm cursor-pointer w-full sm:w-auto"
              >
                Bersihkan Cache
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
