// Layer groups in the slider editor: grouping, ungrouping and moving a layer in or out of a
// group. A grouped layer's position and size are % of its group's box (includes/class-mdscene-schema.php, `group`), so
// every move between the layer area and a group converts them, screen size by screen size, and the
// layer stays exactly where it was on the stage.
import { BREAKPOINTS, byDevice, newId, type Breakpoint, type Layer, type LayerPosition, type Slide } from '../../shared/types';

/** A box in % of the layer area (or of a group), measured from the left and the top. */
export type Box = { left: number; top: number; width: number; height: number };
type Frame = { l: number; t: number; w: number; h: number };

const round = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value * 100) / 100));

/** The group's box at one screen size, from the left and the top of the area. */
function frameAt(group: Layer, bp: Breakpoint): Frame {
  const p = byDevice(group.position, bp) ?? { x: 0, y: 0 };
  const s = byDevice(group.size, bp) ?? {};
  const w = s.w ?? 100; const h = s.h ?? 100;
  return { l: p.anchorX === 'right' ? 100 - p.x - w : p.x, t: p.anchorY === 'bottom' ? 100 - p.y - h : p.y, w, h };
}

/** Screen sizes where the layer or the group has a value of its own (the others inherit the result). */
const sizesOf = (...values: (Partial<Record<Breakpoint, unknown>> | undefined)[]) => BREAKPOINTS.filter((bp) => values.some((value) => value?.[bp] !== undefined));

/** Rewrites a layer's positions and sizes from one frame to another: into a group (`inward`) or out to the area. */
function convert(layer: Layer, group: Layer, inward: boolean): Layer {
  const position: Layer['position'] = {};
  for (const bp of sizesOf(layer.position, group.position, group.size)) {
    const p = byDevice(layer.position, bp);
    if (!p) continue;
    const f = frameAt(group, bp);
    // The group's far edges, for values measured from the right or the bottom.
    const gx = p.anchorX === 'right' ? 100 - f.l - f.w : f.l;
    const gy = p.anchorY === 'bottom' ? 100 - f.t - f.h : f.t;
    const x = inward ? ((p.x - gx) * 100) / f.w : gx + (p.x * f.w) / 100;
    const y = inward ? ((p.y - gy) * 100) / f.h : gy + (p.y * f.h) / 100;
    position[bp] = { ...p, x: round(x, -50, 150), y: round(y, -50, 150) } as LayerPosition;
  }
  let size: Layer['size'];
  if (layer.size) {
    size = {};
    for (const bp of sizesOf(layer.size, group.position, group.size)) {
      const s = byDevice(layer.size, bp);
      if (!s || (s.w === undefined && s.h === undefined)) continue;
      const f = frameAt(group, bp);
      const scale = (value: number | undefined, side: number) => (value === undefined ? undefined : round(inward ? (value * 100) / side : (value * side) / 100, 1, 200));
      size[bp] = { ...(s.w !== undefined && { w: scale(s.w, f.w) }), ...(s.h !== undefined && { h: scale(s.h, f.h) }) };
    }
  }
  const next: Layer = { ...layer, position, ...(size && { size }) };
  if (inward) next.group = group.id; else delete next.group;
  return next;
}

export const isGroup = (layer: Layer | null | undefined): boolean => layer?.type === 'group';
export const parentOf = (slide: Slide, layer: Layer | null | undefined) => (layer?.group ? slide.layers.find((item) => item.id === layer.group && item.type === 'group') ?? null : null);

/**
 * Puts `ids` (layers drawn in the area, not groups) in a new group sized to `box`, their bounds on
 * the stage. The group takes the place of the front-most of them.
 */
export function groupLayers(slide: Slide, ids: string[], box: Box): { slide: Slide; groupId: string } | null {
  const members = slide.layers.filter((layer) => ids.includes(layer.id) && !layer.group && layer.type !== 'group');
  if (!members.length) return null;
  const group: Layer = {
    id: newId('ly'), type: 'group', label: 'Group',
    position: { desktop: { x: round(box.left, -50, 150), y: round(box.top, -50, 150) } },
    size: { desktop: { w: round(Math.max(1, box.width), 1, 200), h: round(Math.max(1, box.height), 1, 200) } },
  };
  const inside = members.map((layer) => convert(layer, group, true));
  const last = slide.layers.indexOf(members[members.length - 1]);
  const layers: Layer[] = [];
  slide.layers.forEach((layer, i) => {
    if (!members.includes(layer)) layers.push(layer);
    if (i === last) layers.push(group, ...inside);
  });
  return { slide: { ...slide, layers }, groupId: group.id };
}

