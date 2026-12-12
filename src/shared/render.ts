// Draws a slider document into the page and plays it: the site module (autoplay, transitions,
// swipe, arrows, bullets, thumbnails, progress bar, scroll pinning and parallax) and, with
// `editing`, the still canvas of the admin's visual editor.
//
// Plain DOM, no framework: the same file runs on the site (assets/player), in the block editor and
// in the admin builder. Text is only ever set with textContent, links and media are checked again
// (safeHref / safeMedia) and the stylesheet comes from numbers only (css.ts), so nothing a
// document holds can inject markup or CSS.
import { EASING_CSS, backgroundCss, buildSliderCss, cssColor, cssId, layerContentStyle, type StyleMap } from './css';
import { ICONS } from './icons';
import { IN_EFFECTS, LOOP_EFFECTS, OUT_EFFECTS, byDevice, deviceForWidth, groupChildren, slideDuration, topLayers, type Layer, type LayerAction, type Slide, type SlideBackground, type SliderDocument } from './types';

export type Labels = {
  region: string; slide: string; previous: string; next: string; goTo: string; show: string; pause: string; play: string; image: string; empty: string;
};

/** English defaults; the site passes translated ones (PHP, data-mdsc-labels). %1$d / %2$d are numbers. */
export const DEFAULT_LABELS: Labels = {
  region: 'Slider', slide: '%1$d of %2$d', previous: 'Previous slide', next: 'Next slide', goTo: 'Go to slide %1$d', show: 'Show slide %1$d',
  pause: 'Pause the slideshow', play: 'Play the slideshow', image: 'Image', empty: 'This slider has no slides.',
};

export type RenderOptions = {
  /** The admin canvas: layers stand still (they play only with `playing`), links and timers are off. */
  editing?: boolean;
  /** Editing: the slide shown and edited. */
  selectedSlideId?: string;
  /** Editing: play the shown slide's animations. */
  playing?: boolean;
  /** Editing: extra attributes for the layers of the selected slide (class, data-*). */
  layerAttrs?: (layer: Layer) => Record<string, string>;
  /** Screen-reader name of the module. */
  label?: string;
  labels?: Partial<Labels>;
};

// ---------------------------------------------------------------------------------------------
// Checks and small helpers
// ---------------------------------------------------------------------------------------------

