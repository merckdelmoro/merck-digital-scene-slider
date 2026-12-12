// Slider document types. They mirror the server's validator (includes/class-mdscene-schema.php),
// which is the only authority on what may be stored: JSON only, never HTML, scripts or free CSS.
// Keep both files in step.

export type Breakpoint = 'desktop' | 'laptop' | 'tablet' | 'mobile';
export const BREAKPOINTS: Breakpoint[] = ['desktop', 'laptop', 'tablet', 'mobile'];
/** Container widths where each screen size starts (the module measures its own width). */
export const BREAKPOINT_MAX: Record<Exclude<Breakpoint, 'desktop'>, number> = { laptop: 1280, tablet: 1024, mobile: 640 };
export const LIMITS = { slides: 30, layersPerSlide: 40, steps: 6 };

/** A value per screen size; a missing one falls back to the next larger screen. */
export type ByDevice<T> = Partial<Record<Breakpoint, T>>;
/** "#rgb[a]", "#rrggbb[aa]", "transparent" or "theme:<slug>" (a colour of the active theme's palette). */
export type Color = string;

export const EASINGS = ['linear', 'ease', 'easeIn', 'easeOut', 'easeInOut', 'backOut', 'expoOut', 'bounce'] as const;
export const IN_EFFECTS = ['none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'rotateIn', 'flipX', 'flipY', 'blurIn', 'maskUp', 'maskLeft'] as const;
export const OUT_EFFECTS = ['none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'blurOut'] as const;
export const LOOP_EFFECTS = ['none', 'pulse', 'float', 'wobble', 'spin', 'bounce', 'glow'] as const;
export const TRANSITIONS = ['slide', 'fade', 'zoom', 'slideUp', 'parallax', 'flip', 'none'] as const;
export const LAYER_TYPES = ['heading', 'text', 'button', 'image', 'shape', 'icon', 'group'] as const;
export type Easing = (typeof EASINGS)[number];
export type InEffect = (typeof IN_EFFECTS)[number];
export type OutEffect = (typeof OUT_EFFECTS)[number];
export type LoopEffect = (typeof LOOP_EFFECTS)[number];
export type Transition = (typeof TRANSITIONS)[number];
export type LayerType = (typeof LAYER_TYPES)[number];

export type SliderSettings = {
  kind?: 'slider' | 'carousel' | 'hero';
  layout?: 'auto' | 'boxed' | 'fullWidth' | 'fullScreen';
  maxWidth?: number;
  height?: ByDevice<number>;
  /** Layer area: a centred box at most this wide (px); layer positions are % of it. */
  contentWidth?: number;
  /** Layer area: space kept on each side of the box (px), per screen size. */
  contentPadding?: ByDevice<number>;
  fullScreenOffset?: number;
  autoplay?: boolean;
  delay?: number;
  pauseOnHover?: boolean;
  loop?: boolean;
  transition?: Transition;
  transitionSpeed?: number;
  itemsPerView?: ByDevice<number>;
  gap?: ByDevice<number>;
  arrows?: boolean;
  arrowStyle?: 'round' | 'square' | 'minimal';
  bullets?: 'none' | 'dots' | 'lines' | 'numbers';
  thumbnails?: boolean;
  progressBar?: boolean;
  swipe?: boolean;
  keyboard?: boolean;
  scrollEffect?: 'none' | 'parallax' | 'pin';
  backgroundColor?: Color;
  /** One background behind every slide (stays still while slides change); slides with kind "none" show it. */
  background?: SlideBackground;
  accentColor?: Color;
  borderRadius?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
};

export type KeyframeStep = { at: number; duration?: number; easing?: Easing; x?: number; y?: number; scale?: number; rotate?: number; opacity?: number };

/** A built-in stack, or "font:<slug>" for a font family of the active theme. */
export type FontFamily = 'inherit' | 'sans' | 'serif' | 'mono' | 'display' | `font:${string}`;

export type LayerStyle = {
  fontSize?: ByDevice<number>; lineHeight?: number; letterSpacing?: number;
  fontWeight?: '300' | '400' | '500' | '600' | '700' | '800' | '900';
  fontFamily?: FontFamily;
  italic?: boolean; textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  textAlign?: ByDevice<'left' | 'center' | 'right'>;
  color?: Color; backgroundColor?: Color; borderColor?: Color; borderWidth?: number; borderRadius?: number;
  paddingX?: number; paddingY?: number; opacity?: number; rotate?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg' | 'glow'; textShadow?: boolean; blur?: number; objectFit?: 'cover' | 'contain';
};

export type LayerAction = { kind: 'none' | 'link' | 'next' | 'prev' | 'slide'; href?: string; newTab?: boolean; slide?: number };
export type LayerPosition = { x: number; y: number; anchorX?: 'left' | 'right'; anchorY?: 'top' | 'bottom' };

export type Layer = {
  id: string;
  type: LayerType;
  label?: string;
  locked?: boolean;
  /** The "group" layer this one belongs to (same slide, one level): its position and size are then % of the group's box. */
  group?: string;
  text?: string;
  level?: number;
  src?: string;
  alt?: string;
  icon?: string;
  shape?: 'rect' | 'circle' | 'line';
  /** In % of the layer area: x from the left (or, with anchorX "right", from the right edge to the layer's right side); y from the top (or the bottom). */
  position: ByDevice<LayerPosition>;
  /** Width / height in % of the layer area. */
  size?: ByDevice<{ w?: number; h?: number }>;
  visibility?: Record<Breakpoint, boolean>;
  style?: LayerStyle;
  animation?: {
    in?: { effect?: InEffect; delay?: number; duration?: number; easing?: Easing };
    out?: { effect?: OutEffect; duration?: number; easing?: Easing };
    loop?: { effect?: LoopEffect; duration?: number };
    steps?: KeyframeStep[];
  };
  highlight?: { style?: 'none' | 'underline' | 'box' | 'sweep' | 'color'; color?: Color; /** The words on a box (dark when unset). */ textColor?: Color };
  action?: LayerAction;
};

/** A slide's background, or the slider's own one behind every slide. none: see-through. */
export type SlideBackground = {
  kind?: 'none' | 'color' | 'image' | 'video' | 'gradient';
  color?: Color; image?: string; imageAlt?: string; video?: string;
  gradient?: { from: Color; to: Color; angle?: number };
  fit?: 'cover' | 'contain'; position?: 'center' | 'top' | 'bottom' | 'left' | 'right';
  kenBurns?: 'none' | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight';
  overlayColor?: Color; overlayOpacity?: number; blur?: number;
};

export type Slide = {
  id: string;
  label?: string;
  hidden?: boolean;
  duration?: number;
  background: SlideBackground;
  link?: string;
  newTab?: boolean;
  layers: Layer[];
};

export type SliderDocument = { version: 1; settings: SliderSettings; slides: Slide[] };

/** Resolves a per-device value with the fallback chain (mobile → tablet → laptop → desktop). */
export function byDevice<T>(value: ByDevice<T> | undefined, device: Breakpoint): T | undefined {
  if (!value) return undefined;
  const order = BREAKPOINTS.slice(0, BREAKPOINTS.indexOf(device) + 1).reverse();
  for (const bp of order) if (value[bp] !== undefined) return value[bp];
  return undefined;
}

/** The screen size a module of `width` pixels uses. */
export function deviceForWidth(width: number): Breakpoint {
  if (width <= BREAKPOINT_MAX.mobile) return 'mobile';
  if (width <= BREAKPOINT_MAX.tablet) return 'tablet';
  if (width <= BREAKPOINT_MAX.laptop) return 'laptop';
  return 'desktop';
}

/** The layers drawn directly in the layer area (not inside a group), back to front. */
export const topLayers = (slide: Slide) => slide.layers.filter((layer) => !layer.group || !slide.layers.some((item) => item.id === layer.group && item.type === 'group'));
/** A group's layers, back to front. */
export const groupChildren = (slide: Slide, groupId: string) => slide.layers.filter((layer) => layer.group === groupId);

/** How long a slide shows before the next one (ms). */
export const slideDuration = (doc: SliderDocument, slide: Slide) => slide.duration ?? doc.settings.delay ?? 6000;

/** A new id for a slide or layer (the validator accepts 4–40 letters, digits, - and _). */
export const newId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
