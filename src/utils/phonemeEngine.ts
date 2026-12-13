import { NoteItem, VocalLanguage, VoiceTrack } from '../types/music';

export type VowelId = 'a' | 'e' | 'i' | 'o' | 'u' | 'schwa';

export type ConsonantClass = 'none' | 'fricative' | 'plosive' | 'nasal' | 'liquid';

export interface FormantTargets {
  f1: number;
  f2: number;
  f3: number;
  q1: number;
  q2: number;
  q3: number;
}

export interface PhonemeAnalysis {
  rawSyllable: string;
  cleanText: string;
  language: VocalLanguage;
  vowel: VowelId;
  secondaryVowel?: VowelId;
  onsetConsonant: ConsonantClass;
  codaConsonant: ConsonantClass;
  phonemes: string[];
  isMelisma: boolean;
}

export interface TrackPhonemeEvent {
  noteId: string;
  measureNumber: number;
  measureIndex: number;
  globalBeat: number;
  durationBeats: number;
  midiPitch: number;
  analysis: PhonemeAnalysis;
}

/**
 * Base acoustic singing formant frequencies (Hz) modeled after choral voice acoustics
 * (Peterson-Barney / Sundberg singing formant adjustments).
 */
const BASE_VOWEL_FORMANTS: Record<VowelId, { f1: number; f2: number; f3: number }> = {
  a: { f1: 730, f2: 1180, f3: 2640 },
  e: { f1: 500, f2: 1920, f3: 2680 },
  i: { f1: 310, f2: 2350, f3: 3050 },
  o: { f1: 480, f2: 860, f3: 2520 },
  u: { f1: 330, f2: 740, f3: 2420 },
  schwa: { f1: 520, f2: 1450, f3: 2560 },
};

/**
 * Vocal tract scaling per SATB voice part (higher voices have shorter vocal tracts -> higher formants).
 */
const SATB_FORMANT_SCALE: Record<string, number> = {
  soprano: 1.14,
  alto: 1.03,
  tenor: 0.94,
  bass: 0.85,
};

/**
 * Common English choral/liturgical syllables and words for accurate offline G2P mapping.
 */
