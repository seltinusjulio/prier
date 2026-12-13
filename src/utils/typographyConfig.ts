import { TypographyPreset, PaperTone, ScoreMetadata, ScoreAesthetics } from '../types/music';

export interface TypographyPresetDefinition {
  id: TypographyPreset;
  name: string;
  category: 'choral' | 'sans' | 'serif' | 'monospace' | 'folkloric';
  badge: string;
  subtitle: string;
  description: string;
  bestFor: string;
  fonts: {
    titleFont: string;
    subtitleFont: string;
    bodyFont: string;
    numeralFont: string;
    chordFont: string;
  };
  defaultPaperTone: PaperTone;
  defaultColors: {
    bg: string;
    text: string;
    staffLine: string;
    accent: string;
    headerHairline: string;
  };
  metrics: {
    numeralBaselineOffset: number;
    numeralFontSize: number;
    numeralFontWeight: number;
    upperDotOffsetY: number;
    upperDot2ndOffsetY: number;
    lowerDotOffsetY: number;
    lowerDot2ndOffsetY: number;
    dotRadius: number;
    slashStartXOffset: number;
    slashStartYOffset: number;
    slashEndXOffset: number;
    slashEndYOffset: number;
    slashStrokeWidth: number;
    beamClearanceWithDot: number;
    beamClearanceWithoutDot: number;
    lyricOffsetY: number;
    chordOffsetY: number;
  };
}

