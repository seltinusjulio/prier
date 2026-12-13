import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PanelToggleButton } from '../PanelToggleButton';

describe('PanelToggleButton', () => {
  it('renders labeled expand button with shortcut and handles click', () => {
    const onClick = vi.fn();
    render(
      <PanelToggleButton
        direction="top"
        mode="expand"
        label="Tampilkan Panel Atas"
        shortcut="F"
        title="Tampilkan Panel Atas (F)"
        onClick={onClick}
      />
    );

    expect(screen.getByText('Tampilkan Panel Atas')).toBeInTheDocument();
    expect(screen.getByText('F')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders icon-only collapse variants across all directions', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <PanelToggleButton
        direction="left"
        mode="collapse"
        title="Lipat Bilah"
        onClick={onClick}
      />
    );
    fireEvent.click(screen.getByLabelText('Lipat Bilah'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <PanelToggleButton
        direction="bottom"
        mode="collapse"
        label="Sembunyikan Bawah"
        title="Sembunyikan Bawah"
        onClick={onClick}
      />
    );
    expect(screen.getByText('Sembunyikan Bawah')).toBeInTheDocument();

    rerender(
      <PanelToggleButton
        direction="vertical"
        mode="expand"
        label="Buka Palet"
        title="Buka Palet"
        onClick={onClick}
      />
    );
    expect(screen.getByText('Buka Palet')).toBeInTheDocument();
  });
});