const ENGLISH_SYLLABLE_DICT: Record<string, { vowel: VowelId; secondary?: VowelId; phonemes: string[] }> = {
  the: { vowel: 'schwa', phonemes: ['dh', 'ax'] },
  and: { vowel: 'a', phonemes: ['ae', 'n', 'd'] },
  for: { vowel: 'o', phonemes: ['f', 'ao', 'r'] },
  with: { vowel: 'i', phonemes: ['w', 'ih', 'th'] },
  from: { vowel: 'a', phonemes: ['f', 'r', 'ah', 'm'] },
  lord: { vowel: 'o', phonemes: ['l', 'ao', 'r', 'd'] },
  god: { vowel: 'o', phonemes: ['g', 'aa', 'd'] },
  grace: { vowel: 'e', secondary: 'i', phonemes: ['g', 'r', 'ey', 's'] },
  praise: { vowel: 'e', secondary: 'i', phonemes: ['p', 'r', 'ey', 'z'] },
  peace: { vowel: 'i', phonemes: ['p', 'iy', 's'] },
  love: { vowel: 'a', phonemes: ['l', 'ah', 'v'] },
  sing: { vowel: 'i', phonemes: ['s', 'ih', 'ng'] },
  song: { vowel: 'o', phonemes: ['s', 'ao', 'ng'] },
  heart: { vowel: 'a', phonemes: ['hh', 'aa', 'r', 't'] },
  soul: { vowel: 'o', secondary: 'u', phonemes: ['s', 'ow', 'l'] },
  light: { vowel: 'a', secondary: 'i', phonemes: ['l', 'ay', 't'] },
  night: { vowel: 'a', secondary: 'i', phonemes: ['n', 'ay', 't'] },
  shine: { vowel: 'a', secondary: 'i', phonemes: ['sh', 'ay', 'n'] },
  high: { vowel: 'a', secondary: 'i', phonemes: ['hh', 'ay'] },
  sky: { vowel: 'a', secondary: 'i', phonemes: ['s', 'k', 'ay'] },
  king: { vowel: 'i', phonemes: ['k', 'ih', 'ng'] },
  voice: { vowel: 'o', secondary: 'i', phonemes: ['v', 'oy', 's'] },
  sweet: { vowel: 'i', phonemes: ['s', 'w', 'iy', 't'] },
  sound: { vowel: 'a', secondary: 'u', phonemes: ['s', 'aw', 'n', 'd'] },
  you: { vowel: 'u', phonemes: ['y', 'uw'] },
  your: { vowel: 'o', phonemes: ['y', 'ao', 'r'] },
  my: { vowel: 'a', secondary: 'i', phonemes: ['m', 'ay'] },
  by: { vowel: 'a', secondary: 'i', phonemes: ['b', 'ay'] },
  all: { vowel: 'o', phonemes: ['ao', 'l'] },
  earth: { vowel: 'schwa', phonemes: ['er', 'th'] },
  world: { vowel: 'schwa', phonemes: ['w', 'er', 'l', 'd'] },
  hea: { vowel: 'e', phonemes: ['hh', 'eh'] },
  ven: { vowel: 'schwa', phonemes: ['v', 'ax', 'n'] },
  ho: { vowel: 'o', phonemes: ['hh', 'ow'] },
  ly: { vowel: 'i', phonemes: ['l', 'iy'] },
  glo: { vowel: 'o', phonemes: ['g', 'l', 'ow'] },
  ry: { vowel: 'i', phonemes: ['r', 'iy'] },
  mer: { vowel: 'schwa', phonemes: ['m', 'er'] },
  cy: { vowel: 'i', phonemes: ['s', 'iy'] },
  hal: { vowel: 'a', phonemes: ['hh', 'ae', 'l'] },
  le: { vowel: 'e', phonemes: ['l', 'eh'] },
  lu: { vowel: 'u', phonemes: ['l', 'uw'] },
  jah: { vowel: 'a', phonemes: ['y', 'aa'] },
  a: { vowel: 'a', phonemes: ['aa'] },
  men: { vowel: 'e', phonemes: ['m', 'eh', 'n'] },
  free: { vowel: 'i', phonemes: ['f', 'r', 'iy'] },
  thee: { vowel: 'i', phonemes: ['dh', 'iy'] },
  through: { vowel: 'u', phonemes: ['th', 'r', 'uw'] },
};

const FRICATIVES = new Set(['s', 'f', 'v', 'h', 'z', 'x', 'c']);
const PLOSIVES = new Set(['p', 't', 'k', 'b', 'd', 'g', 'j', 'q']);
const NASALS = new Set(['m', 'n']);
const LIQUIDS = new Set(['l', 'r', 'w', 'y']);

function classifyConsonantCluster(cluster: string): ConsonantClass {
  if (!cluster) return 'none';
  const c = cluster.toLowerCase();
  if (c.includes('sh') || c.includes('sy') || c.includes('ch') || c.includes('th') || c.includes('ph') || c.includes('kh')) {
    return 'fricative';
  }
  if (c.includes('ng') || c.includes('ny') || c.includes('gn')) {
    return 'nasal';
  }
  const first = c[0];
  if (FRICATIVES.has(first)) return 'fricative';
  if (PLOSIVES.has(first)) return 'plosive';
  if (NASALS.has(first)) return 'nasal';
  if (LIQUIDS.has(first)) return 'liquid';
  return 'none';
}

