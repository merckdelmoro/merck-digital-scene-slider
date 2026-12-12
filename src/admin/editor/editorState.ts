// State helpers for the slider editor: undo / redo history, immutable updates by path, and the
// colour tools (palette of colours in use, palettes generated from one colour).
import { useCallback, useState } from '@wordpress/element';
import { newId, type SliderDocument, type Layer, type Slide } from '../../shared/types';

const HISTORY = 100;
/** Changes with the same key within this time are one undo step (typing, dragging). */
const MERGE_MS = 900;

type History = { doc: SliderDocument; past: SliderDocument[]; future: SliderDocument[]; key: string | null; at: number };

export function useHistory(initial: SliderDocument) {
  const [state, setState] = useState<History>({ doc: initial, past: [], future: [], key: null, at: 0 });
  const change = useCallback((next: SliderDocument | ((doc: SliderDocument) => SliderDocument), key?: string) => setState((current) => {
    const doc = typeof next === 'function' ? next(current.doc) : next;
    if (doc === current.doc) return current;
    const now = Date.now();
    const merge = key && key === current.key && now - current.at < MERGE_MS;
    return { doc, past: merge ? current.past : [...current.past, current.doc].slice(-HISTORY), future: [], key: key ?? null, at: now };
  }), []);
  const undo = useCallback(() => setState((current) => (current.past.length ? { doc: current.past[current.past.length - 1], past: current.past.slice(0, -1), future: [current.doc, ...current.future], key: null, at: 0 } : current)), []);
  const redo = useCallback(() => setState((current) => (current.future.length ? { doc: current.future[0], past: [...current.past, current.doc], future: current.future.slice(1), key: null, at: 0 } : current)), []);
  const reset = useCallback((doc: SliderDocument) => setState({ doc, past: [], future: [], key: null, at: 0 }), []);
  return { doc: state.doc, change, undo, redo, reset, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

type Obj = Record<string, unknown>;
const isEmpty = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length;

/** Returns a copy of `target` with `value` at `path` (undefined removes it, and empty objects left behind). */
export function setIn<T>(target: T, path: (string | number)[], value: unknown): T {
  if (!path.length) return value as T;
  const [head, ...rest] = path;
  const source = (target ?? (typeof head === 'number' ? [] : {})) as Obj | unknown[];
  const copy = (Array.isArray(source) ? [...source] : { ...source }) as Obj;
  const next = setIn((source as Obj)[head as string], rest, value);
  if (next === undefined || isEmpty(next)) delete copy[head as string]; else copy[head as string] = next;
  return copy as T;
}

export const getIn = (target: unknown, path: (string | number)[]): unknown => path.reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Obj)[key as string] : undefined), target);

export const mapSlide = (doc: SliderDocument, slideId: string, fn: (slide: Slide) => Slide): SliderDocument => ({ ...doc, slides: doc.slides.map((slide) => (slide.id === slideId ? fn(slide) : slide)) });
export const mapLayer = (doc: SliderDocument, layerId: string, fn: (layer: Layer) => Layer): SliderDocument => ({ ...doc, slides: doc.slides.map((slide) => (slide.layers.some((layer) => layer.id === layerId) ? { ...slide, layers: slide.layers.map((layer) => (layer.id === layerId ? fn(layer) : layer)) } : slide)) });

export const cloneLayer = (layer: Layer): Layer => ({ ...structuredClone(layer), id: newId('ly') });
/** A copy with new ids; grouped layers point at their group's new id. */
export const cloneSlide = (slide: Slide): Slide => {
  const ids = new Map(slide.layers.map((layer) => [layer.id, newId('ly')]));
  return { ...structuredClone(slide), id: newId('sl'), layers: slide.layers.map((layer) => ({ ...structuredClone(layer), id: ids.get(layer.id)!, ...(layer.group && { group: ids.get(layer.group) ?? layer.group }) })) };
};

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// ---- Colours ----

const HEX6 = /^#([0-9a-f]{6})$/i;

/** Every #rrggbb colour the slider uses, most used first (the "in this carousel" palette). */
export function usedColors(doc: SliderDocument): string[] {
  const counts = new Map<string, number>();
  const visit = (value: unknown) => {
    if (typeof value === 'string') { if (HEX6.test(value)) counts.set(value.toLowerCase(), (counts.get(value.toLowerCase()) ?? 0) + 1); return; }
    if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(doc);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([color]) => color).slice(0, 12);
}

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** A palette built from one colour: darker and lighter shades, its complement and two neighbours. */
export function paletteFrom(hex: string): string[] {
  if (!HEX6.test(hex)) return [];
  const [h, s, l] = toHsl(hex);
  const clamp = (v: number) => Math.min(0.95, Math.max(0.05, v));
  return [fromHsl(h, s, clamp(l - 0.3)), fromHsl(h, s, clamp(l - 0.15)), hex.toLowerCase(), fromHsl(h, s, clamp(l + 0.18)), fromHsl(h, s * 0.4, 0.94), fromHsl(h + 180, s, l), fromHsl(h + 30, s, l), fromHsl(h - 30, s, l)];
}
