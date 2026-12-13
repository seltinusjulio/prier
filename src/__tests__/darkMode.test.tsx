import { describe, it, expect, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import App from '../App';
import { THEME_STORAGE_KEY } from '../utils/themeStorage';

describe('Dark Mode (Option 1: Dark UI Chrome + Light Sheet Paper)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
  });

  it('toggles dark mode from HeaderNav, persists to localStorage, and restores on remount', () => {
    const { unmount } = render(<App />);

    const toDarkBtn = screen.getByRole('button', { name: 'Aktifkan Mode Gelap' });
    expect(toDarkBtn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(toDarkBtn);

    const toLightBtn = screen.getByRole('button', { name: 'Aktifkan Mode Terang' });
    expect(toLightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    unmount();

    // Remount and confirm persisted dark theme is restored automatically
    render(<App />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const restoredBtn = screen.getByRole('button', { name: 'Aktifkan Mode Terang' });
    expect(restoredBtn).toHaveAttribute('aria-pressed', 'true');

    // Toggle back to light mode
    fireEvent.click(restoredBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('keeps sheet music paper light in EngravingCanvas even while Dark Mode is active', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const { container } = render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Enter editor from Onboarding Hub
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Indonesia Raya' }));

    // The rendered engraving paper container retains its light print-accurate paper fill
    const paperEl = container.querySelector('.paper-sheet-shadow');
    expect(paperEl).not.toBeNull();
    // Classic ivory / white / paper tone inline background should stay light (not dark hex)
    const inlineBg = (paperEl as HTMLElement)?.style.backgroundColor || '';
    expect(inlineBg).not.toContain('18, 18, 20');
  });

  it('allows toggling dark mode from the collapsed top strip when header is collapsed', () => {
    render(<App />);

    // Enter editor from Onboarding Hub
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Indonesia Raya' }));

    // Collapse top header
    const collapseHeaderBtn = screen.getByRole('button', { name: 'Lipat Panel Atas' });
    fireEvent.click(collapseHeaderBtn);

    const stripToggleBtn = screen.getByRole('button', { name: 'Aktifkan Mode Gelap' });
    expect(stripToggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(stripToggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: 'Aktifkan Mode Terang' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
