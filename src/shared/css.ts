// Builds the stylesheet of one slider from its document. Only numbers, closed lists and checked
// colours reach it (the server validated them, and every value is checked again here), so the
// output is never free CSS. Rules are scoped to `.mdsc-<scope>` and the four screen sizes are
// container queries on the module (`container: mdsc`), so the editor's device frames behave like
// real screens and a slider placed in a narrow column adapts to the column.
import { BREAKPOINT_MAX, type Breakpoint, type Easing, type KeyframeStep, type Layer, type SliderDocument } from './types';

export const EASING_CSS: Record<Easing, string> = {
  linear: 'linear', ease: 'ease', easeIn: 'cubic-bezier(.4,0,1,1)', easeOut: 'cubic-bezier(0,0,.2,1)', easeInOut: 'cubic-bezier(.4,0,.2,1)',
  backOut: 'cubic-bezier(.34,1.56,.64,1)', expoOut: 'cubic-bezier(.16,1,.3,1)', bounce: 'cubic-bezier(.68,-.55,.27,1.55)',
};

export const FONT_STACKS: Record<string, string> = {
  inherit: 'inherit',
  sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  serif: "ui-serif, Georgia, Cambria, 'Times New Roman', serif",
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  display: "'Playfair Display', 'Cormorant Garamond', Georgia, 'Times New Roman', serif",
};

const HEX = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const THEME = /^theme:([a-z0-9][a-z0-9-]{0,39})$/;
const FONT_REF = /^font:([a-z0-9][a-z0-9-]{0,39})$/;

/** A checked colour: hex, transparent, or a colour of the theme's palette (theme.json presets). */
export function cssColor(value: string | undefined | null): string | null {
  if (!value || typeof value !== 'string') return null;
  if (value === 'transparent') return 'transparent';
  if (HEX.test(value)) return value;
  const theme = THEME.exec(value);
  return theme ? `var(--wp--preset--color--${theme[1]})` : null;
}

/** A built-in font stack, or a font family of the theme (theme.json presets). */
export function cssFont(value: string | undefined): string | null {
  if (!value || value === 'inherit') return null;
  if (Object.prototype.hasOwnProperty.call(FONT_STACKS, value)) return FONT_STACKS[value];
  const ref = FONT_REF.exec(value);
  return ref ? `var(--wp--preset--font-family--${ref[1]}, inherit)` : null;
}

export const n = (value: unknown, min: number, max: number): number | null => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null);
/** Ids become class names: keep the characters the server allows. */
export const cssId = (id: string) => String(id).replace(/[^A-Za-z0-9_-]/g, '');
const round = (value: number) => Math.round(value * 1000) / 1000;

/** Container ranges that belong to exactly one screen size (for visibility). */
const ONLY: Record<Breakpoint, string> = {
  desktop: `(min-width: ${BREAKPOINT_MAX.laptop + 1}px)`,
  laptop: `(min-width: ${BREAKPOINT_MAX.tablet + 1}px) and (max-width: ${BREAKPOINT_MAX.laptop}px)`,
  tablet: `(min-width: ${BREAKPOINT_MAX.mobile + 1}px) and (max-width: ${BREAKPOINT_MAX.tablet}px)`,
  mobile: `(max-width: ${BREAKPOINT_MAX.mobile}px)`,
};

type Rules = Record<Breakpoint, string[]>;
const emptyRules = (): Rules => ({ desktop: [], laptop: [], tablet: [], mobile: [] });

/** One rule per screen size that has a value (smaller screens override larger ones). */
function perDevice<T>(rules: Rules, selector: string, value: Partial<Record<Breakpoint, T>> | undefined, declare: (v: T) => string | null) {
  if (!value) return;
  for (const bp of ['desktop', 'laptop', 'tablet', 'mobile'] as Breakpoint[]) {
    if (value[bp] === undefined) continue;
    const body = declare(value[bp] as T);
    if (body) rules[bp].push(`${selector}{${body}}`);
  }
}

const transform = (step: Pick<KeyframeStep, 'x' | 'y' | 'scale' | 'rotate'>) => `translate(${round(n(step.x, -500, 500) ?? 0)}%,${round(n(step.y, -500, 500) ?? 0)}%) scale(${round(n(step.scale, 0.05, 10) ?? 1)}) rotate(${round(n(step.rotate, -1440, 1440) ?? 0)}deg)`;

/**
 * Keyframe steps become one @keyframes per layer, from the first step's start to the last
 * step's end. Each step holds the previous state until its own start, then moves to its values.
 */
