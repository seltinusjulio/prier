import { Measure, NoteItem, PitchClass, ScoreData, VoiceTrack } from '../types/music';
import { notAngkaToMidi } from './musicTheory';
import { validateAndSanitizeScore } from './scoreValidator';

export const PROJECT_HISTORY_STORAGE_KEY = 'harmoninot_project_history_v1';
export const MAX_HISTORY_PROJECTS = 24;

export type ProjectSource = 'created' | 'imported' | 'sample' | 'duplicated';
export type EnsembleTemplateId = 'satb' | 'sab' | 'ssa' | 'ttbb' | 'duet-sa' | 'solo';
export type ProjectFilterMode = 'all' | 'pinned';

export interface NewProjectOptions {
  title: string;
  composer?: string;
  arranger?: string;
  template: EnsembleTemplateId;
  keyRoot: PitchClass;
  keyMode: 'major' | 'minor';
  timeSignature: {
    beats: number;
    beatType: number;
  };
  bpm: number;
  measureCount: number;
  pickupBeats?: number;
}

export interface ProjectHistoryItem {
  id: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  source: ProjectSource;
  score: ScoreData;
}

export interface EnsembleTemplateInfo {
  id: EnsembleTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  voiceCount: number;
}

export const ENSEMBLE_TEMPLATES: EnsembleTemplateInfo[] = [
  {
    id: 'satb',
    label: 'Paduan Suara SATB',
    shortLabel: 'SATB',
    description: 'Sopran, Alto, Tenor, Bas',
    voiceCount: 4,
  },
  {
    id: 'sab',
    label: 'Paduan Suara SAB',
    shortLabel: 'SAB',
    description: 'Sopran, Alto, Bas',
    voiceCount: 3,
  },
  {
    id: 'ssa',
    label: 'Koor Wanita / Anak SSA',
    shortLabel: 'SSA',
    description: 'Sopran 1, Sopran 2, Alto',
    voiceCount: 3,
  },
  {
    id: 'ttbb',
    label: 'Koor Pria TTBB',
    shortLabel: 'TTBB',
    description: 'Tenor 1, Tenor 2, Bariton, Bas',
    voiceCount: 4,
  },
  {
    id: 'duet-sa',
    label: 'Duet Vokal SA',
    shortLabel: 'SA',
    description: 'Sopran & Alto',
    voiceCount: 2,
  },
  {
    id: 'solo',
    label: 'Vokal Solo',
    shortLabel: 'Solo',
    description: 'Satu jalur melodi utama',
    voiceCount: 1,
  },
];

interface VoiceTrackBlueprint {
  id: string;
  name: string;
  shortName: string;
  clef: 'treble' | 'bass';
  color: string;
  volume: number;
  starterNumeral: 1 | 3 | 5 | 6;
  starterOctave: number;
}

