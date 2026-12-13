import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { audioEngine } from '../audioSynth';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';

describe('audioSynth', () => {
  beforeEach(() => {
    audioEngine.stop();
    audioEngine.setMetronome(false);
    vi.useFakeTimers();
  });

  afterEach(() => {
    audioEngine.stop();
    vi.useRealTimers();
  });

  it('toggles metronome state', () => {
    expect(audioEngine.getMetronome()).toBe(false);
    audioEngine.setMetronome(true);
    expect(audioEngine.getMetronome()).toBe(true);
  });

  it('previews single notes across all SATB voice parts and skips rests', () => {
    audioEngine.playNotePreview(0, 0.5, 'soprano'); // Rest should early return
    audioEngine.playNotePreview(60, 0.5, 'soprano');
    audioEngine.playNotePreview(57, 0.5, 'alto');
    audioEngine.playNotePreview(52, 0.5, 'tenor');
    audioEngine.playNotePreview(45, 0.5, 'bass');
    expect(audioEngine.getIsPlaying()).toBe(false);
  });

  it('previews polyphonic chord voicings and skips empty arrays', () => {
    audioEngine.playChordPreview([]);
    audioEngine.playChordPreview([48, 55, 60, 64], 0.8);
    expect(audioEngine.getIsPlaying()).toBe(false);
  });

  it('plays, updates beat cursor, pauses, and stops full SATB score with metronome and solo/mute filtering', () => {
    const onBeat = vi.fn();
    const onState = vi.fn();
    audioEngine.setCallbacks(onBeat, onState);
    audioEngine.setMetronome(true);

    const scoreCopy = {
      ...INDONESIA_RAYA_SCORE,
      tracks: INDONESIA_RAYA_SCORE.tracks.map((t, idx) => ({
        ...t,
        muted: idx === 1, // Alto muted
        solo: idx === 0, // Sopran solo
      })),
    };

    audioEngine.playScore(scoreCopy, 0);
    expect(audioEngine.getIsPlaying()).toBe(true);
    expect(onState).toHaveBeenCalledWith(true);
    const activeSourcesOnPlay = [...(audioEngine as any).activeSources];
    const masterGainOnPlay = (audioEngine as any).playbackMasterGain;
    expect(activeSourcesOnPlay.length).toBeGreaterThan(0);
    expect(masterGainOnPlay).not.toBeNull();

    // Trigger animation frame step
    vi.advanceTimersByTime(32);
    expect(onBeat).toHaveBeenCalled();

    // Pause must silence & disconnect all scheduled sources and master gain
    audioEngine.pause();
    expect(audioEngine.getIsPlaying()).toBe(false);
    expect(onState).toHaveBeenCalledWith(false);
    expect(masterGainOnPlay.disconnect).toHaveBeenCalled();
    expect((audioEngine as any).activeSources).toHaveLength(0);
    activeSourcesOnPlay.forEach((src: any) => {
      expect(src.disconnect).toHaveBeenCalled();
    });

    // Resume from beat 2 and verify stop resets beat to 0 and silences audio
    audioEngine.playScore(INDONESIA_RAYA_SCORE, 2);
    expect(audioEngine.getCurrentBeat()).toBe(2);
    const masterGainOnResume = (audioEngine as any).playbackMasterGain;

    audioEngine.stop();
    expect(audioEngine.getIsPlaying()).toBe(false);
    expect(audioEngine.getCurrentBeat()).toBe(0);
    expect(masterGainOnResume.disconnect).toHaveBeenCalled();
    expect(onBeat).toHaveBeenCalledWith(0, 0);

    // Advance currentTime past score duration to exercise auto-stop in updateLoop
    audioEngine.playScore(INDONESIA_RAYA_SCORE, 2.5);
    const ctx = (audioEngine as any).ctx;
    ctx.state = 'suspended';
    ctx.currentTime += 1000;
    vi.advanceTimersByTime(32);
    expect(audioEngine.getIsPlaying()).toBe(false);
    expect(onBeat).toHaveBeenCalledWith(0, 0);

    // Playing while suspended triggers resume()
    audioEngine.playNotePreview(60, 0.25, 'soprano');
    expect(ctx.resume).toHaveBeenCalled();

    audioEngine.stop();
    expect(audioEngine.getIsPlaying()).toBe(false);
  });

  it('handles tracks with volume set to 0 without throwing RangeError on exponentialRampToValueAtTime', () => {
    const zeroVolScore = {
      ...INDONESIA_RAYA_SCORE,
      tracks: INDONESIA_RAYA_SCORE.tracks.map((t, idx) => ({
        ...t,
        volume: idx === 0 ? 0 : 0.00001,
      })),
    };

    expect(() => audioEngine.playScore(zeroVolScore, 0)).not.toThrow();
    expect(audioEngine.getIsPlaying()).toBe(true);
    audioEngine.stop();
  });

  it('synthesizes real-time SATB formant vocals, auditions tracks, and plays synchronized human vocal WAV stems', async () => {
    audioEngine.setPlaybackEngineMode('vocal-formant');
    audioEngine.setVocalLanguage('id');
    expect(audioEngine.getPlaybackEngineMode()).toBe('vocal-formant');
    expect(audioEngine.getVocalLanguage()).toBe('id');

    // Play full score in formant vocal mode
    expect(() => audioEngine.playScore(INDONESIA_RAYA_SCORE, 0)).not.toThrow();
    expect(audioEngine.getIsPlaying()).toBe(true);
    expect((audioEngine as any).activeSources.length).toBeGreaterThan(0);
    audioEngine.stop();

    // Audition single track vocals
    expect(() => audioEngine.auditionTrackVocals(INDONESIA_RAYA_SCORE, 'soprano', 'id')).not.toThrow();
    audioEngine.stop();

    // Load mix WAV stem and play in vocal-human mode
    const loadedMix = await audioEngine.loadHumanVocalAudio(new ArrayBuffer(64), 'choir.wav', 'mix');
    expect(loadedMix.durationSeconds).toBe(4.0);
    expect(audioEngine.hasHumanVocalAudio()).toBe(true);
    expect(audioEngine.getLoadedHumanVocalStems()).toHaveLength(1);

    audioEngine.setPlaybackEngineMode('vocal-human');
    expect(() => audioEngine.playScore(INDONESIA_RAYA_SCORE, 0)).not.toThrow();
    expect(audioEngine.getIsPlaying()).toBe(true);
    audioEngine.stop();

    // Clear mix and test per-track stem playback (soprano)
    audioEngine.clearHumanVocalAudio('mix');
    await audioEngine.loadHumanVocalAudio(new ArrayBuffer(64), 'soprano.wav', 'soprano');
    expect(() => audioEngine.playScore(INDONESIA_RAYA_SCORE, 0)).not.toThrow();
    audioEngine.stop();

    // Clean up for subsequent tests
    audioEngine.clearHumanVocalAudio();
    audioEngine.setPlaybackEngineMode('instrument');
    expect(audioEngine.hasHumanVocalAudio()).toBe(false);
  });
});
