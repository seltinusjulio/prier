import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScoreData, ScoreMetadata, NoteItem, PitchClass, TypographyPreset, ViewMode, ChordItem, SlurTieArticulation, ScoreClipboard, ScoreAesthetics, PlaybackEngineMode, VocalLanguage, TrackVocalSettings } from './types/music';
import { INDONESIA_RAYA_SCORE, SAMPLE_SCORES } from './utils/sampleScores';
import { notAngkaToMidi, midiToNotAngka } from './utils/musicTheory';
import { audioEngine } from './utils/audioSynth';
import { importFromMusicXML } from './utils/musicxml';
import {
  inspectPrierFile,
  applyPrierFileImport,
  PrierFileInspectionResult,
  PrierCompatibilityContext,
} from './utils/prierFileFormat';
import { isTauriRuntime, openTextFile } from './utils/fileBridge';
import { quantizeTrackMeasures, QuantizeGridStep } from './utils/pianoRollUtils';
import {
  saveRecoveryDraft,
  loadRecoveryDraft,
  clearRecoveryDraft,
  validateImportFileSize,
  RecoveryDraft,
} from './utils/recoveryStorage';
import {
  ProjectHistoryItem,
  NewProjectOptions,
  createProjectId,
  createScoreFromTemplate,
  loadProjectHistory,
  upsertProjectInHistory,
  togglePinProjectInHistory,
  duplicateProjectInHistory,
  deleteProjectFromHistory,
} from './utils/projectHistoryStorage';
import { useScoreHistory } from './hooks/useScoreHistory';
import { transposeScore, TransposeOptions } from './utils/transposition';
import { HeaderNav } from './components/HeaderNav';
import { OnboardingHub } from './components/OnboardingHub';
import { NewProjectModal } from './components/NewProjectModal';
import { PlaybackControls } from './components/PlaybackControls';
import { NotationToolbar, MeasurePropertyUpdates } from './components/NotationToolbar';
import { SATBTrackManager } from './components/SATBTrackManager';
import { EngravingCanvas } from './components/EngravingCanvas';
import { PianoRoll } from './components/PianoRoll';
import { StaffNotation } from './components/StaffNotation';
import { LyricModal } from './components/LyricModal';
import { ExportModal } from './components/ExportModal';
import { RightInspectorPanel, InspectorTab } from './components/RightInspectorPanel';
import { TransposeModal } from './components/TransposeModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { AestheticsModal } from './components/AestheticsModal';
import { VocalStudioModal } from './components/VocalStudioModal';
import { PrierFileCompatibilityModal } from './components/PrierFileCompatibilityModal';
import { PanelToggleButton } from './components/PanelToggleButton';
import { ErrorBoundary } from './components/ErrorBoundary';
import { applyThemeToDocument, loadSavedTheme, saveTheme, UiTheme } from './utils/themeStorage';
import { clampBottomPanelHeight, DEFAULT_BOTTOM_PANEL_HEIGHT } from './utils/workspaceLayout';
import {
  createNewVoiceTrack,
  deriveTrackShortName,
  getNextTrackId,
  MAX_VOICE_TRACKS,
  VoicePresetOption,
} from './utils/trackManagerUtils';
import { Home, Play, Pause, Square, AlertCircle, CheckCircle2, RotateCcw, X, Moon, Sun } from 'lucide-react';

type ToastTone = 'info' | 'success' | 'error';
type AppView = 'onboarding' | 'editor';

