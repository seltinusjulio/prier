import { ScoreData, VocalLanguage } from '../types/music';
import { extractTrackPhonemeTimeline } from './phonemeEngine';

const TICKS_PER_QUARTER = 480;

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToDiffSingerNoteName(midi: number): string {
  const clamped = Math.max(21, Math.min(108, Math.round(midi)));
  const octave = Math.floor(clamped / 12) - 1;
  const pitch = MIDI_NOTE_NAMES[clamped % 12];
  return `${pitch}${octave}`;
}

function escapeYamlString(value: string): string {
  const safe = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
  return `"${safe}"`;
}

function getDefaultPhonemizerForLanguage(language: VocalLanguage): string {
  if (language === 'en') return 'OpenUtau.Core.DiffSinger.DiffSingerEnglishPhonemizer';
  if (language === 'la') return 'OpenUtau.Core.DiffSinger.DiffSingerItalianPhonemizer';
  return 'OpenUtau.Core.DiffSinger.DiffSingerPhonemizer';
}

function getDefaultSingerName(trackId: string, trackName: string): string {
  const map: Record<string, string> = {
    soprano: 'DiffSinger_Soprano',
    alto: 'DiffSinger_Alto',
    tenor: 'DiffSinger_Tenor',
    bass: 'DiffSinger_Bass',
  };
  return map[trackId] || `DiffSinger_${trackName.replace(/\s+/g, '_')}`;
}

/**
 * Exports a 4-voice SATB Prier score to OpenUTAU native `.ustx` (YAML 1.2) format.
 * Uses 480 ticks per quarter note, preserves tempo, time signature, MIDI tone,
 * syllabified lyrics, and melisma continuation markers ("-").
 */
export function exportToOpenUtauUstx(
  score: ScoreData,
  languageOverride?: VocalLanguage
): string {
  const language: VocalLanguage = languageOverride || score.metadata.vocalConfig?.language || 'id';
  const bpm = score.metadata.bpm || 96;
  const beatsPerMeasure = score.metadata.timeSignature?.beats || 4;
  const beatType = score.metadata.timeSignature?.beatType || 4;
  const phonemizer = getDefaultPhonemizerForLanguage(language);
  const trackSettings = score.metadata.vocalConfig?.trackSettings || {};

  const lines: string[] = [
    `name: ${escapeYamlString(score.metadata.title || 'Prier Choir')}`,
    `comment: ${escapeYamlString(`Exported from Prier (${language.toUpperCase()})`)}`,
    'output_dir: Vocal',
    'cache_dir: UCache',
    'ustx_version: "0.6"',
    `resolution: ${TICKS_PER_QUARTER}`,
    `bpm: ${bpm}`,
    `beat_per_bar: ${beatsPerMeasure}`,
    `beat_unit: ${beatType}`,
    'time_signatures:',
    '  - bar_position: 0',
    `    beat_per_bar: ${beatsPerMeasure}`,
    `    beat_unit: ${beatType}`,
    'tempos:',
    '  - position: 0',
    `    bpm: ${bpm}`,
    'tracks:',
  ];

  score.tracks.forEach((track) => {
    const customVoicebank = trackSettings[track.id]?.voicebankName?.trim();
    const singer = customVoicebank || getDefaultSingerName(track.id, track.name);
    const volumeDb = track.volume <= 0.001 ? -24 : Math.round((20 * Math.log10(track.volume)) * 10) / 10;

    lines.push(`  - track_name: ${escapeYamlString(track.name)}`);
    lines.push(`    singer: ${escapeYamlString(singer)}`);
    lines.push(`    phonemizer: ${escapeYamlString(phonemizer)}`);
    lines.push('    renderer_settings:');
    lines.push('      renderer: DIFFSINGER');
    lines.push(`    mute: ${track.muted ? 'true' : 'false'}`);
    lines.push(`    solo: ${track.solo ? 'true' : 'false'}`);
    lines.push(`    volume: ${volumeDb}`);
    lines.push('    pan: 0');
  });

  lines.push('voice_parts:');

  score.tracks.forEach((track, trackIdx) => {
    const timeline = extractTrackPhonemeTimeline(track, beatsPerMeasure, language);
    lines.push(`  - name: ${escapeYamlString(`${track.name} Vocal`)}`);
    lines.push(`    track_no: ${trackIdx}`);
    lines.push('    position: 0');

    if (timeline.length === 0) {
      lines.push('    notes: []');
      return;
    }

    lines.push('    notes:');
    timeline.forEach((ev) => {
      const posTicks = Math.max(0, Math.round(ev.globalBeat * TICKS_PER_QUARTER));
      const durTicks = Math.max(60, Math.round(ev.durationBeats * TICKS_PER_QUARTER));
      const lyricText = ev.analysis.isMelisma ? '-' : ev.analysis.cleanText;

      lines.push(`      - position: ${posTicks}`);
      lines.push(`        duration: ${durTicks}`);
      lines.push(`        tone: ${Math.round(ev.midiPitch)}`);
      lines.push(`        lyric: ${escapeYamlString(lyricText)}`);
    });
  });

  lines.push('wave_parts: []');
  return `${lines.join('\n')}\n`;
}

