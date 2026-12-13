import { NoteItem } from '../types/music';

// Indonesian vowels
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'A', 'E', 'I', 'O', 'U']);

// Diphthongs in Indonesian
const DIPHTHONGS = ['ai', 'au', 'oi', 'ei'];

// Digraphs in Indonesian treated as single consonant
const DIGRAPHS = ['kh', 'ng', 'ny', 'sy'];

/**
 * Checks if char is a vowel
 */
function isVowel(ch: string): boolean {
  return VOWELS.has(ch);
}

/**
 * Syllabifies a single Indonesian word according to PUEBI phonetic rules.
 * Examples:
 * "Indonesia" -> ["In", "do", "ne", "sia"]
 * "tanah" -> ["ta", "nah"]
 * "airku" -> ["air", "ku"]
 * "tumpah" -> ["tum", "pah"]
 * "darahku" -> ["da", "rah", "ku"]
 * "merdeka" -> ["mer", "de", "ka"]
 * "kebangsaan" -> ["ke", "bang", "sa", "an"]
 * "persatuan" -> ["per", "sa", "tu", "an"]
 */
export function syllabifyIndonesianWord(word: string): string[] {
  // Clean word and retain trailing punctuation if any
  const cleanWord = word.trim();
  if (cleanWord.length <= 2) return [cleanWord];

  // Specific common words dictionary for ideal musical singing division
  const DICTIONARY_OVERRIDE: Record<string, string[]> = {
    'indonesia': ['In', 'do', 'ne', 'sia'],
    'indonesiaraya': ['In', 'do', 'ne', 'sia', 'Ra', 'ya'],
    'kebangsaan': ['ke', 'bang', 'sa', 'an'],
    'kebangsaanku': ['ke', 'bang', 'sa', 'an', 'ku'],
    'persatuan': ['per', 'sa', 'tu', 'an'],
    'tanah': ['ta', 'nah'],
    'airku': ['air', 'ku'],
    'tumpah': ['tum', 'pah'],
    'darahku': ['da', 'rah', 'ku'],
    'disanalah': ['di', 'sa', 'na', 'lah'],
    'berdiri': ['ber', 'di', 'ri'],
    'ibuku': ['i', 'bu', 'ku'],
    'rakyatku': ['rak', 'yat', 'ku'],
    'semuanya': ['se', 'mu', 'a', 'nya'],
    'bangunlah': ['ba', 'ngun', 'lah'],
    'jiwanya': ['ji', 'wa', 'nya'],
    'badannya': ['ba', 'dan', 'nya'],
    'merdeka': ['mer', 'de', 'ka'],
    'hiduplah': ['hi', 'dup', 'lah'],
    'rayuan': ['ra', 'yu', 'an'],
    'kelapa': ['ke', 'la', 'pa'],
    'negeri': ['ne', 'ge', 'ri'],
    'bagimu': ['ba', 'gi', 'mu'],
    'jiwa': ['ji', 'wa'],
    'raga': ['ra', 'ga'],
    'kami': ['ka', 'mi'],
    'berbakti': ['ber', 'bak', 'ti'],
    'mengabdi': ['meng', 'ab', 'di'],
  };

  const lower = cleanWord.toLowerCase().replace(/[^a-z]/g, '');
  if (DICTIONARY_OVERRIDE[lower]) {
    // Preserve original case capitalization
    const template = DICTIONARY_OVERRIDE[lower];
    let charPointer = 0;
    const result: string[] = [];
    for (let i = 0; i < template.length; i++) {
      const len = template[i].length;
      result.push(cleanWord.slice(charPointer, charPointer + len));
      charPointer += len;
    }
    // Append any trailing remaining characters
    if (charPointer < cleanWord.length) {
      result[result.length - 1] += cleanWord.slice(charPointer);
    }
    return result;
  }

  // Algorithmic syllabification for Indonesian
  const syllables: string[] = [];
  let current = '';
  const len = cleanWord.length;
  let i = 0;

  while (i < len) {
    const ch = cleanWord[i];
    current += ch;

    // Check if we hit a vowel
    if (isVowel(ch)) {
      // Lookahead
      const next1 = i + 1 < len ? cleanWord[i + 1] : '';
      const next2 = i + 2 < len ? cleanWord[i + 2] : '';
      const next3 = i + 3 < len ? cleanWord[i + 3] : '';

      // Check for diphthong (e.g. ai, au, oi, ei at word end or before consonant)
      const dipPair = (ch + next1).toLowerCase();
      if (DIPHTHONGS.includes(dipPair)) {
        current += next1;
        i++;
      }

      // Determine where boundary falls
      if (i + 1 >= len) {
        // End of word reached
        break;
      }

      const c1IsVowel = isVowel(next1);
      if (c1IsVowel) {
        // Two consecutive vowels that are not diphthong: split between them ("sa-at", "du-a")
        syllables.push(current);
        current = '';
      } else {
        // Next character is a consonant
        // Check if next is a digraph like 'ng', 'ny', 'sy', 'kh'
        const nextPair = (next1 + next2).toLowerCase();
        const isDigraph = DIGRAPHS.includes(nextPair);

        if (i + 2 >= len) {
          // Last consonant at the end of word: attach to current syllable ("tan-ah" vs "ta-nah")
          // If followed by vowel, split before, but here it's end of word
          current += next1;
          i++;
          break;
        }

        const c2IsVowel = isVowel(next2);
        if (isDigraph) {
          // Digraph followed by vowel: "ba-ngun" -> split before digraph
          if (c2IsVowel || (i + 3 < len && isVowel(next3))) {
            syllables.push(current);
            current = '';
          }
        } else if (c2IsVowel) {
          // Single consonant between vowels: V-CV ("ba-pak") -> split before consonant
          syllables.push(current);
          current = '';
        } else {
          // Two consonants between vowels: VC-CV ("am-bil", "pan-tai")
          current += next1;
          i++;
          syllables.push(current);
          current = '';
        }
      }
    }
    i++;
  }

  if (current.length > 0) {
    syllables.push(current);
  }

  return syllables.length > 0 ? syllables : [cleanWord];
}

