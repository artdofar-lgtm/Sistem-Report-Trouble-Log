import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  parsedDetail: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      parsedDetail: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedDetail: string | null = null;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        parsedDetail = `Operasi: ${parsed.operationType} · Path: ${parsed.path || '-'} · Pesan: ${parsed.error}`;
      }
    } catch {
      parsedDetail = null;
    }

    return {
      hasError: true,
      errorMessage: parsedDetail ? 'Terjadi kendala izin akses atau sinkronisasi database.' : error.message,
      parsedDetail,
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-2 flex-1">
                <h1 className="text-base font-semibold text-slate-900">
                  Terjadi Kesalahan Aplikasi
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {this.state.errorMessage || 'Sistem mengalami gangguan saat memuat data.'}
                </p>
                {this.state.parsedDetail && (
                  <p className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded p-3 break-words">
                    {this.state.parsedDetail}
                  </p>
                )}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Muat Ulang Halaman
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