function stepKeyframes(layer: Layer, name: string): { css: string; start: number; total: number } | null {
  const steps = [...(layer.animation?.steps ?? [])].filter((step) => n(step.at, 0, 60000) !== null).sort((a, b) => a.at - b.at).slice(0, 6);
  if (!steps.length) return null;
  const start = steps[0].at;
  const end = Math.max(...steps.map((step) => step.at + (n(step.duration, 50, 20000) ?? 600)));
  const total = Math.max(1, end - start);
  const pct = (time: number) => `${round(((time - start) / total) * 100)}%`;
  let state = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
  const frames = [`0%{transform:${transform(state)};opacity:1}`];
  for (const step of steps) {
    const ease = EASING_CSS[step.easing ?? 'easeInOut'] ?? 'ease';
    frames.push(`${pct(step.at)}{transform:${transform(state)};opacity:${state.opacity};animation-timing-function:${ease}}`);
    state = { x: step.x ?? 0, y: step.y ?? 0, scale: step.scale ?? 1, rotate: step.rotate ?? 0, opacity: n(step.opacity, 0, 1) ?? 1 };
    frames.push(`${pct(step.at + (n(step.duration, 50, 20000) ?? 600))}{transform:${transform(state)};opacity:${state.opacity}}`);
  }
  return { css: `@keyframes ${name}{${frames.join('')}}`, start, total };
}

export function buildSliderCss(doc: SliderDocument, scope: string, { editing = false }: { editing?: boolean } = {}): string {
  const s = doc.settings ?? {};
  const root = `.${scope}`;
  const rules = emptyRules();
  const out: string[] = [];

  // ---- Module ----
  const base: string[] = [];
  const max = n(s.maxWidth, 320, 2400); if (max) base.push(`--mdsc-max:${max}px`);
  const accent = cssColor(s.accentColor); if (accent) base.push(`--mdsc-accent:${accent}`);
  const bg = cssColor(s.backgroundColor); if (bg) base.push(`--mdsc-bg:${bg}`);
  const radius = n(s.borderRadius, 0, 80); if (radius) base.push(`--mdsc-radius:${radius}px`);
  const speed = n(s.transitionSpeed, 100, 4000); if (speed) base.push(`--mdsc-speed:${speed}ms`);
  const content = n(s.contentWidth, 320, 2400); if (content) base.push(`--mdsc-content-w:${content}px`);
  if (s.layout === 'fullScreen' && !editing) base.push(`--mdsc-h:calc(100svh - ${n(s.fullScreenOffset, 0, 400) ?? 0}px)`);
  out.push(`${root}{${base.join(';')}}`);
  // Per-screen-size values go on the module's children, not the module: it is the `mdsc` size
  // container, and a container query cannot style its own container. Custom properties inherit.
  const inner = `${root}>*`;
  if (s.layout !== 'fullScreen' || editing) perDevice(rules, inner, s.height, (h) => { const v = n(h, 40, 1600); return v ? `--mdsc-h:${v}px` : null; });
  perDevice(rules, inner, s.itemsPerView, (v) => { const items = n(v, 1, 6); return items ? `--mdsc-items:${Math.round(items)}` : null; });
  perDevice(rules, inner, s.contentPadding, (v) => { const pad = n(v, 0, 200); return pad !== null ? `--mdsc-pad:${pad}px` : null; });
  perDevice(rules, inner, s.gap, (v) => { const gap = n(v, 0, 120); return gap !== null ? `--mdsc-gap:${gap}px` : null; });

  // ---- Layers ----
  for (const slide of doc.slides ?? []) {
    for (const layer of slide.layers ?? []) {
      const id = cssId(layer.id);
      const sel = `${root} .mdsc-l-${id}`;
      perDevice(rules, sel, layer.position, (p) => {
        const x = n(p?.x, -50, 150); const y = n(p?.y, -50, 150);
        if (x === null || y === null) return null;
        // Every rule sets both sides, so a screen size anchored differently from the one it
        // overrides does not keep the other side's value.
        const h = p?.anchorX === 'right' ? `left:auto;right:${round(x)}%` : `left:${round(x)}%;right:auto`;
        const v = p?.anchorY === 'bottom' ? `top:auto;bottom:${round(y)}%` : `top:${round(y)}%;bottom:auto`;
        return `${h};${v}`;
      });
      perDevice(rules, sel, layer.size, (size) => {
        const parts: string[] = [];
        const w = n(size?.w, 1, 200); if (w) parts.push(`width:${round(w)}%`);
        const h = n(size?.h, 1, 200); if (h) parts.push(`height:${round(h)}%`);
        return parts.join(';') || null;
      });
      perDevice(rules, sel, layer.style?.fontSize, (v) => { const size = n(v, 6, 240); return size ? `font-size:${size}px` : null; });
      perDevice(rules, sel, layer.style?.textAlign, (v) => (['left', 'center', 'right'].includes(v) ? `text-align:${v}` : null));
      // Hidden on a screen size: gone on the site, faded in the editor.
      if (layer.visibility) {
        for (const bp of Object.keys(ONLY) as Breakpoint[]) {
          if (layer.visibility[bp] === false) out.push(`@container mdsc ${ONLY[bp]}{${sel}{${editing ? 'opacity:.3;outline:1px dashed #94a3b8' : 'display:none!important'}}}`);
        }
      }
      const kf = stepKeyframes(layer, `mdsc-kf-${scope}-${id}`);
      if (kf) {
        out.push(kf.css);
        out.push(`${root} .mdsc-slide.is-playing .mdsc-l-${id}{animation:mdsc-kf-${scope}-${id} ${kf.total}ms linear ${kf.start}ms both}`);
      }
    }
  }

  out.push(...rules.desktop);
  for (const bp of ['laptop', 'tablet', 'mobile'] as const) {
    if (rules[bp].length) out.push(`@container mdsc (max-width: ${BREAKPOINT_MAX[bp]}px){${rules[bp].join('')}}`);
  }
  return out.join('\n');
}

