import { Measure, ScoreData, VoiceTrack } from '../types/music';

export const MAX_VOICE_TRACKS = 8;

export interface VoicePresetOption {
  idPrefix: string;
  name: string;
  shortName: string;
  clef: 'treble' | 'bass';
}

export const VOICE_TRACK_PRESETS: VoicePresetOption[] = [
  { idPrefix: 'soprano', name: 'Sopran', shortName: 'S', clef: 'treble' },
  { idPrefix: 'mezzo', name: 'Mezzo-Sopran', shortName: 'Ms', clef: 'treble' },
  { idPrefix: 'alto', name: 'Alto', shortName: 'A', clef: 'treble' },
  { idPrefix: 'tenor', name: 'Tenor', shortName: 'T', clef: 'treble' },
  { idPrefix: 'baritone', name: 'Bariton', shortName: 'Br', clef: 'bass' },
  { idPrefix: 'bass', name: 'Bas', shortName: 'B', clef: 'bass' },
];

const TRACK_COLOR_PALETTE = [
  '#1E4E79', // Deep Choral Blue
  '#6D28D9', // Royal Violet
  '#B45309', // Warm Ochre
  '#0F766E', // Deep Teal
  '#BE123C', // Crimson Rose
  '#0369A1', // Cerulean
  '#4D7C0F', // Olive Leaf
  '#7C2D12', // Burnt Sienna
];

/**
 * Computes a dynamic ensemble title and subtitle for the left track sidebar
 * based on the score's actual voice tracks instead of hardcoding "SATB · 4 Partitur".
 */
export function getEnsembleHeaderSummary(tracks: VoiceTrack[]): {
  title: string;
  subtitle: string;
} {
  const count = tracks.length;
  const subtitle = `${count} Jalur Suara`;

  if (count === 0) {
    return { title: 'Jalur Suara', subtitle: '0 Jalur Suara' };
  }

  if (count === 1) {
    return { title: 'Vokal Solo', subtitle };
  }

  const signature = tracks.map((t) => t.shortName.trim().toUpperCase()).join('-');

  if (signature === 'S-A-T-B') {
    return { title: 'Paduan Suara (SATB)', subtitle };
  }
  if (signature === 'S1-S2-A' || signature === 'S-S-A') {
    return { title: 'Koor Wanita / Anak (SSA)', subtitle };
  }
  if (signature === 'S-A-B') {
    return { title: 'Paduan Suara (SAB)', subtitle };
  }
  if (signature === 'T1-T2-B1-B2' || signature === 'T1-T2-BR-B' || signature === 'T-T-B-B') {
    return { title: 'Koor Pria (TTBB)', subtitle };
  }
  if (signature === 'S-A') {
    return { title: 'Duet Vokal (SA)', subtitle };
  }
  if (count === 2) {
    return { title: 'Duet Vokal', subtitle };
  }
  if (count === 3) {
    return { title: 'Trio Vokal', subtitle };
  }

  return { title: 'Ansambel Koor', subtitle };
}

/**
 * Cycles cleanly to the next track ID in the score's actual tracks array
 * (handles Solo, Duet, SSA, SATB, and user-added custom voices).
 */
export function getNextTrackId(tracks: VoiceTrack[], activeTrackId: string): string {
  if (tracks.length === 0) return activeTrackId;
  const idx = tracks.findIndex((t) => t.id === activeTrackId);
  if (idx === -1) return tracks[0].id;
  return tracks[(idx + 1) % tracks.length].id;
}

/**
 * Derives a compact 1–3 character score monogram from a voice track name.
 * Examples: "Sopran 2" -> "S2", "Bariton" -> "Br", "Mezzo-Sopran" -> "MS", "Bas" -> "B".
 */
export function deriveTrackShortName(name: string, fallback = 'V'): string {
  const cleaned = name.trim();
  if (!cleaned) return fallback;

  const lower = cleaned.toLowerCase();
  const trailingNum = cleaned.match(/(\d+)$/)?.[1] || '';

  if (lower.startsWith('mezzo')) return `Ms${trailingNum}`.slice(0, 3);
  if (lower.startsWith('bariton') || lower.startsWith('baritone')) return `Br${trailingNum}`.slice(0, 3);
  if (lower.startsWith('sopran')) return `S${trailingNum}`.slice(0, 3);
  if (lower.startsWith('alto')) return `A${trailingNum}`.slice(0, 3);
  if (lower.startsWith('tenor')) return `T${trailingNum}`.slice(0, 3);
  if (lower.startsWith('bas')) return `B${trailingNum}`.slice(0, 3);

  const words = cleaned.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) {
    const initials = words
      .map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase()))
      .join('');
    return initials.slice(0, 3) || fallback;
  }

  return (cleaned.slice(0, 2).toUpperCase() + trailingNum).slice(0, 3) || fallback;
}

