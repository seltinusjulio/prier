import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RightInspectorPanel } from '../RightInspectorPanel';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('RightInspectorPanel', () => {
  const baseProps = {
    isOpen: true,
    activeTab: 'properties' as const,
    onChangeTab: vi.fn(),
    onClose: vi.fn(),
    score: INDONESIA_RAYA_SCORE,
    activeTrackName: 'Sopran',
    selectedNote: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0],
    selectedMeasureIndex: 0,
    selectedMeasure: INDONESIA_RAYA_SCORE.tracks[0].measures[0],
    totalMeasures: INDONESIA_RAYA_SCORE.tracks[0].measures.length,
    onUpdateSelectedNote: vi.fn(),
    onDeleteSelectedNote: vi.fn(),
    onUpdateMeasureProperties: vi.fn(),
    onDeleteMeasure: vi.fn(),
    onUpdateMetadata: vi.fn(),
    selectedChord: null,
    onUpdateChord: vi.fn(),
    onDeleteChord: vi.fn(),
    onAddChord: vi.fn(),
    onApplyProgression: vi.fn(),
    selectedSlurTie: null,
    onUpdateSlurTie: vi.fn(),
    onDeleteSlurTie: vi.fn(),
    onAddSlurTieFromSelectedNote: vi.fn(),
  };

  it('returns null when closed', () => {
    const { container } = render(<RightInspectorPanel {...baseProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('edits note dynamics, breath mark, note deletion, and measure properties on Properti tab', () => {
    const onUpdateSelectedNote = vi.fn();
    const onDeleteSelectedNote = vi.fn();
    const onUpdateMeasureProperties = vi.fn();
    const onDeleteMeasure = vi.fn();
    const onClose = vi.fn();

    render(
      <RightInspectorPanel
        {...baseProps}
        onUpdateSelectedNote={onUpdateSelectedNote}
        onDeleteSelectedNote={onDeleteSelectedNote}
        onUpdateMeasureProperties={onUpdateMeasureProperties}
        onDeleteMeasure={onDeleteMeasure}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByTitle('Dinamika mf'));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ dynamic: 'mf' });

    fireEvent.click(screen.getByTitle(/koma napas/i));
    expect(onUpdateSelectedNote).toHaveBeenCalledWith({ breathMark: true });

    fireEvent.click(screen.getByRole('button', { name: /Hapus Not Terpilih/i }));
    expect(onDeleteSelectedNote).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle('Garis Birama Ganda'));
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { barlineType: 'double' });

    fireEvent.change(screen.getByLabelText(/Tanda Latihan/i), { target: { value: 'Reff' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { rehearsalMark: 'Reff' });

    fireEvent.change(screen.getByLabelText(/Perubahan Sukat/i), { target: { value: '3/4' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, {
      timeSignature: { beats: 3, beatType: 4 },
    });

    fireEvent.change(screen.getByLabelText(/Perubahan Sukat/i), { target: { value: '' } });
    expect(onUpdateMeasureProperties).toHaveBeenCalledWith(0, { timeSignature: undefined });

    fireEvent.click(screen.getByRole('button', { name: /Hapus Birama 1/i }));
    expect(onDeleteMeasure).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByLabelText('Tutup panel inspektor'));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders empty hints when no note or measure is selected and disables delete on single-measure score', () => {
    render(
      <RightInspectorPanel
        {...baseProps}
        selectedNote={null}
        selectedMeasureIndex={null}
        selectedMeasure={null}
        totalMeasures={1}
      />
    );

    expect(screen.getByText(/Klik salah satu not di partitur/i)).toBeInTheDocument();
    expect(screen.getByText(/Klik nomor birama atau salah satu not/i)).toBeInTheDocument();
  });

  it('switches tabs and renders embedded Chords, Slurs, and Info metadata editor', () => {
    const onChangeTab = vi.fn();
    const onUpdateMetadata = vi.fn();

    const { rerender } = render(
      <RightInspectorPanel
        {...baseProps}
        activeTab="chords"
        onChangeTab={onChangeTab}
        onUpdateMetadata={onUpdateMetadata}
      />
    );

    expect(screen.getByText(/Panel Akor & Harmoni Paduan Suara/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Busur/i }));
    expect(onChangeTab).toHaveBeenCalledWith('slurs');

    rerender(
      <RightInspectorPanel
        {...baseProps}
        activeTab="slurs"
        onChangeTab={onChangeTab}
        onUpdateMetadata={onUpdateMetadata}
      />
    );
    expect(screen.getByText(/Penyunting Lanjutan Busur & Legato/i)).toBeInTheDocument();

    rerender(
      <RightInspectorPanel
        {...baseProps}
        activeTab="info"
        onChangeTab={onChangeTab}
        onUpdateMetadata={onUpdateMetadata}
      />
    );

    fireEvent.change(screen.getByLabelText('Judul Karya'), { target: { value: 'Tanah Airku' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ title: 'Tanah Airku' });

    fireEvent.change(screen.getByLabelText(/Subjudul/i), { target: { value: 'Lagu Nasional' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ subtitle: 'Lagu Nasional' });

    fireEvent.change(screen.getByLabelText(/Komposer/i), { target: { value: 'Ibu Sud' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ composer: 'Ibu Sud' });

    fireEvent.change(screen.getByLabelText(/Arranger/i), { target: { value: 'Arr. SATB' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ arranger: 'Arr. SATB' });

    fireEvent.change(screen.getByLabelText(/Penulis Syair/i), { target: { value: 'Ibu Sud' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ lyricist: 'Ibu Sud' });

    fireEvent.change(screen.getByLabelText(/Keterangan Tempo/i), { target: { value: 'Andante' } });
    expect(onUpdateMetadata).toHaveBeenCalledWith({ tempoMarking: 'Andante' });
  });
});
