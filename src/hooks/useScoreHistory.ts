import { useReducer, useCallback, useEffect } from 'react';
import { ScoreData } from '../types/music';

const MAX_HISTORY_LENGTH = 50;

export interface UseScoreHistoryResult {
  score: ScoreData;
  setScore: (action: ScoreData | ((prev: ScoreData) => ScoreData), addToHistory?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  clearHistory: () => void;
  historyLength: number;
}

interface HistoryState {
  past: ScoreData[];
  present: ScoreData;
  future: ScoreData[];
}

type HistoryAction =
  | { type: 'SET'; payload: ScoreData | ((prev: ScoreData) => ScoreData); addToHistory: boolean }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'CLEAR' };

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'SET': {
      const nextScore =
        typeof action.payload === 'function' ? action.payload(state.present) : action.payload;
      if (nextScore === state.present) {
        return state;
      }
      if (!action.addToHistory) {
        return {
          ...state,
          present: nextScore,
        };
      }
      const nextPast = [...state.past, state.present];
      const trimmedPast =
        nextPast.length > MAX_HISTORY_LENGTH
          ? nextPast.slice(nextPast.length - MAX_HISTORY_LENGTH)
          : nextPast;
      return {
        past: trimmedPast,
        present: nextScore,
        future: [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, state.past.length - 1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        past: [...state.past, state.present],
        present: next,
        future: state.future.slice(1),
      };
    }
    case 'CLEAR': {
      return {
        ...state,
        past: [],
        future: [],
      };
    }
  }
}

export function useScoreHistory(initialScore: ScoreData): UseScoreHistoryResult {
  const [state, dispatch] = useReducer(historyReducer, {
    past: [],
    present: initialScore,
    future: [],
  });

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
  }, []);

  const setScore = useCallback(
    (action: ScoreData | ((prev: ScoreData) => ScoreData), addToHistory = true) => {
      dispatch({ type: 'SET', payload: action, addToHistory });
    },
    []
  );

  const clearHistory = useCallback(() => {
    dispatch({ type: 'CLEAR' });
  }, []);

  // Keyboard shortcut listener for Ctrl+Z and Ctrl+Y / Cmd+Shift+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;

      if (modKey) {
        if (e.key === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (
          (e.key === 'y' && !e.shiftKey) ||
          ((e.key === 'z' || e.key === 'Z') && e.shiftKey)
        ) {
          e.preventDefault();
          redo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  return {
    score: state.present,
    setScore,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    clearHistory,
    historyLength: state.past.length,
  };
}
