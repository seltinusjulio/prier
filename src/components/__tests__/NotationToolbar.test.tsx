import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NotationToolbar } from '../NotationToolbar';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('NotationToolbar', () => {
  const activeTrack = INDONESIA_RAYA_SCORE.tracks[0];
  const sampleNote = activeTrack.measures[0].notes[0];

  const baseProps = {
    selectedNote: null as any,
    onUpdateSelectedNote: vi.fn(),
    onInsertNote: vi.fn(),
    onAddExtensionDot: vi.fn(),
    onDeleteSelectedNote: vi.fn(),
    onAddMeasure: vi.fn(),
    onOpenLyricModal: vi.fn(),
    onToggleChordPanel: vi.fn(),
    onToggleSlurInspector: vi.fn(),
    isChordPanelOpen: false,
    isSlurInspectorOpen: false,
    keyRoot: 'G',
    activeTrack,
    isCollapsed: false,
    onToggleCollapse: vi.fn(),
    onCopy: vi.fn(),
    onPaste: vi.fn(),
    canCopy: true,
    canPaste: true,
    clipboardInfo: '1 not disalin',
  };

  it('inserts notes when no note is selected and updates when a note is selected', () => {
    const { rerender } = render(<NotationToolbar {...baseProps} />);

    // Insert new note 3
    fireEvent.click(screen.getByText('3'));
    expect(baseProps.onInsertNote).toHaveBeenCalledWith(3, 0, 'natural', 1.0);

    // Change octave, accidental, duration before selecting note
    fireEvent.click(screen.getByTitle('1 Oktaf Atas [↑]'));
    fireEvent.click(screen.getByTitle(/Coret Naik \/ Kres/i));
    fireEvent.click(screen.getByTitle('1/2 Ketuk (1/8) [E]'));

    // Select a note -> clicks update selected note
    rerender(<NotationToolbar {...baseProps} selectedNote={sampleNote} />);
    fireEvent.click(screen.getByText('5'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ numeral: 5 }));

    fireEvent.click(screen.getByTitle('2 Oktaf Atas [↑↑]'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ octave: 2 }));

    fireEvent.click(screen.getByTitle('Oktaf Tengah (Biasa)'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ octave: 0 }));

    fireEvent.click(screen.getByTitle('2 Oktaf Bawah [↓↓]'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ octave: -2 }));

    fireEvent.click(screen.getByTitle('Nada Asli [Alt+0]'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ accidental: 'natural' }));

    fireEvent.click(screen.getByTitle('DIAM (Tanda Istirahat [0])'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ numeral: 0, midiPitch: 0 }));

    fireEvent.click(screen.getByTitle(/Titik Perpanjangan/i));
    expect(baseProps.onAddExtensionDot).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle('1 Oktaf Bawah [↓]'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ octave: -1 }));

    fireEvent.click(screen.getByTitle(/Coret Turun \/ Mol/i));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith(expect.objectContaining({ accidental: 'flat' }));

    fireEvent.click(screen.getByTitle('2 Ketuk (1/2) [H]'));
    expect(baseProps.onUpdateSelectedNote).toHaveBeenCalledWith({ duration: 2.0 });

    fireEvent.click(screen.getByText('Hapus'));
    expect(baseProps.onDeleteSelectedNote).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Salin'));
    expect(baseProps.onCopy).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Tempel'));
    expect(baseProps.onPaste).toHaveBeenCalled();

    fireEvent.click(screen.getByText('+ Birama'));
    expect(baseProps.onAddMeasure).toHaveBeenCalled();
  });

  it('renders collapsed compact bar with various note states and fires compact action buttons', () => {
    const extDotNote = { ...sampleNote, isExtensionDot: true, accidental: 'sharp' as const, octave: 1 };
    const { rerender } = render(
      <NotationToolbar
        {...baseProps}
        isCollapsed={true}
        selectedNote={extDotNote}
        isChordPanelOpen={true}
        isSlurInspectorOpen={true}
      />
    );
    expect(screen.getByText('Buka Palet Sunting')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Salin'));
    fireEvent.click(screen.getByText('Tempel'));
    fireEvent.click(screen.getByText('Akor'));
    fireEvent.click(screen.getByText('Busur'));
    fireEvent.click(screen.getByText('Lirik'));
    fireEvent.click(screen.getByText('Buka Palet Sunting'));
    expect(baseProps.onToggleCollapse).toHaveBeenCalled();

    // Also render collapsed with flat lower octave and no selected note
    rerender(
      <NotationToolbar
        {...baseProps}
        isCollapsed={true}
        selectedNote={{ ...sampleNote, octave: -1, accidental: 'flat' }}
      />
    );
    expect(screen.getByText(/-1 okt/)).toBeInTheDocument();

    rerender(<NotationToolbar {...baseProps} isCollapsed={true} selectedNote={null} clipboardInfo={null} />);
    expect(screen.getByText(/Papan ketik aktif/i)).toBeInTheDocument();
  });

  it('renders contextual PML engraving strip for dynamics, breath marks, barlines/repeats, rehearsal marks, and mid-score time signatures', () => {
    const onUpdateSelectedNote = vi.fn();
    const onUpdateMeasureProperties = vi.fn();

    const { rerender } = render(
      <NotationToolbar
        {...baseProps}
        selectedNote={{ ...sampleNote, dynamic: 'mf', breathMark: false }}
        onUpdateSelectedNote={onUpdateSelectedNote}
        selectedMeasureIndex={0}
        selectedMeasure={activeTrack.measures[0]}
        onUpdateMeasureProperties={onUpdateMeasureProperties}
      />
    );

    expect(screen.getByTestId('pml-engraving-strip')).toBeInTheDocument();

    // Toggle active dynamic off, then click a new dynamic
    fireEvent.click(screen.getByTitle('Dinamika mf'));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ dynamic: undefined });

    fireEvent.click(screen.getByTitle('Dinamika f'));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ dynamic: 'f' });

    // Toggle breath mark on
    fireEvent.click(screen.getByTitle(/koma napas/i));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ breathMark: true });

    // Toggle breath mark off when active
    rerender(
      <NotationToolbar
        {...baseProps}
        selectedNote={{ ...sampleNote, breathMark: true }}
        onUpdateSelectedNote={onUpdateSelectedNote}
        selectedMeasureIndex={0}
        selectedMeasure={{ ...activeTrack.measures[0], rehearsalMark: 'A', timeSignature: { beats: 3, beatType: 4 } }}
        onUpdateMeasureProperties={onUpdateMeasureProperties}
      />
    );
    fireEvent.click(screen.getByTitle(/koma napas/i));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ breathMark: undefined });

    // Barline / repeat buttons
    fireEvent.click(screen.getByTitle(/Tanda Ulang Buka/i));
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { barlineType: 'repeat-left' });

    fireEvent.click(screen.getByTitle(/Tanda Ulang Tutup/i));
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { barlineType: 'repeat-right' });

    // Rehearsal mark input & clearing
    const rehearsalInput = screen.getByLabelText('Tanda Latihan');
    fireEvent.change(rehearsalInput, { target: { value: 'Reff' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { rehearsalMark: 'Reff' });
    fireEvent.change(rehearsalInput, { target: { value: '   ' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { rehearsalMark: undefined });

    // Mid-score time signature selector & reset
    const tsSelect = screen.getByLabelText('Sukat');
    fireEvent.change(tsSelect, { target: { value: '6/8' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { timeSignature: { beats: 6, beatType: 8 } });
    fireEvent.change(tsSelect, { target: { value: '' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { timeSignature: undefined });
  });
});

