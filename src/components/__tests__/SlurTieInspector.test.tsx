import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SlurTieInspector } from '../SlurTieInspector';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';
import { SlurTieArticulation } from '../../types/music';

describe('SlurTieInspector', () => {
  const sampleSlur: SlurTieArticulation = {
    id: 'sl1',
    type: 'slur',
    trackId: 'soprano',
    startMeasureIndex: 0,
    startNoteId: 'n1',
    endMeasureIndex: 0,
    endNoteId: 'n2',
    direction: 'above',
    curvature: 16,
    thickness: 1.8,
    startXOffset: 0,
    startYOffset: 0,
    endXOffset: 0,
    endYOffset: 0,
    controlPointOffset: 0,
  };

  it('creates slur/tie when selectedNote is provided and no slurTie is active', () => {
    const onAdd = vi.fn();
    const note = INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0];
    const { rerender } = render(
      <SlurTieInspector
        score={INDONESIA_RAYA_SCORE}
        selectedSlurTie={null}
        onUpdateSlurTie={vi.fn()}
        onDeleteSlurTie={vi.fn()}
        onAddSlurTieFromSelectedNote={onAdd}
        selectedNote={null}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('+ Buat Busur Legato (Slur)').closest('button')).toBeDisabled();

    rerender(
      <SlurTieInspector
        score={INDONESIA_RAYA_SCORE}
        selectedSlurTie={null}
        onUpdateSlurTie={vi.fn()}
        onDeleteSlurTie={vi.fn()}
        onAddSlurTieFromSelectedNote={onAdd}
        selectedNote={note}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('+ Buat Busur Legato (Slur)'));
    expect(onAdd).toHaveBeenCalledWith('slur');

    fireEvent.click(screen.getByText('+ Buat Pengikat Nada (Tie)'));
    expect(onAdd).toHaveBeenCalledWith('tie');
  });

  it('updates curvature, thickness, direction, skew, offsets, and deletes selected slur/tie', () => {
    const onUpdate = vi.fn();
    const onDelete = vi.fn();

    render(
      <SlurTieInspector
        score={INDONESIA_RAYA_SCORE}
        selectedSlurTie={sampleSlur}
        onUpdateSlurTie={onUpdate}
        onDeleteSlurTie={onDelete}
        onAddSlurTieFromSelectedNote={vi.fn()}
        selectedNote={null}
        onClose={vi.fn()}
      />
    );

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '24' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { curvature: 24 });

    fireEvent.change(sliders[1], { target: { value: '2.4' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { thickness: 2.4 });

    fireEvent.change(sliders[2], { target: { value: '10' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { controlPointOffset: 10 });

    fireEvent.click(screen.getByText('Di Bawah Angka'));
    expect(onUpdate).toHaveBeenCalledWith('sl1', { direction: 'below' });

    fireEvent.click(screen.getByText('Di Atas Angka'));
    expect(onUpdate).toHaveBeenCalledWith('sl1', { direction: 'above' });

    fireEvent.change(screen.getByTitle('Geser Horizontal Titik Awal'), { target: { value: 'abc' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { startXOffset: 0 });
    fireEvent.change(screen.getByTitle('Geser Horizontal Titik Awal'), { target: { value: '4' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { startXOffset: 4 });

    fireEvent.change(screen.getByTitle('Geser Vertikal Titik Awal'), { target: { value: 'abc' } });
    fireEvent.change(screen.getByTitle('Geser Vertikal Titik Awal'), { target: { value: '-2' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { startYOffset: -2 });

    fireEvent.change(screen.getByTitle('Geser Horizontal Titik Akhir'), { target: { value: 'abc' } });
    fireEvent.change(screen.getByTitle('Geser Horizontal Titik Akhir'), { target: { value: '5' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { endXOffset: 5 });

    fireEvent.change(screen.getByTitle('Geser Vertikal Titik Akhir'), { target: { value: 'abc' } });
    fireEvent.change(screen.getByTitle('Geser Vertikal Titik Akhir'), { target: { value: '3' } });
    expect(onUpdate).toHaveBeenCalledWith('sl1', { endYOffset: 3 });

    fireEvent.click(screen.getByText('Hapus Busur'));
    expect(onDelete).toHaveBeenCalledWith('sl1');
  });

  it('renders tie type label and triggers onClose', () => {
    const onClose = vi.fn();
    render(
      <SlurTieInspector
        score={INDONESIA_RAYA_SCORE}
        selectedSlurTie={{ ...sampleSlur, type: 'tie' }}
        onUpdateSlurTie={vi.fn()}
        onDeleteSlurTie={vi.fn()}
        onAddSlurTieFromSelectedNote={vi.fn()}
        selectedNote={null}
        onClose={onClose}
      />
    );
    expect(screen.getByText('Busur Pengikat (Tie)')).toBeInTheDocument();
    const closeBtn = screen.getAllByRole('button').find(b => b.querySelector('svg.lucide-x'))!;
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });
});