export const TYPOGRAPHY_PRESETS: Record<TypographyPreset, TypographyPresetDefinition> = {
  'vintage-choral': {
    id: 'vintage-choral',
    name: 'Cetak Koor Klasik Indonesia',
    category: 'choral',
    badge: 'Buku Nyanyian Nasional',
    subtitle: 'Gaya Madah Bakti & Kidung Paduan Suara',
    description: 'Estetika otentik cetakan buku nyanyian gereja (Madah Bakti, Kidung Jemaat, Gita Bakti) dan buku koor paduan suara nasional dengan bobot garis klasik dan warna kertas arsip hangat.',
    bestFor: 'Paduan Suara Gerejawi (SATB), Lagu Nasional, Buku Nyanyian Choral',
    fonts: {
      titleFont: "'EB Garamond', 'Crimson Pro', Georgia, serif",
      subtitleFont: "'EB Garamond', 'Crimson Pro', serif",
      bodyFont: "'EB Garamond', 'Crimson Pro', serif",
      numeralFont: "'EB Garamond', 'Crimson Pro', serif",
      chordFont: "'EB Garamond', Georgia, serif",
    },
    defaultPaperTone: 'warm-choral',
    defaultColors: {
      bg: '#FAF7F0',
      text: '#1C1917',
      staffLine: '#78716C',
      accent: '#9A3412',
      headerHairline: '#78716C',
    },
    metrics: {
      numeralBaselineOffset: 0,
      numeralFontSize: 18,
      numeralFontWeight: 600,
      upperDotOffsetY: 17,
      upperDot2ndOffsetY: 23,
      lowerDotOffsetY: 8.5,
      lowerDot2ndOffsetY: 14.5,
      dotRadius: 2.1,
      slashStartXOffset: -6,
      slashStartYOffset: 4,
      slashEndXOffset: 6,
      slashEndYOffset: -14,
      slashStrokeWidth: 1.8,
      beamClearanceWithDot: 25,
      beamClearanceWithoutDot: 18,
      lyricOffsetY: 28,
      chordOffsetY: 14,
    },
  },

  'modern-sans': {
    id: 'modern-sans',
    name: 'Sans-Serif Modern & Bersih',
    category: 'sans',
    badge: 'Kontemporer Jelas',
    subtitle: 'Geometris Minimalis & Ramah Layar',
    description: 'Tipografi geometris kontemporer berpresisi tinggi tanpa kait. Menawarkan keterbacaan prima pada layar komputer, tablet vokal, dan aransemen paduan suara pop/modern.',
    bestFor: 'Aransemen Paduan Suara Pop/Kontemporer, Pelatihan Vokal, Notasi Layar Digital',
    fonts: {
      titleFont: "'Plus Jakarta Sans', sans-serif",
      subtitleFont: "'Plus Jakarta Sans', sans-serif",
      bodyFont: "'Plus Jakarta Sans', sans-serif",
      numeralFont: "'Plus Jakarta Sans', sans-serif",
      chordFont: "'Plus Jakarta Sans', sans-serif",
    },
    defaultPaperTone: 'clean-white',
    defaultColors: {
      bg: '#FFFFFF',
      text: '#0F172A',
      staffLine: '#94A3B8',
      accent: '#0284C7',
      headerHairline: '#94A3B8',
    },
    metrics: {
      numeralBaselineOffset: -0.5,
      numeralFontSize: 17.5,
      numeralFontWeight: 600,
      upperDotOffsetY: 16,
      upperDot2ndOffsetY: 22,
      lowerDotOffsetY: 8,
      lowerDot2ndOffsetY: 14,
      dotRadius: 2.1,
      slashStartXOffset: -5.5,
      slashStartYOffset: 3.5,
      slashEndXOffset: 5.5,
      slashEndYOffset: -13.5,
      slashStrokeWidth: 1.9,
      beamClearanceWithDot: 24,
      beamClearanceWithoutDot: 17,
      lyricOffsetY: 27,
      chordOffsetY: 14,
    },
  },

  'classic-serif': {
    id: 'classic-serif',
    name: 'Serif Anggun Konservatori',
    category: 'serif',
    badge: 'Festival & Resital',
    subtitle: 'Edisi Konservatori & Festival Paduan Suara',
    description: 'Gaya konservatori formal nan megah dengan judul bertakik anggun dan angka notasi berproporsi teratur. Sangat disukai untuk kompetisi paduan suara resmi (Pesparawi, Fespar) dan simfoni.',
    bestFor: 'Lomba Paduan Suara, Karya Klasik Agung, Cetak Partitur Koleksi',
    fonts: {
      titleFont: "'Playfair Display', 'Crimson Pro', Georgia, serif",
      subtitleFont: "'Lora', 'Crimson Pro', serif",
      bodyFont: "'Lora', 'Crimson Pro', serif",
      numeralFont: "'Crimson Pro', Georgia, serif",
      chordFont: "'Crimson Pro', serif",
    },
    defaultPaperTone: 'ivory',
    defaultColors: {
      bg: '#FCFCFA',
      text: '#111827',
      staffLine: '#6B7280',
      accent: '#1D4ED8',
      headerHairline: '#6B7280',
    },
    metrics: {
      numeralBaselineOffset: 0,
      numeralFontSize: 18,
      numeralFontWeight: 600,
      upperDotOffsetY: 17.5,
      upperDot2ndOffsetY: 23.5,
      lowerDotOffsetY: 8.5,
      lowerDot2ndOffsetY: 14.5,
      dotRadius: 2.0,
      slashStartXOffset: -6,
      slashStartYOffset: 4,
      slashEndXOffset: 6,
      slashEndYOffset: -14,
      slashStrokeWidth: 1.8,
      beamClearanceWithDot: 25,
      beamClearanceWithoutDot: 18,
      lyricOffsetY: 29,
      chordOffsetY: 14,
    },
  },

  'heritage-typewriter': {
    id: 'heritage-typewriter',
    name: 'Arsip Stensil Mesin Tik',
    category: 'monospace',
    badge: 'Stensil Monospace',
    subtitle: 'Warisan Roneo Koor Klasik & Tabular Presisi',
    description: 'Meniru tampilan lembar not angka stensil roneo/mesin tik era 1970–1990-an dengan lebar karakter angka monospaced (tabular) seragam untuk kelurusan vertikal antar suara S-A-T-B yang presisi.',
    bestFor: 'Arsip Bersejarah, Keselarasan Vertikal Presisi SATB, Lembar Latihan Cepat',
    fonts: {
      titleFont: "'JetBrains Mono', monospace",
      subtitleFont: "'JetBrains Mono', monospace",
      bodyFont: "'JetBrains Mono', monospace",
      numeralFont: "'JetBrains Mono', monospace",
      chordFont: "'JetBrains Mono', monospace",
    },
    defaultPaperTone: 'parchment',
    defaultColors: {
      bg: '#F8F5EE',
      text: '#292524',
      staffLine: '#78716C',
      accent: '#B45309',
      headerHairline: '#78716C',
    },
    metrics: {
      numeralBaselineOffset: 0.5,
      numeralFontSize: 17,
      numeralFontWeight: 600,
      upperDotOffsetY: 17,
      upperDot2ndOffsetY: 23,
      lowerDotOffsetY: 8,
      lowerDot2ndOffsetY: 14,
      dotRadius: 2.2,
      slashStartXOffset: -5,
      slashStartYOffset: 4,
      slashEndXOffset: 5,
      slashEndYOffset: -13,
      slashStrokeWidth: 1.8,
      beamClearanceWithDot: 25,
      beamClearanceWithoutDot: 18,
      lyricOffsetY: 28,
      chordOffsetY: 14,
    },
  },

  'nusantara-folkloric': {
    id: 'nusantara-folkloric',
    name: 'Warisan Tradisional Nusantara',
    category: 'folkloric',
    badge: 'Lagu Daerah Etnik',
    subtitle: 'Nuansa Hangat Bambu, Kayu & Etnik Daerah',
    description: 'Didesain khusus untuk menghidupkan khazanah musik daerah Indonesia (Anging Mammiri, Yamko Rambe Yamko, Bengawan Solo). Perpaduan judul megah bertakik Nusantara dan lirik yang jelas serta ramah artikulasi vokal.',
    bestFor: 'Lagu Daerah Nusantara, Musik Etnik, Festival Paduan Suara Budaya',
    fonts: {
      titleFont: "'Cinzel', 'Playfair Display', Georgia, serif",
      subtitleFont: "'Lora', serif",
      bodyFont: "'Plus Jakarta Sans', sans-serif",
      numeralFont: "'Crimson Pro', Georgia, serif",
      chordFont: "'Plus Jakarta Sans', sans-serif",
    },
    defaultPaperTone: 'warm-choral',
    defaultColors: {
      bg: '#FAF5EC',
      text: '#271D14',
      staffLine: '#8C7A68',
      accent: '#C2410C',
      headerHairline: '#8C7A68',
    },
    metrics: {
      numeralBaselineOffset: 0,
      numeralFontSize: 18,
      numeralFontWeight: 600,
      upperDotOffsetY: 17,
      upperDot2ndOffsetY: 23,
      lowerDotOffsetY: 8.5,
      lowerDot2ndOffsetY: 14.5,
      dotRadius: 2.0,
      slashStartXOffset: -6,
      slashStartYOffset: 4,
      slashEndXOffset: 6,
      slashEndYOffset: -14,
      slashStrokeWidth: 1.8,
      beamClearanceWithDot: 25,
      beamClearanceWithoutDot: 18,
      lyricOffsetY: 28,
      chordOffsetY: 14,
    },
  },
};