const TEMPLATE_TRACKS: Record<EnsembleTemplateId, VoiceTrackBlueprint[]> = {
  satb: [
    { id: 'soprano', name: 'Sopran', shortName: 'S', clef: 'treble', color: '#1E4E79', volume: 0.92, starterNumeral: 1, starterOctave: 0 },
    { id: 'alto', name: 'Alto', shortName: 'A', clef: 'treble', color: '#6D28D9', volume: 0.84, starterNumeral: 5, starterOctave: -1 },
    { id: 'tenor', name: 'Tenor', shortName: 'T', clef: 'treble', color: '#B45309', volume: 0.84, starterNumeral: 3, starterOctave: -1 },
    { id: 'bass', name: 'Bas', shortName: 'B', clef: 'bass', color: '#0F766E', volume: 0.9, starterNumeral: 1, starterOctave: -1 },
  ],
  sab: [
    { id: 'soprano', name: 'Sopran', shortName: 'S', clef: 'treble', color: '#1E4E79', volume: 0.92, starterNumeral: 1, starterOctave: 0 },
    { id: 'alto', name: 'Alto', shortName: 'A', clef: 'treble', color: '#6D28D9', volume: 0.85, starterNumeral: 3, starterOctave: 0 },
    { id: 'bass', name: 'Bas', shortName: 'B', clef: 'bass', color: '#0F766E', volume: 0.9, starterNumeral: 1, starterOctave: -1 },
  ],
  ssa: [
    { id: 'soprano1', name: 'Sopran 1', shortName: 'S1', clef: 'treble', color: '#1E4E79', volume: 0.92, starterNumeral: 1, starterOctave: 0 },
    { id: 'soprano2', name: 'Sopran 2', shortName: 'S2', clef: 'treble', color: '#2563EB', volume: 0.86, starterNumeral: 3, starterOctave: 0 },
    { id: 'alto', name: 'Alto', shortName: 'A', clef: 'treble', color: '#6D28D9', volume: 0.84, starterNumeral: 5, starterOctave: -1 },
  ],
  ttbb: [
    { id: 'tenor1', name: 'Tenor 1', shortName: 'T1', clef: 'treble', color: '#B45309', volume: 0.92, starterNumeral: 5, starterOctave: -1 },
    { id: 'tenor2', name: 'Tenor 2', shortName: 'T2', clef: 'treble', color: '#D97706', volume: 0.86, starterNumeral: 3, starterOctave: -1 },
    { id: 'baritone', name: 'Bariton', shortName: 'Br', clef: 'bass', color: '#0369A1', volume: 0.86, starterNumeral: 1, starterOctave: -1 },
    { id: 'bass', name: 'Bas', shortName: 'B', clef: 'bass', color: '#0F766E', volume: 0.9, starterNumeral: 1, starterOctave: -2 },
  ],
  'duet-sa': [
    { id: 'soprano', name: 'Sopran', shortName: 'S', clef: 'treble', color: '#1E4E79', volume: 0.92, starterNumeral: 1, starterOctave: 0 },
    { id: 'alto', name: 'Alto', shortName: 'A', clef: 'treble', color: '#6D28D9', volume: 0.86, starterNumeral: 5, starterOctave: -1 },
  ],
  solo: [
    { id: 'soprano', name: 'Vokal Utama', shortName: 'V', clef: 'treble', color: '#1E4E79', volume: 0.92, starterNumeral: 1, starterOctave: 0 },
  ],
};

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function deepCloneScore(score: ScoreData): ScoreData {
  return JSON.parse(JSON.stringify(score)) as ScoreData;
}

function buildTemplateMeasures(
  blueprint: VoiceTrackBlueprint,
  measureCount: number,
  beats: number,
  beatType: number,
  keyRoot: PitchClass,
  keyMode: 'major' | 'minor',
  pickupBeats = 0
): Measure[] {
  const beatDuration = 4 / beatType;
  const measures: Measure[] = [];
  const safePickupBeats = clampInt(pickupBeats, 0, Math.max(0, beats - 1), 0);

  const starterNumeral: 1 | 3 | 5 | 6 =
    keyMode === 'minor' && blueprint.starterNumeral === 1
      ? 6
      : blueprint.starterNumeral;
  const starterOctave =
    keyMode === 'minor' && blueprint.starterNumeral === 1
      ? blueprint.starterOctave - 1
      : blueprint.starterOctave;

  if (safePickupBeats > 0) {
    const pickupNotes: NoteItem[] = [];
    for (let bIdx = 0; bIdx < safePickupBeats; bIdx++) {
      const offset = Number((bIdx * beatDuration).toFixed(4));
      if (bIdx === 0) {
        pickupNotes.push({
          id: `${blueprint.id}_m0_b${bIdx + 1}`,
          numeral: starterNumeral,
          octave: starterOctave,
          accidental: 'natural',
          duration: beatDuration,
          offset,
          midiPitch: notAngkaToMidi(starterNumeral, starterOctave, 'natural', keyRoot),
        });
      } else {
        pickupNotes.push({
          id: `${blueprint.id}_m0_b${bIdx + 1}`,
          numeral: 0,
          octave: 0,
          accidental: 'natural',
          duration: beatDuration,
          offset,
          midiPitch: 0,
        });
      }
    }
    measures.push({
      id: `${blueprint.id}_m0`,
      measureNumber: 0,
      isPickup: true,
      barlineType: 'single',
      notes: pickupNotes,
    });
  }

  for (let mIdx = 0; mIdx < measureCount; mIdx++) {
    const notes: NoteItem[] = [];
    for (let bIdx = 0; bIdx < beats; bIdx++) {
      const offset = Number((bIdx * beatDuration).toFixed(4));
      const isStarterBeat = safePickupBeats === 0 && mIdx === 0 && bIdx === 0;
      if (isStarterBeat) {
        notes.push({
          id: `${blueprint.id}_m${mIdx + 1}_b${bIdx + 1}`,
          numeral: starterNumeral,
          octave: starterOctave,
          accidental: 'natural',
          duration: beatDuration,
          offset,
          midiPitch: notAngkaToMidi(starterNumeral, starterOctave, 'natural', keyRoot),
        });
      } else {
        notes.push({
          id: `${blueprint.id}_m${mIdx + 1}_b${bIdx + 1}`,
          numeral: 0,
          octave: 0,
          accidental: 'natural',
          duration: beatDuration,
          offset,
          midiPitch: 0,
        });
      }
    }

    measures.push({
      id: `${blueprint.id}_m${mIdx + 1}`,
      measureNumber: mIdx + 1,
      barlineType: mIdx === measureCount - 1 ? 'final' : 'single',
      notes,
    });
  }

  return measures;
}

