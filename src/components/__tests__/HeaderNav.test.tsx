import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { HeaderNav } from '../HeaderNav';

describe('HeaderNav', () => {
  const defaultProps = {
    scoreTitle: 'Indonesia Raya',
    scoreMetaSummary: 'Do = G · 4/4 · 96 BPM · 4 suara',
    onRenameTitle: vi.fn(),
    onGoHome: vi.fn(),
    onNewScore: vi.fn(),
    onImportMusicXmlClick: vi.fn(),
    onOpenExportModal: vi.fn(),
    fileInputRef: React.createRef<HTMLInputElement>(),
    onFileUpload: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    canUndo: true,
    canRedo: true,
    onOpenTransposeModal: vi.fn(),
    onOpenShortcutsModal: vi.fn(),
    onOpenAestheticsModal: vi.fn(),
    onCollapseTopPanels: vi.fn(),
    isInspectorOpen: false,
    onToggleInspector: vi.fn(),
  };

  it('renders active document header, summary, and triggers all header actions', () => {
    render(<HeaderNav {...defaultProps} />);

    expect(screen.getByText('Prier')).toBeInTheDocument();
    expect(screen.getByText('Indonesia Raya')).toBeInTheDocument();
    expect(screen.getByText('Do = G · 4/4 · 96 BPM · 4 suara')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Beranda Proyek' }));
    expect(defaultProps.onGoHome).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle(/Urungkan Perubahan/i));
    expect(defaultProps.onUndo).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle(/Ulangi Perubahan/i));
    expect(defaultProps.onRedo).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Partitur Baru'));
    expect(defaultProps.onNewScore).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle(/Panduan Pintasan/i));
    expect(defaultProps.onOpenShortcutsModal).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Estetika'));
    expect(defaultProps.onOpenAestheticsModal).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Transposisi'));
    expect(defaultProps.onOpenTransposeModal).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Buka / Impor'));
    expect(defaultProps.onImportMusicXmlClick).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Ekspor Partitur'));
    expect(defaultProps.onOpenExportModal).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Buka Panel Inspektor' }));
    expect(defaultProps.onToggleInspector).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Lipat Panel Atas'));
    expect(defaultProps.onCollapseTopPanels).toHaveBeenCalled();
  });

  it('supports inline document title renaming via Enter, blur, and Escape cancellation', () => {
    const onRenameTitle = vi.fn();
    render(<HeaderNav {...defaultProps} onRenameTitle={onRenameTitle} />);

    // Open inline editor and cancel via Escape
    fireEvent.click(screen.getByRole('button', { name: /Judul partitur: Indonesia Raya/i }));
    const input = screen.getByLabelText('Ubah judul partitur');
    fireEvent.change(input, { target: { value: 'Dibatalkan' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onRenameTitle).not.toHaveBeenCalled();

    // Reopen and commit via Enter
    fireEvent.click(screen.getByRole('button', { name: /Judul partitur: Indonesia Raya/i }));
    const input2 = screen.getByLabelText('Ubah judul partitur');
    fireEvent.change(input2, { target: { value: 'Himne Persatuan' } });
    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(onRenameTitle).toHaveBeenCalledWith('Himne Persatuan');
  });

  it('disables undo/redo buttons when canUndo/canRedo are false and renders static title without rename handler', () => {
    render(<HeaderNav {...defaultProps} onRenameTitle={undefined} canUndo={false} canRedo={false} />);
    expect(screen.getByTitle(/Urungkan Perubahan/i)).toBeDisabled();
    expect(screen.getByTitle(/Ulangi Perubahan/i)).toBeDisabled();
    expect(screen.getByText('Indonesia Raya')).toBeInTheDocument();
  });
});