/** Takes a group's layers back out to the area, where the group was, and removes the group. */
export function ungroupLayers(slide: Slide, groupId: string): Slide {
  const group = slide.layers.find((layer) => layer.id === groupId && layer.type === 'group');
  if (!group) return slide;
  const freed = slide.layers.filter((layer) => layer.group === groupId).map((layer) => convert(layer, group, false));
  const layers: Layer[] = [];
  for (const layer of slide.layers) {
    if (layer.id === groupId) layers.push(...freed);
    else if (layer.group !== groupId) layers.push(layer);
  }
  return { ...slide, layers };
}

/** Moves a layer into a group (front-most in it), or out to the area (`groupId` null), keeping it in place. */
export function setLayerGroup(slide: Slide, layerId: string, groupId: string | null): Slide {
  const layer = slide.layers.find((item) => item.id === layerId);
  if (!layer || layer.type === 'group' || (layer.group ?? null) === groupId) return slide;
  const target = groupId ? slide.layers.find((item) => item.id === groupId && item.type === 'group') : null;
  if (groupId && !target) return slide;
  const from = parentOf(slide, layer);
  let moved = from ? convert(layer, from, false) : layer;
  if (target) moved = convert(moved, target, true);
  const rest = slide.layers.filter((item) => item.id !== layerId);
  // Into a group: after its front-most layer. Out of one: just in front of the group.
  const anchor = target ? Math.max(rest.findIndex((item) => item.id === target.id), ...rest.map((item, i) => (item.group === target.id ? i : -1))) : rest.findIndex((item) => item.id === from?.id);
  rest.splice(anchor + 1, 0, moved);
  return { ...slide, layers: rest };
}

/** A copy of a group and its layers (new ids), placed in front of the original. */
export function duplicateGroup(slide: Slide, groupId: string): { slide: Slide; groupId: string } | null {
  const group = slide.layers.find((layer) => layer.id === groupId && layer.type === 'group');
  if (!group) return null;
  const nudge = (layer: Layer): Layer => ({ ...layer, position: Object.fromEntries(Object.entries(layer.position).map(([bp, p]) => [bp, p && { ...p, x: Math.min(150, p.x + 2), y: Math.min(150, p.y + 2) }])) });
  const copy: Layer = { ...nudge(structuredClone(group)), id: newId('ly') };
  const children = slide.layers.filter((layer) => layer.group === groupId).map((layer) => ({ ...structuredClone(layer), id: newId('ly'), group: copy.id }));
  const last = Math.max(...slide.layers.map((layer, i) => (layer.id === groupId || layer.group === groupId ? i : -1)));
  const layers = [...slide.layers];
  layers.splice(last + 1, 0, copy, ...children);
  return { slide: { ...slide, layers }, groupId: copy.id };
}

/**
 * Swaps a layer with the next one drawn in front (`dir` 1) or behind (-1) it among the layers that
 * share its parent: the area's own layers, or one group's.
 */
export function moveAmongSiblings(slide: Slide, layerId: string, dir: 1 | -1): Slide {
  const layer = slide.layers.find((item) => item.id === layerId);
  if (!layer) return slide;
  const parent = parentOf(slide, layer)?.id ?? null;
  const siblings = slide.layers.map((item, i) => ({ item, i })).filter(({ item }) => (parentOf(slide, item)?.id ?? null) === parent);
  const at = siblings.findIndex(({ item }) => item.id === layerId);
  const other = siblings[at + dir];
  if (!other) return slide;
  const layers = [...slide.layers];
  [layers[siblings[at].i], layers[other.i]] = [layers[other.i], layers[siblings[at].i]];
  return { ...slide, layers };
}

/** Whether a layer can move further front (`dir` 1) or back (-1) among its siblings. */
export function canMove(slide: Slide, layerId: string, dir: 1 | -1): boolean {
  return moveAmongSiblings(slide, layerId, dir) !== slide;
}
