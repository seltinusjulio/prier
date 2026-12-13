import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PlaybackEngineMode,
  ScoreData,
  TrackVocalSettings,
  VocalLanguage,
} from '../types/music';
import {
  extractTrackPhonemeTimeline,
  getVocalLanguageLabel,
} from '../utils/phonemeEngine';
import {
  computeScoreVocalFingerprint,
  exportToDiffSingerDs,
  exportToOpenUtauUstx,
} from '../utils/vocalExporter';
import {
  isTauriRuntime,
  saveTextFile,
  triggerBrowserDownload,
} from '../utils/fileBridge';
import {
  CliRenderConfig,
  formatBytesCompact,
  formatShortSha256,
  loadCliRenderConfig,
  loadVoicebankRegistry,
  saveCliRenderConfig,
  scanLocalVoicebanksFolder,
  validateHumanAudioFile,
  VoicebankRegistryState,
} from '../utils/voicebankBridge';
import {
  GeneratedVocalQualityClip,
  getScoreNotationLines,
  renderFullSongVocalWav,
  renderFullSongVocalWavHybrid,
  renderVocalQualityClip,
  renderVocalQualityClipHybrid,
} from '../utils/vocalQualityTest';
import {
  base64ToUint8Array,
  CliEngineKind,
  CliRenderProgressEvent,
  invokeRustCancelCliVocalRender,
  invokeRustRunCliVocalRender,
  invokeRustValidateCliExecutable,
  listenCliRenderProgress,
  pickLocalCliExecutable,
  pickOutputWavPath,
} from '../utils/rustBackendBridge';
import { audioEngine } from '../utils/audioSynth';
import {
  X,
  Mic,
  Volume2,
  Download,
  Upload,
  FolderOpen,
  Trash2,
  Play,
  Square,
  Activity,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Terminal,
  ShieldCheck,
} from 'lucide-react';