export interface DiffSingerPhraseEntry {
  track_id: string;
  track_name: string;
  voicebank: string;
  language: VocalLanguage;
  offset: number;
  text: string;
  ph_seq: string;
  note_seq: string;
  note_dur: string;
  is_slur: string;
  f0_timestep: string;
}

/**
 * Exports all SATB tracks to OpenVPI DiffSinger `.ds` (JSON array) score format,
 * ready for headless ONNX inference (`dsinfer` / DiffSinger CLI).
 */
export function exportToDiffSingerDs(
  score: ScoreData,
  languageOverride?: VocalLanguage
): string {
  const language: VocalLanguage = languageOverride || score.metadata.vocalConfig?.language || 'id';
  const bpm = score.metadata.bpm || 96;
  const secondsPerBeat = 60 / bpm;
  const beatsPerMeasure = score.metadata.timeSignature?.beats || 4;
  const trackSettings = score.metadata.vocalConfig?.trackSettings || {};

  const phrases: DiffSingerPhraseEntry[] = [];

  score.tracks.forEach((track) => {
    const timeline = extractTrackPhonemeTimeline(track, beatsPerMeasure, language);
    if (timeline.length === 0) return;

    const customVoicebank = trackSettings[track.id]?.voicebankName?.trim();
    const voicebank = customVoicebank || getDefaultSingerName(track.id, track.name);

    const textTokens: string[] = [];
    const phTokens: string[] = [];
    const noteTokens: string[] = [];
    const durTokens: string[] = [];
    const slurTokens: string[] = [];

    let cursorBeat = timeline[0].globalBeat;
    const offsetSec = Math.round(cursorBeat * secondsPerBeat * 1000) / 1000;

    timeline.forEach((ev) => {
      // Insert SP (silence/breath pause) when there is a gap between consecutive notes
      const gapBeats = ev.globalBeat - cursorBeat;
      if (gapBeats > 0.05) {
        const gapSec = Math.round(gapBeats * secondsPerBeat * 1000) / 1000;
        textTokens.push('SP');
        phTokens.push('SP');
        noteTokens.push('rest');
        durTokens.push(gapSec.toFixed(3));
        slurTokens.push('0');
      }

      const durSec = Math.max(0.05, ev.durationBeats * secondsPerBeat);
      const noteName = midiToDiffSingerNoteName(ev.midiPitch);
      const syllableLabel = ev.analysis.isMelisma ? '-' : ev.analysis.cleanText;
      const phs = ev.analysis.phonemes.length > 0 ? ev.analysis.phonemes : ['a'];

      textTokens.push(syllableLabel);
      const perPhDur = durSec / phs.length;

      phs.forEach((ph, idx) => {
        phTokens.push(ph);
        noteTokens.push(noteName);
        durTokens.push(perPhDur.toFixed(3));
        slurTokens.push(ev.analysis.isMelisma || idx > 0 ? '1' : '0');
      });

      cursorBeat = ev.globalBeat + ev.durationBeats;
    });

    phrases.push({
      track_id: track.id,
      track_name: track.name,
      voicebank,
      language,
      offset: offsetSec,
      text: textTokens.join(' '),
      ph_seq: phTokens.join(' '),
      note_seq: noteTokens.join(' '),
      note_dur: durTokens.join(' '),
      is_slur: slurTokens.join(' '),
      f0_timestep: '0.005',
    });
  });

  return JSON.stringify(phrases, null, 2);
}

/**
 * Computes a deterministic lightweight fingerprint of musical & lyric content
 * so HarmoniNot can warn users when rendered human vocal audio is out of sync with recent edits.
 */
export function computeScoreVocalFingerprint(
  score: ScoreData,
  language: VocalLanguage = 'id'
): string {
  const parts: string[] = [
    `bpm:${score.metadata.bpm}`,
    `ts:${score.metadata.timeSignature.beats}/${score.metadata.timeSignature.beatType}`,
    `lang:${language}`,
  ];

  score.tracks.forEach((track) => {
    const notesSig = track.measures
      .map((m) =>
        m.notes
          .map((n) => `${n.offset}:${n.duration}:${n.midiPitch}:${n.isExtensionDot ? '.' : ''}:${n.syllable ?? ''}`)
          .join(',')
      )
      .join('|');
    parts.push(`${track.id}=[${notesSig}]`);
  });

  const joined = parts.join(';');
  // Fast FNV-1a 32-bit hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