function normalizeSyllableText(raw: string): string {
  return raw
    .trim()
    .replace(/^[-–—_]+|[-–—_]+$/g, '')
    .replace(/[.,!?;:'"()[\]]/g, '')
    .trim();
}

function tokenizeConsonantText(cluster: string, language: VocalLanguage): string[] {
  const result: string[] = [];
  const s = cluster.toLowerCase();
  let i = 0;

  while (i < s.length) {
    const pair = s.slice(i, i + 2);
    if (language === 'id') {
      if (pair === 'ng') {
        result.push('ng');
        i += 2;
        continue;
      }
      if (pair === 'ny') {
        result.push('ny');
        i += 2;
        continue;
      }
      if (pair === 'sy') {
        result.push('sh');
        i += 2;
        continue;
      }
      if (pair === 'kh') {
        result.push('x');
        i += 2;
        continue;
      }
    } else if (language === 'la') {
      if (pair === 'gn') {
        result.push('ny');
        i += 2;
        continue;
      }
      if (pair === 'tx') {
        result.push('ch');
        i += 2;
        continue;
      }
      if (pair === 'sx' || pair === 'sc') {
        result.push('sh');
        i += 2;
        continue;
      }
      if (pair === 'ch') {
        result.push('k');
        i += 2;
        continue;
      }
      if (pair === 'ph') {
        result.push('f');
        i += 2;
        continue;
      }
    } else if (language === 'en') {
      if (pair === 'sh' || pair === 'ch' || pair === 'th' || pair === 'ng') {
        result.push(pair);
        i += 2;
        continue;
      }
      if (pair === 'ph') {
        result.push('f');
        i += 2;
        continue;
      }
      if (pair === 'wh') {
        result.push('w');
        i += 2;
        continue;
      }
    }

    const ch = s[i];
    if (language === 'id' && ch === 'c') {
      result.push('ch');
    } else if (language === 'la' && ch === 'j') {
      result.push('y');
    } else if (/[a-z]/.test(ch)) {
      result.push(ch);
    }
    i++;
  }

  return result;
}

/**
 * Converts a single musical syllable into structured phonetic analysis & formant targets
 * for Indonesian (id), Ecclesiastical Latin (la), or English (en).
 */
export function analyzeSyllablePhonemes(
  rawSyllable: string | undefined,
  language: VocalLanguage = 'id',
  previousVowel: VowelId = 'a'
): PhonemeAnalysis {
  const raw = rawSyllable ?? '';
  const trimmed = raw.trim();

  // Melisma / empty / pure hyphen / underscore continues the previous vowel smoothly
  if (!trimmed || /^[-–—_]+$/.test(trimmed)) {
    return {
      rawSyllable: raw,
      cleanText: '-',
      language,
      vowel: previousVowel,
      onsetConsonant: 'none',
      codaConsonant: 'none',
      phonemes: [previousVowel === 'schwa' ? 'ax' : previousVowel],
      isMelisma: true,
    };
  }

  const clean = normalizeSyllableText(trimmed);
  const lower = clean.toLowerCase();

  if (!lower) {
    return {
      rawSyllable: raw,
      cleanText: '-',
      language,
      vowel: previousVowel,
      onsetConsonant: 'none',
      codaConsonant: 'none',
      phonemes: [previousVowel === 'schwa' ? 'ax' : previousVowel],
      isMelisma: true,
    };
  }

  // English dictionary fast-path
  if (language === 'en' && ENGLISH_SYLLABLE_DICT[lower]) {
    const entry = ENGLISH_SYLLABLE_DICT[lower];
    const match = lower.match(/^([^aeiouy]*)([aeiouy]+)(.*)$/);
    return {
      rawSyllable: raw,
      cleanText: clean,
      language,
      vowel: entry.vowel,
      secondaryVowel: entry.secondary,
      onsetConsonant: classifyConsonantCluster(match?.[1] ?? ''),
      codaConsonant: classifyConsonantCluster(match?.[3] ?? ''),
      phonemes: [...entry.phonemes],
      isMelisma: false,
    };
  }

  // Preprocess language-specific orthography before onset-nucleus-coda split
  let working = lower;
  if (language === 'la') {
    // Ecclesiastical Latin: ch -> k (Christe), ae/oe -> e, sc before e/i -> sx (/sh/), soft c before e/i -> tx (/ch/), ti+V -> tsi
    working = working
      .replace(/ch/g, 'k')
      .replace(/ae|oe/g, 'e')
      .replace(/sc(?=[ei])/g, 'sx')
      .replace(/c(?=[ei])/g, 'tx')
      .replace(/ti(?=[aeiou])/g, 'tsi');
  }

  const match = working.match(/^([^aeiou]*)([aeiou]+)(.*)$/);
  if (!match) {
    // Pure consonant or y-vowel (e.g. "my", "by", "hm")
    const hasY = working.includes('y');
    const vowel: VowelId = hasY ? 'i' : previousVowel;
    const onset = classifyConsonantCluster(working);
    const tokens = tokenizeConsonantText(working, language);
    return {
      rawSyllable: raw,
      cleanText: clean,
      language,
      vowel,
      onsetConsonant: onset,
      codaConsonant: 'none',
      phonemes: tokens.length > 0 ? [...tokens, vowel] : [vowel],
      isMelisma: false,
    };
  }

  const [, onsetRaw, nucleusRaw, rawCodaPart] = match;
  let codaRaw = rawCodaPart;
  let vowel: VowelId = 'a';
  let secondaryVowel: VowelId | undefined;
  let vowelTokens: string[] = [];

  if (language === 'en') {
    // Absorb trailing glide 'w'/'y' into vowel digraphs (aw, ay, ow, oy, ew)
    const glidePair =
      nucleusRaw.length === 1 && (codaRaw.startsWith('w') || codaRaw.startsWith('y'))
        ? `${nucleusRaw}${codaRaw[0]}`
        : nucleusRaw;

    if (glidePair === 'ee' || glidePair === 'ea' || glidePair === 'ie') {
      vowel = 'i';
      vowelTokens = ['iy'];
    } else if (glidePair === 'oo' || glidePair === 'ew') {
      if (glidePair === 'ew') codaRaw = codaRaw.slice(1);
      vowel = 'u';
      vowelTokens = ['uw'];
    } else if (glidePair === 'ai' || glidePair === 'ay' || glidePair === 'ei') {
      if (glidePair === 'ay') codaRaw = codaRaw.slice(1);
      vowel = 'e';
      secondaryVowel = 'i';
      vowelTokens = ['ey'];
    } else if (glidePair === 'au' || glidePair === 'aw') {
      if (glidePair === 'aw') codaRaw = codaRaw.slice(1);
      vowel = 'o';
      vowelTokens = ['ao'];
    } else if (glidePair === 'ou' || glidePair === 'ow') {
      if (glidePair === 'ow') codaRaw = codaRaw.slice(1);
      vowel = 'a';
      secondaryVowel = 'u';
      vowelTokens = ['aw'];
    } else if (glidePair === 'oi' || glidePair === 'oy') {
      if (glidePair === 'oy') codaRaw = codaRaw.slice(1);
      vowel = 'o';
      secondaryVowel = 'i';
      vowelTokens = ['oy'];
    } else if (glidePair === 'oa') {
      vowel = 'o';
      vowelTokens = ['ow'];
    } else {
      const ch = nucleusRaw[0];
      if (ch === 'a') {
        vowel = 'a';
        vowelTokens = ['aa'];
      } else if (ch === 'e') {
        vowel = codaRaw.length === 0 ? 'i' : 'e';
        vowelTokens = [vowel === 'i' ? 'iy' : 'eh'];
      } else if (ch === 'i') {
        vowel = 'i';
        vowelTokens = ['ih'];
      } else if (ch === 'o') {
        vowel = 'o';
        vowelTokens = ['ao'];
      } else {
        vowel = 'u';
        vowelTokens = ['uw'];
      }
    }
  } else {
    // Indonesian & Ecclesiastical Latin pure vowels + diphthongs
    const v1 = nucleusRaw[0] as 'a' | 'e' | 'i' | 'o' | 'u';
    vowel = v1;

    if (language === 'id' && nucleusRaw.length >= 2) {
      const dip = nucleusRaw.slice(0, 2);
      if (dip === 'ai') {
        vowel = 'a';
        secondaryVowel = 'i';
        vowelTokens = ['a', 'i'];
      } else if (dip === 'au') {
        vowel = 'a';
        secondaryVowel = 'u';
        vowelTokens = ['a', 'u'];
      } else if (dip === 'oi') {
        vowel = 'o';
        secondaryVowel = 'i';
        vowelTokens = ['o', 'i'];
      } else if (dip === 'ei') {
        vowel = 'e';
        secondaryVowel = 'i';
        vowelTokens = ['e', 'i'];
      } else if (dip === 'ia') {
        vowel = 'i';
        secondaryVowel = 'a';
        vowelTokens = ['i', 'a'];
      } else if (dip === 'ua') {
        vowel = 'u';
        secondaryVowel = 'a';
        vowelTokens = ['u', 'a'];
      } else {
        vowelTokens = [v1];
      }
    } else {
      // Indonesian unstressed prefix "ke-", "se-", "be-", "pe-", "me-", "te-" -> schwa
      if (language === 'id' && v1 === 'e' && /^(k|s|b|p|m|t|n|d|l|r)e$/.test(working)) {
        vowel = 'schwa';
        vowelTokens = ['ax'];
      } else {
        vowelTokens = [v1];
      }
    }
  }

  // Strip silent trailing 'e' in English coda if preceded by consonant (e.g., "love", "make")
  const effectiveCoda = language === 'en' && codaRaw.length >= 2 && codaRaw.endsWith('e')
    ? codaRaw.slice(0, -1)
    : codaRaw;

  const onsetTokens = tokenizeConsonantText(onsetRaw, language);
  const codaTokens = tokenizeConsonantText(effectiveCoda, language);

  return {
    rawSyllable: raw,
    cleanText: clean,
    language,
    vowel,
    secondaryVowel,
    onsetConsonant: classifyConsonantCluster(onsetRaw),
    codaConsonant: classifyConsonantCluster(effectiveCoda),
    phonemes: [...onsetTokens, ...vowelTokens, ...codaTokens],
    isMelisma: false,
  };
}

/**
 * Returns acoustic formant filter parameters tuned to the vowel, SATB voice part,
 * brightness (-1..1), and gender/vocal-tract shift (-1..1).
 */
export function getVowelFormants(
  vowel: VowelId,
  part: string = 'soprano',
  brightness = 0,
  genderShift = 0
): FormantTargets {
  const base = BASE_VOWEL_FORMANTS[vowel] || BASE_VOWEL_FORMANTS.a;
  const partScale = SATB_FORMANT_SCALE[part] ?? 1.0;
  const shiftMultiplier = Math.pow(2, genderShift * 0.18);
  const brightMultiplier = 1 + brightness * 0.14;
  const totalScale = partScale * shiftMultiplier;

  return {
    f1: Math.max(220, Math.min(1200, base.f1 * totalScale)),
    f2: Math.max(600, Math.min(3400, base.f2 * totalScale * brightMultiplier)),
    f3: Math.max(1800, Math.min(4200, base.f3 * totalScale * brightMultiplier)),
    q1: 5.5,
    q2: 7.5,
    q3: 9.0,
  };
}

/**
 * Extracts a flat chronological sequence of sounded vocal events (combining extension dots
 * into sustained durations and tracking melisma vowel continuity across slurs/notes).
 */
export function extractTrackPhonemeTimeline(
  track: VoiceTrack,
  beatsPerMeasure = 4,
  language: VocalLanguage = 'id'
): TrackPhonemeEvent[] {
  const events: TrackPhonemeEvent[] = [];
  let measureOffsetBeat = 0;
  let lastVowel: VowelId = 'a';

  track.measures.forEach((measure, measureIndex) => {
    const mBeats = measure.timeSignature?.beats || beatsPerMeasure;
    const sortedNotes: NoteItem[] = [...measure.notes].sort((a, b) => a.offset - b.offset);

    sortedNotes.forEach((note) => {
      // Extension dot extends the immediately preceding sounded note's duration
      if (note.isExtensionDot) {
        if (events.length > 0) {
          events[events.length - 1].durationBeats += note.duration;
        }
        return;
      }

      // Skip rests
      if (note.numeral === 0 || note.midiPitch <= 0) {
        return;
      }

      const analysis = analyzeSyllablePhonemes(note.syllable, language, lastVowel);
      lastVowel = analysis.secondaryVowel ?? analysis.vowel;

      events.push({
        noteId: note.id,
        measureNumber: measure.measureNumber,
        measureIndex,
        globalBeat: measureOffsetBeat + note.offset,
        durationBeats: note.duration,
        midiPitch: note.midiPitch,
        analysis,
      });
    });

    measureOffsetBeat += mBeats;
  });

  return events;
}

export function getVocalLanguageLabel(language: VocalLanguage): string {
  if (language === 'la') return 'Latin Gerejawi';
  if (language === 'en') return 'Inggris';
  return 'Indonesia';
}