interface VocalStudioModalProps {
  isOpen: boolean;
  initialTab?: 'phonemes' | 'quality' | 'human';
  onClose: () => void;
  score: ScoreData;
  activeTrackId: string;
  playbackMode: PlaybackEngineMode;
  onChangePlaybackMode: (mode: PlaybackEngineMode) => void;
  vocalLanguage: VocalLanguage;
  onChangeVocalLanguage: (lang: VocalLanguage) => void;
  onUpdateTrackVocalSettings: (trackId: string, patch: Partial<TrackVocalSettings>) => void;
  humanAudioFingerprint: string | null;
  onHumanAudioChanged: (fingerprint: string | null) => void;
  onPlayScore: () => void;
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const VocalStudioModal: React.FC<VocalStudioModalProps> = (props) => {
  if (!props.isOpen) return null;
  return (
    <VocalStudioModalContent
      key={`${props.initialTab ?? 'phonemes'}_${props.activeTrackId}`}
      {...props}
    />
  );
};

const VocalStudioModalContent: React.FC<VocalStudioModalProps> = ({
  initialTab = 'phonemes',
  onClose,
  score,
  activeTrackId,
  playbackMode,
  onChangePlaybackMode,
  vocalLanguage,
  onChangeVocalLanguage,
  onUpdateTrackVocalSettings,
  humanAudioFingerprint,
  onHumanAudioChanged,
  onPlayScore,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'phonemes' | 'quality' | 'human'>(initialTab);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(activeTrackId);
  const [uploadTargetTrackId, setUploadTargetTrackId] = useState<string>('mix');
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [isScanningFolder, setIsScanningFolder] = useState<boolean>(false);
  const [registry, setRegistry] = useState<VoicebankRegistryState>(() => loadVoicebankRegistry());
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [stemRefreshTick, setStemRefreshTick] = useState(0);

  // Vocal Quality Check (1-line clip validation) & Full-Song WAV state
  const [qualityLineIndex, setQualityLineIndex] = useState<number>(0);
  const [qualityTrackScope, setQualityTrackScope] = useState<string>('satb');
  const [qualityClip, setQualityClip] = useState<GeneratedVocalQualityClip | null>(null);
  const [isGeneratingQualityClip, setIsGeneratingQualityClip] = useState<boolean>(false);
  const [isRenderingFullWav, setIsRenderingFullWav] = useState<boolean>(false);
  const [isPlayingQualityClip, setIsPlayingQualityClip] = useState<boolean>(false);
  const qualityClipUrlRef = useRef<string | null>(null);

  // Local CLI Human-Vocal Render (Rust native pipeline) state
  const [cliConfig, setCliConfig] = useState<CliRenderConfig>(() => loadCliRenderConfig());
  const [isRunningCliRender, setIsRunningCliRender] = useState<boolean>(false);
  const [cliProgress, setCliProgress] = useState<CliRenderProgressEvent | null>(null);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (qualityClipUrlRef.current) {
        URL.revokeObjectURL(qualityClipUrlRef.current);
        qualityClipUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    let unlistenFn: (() => void) | null = null;
    void listenCliRenderProgress((ev) => {
      if (active) {
        setCliProgress(ev);
      }
    }).then((fn) => {
      if (active) {
        unlistenFn = fn;
      } else {
        fn();
      }
    });
    return () => {
      active = false;
      unlistenFn?.();
    };
  }, []);

  const notationLines = useMemo(() => getScoreNotationLines(score), [score]);
  const safeQualityLineIndex =
    notationLines.length > 0
      ? Math.min(qualityLineIndex, notationLines.length - 1)
      : 0;
  const activeQualityLine = notationLines[safeQualityLineIndex] ?? null;

  const beatsPerMeasure = score.metadata.timeSignature?.beats || 4;
  const inspectedTrack =
    score.tracks.find((t) => t.id === selectedTrackId) || score.tracks[0];

  const phonemeTimeline = useMemo(
    () =>
      inspectedTrack
        ? extractTrackPhonemeTimeline(inspectedTrack, beatsPerMeasure, vocalLanguage)
        : [],
    [inspectedTrack, beatsPerMeasure, vocalLanguage]
  );

  const scoreStats = useMemo(() => {
    let totalNotes = 0;
    let totalSyllables = 0;
    score.tracks.forEach((trk) => {
      const events = extractTrackPhonemeTimeline(trk, beatsPerMeasure, vocalLanguage);
      totalNotes += events.length;
      totalSyllables += events.filter((e) => !e.analysis.isMelisma).length;
    });
    return { totalNotes, totalSyllables };
  }, [score.tracks, beatsPerMeasure, vocalLanguage]);

  const currentFingerprint = useMemo(
    () => computeScoreVocalFingerprint(score, vocalLanguage),
    [score, vocalLanguage]
  );

  // Read stems from audioEngine (tick triggers refresh after load/delete)
  const loadedStems = useMemo(() => {
    void stemRefreshTick;
    return audioEngine.getLoadedHumanVocalStems();
  }, [stemRefreshTick]);

  const isHumanAudioStale =
    loadedStems.length > 0 &&
    humanAudioFingerprint !== null &&
    humanAudioFingerprint !== currentFingerprint;

  const trackVocalSettings: TrackVocalSettings =
    score.metadata.vocalConfig?.trackSettings?.[inspectedTrack.id] || {};
  const slugTitle = (score.metadata.title || 'partitur').toLowerCase().replace(/\s+/g, '_');

  const showFeedback = (msg: string, tone: 'info' | 'success' | 'error' = 'success') => {
    if (tone === 'error') {
      setLocalError(msg);
      setLocalSuccess(null);
    } else {
      setLocalSuccess(msg);
      setLocalError(null);
    }
    onNotify?.(msg, tone);
  };

  const handleExportUstx = () => {
    const content = exportToOpenUtauUstx(score, vocalLanguage);
    const fileName = `${slugTitle}_satb.ustx`;
    if (!isTauriRuntime()) {
      triggerBrowserDownload(fileName, content, 'application/x-yaml;charset=utf-8');
      showFeedback('Proyek OpenUTAU (.ustx) berhasil diunduh.', 'success');
      return;
    }
    void saveTextFile({
      defaultFileName: fileName,
      content,
      mimeType: 'application/x-yaml;charset=utf-8',
      filterName: 'OpenUTAU Project',
      extensions: ['ustx'],
    })
      .then((res) => {
        if (res === 'saved') {
          showFeedback('Proyek OpenUTAU (.ustx) berhasil disimpan.', 'success');
        }
      })
      .catch(() => {
        showFeedback('Gagal menyimpan berkas OpenUTAU (.ustx).', 'error');
      });
  };

  const handleExportDiffSinger = () => {
    const content = exportToDiffSingerDs(score, vocalLanguage);
    const fileName = `${slugTitle}_diffsinger.ds`;
    if (!isTauriRuntime()) {
      triggerBrowserDownload(fileName, content, 'application/json;charset=utf-8');
      showFeedback('Skor DiffSinger (.ds) berhasil diunduh.', 'success');
      return;
    }
    void saveTextFile({
      defaultFileName: fileName,
      content,
      mimeType: 'application/json;charset=utf-8',
      filterName: 'DiffSinger Score',
      extensions: ['ds', 'json'],
    })
      .then((res) => {
        if (res === 'saved') {
          showFeedback('Skor DiffSinger (.ds) berhasil disimpan.', 'success');
        }
      })
      .catch(() => {
        showFeedback('Gagal menyimpan berkas DiffSinger (.ds).', 'error');
      });
  };

  const handleAuditionTrack = () => {
    if (phonemeTimeline.length === 0) {
      showFeedback('Jalur ini belum memiliki not bernada untuk diuji dengar.', 'error');
      return;
    }
    audioEngine.auditionTrackVocals(score, inspectedTrack.id, vocalLanguage);
    showFeedback(
      `Memutar pratinjau vokal formant ${inspectedTrack.name} (${getVocalLanguageLabel(vocalLanguage)}).`,
      'info'
    );
  };

  const handleScanVoicebanks = async () => {
    if (!isTauriRuntime()) {
      showFeedback(
        'Pemindaian folder paket suara otomatis tersedia di aplikasi Windows portabel (.exe).',
        'info'
      );
      return;
    }
    setIsScanningFolder(true);
    setLocalError(null);
    try {
      const scanned = await scanLocalVoicebanksFolder();
      if (scanned) {
        setRegistry(scanned);
        const engineTag = scanned.scanEngine === 'rust-native' ? ' (Rust + SHA-256)' : '';
        showFeedback(
          `${scanned.voicebanks.length} paket suara DiffSinger terdeteksi di folder lokal${engineTag}.`,
          'success'
        );
      }
    } catch {
      showFeedback('Gagal memindai folder paket suara lokal.', 'error');
    } finally {
      setIsScanningFolder(false);
    }
  };

  const updateCliConfig = (patch: Partial<CliRenderConfig>) => {
    setCliConfig((prev) => {
      const next = { ...prev, ...patch };
      saveCliRenderConfig(next);
      return next;
    });
  };

  const handleBrowseCliExecutable = async () => {
    if (!isTauriRuntime()) {
      showFeedback(
        'Pemilihan eksekusi CLI lokal otomatis tersedia di aplikasi desktop Tauri (.exe).',
        'info'
      );
      return;
    }
    try {
      const picked = await pickLocalCliExecutable();
      if (!picked) return;
      const check = await invokeRustValidateCliExecutable(picked);
      if (check && !check.valid) {
        showFeedback(check.message, 'error');
        return;
      }
      updateCliConfig({ executablePath: check?.canonicalPath ?? picked });
      showFeedback(
        check?.message || 'Berkas eksekusi CLI lokal berhasil dipilih.',
        'success'
      );
    } catch {
      showFeedback('Gagal memilih berkas eksekusi CLI lokal.', 'error');
    }
  };

  const handleRunCliRender = async () => {
    if (!isTauriRuntime()) {
      showFeedback(
        'Eksekusi render CLI OpenUTAU/DiffSinger langsung berjalan di aplikasi desktop Tauri. Di browser web, gunakan tombol ekspor .ustx/.ds lalu unggah hasil .wav.',
        'info'
      );
      return;
    }

    const exePath = cliConfig.executablePath.trim();
    if (!exePath) {
      showFeedback('Pilih lokasi berkas eksekusi OpenUTAU atau DiffSinger terlebih dahulu.', 'error');
      return;
    }

    setIsRunningCliRender(true);
    setLocalError(null);
    setCliProgress({
      stage: 'preparing',
      progressPercent: 5,
      message: 'Menyiapkan proyek partitur untuk render CLI...',
    });

    try {
      const isDiffSinger = cliConfig.engine === 'diffsinger';
      const projectContent = isDiffSinger
        ? exportToDiffSingerDs(score, vocalLanguage)
        : exportToOpenUtauUstx(score, vocalLanguage);
      const projectFileName = isDiffSinger
        ? `${slugTitle}_diffsinger.ds`
        : `${slugTitle}_satb.ustx`;
      const outputFileName = `${slugTitle}_human_vocal.wav`;

      const rendered = await invokeRustRunCliVocalRender({
        engine: cliConfig.engine,
        executablePath: exePath,
        voicebankPath: cliConfig.selectedVoicebankPath || null,
        projectFileName,
        projectContent,
        outputFileName,
      });

      if (!rendered) {
        showFeedback('Backend native Rust tidak tersedia pada lingkungan ini.', 'error');
        return;
      }

      const wavBytes = base64ToUint8Array(rendered.wavBase64);
      const arrayBuf = wavBytes.buffer.slice(
        wavBytes.byteOffset,
        wavBytes.byteOffset + wavBytes.byteLength
      ) as ArrayBuffer;
      const info = await audioEngine.loadHumanVocalAudio(arrayBuf, rendered.fileName, 'mix');
      setStemRefreshTick((t) => t + 1);
      onHumanAudioChanged(currentFingerprint);
      onChangePlaybackMode('vocal-human');
      showFeedback(
        `Render suara manusia selesai (${info.durationSeconds.toFixed(1)} dtk, ${rendered.renderTimeMs} ms) dan langsung dimuat sinkron.`,
        'success'
      );
    } catch (err) {
      const msg =
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Render suara manusia via CLI gagal.';
      showFeedback(msg, 'error');
    } finally {
      setIsRunningCliRender(false);
    }
  };

  const handleCancelCliRender = async () => {
    if (!isTauriRuntime()) return;
    try {
      await invokeRustCancelCliVocalRender();
      showFeedback('Permintaan pembatalan render CLI dikirim.', 'info');
    } catch {
      showFeedback('Gagal membatalkan proses render CLI.', 'error');
    }
  };

  const handleAudioFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationError = validateHumanAudioFile(file);
    if (validationError) {
      showFeedback(validationError, 'error');
      return;
    }

    setIsLoadingAudio(true);
    setLocalError(null);
    try {
      const buffer = await file.arrayBuffer();
      const info = await audioEngine.loadHumanVocalAudio(buffer, file.name, uploadTargetTrackId);
      setStemRefreshTick((t) => t + 1);
      onHumanAudioChanged(currentFingerprint);
      onChangePlaybackMode('vocal-human');
      showFeedback(
        `Audio suara manusia dimuat (${info.fileName}, ${info.durationSeconds.toFixed(1)} dtk).`,
        'success'
      );
    } catch {
      showFeedback(
        'Berkas audio tidak dapat didekode. Pastikan berkas .wav/.mp3 valid dan tidak rusak.',
        'error'
      );
    } finally {
      setIsLoadingAudio(false);
    }
  };

