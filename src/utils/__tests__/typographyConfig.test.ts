import { describe, it, expect } from 'vitest';
import {
  TYPOGRAPHY_PRESETS,
  PAPER_TONE_CONFIGS,
  resolveScoreAesthetics,
} from '../typographyConfig';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { TypographyPreset } from '../../types/music';

describe('typographyConfig', () => {
  it('defines all 5 presets and 5 paper tones', () => {
    const presetKeys: TypographyPreset[] = [
      'vintage-choral',
      'modern-sans',
      'classic-serif',
      'heritage-typewriter',
      'nusantara-folkloric',
    ];
    presetKeys.forEach((key) => {
      expect(TYPOGRAPHY_PRESETS[key]).toBeDefined();
      expect(TYPOGRAPHY_PRESETS[key].fonts.numeralFont.length).toBeGreaterThan(0);
    });
    expect(Object.keys(PAPER_TONE_CONFIGS)).toHaveLength(5);
    expect(PAPER_TONE_CONFIGS['stage-dark'].isDark).toBe(true);
  });

  it('resolves aesthetics with default values and all override combinations', () => {
    const baseMeta = { ...INDONESIA_RAYA_SCORE.metadata };
    const defaultResolved = resolveScoreAesthetics(baseMeta);
    expect(defaultResolved.preset.id).toBe('classic-serif');
    expect(defaultResolved.metrics.beamStrokeWidth).toBe(1.8);
    expect(defaultResolved.metrics.trackHeight).toBe(72);

    const customMeta1 = {
      ...baseMeta,
      typographyPreset: 'heritage-typewriter' as TypographyPreset,
      aesthetics: {
        paperTone: 'stage-dark' as const,
        beamWeight: 'thin' as const,
        numeralSize: 'compact' as const,
        dotDistance: 'tight' as const,
        trackDensity: 'compact' as const,
        customTitleFont: 'Arial',
        customNumeralFont: 'Verdana',
        customLyricFont: 'Tahoma',
      },
    };
    const r1 = resolveScoreAesthetics(customMeta1);
    expect(r1.isDark).toBe(true);
    expect(r1.metrics.beamStrokeWidth).toBe(1.4);
    expect(r1.metrics.numeralFontSize).toBe(16);
    expect(r1.metrics.trackHeight).toBe(64);
    expect(r1.metrics.upperDotOffsetY).toBe(TYPOGRAPHY_PRESETS['heritage-typewriter'].metrics.upperDotOffsetY - 2);
    expect(r1.metrics.lowerDotOffsetY).toBe(TYPOGRAPHY_PRESETS['heritage-typewriter'].metrics.lowerDotOffsetY - 1.5);
    expect(r1.fonts.titleFont).toBe('Arial');
    expect(r1.fonts.numeralFont).toBe('Verdana');
    expect(r1.fonts.lyricFont).toBe('Tahoma');

    const customMeta2 = {
      ...baseMeta,
      typographyPreset: 'vintage-choral' as TypographyPreset,
      aesthetics: {
        paperTone: 'warm-choral' as const,
        beamWeight: 'bold' as const,
        numeralSize: 'large' as const,
        dotDistance: 'spacious' as const,
        trackDensity: 'spacious' as const,
      },
    };
    const r2 = resolveScoreAesthetics(customMeta2);
    expect(r2.metrics.beamStrokeWidth).toBe(2.2);
    expect(r2.metrics.numeralFontSize).toBe(20);
    expect(r2.metrics.trackHeight).toBe(84);
    expect(r2.metrics.upperDotOffsetY).toBe(TYPOGRAPHY_PRESETS['vintage-choral'].metrics.upperDotOffsetY + 3);
    expect(r2.metrics.lowerDotOffsetY).toBe(TYPOGRAPHY_PRESETS['vintage-choral'].metrics.lowerDotOffsetY + 2.5);
    expect(r2.metrics.beamClearanceWithDot).toBe(r2.metrics.upperDotOffsetY + 7.5);
  });

  it('falls back safely when preset or paperTone is unknown', () => {
    const r = resolveScoreAesthetics({
      ...INDONESIA_RAYA_SCORE.metadata,
      typographyPreset: 'unknown-preset' as any,
      aesthetics: { paperTone: 'unknown-tone' as any },
    });
    expect(r.preset.id).toBe('classic-serif');
    expect(r.paperTone.id).toBe('clean-white');
  });
});
