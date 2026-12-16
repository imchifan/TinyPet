import type { Mode, Pose } from './pet/xiaohei.js';

/** pet size is a value −100…100 (user, 2026-12-14): 0 = 168 × 192 pt, every 100 doubles / halves it (−100 = ½×, 100 = 2×).
 *  Aspect matches the renderer's world box BOX (848 × 972; widened so her wings are not cut when she leans — the character
 *  itself stays as big as before). */
export const SIZE_BASE: [number, number] = [168, 192];
export const sizeOf = (v: number): [number, number] => SIZE_BASE.map((n) => Math.round(n * 2 ** (v / 100))) as [number, number];
const OLD_SIZES: Record<string, number> = { s: -45, m: 0, l: 42 };

export interface Settings {
  /** −100…100, 0 = default */
  size: number;
  pose: Pose;
  mode: Mode;
  /** physical screen position of the window */
  pos?: { x: number; y: number };
}

const KEY = 'tinypet-settings';
const POSES: Pose[] = ['auto', 'sit', 'stand'];

export function loadSettings(): Settings {
  const s: Settings = { size: 0, pose: 'sit', mode: 'idle' };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.size === 'number' && Number.isFinite(raw.size)) s.size = Math.max(-100, Math.min(100, Math.round(raw.size)));
      else if (typeof raw.size === 'string' && raw.size in OLD_SIZES) s.size = OLD_SIZES[raw.size]; // saved before sizes were a number
      if (POSES.includes(raw.pose)) s.pose = raw.pose;
      // (the mode always starts as 'idle': the menu that picked another one is gone, a saved one could not be undone)
      if (raw.pos && Number.isFinite(raw.pos.x) && Number.isFinite(raw.pos.y)) s.pos = { x: raw.pos.x, y: raw.pos.y };
    }
  } catch {
    /* corrupted settings: fall back to defaults */
  }
  return s;
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked */
  }
}

export const inTauri = () => '__TAURI_INTERNALS__' in window;
