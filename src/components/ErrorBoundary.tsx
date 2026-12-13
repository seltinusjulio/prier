import React from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
  variant?: 'page' | 'panel';
  panelName?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan tak terduga pada lembar partitur.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Prier ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.variant === 'panel') {
        const label = this.props.panelName || 'Panel';
        return (
          <div
            role="alert"
            className="h-full w-full min-h-[140px] bg-[#FAF9F6] dark:bg-[#1A1A1E] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md flex items-center justify-center p-4 font-sans"
          >
            <div className="max-w-sm w-full space-y-2.5 text-center">
              <div className="mx-auto w-8 h-8 rounded bg-[#FEE2E2] dark:bg-[#3B1518] text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-serif text-sm font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  {label} Mengalami Gangguan
                </h2>
                <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                  Panel lain dan fitur ekspor tetap aktif agar pekerjaan Anda aman.
                </p>
              </div>
              {this.state.errorMessage && (
                <div className="px-2.5 py-1.5 rounded bg-[#FEF2F2] dark:bg-[#2B1416] border border-[#FECACA] dark:border-[#7F1D1D] font-mono text-[10px] text-[#991B1B] dark:text-[#FCA5A5] break-words">
                  {this.state.errorMessage}
                </div>
              )}
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Muat Ulang {label}</span>
              </button>
            </div>
          </div>
        );
      }

      return (
        <div
          role="alert"
          className="min-h-screen w-screen bg-[#E6E3DC] dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center p-6 font-sans"
        >
          <div className="max-w-md w-full bg-[#FAF9F6] dark:bg-[#1A1A1E] border border-[#DCD9D0] dark:border-[#2C2C32] rounded-lg shadow-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded bg-[#FEE2E2] dark:bg-[#3B1518] text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  Lembar Partitur Mengalami Gangguan
                </h1>
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                  Aplikasi menangkap kesalahan tak terduga agar pekerjaan tetap aman. Klik tombol di bawah untuk memulihkan ruang kerja.
                </p>
              </div>
            </div>

            {this.state.errorMessage && (
              <div className="px-3 py-2 rounded bg-[#F5F3EE] dark:bg-[#141418] border border-[#DCD9D0] dark:border-[#2C2C32] font-mono text-[11px] text-[#57534E] dark:text-[#D4D4D8] break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Pulihkan Lembar Kerja</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