export const PAPER_TONE_CONFIGS: Record<PaperTone, {
  id: PaperTone;
  name: string;
  bg: string;
  text: string;
  staffLine: string;
  description: string;
  isDark?: boolean;
}> = {
  'clean-white': {
    id: 'clean-white',
    name: 'Putih Bersih (Studio)',
    bg: '#FFFFFF',
    text: '#0F172A',
    staffLine: '#94A3B8',
    description: 'Kontras tajam standar penerbitan modern dan printer laser kantor.',
  },
  'warm-choral': {
    id: 'warm-choral',
    name: 'Kertas Koor Antik (Archival)',
    bg: '#FAF7F0',
    text: '#1C1917',
    staffLine: '#78716C',
    description: 'Kertas krem hangat bebas silau, seperti buku Madah Bakti & Kidung Jemaat.',
  },
  'ivory': {
    id: 'ivory',
    name: 'Gading Elegan (Ivory)',
    bg: '#FCFCFA',
    text: '#111827',
    staffLine: '#6B7280',
    description: 'Gading lembut mewah untuk partitur resital dan kompetisi formal.',
  },
  'parchment': {
    id: 'parchment',
    name: 'Stensil Kraft Halus',
    bg: '#F5F1E8',
    text: '#292524',
    staffLine: '#78716C',
    description: 'Sentuhan klasik kertas stensil roneo paduan suara zaman dulu.',
  },
  'stage-dark': {
    id: 'stage-dark',
    name: 'Gelap Panggung (Stage Dark)',
    bg: '#18181B',
    text: '#F4F4F5',
    staffLine: '#52525B',
    description: 'Latar gelap kontras tinggi untuk penyanyi di panggung minim pencahayaan.',
    isDark: true,
  },
};