  const handleRemoveStem = (trackId: string) => {
    audioEngine.clearHumanVocalAudio(trackId);
    setStemRefreshTick((t) => t + 1);
    if (!audioEngine.hasHumanVocalAudio()) {
      onHumanAudioChanged(null);
      if (playbackMode === 'vocal-human') {
        onChangePlaybackMode('vocal-formant');
      }
    }
    showFeedback('Audio suara manusia telah dihapus dari sesi.', 'info');
  };

  const applyGeneratedQualityClip = (generated: GeneratedVocalQualityClip) => {
    if (qualityClipUrlRef.current) {
      URL.revokeObjectURL(qualityClipUrlRef.current);
    }
    qualityClipUrlRef.current = URL.createObjectURL(generated.wavBlob);
    setQualityClip(generated);

    const statusText =
      generated.report.status === 'passed'
        ? 'Lolos validasi stabilitas — siap untuk render seluruh lagu.'
        : generated.report.status === 'warning'
          ? 'Klip berhasil dibuat dengan catatan peringatan (periksa detail di bawah).'
          : 'Klip mendeteksi gangguan stabilitas sinyal (periksa detail di bawah).';
    const engineLabel = generated.report.engineUsed === 'rust-native' ? ' [Rust]' : '';
    showFeedback(
      `Klip uji ${generated.report.line.label} (${generated.report.durationSeconds.toFixed(1)} dtk)${engineLabel} selesai: ${statusText}`,
      generated.report.status === 'failed' ? 'error' : 'success'
    );
  };