/**
 * Parses full lyric text (multiple lines, words) into an array of formatted syllables.
 * If a word has multiple syllables, intermediate syllables have trailing hyphens (e.g. "In-", "do-", "ne-", "sia").
 */
export function parseLyricsToSyllableTokens(lyricText: string): string[] {
  const words = lyricText.trim().split(/\s+/).filter(w => w.length > 0);
  const tokens: string[] = [];

  for (const word of words) {
    const rawSyls = syllabifyIndonesianWord(word);
    if (rawSyls.length === 1) {
      tokens.push(rawSyls[0]);
    } else {
      for (let s = 0; s < rawSyls.length; s++) {
        if (s < rawSyls.length - 1) {
          tokens.push(`${rawSyls[s]}-`);
        } else {
          tokens.push(rawSyls[s]);
        }
      }
    }
  }

  return tokens;
}

/**
 * Distributes a string of lyrics across a sequence of notes.
 * Rests (0) and extension dots (.) are skipped, so syllables only attach to sounded pitches.
 * Slurred notes can be optionally given melisma markers ("___").
 */
export function alignLyricsToNotes(
  lyricText: string,
  notes: NoteItem[],
  addMelismaUnderbars = true
): NoteItem[] {
  const tokens = parseLyricsToSyllableTokens(lyricText);
  let tokenIdx = 0;

  return notes.map((note) => {
    // Only attach lyric to non-rest and non-extension notes
    if (note.numeral === 0 || note.isExtensionDot) {
      return { ...note, syllable: undefined };
    }

    if (tokenIdx < tokens.length) {
      const syl = tokens[tokenIdx];
      tokenIdx++;
      return { ...note, syllable: syl };
    }

    return { ...note, syllable: undefined };
  });
}
