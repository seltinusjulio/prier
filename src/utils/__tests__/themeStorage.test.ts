import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  THEME_STORAGE_KEY,
  loadSavedTheme,
  saveTheme,
  applyThemeToDocument,
} from '../themeStorage';

describe('themeStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to light when no theme is stored', () => {
    expect(loadSavedTheme()).toBe('light');
  });

  it('returns stored dark or light theme when valid', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(loadSavedTheme()).toBe('dark');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    expect(loadSavedTheme()).toBe('light');
  });

  it('falls back to light when stored value is invalid', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(loadSavedTheme()).toBe('light');
  });

  it('falls back gracefully when localStorage.getItem throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    expect(loadSavedTheme()).toBe('light');
  });

  it('persists theme to localStorage via saveTheme', () => {
    saveTheme('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    saveTheme('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('swallows errors when localStorage.setItem throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    expect(() => saveTheme('dark')).not.toThrow();
  });

  it('applies and removes .dark class and colorScheme on documentElement', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    applyThemeToDocument('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });
});
