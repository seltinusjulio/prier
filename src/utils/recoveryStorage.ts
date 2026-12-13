import { ScoreData } from '../types/music';
import { validateAndSanitizeScore } from './scoreValidator';

export const AUTOSAVE_STORAGE_KEY = 'harmoninot_autosave_draft_v1';
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface RecoveryDraft {
  savedAt: string;
  score: ScoreData;
}

/**
 * Safely persists the latest score draft to localStorage for crash/session recovery.
 * Never throws (handles QuotaExceededError, SecurityError, or disabled storage).
 */
export function saveRecoveryDraft(score: ScoreData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const payload: RecoveryDraft = {
      savedAt: new Date().toISOString(),
      score,
    };
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely loads and validates a previously auto-saved score draft.
 * Automatically clears corrupted or schema-invalid drafts so they never cause crash loops.
 */
export function loadRecoveryDraft(): RecoveryDraft | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      clearRecoveryDraft();
      return null;
    }

    const validated = validateAndSanitizeScore(parsed.score);
    if (!validated) {
      clearRecoveryDraft();
      return null;
    }

    const savedAt =
      typeof parsed.savedAt === 'string' && parsed.savedAt.trim().length > 0
        ? parsed.savedAt
        : new Date().toISOString();

    return { savedAt, score: validated };
  } catch {
    clearRecoveryDraft();
    return null;
  }
}

/**
 * Safely removes the stored recovery draft from localStorage.
 */
export function clearRecoveryDraft(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Guards against oversized files before FileReader reads them into memory.
 */
export function validateImportFileSize(
  fileSizeBytes: number,
  maxBytes = MAX_IMPORT_FILE_BYTES
): string | null {
  if (fileSizeBytes > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return `Ukuran berkas melebihi batas maksimum ${maxMb} MB. Pilih berkas partitur yang lebih ringkas.`;
  }
  return null;
}
