import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

function BoomComponent({ shouldThrow, message }: { shouldThrow: boolean; message?: string }) {
  if (shouldThrow) {
    throw new Error(message ?? 'Simulasi error partitur');
  }
  return <div>Lembar Kerja Normal</div>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children normally when no error occurs', () => {
    render(
      <ErrorBoundary>
        <BoomComponent shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Lembar Kerja Normal')).toBeInTheDocument();
  });

  it('catches runtime errors, displays fallback UI, and recovers when clicking reset', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReset = vi.fn();

    let throwFlag = true;
    function ToggleBoom() {
      return <BoomComponent shouldThrow={throwFlag} message="Kesalahan render SVG" />;
    }

    render(
      <ErrorBoundary onReset={onReset}>
        <ToggleBoom />
      </ErrorBoundary>
    );

    expect(screen.getByText('Lembar Partitur Mengalami Gangguan')).toBeInTheDocument();
    expect(screen.getByText('Kesalahan render SVG')).toBeInTheDocument();
    expect(consoleSpy).toHaveBeenCalled();

    // Stop throwing and click recovery button
    throwFlag = false;
    fireEvent.click(screen.getByRole('button', { name: /Pulihkan Lembar Kerja/i }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Lembar Kerja Normal')).toBeInTheDocument();
  });

  it('falls back to default error message when thrown error has empty message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BoomComponent shouldThrow={true} message="" />
      </ErrorBoundary>
    );

    expect(
      screen.getByText('Terjadi kesalahan tak terduga pada lembar partitur.')
    ).toBeInTheDocument();
  });

  it('renders isolated panel fallback UI and recovers cleanly on reset', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReset = vi.fn();

    let throwFlag = true;
    function PanelBoom() {
      return <BoomComponent shouldThrow={throwFlag} message="Kesalahan Piano Roll" />;
    }

    render(
      <ErrorBoundary variant="panel" panelName="Piano Roll" onReset={onReset}>
        <PanelBoom />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Piano Roll Mengalami Gangguan')).toBeInTheDocument();
    expect(screen.getByText('Kesalahan Piano Roll')).toBeInTheDocument();

    throwFlag = false;
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang Piano Roll/i }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Lembar Kerja Normal')).toBeInTheDocument();
  });

  it('uses default panel label when panelName is omitted in panel variant', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary variant="panel">
        <BoomComponent shouldThrow={true} message="Gagal memuat" />
      </ErrorBoundary>
    );

    expect(screen.getByText('Panel Mengalami Gangguan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Muat Ulang Panel/i })).toBeInTheDocument();
  });
});
