import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExportModal } from '../ExportModal';
import { INDONESIA_RAYA_SCORE, MALAM_KUDUS_SCORE } from '../../utils/sampleScores';

describe('ExportModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns null when closed and exports direct vector PDF, MusicXML, SVG, print, and .prier when open', () => {
    const onClose = vi.fn();
    const { container, rerender } = render(
      <ExportModal isOpen={false} onClose={onClose} score={INDONESIA_RAYA_SCORE} svgElement={null} />
    );
    expect(container.firstChild).toBeNull();

    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.innerHTML = '<rect width="10" height="10" />';

    rerender(<ExportModal isOpen={true} onClose={onClose} score={INDONESIA_RAYA_SCORE} svgElement={svgEl} />);

    // Direct vector PDF controls & download
    expect(screen.getByTestId('pdf-page-estimate')).toHaveTextContent(/halaman · A4/i);
    fireEvent.click(screen.getByRole('button', { name: 'F4 / Folio' }));
    expect(screen.getByTestId('pdf-page-estimate')).toHaveTextContent(/halaman · F4/i);

    fireEvent.click(screen.getByRole('button', { name: 'Warna Arsip' }));
    expect(screen.getByRole('button', { name: 'Warna Arsip' })).toHaveAttribute('aria-pressed', 'true');

    const pageNumCheckbox = screen.getByRole('checkbox');
    expect(pageNumCheckbox).toBeChecked();
    fireEvent.click(pageNumCheckbox);
    expect(pageNumCheckbox).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /Unduh PDF \(\.pdf\)/i }));
    expect(screen.getByText(/PDF vektor \(F4, \d+ halaman\) berhasil diunduh!/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('MusicXML 3.1 (.musicxml)'));
    expect(screen.getByText('MusicXML berhasil diunduh!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Proyek Vokal OpenUTAU (.ustx)'));
    expect(screen.getByText('Proyek vokal OpenUTAU (.ustx) berhasil diunduh!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Skor DiffSinger ONNX (.ds)'));
    expect(screen.getByText('Skor vokal DiffSinger (.ds) berhasil diunduh!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Grafik Vektor SVG (.svg)'));
    expect(screen.getByText('Vektor SVG berhasil diunduh!')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Cetak Langsung (Dialog Browser)'));
    expect(window.print).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Simpan Cadangan Proyek (.prier)'));
    expect(screen.getByText('Proyek .prier berhasil diunduh!')).toBeInTheDocument();

    vi.advanceTimersByTime(3100);
    fireEvent.click(screen.getByText('Tutup'));
    expect(onClose).toHaveBeenCalled();
  });

  it('allows switching between A4, F4/Folio, Letter and white/archival modes cleanly', () => {
    render(
      <ExportModal isOpen={true} onClose={vi.fn()} score={MALAM_KUDUS_SCORE} svgElement={null} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Letter' }));
    expect(screen.getByTestId('pdf-page-estimate')).toHaveTextContent(/Letter/i);
    fireEvent.click(screen.getByRole('button', { name: 'A4' }));
    expect(screen.getByTestId('pdf-page-estimate')).toHaveTextContent(/A4/i);

    fireEvent.click(screen.getByRole('button', { name: 'Warna Arsip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Putih Bersih' }));
    expect(screen.getByRole('button', { name: 'Putih Bersih' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows inline feedback when SVG export is clicked without svgElement and injects xmlns if missing', () => {
    const { rerender } = render(
      <ExportModal isOpen={true} onClose={vi.fn()} score={INDONESIA_RAYA_SCORE} svgElement={null} />
    );

    fireEvent.click(screen.getByText('Grafik Vektor SVG (.svg)'));
    expect(screen.getByText('Elemen grafik partitur belum siap.')).toBeInTheDocument();

    // SVG element created with createElement lacks xmlns until serialized/injected
    const fakeSvg = document.createElement('svg') as unknown as SVGSVGElement;
    fakeSvg.innerHTML = '<circle cx="5" cy="5" r="2" />';
    rerender(<ExportModal isOpen={true} onClose={vi.fn()} score={INDONESIA_RAYA_SCORE} svgElement={fakeSvg} />);
    fireEvent.click(screen.getByText('Grafik Vektor SVG (.svg)'));
    expect(screen.getByText('Vektor SVG berhasil diunduh!')).toBeInTheDocument();
  });

  it('uses getSvgElement callback when provided', () => {
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.innerHTML = '<rect width="8" height="8" />';
    render(
      <ExportModal
        isOpen={true}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        getSvgElement={() => svgEl}
      />
    );
    fireEvent.click(screen.getByText('Grafik Vektor SVG (.svg)'));
    expect(screen.getByText('Vektor SVG berhasil diunduh!')).toBeInTheDocument();
  });

  it('handles Tauri native saveTextFile and saveBinaryFile saved, cancelled, and error states gracefully', async () => {
    vi.useRealTimers();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const fileBridge = await import('../../utils/fileBridge');

    render(
      <ExportModal isOpen={true} onClose={vi.fn()} score={INDONESIA_RAYA_SCORE} svgElement={null} />
    );

    const saveSpy = vi.spyOn(fileBridge, 'saveTextFile');
    const saveBinarySpy = vi.spyOn(fileBridge, 'saveBinaryFile');

    // 1. Saved text
    saveSpy.mockResolvedValueOnce('saved');
    fireEvent.click(screen.getByText('MusicXML 3.1 (.musicxml)'));
    expect(await screen.findByText('MusicXML berhasil diunduh!')).toBeInTheDocument();

    // 2. Cancelled text (no error toast)
    saveSpy.mockResolvedValueOnce('cancelled');
    fireEvent.click(screen.getByText('Proyek Vokal OpenUTAU (.ustx)'));
    expect(saveSpy).toHaveBeenCalledTimes(2);

    // 3. Disk write error text
    saveSpy.mockRejectedValueOnce(new Error('EACCES'));
    fireEvent.click(screen.getByText('Skor DiffSinger ONNX (.ds)'));
    expect(await screen.findByText('Gagal menyimpan berkas ke komputer.')).toBeInTheDocument();

    // 4. Saved binary PDF
    saveBinarySpy.mockResolvedValueOnce('saved');
    fireEvent.click(screen.getByRole('button', { name: /Unduh PDF \(\.pdf\)/i }));
    expect(await screen.findByText(/PDF vektor \(A4, \d+ halaman\) berhasil diunduh!/i)).toBeInTheDocument();

    // 5. Cancelled binary PDF
    saveBinarySpy.mockResolvedValueOnce('cancelled');
    fireEvent.click(screen.getByRole('button', { name: /Unduh PDF \(\.pdf\)/i }));
    expect(saveBinarySpy).toHaveBeenCalledTimes(2);

    // 6. Disk write error binary PDF
    saveBinarySpy.mockRejectedValueOnce(new Error('ENOSPC'));
    fireEvent.click(screen.getByRole('button', { name: /Unduh PDF \(\.pdf\)/i }));
    expect(await screen.findByText('Gagal menyimpan berkas PDF ke komputer.')).toBeInTheDocument();
  });

  it('displays schema version metadata and foreign-field preservation notice when saving a newer-schema file', () => {
    render(
      <ExportModal
        isOpen={true}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        svgElement={null}
        compatibility={{
          sourceSchemaVersion: 3,
          sourceAppVersion: '2.4.0',
          openedFromNewerSchema: true,
          openedWithChecksumWarning: false,
          createdAt: '2026-06-01T00:00:00.000Z',
          migrationHistory: [],
          unknownFieldPaths: ['futureHeader', 'extensions.synthEngine'],
          preservedFields: {
            envelopeUnknown: { futureHeader: true },
            extensions: { synthEngine: { mode: 'neural' } },
            scoreUnknown: {},
            metadataUnknown: {},
            trackUnknownById: {},
            measureUnknownById: {},
            noteUnknownById: {},
          },
        }}
      />
    );

    expect(screen.getByText(/Skema v1 · SHA-256/i)).toBeInTheDocument();
    expect(screen.getByText(/2 properti versi lebih baru ikut dipertahankan/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Simpan Cadangan Proyek (.prier)'));
    expect(screen.getByText('Proyek .prier berhasil diunduh!')).toBeInTheDocument();
  });
});