export type StyleMap = Record<string, string>;

const SHADOWS: Record<string, string> = { sm: '0 2px 8px rgba(0,0,0,.18)', md: '0 10px 28px rgba(0,0,0,.25)', lg: '0 24px 60px rgba(0,0,0,.35)', glow: '0 0 28px color-mix(in srgb, var(--mdsc-accent) 70%, transparent)' };

/** The fixed (not per-device) look of a layer, as CSS properties for element.style. */
export function layerContentStyle(layer: Layer): StyleMap {
  const st = layer.style ?? {};
  const style: StyleMap = {};
  const color = cssColor(st.color); if (color) style.color = color;
  const bg = cssColor(st.backgroundColor); if (bg) style.background = bg;
  const border = cssColor(st.borderColor); const bw = n(st.borderWidth, 0, 20);
  if (bw) { style['border-width'] = `${bw}px`; style['border-style'] = 'solid'; style['border-color'] = border ?? 'currentColor'; }
  const radius = n(st.borderRadius, 0, 999); if (radius !== null) style['border-radius'] = `${radius}px`;
  const px = n(st.paddingX, 0, 200); const py = n(st.paddingY, 0, 200);
  if (px !== null || py !== null) style.padding = `${py ?? 0}px ${px ?? 0}px`;
  const lh = n(st.lineHeight, 0.7, 3); if (lh) style['line-height'] = String(lh);
  const ls = n(st.letterSpacing, -5, 40); if (ls !== null) style['letter-spacing'] = `${ls}px`;
  if (st.fontWeight && ['300', '400', '500', '600', '700', '800', '900'].includes(st.fontWeight)) style['font-weight'] = st.fontWeight;
  const font = cssFont(st.fontFamily); if (font) style['font-family'] = font;
  if (st.italic) style['font-style'] = 'italic';
  if (st.textTransform && ['none', 'uppercase', 'lowercase', 'capitalize'].includes(st.textTransform)) style['text-transform'] = st.textTransform;
  const opacity = n(st.opacity, 0, 1); if (opacity !== null) style.opacity = String(opacity);
  const rotate = n(st.rotate, -360, 360); if (rotate) style.transform = `rotate(${rotate}deg)`;
  const blur = n(st.blur, 0, 30); if (blur) style.filter = `blur(${blur}px)`;
  const shadow = st.shadow ? SHADOWS[st.shadow] : undefined;
  if (shadow) style['box-shadow'] = shadow;
  if (st.textShadow) style['text-shadow'] = '0 2px 14px rgba(0,0,0,.45)';
  return style;
}

/** A gradient or colour background, or undefined. */
export function backgroundCss(bg: { kind?: string; color?: string; gradient?: { from: string; to: string; angle?: number } }): string | undefined {
  if (!bg || bg.kind === 'none') return undefined;
  if (bg.kind === 'gradient' && bg.gradient) {
    const from = cssColor(bg.gradient.from); const to = cssColor(bg.gradient.to);
    if (from && to) return `linear-gradient(${n(bg.gradient.angle ?? 135, 0, 360) ?? 135}deg, ${from}, ${to})`;
  }
  return cssColor(bg.color) ?? undefined;
}
