import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-dialog', () => ({
  save: vi.fn(),
  open: vi.fn(),
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  writeTextFile: vi.fn(),
  writeFile: vi.fn(),
  readTextFile: vi.fn(),
  readDir: vi.fn(),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async () => () => {}),
}));

afterEach(() => {
  cleanup();
  window.localStorage?.clear();
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = '';
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

// Polyfill browser APIs not present in jsdom
if (!globalThis.URL.createObjectURL) {
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
}
if (!globalThis.URL.revokeObjectURL) {
  globalThis.URL.revokeObjectURL = vi.fn();
}

// Mock AudioContext for audioSynth tests & components
class MockAudioParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn((value: number) => {
    if (value <= 0) {
      throw new RangeError(`The float target value provided (${value}) must be positive.`);
    }
  });
  cancelScheduledValues = vi.fn();
}

class MockGainNode {
  gain = new MockAudioParam();
  connect = vi.fn();
  disconnect = vi.fn();
}

class MockOscillatorNode {
  type = 'sine';
  frequency = new MockAudioParam();
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockBiquadFilterNode {
  type = 'lowpass';
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
  connect = vi.fn();
  disconnect = vi.fn();
}

class MockBufferSourceNode {
  buffer: AudioBuffer | null = null;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  resume = vi.fn().mockResolvedValue(undefined);
  createGain = vi.fn(() => new MockGainNode());
  createOscillator = vi.fn(() => new MockOscillatorNode());
  createBiquadFilter = vi.fn(() => new MockBiquadFilterNode());
  createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => ({
    numberOfChannels: channels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: vi.fn(() => new Float32Array(length)),
  }));
  createBufferSource = vi.fn(() => new MockBufferSourceNode());
  decodeAudioData = vi.fn(async (buf: ArrayBuffer) => {
    if (!buf || buf.byteLength === 0) {
      throw new Error('Unable to decode empty audio buffer');
    }
    return {
      numberOfChannels: 2,
      length: 44100 * 4,
      sampleRate: 44100,
      duration: 4.0,
      getChannelData: vi.fn(() => new Float32Array(128)),
    } as unknown as AudioBuffer;
  });
}

Object.defineProperty(window, 'AudioContext', {
  writable: true,
  value: MockAudioContext,
});

Object.defineProperty(window, 'print', {
  writable: true,
  value: vi.fn(),
});

// Suppress Element.scrollIntoView errors in jsdom
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}
