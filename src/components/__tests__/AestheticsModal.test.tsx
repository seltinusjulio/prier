import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AestheticsModal } from '../AestheticsModal';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('AestheticsModal', () => {
  it('switches presets, customizes paper tones, metrics, smart layout, resets, and saves', () => {
    const onClose = vi.fn();
    const onApply = vi.fn();

    const { container, rerender } = render(
      <AestheticsModal
        isOpen={false}
        onClose={onClose}
        metadata={INDONESIA_RAYA_SCORE.metadata}
        onApplyAesthetics={onApply}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <AestheticsModal
        isOpen={true}
        onClose={onClose}
        metadata={INDONESIA_RAYA_SCORE.metadata}
        onApplyAesthetics={onApply}
      />
    );

    // Select vintage choral preset
    fireEvent.click(screen.getByText('Cetak Koor Klasik Indonesia'));
    // Select stage-dark paper tone
    fireEvent.click(screen.getByText(/Gelap Panggung/i));

    // Baseline SVG preview measurements before fine-tuning
    const beamBefore = screen.getByTestId('preview-beam-soprano');
    const upperDotBefore = Number(screen.getByTestId('preview-upper-dot').getAttribute('cy'));
    const lowerDotBefore = Number(screen.getByTestId('preview-lower-dot').getAttribute('cy'));
    const altoYBefore = Number(screen.getByTestId('preview-alto-label').getAttribute('y'));
    const bar1Before = Number(screen.getByTestId('preview-barline-1').getAttribute('x1'));
    const barFinalBefore = Number(screen.getByTestId('preview-barline-final').getAttribute('x1'));
    expect(beamBefore.getAttribute('stroke-width')).toBe('1.8');

    // 1. Beam weight -> Tegas (2.2px)
    fireEvent.click(screen.getByText('Tegas (2.2px)'));
    expect(screen.getByTestId('preview-beam-soprano').getAttribute('stroke-width')).toBe('2.2');
    expect(screen.getByText('Garis 2.2px')).toBeTruthy();

    // 2. Numeral size -> Jelas (20px)
    fireEvent.click(screen.getByText('Jelas (20px)'));
    expect(screen.getByText('Angka 20px')).toBeTruthy();
    const previewSvg = screen.getByTestId('aesthetics-live-preview-svg');
    expect(previewSvg.querySelector('text[font-size="20"]')).not.toBeNull();

    // 3. Octave dot distance -> Longgar (moves upper dot higher, lower dot lower)
    fireEvent.click(screen.getByText('Longgar'));
    const upperDotAfter = Number(screen.getByTestId('preview-upper-dot').getAttribute('cy'));
    const lowerDotAfter = Number(screen.getByTestId('preview-lower-dot').getAttribute('cy'));
    expect(upperDotAfter).toBeLessThan(upperDotBefore);
    expect(lowerDotAfter).toBeGreaterThan(lowerDotBefore);

    // 4. SATB track density -> Lega (84px) shifts Alto track down by +12px (72 -> 84)
    fireEvent.click(screen.getByText('Lega (84px)'));
    const altoYAfter = Number(screen.getByTestId('preview-alto-label').getAttribute('y'));
    expect(altoYAfter - altoYBefore).toBe(12);
    expect(screen.getByText('Jalur 84px')).toBeTruthy();

    // 5. Smart Layout mode (Lega -> wider span, Seimbang -> tighter span) & toggle (Nonaktif -> uniform bar widths)
    fireEvent.click(screen.getByText('Lega'));
    const barFinalSpacious = Number(screen.getByTestId('preview-barline-final').getAttribute('x1'));
    expect(barFinalSpacious).toBeGreaterThan(barFinalBefore);
    expect(screen.getByText('Tata Letak Lega')).toBeTruthy();

    fireEvent.click(screen.getByText('Seimbang'));
    const barFinalBalanced = Number(screen.getByTestId('preview-barline-final').getAttribute('x1'));
    expect(barFinalBalanced).toBeLessThan(barFinalBefore);
    expect(screen.getByText('Tata Letak Seimbang')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Aktifkan Smart Layout'));
    const bar1Uniform = Number(screen.getByTestId('preview-barline-1').getAttribute('x1'));
    expect(bar1Uniform).not.toBeCloseTo(bar1Before, 1);
    expect(screen.getByText('Tata Letak Nonaktif (Seragam)')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Aktifkan Smart Layout'));
    expect(screen.getByText('Tata Letak Seimbang')).toBeTruthy();

    // Reset to preset defaults
    fireEvent.click(screen.getByText('Kembalikan ke Nilai Standar Prasetel'));
    expect(screen.getByTestId('preview-beam-soprano').getAttribute('stroke-width')).toBe('1.8');
    expect(Number(screen.getByTestId('preview-alto-label').getAttribute('y'))).toBe(altoYBefore);

    // Save
    fireEvent.click(screen.getByText('Terapkan Estetika Partitur'));
    expect(onApply).toHaveBeenCalledWith(
      'vintage-choral',
      expect.objectContaining({
        paperTone: 'warm-choral',
        beamWeight: 'standard',
        smartLayoutEnabled: true,
        smartLayoutMode: 'automatic',
      })
    );
    expect(onClose).toHaveBeenCalled();
  });
});