  const handleGenerateQualityClip = () => {
    audioEngine.stop();
    setIsPlayingQualityClip(false);

    if (!isTauriRuntime()) {
      try {
        const generated = renderVocalQualityClip(score, {
          lineIndex: safeQualityLineIndex,
          trackScope: qualityTrackScope,
          language: vocalLanguage,
        });
        applyGeneratedQualityClip(generated);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membuat klip uji kualitas vokal.';
        showFeedback(msg, 'error');
      }
      return;
    }

    setIsGeneratingQualityClip(true);
    void renderVocalQualityClipHybrid(score, {
      lineIndex: safeQualityLineIndex,
      trackScope: qualityTrackScope,
      language: vocalLanguage,
    })
      .then((generated) => {
        applyGeneratedQualityClip(generated);
      })
      .catch((err) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membuat klip uji kualitas vokal.';
        showFeedback(msg, 'error');
      })
      .finally(() => {
        setIsGeneratingQualityClip(false);
      });
  };

  const handleRenderFullSongWav = async () => {
    audioEngine.stop();
    setIsPlayingQualityClip(false);
    const defaultName = `${slugTitle}_vokal_satb_44khz.wav`;

    if (!isTauriRuntime()) {
      try {
        const fullClip = renderFullSongVocalWav(score, {
          trackScope: qualityTrackScope,
          language: vocalLanguage,
        });
        const url = URL.createObjectURL(fullClip.wavBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = defaultName;
        a.click();
        URL.revokeObjectURL(url);
        showFeedback(
          `Render lagu penuh 44.1 kHz (${fullClip.report.durationSeconds.toFixed(1)} dtk) berhasil diunduh (.wav).`,
          'success'
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal merender lagu penuh ke WAV.';
        showFeedback(msg, 'error');
      }
      return;
    }

    setIsRenderingFullWav(true);
    try {
      const outputPath = await pickOutputWavPath(defaultName);
      if (!outputPath) {
        setIsRenderingFullWav(false);
        return;
      }
      const fullClip = await renderFullSongVocalWavHybrid(score, {
        trackScope: qualityTrackScope,
        language: vocalLanguage,
        outputPath,
      });
      showFeedback(
        `Render Rust 44.1 kHz selesai (${fullClip.report.durationSeconds.toFixed(1)} dtk, ${fullClip.report.renderTimeMs} ms) dan tersimpan ke berkas WAV.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal merender lagu penuh ke WAV.';
      showFeedback(msg, 'error');
    } finally {
      setIsRenderingFullWav(false);
    }
  };

  const handleTogglePlayQualityClip = () => {
    if (!qualityClip) return;
    if (isPlayingQualityClip) {
      audioEngine.stop();
      setIsPlayingQualityClip(false);
      return;
    }

    const started = audioEngine.playPcmPreview(
      qualityClip.samples,
      qualityClip.sampleRate,
      () => {
        setIsPlayingQualityClip(false);
      }
    );
    if (started) {
      setIsPlayingQualityClip(true);
    } else {
      showFeedback('Mesin audio browser tidak tersedia untuk memutar klip uji.', 'error');
    }
  };

  const handleDownloadQualityClip = () => {
    if (!qualityClip) return;
    const url = qualityClipUrlRef.current || URL.createObjectURL(qualityClip.wavBlob);
    qualityClipUrlRef.current = url;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugTitle}_uji_baris_${qualityClip.report.line.lineIndex + 1}.wav`;
    a.click();
    showFeedback(
      `Klip audio uji (${qualityClip.report.line.label}) berhasil diunduh (.wav).`,
      'success'
    );
  };

  const getTrackLabel = (trackId: string) => {
    if (trackId === 'mix') return 'Campuran Paduan Suara (SATB)';
    if (trackId === 'satb') return 'Semua Jalur SATB (Paduan Suara)';
    return score.tracks.find((t) => t.id === trackId)?.name || trackId;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Studio Vokal Offline"
        className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden text-[#18181B] dark:text-[#F4F4F5]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Studio Vokal Bernyanyi (100% Offline)
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{getVocalLanguageLabel(vocalLanguage)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{score.tracks.length} jalur SATB</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{scoreStats.totalSyllables} suku kata</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Studio Vokal"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272E] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-6 pt-3 pb-2.5 bg-[#FAF9F6] dark:bg-[#16161A] border-b border-[#E7E4DC] dark:border-[#2C2C32] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded">
            <button
              type="button"
              onClick={() => setActiveTab('phonemes')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'phonemes'
                  ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs'
                  : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              Vokal Cepat & Fonem
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quality')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'quality'
                  ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs'
                  : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              Uji Kualitas Vokal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('human')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'human'
                  ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs'
                  : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              Suara Manusia (DiffSinger / OpenUTAU)
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onChangePlaybackMode(loadedStems.length > 0 && activeTab === 'human' ? 'vocal-human' : 'vocal-formant');
              onPlayScore();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1E4E79] dark:bg-[#2563EB] hover:bg-[#173D60] dark:hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Putar Partitur</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {(localError || localSuccess) && (
          <div
            role={localError ? 'alert' : 'status'}
            className={`mx-6 mt-3 px-3 py-2 rounded border text-xs flex items-center gap-2 shrink-0 ${
              localError
                ? 'bg-[#FEF2F2] dark:bg-[#2B1416] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                : 'bg-[#F0FDF4] dark:bg-[#11261B] border-[#BBF7D0] dark:border-[#14532D] text-[#166534] dark:text-[#86EFAC]'
            }`}
          >
            {localError ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626] dark:text-[#F87171]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
            )}
            <span>{localError || localSuccess}</span>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {activeTab === 'phonemes' ? (
            <>
              {/* Language & Voice Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[#ECEAE3] dark:border-[#26262C]">
                <div>
                  <label className="block text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5">
                    Bahasa Pelafalan Syair
                  </label>
                  <div className="flex items-center gap-1 bg-[#F5F3EE] dark:bg-[#111114] p-1 rounded border border-[#DCD9D0] dark:border-[#2C2C32]">
                    {(
                      [
                        { id: 'id', label: 'Indonesia' },
                        { id: 'la', label: 'Latin' },
                        { id: 'en', label: 'Inggris' },
                      ] as Array<{ id: VocalLanguage; label: string }>
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => onChangeVocalLanguage(lang.id)}
                        className={`flex-1 px-2.5 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          vocalLanguage === lang.id
                            ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs'
                            : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5">
                    Jalur Suara SATB
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Pilih Jalur Suara"
                      value={inspectedTrack.id}
                      onChange={(e) => setSelectedTrackId(e.target.value)}
                      className="flex-1 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    >
                      {score.tracks.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          {trk.name} ({trk.shortName})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAuditionTrack}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FAF9F6] dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                      <span>Uji Vokal</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Per-Track Formant & Voicebank Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-[#ECEAE3] dark:border-[#26262C]">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#44403C] dark:text-[#D4D4D8]">Kecerahan Vokal</span>
                    <span className="font-mono tabular-nums text-[#78716C] dark:text-[#9CA3AF]">
                      {Math.round((trackVocalSettings.brightness ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Kecerahan Vokal"
                    min="-1"
                    max="1"
                    step="0.1"
                    value={trackVocalSettings.brightness ?? 0}
                    onChange={(e) =>
                      onUpdateTrackVocalSettings(inspectedTrack.id, {
                        brightness: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 bg-[#DCD9D0] dark:bg-[#34343C] rounded appearance-none cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#44403C] dark:text-[#D4D4D8]">Vibrato Halus</span>
                    <span className="font-mono tabular-nums text-[#78716C] dark:text-[#9CA3AF]">
                      {Math.round((trackVocalSettings.vibratoDepth ?? 0.35) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Vibrato Halus"
                    min="0"
                    max="1"
                    step="0.05"
                    value={trackVocalSettings.vibratoDepth ?? 0.35}
                    onChange={(e) =>
                      onUpdateTrackVocalSettings(inspectedTrack.id, {
                        vibratoDepth: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 bg-[#DCD9D0] dark:bg-[#34343C] rounded appearance-none cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1">
                    Nama Paket Suara (Ekspor)
                  </label>
                  <input
                    type="text"
                    aria-label="Nama Paket Suara"
                    placeholder={`DiffSinger_${inspectedTrack.name}`}
                    value={trackVocalSettings.voicebankName ?? ''}
                    onChange={(e) =>
                      onUpdateTrackVocalSettings(inspectedTrack.id, {
                        voicebankName: e.target.value,
                      })
                    }
                    className="w-full bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1 text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] dark:placeholder-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  />
                </div>
              </div>

              {/* Phoneme Inspection Table */}
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Pemetaan Suku Kata & Fonem — {inspectedTrack.name}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-[#78716C] dark:text-[#9CA3AF]">
                    {phonemeTimeline.length} not bernada
                  </span>
                </div>

                {phonemeTimeline.length === 0 ? (
                  <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md p-6 text-center bg-[#FAF9F6] dark:bg-[#16161A]">
                    <p className="text-xs font-medium text-[#44403C] dark:text-[#D4D4D8]">
                      Belum ada not bernada pada jalur {inspectedTrack.name}.
                    </p>
                    <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-1">
                      Tambahkan not di Kanvas Partitur atau Piano Roll lalu masukkan syair lewat menu Lirik (L).
                    </p>
                  </div>
                ) : (
                  <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md overflow-hidden">
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#FAF9F6] dark:bg-[#16161A] border-b border-[#DCD9D0] dark:border-[#2C2C32] text-[11px] text-[#57534E] dark:text-[#A1A1AA] sticky top-0">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Birama</th>
                            <th className="py-2 px-3 font-semibold">Suku Kata</th>
                            <th className="py-2 px-3 font-semibold">Inti Vokal</th>
                            <th className="py-2 px-3 font-semibold">Fonem Standar</th>
                            <th className="py-2 px-3 font-semibold text-right">Durasi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEAE3] dark:divide-[#26262C]">
                          {phonemeTimeline.slice(0, 60).map((ev) => (
                            <tr key={ev.noteId} className="hover:bg-[#FAF9F6] dark:hover:bg-[#222227]">
                              <td className="py-1.5 px-3 font-mono tabular-nums text-[#57534E] dark:text-[#A1A1AA]">
                                {ev.measureNumber}
                              </td>
                              <td className="py-1.5 px-3 font-medium text-[#18181B] dark:text-[#F4F4F5]">
                                {ev.analysis.isMelisma ? '— (melisma)' : ev.analysis.cleanText}
                              </td>
                              <td className="py-1.5 px-3 font-mono text-[#1E4E79] dark:text-[#60A5FA]">
                                /{ev.analysis.vowel}
                                {ev.analysis.secondaryVowel ? `→${ev.analysis.secondaryVowel}` : ''}/
                              </td>
                              <td className="py-1.5 px-3 font-mono text-[#44403C] dark:text-[#D4D4D8]">
                                {ev.analysis.phonemes.join(' ')}
                              </td>
                              <td className="py-1.5 px-3 font-mono tabular-nums text-right text-[#57534E] dark:text-[#A1A1AA]">
                                {ev.durationBeats.toFixed(2)} ketuk
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : activeTab === 'quality' ? (
            <>
              {/* Step 1: Select 1 Notation Line & Voice Scope */}
              <div className="pb-4 border-b border-[#ECEAE3] dark:border-[#26262C] space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Validasi Stabilitas Vokal (Sampel 1 Baris Notasi)
                  </h3>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                    Buat klip audio pendek dari satu baris notasi untuk memeriksa kestabilan sinyal DSP, ruang dinamika (anti-clipping), pelafalan fonem, dan keseimbangan suara sebelum merender seluruh lagu.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="vocal-quality-line-select"
                      className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1"
                    >
                      Pilih Baris Notasi (1 Baris = 4 Birama)
                    </label>
                    <select
                      id="vocal-quality-line-select"
                      aria-label="Pilih Baris Notasi Uji"
                      value={safeQualityLineIndex}
                      onChange={(e) => setQualityLineIndex(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    >
                      {notationLines.map((line) => (
                        <option key={line.lineIndex} value={line.lineIndex}>
                          {line.label} · {line.totalNotes} not
                        </option>
                      ))}
                    </select>
                    {activeQualityLine && (
                      <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-1 truncate">
                        Syair: <span className="italic text-[#44403C] dark:text-[#D4D4D8]">{activeQualityLine.lyricPreview}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="vocal-quality-scope-select"
                      className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1"
                    >
                      Cakupan Suara Uji
                    </label>
                    <select
                      id="vocal-quality-scope-select"
                      aria-label="Pilih Cakupan Suara Uji"
                      value={qualityTrackScope}
                      onChange={(e) => setQualityTrackScope(e.target.value)}
                      className="w-full bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    >
                      <option value="satb">Semua Jalur SATB (Paduan Suara)</option>
                      {score.tracks.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          Hanya {trk.name} ({trk.shortName})
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-1 font-mono tabular-nums">
                      {getVocalLanguageLabel(vocalLanguage)} · {score.metadata.bpm} BPM · 22.05 kHz WAV
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateQualityClip}
                      disabled={isGeneratingQualityClip}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>
                        {isGeneratingQualityClip
                          ? 'Merender Klip...'
                          : qualityClip
                            ? 'Generate Ulang Klip Uji'
                            : 'Generate Klip Uji'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRenderFullSongWav}
                      disabled={isRenderingFullWav}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                      <span>
                        {isRenderingFullWav ? 'Merender 44.1 kHz...' : 'Render Lagu Penuh (.wav)'}
                      </span>
                    </button>
                  </div>

                  {qualityClip && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('human')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E4E79] dark:text-[#60A5FA] hover:text-[#173D60] dark:hover:text-[#93C5FD] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Lanjut ke Render Penuh</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Step 2: Generated Clip Player & Stability Diagnostics */}
              {qualityClip ? (
                <div className="space-y-4">
                  {/* Verdict + Waveform + Transport */}
                  <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md bg-[#FAF9F6] dark:bg-[#16161A] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {qualityClip.report.status === 'passed' ? (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                          ) : (
                            <AlertTriangle
                              className={`w-4 h-4 shrink-0 ${
                                qualityClip.report.status === 'failed'
                                  ? 'text-[#DC2626] dark:text-[#F87171]'
                                  : 'text-[#A16207] dark:text-[#FACC15]'
                              }`}
                            />
                          )}
                          <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                            {qualityClip.report.status === 'passed'
                              ? 'Lolos Validasi — Siap Render Penuh'
                              : qualityClip.report.status === 'warning'
                                ? 'Stabil dengan Catatan Peringatan'
                                : 'Perlu Perbaikan Sebelum Render Penuh'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5 font-mono tabular-nums">
                          {qualityClip.report.line.label} · {getTrackLabel(qualityClip.report.trackScope)} ·{' '}
                          {qualityClip.report.durationSeconds.toFixed(1)} dtk · {qualityClip.report.eventCount} not ·{' '}
                          {qualityClip.report.renderTimeMs} ms ·{' '}
                          {qualityClip.report.engineUsed === 'rust-native' ? 'Rust Native' : 'Web DSP'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleTogglePlayQualityClip}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1E4E79] dark:bg-[#2563EB] hover:bg-[#173D60] dark:hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {isPlayingQualityClip ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Hentikan Klip</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              <span>Putar Klip Uji</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadQualityClip}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#18181B] dark:text-[#F4F4F5] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />
                          <span>Unduh Klip (.wav)</span>
                        </button>
                      </div>
                    </div>

                    {/* Minimal SVG Waveform Preview */}
                    <div
                      aria-hidden="true"
                      className="h-12 w-full bg-white dark:bg-[#121216] border border-[#E7E4DC] dark:border-[#2C2C32] rounded px-2 py-1.5 flex items-center"
                    >
                      <svg
                        viewBox="0 0 200 32"
                        preserveAspectRatio="none"
                        className="w-full h-full"
                      >
                        {qualityClip.report.waveformPeaks.map((peak, idx) => {
                          const barH = Math.max(2, Math.round(peak * 28));
                          const y = Math.round((32 - barH) / 2);
                          return (
                            <rect
                              key={idx}
                              x={idx * 5 + 1}
                              y={y}
                              width={3}
                              height={barH}
                              rx={0.5}
                              className={
                                isPlayingQualityClip
                                  ? 'fill-[#1E4E79] dark:fill-[#60A5FA]'
                                  : 'fill-[#78716C] dark:fill-[#9CA3AF]'
                              }
                            />
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  {/* Stability Checklist Table */}
                  <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md divide-y divide-[#ECEAE3] dark:divide-[#26262C] overflow-hidden">
                    {qualityClip.report.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="px-3.5 py-2.5 bg-white dark:bg-[#18181C] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">{chk.label}</div>
                          <div className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5">{chk.detail}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums text-[11px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                            {chk.metric}
                          </div>
                          <div
                            className={`text-[10px] font-semibold uppercase tracking-wide mt-0.5 ${
                              chk.level === 'ok'
                                ? 'text-[#166534] dark:text-[#4ADE80]'
                                : chk.level === 'warn'
                                  ? 'text-[#854D0E] dark:text-[#FACC15]'
                                  : 'text-[#991B1B] dark:text-[#F87171]'
                            }`}
                          >
                            {chk.level === 'ok'
                              ? 'Lolos'
                              : chk.level === 'warn'
                                ? 'Perhatian'
                                : 'Gagal'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md p-6 text-center bg-[#FAF9F6] dark:bg-[#16161A]">
                  <p className="text-xs font-medium text-[#44403C] dark:text-[#D4D4D8]">
                    Belum ada klip uji kualitas vokal yang dihasilkan.
                  </p>
                  <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-1">
                    Pilih satu baris notasi di atas lalu klik <strong className="text-[#18181B] dark:text-[#F4F4F5]">Generate Klip Uji</strong> untuk memvalidasi kestabilan rendering vokal sebelum merender seluruh lagu.
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Step 1: Export Ready-to-Render Offline Projects */}
              <div className="pb-4 border-b border-[#ECEAE3] dark:border-[#26262C]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      1. Ekspor Proyek Siap-Render (OpenUTAU & DiffSinger)
                    </h3>
                    <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                      Ekspor seluruh 4 suara SATB beserta tempo, tinggi nada MIDI, suku kata, dan melisma untuk dirender 100% offline menggunakan paket suara manusia pilihan Anda.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('quality')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FAF9F6] dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[11px] font-semibold text-[#1E4E79] dark:text-[#60A5FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Activity className="w-3 h-3" />
                    <span>Uji 1 Baris Dulu</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={handleExportUstx}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh OpenUTAU (.ustx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDiffSinger}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#FAF9F6] dark:hover:bg-[#2B2B32] text-[#18181B] dark:text-[#F4F4F5] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                    <span>Unduh DiffSinger (.ds)</span>
                  </button>
                </div>
              </div>

              {/* Step 2: External Offline Voicebank Folder Management */}
              <div className="pb-4 border-b border-[#ECEAE3] dark:border-[#26262C]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      2. Paket Suara Terpisah (Folder voicebanks Lokal)
                    </h3>
                    <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                      Aplikasi portabel tetap ringan karena model suara DiffSinger (.onnx + vocoder NSF-HiFiGAN) disimpan di folder terpisah.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleScanVoicebanks}
                    disabled={isScanningFolder}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FAF9F6] dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                    <span>{isScanningFolder ? 'Memindai...' : 'Pindai Folder Paket Suara'}</span>
                  </button>
                </div>

                {registry.voicebanks.length > 0 ? (
                  <div className="mt-3 border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md divide-y divide-[#ECEAE3] dark:divide-[#26262C]">
                    {registry.voicebanks.map((vb) => (
                      <div
                        key={vb.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">{vb.name}</div>
                          <div className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] truncate font-mono tabular-nums flex items-center gap-1.5">
                            <span className="truncate">{vb.path}</span>
                            {typeof vb.totalBytes === 'number' && vb.totalBytes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="whitespace-nowrap">{formatBytesCompact(vb.totalBytes)}</span>
                              </>
                            )}
                            {vb.sha256 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-[#57534E] dark:text-[#A1A1AA]"
                                  title={`SHA-256: ${vb.sha256}`}
                                >
                                  <ShieldCheck className="w-3 h-3 text-[#15803D] dark:text-[#4ADE80]" />
                                  {formatShortSha256(vb.sha256)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-medium whitespace-nowrap ${
                            vb.status === 'ready'
                              ? 'text-[#166534] dark:text-[#4ADE80]'
                              : 'text-[#854D0E] dark:text-[#FACC15]'
                          }`}
                        >
                          {vb.status === 'ready'
                            ? 'Siap pakai'
                            : vb.status === 'missing-vocoder'
                              ? 'Perlu vocoder'
                              : 'Belum lengkap'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 px-3.5 py-2.5 rounded border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    Belum ada folder paket suara yang dipindai. Letakkan folder voicebank DiffSinger di samping aplikasi portabel lalu klik <strong className="text-[#18181B] dark:text-[#F4F4F5]">Pindai Folder Paket Suara</strong> pada versi Windows desktop.
                  </div>
                )}
              </div>

              {/* Step 3: Direct Offline CLI Human-Vocal Render Pipeline (Rust Native) */}
              <div className="pb-4 border-b border-[#ECEAE3] dark:border-[#26262C] space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    3. Render Langsung via CLI Lokal (Backend Rust)
                  </h3>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                    Jalankan berkas eksekusi OpenUTAU atau DiffSinger lokal secara langsung tanpa shell. Hasil <span className="font-mono">.wav</span> otomatis diverifikasi dan dimuat sinkron ke pemutar Prier.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1">
                      Mesin CLI Lokal
                    </label>
                    <div className="flex items-center gap-1 bg-[#F5F3EE] dark:bg-[#111114] p-1 rounded border border-[#DCD9D0] dark:border-[#2C2C32]">
                      {(
                        [
                          { id: 'openutau', label: 'OpenUTAU CLI' },
                          { id: 'diffsinger', label: 'DiffSinger CLI' },
                        ] as Array<{ id: CliEngineKind; label: string }>
                      ).map((eng) => (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => updateCliConfig({ engine: eng.id })}
                          className={`flex-1 px-2.5 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            cliConfig.engine === eng.id
                              ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs'
                              : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                          }`}
                        >
                          {eng.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cli-voicebank-select"
                      className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1"
                    >
                      Paket Suara Aktif (Opsional)
                    </label>
                    <select
                      id="cli-voicebank-select"
                      aria-label="Pilih Paket Suara CLI"
                      value={cliConfig.selectedVoicebankPath}
                      onChange={(e) => updateCliConfig({ selectedVoicebankPath: e.target.value })}
                      className="w-full bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    >
                      <option value="">Bawaan Proyek (.ustx / .ds)</option>
                      {registry.voicebanks.map((vb) => (
                        <option key={vb.id} value={vb.path}>
                          {vb.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cli-executable-path"
                    className="block text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] mb-1"
                  >
                    Lokasi Berkas Eksekusi Lokal
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="cli-executable-path"
                      type="text"
                      aria-label="Lokasi Berkas Eksekusi CLI"
                      placeholder={
                        cliConfig.engine === 'openutau'
                          ? 'Contoh: C:\\OpenUtau\\OpenUtau.Core.exe'
                          : 'Contoh: C:\\DiffSinger\\diffsinger-cli.exe'
                      }
                      value={cliConfig.executablePath}
                      onChange={(e) => updateCliConfig({ executablePath: e.target.value })}
                      className="flex-1 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-mono text-[#18181B] dark:text-[#F4F4F5] placeholder-[#9CA3AF] dark:placeholder-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    />
                    <button
                      type="button"
                      onClick={handleBrowseCliExecutable}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FAF9F6] dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                      <span>Pilih Berkas</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunCliRender}
                    disabled={isRunningCliRender}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>
                      {isRunningCliRender
                        ? 'Merender via CLI Lokal...'
                        : 'Render Suara Manusia (CLI)'}
                    </span>
                  </button>

                  {isRunningCliRender && (
                    <button
                      type="button"
                      onClick={handleCancelCliRender}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white dark:bg-[#222227] border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1416] text-[#991B1B] dark:text-[#FCA5A5] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Batalkan</span>
                    </button>
                  )}
                </div>

                {cliProgress && isRunningCliRender && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                      <span className="truncate">{cliProgress.message}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#18181B] dark:text-[#F4F4F5] shrink-0">
                        {cliProgress.progressPercent}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Progres Render CLI Suara Manusia"
                      aria-valuenow={cliProgress.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 w-full bg-[#E7E4DC] dark:bg-[#27272E] rounded overflow-hidden"
                    >
                      <div
                        className="h-full bg-[#1E4E79] dark:bg-[#2563EB] transition-transform duration-150 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0.02, cliProgress.progressPercent / 100)})`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 4: Load & Synchronize Rendered Human Vocal WAV */}
              <div>
                <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  4. Muat & Sinkronkan Audio Suara Manusia (.wav)
                </h3>
                <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                  Muat hasil render suara manusia dari OpenUTAU/DiffSinger (campuran penuh SATB atau stem per jalur) untuk diputar sinkron dengan kursor birama Prier.
                </p>

                {isHumanAudioStale && (
                  <div
                    role="alert"
                    className="mt-2.5 px-3 py-2 rounded bg-[#FEFCE8] dark:bg-[#2A2210] border border-[#FDE68A] dark:border-[#5C4716] text-[#854D0E] dark:text-[#FDE68A] text-[11px] flex items-center gap-2"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#A16207] dark:text-[#FACC15]" />
                    <span>
                      Partitur atau lirik berubah sejak audio terakhir dimuat. Ekspor dan render ulang agar nyanyian tetap sinkron.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <select
                    aria-label="Target Jalur Audio"
                    value={uploadTargetTrackId}
                    onChange={(e) => setUploadTargetTrackId(e.target.value)}
                    className="bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  >
                    <option value="mix">Campuran Paduan Suara (SATB)</option>
                    {score.tracks.map((trk) => (
                      <option key={trk.id} value={trk.id}>
                        Stem Jalur: {trk.name}
                      </option>
                    ))}
                  </select>

                  <input
                    ref={audioFileInputRef}
                    type="file"
                    aria-label="Pilih berkas audio suara manusia"
                    accept=".wav,.mp3,.ogg,.flac,.m4a,audio/*"
                    onChange={handleAudioFileSelected}
                    className="hidden"
                    data-testid="human-vocal-file-input"
                  />

                  <button
                    type="button"
                    onClick={() => audioFileInputRef.current?.click()}
                    disabled={isLoadingAudio}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#1E4E79] dark:bg-[#2563EB] hover:bg-[#173D60] dark:hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isLoadingAudio ? 'Memuat Audio...' : 'Muat Berkas Audio (.wav)'}</span>
                  </button>
                </div>

                {loadedStems.length > 0 ? (
                  <div className="mt-3 border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md divide-y divide-[#ECEAE3] dark:divide-[#26262C]">
                    {loadedStems.map((stem) => (
                      <div
                        key={stem.trackId}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                            {getTrackLabel(stem.trackId)}
                          </div>
                          <div className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] flex items-center gap-1.5">
                            <span className="truncate">{stem.fileName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              {stem.durationSeconds.toFixed(1)} dtk
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStem(stem.trackId)}
                          aria-label={`Hapus audio ${getTrackLabel(stem.trackId)}`}
                          className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1416] transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 px-3.5 py-2.5 rounded border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] text-[11px] text-[#78716C] dark:text-[#9CA3AF] flex items-center gap-2">
                    <Mic className="w-3.5 h-3.5 shrink-0 text-[#78716C] dark:text-[#9CA3AF]" />
                    <span>Belum ada rekaman suara manusia yang dimuat pada sesi ini.</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
            Mode aktif:{' '}
            <strong className="text-[#18181B] dark:text-[#F4F4F5]">
              {playbackMode === 'vocal-human'
                ? 'Suara Manusia (.wav)'
                : playbackMode === 'vocal-formant'
                  ? 'Vokal Cepat (Formant SATB)'
                  : 'Instrumen Standar'}
            </strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] text-xs font-medium transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