/** A link a document may hold: /path, #anchor, http(s)://, mailto: or tel:. Anything else is dropped. */
export function safeHref(value: string | undefined | null): string | null {
  if (!value || typeof value !== 'string' || value.length > 2048 || /[\s<>"'`\\]/.test(value)) return null;
  if (value.startsWith('#')) return /^#[A-Za-z][A-Za-z0-9_-]*$/.test(value) ? value : null;
  if (value.startsWith('/')) return value.startsWith('//') ? null : value;
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(value) || /^tel:\+?[0-9().-]{3,30}$/i.test(value)) return value;
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
}
/** An image or video address: a site path or an http(s) URL. */
export const safeMedia = (value: string | undefined | null) => { const href = safeHref(value); return href && (href.startsWith('/') || /^https?:\/\//.test(href)) ? href : null; };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const has = <T extends string>(list: readonly T[], value: unknown): value is T => list.includes(value as T);
const format = (template: string, ...values: number[]) => template.replace(/%(\d)\$d/g, (_, i: string) => String(values[Number(i) - 1] ?? '')).replace(/%d/, String(values[0] ?? ''));

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined>;

/** Creates an element; attribute values are set as text (never parsed), `style` takes a map. */
function h(tag: string, attrs: Attrs | null = null, children: Child[] = [], style?: StyleMap): HTMLElement {
  const el = document.createElement(tag);
  if (attrs) for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined && value !== false) el.setAttribute(key, value === true ? '' : String(value));
  if (style) for (const [prop, value] of Object.entries(style)) el.style.setProperty(prop, value);
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
  return el;
}

/** Whether two objects hold the same values (by identity), leaving out `keys`. */
const sameExcept = <T extends object>(a: T, b: T, keys: (keyof T)[]) => a === b || (Object.keys({ ...a, ...b }) as (keyof T)[]).every((key) => keys.includes(key) || a[key] === b[key]);

/**
 * Makes `from` look like `to`, touching only what differs, so images stay decoded and running
 * animations go on. A node whose children changed in number or kind is replaced.
 */
function morph(from: Node, to: Node) {
  if (from instanceof Element && to instanceof Element && from.tagName === to.tagName && from.childNodes.length === to.childNodes.length) {
    for (const { name } of Array.from(from.attributes)) if (!to.hasAttribute(name)) from.removeAttribute(name);
    for (const { name, value } of Array.from(to.attributes)) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
    const next = Array.from(to.childNodes);
    Array.from(from.childNodes).forEach((child, i) => morph(child, next[i]));
  } else if (from instanceof Text && to instanceof Text) {
    if (from.data !== to.data) from.data = to.data;
  } else (from as ChildNode).replaceWith(to);
}

const SVG = 'http://www.w3.org/2000/svg';
/** A 24 × 24 outline icon from the built-in set (icons.ts); unknown names draw nothing. */
export function iconSvg(name: string | undefined, size = 24, label?: string): SVGSVGElement | null {
  const nodes = name ? ICONS[name] : undefined;
  if (!nodes) return null;
  const svg = document.createElementNS(SVG, 'svg');
  const attrs: Record<string, string> = { width: String(size), height: String(size), viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', focusable: 'false' };
  for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  for (const [tag, props] of nodes) {
    if (!/^(path|circle|rect|line|polyline|polygon|ellipse)$/.test(tag)) continue;
    const child = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(props)) if (/^[a-z-]+$/i.test(key)) child.setAttribute(key, String(value));
    svg.append(child);
  }
  return svg;
}

const chevron = (dir: 'left' | 'right') => { const svg = document.createElementNS(SVG, 'svg'); for (const [k, v] of Object.entries({ width: '22', height: '22', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v); const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'); svg.append(p); return svg; };
const pauseIcon = (paused: boolean) => { const svg = document.createElementNS(SVG, 'svg'); for (const [k, v] of Object.entries({ width: '14', height: '14', viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v); const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', paused ? 'M7 4.5v15l12-7.5z' : 'M6 4h4v16H6zM14 4h4v16h-4z'); svg.append(p); return svg; };

// ---------------------------------------------------------------------------------------------
// Text with highlighted *words*
// ---------------------------------------------------------------------------------------------

function highlightText(text: string, layer: Layer, delay: number): Node[] {
  const style = layer.highlight?.style && layer.highlight.style !== 'none' ? layer.highlight.style : 'color';
  const color = cssColor(layer.highlight?.color) ?? 'var(--mdsc-accent)';
  const textColor = style === 'box' ? cssColor(layer.highlight?.textColor) : null;
  return text.split('\n').map((line, i) => {
    const row = h('span');
    if (i > 0) row.append(h('br'));
    for (const part of line.split(/(\*[^*\n]+\*)/).filter(Boolean)) {
      if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
        const mark = h('mark', { class: `mdsc-hl mdsc-hl-${style}` }, [part.slice(1, -1)], { '--mdsc-hl': color, '--mdsc-hl-delay': `${delay}ms`, ...(textColor ? { '--mdsc-hl-text': textColor } : {}) });
        row.append(mark);
      } else row.append(h('span', null, [part]));
    }
    return row;
  });
}

// ---------------------------------------------------------------------------------------------
// The module
// ---------------------------------------------------------------------------------------------

type Transition = { from: number; dir: 1 | -1; phase: 'start' | 'run' } | null;
let counter = 0;

export class MDSceneSlider {
  /** The outermost element (the module, or its scroll-pinning wrapper). */
  readonly el: HTMLElement;
  private readonly root: HTMLElement;
  private doc: SliderDocument;
  private opts: RenderOptions;
  private readonly labels: Labels;
  private readonly abort = new AbortController();
  private readonly scope = `mdsc-i${(counter += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  private slides: Slide[];
  private readonly kind: 'slider' | 'carousel' | 'hero';
  private readonly reduced: boolean;
  private readonly pinned: boolean;
  private readonly autoplay: boolean;
  private readonly scrollEffect: 'none' | 'parallax' | 'pin';
  private styleEl: HTMLStyleElement | null = null;
  private slideEls: HTMLElement[] = [];
  private bulletsEl: HTMLElement | null = null;
  private bulletCount = -1;
  private thumbs: HTMLElement[] = [];
  private arrows: { prev?: HTMLButtonElement; next?: HTMLButtonElement } = {};
  private progress: HTMLElement | null = null;
  private progressKey = '';
  private pauseBtn: HTMLButtonElement | null = null;
  private track: HTMLElement | null = null;
  private observers: { disconnect: () => void }[] = [];

  // State
  private width = 1440;
  private own = 0;
  private transition: Transition = null;
  private inView: boolean;
  private seen: boolean;
  private userPaused = false;
  private hovered = false;
  private autoTimer = 0;
  private autoKey = -1;
  private autoStarted = 0;
  private remaining = 0;
  private lastIndex = -1;
  private transitionTimer = 0;
  private transitionFrames: number[] = [];

  constructor(host: HTMLElement, doc: SliderDocument, opts: RenderOptions = {}) {
    this.doc = doc;
    this.opts = opts;
    this.labels = { ...DEFAULT_LABELS, ...opts.labels };
    const editing = Boolean(opts.editing);
    const s = doc.settings ?? {};
    this.kind = s.kind === 'carousel' || s.kind === 'hero' ? s.kind : 'slider';
    const visible = editing ? doc.slides : doc.slides.filter((slide) => !slide.hidden);
    this.slides = !editing && this.kind === 'hero' ? visible.slice(0, 1) : visible;
    this.reduced = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.scrollEffect = editing || this.reduced ? 'none' : s.scrollEffect ?? 'none';
    this.pinned = this.scrollEffect === 'pin' && this.kind === 'slider' && this.slides.length > 1;
    this.autoplay = !editing && this.kind !== 'hero' && s.autoplay !== false && this.slides.length > 1 && !this.reduced && !this.pinned;
    this.inView = editing;
    this.seen = editing;

    this.root = this.build();
    this.el = this.pinned ? this.pinWrap(this.root) : this.root;
    host.append(this.el);
    this.width = this.root.offsetWidth || 1440;
    this.listen();
    this.update();
  }

  destroy() {
    this.abort.abort();
    this.observers.forEach((observer) => observer.disconnect());
    window.clearTimeout(this.autoTimer);
    window.clearTimeout(this.transitionTimer);
    this.transitionFrames.forEach((frame) => cancelAnimationFrame(frame));
    this.el.remove();
  }

  /**
   * Editing: shows a changed document without a rebuild, when only the selected slide's background
   * and layers, or the module's colours, differ (dragging a layer or a colour sends many such
   * changes a second). Returns false, with nothing touched, when the slider has to be built again.
   */
  patch(doc: SliderDocument, layerAttrs: RenderOptions['layerAttrs']): boolean {
    const i = doc.slides.findIndex((slide) => slide.id === this.opts.selectedSlideId);
    const before = this.slides[i];
    const after = doc.slides[i];
    const stage = this.slideEls[i]?.querySelector('.mdsc-stage');
    const area = stage?.querySelector('.mdsc-layers');
    if (!this.editing || !before || !stage || !area || !this.styleEl || doc.slides.length !== this.slides.length) return false;
    if (doc.slides.some((slide, j) => j !== i && slide !== this.slides[j])) return false;
    if (!sameExcept(this.doc.settings, doc.settings, ['accentColor', 'backgroundColor']) || !sameExcept(before, after, ['background', 'layers'])) return false;
    if (this.thumbs.length && before.background !== after.background) return false;
    // Same layers, in the same order and groups: nodes pair up one to one.
    if (before.layers.length !== after.layers.length || before.layers.some((layer, j) => layer.id !== after.layers[j].id || layer.type !== after.layers[j].type || layer.group !== after.layers[j].group)) return false;
    this.doc = doc;
    this.slides = doc.slides;
    this.opts = { ...this.opts, layerAttrs };
    const css = buildSliderCss(doc, this.scope, { editing: true });
    if (this.styleEl.textContent !== css) this.styleEl.textContent = css;
    const next = this.slide(after, i);
    const bg = stage.querySelector(':scope > .mdsc-bg');
    const nextBg = next.querySelector('.mdsc-stage > .mdsc-bg');
    if (bg && nextBg) morph(bg, nextBg); else { bg?.remove(); if (nextBg) stage.prepend(nextBg); }
    // Layer by layer: the editor keeps its overlay in the area, after the layers.
    Array.from(next.querySelector('.mdsc-layers')!.children).forEach((layer, j) => morph(area.children[j], layer));
    this.update();
    return true;
  }

  // ---- Derived values ----
  private get editing() { return Boolean(this.opts.editing); }
  private get count() { return this.slides.length; }
  private get items() { return this.kind === 'carousel' ? clamp(Math.round(byDevice(this.doc.settings.itemsPerView, deviceForWidth(this.width)) ?? 3), 1, 6) : 1; }
  private get maxIndex() { return Math.max(0, this.kind === 'carousel' ? this.count - this.items : this.count - 1); }
  private get loop() { return this.doc.settings.loop !== false; }
  private get speed() { return clamp(this.doc.settings.transitionSpeed ?? 800, 100, 4000); }
  private get animated() { return this.kind === 'slider' && !this.editing && !this.reduced && (this.doc.settings.transition ?? 'slide') !== 'none'; }
  private get index() {
    const selected = this.opts.selectedSlideId ? this.slides.findIndex((slide) => slide.id === this.opts.selectedSlideId) : -1;
    return clamp(selected >= 0 ? selected : this.own, 0, this.maxIndex);
  }
  private get running() {
    return this.autoplay && !this.userPaused && !(this.hovered && this.doc.settings.pauseOnHover !== false) && this.inView && (this.loop || this.index < this.maxIndex);
  }
  private isPlaying(i: number) {
    if (this.editing) return Boolean(this.opts.playing) && i === this.index;
    return this.seen && (this.kind === 'carousel' ? i >= this.index && i < this.index + this.items : i === this.index && this.transition?.phase !== 'start');
  }

  // ---- Navigation ----
  goTo(target: number, dir?: 1 | -1) {
    if (this.editing) return;
    const index = this.index;
    let next = target;
    if (next > this.maxIndex) next = this.loop ? 0 : this.maxIndex;
    if (next < 0) next = this.loop ? this.maxIndex : 0;
    if (next === index || !this.count) return;
    window.clearTimeout(this.transitionTimer);
    this.transitionFrames.forEach((frame) => cancelAnimationFrame(frame));
    this.transitionFrames = [];
    this.own = next;
    if (this.animated) {
      // Two phases: the incoming slide is placed on its side, then both slides move.
      this.transition = { from: index, dir: dir ?? (next > index ? 1 : -1), phase: 'start' };
      const first = requestAnimationFrame(() => {
        const second = requestAnimationFrame(() => {
          if (this.transition) this.transition = { ...this.transition, phase: 'run' };
          this.update();
          this.transitionTimer = window.setTimeout(() => { this.transition = null; this.update(); }, this.speed + 40);
        });
        this.transitionFrames.push(second);
      });
      this.transitionFrames.push(first);
    }
    this.update();
  }
  next() { this.goTo(this.index + 1, 1); }
  prev() { this.goTo(this.index - 1, -1); }

  // ---- Building ----
  private build(): HTMLElement {
    const s = this.doc.settings ?? {};
    const editing = this.editing;
    const kind = this.kind;
    const layout = s.layout ?? 'fullWidth';
    const bullets = kind === 'hero' ? 'none' : s.bullets ?? 'dots';
    const keyboardOn = !editing && s.keyboard !== false && this.count > 1;
    const showNav = this.count > 1 && kind !== 'hero';
    const arrowsOn = showNav && s.arrows !== false;
    const root = h('div', {
      class: `mdsc ${this.scope} mdsc-${layout} mdsc-kind-${kind} mdsc-t-${s.transition ?? 'slide'} mdsc-arrows-${s.arrowStyle ?? 'round'} mdsc-shadow-${s.shadow ?? 'none'}${this.scrollEffect === 'parallax' ? ' mdsc-parallax' : ''}${editing ? ' mdsc-editing' : ''}${bullets !== 'none' ? ' mdsc-has-bullets' : ''}${arrowsOn ? ' mdsc-has-arrows' : ''}`,
      role: 'region', 'aria-roledescription': 'carousel', 'aria-label': this.opts.label || this.labels.region, tabindex: keyboardOn ? 0 : null,
    });
    if (!this.count) { root.append(h('div', { class: 'mdsc-empty' }, [this.labels.empty])); return root; }

    const style = document.createElement('style');
    style.textContent = buildSliderCss(this.doc, this.scope, { editing });
    root.append(style);
    this.styleEl = style;

    const frame = h('div', { class: 'mdsc-frame' });
    const globalBg = () => (s.background ? this.background({ ...s.background, kenBurns: 'none' }, true, 0, 'mdsc-bg mdsc-global-bg') : null);
    if (kind === 'carousel') {
      const viewport = h('div', { class: 'mdsc-viewport-carousel' });
      this.track = h('div', { class: 'mdsc-track' });
      this.slides.forEach((slide, i) => { const item = h('div', { class: 'mdsc-item' }, [globalBg()]); const el = this.slide(slide, i); this.slideEls.push(el); item.append(el); this.track!.append(item); });
      viewport.append(this.track);
      this.swipe(viewport);
      frame.append(viewport);
    } else {
      const viewport = h('div', { class: 'mdsc-viewport' }, [globalBg()]);
      this.slides.forEach((slide, i) => { const el = this.slide(slide, i); this.slideEls.push(el); viewport.append(el); });
      this.swipe(viewport);
      frame.append(viewport);
    }

    if (arrowsOn) {
      this.arrows.prev = h('button', { type: 'button', class: 'mdsc-arrow is-prev', 'aria-label': this.labels.previous }, [chevron('left')]) as HTMLButtonElement;
      this.arrows.next = h('button', { type: 'button', class: 'mdsc-arrow is-next', 'aria-label': this.labels.next }, [chevron('right')]) as HTMLButtonElement;
      this.arrows.prev.addEventListener('click', () => this.prev(), { signal: this.abort.signal });
      this.arrows.next.addEventListener('click', () => this.next(), { signal: this.abort.signal });
      frame.append(this.arrows.prev, this.arrows.next);
    }
    if (showNav && bullets !== 'none') {
      this.bulletsEl = h('div', { class: `mdsc-bullets mdsc-bullets-${bullets}` });
      if (kind !== 'carousel') frame.append(this.bulletsEl);
    }
    if (showNav && s.progressBar && this.autoplay) { this.progress = h('div', { class: 'mdsc-progress', 'aria-hidden': 'true' }); frame.append(this.progress); }
    if (this.autoplay) {
      this.pauseBtn = h('button', { type: 'button', class: 'mdsc-pause' }) as HTMLButtonElement;
      this.pauseBtn.addEventListener('click', () => { this.userPaused = !this.userPaused; this.update(); }, { signal: this.abort.signal });
      frame.append(this.pauseBtn);
    }
    root.append(frame);
    if (this.bulletsEl && kind === 'carousel') root.append(this.bulletsEl);
    if (showNav && s.thumbnails && kind !== 'carousel') {
      const thumbs = h('div', { class: 'mdsc-thumbs' });
      this.slides.forEach((slide, i) => {
        const button = h('button', { type: 'button', class: 'mdsc-thumb', 'aria-label': `${format(this.labels.show, i + 1)}${slide.label ? `: ${slide.label}` : ''}` }, [], this.thumbStyle(slide)) as HTMLButtonElement;
        button.addEventListener('click', () => this.goTo(i), { signal: this.abort.signal });
        this.thumbs.push(button);
        thumbs.append(button);
      });
      root.append(thumbs);
    }
    return root;
  }

  private pinWrap(module: HTMLElement): HTMLElement {
    const sticky = h('div', { class: 'mdsc-pin-sticky' }, [module], { '--mdsc-pin-top': `${clamp(this.doc.settings.fullScreenOffset ?? 0, 0, 400)}px` });
    return h('div', { class: 'mdsc-pin' }, [sticky], { height: `calc(${this.count} * 100svh)` });
  }

  private thumbStyle(slide: Slide): StyleMap {
    const own = slide.background ?? {};
    const bg = own.kind === 'none' && this.doc.settings.background ? this.doc.settings.background : own;
    const image = bg.kind === 'image' ? safeMedia(bg.image) : null;
    return image ? { 'background-image': `url("${image}")` } : { background: backgroundCss(bg) ?? '#222' };
  }

  private background(bg: SlideBackground, eager: boolean, kenBurnsMs: number, className = 'mdsc-bg'): HTMLElement | null {
    if (bg.kind === 'none') return null;
    const fit = bg.fit === 'contain' ? 'contain' : 'cover';
    const position = has(['center', 'top', 'bottom', 'left', 'right'] as const, bg.position) ? bg.position : 'center';
    const blur = clamp(bg.blur ?? 0, 0, 20);
    const mediaStyle: StyleMap = { 'object-fit': fit, 'object-position': position, ...(blur ? { filter: `blur(${blur}px)`, transform: 'scale(1.06)' } : {}) };
    const image = bg.kind === 'image' ? safeMedia(bg.image) : null;
    const video = bg.kind === 'video' ? safeMedia(bg.video) : null;
    const kenBurns = bg.kenBurns && bg.kenBurns !== 'none' && has(['zoomIn', 'zoomOut', 'panLeft', 'panRight'] as const, bg.kenBurns) ? ` mdsc-kb-${bg.kenBurns}` : '';
    const overlay = cssColor(bg.overlayColor);
    const css = backgroundCss(bg);
    const el = h('div', { class: className, 'aria-hidden': !image || !bg.imageAlt ? 'true' : null }, [], css ? { background: css } : undefined);
    if (image || video) {
      const media = h('div', { class: `mdsc-bg-media${kenBurns}` }, [], { '--mdsc-kb': `${kenBurnsMs}ms` });
      if (image) {
        const img = h('img', { src: image, alt: bg.imageAlt ?? '', loading: eager ? 'eager' : 'lazy', decoding: this.editing ? 'sync' : 'async', draggable: 'false', fetchpriority: eager && !this.editing ? 'high' : null }, [], mediaStyle);
        media.append(img);
      }
      if (video) {
        const el2 = h('video', { src: video, muted: true, loop: true, playsinline: true, preload: 'metadata', autoplay: this.editing ? null : true }, [], mediaStyle) as HTMLVideoElement;
        el2.muted = true;
        media.append(el2);
      }
      el.append(media);
    }
    if (overlay && (bg.overlayOpacity ?? 0) > 0) el.append(h('div', { class: 'mdsc-bg-overlay' }, [], { background: overlay, opacity: String(clamp(bg.overlayOpacity ?? 0, 0, 1)) }));
    return el;
  }

  private slide(slide: Slide, i: number): HTMLElement {
    const selected = this.editing && slide.id === this.opts.selectedSlideId;
    const el = h('div', { class: 'mdsc-slide', 'data-mdsc-slide': slide.id, role: 'group', 'aria-roledescription': 'slide', 'aria-label': `${format(this.labels.slide, i + 1, this.count)}${slide.label ? `: ${slide.label}` : ''}` });
    const stage = h('div', { class: 'mdsc-stage', 'data-mdsc-stage': slide.id });
    const bg = this.background(slide.background ?? {}, i === 0, slideDuration(this.doc, slide) + this.speed);
    if (bg) stage.append(bg);
    const link = !this.editing && slide.link ? safeHref(slide.link) : null;
    if (link) stage.append(h('a', { class: 'mdsc-slide-link', href: link, 'aria-label': slide.label || format(this.labels.slide, i + 1, this.count), ...(slide.newTab && { target: '_blank', rel: 'noopener noreferrer' }) }));
    // The layer area (the whole stage, or the centred content box): positions are % of it.
    const area = h('div', { class: 'mdsc-layers', 'data-mdsc-area': slide.id });
    for (const layer of topLayers(slide)) {
      const children = layer.type === 'group' ? groupChildren(slide, layer.id).map((child) => this.layer(child, selected)) : [];
      area.append(this.layer(layer, selected, children));
    }
    stage.append(area);
    el.append(stage);
    return el;
  }

  /** A layer's click: a link, or a slide change. Inert while editing. */
  private clickable(action: LayerAction | undefined, className: string, style: StyleMap, children: Child[], label?: string): HTMLElement {
    if (!action || action.kind === 'none') return h('span', { class: className }, children, style);
    if (action.kind === 'link') {
      const href = safeHref(action.href);
      if (!href) return h('span', { class: className }, children, style);
      const external = !href.startsWith('/') && !href.startsWith('#');
      const a = h('a', { class: className, href, 'aria-label': label ?? null, ...(action.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : external ? { rel: 'noopener' } : {}) }, children, style);
      if (this.editing) a.addEventListener('click', (event) => event.preventDefault());
      return a;
    }
    const button = h('button', { type: 'button', class: `${className} mdsc-clickable`, 'aria-label': label ?? null }, children, style);
    if (!this.editing) button.addEventListener('click', () => { if (action.kind === 'next') this.next(); else if (action.kind === 'prev') this.prev(); else this.goTo(action.slide ?? 0); }, { signal: this.abort.signal });
    return button;
  }

  private layer(layer: Layer, selected: boolean, children: HTMLElement[] = []): HTMLElement {
    const a = layer.animation ?? {};
    const inEffect = has(IN_EFFECTS, a.in?.effect) && a.in?.effect !== 'none' ? a.in!.effect : null;
    const outEffect = has(OUT_EFFECTS, a.out?.effect) && a.out?.effect !== 'none' ? a.out!.effect : null;
    const loopEffect = has(LOOP_EFFECTS, a.loop?.effect) && a.loop?.effect !== 'none' ? a.loop!.effect : null;
    const inDelay = clamp(a.in?.delay ?? 0, 0, 60000);
    const inDuration = inEffect ? clamp(a.in?.duration ?? 800, 0, 10000) : 0;
    const animStyle: StyleMap = {
      ...(inEffect ? { '--mdsc-in': `mdsc-in-${inEffect}`, '--mdsc-in-dur': `${inDuration}ms`, '--mdsc-in-delay': `${inDelay}ms`, '--mdsc-in-ease': EASING_CSS[a.in?.easing ?? 'easeOut'] ?? 'ease' } : {}),
      ...(outEffect ? { '--mdsc-out': `mdsc-out-${outEffect}`, '--mdsc-out-dur': `${clamp(a.out?.duration ?? 500, 0, 5000)}ms`, '--mdsc-out-ease': EASING_CSS[a.out?.easing ?? 'easeIn'] ?? 'ease' } : {}),
    };
    const loopStyle: StyleMap = loopEffect ? { '--mdsc-loop': `mdsc-loop-${loopEffect}`, '--mdsc-loop-dur': `${clamp(a.loop?.duration ?? 2000, 200, 20000)}ms`, '--mdsc-loop-delay': `${inDelay + inDuration}ms` } : {};
    const style = layerContentStyle(layer);
    const sized = Boolean(layer.size && Object.values(layer.size).some((size) => size?.w));
    const highlightDelay = inDelay + Math.round(inDuration * 0.6);
    const words = layer.text ?? '';

    let content: HTMLElement | null = null;
    switch (layer.type) {
      case 'heading': {
        const tag = `h${clamp(layer.level ?? 2, 1, 6)}`;
        content = this.clickable(layer.action, 'mdsc-content mdsc-heading', style, [h(tag, { class: 'mdsc-h' }, highlightText(words, layer, highlightDelay))]);
        break;
      }
      case 'text':
        content = this.clickable(layer.action, 'mdsc-content mdsc-text', style, highlightText(words, layer, highlightDelay));
        break;
      case 'button':
        content = this.clickable(layer.action ?? { kind: 'none' }, `mdsc-content mdsc-button${sized ? ' is-sized' : ''}`, style, [h('span', null, [words.replace(/\*/g, '') || 'Button']), iconSvg(layer.icon, 18)]);
        break;
      case 'image': {
        const src = safeMedia(layer.src);
        content = this.clickable(layer.action, 'mdsc-content mdsc-image', { ...style, 'object-fit': layer.style?.objectFit ?? 'cover' }, [
          src ? h('img', { src, alt: layer.alt ?? '', loading: this.editing ? 'eager' : 'lazy', decoding: this.editing ? 'sync' : 'async', draggable: 'false' }) : h('span', { class: 'mdsc-missing' }, [this.labels.image]),
        ], layer.action?.kind === 'link' ? layer.alt : undefined);
        break;
      }
      case 'shape':
        content = this.clickable(layer.action, `mdsc-content mdsc-shape mdsc-shape-${layer.shape ?? 'rect'}`, style, [h('span', { 'aria-hidden': 'true' })], layer.label);
        break;
      case 'group':
        // The group's box: its layers are placed in % of it (data-mdsc-group-area, for the editor).
        content = h('div', { class: 'mdsc-content mdsc-group', 'data-mdsc-group-area': layer.id }, children, style);
        break;
      case 'icon':
        content = this.clickable(layer.action, 'mdsc-content mdsc-icon', style, [iconSvg(layer.icon, 24, layer.label)], layer.label);
        break;
      default:
        content = null;
    }

    const extra = selected && this.opts.layerAttrs ? this.opts.layerAttrs(layer) : {};
    const { class: extraClass, ...rest } = extra;
    const el = h('div', { ...rest, class: `mdsc-layer mdsc-l-${cssId(layer.id)}${layer.type === 'group' ? ' mdsc-group-layer' : ''}${extraClass ? ` ${extraClass}` : ''}` });
    const loopEl = h('div', { class: 'mdsc-loop', 'data-loop': loopEffect ? true : null }, [content], loopStyle);
    el.append(h('div', { class: 'mdsc-anim', 'data-in': inEffect ? true : null, 'data-out': outEffect ? true : null }, [loopEl], animStyle));
    return el;
  }

  // ---- Interaction ----
  private swipe(viewport: HTMLElement) {
    if (this.editing || this.doc.settings.swipe === false || this.count < 2) return;
    let start: { x: number; y: number } | null = null;
    const signal = this.abort.signal;
    viewport.addEventListener('pointerdown', (event) => { if (event.isPrimary) start = { x: event.clientX, y: event.clientY }; }, { signal });
    viewport.addEventListener('pointerup', (event) => {
      const from = start; start = null;
      if (!from) return;
      const dx = event.clientX - from.x;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(event.clientY - from.y)) { if (dx < 0) this.next(); else this.prev(); }
    }, { signal });
    viewport.addEventListener('pointercancel', () => { start = null; }, { signal });
  }

  private listen() {
    const signal = this.abort.signal;
    const root = this.root;
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (!width || deviceForWidth(width) === deviceForWidth(this.width)) { this.width = width || this.width; return; }
        this.width = width;
        this.update();
      });
      observer.observe(root);
      this.observers.push(observer);
    }
    if (this.editing || !this.count) return;

    // Play only once the module has been seen, and pause while it is off screen or the tab is hidden.
    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(([entry]) => { this.inView = entry.isIntersecting; if (entry.isIntersecting) this.seen = true; this.update(); }, { threshold: 0.25 });
      observer.observe(root);
      this.observers.push(observer);
    } else { this.inView = true; this.seen = true; }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.inView = false;
      else { const rect = root.getBoundingClientRect(); this.inView = rect.bottom > 0 && rect.top < window.innerHeight; }
      this.update();
    }, { signal });

    root.addEventListener('pointerenter', () => { this.hovered = true; this.update(); }, { signal });
    root.addEventListener('pointerleave', () => { this.hovered = false; this.update(); }, { signal });
    root.addEventListener('focusin', () => { this.hovered = true; this.update(); }, { signal });
    root.addEventListener('focusout', () => { this.hovered = false; this.update(); }, { signal });
    if (this.doc.settings.keyboard !== false && this.count > 1) {
      root.addEventListener('keydown', (event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'ArrowRight') { event.preventDefault(); this.next(); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); this.prev(); }
      }, { signal });
    }

    // Scroll effects: pinning (one screen of scrolling per slide) and background parallax.
    if (this.scrollEffect !== 'none') {
      let frame = 0;
      const update = () => {
        frame = 0;
        if (this.pinned) {
          const rect = this.el.getBoundingClientRect();
          const travel = Math.max(1, rect.height - window.innerHeight);
          const progress = clamp(-rect.top / travel, 0, 0.9999);
          const target = Math.floor(progress * this.count);
          if (target !== this.index) this.goTo(target);
        }
        if (this.scrollEffect === 'parallax') root.style.setProperty('--mdsc-par', `${Math.round(root.getBoundingClientRect().top * -0.12)}px`);
      };
      const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
      this.abort.signal.addEventListener('abort', () => cancelAnimationFrame(frame));
      update();
      window.addEventListener('scroll', onScroll, { passive: true, signal });
      window.addEventListener('resize', onScroll, { signal });
    }
  }

  // ---- Drawing the state ----
  private update() {
    if (!this.count) return;
    const index = this.index;
    const s = this.doc.settings;
    const root = this.root;
    const t = this.transition;
    const current = this.slides[index] ?? this.slides[0];
    const duration = current ? slideDuration(this.doc, current) : 6000;
    const running = this.running;

    this.slideEls.forEach((el, i) => {
      let state = '';
      if (this.kind === 'carousel') state = 'mdsc-item-slide';
      else if (i === index) state = t?.phase === 'start' ? 'is-entering' : `is-active${t?.phase === 'run' ? ' is-running' : ''}`;
      else if (t && i === t.from) state = `is-leaving${t.phase === 'run' ? ' is-running' : ''}`;
      el.className = `mdsc-slide ${state}${this.isPlaying(i) ? ' is-playing' : ''}`;
      if (this.kind === 'slider' && i !== index) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden');
    });
    root.classList.toggle('is-waiting', !this.seen);
    root.classList.toggle('is-paused', !running);
    root.style.setProperty('--mdsc-dir', String(t?.dir ?? 1));
    root.style.setProperty('--mdsc-slide-ms', `${duration}ms`);
    if (this.track) this.track.style.setProperty('--mdsc-i', String(index));

    // Bullets: one per position (with several cards in view, fewer positions than cards).
    if (this.bulletsEl) {
      const navCount = this.maxIndex + 1;
      if (navCount !== this.bulletCount) {
        this.bulletCount = navCount;
        this.bulletsEl.replaceChildren();
        const style = s.bullets ?? 'dots';
        for (let i = 0; i < navCount; i += 1) {
          const bullet = h('button', { type: 'button', class: 'mdsc-bullet', 'aria-label': format(this.labels.goTo, i + 1) }, style === 'numbers' ? [String(i + 1)] : []);
          bullet.addEventListener('click', () => this.goTo(i), { signal: this.abort.signal });
          this.bulletsEl.append(bullet);
        }
        this.bulletsEl.hidden = this.kind === 'carousel' && navCount < 2;
      }
      Array.from(this.bulletsEl.children).forEach((bullet, i) => bullet.setAttribute('aria-current', String(i === index)));
    }
    this.thumbs.forEach((thumb, i) => thumb.setAttribute('aria-current', String(i === index)));
    if (this.arrows.prev && this.arrows.next) {
      this.arrows.prev.disabled = !this.loop && index === 0;
      this.arrows.next.disabled = !this.loop && index >= this.maxIndex;
    }
    if (this.progress) {
      const key = `${index}-${current?.id}`;
      if (key !== this.progressKey) { this.progressKey = key; this.progress.replaceChildren(h('span')); }
    }
    if (this.pauseBtn) {
      this.pauseBtn.setAttribute('aria-label', this.userPaused ? this.labels.play : this.labels.pause);
      this.pauseBtn.replaceChildren(pauseIcon(this.userPaused));
    }
    this.syncAutoplay(index, duration, running);
  }

  /** Autoplay, keeping the time left when paused (hover, the pause button, off screen). */
  private syncAutoplay(index: number, duration: number, running: boolean) {
    const key = running ? index : -1;
    if (this.autoTimer && this.autoKey !== key) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
      this.remaining = Math.max(0, this.remaining - (performance.now() - this.autoStarted));
    }
    if (index !== this.lastIndex) { this.lastIndex = index; this.remaining = duration; }
    if (running && !this.autoTimer) {
      this.autoKey = key;
      this.autoStarted = performance.now();
      this.autoTimer = window.setTimeout(() => { this.autoTimer = 0; this.autoKey = -1; this.next(); }, this.remaining);
    }
  }
}