function pickUnusedColor(existingTracks: VoiceTrack[]): string {
  const used = new Set(existingTracks.map((t) => t.color.toLowerCase()));
  for (const color of TRACK_COLOR_PALETTE) {
    if (!used.has(color.toLowerCase())) return color;
  }
  return TRACK_COLOR_PALETTE[existingTracks.length % TRACK_COLOR_PALETTE.length];
}

function buildUniqueTrackNameAndShort(
  existingTracks: VoiceTrack[],
  baseName: string,
  baseShort: string
): { name: string; shortName: string } {
  const existingNames = new Set(existingTracks.map((t) => t.name.trim().toLowerCase()));
  if (!existingNames.has(baseName.trim().toLowerCase())) {
    return { name: baseName.trim(), shortName: baseShort };
  }

  let suffix = 2;
  while (existingNames.has(`${baseName.trim()} ${suffix}`.toLowerCase())) {
    suffix++;
  }
  const nextName = `${baseName.trim()} ${suffix}`;
  return {
    name: nextName,
    shortName: deriveTrackShortName(nextName, `${baseShort}${suffix}`.slice(0, 3)),
  };
}

/**
 * Creates a new VoiceTrack aligned measure-for-measure with the existing score
 * (preserving measure count, barlines, rehearsal marks, and mid-score time signatures).
 */
export function createNewVoiceTrack(
  score: ScoreData,
  preset?: Partial<VoicePresetOption>
): VoiceTrack {
  const existingTracks = score.tracks;
  const fallbackIndex = existingTracks.length + 1;
  const rawName = preset?.name?.trim() || `Suara ${fallbackIndex}`;
  const rawShort = preset?.shortName?.trim() || deriveTrackShortName(rawName, `V${fallbackIndex}`);
  const clef: 'treble' | 'bass' = preset?.clef || 'treble';

  const { name, shortName } = buildUniqueTrackNameAndShort(existingTracks, rawName, rawShort);

  const existingIds = new Set(existingTracks.map((t) => t.id));
  const baseId = preset?.idPrefix || `voice`;
  let id = baseId;
  let counter = 2;
  while (existingIds.has(id)) {
    id = `${baseId}_${counter}`;
    counter++;
  }

  const refMeasures = existingTracks[0]?.measures || [];
  const defaultBeats = score.metadata.timeSignature.beats || 4;
  const defaultBeatType = score.metadata.timeSignature.beatType || 4;
  const totalMeasures = Math.max(1, refMeasures.length);

  const measures: Measure[] = Array.from({ length: totalMeasures }, (_, mIdx) => {
    const ref = refMeasures[mIdx];
    const isPickup = Boolean(ref?.isPickup);
    const beats = isPickup && ref?.notes.length
      ? ref.notes.length
      : ref?.timeSignature?.beats || defaultBeats;
    const beatType = ref?.timeSignature?.beatType || defaultBeatType;
    const beatDuration = 4 / beatType;

    const notes = Array.from({ length: beats }, (__, bIdx) => ({
      id: `${id}_m${isPickup ? 0 : mIdx + 1}_b${bIdx + 1}_${Date.now().toString(36)}`,
      numeral: 0 as const,
      octave: 0,
      accidental: 'natural' as const,
      duration: beatDuration,
      offset: Number((bIdx * beatDuration).toFixed(4)),
      midiPitch: 0,
    }));

    return {
      id: `${id}_m${isPickup ? 0 : mIdx + 1}`,
      measureNumber: isPickup ? 0 : (ref?.measureNumber ?? mIdx + 1),
      barlineType: ref?.barlineType ?? (mIdx === totalMeasures - 1 ? 'final' : 'single'),
      ...(isPickup ? { isPickup: true } : {}),
      ...(ref?.rehearsalMark ? { rehearsalMark: ref.rehearsalMark } : {}),
      ...(ref?.timeSignature ? { timeSignature: { ...ref.timeSignature } } : {}),
      notes,
    };
  });

  return {
    id,
    name,
    shortName,
    clef,
    color: pickUnusedColor(existingTracks),
    volume: 0.85,
    muted: false,
    solo: false,
    measures,
  };
}
