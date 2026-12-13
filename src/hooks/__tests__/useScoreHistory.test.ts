import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useScoreHistory } from '../useScoreHistory';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('useScoreHistory', () => {
  it('supports setScore, undo, redo, clearHistory, and addToHistory=false', () => {
    const { result } = renderHook(() => useScoreHistory(INDONESIA_RAYA_SCORE));

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.historyLength).toBe(0);

    // Update with functional updater
    act(() => {
      result.current.setScore((prev) => ({
        ...prev,
        metadata: { ...prev.metadata, title: 'Judul Baru 1' },
      }));
    });

    expect(result.current.score.metadata.title).toBe('Judul Baru 1');
    expect(result.current.canUndo).toBe(true);
    expect(result.current.historyLength).toBe(1);

    // Update without adding to history
    act(() => {
      result.current.setScore(
        { ...result.current.score, metadata: { ...result.current.score.metadata, bpm: 110 } },
        false
      );
    });
    expect(result.current.historyLength).toBe(1);
    expect(result.current.score.metadata.bpm).toBe(110);

    // Undo
    act(() => {
      result.current.undo();
    });
    expect(result.current.score.metadata.title).toBe(INDONESIA_RAYA_SCORE.metadata.title);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    // Redo
    act(() => {
      result.current.redo();
    });
    expect(result.current.score.metadata.bpm).toBe(110);
    expect(result.current.canRedo).toBe(false);

    // Clear history
    act(() => {
      result.current.clearHistory();
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('caps history length at 50 snapshots and responds to Ctrl+Z / Ctrl+Y shortcuts', () => {
    const { result } = renderHook(() => useScoreHistory(INDONESIA_RAYA_SCORE));

    act(() => {
      for (let i = 1; i <= 55; i++) {
        result.current.setScore((prev) => ({
          ...prev,
          metadata: { ...prev.metadata, bpm: 60 + i },
        }));
      }
    });
    expect(result.current.historyLength).toBe(50);

    // Keyboard Ctrl+Z -> undo
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    });
    expect(result.current.score.metadata.bpm).toBe(114);

    // Keyboard Ctrl+Y -> redo
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }));
    });
    expect(result.current.score.metadata.bpm).toBe(115);

    // Keyboard Ctrl+Shift+Z -> redo after undo
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Z', ctrlKey: true, shiftKey: true }));
    });
    expect(result.current.score.metadata.bpm).toBe(115);

    // Ignores events inside input fields
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    });
    expect(result.current.score.metadata.bpm).toBe(115);
    document.body.removeChild(input);
  });
});
