import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  AUTOSAVE_STORAGE_KEY,
  MAX_IMPORT_FILE_BYTES,
  saveRecoveryDraft,
  loadRecoveryDraft,
  clearRecoveryDraft,
  validateImportFileSize,
} from '../recoveryStorage';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';

describe('recoveryStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('saves and loads a valid recovery draft round-trip', () => {
    const saved = saveRecoveryDraft(INDONESIA_RAYA_SCORE);
    expect(saved).toBe(true);

    const loaded = loadRecoveryDraft();
    expect(loaded).not.toBeNull();
    expect(loaded?.score.metadata.title).toBe(INDONESIA_RAYA_SCORE.metadata.title);
    expect(loaded?.score.tracks.length).toBe(INDONESIA_RAYA_SCORE.tracks.length);
    expect(typeof loaded?.savedAt).toBe('string');
    expect(loaded?.savedAt.length).toBeGreaterThan(0);
  });

  it('returns null when no recovery draft exists', () => {
    expect(loadRecoveryDraft()).toBeNull();
  });

  it('clears and returns null when stored JSON is malformed', () => {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, '{broken-json');
    expect(loadRecoveryDraft()).toBeNull();
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('clears and returns null when stored JSON is not an object', () => {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, 'null');
    expect(loadRecoveryDraft()).toBeNull();
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('clears and returns null when stored score fails schema validation', () => {
    window.localStorage.setItem(
      AUTOSAVE_STORAGE_KEY,
      JSON.stringify({ savedAt: '2026-01-01T00:00:00.000Z', score: { metadata: {}, tracks: [] } })
    );
    expect(loadRecoveryDraft()).toBeNull();
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('falls back to a fresh ISO timestamp if savedAt is missing or empty', () => {
    window.localStorage.setItem(
      AUTOSAVE_STORAGE_KEY,
      JSON.stringify({ savedAt: '   ', score: INDONESIA_RAYA_SCORE })
    );
    const loaded = loadRecoveryDraft();
    expect(loaded).not.toBeNull();
    expect(loaded?.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('clears a saved draft cleanly', () => {
    saveRecoveryDraft(INDONESIA_RAYA_SCORE);
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).not.toBeNull();

    clearRecoveryDraft();
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('handles localStorage exceptions gracefully without throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(saveRecoveryDraft(INDONESIA_RAYA_SCORE)).toBe(false);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(loadRecoveryDraft()).toBeNull();

    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(() => clearRecoveryDraft()).not.toThrow();
  });

  it('validates import file size against maximum allowed bytes', () => {
    expect(validateImportFileSize(1024)).toBeNull();
    expect(validateImportFileSize(MAX_IMPORT_FILE_BYTES)).toBeNull();

    const error = validateImportFileSize(MAX_IMPORT_FILE_BYTES + 1);
    expect(error).toContain('Ukuran berkas melebihi batas maksimum 5 MB');

    const customError = validateImportFileSize(2 * 1024 * 1024, 1 * 1024 * 1024);
    expect(customError).toContain('1 MB');
  });
});
