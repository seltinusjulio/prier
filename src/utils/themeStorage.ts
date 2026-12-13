export type UiTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'harmoninot_ui_theme_v1';

export function loadSavedTheme(): UiTheme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }
  } catch {
    // Ignore storage access failures in restricted environments
  }
  return 'light';
}

export function saveTheme(theme: UiTheme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or privacy-mode failures
  }
}

export function applyThemeToDocument(theme: UiTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}