/**
 * Resolves all effective fonts, colors, and optical metrics for a score
 */
export function resolveScoreAesthetics(metadata: ScoreMetadata) {
  const presetKey = metadata.typographyPreset || 'classic-serif';
  const preset = TYPOGRAPHY_PRESETS[presetKey] || TYPOGRAPHY_PRESETS['classic-serif'];
  const aesthetics = metadata.aesthetics || {};

  // Resolved paper tone
  const paperToneKey = aesthetics.paperTone || preset.defaultPaperTone;
  const paperTone = PAPER_TONE_CONFIGS[paperToneKey] || PAPER_TONE_CONFIGS['clean-white'];

  // Beam weight
  let beamStrokeWidth = 1.8;
  if (aesthetics.beamWeight === 'thin') beamStrokeWidth = 1.4;
  else if (aesthetics.beamWeight === 'bold') beamStrokeWidth = 2.2;

  // Numeral font size multiplier
  let numeralFontSize = preset.metrics.numeralFontSize;
  if (aesthetics.numeralSize === 'compact') numeralFontSize = 16;
  else if (aesthetics.numeralSize === 'large') numeralFontSize = 20;

  // Dot distance adjustments
  let upperDotOffset = preset.metrics.upperDotOffsetY;
  let lowerDotOffset = preset.metrics.lowerDotOffsetY;
  if (aesthetics.dotDistance === 'tight') {
    upperDotOffset -= 2.0;
    lowerDotOffset -= 1.5;
  } else if (aesthetics.dotDistance === 'spacious') {
    upperDotOffset += 3.0;
    lowerDotOffset += 2.5;
  }

  const beamClearanceWithDot = Math.max(
    preset.metrics.beamClearanceWithoutDot + 4,
    upperDotOffset + 7.5
  );

  // Track density (row height)
  let trackHeight = 72;
  if (aesthetics.trackDensity === 'compact') trackHeight = 64;
  else if (aesthetics.trackDensity === 'spacious') trackHeight = 84;

  return {
    preset,
    paperTone,
    isDark: paperTone.isDark,
    fonts: {
      titleFont: aesthetics.customTitleFont || preset.fonts.titleFont,
      subtitleFont: preset.fonts.subtitleFont,
      bodyFont: preset.fonts.bodyFont,
      numeralFont: aesthetics.customNumeralFont || preset.fonts.numeralFont,
      chordFont: preset.fonts.chordFont,
      lyricFont: aesthetics.customLyricFont || preset.fonts.bodyFont,
    },
    colors: {
      bg: paperTone.bg,
      text: paperTone.text,
      staffLine: paperTone.staffLine,
      accent: preset.defaultColors.accent,
      headerHairline: paperTone.staffLine,
    },
    metrics: {
      ...preset.metrics,
      numeralFontSize,
      upperDotOffsetY: upperDotOffset,
      upperDot2ndOffsetY: upperDotOffset + 6,
      lowerDotOffsetY: lowerDotOffset,
      lowerDot2ndOffsetY: lowerDotOffset + 6,
      beamClearanceWithDot,
      beamStrokeWidth,
      trackHeight,
    },
  };
}