export function createScoreFromTemplate(options: NewProjectOptions): ScoreData {
  const title = options.title.trim() || 'Komposisi Baru';
  const composer = options.composer?.trim() || '';
  const arranger = options.arranger?.trim() || '';
  const beats = clampInt(options.timeSignature.beats, 1, 12, 4);
  const beatType = [2, 4, 8, 16].includes(options.timeSignature.beatType)
    ? options.timeSignature.beatType
    : 4;
  const bpm = clampInt(options.bpm, 40, 240, 96);
  const measureCount = clampInt(options.measureCount, 1, 32, 8);
  const pickupBeats = clampInt(options.pickupBeats ?? 0, 0, Math.max(0, beats - 1), 0);
  const blueprints = TEMPLATE_TRACKS[options.template] || TEMPLATE_TRACKS.satb;
  const templateInfo = ENSEMBLE_TEMPLATES.find((t) => t.id === options.template) || ENSEMBLE_TEMPLATES[0];

  const tracks: VoiceTrack[] = blueprints.map((bp) => ({
    id: bp.id,
    name: bp.name,
    shortName: bp.shortName,
    clef: bp.clef,
    color: bp.color,
    volume: bp.volume,
    muted: false,
    solo: false,
    measures: buildTemplateMeasures(
      bp,
      measureCount,
      beats,
      beatType,
      options.keyRoot,
      options.keyMode,
      pickupBeats
    ),
  }));

  return {
    metadata: {
      title,
      subtitle: templateInfo.label,
      composer,
      arranger,
      lyricist: '',
      keyRoot: options.keyRoot,
      keyMode: options.keyMode,
      timeSignature: { beats, beatType },
      bpm,
      tempoMarking: 'Moderato',
      typographyPreset: 'classic-serif',
      fontSize: 16,
      lineSpacing: 1.25,
    },
    tracks,
    chords: [],
    slurTies: [],
  };
}

export function sortProjectHistory(items: ProjectHistoryItem[]): ProjectHistoryItem[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    const timeA = Date.parse(a.updatedAt) || 0;
    const timeB = Date.parse(b.updatedAt) || 0;
    return timeB - timeA;
  });
}

function trimToMaxProjects(items: ProjectHistoryItem[], maxCount = MAX_HISTORY_PROJECTS): ProjectHistoryItem[] {
  const sorted = sortProjectHistory(items);
  if (sorted.length <= maxCount) return sorted;

  const pinned = sorted.filter((item) => item.pinned);
  const unpinned = sorted.filter((item) => !item.pinned);

  if (pinned.length >= maxCount) {
    return pinned.slice(0, maxCount);
  }
  return [...pinned, ...unpinned.slice(0, maxCount - pinned.length)];
}

export function loadProjectHistory(): ProjectHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(PROJECT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const validItems: ProjectHistoryItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const sanitizedScore = validateAndSanitizeScore(obj.score);
      if (!sanitizedScore) continue;

      const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createProjectId();
      const nowIso = new Date().toISOString();
      const createdAt = typeof obj.createdAt === 'string' && !Number.isNaN(Date.parse(obj.createdAt))
        ? obj.createdAt
        : nowIso;
      const updatedAt = typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
        ? obj.updatedAt
        : createdAt;
      const source: ProjectSource =
        obj.source === 'created' ||
        obj.source === 'imported' ||
        obj.source === 'sample' ||
        obj.source === 'duplicated'
          ? obj.source
          : 'created';

      validItems.push({
        id,
        pinned: Boolean(obj.pinned),
        createdAt,
        updatedAt,
        source,
        score: sanitizedScore,
      });
    }

    return sortProjectHistory(validItems);
  } catch {
    return [];
  }
}