export default function App() {
  // Navigation & Local Project Library state
  const [appView, setAppView] = useState<AppView>('onboarding');
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(false);
  const [projectHistory, setProjectHistory] = useState<ProjectHistoryItem[]>(() => loadProjectHistory());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const activeProjectIdRef = useRef<string | null>(null);

  // Score state with undo / redo history stack
  const { score, setScore, undo, redo, canUndo, canRedo, historyLength } = useScoreHistory(INDONESIA_RAYA_SCORE);
  const [recoveryDraft, setRecoveryDraft] = useState<RecoveryDraft | null>(() => loadRecoveryDraft());
  const [activeTrackId, setActiveTrackId] = useState<string>('soprano');

  // Selected note coordinates and range
  const [selectedCoordinates, setSelectedCoordinates] = useState<{
    trackId: string;
    measureIndex: number;
    noteIndex: number;
  } | null>(null);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [selectedMeasureIndex, setSelectedMeasureIndex] = useState<number | null>(null);

  // Copy - Paste Clipboard & Toast State
  const [clipboard, setClipboard] = useState<ScoreClipboard | null>(null);
  const [toastState, setToastState] = useState<{ text: string; tone: ToastTone } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Selected Chord, Slur/Tie, and Unified Right Inspector states
  const [selectedChordId, setSelectedChordId] = useState<string | null>(null);
  const [selectedSlurTieId, setSelectedSlurTieId] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('properties');
  const isChordPanelOpen = isInspectorOpen && inspectorTab === 'chords';
  const isSlurInspectorOpen = isInspectorOpen && inspectorTab === 'slurs';

  const handleToggleInspectorTab = useCallback((tab: InspectorTab) => {
    setIsInspectorOpen((prevOpen) => {
      if (prevOpen && inspectorTab === tab) {
        return false;
      }
      setInspectorTab(tab);
      return true;
    });
  }, [inspectorTab]);

  // Collapsible UI state, bottom dock splitter height, & Studio Theme
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isToolbarCollapsed, setIsToolbarCollapsed] = useState<boolean>(false);
  const [isTopPanelsCollapsed, setIsTopPanelsCollapsed] = useState<boolean>(false);
  const [bottomPanelHeight, setBottomPanelHeight] = useState<number>(DEFAULT_BOTTOM_PANEL_HEIGHT);
  const [isResizingBottomPanel, setIsResizingBottomPanel] = useState<boolean>(false);
  const centerWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => loadSavedTheme());

  useEffect(() => {
    if (!isResizingBottomPanel) return;

    const handleMouseMove = (ev: MouseEvent) => {
      const container = centerWorkspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const requestedHeight = rect.bottom - ev.clientY;
      setBottomPanelHeight(clampBottomPanelHeight(requestedHeight, rect.height));
    };

    const handleMouseUp = () => {
      setIsResizingBottomPanel(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingBottomPanel]);

  const handleResizeBottomPanelByKey = (deltaPx: number) => {
    const workspaceHeight = centerWorkspaceRef.current?.getBoundingClientRect().height || 720;
    setBottomPanelHeight((prev) => clampBottomPanelHeight(prev + deltaPx, workspaceHeight));
  };

  useEffect(() => {
    applyThemeToDocument(uiTheme);
    saveTheme(uiTheme);
  }, [uiTheme]);

  const handleToggleTheme = useCallback(() => {
    setUiTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentPlaybackBeat, setCurrentPlaybackBeat] = useState<number>(0);
  const [metronome, setMetronome] = useState<boolean>(false);
  const [playbackEngineMode, setPlaybackEngineMode] = useState<PlaybackEngineMode>('instrument');
  const [humanAudioFingerprint, setHumanAudioFingerprint] = useState<string | null>(null);

  // View & Engraving settings
  const [viewMode, setViewMode] = useState<ViewMode>('dual');
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);

  // Modals
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState<boolean>(false);
  const [isLyricModalOpen, setIsLyricModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isTransposeModalOpen, setIsTransposeModalOpen] = useState<boolean>(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const [isAestheticsModalOpen, setIsAestheticsModalOpen] = useState<boolean>(false);
  const [isVocalStudioOpen, setIsVocalStudioOpen] = useState<boolean>(false);
  const [vocalStudioInitialTab, setVocalStudioInitialTab] = useState<'phonemes' | 'human'>('phonemes');
  const [pendingPrierImport, setPendingPrierImport] = useState<PrierFileInspectionResult | null>(null);
  const [activeFileCompatibility, setActiveFileCompatibility] = useState<PrierCompatibilityContext | null>(null);

  // Refs
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Active track object
  const activeTrack = score.tracks.find(t => t.id === activeTrackId) || score.tracks[0];

  // Currently selected note
  const selectedNote: NoteItem | null = (() => {
    if (!selectedCoordinates) return null;
    const { trackId, measureIndex, noteIndex } = selectedCoordinates;
    const trk = score.tracks.find(t => t.id === trackId);
    if (!trk) return null;
    const m = trk.measures[measureIndex];
    if (!m) return null;
    return m.notes[noteIndex] || null;
  })();

  // Currently selected chord object
  const selectedChord: ChordItem | null = (() => {
    if (!selectedChordId || !score.chords) return null;
    return score.chords.find(c => c.id === selectedChordId) || null;
  })();

  // Currently selected slur/tie object
  const selectedSlurTie: SlurTieArticulation | null = (() => {
    if (!selectedSlurTieId || !score.slurTies) return null;
    return score.slurTies.find(s => s.id === selectedSlurTieId) || null;
  })();

  // Sync Audio Engine callbacks
  useEffect(() => {
    audioEngine.setCallbacks(
      (beat) => {
        setCurrentPlaybackBeat(beat);
      },
      (playing) => {
        setIsPlaying(playing);
      }
    );
    return () => {
      audioEngine.stop();
    };
  }, []);

  // Update metronome
  const handleToggleMetronome = () => {
    const next = !metronome;
    setMetronome(next);
    audioEngine.setMetronome(next);
  };

  // Play / Pause / Stop
  const handlePlay = () => {
    audioEngine.playScore(score, currentPlaybackBeat);
  };

  const handlePause = () => {
    audioEngine.pause();
  };

  const handleStop = () => {
    audioEngine.stop();
    setCurrentPlaybackBeat(0);
  };

  const vocalLanguage: VocalLanguage = score.metadata.vocalConfig?.language || 'id';

  useEffect(() => {
    audioEngine.setPlaybackEngineMode(playbackEngineMode);
  }, [playbackEngineMode]);

  useEffect(() => {
    audioEngine.setVocalLanguage(vocalLanguage);
  }, [vocalLanguage]);

  // Toast notification helper with severity tone (info | success | error)
  const showToast = useCallback((msg: string, tone: ToastTone = 'info') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastState({ text: msg, tone });
    toastTimeoutRef.current = setTimeout(() => {
      setToastState(null);
    }, tone === 'error' ? 4200 : 2800);
  }, []);

  const handleChangePlaybackEngineMode = (mode: PlaybackEngineMode) => {
    if (isPlaying) {
      audioEngine.stop();
      setCurrentPlaybackBeat(0);
    }
    if (mode === 'vocal-human' && !audioEngine.hasHumanVocalAudio()) {
      setVocalStudioInitialTab('human');
      setIsVocalStudioOpen(true);
      showToast('Muat atau ekspor proyek suara manusia di Studio Vokal terlebih dahulu.', 'info');
      return;
    }
    setPlaybackEngineMode(mode);
    if (mode === 'vocal-formant') {
      showToast('Mode Vokal Cepat (Formant SATB) aktif — membaca syair secara real-time.', 'success');
    } else if (mode === 'vocal-human') {
      showToast('Mode Suara Manusia (.wav tersinkronisasi) aktif.', 'success');
    } else {
      showToast('Mode Instrumen Standar aktif.');
    }
  };

  const handleChangeVocalLanguage = (lang: VocalLanguage) => {
    setScore((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        vocalConfig: {
          ...prev.metadata.vocalConfig,
          language: lang,
        },
      },
    }));
  };

  const handleUpdateTrackVocalSettings = (
    trackId: string,
    patch: Partial<TrackVocalSettings>
  ) => {
    setScore((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        vocalConfig: {
          ...prev.metadata.vocalConfig,
          trackSettings: {
            ...prev.metadata.vocalConfig?.trackSettings,
            [trackId]: {
              ...prev.metadata.vocalConfig?.trackSettings?.[trackId],
              ...patch,
            },
          },
        },
      },
    }));
  };

  // Global asynchronous & uncaught runtime error guard
  useEffect(() => {
    const handleWindowError = (event: ErrorEvent) => {
      const detail = event.message || 'Kesalahan internal aplikasi.';
      showToast(`Gangguan tak terduga: ${detail}`, 'error');
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Operasi asinkron gagal diselesaikan.';
      showToast(`Operasi terhenti: ${reason}`, 'error');
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [showToast]);

  // Debounced auto-save draft & project history sync whenever user edits in the editor
  useEffect(() => {
    if (historyLength === 0 || appView !== 'editor') return;
    const timer = setTimeout(() => {
      saveRecoveryDraft(score);
      const isNewHistoryEntry = !activeProjectIdRef.current;
      const stableProjectId = activeProjectIdRef.current || createProjectId();
      if (isNewHistoryEntry) {
        activeProjectIdRef.current = stableProjectId;
        setActiveProjectId(stableProjectId);
      }
      setProjectHistory((prev) => {
        const { items } = upsertProjectInHistory(prev, {
          id: stableProjectId,
          score,
          source: isNewHistoryEntry ? 'created' : undefined,
        });
        return items;
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [score, historyLength, appView]);

  const handleRestoreRecoveryDraft = () => {
    if (!recoveryDraft) return;
    handleStop();
    setScore(recoveryDraft.score);
    setActiveTrackId(recoveryDraft.score.tracks[0]?.id || 'soprano');
    setSelectedCoordinates(null);
    setSelectedNoteIds([]);
    setSelectedMeasureIndex(null);
    setSelectedChordId(null);
    setSelectedSlurTieId(null);
    setRecoveryDraft(null);
    setHasActiveSession(true);
    setAppView('editor');
    showToast(`Draf terakhir dipulihkan: ${recoveryDraft.score.metadata.title}`, 'success');
  };

  const handleDismissRecoveryDraft = () => {
    clearRecoveryDraft();
    setRecoveryDraft(null);
  };

  // Note Selection (supports single note or Shift+click range selection)
  const handleSelectNote = (
    trackId: string,
    measureIndex: number,
    noteIndex: number,
    note?: NoteItem,
    isShiftKey = false
  ) => {
    setSelectedMeasureIndex(null);
    setSelectedChordId(null);
    setSelectedSlurTieId(null);

    const trk = score.tracks.find(t => t.id === trackId);
    if (!trk) return;
    const targetNote = note || trk.measures[measureIndex]?.notes[noteIndex];
    if (!targetNote) return;

    if (isShiftKey && selectedCoordinates && selectedCoordinates.trackId === trackId) {
      // Collect all notes in order
      const allNotesInTrack: Array<{ mIdx: number; nIdx: number; note: NoteItem }> = [];
      trk.measures.forEach((m, mI) => {
        m.notes.forEach((n, nI) => {
          allNotesInTrack.push({ mIdx: mI, nIdx: nI, note: n });
        });
      });

      const prevIdx = allNotesInTrack.findIndex(
        item => item.mIdx === selectedCoordinates.measureIndex && item.nIdx === selectedCoordinates.noteIndex
      );
      const currIdx = allNotesInTrack.findIndex(
        item => item.mIdx === measureIndex && item.nIdx === noteIndex
      );

      if (prevIdx !== -1 && currIdx !== -1) {
        const start = Math.min(prevIdx, currIdx);
        const end = Math.max(prevIdx, currIdx);
        const rangeNotes = allNotesInTrack.slice(start, end + 1);
        setSelectedNoteIds(rangeNotes.map(item => item.note.id));
        setSelectedCoordinates({ trackId, measureIndex, noteIndex });
        showToast(`${rangeNotes.length} not terpilih (Tekan Ctrl+C untuk menyalin)`);
        return;
      }
    }

    // Single note selection
    setSelectedCoordinates({ trackId, measureIndex, noteIndex });
    setSelectedNoteIds([targetNote.id]);
  };

  // Measure Selection
  const handleSelectMeasure = (measureIndex: number) => {
    setSelectedCoordinates(null);
    setSelectedChordId(null);
    setSelectedSlurTieId(null);
    setSelectedMeasureIndex(measureIndex);

    const trk = score.tracks.find(t => t.id === activeTrackId);
    const meas = trk?.measures[measureIndex];
    if (meas && meas.notes.length > 0) {
      setSelectedNoteIds(meas.notes.map(n => n.id));
      showToast(`Birama ${measureIndex + 1} (${activeTrack.name}) terpilih (${meas.notes.length} not). Tekan Ctrl+C untuk menyalin.`);
    } else {
      setSelectedNoteIds([]);
      showToast(`Birama ${measureIndex + 1} terpilih. Tekan Ctrl+C untuk menyalin.`);
    }
  };

  // Update selected note properties
  const handleUpdateSelectedNote = (updatedProps: Partial<NoteItem>) => {
    if (!selectedCoordinates) return;
    const { trackId, measureIndex, noteIndex } = selectedCoordinates;

    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const nextMeasures = t.measures.map((m, mIdx) => {
          if (mIdx !== measureIndex) return m;
          const nextNotes = m.notes.map((n, nIdx) => {
            if (nIdx !== noteIndex) return n;
            return { ...n, ...updatedProps };
          });
          return { ...m, notes: nextNotes };
        });
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Insert a note into the active track
  const handleInsertNote = (
    numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
    octave: number,
    accidental: 'natural' | 'sharp' | 'flat',
    duration: number
  ) => {
    const midi = numeral === 0 ? 0 : notAngkaToMidi(numeral, octave, accidental, score.metadata.keyRoot);
    const newNoteId = `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    setScore(prev => {
      const beatsPerMeasure = prev.metadata.timeSignature.beats;
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== activeTrackId) return t;
        const lastMeasureIdx = t.measures.length - 1;
        const lastMeasure = t.measures[lastMeasureIdx];

        let curMeasureOffset = 0;
        lastMeasure.notes.forEach(n => { curMeasureOffset += n.duration; });

        let targetMeasureIdx = lastMeasureIdx;
        let noteOffset = curMeasureOffset;

        if (curMeasureOffset >= beatsPerMeasure) {
          targetMeasureIdx = lastMeasureIdx + 1;
          noteOffset = 0;
        }

        const newNote: NoteItem = {
          id: newNoteId,
          numeral,
          octave,
          accidental,
          duration,
          offset: noteOffset,
          midiPitch: midi,
        };

        let nextMeasures = [...t.measures];
        if (targetMeasureIdx > lastMeasureIdx) {
          nextMeasures.push({
            id: `meas_${Date.now()}`,
            measureNumber: lastMeasure.measureNumber + 1,
            notes: [newNote],
            barlineType: 'single',
          });
        } else {
          nextMeasures[lastMeasureIdx] = {
            ...lastMeasure,
            notes: [...lastMeasure.notes, newNote],
          };
        }

        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Add extension dot '.' (holds previous note)
  const handleAddExtensionDot = () => {
    const newDotId = `ext_dot_${Date.now()}`;
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== activeTrackId) return t;
        const lastMeasureIdx = t.measures.length - 1;
        const lastMeasure = t.measures[lastMeasureIdx];
        const lastNote = lastMeasure.notes[lastMeasure.notes.length - 1];

        const dotNote: NoteItem = {
          id: newDotId,
          numeral: lastNote ? lastNote.numeral : 1,
          octave: lastNote ? lastNote.octave : 0,
          accidental: 'natural',
          duration: 1.0,
          offset: lastNote ? lastNote.offset + lastNote.duration : 0,
          midiPitch: lastNote ? lastNote.midiPitch : 0,
          isExtensionDot: true,
        };

        const updatedMeasures = [...t.measures];
        updatedMeasures[lastMeasureIdx] = {
          ...lastMeasure,
          notes: [...lastMeasure.notes, dotNote],
        };
        return { ...t, measures: updatedMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Add note from Piano Roll click
  const handleAddNoteAtMidi = (
    trackId: string,
    measureIndex: number,
    offsetBeat: number,
    midiPitch: number,
    duration: number
  ) => {
    const na = midiToNotAngka(midiPitch, score.metadata.keyRoot);
    const newNote: NoteItem = {
      id: `pr_note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      numeral: na.numeral,
      octave: na.octave,
      accidental: na.accidental,
      duration,
      offset: offsetBeat,
      midiPitch,
    };

    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const nextMeasures = t.measures.map((m, mIdx) => {
          if (mIdx !== measureIndex) return m;

          const filteredNotes = m.notes.filter(n => Math.abs(n.offset - offsetBeat) > 0.05);
          const sorted = [...filteredNotes, newNote].sort((a, b) => a.offset - b.offset);
          return { ...m, notes: sorted };
        });
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Update a specific note's duration from Piano Roll right-edge drag
  const handleUpdateNoteDuration = (
    trackId: string,
    measureIndex: number,
    noteId: string,
    newDuration: number
  ) => {
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const nextMeasures = t.measures.map((m, mIdx) => {
          if (mIdx !== measureIndex) return m;
          const nextNotes = m.notes.map(n =>
            n.id === noteId ? { ...n, duration: newDuration } : n
          );
          return { ...m, notes: nextNotes };
        });
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Quantize all note start offsets on the active track to the selected beat/sub-beat grid
  const handleQuantizeTrack = (trackId: string, gridStep: QuantizeGridStep) => {
    const targetTrack = score.tracks.find(t => t.id === trackId);
    if (!targetTrack) return;

    const { measures: quantizedMeasures, snappedCount } = quantizeTrackMeasures(
      targetTrack.measures,
      gridStep,
      score.metadata.timeSignature.beats || 4
    );

    if (snappedCount === 0) {
      showToast(`Seluruh not pada jalur ${targetTrack.name} sudah selaras dengan grid ${gridStep} ketuk.`);
      return;
    }

    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t =>
        t.id === trackId ? { ...t, measures: quantizedMeasures } : t
      ),
    }));
    showToast(`Berhasil menyelaraskan ${snappedCount} posisi not (${targetTrack.name}) ke grid ${gridStep} ketuk.`, 'success');
  };

  // Delete selected note
  const handleDeleteSelectedNote = () => {
    if (!selectedCoordinates) return;
    const { trackId, measureIndex, noteIndex } = selectedCoordinates;

    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const nextMeasures = t.measures.map((m, mIdx) => {
          if (mIdx !== measureIndex) return m;
          const nextNotes = m.notes.filter((_, nIdx) => nIdx !== noteIndex);
          return { ...m, notes: nextNotes };
        });
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });

    setSelectedCoordinates(null);
  };

  // Delete note by ID
  const handleDeleteNoteById = (trackId: string, noteId: string) => {
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const nextMeasures = t.measures.map(m => ({
          ...m,
          notes: m.notes.filter(n => n.id !== noteId),
        }));
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
    if (selectedNote?.id === noteId) {
      setSelectedCoordinates(null);
    }
  };

  // Synchronously update measure engraving properties (barline/repeat, rehearsal mark, mid-score time signature) across all SATB tracks
  const handleUpdateMeasureProperties = (measureIndex: number, updates: MeasurePropertyUpdates) => {
    setScore((prev) => ({
      ...prev,
      tracks: prev.tracks.map((track) => ({
        ...track,
        measures: track.measures.map((m, idx) => {
          if (idx !== measureIndex) return m;
          const next = { ...m };
          if ('barlineType' in updates && updates.barlineType) {
            next.barlineType = updates.barlineType;
          }
          if ('rehearsalMark' in updates) {
            if (updates.rehearsalMark) {
              next.rehearsalMark = updates.rehearsalMark;
            } else {
              delete next.rehearsalMark;
            }
          }
          if ('timeSignature' in updates) {
            if (updates.timeSignature) {
              next.timeSignature = updates.timeSignature;
            } else {
              delete next.timeSignature;
            }
          }
          return next;
        }),
      })),
    }));
  };

  // Add 1 Measure to all tracks
  const handleAddMeasure = () => {
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        const nextMeasureNumber = t.measures.length + 1;
        const emptyMeasure = {
          id: `m_new_${Date.now()}_${t.id}`,
          measureNumber: nextMeasureNumber,
          notes: [
            {
              id: `rest_${Date.now()}_${t.id}`,
              numeral: 0 as const,
              octave: 0,
              accidental: 'natural' as const,
              duration: prev.metadata.timeSignature.beats,
              offset: 0,
              midiPitch: 0,
            },
          ],
          barlineType: 'single' as const,
        };
        return {
          ...t,
          measures: [...t.measures, emptyMeasure],
        };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // Apply lyrics from lyric engine modal
  const handleApplyLyrics = (trackId: string, updatedMeasures: any[]) => {
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        return { ...t, measures: updatedMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
  };

  // ================= CHORD HANDLERS =================
  const handleSelectChord = (chord: ChordItem) => {
    setSelectedChordId(chord.id);
    setInspectorTab('chords');
    setIsInspectorOpen(true);
  };

  const handleUpdateChord = (chordId: string, updates: Partial<ChordItem>) => {
    setScore(prev => ({
      ...prev,
      chords: (prev.chords || []).map(c => c.id === chordId ? { ...c, ...updates } : c),
    }));
  };

  const handleDeleteChord = (chordId: string) => {
    setScore(prev => ({
      ...prev,
      chords: (prev.chords || []).filter(c => c.id !== chordId),
    }));
    if (selectedChordId === chordId) {
      setSelectedChordId(null);
    }
  };

  const handleAddChordAtMeasure = (measureIndex: number, beatOffset: number, symbol = 'C') => {
    const newChordId = `ch_${Date.now()}`;
    const newChord: ChordItem = {
      id: newChordId,
      measureIndex,
      beatOffset,
      symbol,
    };

    setScore(prev => ({
      ...prev,
      chords: [
        ...(prev.chords || []).filter(c => !(c.measureIndex === measureIndex && Math.abs(c.beatOffset - beatOffset) < 0.2)),
        newChord,
      ],
    }));

    setSelectedChordId(newChordId);
    setInspectorTab('chords');
    setIsInspectorOpen(true);
  };

  const handleApplyProgression = (newChords: Array<{ measureIndex: number; beatOffset: number; symbol: string }>) => {
    const mapped: ChordItem[] = newChords.map((c, i) => ({
      id: `prog_chord_${Date.now()}_${i}`,
      measureIndex: c.measureIndex,
      beatOffset: c.beatOffset,
      symbol: c.symbol,
    }));

    setScore(prev => ({
      ...prev,
      chords: mapped,
    }));
  };

  // ================= SLUR AND TIE HANDLERS =================
  const handleSelectSlurTie = (slurTie: SlurTieArticulation) => {
    setSelectedSlurTieId(slurTie.id);
    setInspectorTab('slurs');
    setIsInspectorOpen(true);
  };

  const handleUpdateSlurTie = (slurTieId: string, updates: Partial<SlurTieArticulation>) => {
    setScore(prev => ({
      ...prev,
      slurTies: (prev.slurTies || []).map(s => s.id === slurTieId ? { ...s, ...updates } : s),
    }));
  };

  const handleDeleteSlurTie = (slurTieId: string) => {
    setScore(prev => ({
      ...prev,
      slurTies: (prev.slurTies || []).filter(s => s.id !== slurTieId),
    }));
    if (selectedSlurTieId === slurTieId) {
      setSelectedSlurTieId(null);
    }
  };

  const handleAddSlurTieFromSelectedNote = (type: 'slur' | 'tie') => {
    if (!selectedCoordinates) return;
    const { trackId, measureIndex, noteIndex } = selectedCoordinates;
    const trk = score.tracks.find(t => t.id === trackId);
    if (!trk) return;
    const curMeasure = trk.measures[measureIndex];
    if (!curMeasure) return;
    const curNote = curMeasure.notes[noteIndex];
    if (!curNote) return;

    let targetMeasureIdx = measureIndex;
    let targetNote: NoteItem | null = null;

    if (noteIndex + 1 < curMeasure.notes.length) {
      targetNote = curMeasure.notes[noteIndex + 1];
    } else if (measureIndex + 1 < trk.measures.length) {
      targetMeasureIdx = measureIndex + 1;
      const nextMeasure = trk.measures[targetMeasureIdx];
      if (nextMeasure && nextMeasure.notes.length > 0) {
        targetNote = nextMeasure.notes[0];
      }
    }

    if (!targetNote) {
      showToast('Pilih not yang memiliki nada berikutnya untuk disambung dengan busur.', 'error');
      return;
    }

    const newSlur: SlurTieArticulation = {
      id: `slur_${Date.now()}`,
      type,
      trackId,
      startMeasureIndex: measureIndex,
      startNoteId: curNote.id,
      endMeasureIndex: targetMeasureIdx,
      endNoteId: targetNote.id,
      direction: 'above',
      curvature: 16,
      thickness: 1.8,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    };

    setScore(prev => ({
      ...prev,
      slurTies: [...(prev.slurTies || []), newSlur],
    }));

    setSelectedSlurTieId(newSlur.id);
    setInspectorTab('slurs');
    setIsInspectorOpen(true);
  };

  // Change Track Solo / Mute / Volume
  const handleToggleMute = (trackId: string) => {
    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
    }));
  };

  const handleToggleSolo = (trackId: string) => {
    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => (t.id === trackId ? { ...t, solo: !t.solo } : t)),
    }));
  };

  const handleChangeVolume = (trackId: string, volume: number) => {
    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => (t.id === trackId ? { ...t, volume } : t)),
    }));
  };

  // Add, rename, toggle clef, or delete voice tracks dynamically
  const handleAddTrack = (preset?: VoicePresetOption) => {
    if (score.tracks.length >= MAX_VOICE_TRACKS) {
      showToast(`Maksimum ${MAX_VOICE_TRACKS} jalur suara tercapai.`, 'info');
      return;
    }
    const newTrack = createNewVoiceTrack(score, preset);
    setScore(prev => ({
      ...prev,
      tracks: [...prev.tracks, newTrack],
    }));
    setActiveTrackId(newTrack.id);
    showToast(`Jalur ${newTrack.name} ditambahkan`, 'success');
  };

  const handleRenameTrack = (trackId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t =>
        t.id === trackId
          ? { ...t, name: trimmed, shortName: deriveTrackShortName(trimmed, t.shortName) }
          : t
      ),
    }));
  };

  const handleToggleTrackClef = (trackId: string) => {
    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t =>
        t.id === trackId ? { ...t, clef: t.clef === 'bass' ? 'treble' : 'bass' } : t
      ),
    }));
  };

  const handleDeleteTrack = (trackId: string) => {
    if (score.tracks.length <= 1) return;
    const targetTrack = score.tracks.find(t => t.id === trackId);
    const remainingTracks = score.tracks.filter(t => t.id !== trackId);
    if (!targetTrack || remainingTracks.length === 0) return;

    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.filter(t => t.id !== trackId),
      slurTies: (prev.slurTies || []).filter(s => s.trackId !== trackId),
    }));

    if (activeTrackId === trackId) {
      setActiveTrackId(remainingTracks[0].id);
    }
    if (selectedCoordinates?.trackId === trackId) {
      setSelectedCoordinates(null);
      setSelectedNoteIds([]);
    }
    showToast(`Jalur ${targetTrack.name} dihapus (Ctrl+Z untuk batal)`, 'info');
  };

  // Inline lyric edit directly on EngravingCanvas
  const handleUpdateNoteLyric = useCallback(
    (noteId: string, lyric: string) => {
      const cleaned = lyric.trim();
      setScore((prev) => ({
        ...prev,
        tracks: prev.tracks.map((trk) => ({
          ...trk,
          measures: trk.measures.map((m) => ({
            ...m,
            notes: m.notes.map((n) =>
              n.id === noteId
                ? { ...n, syllable: cleaned ? cleaned : undefined }
                : n
            ),
          })),
        })),
      }));
    },
    [setScore]
  );

  // Change Key Root (Do = C, G, D, etc.)
  const handleChangeKeyRoot = (newKey: PitchClass) => {
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        const nextMeasures = t.measures.map(m => {
          const nextNotes = m.notes.map(n => {
            if (n.numeral === 0 || n.isExtensionDot || n.midiPitch <= 0) return n;
            const updated = midiToNotAngka(n.midiPitch, newKey);
            return {
              ...n,
              numeral: updated.numeral,
              octave: updated.octave,
              accidental: updated.accidental,
            };
          });
          return { ...m, notes: nextNotes };
        });
        return { ...t, measures: nextMeasures };
      });

      return {
        ...prev,
        metadata: { ...prev.metadata, keyRoot: newKey },
        tracks: nextTracks,
      };
    });
  };

  const resetEditorSelections = () => {
    setSelectedCoordinates(null);
    setSelectedNoteIds([]);
    setSelectedMeasureIndex(null);
    setSelectedChordId(null);
    setSelectedSlurTieId(null);
  };

  const openImportedScoreInEditor = (
    importedScore: ScoreData,
    toastMessage: string,
    compatibility: PrierCompatibilityContext | null = null
  ) => {
    handleStop();
    const importedProjectId = createProjectId();
    activeProjectIdRef.current = importedProjectId;
    setActiveProjectId(importedProjectId);
    setProjectHistory((prev) => {
      const { items } = upsertProjectInHistory(prev, {
        id: importedProjectId,
        score: importedScore,
        source: 'imported',
      });
      return items;
    });
    setActiveFileCompatibility(compatibility);
    setScore(importedScore);
    setActiveTrackId(importedScore.tracks[0]?.id || 'soprano');
    resetEditorSelections();
    setHasActiveSession(true);
    setAppView('editor');
    showToast(toastMessage, 'success');
  };

  const handleConfirmPrierImport = () => {
    if (!pendingPrierImport) return;
    const inspection = pendingPrierImport;
    setPendingPrierImport(null);

    const applied = applyPrierFileImport(inspection);
    if (!applied) {
      showToast('Gagal memproses atau meng-upgrade berkas proyek .prier.', 'error');
      return;
    }

    let message = `Berhasil membuka proyek: ${applied.score.metadata.title}`;
    if (applied.upgradedFromVersion !== null) {
      message = `Proyek di-upgrade (v${applied.upgradedFromVersion} → v${inspection.targetSchemaVersion}): ${applied.score.metadata.title}`;
    } else if (applied.compatibility.openedFromNewerSchema) {
      message = `Proyek versi lebih baru dibuka aman: ${applied.score.metadata.title}`;
    } else if (applied.compatibility.openedWithChecksumWarning) {
      message = `Proyek dipulihkan & dibuka: ${applied.score.metadata.title}`;
    }

    openImportedScoreInEditor(applied.score, message, applied.compatibility);
  };

  const handleCancelPrierImport = () => {
    setPendingPrierImport(null);
  };

  const loadImportedContent = (fileName: string, content: string) => {
    if (fileName.endsWith('.prier') || fileName.endsWith('.json')) {
      const inspection = inspectPrierFile(fileName, content);
      if (inspection.status === 'invalid') {
        showToast(inspection.errorMessage || 'Format file proyek .prier tidak valid.', 'error');
        return;
      }

      if (inspection.status === 'current') {
        const applied = applyPrierFileImport(inspection);
        if (!applied) {
          showToast('Format file proyek .prier tidak valid.', 'error');
          return;
        }
        openImportedScoreInEditor(
          applied.score,
          `Berhasil membuka proyek: ${applied.score.metadata.title}`,
          applied.compatibility
        );
        return;
      }

      // Older schema (needs-upgrade), newer schema (forward-compat), or integrity mismatch -> ask user first
      setPendingPrierImport(inspection);
    } else {
      const importedScore = importFromMusicXML(content);
      if (importedScore) {
        openImportedScoreInEditor(importedScore, `Berhasil mengimpor MusicXML: ${importedScore.metadata.title}`, null);
      } else {
        showToast('Gagal mengimpor file MusicXML. Pastikan format XML sesuai standar MusicXML 3.0 / 4.0.', 'error');
      }
    }
  };

  const processUploadedFile = (file: File) => {
    const sizeError = validateImportFileSize(file.size);
    if (sizeError) {
      showToast(sizeError, 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content !== 'string') {
        showToast('Isi berkas tidak dapat dibaca sebagai teks.', 'error');
        return;
      }
      loadImportedContent(file.name, content);
    };
    reader.onerror = () => {
      showToast('Gagal membaca berkas dari perangkat. Pastikan berkas tidak rusak atau terkunci.', 'error');
    };
    reader.readAsText(file);
  };

  // File Upload (MusicXML or JSON)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processUploadedFile(file);
    e.target.value = '';
  };

  const handleImportClick = () => {
    if (!isTauriRuntime()) {
      fileInputRef.current?.click();
      return;
    }

    void openTextFile({
      filterName: 'Proyek Prier & MusicXML',
      extensions: ['prier', 'json', 'musicxml', 'xml'],
    })
      .then((file) => {
        if (file) {
          loadImportedContent(file.name, file.content);
        }
      })
      .catch(() => {
        showToast('Gagal membuka berkas dari komputer.', 'error');
      });
  };

  // Load sample score (stays out of personal history until user edits or duplicates it)
  const handleSelectSampleScore = (key: string) => {
    const sample = SAMPLE_SCORES[key];
    if (sample) {
      handleStop();
      activeProjectIdRef.current = null;
      setActiveProjectId(null);
      setActiveFileCompatibility(null);
      setScore(sample);
      setActiveTrackId(sample.tracks[0]?.id || 'soprano');
      resetEditorSelections();
      setHasActiveSession(true);
      setAppView('editor');
    }
  };

  // Open New Project quick-form modal
  const handleNewScore = () => {
    setIsNewProjectModalOpen(true);
  };

  // Create new project from quick-form template
  const handleCreateNewProject = (options: NewProjectOptions) => {
    handleStop();
    const newScore = createScoreFromTemplate(options);
    const newProjectId = createProjectId();
    activeProjectIdRef.current = newProjectId;
    setActiveProjectId(newProjectId);
    setProjectHistory((prev) => {
      const { items } = upsertProjectInHistory(prev, {
        id: newProjectId,
        score: newScore,
        source: 'created',
      });
      return items;
    });
    const firstTrack = newScore.tracks[0];
    const firstTrackId = firstTrack?.id || 'soprano';
    const firstNote = firstTrack?.measures[0]?.notes[0];

    setActiveFileCompatibility(null);
    setScore(newScore);
    setActiveTrackId(firstTrackId);
    resetEditorSelections();
    if (firstTrack && firstNote) {
      setSelectedCoordinates({ trackId: firstTrackId, measureIndex: 0, noteIndex: 0 });
      setSelectedNoteIds([firstNote.id]);
    }
    setIsNewProjectModalOpen(false);
    setHasActiveSession(true);
    setAppView('editor');
    showToast(
      `Proyek baru dibuat: ${newScore.metadata.title} — tekan angka 1–7 untuk mulai mengisi not.`,
      'success'
    );
  };

  // Open project from local history
  const handleOpenHistoryProject = (historyItem: ProjectHistoryItem) => {
    handleStop();
    setProjectHistory((prev) => {
      const { items, item } = upsertProjectInHistory(prev, {
        id: historyItem.id,
        score: historyItem.score,
      });
      activeProjectIdRef.current = item.id;
      setActiveProjectId(item.id);
      return items;
    });
    setActiveFileCompatibility(null);
    setScore(historyItem.score);
    setActiveTrackId(historyItem.score.tracks[0]?.id || 'soprano');
    resetEditorSelections();
    setHasActiveSession(true);
    setAppView('editor');
  };

  const handleTogglePinProject = (id: string) => {
    setProjectHistory((prev) => togglePinProjectInHistory(prev, id));
  };

  const handleDuplicateProject = (id: string) => {
    setProjectHistory((prev) => {
      const { items, duplicated } = duplicateProjectInHistory(prev, id);
      if (duplicated) {
        showToast(`Proyek diduplikat: ${duplicated.score.metadata.title}`, 'success');
      }
      return items;
    });
  };

  const handleDeleteProject = (id: string) => {
    setProjectHistory((prev) => deleteProjectFromHistory(prev, id));
    if (activeProjectIdRef.current === id) {
      activeProjectIdRef.current = null;
      setActiveProjectId(null);
    }
    showToast('Proyek dihapus dari riwayat lokal.', 'info');
  };

  const handleGoHome = () => {
    handleStop();
    if (hasActiveSession && activeProjectIdRef.current) {
      setProjectHistory((prev) => {
        const { items } = upsertProjectInHistory(prev, {
          id: activeProjectIdRef.current,
          score,
        });
        return items;
      });
    }
    setAppView('onboarding');
  };

  const handleResumeEditor = () => {
    setAppView('editor');
  };

  const handleRenameScoreTitle = (nextTitle: string) => {
    const trimmed = nextTitle.trim();
    if (!trimmed) return;
    setScore((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        title: trimmed,
      },
    }));
  };

  const handleUpdateMetadata = useCallback((patch: Partial<ScoreMetadata>) => {
    setScore((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        ...patch,
      },
    }));
  }, [setScore]);

  // Transpose score
  const handleApplyTranspose = (options: TransposeOptions) => {
    const transposed = transposeScore(score, options);
    setScore(transposed);
  };

  // Apply visual aesthetics & typography
  const handleApplyAesthetics = (preset: TypographyPreset, aesthetics: ScoreAesthetics) => {
    setScore(prev => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        typographyPreset: preset,
        aesthetics,
      },
    }));
    showToast(`✓ Estetika diterapkan: ${preset}`);
  };

  // ================= COPY & PASTE ENGINE =================
  const handleCopy = useCallback(() => {
    const trk = score.tracks.find(t => t.id === activeTrackId);
    if (!trk) return;

    // Case 1: Entire measure is selected
    if (selectedMeasureIndex !== null) {
      const curMeasure = trk.measures[selectedMeasureIndex];
      if (!curMeasure) return;

      const clonedNotes = curMeasure.notes.map(n => ({ ...n }));
      const newClipboard: ScoreClipboard = {
        type: 'measure',
        measure: { ...curMeasure, notes: clonedNotes },
        notes: clonedNotes,
        sourceTrackId: activeTrackId,
        sourceMeasureIndex: selectedMeasureIndex,
      };

      setClipboard(newClipboard);
      showToast(`✓ Disalin: Birama ${selectedMeasureIndex + 1} (${clonedNotes.length} not)`);

      try {
        navigator.clipboard.writeText(JSON.stringify(newClipboard));
      } catch {
        // clipboard write optional
      }
      return;
    }

    // Case 2: Range of notes or single note selected
    if (selectedNoteIds.length > 0) {
      const notesToCopy: NoteItem[] = [];
      trk.measures.forEach(m => {
        m.notes.forEach(n => {
          if (selectedNoteIds.includes(n.id)) {
            notesToCopy.push({ ...n });
          }
        });
      });

      if (notesToCopy.length === 0) return;

      const newClipboard: ScoreClipboard = {
        type: 'notes',
        notes: notesToCopy,
        sourceTrackId: activeTrackId,
      };

      setClipboard(newClipboard);
      showToast(`✓ Disalin: ${notesToCopy.length} not ke papan klip`);

      try {
        navigator.clipboard.writeText(JSON.stringify(newClipboard));
      } catch {
        // ignore
      }
      return;
    }

    if (selectedNote) {
      const newClipboard: ScoreClipboard = {
        type: 'notes',
        notes: [{ ...selectedNote }],
        sourceTrackId: activeTrackId,
      };
      setClipboard(newClipboard);
      showToast(`✓ Disalin: Not ${selectedNote.numeral} ke papan klip`);
    }
  }, [activeTrackId, score, selectedMeasureIndex, selectedNoteIds, selectedNote, showToast]);

  const handlePaste = useCallback(() => {
    if (!clipboard || (!clipboard.notes?.length && !clipboard.measure)) {
      showToast('Papan klip kosong. Pilih not atau birama lalu tekan Ctrl+C.');
      return;
    }

    const beatsPerMeasure = score.metadata.timeSignature.beats || 4;

    // Determine target measure index and target offset
    let targetMeasureIdx = 0;
    let targetOffset = 0;

    if (selectedMeasureIndex !== null) {
      targetMeasureIdx = selectedMeasureIndex;
      targetOffset = 0;
    } else if (selectedCoordinates) {
      targetMeasureIdx = selectedCoordinates.measureIndex;
      const curTrk = score.tracks.find(t => t.id === activeTrackId);
      const curNote = curTrk?.measures[targetMeasureIdx]?.notes[selectedCoordinates.noteIndex];
      targetOffset = curNote ? curNote.offset : 0;
    } else {
      const curTrk = score.tracks.find(t => t.id === activeTrackId);
      targetMeasureIdx = curTrk ? curTrk.measures.length - 1 : 0;
      targetOffset = 0;
    }

    // Clone notes with new unique IDs
    const notesToPaste: NoteItem[] = clipboard.notes.map((n, idx) => ({
      ...n,
      id: `pasted_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
    }));

    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== activeTrackId) return t;

        // If clipboard is a measure and user selected a measure, replace target measure notes
        if (clipboard.type === 'measure' && selectedMeasureIndex !== null) {
          const updatedMeasures = t.measures.map((m, mI) => {
            if (mI !== targetMeasureIdx) return m;
            return {
              ...m,
              notes: notesToPaste.map(n => ({
                ...n,
                offset: n.offset,
              })),
            };
          });
          return { ...t, measures: updatedMeasures };
        }

        // Flow notes sequentially from targetMeasureIdx and targetOffset
        let currentMIdx = targetMeasureIdx;
        let currentOffset = targetOffset;
        let measuresCopy = t.measures.map(m => ({ ...m, notes: [...m.notes] }));

        if (measuresCopy[currentMIdx]) {
          measuresCopy[currentMIdx].notes = measuresCopy[currentMIdx].notes.filter(
            n => n.offset < currentOffset
          );
        }

        for (const note of notesToPaste) {
          if (currentOffset + 0.05 >= beatsPerMeasure) {
            currentMIdx++;
            currentOffset = 0;
            if (currentMIdx >= measuresCopy.length) {
              measuresCopy.push({
                id: `meas_${Date.now()}_${currentMIdx}`,
                measureNumber: measuresCopy.length + 1,
                notes: [],
                barlineType: 'single',
              });
            } else {
              measuresCopy[currentMIdx].notes = [];
            }
          }

          const placedNote: NoteItem = {
            ...note,
            offset: currentOffset,
          };

          if (measuresCopy[currentMIdx]) {
            measuresCopy[currentMIdx].notes.push(placedNote);
          }

          currentOffset += note.duration;
        }

        return { ...t, measures: measuresCopy };
      });

      return { ...prev, tracks: nextTracks };
    });

    const pastedIds = notesToPaste.map(n => n.id);
    setSelectedNoteIds(pastedIds);
    if (notesToPaste.length > 0) {
      setSelectedCoordinates({
        trackId: activeTrackId,
        measureIndex: targetMeasureIdx,
        noteIndex: 0,
      });
      if (notesToPaste[0].midiPitch > 0) {
        audioEngine.playNotePreview(notesToPaste[0].midiPitch, 0.35, activeTrackId as any);
      }
    }

    showToast(`✓ Ditempelkan ke Birama ${targetMeasureIdx + 1} (${notesToPaste.length} not)`);
  }, [clipboard, score, activeTrackId, selectedMeasureIndex, selectedCoordinates, setScore, showToast]);

  const handleDeleteSelectedNotesRange = useCallback(() => {
    if (selectedNoteIds.length === 0) return;
    setScore(prev => {
      const nextTracks = prev.tracks.map(t => {
        if (t.id !== activeTrackId) return t;
        const nextMeasures = t.measures.map(m => ({
          ...m,
          notes: m.notes.filter(n => !selectedNoteIds.includes(n.id)),
        }));
        return { ...t, measures: nextMeasures };
      });
      return { ...prev, tracks: nextTracks };
    });
    setSelectedNoteIds([]);
    setSelectedCoordinates(null);
    showToast('Not terpilih telah dihapus');
  }, [activeTrackId, selectedNoteIds, setScore, showToast]);

  const handleDeleteMeasure = useCallback((measureIndex: number) => {
    const trk = score.tracks[0];
    if (trk && trk.measures.length <= 1) {
      setScore(prev => ({
        ...prev,
        tracks: prev.tracks.map(t => ({
          ...t,
          measures: t.measures.map((m, mI) => mI === 0 ? { ...m, notes: [] } : m),
        })),
      }));
      setSelectedMeasureIndex(null);
      setSelectedNoteIds([]);
      showToast('Isi birama 1 telah dikosongkan');
      return;
    }

    setScore(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => {
        const filtered = t.measures.filter((_, mI) => mI !== measureIndex);
        const renumbered = filtered.map((m, idx) => ({ ...m, measureNumber: idx + 1 }));
        return { ...t, measures: renumbered };
      }),
      chords: (prev.chords || []).filter(c => c.measureIndex !== measureIndex).map(c => ({
        ...c,
        measureIndex: c.measureIndex > measureIndex ? c.measureIndex - 1 : c.measureIndex,
      })),
    }));
    setSelectedMeasureIndex(null);
    setSelectedNoteIds([]);
    showToast(`Birama ${measureIndex + 1} dihapus`);
  }, [score, setScore, showToast]);

  const expandSelection = useCallback((direction: 1 | -1) => {
    const trk = score.tracks.find(t => t.id === activeTrackId);
    if (!trk) return;

    const allNotes: Array<{ mIdx: number; nIdx: number; note: NoteItem }> = [];
    trk.measures.forEach((m, mI) => {
      m.notes.forEach((n, nI) => {
        allNotes.push({ mIdx: mI, nIdx: nI, note: n });
      });
    });

    if (allNotes.length === 0) return;

    if (!selectedCoordinates) {
      if (allNotes.length > 0) {
        setSelectedCoordinates({ trackId: activeTrackId, measureIndex: 0, noteIndex: 0 });
        setSelectedNoteIds([allNotes[0].note.id]);
      }
      return;
    }

    const currentIdx = allNotes.findIndex(
      item => item.mIdx === selectedCoordinates.measureIndex && item.nIdx === selectedCoordinates.noteIndex
    );
    if (currentIdx === -1) return;

    const targetIdx = Math.max(0, Math.min(allNotes.length - 1, currentIdx + direction));
    const targetItem = allNotes[targetIdx];

    if (!selectedNoteIds.includes(targetItem.note.id)) {
      setSelectedNoteIds(prev => [...prev, targetItem.note.id]);
    }
    setSelectedCoordinates({
      trackId: activeTrackId,
      measureIndex: targetItem.mIdx,
      noteIndex: targetItem.nIdx,
    });
    if (targetItem.note.midiPitch > 0) {
      audioEngine.playNotePreview(targetItem.note.midiPitch, 0.25, activeTrackId as any);
    }
  }, [activeTrackId, score, selectedCoordinates, selectedNoteIds]);

  // ================= KEYBOARD NAVIGATION HELPERS =================
  const navigateToPreviousNote = useCallback(() => {
    const trk = score.tracks.find(t => t.id === activeTrackId);
    if (!trk || trk.measures.length === 0) return;

    if (!selectedCoordinates || selectedCoordinates.trackId !== activeTrackId) {
      for (let m = trk.measures.length - 1; m >= 0; m--) {
        if (trk.measures[m].notes.length > 0) {
          const noteIdx = trk.measures[m].notes.length - 1;
          const note = trk.measures[m].notes[noteIdx];
          setSelectedCoordinates({
            trackId: activeTrackId,
            measureIndex: m,
            noteIndex: noteIdx,
          });
          setSelectedNoteIds(note ? [note.id] : []);
          if (note && note.midiPitch > 0) {
            audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
          }
          return;
        }
      }
      return;
    }

    const { measureIndex, noteIndex } = selectedCoordinates;
    if (noteIndex > 0) {
      const note = trk.measures[measureIndex].notes[noteIndex - 1];
      setSelectedCoordinates({
        trackId: activeTrackId,
        measureIndex,
        noteIndex: noteIndex - 1,
      });
      setSelectedNoteIds(note ? [note.id] : []);
      if (note && note.midiPitch > 0) {
        audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
      }
    } else if (measureIndex > 0) {
      for (let m = measureIndex - 1; m >= 0; m--) {
        const prevMeas = trk.measures[m];
        if (prevMeas.notes.length > 0) {
          const targetNoteIdx = prevMeas.notes.length - 1;
          const note = prevMeas.notes[targetNoteIdx];
          setSelectedCoordinates({
            trackId: activeTrackId,
            measureIndex: m,
            noteIndex: targetNoteIdx,
          });
          setSelectedNoteIds(note ? [note.id] : []);
          if (note && note.midiPitch > 0) {
            audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
          }
          return;
        }
      }
    }
  }, [score, activeTrackId, selectedCoordinates]);

  const navigateToNextNote = useCallback(() => {
    const trk = score.tracks.find(t => t.id === activeTrackId);
    if (!trk || trk.measures.length === 0) return;

    if (!selectedCoordinates || selectedCoordinates.trackId !== activeTrackId) {
      for (let m = 0; m < trk.measures.length; m++) {
        if (trk.measures[m].notes.length > 0) {
          const note = trk.measures[m].notes[0];
          setSelectedCoordinates({
            trackId: activeTrackId,
            measureIndex: m,
            noteIndex: 0,
          });
          setSelectedNoteIds(note ? [note.id] : []);
          if (note && note.midiPitch > 0) {
            audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
          }
          return;
        }
      }
      return;
    }

    const { measureIndex, noteIndex } = selectedCoordinates;
    const curMeas = trk.measures[measureIndex];
    if (noteIndex + 1 < curMeas.notes.length) {
      const note = curMeas.notes[noteIndex + 1];
      setSelectedCoordinates({
        trackId: activeTrackId,
        measureIndex,
        noteIndex: noteIndex + 1,
      });
      setSelectedNoteIds(note ? [note.id] : []);
      if (note && note.midiPitch > 0) {
        audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
      }
    } else if (measureIndex + 1 < trk.measures.length) {
      for (let m = measureIndex + 1; m < trk.measures.length; m++) {
        const nextMeas = trk.measures[m];
        if (nextMeas.notes.length > 0) {
          const note = nextMeas.notes[0];
          setSelectedCoordinates({
            trackId: activeTrackId,
            measureIndex: m,
            noteIndex: 0,
          });
          setSelectedNoteIds(note ? [note.id] : []);
          if (note && note.midiPitch > 0) {
            audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
          }
          return;
        }
      }
    }
  }, [score, activeTrackId, selectedCoordinates]);

  const jumpMeasure = useCallback((delta: number) => {
    const trk = score.tracks.find(t => t.id === activeTrackId);
    if (!trk || trk.measures.length === 0) return;

    const currentMIdx = selectedCoordinates ? selectedCoordinates.measureIndex : 0;
    const targetMIdx = Math.max(0, Math.min(trk.measures.length - 1, currentMIdx + delta));
    const targetMeas = trk.measures[targetMIdx];
    if (targetMeas && targetMeas.notes.length > 0) {
      const note = targetMeas.notes[0];
      setSelectedCoordinates({
        trackId: activeTrackId,
        measureIndex: targetMIdx,
        noteIndex: 0,
      });
      setSelectedNoteIds(note ? [note.id] : []);
      if (note && note.midiPitch > 0) {
        audioEngine.playNotePreview(note.midiPitch, 0.25, activeTrackId as any);
      }
    }
  }, [score, activeTrackId, selectedCoordinates]);

  // ================= GLOBAL KEYBOARD SHORTCUTS =================
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (appView !== 'editor') return;

      // Don't intercept if user is typing in form controls
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Check if any modal is currently open
      const isAnyModalOpen =
        Boolean(pendingPrierImport) ||
        isNewProjectModalOpen ||
        isShortcutsModalOpen ||
        isLyricModalOpen ||
        isExportModalOpen ||
        isTransposeModalOpen ||
        isAestheticsModalOpen ||
        isVocalStudioOpen;

      // Escape: close open dialogs or deselect
      if (e.key === 'Escape') {
        e.preventDefault();
        if (pendingPrierImport) { setPendingPrierImport(null); return; }
        if (isNewProjectModalOpen) { setIsNewProjectModalOpen(false); return; }
        if (isVocalStudioOpen) { setIsVocalStudioOpen(false); return; }
        if (isShortcutsModalOpen) { setIsShortcutsModalOpen(false); return; }
        if (isLyricModalOpen) { setIsLyricModalOpen(false); return; }
        if (isExportModalOpen) { setIsExportModalOpen(false); return; }
        if (isTransposeModalOpen) { setIsTransposeModalOpen(false); return; }
        if (isAestheticsModalOpen) { setIsAestheticsModalOpen(false); return; }
        if (isInspectorOpen) { setIsInspectorOpen(false); return; }
        setSelectedCoordinates(null);
        setSelectedChordId(null);
        setSelectedSlurTieId(null);
        return;
      }

      if (isAnyModalOpen) {
        return;
      }

      // Copy: Ctrl+C or Cmd+C
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        handleCopy();
        return;
      }

      // Paste: Ctrl+V or Cmd+V
      if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        handlePaste();
        return;
      }

      // Space: Toggle Play / Pause
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (isPlaying) {
          handlePause();
        } else {
          handlePlay();
        }
        return;
      }

      // Shortcuts Modal '?'
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setIsShortcutsModalOpen(true);
        return;
      }

      // Collapse Sidebar 'b' or 'B'
      if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsSidebarCollapsed(prev => !prev);
        return;
      }

      // Collapse All Top Panels (Focus / Spacious Canvas Mode) 'f' or 'F'
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsTopPanelsCollapsed(prev => !prev);
        return;
      }

      // Cycle vocal track 'v' or 'V' dynamically across existing score tracks
      if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setActiveTrackId(getNextTrackId(score.tracks, activeTrackId));
        return;
      }

      // Toggle Right Inspector Panel 'i' or 'I'
      if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsInspectorOpen(prev => !prev);
        return;
      }

      // Toggle Chord Panel tab in Right Inspector 'k' or 'K'
      if ((e.key === 'k' || e.key === 'K') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleToggleInspectorTab('chords');
        return;
      }

      // Open Lyric Modal 'l' or 'L'
      if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsLyricModalOpen(true);
        return;
      }

      // Open Transpose Modal 't' or 'T'
      if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsTransposeModalOpen(true);
        return;
      }

      // Open Aesthetics Modal 'a' or 'A' (when no note is actively being typed)
      if ((e.key === 'a' || e.key === 'A') && !e.ctrlKey && !e.metaKey && !e.altKey && !selectedNote) {
        e.preventDefault();
        setIsAestheticsModalOpen(true);
        return;
      }

      // Add Measure 'm' or 'M'
      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleAddMeasure();
        return;
      }

      // Backspace / Delete: Delete selected note / range / measure / chord / slur
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (selectedMeasureIndex !== null) {
          handleDeleteMeasure(selectedMeasureIndex);
        } else if (selectedNoteIds.length > 1) {
          handleDeleteSelectedNotesRange();
        } else if (selectedCoordinates) {
          handleDeleteSelectedNote();
        } else if (selectedChordId) {
          handleDeleteChord(selectedChordId);
        } else if (selectedSlurTieId) {
          handleDeleteSlurTie(selectedSlurTieId);
        }
        return;
      }

      // Solfege Digits 1 to 7 and 0 (Rest note)
      if (['0', '1', '2', '3', '4', '5', '6', '7'].includes(e.key) && !e.ctrlKey && !e.metaKey) {
        // Alt + '0': reset accidental to natural
        if (e.altKey && e.key === '0') {
          e.preventDefault();
          if (selectedNote && selectedNote.numeral !== 0) {
            handleUpdateSelectedNote({
              accidental: 'natural',
              midiPitch: notAngkaToMidi(selectedNote.numeral, selectedNote.octave, 'natural', score.metadata.keyRoot),
            });
          }
          return;
        }

        if (!e.altKey) {
          e.preventDefault();
          const num = parseInt(e.key) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
          if (selectedNote) {
            const midi = num === 0 ? 0 : notAngkaToMidi(num, selectedNote.octave, selectedNote.accidental, score.metadata.keyRoot);
            handleUpdateSelectedNote({
              numeral: num,
              midiPitch: midi,
              isExtensionDot: false,
            });
            if (midi > 0) {
              audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
            }
          } else {
            handleInsertNote(num, 0, 'natural', 1.0);
          }
          return;
        }
      }

      // Period '.' for extension dot (titik perpanjangan)
      if (e.key === '.' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleAddExtensionDot();
        return;
      }

      // Arrow Up / Down for Octave and Chromatics
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.altKey) {
          // Sharp / coret naik (1̸)
          if (selectedNote && selectedNote.numeral !== 0) {
            const midi = notAngkaToMidi(selectedNote.numeral, selectedNote.octave, 'sharp', score.metadata.keyRoot);
            handleUpdateSelectedNote({ accidental: 'sharp', midiPitch: midi });
            audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
          }
        } else {
          // Increase octave
          if (selectedNote && selectedNote.numeral !== 0) {
            const nextOct = Math.min(2, selectedNote.octave + 1);
            const midi = notAngkaToMidi(selectedNote.numeral, nextOct, selectedNote.accidental, score.metadata.keyRoot);
            handleUpdateSelectedNote({ octave: nextOct, midiPitch: midi });
            audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
          }
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.altKey) {
          // Flat / coret turun (7\)
          if (selectedNote && selectedNote.numeral !== 0) {
            const midi = notAngkaToMidi(selectedNote.numeral, selectedNote.octave, 'flat', score.metadata.keyRoot);
            handleUpdateSelectedNote({ accidental: 'flat', midiPitch: midi });
            audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
          }
        } else {
          // Decrease octave
          if (selectedNote && selectedNote.numeral !== 0) {
            const nextOct = Math.max(-2, selectedNote.octave - 1);
            const midi = notAngkaToMidi(selectedNote.numeral, nextOct, selectedNote.accidental, score.metadata.keyRoot);
            handleUpdateSelectedNote({ octave: nextOct, midiPitch: midi });
            audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
          }
        }
        return;
      }

      // Shift + Arrow Left / Right: Expand range selection
      if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        expandSelection(e.key === 'ArrowRight' ? 1 : -1);
        return;
      }

      // Arrow Left / Right: Note navigation
      if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        navigateToPreviousNote();
        return;
      }

      if (e.key === 'ArrowRight' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        navigateToNextNote();
        return;
      }

      // Tab / Shift+Tab: Measure jumping
      if (e.key === 'Tab') {
        e.preventDefault();
        jumpMeasure(e.shiftKey ? -1 : 1);
        return;
      }

      // Duration hotkeys
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'q' || e.key === 'Q') {
          e.preventDefault();
          if (selectedNote) handleUpdateSelectedNote({ duration: 1.0 });
          return;
        }
        if (e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          if (selectedNote) handleUpdateSelectedNote({ duration: 0.5 });
          return;
        }
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          if (selectedNote) handleUpdateSelectedNote({ duration: 0.25 });
          return;
        }
        if (e.key === 'h' || e.key === 'H') {
          e.preventDefault();
          if (selectedNote) handleUpdateSelectedNote({ duration: 2.0 });
          return;
        }
        if (e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (selectedNote) handleUpdateSelectedNote({ duration: 4.0 });
          return;
        }
        if (e.key === '[') {
          e.preventDefault();
          if (selectedNote) {
            const nextDur = Math.max(0.25, selectedNote.duration > 1 ? selectedNote.duration - 1 : selectedNote.duration / 2);
            handleUpdateSelectedNote({ duration: nextDur });
          }
          return;
        }
        if (e.key === ']') {
          e.preventDefault();
          if (selectedNote) {
            const nextDur = Math.min(4.0, selectedNote.duration < 1 ? selectedNote.duration * 2 : selectedNote.duration + 1);
            handleUpdateSelectedNote({ duration: nextDur });
          }
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    appView,
    selectedCoordinates,
    selectedNote,
    selectedChordId,
    selectedSlurTieId,
    activeTrackId,
    activeTrack,
    score,
    isPlaying,
    isNewProjectModalOpen,
    isShortcutsModalOpen,
    isLyricModalOpen,
    isExportModalOpen,
    isTransposeModalOpen,
    isAestheticsModalOpen,
    isVocalStudioOpen,
    isInspectorOpen,
    handleToggleInspectorTab,
    handlePause,
    handlePlay,
    handleDeleteSelectedNote,
    handleDeleteChord,
    handleDeleteSlurTie,
    handleAddMeasure,
    handleAddExtensionDot,
    handleInsertNote,
    handleUpdateSelectedNote,
    navigateToPreviousNote,
    navigateToNextNote,
    jumpMeasure,
    handleCopy,
    handlePaste,
    expandSelection,
    handleDeleteSelectedNotesRange,
    handleDeleteMeasure,
    selectedMeasureIndex,
    selectedNoteIds,
  ]);

  const toastBanner = toastState ? (
    <div
      role={toastState.tone === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-4 right-4 z-50 max-w-md px-3.5 py-2 rounded-md border text-xs font-medium shadow-lg flex items-center gap-2 pointer-events-none ${
        toastState.tone === 'error'
          ? 'bg-[#FEF2F2] dark:bg-[#2B1416] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
          : toastState.tone === 'success'
            ? 'bg-[#F0FDF4] dark:bg-[#11261B] border-[#BBF7D0] dark:border-[#14532D] text-[#166534] dark:text-[#86EFAC]'
            : 'bg-[#18181B] dark:bg-[#27272D] border-[#2E2D2B] dark:border-[#3F3F46] text-[#FAF9F6] dark:text-[#F4F4F5]'
      }`}
    >
      {toastState.tone === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#DC2626] dark:text-[#F87171]" />}
      {toastState.tone === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />}
      <span>{toastState.text}</span>
    </div>
  ) : null;

  if (appView === 'onboarding') {
    return (
      <>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept=".musicxml,.xml,.mxl,.prier,.json"
          aria-label="Impor berkas partitur"
          className="hidden"
        />
        <OnboardingHub
          projects={projectHistory}
          activeProjectId={activeProjectId}
          hasActiveSession={hasActiveSession}
          activeScoreTitle={score.metadata.title}
          recoveryDraft={recoveryDraft}
          theme={uiTheme}
          onToggleTheme={handleToggleTheme}
          onOpenNewProjectModal={() => setIsNewProjectModalOpen(true)}
          onImportProjectClick={handleImportClick}
          onDropProjectFile={processUploadedFile}
          onOpenProject={handleOpenHistoryProject}
          onTogglePinProject={handleTogglePinProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onSelectSampleScore={handleSelectSampleScore}
          onResumeEditor={handleResumeEditor}
          onRestoreRecoveryDraft={handleRestoreRecoveryDraft}
          onDismissRecoveryDraft={handleDismissRecoveryDraft}
        />
        <NewProjectModal
          isOpen={isNewProjectModalOpen}
          onClose={() => setIsNewProjectModalOpen(false)}
          onCreateProject={handleCreateNewProject}
        />
        <PrierFileCompatibilityModal
          inspection={pendingPrierImport}
          onConfirm={handleConfirmPrierImport}
          onCancel={handleCancelPrierImport}
        />
        {toastBanner}
      </>
    );
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#E6E3DC] dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] font-sans transition-colors">
      {/* Top Chrome: Full 3-Bar Stack OR Ultra-Slim 32px Restore Strip */}
      {isTopPanelsCollapsed ? (
        <div className="flex items-center justify-between gap-4 px-4 h-9 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-b border-[#DCD9D0] dark:border-[#2C2C32] select-none shrink-0 text-xs transition-colors">
          {/* Keep file input mounted even while top panels are collapsed */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".musicxml,.xml,.mxl,.prier,.json"
            aria-label="Impor berkas partitur"
            className="hidden"
          />

          <div className="flex items-center gap-3 min-w-0">
            <span className="font-serif text-sm font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap shrink-0">
              Prier
            </span>
            <span className="h-3.5 w-px bg-[#DCD9D0] dark:bg-[#2C2C32]" aria-hidden="true" />
            <button
              type="button"
              onClick={handleGoHome}
              title="Kembali ke Beranda & Riwayat Proyek"
              aria-label="Beranda Proyek"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </button>
            <span className="h-3.5 w-px bg-[#DCD9D0] dark:bg-[#2C2C32]" aria-hidden="true" />
            <span className="font-medium text-[#18181B] dark:text-[#F4F4F5] truncate">
              {score.metadata.title}
            </span>
            <span className="hidden sm:inline text-[11px] text-[#78716C] dark:text-[#9CA3AF] font-mono whitespace-nowrap">
              Do = {score.metadata.keyRoot} · {score.metadata.bpm} BPM
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-pressed={uiTheme === 'dark'}
              aria-label={uiTheme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              title={uiTheme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
              className="p-1 rounded text-[#57534E] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
            >
              {uiTheme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={isPlaying ? handlePause : handlePlay}
              title={isPlaying ? 'Jeda Pemutaran (Spasi)' : 'Putar Partitur (Spasi)'}
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
              className={`p-1 rounded transition-colors cursor-pointer ${
                isPlaying
                  ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white'
                  : 'text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D]'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleStop}
              title="Hentikan & Kembali ke Awal"
              aria-label="Hentikan"
              className="p-1 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>

            <span className="h-3.5 w-px bg-[#DCD9D0] dark:bg-[#2C2C32] mx-1" aria-hidden="true" />

            <PanelToggleButton
              direction="top"
              mode="expand"
              onClick={() => setIsTopPanelsCollapsed(false)}
              label="Tampilkan Panel Atas"
              shortcut="F"
              title="Tampilkan Kembali Semua Panel Atas (F)"
            />
          </div>
        </div>
      ) : (
        <>
          {/* 1. Top Bar Navigation */}
          <HeaderNav
            scoreTitle={score.metadata.title}
            scoreMetaSummary={`Do = ${score.metadata.keyRoot} · ${score.metadata.timeSignature.beats}/${score.metadata.timeSignature.beatType} · ${score.metadata.bpm} BPM · ${score.tracks.length} suara`}
            onRenameTitle={handleRenameScoreTitle}
            onGoHome={handleGoHome}
            onNewScore={handleNewScore}
            onImportMusicXmlClick={handleImportClick}
            onOpenExportModal={() => setIsExportModalOpen(true)}
            fileInputRef={fileInputRef}
            onFileUpload={handleFileUpload}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            onOpenTransposeModal={() => setIsTransposeModalOpen(true)}
            onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
            onOpenAestheticsModal={() => setIsAestheticsModalOpen(true)}
            onCollapseTopPanels={() => setIsTopPanelsCollapsed(true)}
            isInspectorOpen={isInspectorOpen}
            onToggleInspector={() => setIsInspectorOpen(prev => !prev)}
            theme={uiTheme}
            onToggleTheme={handleToggleTheme}
          />

          {/* 2. Playback Transport & Global Controls Toolbar */}
          <PlaybackControls
            isPlaying={isPlaying}
            onPlay={handlePlay}
            onPause={handlePause}
            onStop={handleStop}
            bpm={score.metadata.bpm}
            onChangeBpm={(bpm) => setScore(prev => ({ ...prev, metadata: { ...prev.metadata, bpm } }))}
            metronome={metronome}
            onToggleMetronome={handleToggleMetronome}
            keyRoot={score.metadata.keyRoot}
            onChangeKeyRoot={handleChangeKeyRoot}
            currentBeat={currentPlaybackBeat}
            beatsPerMeasure={score.metadata.timeSignature.beats}
            typographyPreset={score.metadata.typographyPreset}
            onChangeTypographyPreset={(preset) => {
              setScore(prev => ({ ...prev, metadata: { ...prev.metadata, typographyPreset: preset } }));
              showToast(`Tipografi: ${preset}`);
            }}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            zoomLevel={zoomLevel}
            onChangeZoom={(delta) => setZoomLevel(prev => Math.max(0.6, Math.min(1.6, prev + delta)))}
            playbackEngineMode={playbackEngineMode}
            onChangePlaybackEngineMode={handleChangePlaybackEngineMode}
            onOpenVocalStudio={() => {
              setVocalStudioInitialTab('phonemes');
              setIsVocalStudioOpen(true);
            }}
            hasHumanVocalAudio={humanAudioFingerprint !== null}
          />

          {/* 3. Notation Editing Palette Toolbar (Collapsible) */}
          <NotationToolbar
            selectedNote={selectedNote}
            onUpdateSelectedNote={handleUpdateSelectedNote}
            onInsertNote={handleInsertNote}
            onAddExtensionDot={handleAddExtensionDot}
            onDeleteSelectedNote={handleDeleteSelectedNote}
            onAddMeasure={handleAddMeasure}
            onOpenLyricModal={() => setIsLyricModalOpen(true)}
            onToggleChordPanel={() => handleToggleInspectorTab('chords')}
            onToggleSlurInspector={() => handleToggleInspectorTab('slurs')}
            isChordPanelOpen={isChordPanelOpen}
            isSlurInspectorOpen={isSlurInspectorOpen}
            keyRoot={score.metadata.keyRoot}
            activeTrack={activeTrack}
            isCollapsed={isToolbarCollapsed}
            onToggleCollapse={() => setIsToolbarCollapsed(prev => !prev)}
            onCopy={handleCopy}
            onPaste={handlePaste}
            canCopy={selectedNoteIds.length > 0 || selectedMeasureIndex !== null || !!selectedNote}
            canPaste={!!clipboard}
            selectedMeasureIndex={selectedMeasureIndex ?? selectedCoordinates?.measureIndex ?? null}
            selectedMeasure={
              (selectedMeasureIndex ?? selectedCoordinates?.measureIndex) !== null &&
              (selectedMeasureIndex ?? selectedCoordinates?.measureIndex) !== undefined
                ? score.tracks[0]?.measures[(selectedMeasureIndex ?? selectedCoordinates?.measureIndex)!] || null
                : null
            }
            onUpdateMeasureProperties={handleUpdateMeasureProperties}
            selectedNoteCount={selectedNoteIds.length}
            showInlineEngravingStrip={false}
          />
        </>
      )}

      {/* Auto-Save Crash Recovery Banner */}
      {recoveryDraft && (
        <div
          role="region"
          aria-label="Pemulihan Draf Tersimpan"
          className="flex items-center justify-between gap-3 px-4 py-1.5 bg-[#FEFCE8] dark:bg-[#2A2210] border-b border-[#FDE68A] dark:border-[#5C4716] text-xs text-[#854D0E] dark:text-[#FDE68A] print:hidden"
        >
          <div className="flex items-center gap-2 min-w-0">
            <RotateCcw className="w-3.5 h-3.5 shrink-0 text-[#A16207] dark:text-[#FACC15]" />
            <span className="truncate">
              Draf tersimpan otomatis ditemukan: <strong>{recoveryDraft.score.metadata.title}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRestoreRecoveryDraft}
              className="px-2.5 py-1 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              Pulihkan Draf
            </button>
            <button
              type="button"
              onClick={handleDismissRecoveryDraft}
              title="Abaikan draf tersimpan"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[#854D0E] dark:text-[#FDE68A] hover:bg-[#FEF08A]/70 dark:hover:bg-[#423414] text-[11px] font-medium transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Abaikan</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. Main Multi-Panel Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Dynamic Voice Tracks Manager & Mixer (Collapsible) */}
        <SATBTrackManager
          tracks={score.tracks}
          activeTrackId={activeTrackId}
          onSelectTrack={setActiveTrackId}
          onToggleMute={handleToggleMute}
          onToggleSolo={handleToggleSolo}
          onChangeVolume={handleChangeVolume}
          onAddTrack={handleAddTrack}
          onRenameTrack={handleRenameTrack}
          onToggleTrackClef={handleToggleTrackClef}
          onDeleteTrack={handleDeleteTrack}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
        />

        {/* Center Content Area */}
        <div
          ref={centerWorkspaceRef}
          className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#E6E3DC] dark:bg-[#121214] transition-colors"
        >
          {/* Top Panel: Engraving Canvas (Not Angka Score with Chords & Slurs) */}
          {(viewMode === 'dual' || viewMode === 'not-angka-only' || viewMode === 'with-staff') && (
            <div className="flex-1 min-h-0 overflow-auto bg-[#E6E3DC] dark:bg-[#121214] relative transition-colors">
              <ErrorBoundary variant="panel" panelName="Kanvas Partitur">
                <EngravingCanvas
                  score={score}
                  activeTrackId={activeTrackId}
                  selectedNoteId={selectedNote?.id || null}
                  selectedNoteIds={selectedNoteIds}
                  selectedMeasureIndex={selectedMeasureIndex}
                  onSelectMeasure={handleSelectMeasure}
                  onSelectNote={handleSelectNote}
                  onUpdateNoteLyric={handleUpdateNoteLyric}
                  currentPlaybackBeat={currentPlaybackBeat}
                  zoomLevel={zoomLevel}
                  svgRef={svgRef}
                  selectedChordId={selectedChordId}
                  onSelectChord={handleSelectChord}
                  onAddChordAtMeasure={handleAddChordAtMeasure}
                  selectedSlurTieId={selectedSlurTieId}
                  onSelectSlurTie={handleSelectSlurTie}
                  onUpdateSlurTie={handleUpdateSlurTie}
                />
              </ErrorBoundary>
            </div>
          )}

          {/* Draggable Horizontal Splitter between Engraving Canvas and Bottom Dock */}
          {(viewMode === 'dual' || viewMode === 'with-staff') && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Ubah tinggi panel bawah"
              aria-valuenow={bottomPanelHeight}
              tabIndex={0}
              data-testid="bottom-panel-splitter"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizingBottomPanel(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  handleResizeBottomPanelByKey(24);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  handleResizeBottomPanelByKey(-24);
                }
              }}
              title="Seret ke atas/bawah untuk mengubah tinggi panel bawah"
              className={`h-2 shrink-0 cursor-row-resize flex items-center justify-center border-y transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E79] ${
                isResizingBottomPanel
                  ? 'bg-[#D8E5F2] dark:bg-[#1E3A5F] border-[#1E4E79] dark:border-[#60A5FA]'
                  : 'bg-[#E6E3DC] dark:bg-[#141417] border-[#D5D1C7] dark:border-[#2C2C32] hover:bg-[#DDD9CE] dark:hover:bg-[#1F1F26]'
              }`}
            >
              <span className="w-10 h-1 rounded-full bg-[#B8B4A8] dark:bg-[#3F3F48]" aria-hidden="true" />
            </div>
          )}

          {/* Banner when Piano Roll is hidden to easily restore */}
          {viewMode === 'not-angka-only' && (
            <div className="px-4 py-1 bg-[#F4F2EC] dark:bg-[#1A1A1E] border-t border-[#DCD9D0] dark:border-[#2C2C32] flex items-center justify-between text-xs text-[#57534E] dark:text-[#A1A1AA] select-none shrink-0 transition-colors">
              <span className="text-[11px]">Mode Lembar Penuh Not Angka</span>
              <PanelToggleButton
                direction="bottom"
                mode="expand"
                onClick={() => setViewMode('dual')}
                label="Tampilkan Piano Roll MIDI"
                title="Tampilkan kembali MIDI Piano Roll di bagian bawah"
              />
            </div>
          )}

          {/* Optional Companion: Western Staff Notation */}
          {viewMode === 'with-staff' && (
            <div
              style={{ height: `${bottomPanelHeight}px` }}
              className="shrink-0 overflow-y-auto p-3 bg-[#F4F2EC] dark:bg-[#161619] transition-colors"
            >
              <ErrorBoundary variant="panel" panelName="Not Balok">
                <StaffNotation
                  score={score}
                  activeTrackId={activeTrackId}
                  currentPlaybackBeat={currentPlaybackBeat}
                  isPlaying={isPlaying}
                />
              </ErrorBoundary>
            </div>
          )}

          {/* Bottom Panel: Interactive MIDI Piano Roll Sequencer */}
          {(viewMode === 'dual' || viewMode === 'piano-roll-only') && (
            <div
              style={viewMode === 'dual' ? { height: `${bottomPanelHeight}px` } : undefined}
              className={viewMode === 'dual' ? 'shrink-0 min-h-[180px]' : 'flex-1 min-h-0'}
            >
              <ErrorBoundary variant="panel" panelName="Piano Roll">
                <PianoRoll
                  score={score}
                  activeTrackId={activeTrackId}
                  selectedNoteId={selectedNote?.id || null}
                  onSelectNote={handleSelectNote}
                  onAddNoteAtMidi={handleAddNoteAtMidi}
                  onDeleteNote={handleDeleteNoteById}
                  onUpdateNoteDuration={handleUpdateNoteDuration}
                  onQuantizeTrack={handleQuantizeTrack}
                  currentPlaybackBeat={currentPlaybackBeat}
                  onCollapse={viewMode === 'dual' ? () => setViewMode('not-angka-only') : undefined}
                />
              </ErrorBoundary>
            </div>
          )}
        </div>

        {/* Collapsible Right Inspector Panel: Properti, Akor, Busur, Info */}
        <RightInspectorPanel
          isOpen={isInspectorOpen}
          activeTab={inspectorTab}
          onChangeTab={setInspectorTab}
          onClose={() => setIsInspectorOpen(false)}
          score={score}
          activeTrackName={activeTrack?.name || 'Sopran'}
          selectedNote={selectedNote}
          selectedMeasureIndex={selectedMeasureIndex ?? selectedCoordinates?.measureIndex ?? null}
          selectedMeasure={
            (selectedMeasureIndex ?? selectedCoordinates?.measureIndex) !== null &&
            (selectedMeasureIndex ?? selectedCoordinates?.measureIndex) !== undefined
              ? score.tracks[0]?.measures[(selectedMeasureIndex ?? selectedCoordinates?.measureIndex)!] || null
              : null
          }
          totalMeasures={score.tracks[0]?.measures.length || 1}
          onUpdateSelectedNote={handleUpdateSelectedNote}
          onDeleteSelectedNote={handleDeleteSelectedNote}
          onUpdateMeasureProperties={handleUpdateMeasureProperties}
          onDeleteMeasure={handleDeleteMeasure}
          onUpdateMetadata={handleUpdateMetadata}
          selectedChord={selectedChord}
          onUpdateChord={handleUpdateChord}
          onDeleteChord={handleDeleteChord}
          onAddChord={handleAddChordAtMeasure}
          onApplyProgression={handleApplyProgression}
          selectedSlurTie={selectedSlurTie}
          onUpdateSlurTie={handleUpdateSlurTie}
          onDeleteSlurTie={handleDeleteSlurTie}
          onAddSlurTieFromSelectedNote={handleAddSlurTieFromSelectedNote}
        />
      </div>

      {/* 5. Automated Indonesian Lyric Syllabification Modal */}
      <LyricModal
        isOpen={isLyricModalOpen}
        onClose={() => setIsLyricModalOpen(false)}
        score={score}
        activeTrackId={activeTrackId}
        onApplyLyrics={handleApplyLyrics}
      />

      {/* 6. Interoperability & Export Modal (MusicXML, SVG, PDF, Project) */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        score={score}
        compatibility={activeFileCompatibility}
        getSvgElement={() => svgRef.current}
      />

      {/* 7. Musical Interval Transposition Modal */}
      <TransposeModal
        isOpen={isTransposeModalOpen}
        onClose={() => setIsTransposeModalOpen(false)}
        score={score}
        activeTrackId={activeTrackId}
        selectedMeasureIndex={selectedCoordinates?.measureIndex ?? 0}
        onApplyTranspose={handleApplyTranspose}
      />

      {/* 8. Keyboard Shortcuts Guide Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      {/* 9. Visual Aesthetics & Typography Modal */}
      <AestheticsModal
        isOpen={isAestheticsModalOpen}
        onClose={() => setIsAestheticsModalOpen(false)}
        metadata={score.metadata}
        onApplyAesthetics={handleApplyAesthetics}
      />

      {/* 10. Offline Singing Vocal Studio Modal (Formant, Phonemes, OpenUTAU/DiffSinger, WAV Sync) */}
      <VocalStudioModal
        isOpen={isVocalStudioOpen}
        initialTab={vocalStudioInitialTab}
        onClose={() => setIsVocalStudioOpen(false)}
        score={score}
        activeTrackId={activeTrackId}
        playbackMode={playbackEngineMode}
        onChangePlaybackMode={setPlaybackEngineMode}
        vocalLanguage={vocalLanguage}
        onChangeVocalLanguage={handleChangeVocalLanguage}
        onUpdateTrackVocalSettings={handleUpdateTrackVocalSettings}
        humanAudioFingerprint={humanAudioFingerprint}
        onHumanAudioChanged={setHumanAudioFingerprint}
        onPlayScore={handlePlay}
        onNotify={showToast}
      />

      {/* 11. New Project Quick-Form Modal */}
      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        onCreateProject={handleCreateNewProject}
      />

      {/* 11b. .prier Format Upgrade & Forward-Compatibility Confirmation Modal */}
      <PrierFileCompatibilityModal
        inspection={pendingPrierImport}
        onConfirm={handleConfirmPrierImport}
        onCancel={handleCancelPrierImport}
      />

      {/* 12. Toast Notification Banner (Severity-Aware: info | success | error) */}
      {toastBanner}
    </div>
  );
}
