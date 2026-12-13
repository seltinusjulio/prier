import React, { useState } from 'react';
import {
  X,
  Check,
  RotateCcw,
} from 'lucide-react';
import {
  TypographyPreset,
  PaperTone,
  BeamStrokeWeight,
  NumeralFontSize,
  OctaveDotDistance,
  TrackRowDensity,
  ScoreMetadata,
  ScoreAesthetics,
} from '../types/music';
import {
  TYPOGRAPHY_PRESETS,
  PAPER_TONE_CONFIGS,
  resolveScoreAesthetics,
} from '../utils/typographyConfig';

interface AestheticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: ScoreMetadata;
  onApplyAesthetics: (preset: TypographyPreset, aesthetics: ScoreAesthetics) => void;
}

export const AestheticsModal: React.FC<AestheticsModalProps> = ({
  isOpen,
  onClose,
  metadata,
  onApplyAesthetics,
}) => {
  if (!isOpen) return null;
  return (
    <AestheticsModalContent
      onClose={onClose}
      metadata={metadata}
      onApplyAesthetics={onApplyAesthetics}
    />
  );
};

const AestheticsModalContent: React.FC<Omit<AestheticsModalProps, 'isOpen'>> = ({
  onClose,
  metadata,
  onApplyAesthetics,
}) => {
  const currentPresetKey = metadata.typographyPreset || 'classic-serif';
  const currentAesthetics = metadata.aesthetics || {};

  const [selectedPreset, setSelectedPreset] = useState<TypographyPreset>(currentPresetKey);
  const [paperTone, setPaperTone] = useState<PaperTone>(
    currentAesthetics.paperTone || TYPOGRAPHY_PRESETS[currentPresetKey]?.defaultPaperTone || 'ivory'
  );
  const [beamWeight, setBeamWeight] = useState<BeamStrokeWeight>(
    currentAesthetics.beamWeight || 'standard'
  );
  const [numeralSize, setNumeralSize] = useState<NumeralFontSize>(
    currentAesthetics.numeralSize || 'standard'
  );
  const [dotDistance, setDotDistance] = useState<OctaveDotDistance>(
    currentAesthetics.dotDistance || 'balanced'
  );
  const [trackDensity, setTrackDensity] = useState<TrackRowDensity>(
    currentAesthetics.trackDensity || 'comfortable'
  );
  const [smartLayoutEnabled, setSmartLayoutEnabled] = useState<boolean>(
    currentAesthetics.smartLayoutEnabled !== false
  );
  const [smartLayoutMode, setSmartLayoutMode] = useState<'automatic' | 'balanced' | 'spacious'>(
    currentAesthetics.smartLayoutMode || 'automatic'
  );

  // Compute live resolved aesthetics for the preview
  const previewMetadata: ScoreMetadata = {
    ...metadata,
    typographyPreset: selectedPreset,
    aesthetics: {
      paperTone,
      beamWeight,
      numeralSize,
      dotDistance,
      trackDensity,
      smartLayoutEnabled,
      smartLayoutMode,
    },
  };
  const resolved = resolveScoreAesthetics(previewMetadata);

  // Dynamic 2-voice (Sopran & Alto) + Smart Layout preview geometry
  const previewStartX = 48;
  const maxSpanWidth = 610;
  const smartModeSpanFactor = !smartLayoutEnabled
    ? 0.94
    : smartLayoutMode === 'balanced'
      ? 0.84
      : smartLayoutMode === 'spacious'
        ? 1.0
        : 0.92;
  const totalSpanWidth = maxSpanWidth * smartModeSpanFactor;

  const measureWeights = smartLayoutEnabled ? [1.42, 1.08, 0.7] : [1, 1, 1];
  const totalWeight = measureWeights.reduce((acc, w) => acc + w, 0);
  const m1W = (totalSpanWidth * measureWeights[0]) / totalWeight;
  const m2W = (totalSpanWidth * measureWeights[1]) / totalWeight;
  const m3W = (totalSpanWidth * measureWeights[2]) / totalWeight;

  const bar0X = previewStartX;
  const bar1X = bar0X + m1W;
  const bar2X = bar1X + m2W;
  const bar3X = bar2X + m3W;

  const slotX = (barStart: number, barWidth: number, idx: number, count: number) =>
    barStart + (barWidth * (idx + 0.5)) / count;

  const m1Xs = [0, 1, 2, 3].map((i) => slotX(bar0X, m1W, i, 4));
  const m2Xs = [0, 1, 2, 3].map((i) => slotX(bar1X, m2W, i, 4));
  const m3Xs = [0, 1].map((i) => slotX(bar2X, m3W, i, 2));

  const sopranoY = 78;
  const altoY = sopranoY + resolved.metrics.trackHeight;
  const barlineTopY = 54;
  const barlineBottomY = altoY + 26;
  const lyricGap = 24;

  const smartLayoutLabel = !smartLayoutEnabled
    ? 'Nonaktif (Seragam)'
    : smartLayoutMode === 'balanced'
      ? 'Seimbang'
      : smartLayoutMode === 'spacious'
        ? 'Lega'
        : 'Otomatis';

  // Preset switch handler (updates default paper tone if user hasn't explicitly customized)
  const handleSelectPreset = (presetId: TypographyPreset) => {
    setSelectedPreset(presetId);
    setPaperTone(TYPOGRAPHY_PRESETS[presetId].defaultPaperTone);
  };

  const handleResetToPresetDefaults = () => {
    const preset = TYPOGRAPHY_PRESETS[selectedPreset];
    setPaperTone(preset.defaultPaperTone);
    setBeamWeight('standard');
    setNumeralSize('standard');
    setDotDistance('balanced');
    setTrackDensity('comfortable');
    setSmartLayoutEnabled(true);
    setSmartLayoutMode('automatic');
  };

  const handleSave = () => {
    onApplyAesthetics(selectedPreset, {
      paperTone,
      beamWeight,
      numeralSize,
      dotDistance,
      trackDensity,
      smartLayoutEnabled,
      smartLayoutMode,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-4xl w-full flex flex-col max-h-[92vh] overflow-hidden text-[#18181B] dark:text-[#F4F4F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] shrink-0">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Estetika Visual & Tipografi Partitur
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
              Pilih prasetel tipografi dan kalibrasi jarak not angka — pratinjau di bawah diperbarui langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan estetika"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272E] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned Real-Time Live Optical & SATB Engraving Preview */}
        <div className="px-6 py-3.5 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#F4F2EC]/80 dark:bg-[#141418] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Pratinjau Langsung Kalibrasi Not Angka (SATB)
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#57534E] dark:text-[#A1A1AA]">
              <span className="text-[#1E4E79] dark:text-[#60A5FA] font-medium">
                {resolved.fonts.numeralFont.replace(/['"]/g, '').split(',')[0]}
              </span>
              <span>·</span>
              <span>Angka {resolved.metrics.numeralFontSize}px</span>
              <span>·</span>
              <span>Garis {resolved.metrics.beamStrokeWidth}px</span>
              <span>·</span>
              <span>Jalur {resolved.metrics.trackHeight}px</span>
              <span>·</span>
              <span>Tata Letak {smartLayoutLabel}</span>
            </div>
          </div>

          {/* Live Rendered 2-Voice SVG Sheet Preview */}
          <div
            className="w-full rounded-md border border-[#D6D3C9] dark:border-[#34343C] px-4 py-2.5 overflow-x-auto shadow-inner transition-colors duration-200"
            style={{ backgroundColor: resolved.colors.bg }}
          >
            <svg
              data-testid="aesthetics-live-preview-svg"
              viewBox="0 0 680 206"
              className="w-full h-auto max-h-[190px] min-w-[560px]"
              style={{ fontFamily: resolved.fonts.bodyFont }}
            >
              {/* Score Header Info */}
              <text
                x="20"
                y="18"
                textAnchor="start"
                style={{
                  fontFamily: resolved.fonts.titleFont,
                  fontWeight: 700,
                  fill: resolved.colors.text,
                }}
                fontSize="13"
              >
                {metadata.title.toUpperCase()}
              </text>
              <text
                x="660"
                y="18"
                textAnchor="end"
                style={{
                  fontFamily: resolved.fonts.bodyFont,
                  fill: resolved.colors.text,
                }}
                fontSize="11"
                className="font-medium"
              >
                Do = {metadata.keyRoot}, {metadata.timeSignature.beats}/
                {metadata.timeSignature.beatType}, MM {metadata.bpm}
              </text>

              <line
                x1="20"
                y1="26"
                x2="660"
                y2="26"
                stroke={resolved.colors.staffLine}
                strokeWidth="0.8"
                opacity="0.5"
              />

              {/* Chords anchored dynamically to measure positions */}
              {[
                { x: m1Xs[0], sym: 'G' },
                { x: m1Xs[2], sym: 'C' },
                { x: m2Xs[0], sym: 'D7' },
                { x: m3Xs[0], sym: 'G' },
              ].map((ch, idx) => (
                <text
                  key={idx}
                  x={ch.x}
                  y="44"
                  textAnchor="middle"
                  style={{
                    fontFamily: resolved.fonts.chordFont,
                    fontWeight: 700,
                    fill: resolved.colors.accent,
                  }}
                  fontSize="11.5"
                >
                  {ch.sym}
                </text>
              ))}

              {/* Voice Track Labels (S & A) */}
              <text
                x="24"
                y={sopranoY + resolved.metrics.numeralBaselineOffset}
                textAnchor="middle"
                style={{ fontFamily: resolved.fonts.bodyFont, fontWeight: 700, fill: resolved.colors.text }}
                fontSize="12"
              >
                S.
              </text>
              <text
                x="24"
                y={altoY + resolved.metrics.numeralBaselineOffset}
                textAnchor="middle"
                data-testid="preview-alto-label"
                style={{ fontFamily: resolved.fonts.bodyFont, fontWeight: 700, fill: resolved.colors.text }}
                fontSize="12"
              >
                A.
              </text>

              {/* System Bracket & Dynamic Measure Barlines */}
              <path
                d={`M ${bar0X - 6} ${barlineTopY} L ${bar0X - 11} ${barlineTopY} L ${bar0X - 11} ${barlineBottomY} L ${bar0X - 6} ${barlineBottomY}`}
                fill="none"
                stroke={resolved.colors.text}
                strokeWidth="1.2"
              />
              {[bar0X, bar1X, bar2X].map((bx, i) => (
                <line
                  key={i}
                  data-testid={`preview-barline-${i}`}
                  x1={bx}
                  y1={barlineTopY}
                  x2={bx}
                  y2={barlineBottomY}
                  stroke={resolved.colors.text}
                  strokeWidth="1.1"
                  opacity="0.85"
                />
              ))}
              {/* Final Double Barline */}
              <line
                data-testid="preview-barline-final"
                x1={bar3X}
                y1={barlineTopY}
                x2={bar3X}
                y2={barlineBottomY}
                stroke={resolved.colors.text}
                strokeWidth="1.1"
              />
              <line
                x1={bar3X + 4.5}
                y1={barlineTopY}
                x2={bar3X + 4.5}
                y2={barlineBottomY}
                stroke={resolved.colors.text}
                strokeWidth="3.2"
              />

              {/* ===== ROW 1: SOPRAN ===== */}
              {/* M1: 1˙ 1˙ (beamed) 7\ 6 */}
              {[
                { x: m1Xs[0], num: '1', oct: 1, syl: 'In -' },
                { x: m1Xs[1], num: '1', oct: 1, syl: 'do -' },
                { x: m1Xs[2], num: '7', oct: 0, acc: 'flat' as const, syl: 'ne -' },
                { x: m1Xs[3], num: '6', oct: 0, syl: 'sia' },
              ].map((n, idx) => (
                <g key={`s_m1_${idx}`}>
                  <text
                    x={n.x}
                    y={sopranoY + resolved.metrics.numeralBaselineOffset}
                    textAnchor="middle"
                    style={{
                      fontFamily: resolved.fonts.numeralFont,
                      fontWeight: resolved.metrics.numeralFontWeight,
                      fill: resolved.colors.text,
                    }}
                    fontSize={resolved.metrics.numeralFontSize}
                  >
                    {n.num}
                  </text>
                  {n.oct === 1 && (
                    <circle
                      data-testid={idx === 0 ? 'preview-upper-dot' : undefined}
                      cx={n.x}
                      cy={sopranoY - resolved.metrics.upperDotOffsetY}
                      r={resolved.metrics.dotRadius}
                      fill={resolved.colors.text}
                    />
                  )}
                  {n.acc === 'flat' && (
                    <line
                      x1={n.x - resolved.metrics.slashStartXOffset}
                      y1={sopranoY + resolved.metrics.slashStartYOffset}
                      x2={n.x - resolved.metrics.slashEndXOffset}
                      y2={sopranoY + resolved.metrics.slashEndYOffset}
                      stroke={resolved.colors.text}
                      strokeWidth={resolved.metrics.slashStrokeWidth}
                      strokeLinecap="round"
                    />
                  )}
                  <text
                    x={n.x}
                    y={sopranoY + lyricGap}
                    textAnchor="middle"
                    style={{ fontFamily: resolved.fonts.lyricFont, fill: resolved.colors.text }}
                    fontSize="10.5"
                  >
                    {n.syl}
                  </text>
                </g>
              ))}
              {/* Sopran Rhythm Beam over M1 note 1 & 2 */}
              <line
                data-testid="preview-beam-soprano"
                x1={m1Xs[0] - 8}
                y1={sopranoY - resolved.metrics.beamClearanceWithDot}
                x2={m1Xs[1] + 8}
                y2={sopranoY - resolved.metrics.beamClearanceWithDot}
                stroke={resolved.colors.text}
                strokeWidth={resolved.metrics.beamStrokeWidth}
              />

              {/* M2 Sopran: 5̸ . 3 0 */}
              <g>
                <text
                  x={m2Xs[0]}
                  y={sopranoY + resolved.metrics.numeralBaselineOffset}
                  textAnchor="middle"
                  style={{
                    fontFamily: resolved.fonts.numeralFont,
                    fontWeight: resolved.metrics.numeralFontWeight,
                    fill: resolved.colors.text,
                  }}
                  fontSize={resolved.metrics.numeralFontSize}
                >
                  5
                </text>
                <line
                  x1={m2Xs[0] + resolved.metrics.slashStartXOffset}
                  y1={sopranoY + resolved.metrics.slashStartYOffset}
                  x2={m2Xs[0] + resolved.metrics.slashEndXOffset}
                  y2={sopranoY + resolved.metrics.slashEndYOffset}
                  stroke={resolved.colors.text}
                  strokeWidth={resolved.metrics.slashStrokeWidth}
                  strokeLinecap="round"
                />
                <text
                  x={m2Xs[0]}
                  y={sopranoY + lyricGap}
                  textAnchor="middle"
                  style={{ fontFamily: resolved.fonts.lyricFont, fill: resolved.colors.text }}
                  fontSize="10.5"
                >
                  ta -
                </text>
              </g>
              <circle cx={m2Xs[1]} cy={sopranoY - 4} r="2.6" fill={resolved.colors.text} />
              <g>
                <text
                  x={m2Xs[2]}
                  y={sopranoY + resolved.metrics.numeralBaselineOffset}
                  textAnchor="middle"
                  style={{
                    fontFamily: resolved.fonts.numeralFont,
                    fontWeight: resolved.metrics.numeralFontWeight,
                    fill: resolved.colors.text,
                  }}
                  fontSize={resolved.metrics.numeralFontSize}
                >
                  3
                </text>
                <text
                  x={m2Xs[2]}
                  y={sopranoY + lyricGap}
                  textAnchor="middle"
                  style={{ fontFamily: resolved.fonts.lyricFont, fill: resolved.colors.text }}
                  fontSize="10.5"
                >
                  nah
                </text>
              </g>
              <text
                x={m2Xs[3]}
                y={sopranoY + resolved.metrics.numeralBaselineOffset}
                textAnchor="middle"
                style={{
                  fontFamily: resolved.fonts.numeralFont,
                  fontWeight: resolved.metrics.numeralFontWeight,
                  fill: resolved.colors.text,
                }}
                fontSize={resolved.metrics.numeralFontSize}
              >
                0
              </text>

              {/* M3 Sopran: 5̣ 1 */}
              {[
                { x: m3Xs[0], num: '5', oct: -1, syl: 'a -' },
                { x: m3Xs[1], num: '1', oct: 0, syl: 'ir' },
              ].map((n, idx) => (
                <g key={`s_m3_${idx}`}>
                  <text
                    x={n.x}
                    y={sopranoY + resolved.metrics.numeralBaselineOffset}
                    textAnchor="middle"
                    style={{
                      fontFamily: resolved.fonts.numeralFont,
                      fontWeight: resolved.metrics.numeralFontWeight,
                      fill: resolved.colors.text,
                    }}
                    fontSize={resolved.metrics.numeralFontSize}
                  >
                    {n.num}
                  </text>
                  {n.oct === -1 && (
                    <circle
                      data-testid="preview-lower-dot"
                      cx={n.x}
                      cy={sopranoY + resolved.metrics.lowerDotOffsetY}
                      r={resolved.metrics.dotRadius}
                      fill={resolved.colors.text}
                    />
                  )}
                  <text
                    x={n.x}
                    y={sopranoY + lyricGap}
                    textAnchor="middle"
                    style={{ fontFamily: resolved.fonts.lyricFont, fill: resolved.colors.text }}
                    fontSize="10.5"
                  >
                    {n.syl}
                  </text>
                </g>
              ))}

              {/* ===== ROW 2: ALTO (demonstrates SATB Track Density live!) ===== */}
              {[
                { x: m1Xs[0], num: '5', oct: -1 },
                { x: m1Xs[1], num: '5', oct: -1 },
                { x: m1Xs[2], num: '4', oct: 0 },
                { x: m1Xs[3], num: '4', oct: 0 },
                { x: m2Xs[0], num: '2', oct: 0 },
                { x: m2Xs[2], num: '1', oct: 0 },
                { x: m2Xs[3], num: '0', oct: 0 },
                { x: m3Xs[0], num: '7', oct: -1 },
                { x: m3Xs[1], num: '5', oct: -1 },
              ].map((n, idx) => (
                <g key={`a_n_${idx}`}>
                  <text
                    x={n.x}
                    y={altoY + resolved.metrics.numeralBaselineOffset}
                    textAnchor="middle"
                    style={{
                      fontFamily: resolved.fonts.numeralFont,
                      fontWeight: resolved.metrics.numeralFontWeight,
                      fill: resolved.colors.text,
                    }}
                    fontSize={resolved.metrics.numeralFontSize}
                  >
                    {n.num}
                  </text>
                  {n.oct === -1 && (
                    <circle
                      cx={n.x}
                      cy={altoY + resolved.metrics.lowerDotOffsetY}
                      r={resolved.metrics.dotRadius}
                      fill={resolved.colors.text}
                    />
                  )}
                </g>
              ))}
              <circle cx={m2Xs[1]} cy={altoY - 4} r="2.6" fill={resolved.colors.text} />
              {/* Alto Double Rhythm Beam over M1 note 1 & 2 */}
              <line
                x1={m1Xs[0] - 8}
                y1={altoY - resolved.metrics.beamClearanceWithoutDot}
                x2={m1Xs[1] + 8}
                y2={altoY - resolved.metrics.beamClearanceWithoutDot}
                stroke={resolved.colors.text}
                strokeWidth={resolved.metrics.beamStrokeWidth}
              />
              <line
                x1={m1Xs[0] - 8}
                y1={altoY - resolved.metrics.beamClearanceWithoutDot - 4}
                x2={m1Xs[1] + 8}
                y2={altoY - resolved.metrics.beamClearanceWithoutDot - 4}
                stroke={resolved.colors.text}
                strokeWidth={Math.max(1.2, resolved.metrics.beamStrokeWidth - 0.2)}
              />
            </svg>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Section 1: Typography Presets Selection Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
                Prasetel Tipografi Not Angka
              </label>
              <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
                5 Gaya Terkalibrasi Presisi
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.values(TYPOGRAPHY_PRESETS).map((preset) => {
                const isSelected = selectedPreset === preset.id;
                return (
                  <div
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`cursor-pointer rounded-md p-3.5 border transition-colors text-left relative flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#FAF9F6] dark:bg-[#222227] border-[#1E4E79] dark:border-[#60A5FA] ring-1 ring-[#1E4E79]/30 dark:ring-[#60A5FA]/30'
                        : 'bg-white dark:bg-[#18181C] border-[#DCD9D0] dark:border-[#2C2C32] hover:bg-[#FAF9F6] dark:hover:bg-[#222227] hover:border-[#B8B4A8] dark:hover:border-[#3F3F48]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {preset.name}
                        </h3>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-[#1E4E79] dark:bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-[#1E4E79] dark:text-[#60A5FA] font-medium mb-1.5">
                        {preset.badge}
                      </div>

                      <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] line-clamp-2 leading-relaxed mb-2.5">
                        {preset.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#ECEAE3] dark:border-[#26262C] flex items-center justify-between text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                      <span className="font-mono truncate max-w-[170px]">
                        {preset.fonts.numeralFont.replace(/['"]/g, '').split(',')[0]}
                      </span>
                      <span className="font-medium text-[#57534E] dark:text-[#D4D4D8]">{preset.defaultPaperTone}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live preview moved to pinned header strip above so every control updates visibly without scrolling */}

          {/* Section 3: Fine-Tuning Aesthetic Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[#E7E4DC] dark:border-[#2C2C32]">
            {/* Tone & Paper Texture */}
            <div>
              <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-2.5 block">
                Nuansa & Warna Kertas Partitur
              </label>
              <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md divide-y divide-[#ECEAE3] dark:divide-[#26262C] overflow-hidden bg-white dark:bg-[#18181C]">
                {Object.values(PAPER_TONE_CONFIGS).map((tone) => {
                  const isToneSelected = paperTone === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setPaperTone(tone.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isToneSelected
                          ? 'bg-[#FAF9F6] dark:bg-[#222227]'
                          : 'bg-white dark:bg-[#18181C] hover:bg-[#FAF9F6]/60 dark:hover:bg-[#222227]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-5 h-5 rounded border border-[#CBC7BC] dark:border-[#3F3F48] shrink-0"
                          style={{ backgroundColor: tone.bg }}
                        />
                        <div>
                          <div className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">{tone.name}</div>
                          <div className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">{tone.description}</div>
                        </div>
                      </div>
                      {isToneSelected && <Check className="w-4 h-4 text-[#1E4E79] dark:text-[#60A5FA] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fine Alignment & Optical Controls */}
            <div className="space-y-4">
              {/* Beam Weight */}
              <div>
                <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5 block">
                  Ketebalan Garis Nilai Nada (Rhythm Beams)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'thin', label: 'Halus (1.4px)' },
                    { id: 'standard', label: 'Standar (1.8px)' },
                    { id: 'bold', label: 'Tegas (2.2px)' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setBeamWeight(item.id as BeamStrokeWeight)}
                      className={`py-1.5 px-2 text-xs font-medium rounded border text-center transition-colors cursor-pointer ${
                        beamWeight === item.id
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Numeral Font Size */}
              <div>
                <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5 block">
                  Ukuran Angka Not Angka
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'compact', label: 'Kompak (16px)' },
                    { id: 'standard', label: 'Standar (18px)' },
                    { id: 'large', label: 'Jelas (20px)' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setNumeralSize(item.id as NumeralFontSize)}
                      className={`py-1.5 px-2 text-xs font-medium rounded border text-center transition-colors cursor-pointer ${
                        numeralSize === item.id
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Octave Dot Distance */}
              <div>
                <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5 block">
                  Jarak Titik Oktaf Atas & Bawah
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'tight', label: 'Rapat' },
                    { id: 'balanced', label: 'Seimbang (Otomatis)' },
                    { id: 'spacious', label: 'Longgar' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDotDistance(item.id as OctaveDotDistance)}
                      className={`py-1.5 px-2 text-xs font-medium rounded border text-center transition-colors cursor-pointer ${
                        dotDistance === item.id
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Track Row Spacing */}
              <div>
                <label className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5 block">
                  Kerapatan Antar Jalur Suara SATB
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'compact', label: 'Rapat (64px)' },
                    { id: 'comfortable', label: 'Nyaman (72px)' },
                    { id: 'spacious', label: 'Lega (84px)' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTrackDensity(item.id as TrackRowDensity)}
                      className={`py-1.5 px-2 text-xs font-medium rounded border text-center transition-colors cursor-pointer ${
                        trackDensity === item.id
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Smart Layout Engine Toggle & Mode */}
              <div className="pt-3 border-t border-[#E7E4DC] dark:border-[#2C2C32] space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Mesin Tata Letak Cerdas (Smart Layout)
                    </div>
                    <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
                      Optimasi lebar birama dan jarak antar not otomatis mencegah tabrakan huruf & lirik
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSmartLayoutEnabled((prev) => !prev)}
                    aria-label="Aktifkan Smart Layout"
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors shrink-0 cursor-pointer ${
                      smartLayoutEnabled
                        ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white border-[#1E4E79] dark:border-[#2563EB]'
                        : 'bg-white dark:bg-[#222227] text-[#57534E] dark:text-[#A1A1AA] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                    }`}
                  >
                    {smartLayoutEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                {smartLayoutEnabled && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'balanced', label: 'Seimbang' },
                      { id: 'automatic', label: 'Otomatis' },
                      { id: 'spacious', label: 'Lega' },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSmartLayoutMode(mode.id as 'automatic' | 'balanced' | 'spacious')}
                        className={`py-1.5 px-2 text-[11px] font-medium rounded border text-center transition-colors cursor-pointer ${
                          smartLayoutMode === mode.id
                            ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                            : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A]">
          <button
            type="button"
            onClick={handleResetToPresetDefaults}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Kembalikan ke Nilai Standar Prasetel</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] rounded transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-[#FAF9F6] dark:text-[#18181B] bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] rounded transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Terapkan Estetika Partitur</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
