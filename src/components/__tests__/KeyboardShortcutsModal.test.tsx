import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KeyboardShortcutsModal } from '../KeyboardShortcutsModal';

describe('KeyboardShortcutsModal', () => {
  it('renders nothing when closed and displays shortcut categories when open', () => {
    const onClose = vi.fn();
    const { container, rerender } = render(<KeyboardShortcutsModal isOpen={false} onClose={onClose} />);
    expect(container.firstChild).toBeNull();

    rerender(<KeyboardShortcutsModal isOpen={true} onClose={onClose} />);
    expect(screen.getByText('Panduan Pintasan Papan Ketik (Keyboard Shortcuts)')).toBeInTheDocument();
    expect(screen.getByText('Pemasukan Not Angka')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Mengerti, Tutup'));
    expect(onClose).toHaveBeenCalled();
  });
});