export function saveProjectHistory(items: ProjectHistoryItem[]): boolean {
  let candidate = trimToMaxProjects(items, MAX_HISTORY_PROJECTS);

  while (candidate.length >= 0) {
    try {
      window.localStorage.setItem(PROJECT_HISTORY_STORAGE_KEY, JSON.stringify(candidate));
      return true;
    } catch {
      if (candidate.length === 0) return false;
      // Drop the oldest unpinned item first, otherwise drop the last item
      const lastUnpinnedIdx = (() => {
        for (let i = candidate.length - 1; i >= 0; i--) {
          if (!candidate[i].pinned) return i;
        }
        return -1;
      })();
      if (lastUnpinnedIdx >= 0) {
        candidate = [...candidate.slice(0, lastUnpinnedIdx), ...candidate.slice(lastUnpinnedIdx + 1)];
      } else {
        candidate = candidate.slice(0, candidate.length - 1);
      }
    }
  }

  return false;
}

export interface UpsertProjectParams {
  id?: string | null;
  score: ScoreData;
  source?: ProjectSource;
  pinned?: boolean;
  nowIso?: string;
}

export function upsertProjectInHistory(
  items: ProjectHistoryItem[],
  params: UpsertProjectParams
): { items: ProjectHistoryItem[]; item: ProjectHistoryItem } {
  const timestamp = params.nowIso ?? new Date().toISOString();
  const existing = params.id ? items.find((entry) => entry.id === params.id) : undefined;
  const clonedScore = deepCloneScore(params.score);

  const nextItem: ProjectHistoryItem = existing
    ? {
        ...existing,
        updatedAt: timestamp,
        pinned: params.pinned ?? existing.pinned,
        score: clonedScore,
      }
    : {
        id: params.id || createProjectId(),
        pinned: params.pinned ?? false,
        createdAt: timestamp,
        updatedAt: timestamp,
        source: params.source ?? 'created',
        score: clonedScore,
      };

  const withoutExisting = existing
    ? items.filter((entry) => entry.id !== existing.id)
    : items;

  const nextItems = trimToMaxProjects([nextItem, ...withoutExisting], MAX_HISTORY_PROJECTS);
  saveProjectHistory(nextItems);

  return { items: nextItems, item: nextItem };
}

export function togglePinProjectInHistory(
  items: ProjectHistoryItem[],
  id: string
): ProjectHistoryItem[] {
  const nextItems = sortProjectHistory(
    items.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item))
  );
  saveProjectHistory(nextItems);
  return nextItems;
}

export function duplicateProjectInHistory(
  items: ProjectHistoryItem[],
  id: string,
  nowIso?: string
): { items: ProjectHistoryItem[]; duplicated: ProjectHistoryItem | null } {
  const target = items.find((item) => item.id === id);
  if (!target) {
    return { items, duplicated: null };
  }

  const timestamp = nowIso ?? new Date().toISOString();
  const cloned = deepCloneScore(target.score);
  const baseTitle = cloned.metadata.title.trim() || 'Komposisi Baru';
  cloned.metadata.title = baseTitle.endsWith('(Salinan)')
    ? baseTitle
    : `${baseTitle} (Salinan)`;

  const duplicated: ProjectHistoryItem = {
    id: createProjectId(),
    pinned: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    source: 'duplicated',
    score: cloned,
  };

  const nextItems = trimToMaxProjects([duplicated, ...items], MAX_HISTORY_PROJECTS);
  saveProjectHistory(nextItems);
  return { items: nextItems, duplicated };
}

export function deleteProjectFromHistory(
  items: ProjectHistoryItem[],
  id: string
): ProjectHistoryItem[] {
  const nextItems = sortProjectHistory(items.filter((item) => item.id !== id));
  saveProjectHistory(nextItems);
  return nextItems;
}

export function filterProjectHistory(
  items: ProjectHistoryItem[],
  query: string,
  filter: ProjectFilterMode
): ProjectHistoryItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  return sortProjectHistory(items).filter((item) => {
    if (filter === 'pinned' && !item.pinned) {
      return false;
    }
    if (!normalizedQuery) return true;

    const { title, composer, arranger, subtitle, keyRoot } = item.score.metadata;
    const haystack = [title, composer, arranger, subtitle, `do=${keyRoot}`, `do = ${keyRoot}`, keyRoot]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function formatRelativeProjectTime(isoDate: string, nowMs = Date.now()): string {
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return 'Baru saja';

  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return 'Baru saja';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;

  const d = new Date(parsed);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
