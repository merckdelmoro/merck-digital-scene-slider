// Ready-made sliders offered when a new one is created, and the defaults for new slides and layers.
// Each template builds a fresh document (new ids every time); the server validates it like any
// other slider. `assets` is the URL of the plugin's assets/images/ folder (artwork bundled with the
// plugin, so every template looks finished before you add your own pictures).
import { __ } from '@wordpress/i18n';
import { newId, type Layer, type LayerType, type Slide, type SliderDocument } from './types';

const ACCENT = '#8f7cff';
const WARM = '#f5c26b';

type LayerInput = Omit<Layer, 'id'>;
const layer = (input: LayerInput): Layer => ({ id: newId('ly'), ...input });
const slide = (input: Omit<Slide, 'id' | 'layers'> & { layers: LayerInput[] }): Slide => ({ ...input, id: newId('sl'), layers: input.layers.map(layer) });

/** A new layer of `type`, placed near the middle of the stage. */
export function createLayer(type: LayerType, assets: string): Layer {
	const base = { position: { desktop: { x: 10, y: 40 } }, animation: { in: { effect: 'fade' as const, delay: 0, duration: 700, easing: 'easeOut' as const } } };
	switch (type) {
		case 'heading': return layer({ ...base, type, text: __('A bold *headline*', 'merck-del-moro-scene-slider'), level: 2, size: { desktop: { w: 60 }, mobile: { w: 86 } }, style: { fontSize: { desktop: 52, tablet: 40, mobile: 30 }, fontWeight: '700', color: '#ffffff' }, highlight: { style: 'sweep', color: ACCENT } });
		case 'text': return layer({ ...base, type, text: __('One or two sentences that tell visitors why this matters.', 'merck-del-moro-scene-slider'), size: { desktop: { w: 44 }, mobile: { w: 86 } }, style: { fontSize: { desktop: 18, mobile: 15 }, lineHeight: 1.5, color: '#e5e5e5' } });
		case 'button': return layer({ ...base, type, text: __('Get started', 'merck-del-moro-scene-slider'), action: { kind: 'link', href: '/' }, style: { fontSize: { desktop: 15 }, backgroundColor: ACCENT, color: '#ffffff', paddingX: 28, paddingY: 14, borderRadius: 999, fontWeight: '600' } });
		case 'image': return layer({ ...base, type, src: `${assets}orb.svg`, alt: __('Describe the image', 'merck-del-moro-scene-slider'), size: { desktop: { w: 22, h: 40 } }, style: { objectFit: 'contain' } });
		case 'shape': return layer({ ...base, type, shape: 'rect', label: __('Shape', 'merck-del-moro-scene-slider'), size: { desktop: { w: 20, h: 1 } }, style: { backgroundColor: ACCENT } });
		case 'icon': return layer({ ...base, type, icon: 'sparkles', label: __('Icon', 'merck-del-moro-scene-slider'), style: { fontSize: { desktop: 48 }, color: ACCENT } });
		case 'group': return layer({ ...base, type, label: __('Group', 'merck-del-moro-scene-slider'), size: { desktop: { w: 40, h: 30 } } });
	}
	return layer({ ...base, type: 'text', text: '' });
}

export function createSlide(): Slide {
	return slide({ background: { kind: 'gradient', gradient: { from: '#12101f', to: '#2a1f5c', angle: 135 } }, layers: [
		{ type: 'heading', text: __('New *slide*', 'merck-del-moro-scene-slider'), level: 2, position: { desktop: { x: 8, y: 36 }, mobile: { x: 6, y: 30 } }, size: { desktop: { w: 60 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 52, mobile: 30 }, fontWeight: '700', color: '#ffffff' }, highlight: { style: 'sweep', color: ACCENT }, animation: { in: { effect: 'slideUp', delay: 150, duration: 900, easing: 'expoOut' } } },
	] });
}

/** A one-slide slider with a headline and a button. */
export function emptySlider(): SliderDocument {
	return { version: 1, settings: { kind: 'slider', layout: 'fullWidth' }, slides: [createSlide()] };
}

export type SliderTemplate = { id: string; name: string; description: string; build: (assets: string) => SliderDocument };

const heroText = (eyebrow: string, title: string, text: string, button: string, href = '/'): LayerInput[] => [
	{ type: 'text', text: eyebrow, label: __('Eyebrow', 'merck-del-moro-scene-slider'), position: { desktop: { x: 8, y: 26 }, mobile: { x: 6, y: 18 } }, style: { fontSize: { desktop: 13 }, letterSpacing: 4, fontWeight: '600', textTransform: 'uppercase', color: WARM }, animation: { in: { effect: 'slideRight', delay: 100, duration: 700, easing: 'expoOut' } } },
	{ type: 'heading', text: title, level: 2, label: __('Headline', 'merck-del-moro-scene-slider'), position: { desktop: { x: 8, y: 32 }, mobile: { x: 6, y: 24 } }, size: { desktop: { w: 52 }, tablet: { w: 64 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 60, laptop: 52, tablet: 44, mobile: 32 }, fontWeight: '700', lineHeight: 1.05, color: '#ffffff', fontFamily: 'display' }, highlight: { style: 'sweep', color: ACCENT }, animation: { in: { effect: 'maskUp', delay: 250, duration: 1000, easing: 'expoOut' } } },
	{ type: 'text', text, label: __('Text', 'merck-del-moro-scene-slider'), position: { desktop: { x: 8, y: 58 }, mobile: { x: 6, y: 56 } }, size: { desktop: { w: 40 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 18, mobile: 15 }, lineHeight: 1.55, color: '#d4d4dc' }, animation: { in: { effect: 'fade', delay: 700, duration: 800 } } },
	{ type: 'button', text: button, label: __('Button', 'merck-del-moro-scene-slider'), position: { desktop: { x: 8, y: 74 }, mobile: { x: 6, y: 78 } }, action: { kind: 'link', href }, style: { fontSize: { desktop: 15 }, backgroundColor: ACCENT, color: '#ffffff', paddingX: 30, paddingY: 15, borderRadius: 999, fontWeight: '600', shadow: 'glow' }, animation: { in: { effect: 'zoomIn', delay: 1000, duration: 600, easing: 'backOut' }, loop: { effect: 'pulse', duration: 2400 } } },
];

type Banner = { eyebrow: string; title: string; text: string; primary: [string, string]; secondary: [string, string] };

/** A content width and side space like most themes' (layer positions are % of this box). */
const FRAME = { width: 1200, padding: { desktop: 48, tablet: 32, mobile: 20 } };
/** Where the second button starts: just after the first one, estimated from its label. */
const afterButton = (label: string, area: number) => Math.ceil(((label.length * 8.6 + 58 + 14) / area) * 1000) / 10;

/**
 * A showcase banner: an aurora backdrop, the copy on the left (eyebrow and line, display headline
 * with a colour sweep, text, two buttons), a floating orb on a glow on the right and a counter.
 * On phones the orb moves above the copy. Only the first banner's headline is an h1.
 */
const banner = (b: Banner, index: number, total: number, assets: string) => slide({
	label: b.eyebrow,
	background: { kind: 'image', image: `${assets}aurora.svg`, imageAlt: '', position: 'right', kenBurns: 'zoomIn', overlayColor: '#05050a', overlayOpacity: 0.25 },
	layers: [
		{ type: 'shape', shape: 'circle', label: __('Glow', 'merck-del-moro-scene-slider'), position: { desktop: { x: 61, y: 62 }, tablet: { x: 60, y: 68 }, mobile: { x: 20, y: 26 } }, size: { desktop: { w: 34, h: 22 }, tablet: { w: 36, h: 22 }, mobile: { w: 60, h: 10 } }, style: { backgroundColor: ACCENT, opacity: 0.45, blur: 30 }, animation: { in: { effect: 'zoomIn', delay: 200, duration: 2000, easing: 'easeOut' }, loop: { effect: 'pulse', duration: 5000 } } },
		{ type: 'image', src: `${assets}orb.svg`, alt: '', label: __('Orb', 'merck-del-moro-scene-slider'), position: { desktop: { x: 62, y: 12 }, tablet: { x: 58, y: 10 }, mobile: { x: 25, y: 3 } }, size: { desktop: { w: 34, h: 74 }, tablet: { w: 40, h: 80 }, mobile: { w: 50, h: 34 } }, style: { objectFit: 'contain' }, animation: { in: { effect: 'slideUp', delay: 300, duration: 1600, easing: 'expoOut' }, loop: { effect: 'float', duration: 5000 } } },
		{ type: 'shape', shape: 'line', label: __('Eyebrow line', 'merck-del-moro-scene-slider'), position: { desktop: { x: 0, y: 25.5 }, tablet: { x: 0, y: 11.9 }, mobile: { x: 0, y: 42.3 } }, size: { desktop: { w: 2.8 }, laptop: { w: 3.3 }, tablet: { w: 4.6 }, mobile: { w: 9 } }, style: { backgroundColor: WARM }, animation: { in: { effect: 'maskLeft', delay: 380, duration: 1200, easing: 'expoOut' } } },
		{ type: 'text', text: b.eyebrow, label: __('Eyebrow', 'merck-del-moro-scene-slider'), position: { desktop: { x: 4.2, y: 24 }, laptop: { x: 4.8, y: 24 }, tablet: { x: 6.6, y: 10 }, mobile: { x: 12, y: 41 } }, size: { desktop: { w: 44 }, tablet: { w: 60 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 13, tablet: 11 }, letterSpacing: 4, fontWeight: '600', textTransform: 'uppercase', color: WARM }, animation: { in: { effect: 'slideUp', delay: 150, duration: 1050, easing: 'expoOut' } } },
		{ type: 'heading', text: b.title, level: index === 0 ? 1 : 2, label: __('Headline', 'merck-del-moro-scene-slider'), position: { desktop: { x: 0, y: 30 }, tablet: { x: 0, y: 15 }, mobile: { x: 0, y: 45 } }, size: { desktop: { w: 56 }, tablet: { w: 58 }, mobile: { w: 100 } }, style: { fontSize: { desktop: 68, laptop: 58, tablet: 38, mobile: 36 }, fontWeight: '700', lineHeight: 1.05, color: '#ffffff', fontFamily: 'display' }, highlight: { style: 'sweep', color: ACCENT }, animation: { in: { effect: 'maskUp', delay: 330, duration: 1350, easing: 'expoOut' } } },
		{ type: 'text', text: b.text, label: __('Text', 'merck-del-moro-scene-slider'), position: { desktop: { x: 0, y: 56 }, tablet: { x: 0, y: 41 }, mobile: { x: 0, y: 60 } }, size: { desktop: { w: 46 }, tablet: { w: 56 }, mobile: { w: 100 } }, style: { fontSize: { desktop: 18, tablet: 14, mobile: 15 }, lineHeight: 1.75, color: '#cfcde0' }, animation: { in: { effect: 'slideUp', delay: 600, duration: 1200, easing: 'expoOut' } } },
		{ type: 'button', text: b.primary[0], label: __('Primary button', 'merck-del-moro-scene-slider'), action: { kind: 'link', href: b.primary[1] }, position: { desktop: { x: 0, y: 72 }, tablet: { x: 0, y: 58.5 }, mobile: { x: 0, y: 75 } }, style: { fontSize: { desktop: 15, tablet: 13, mobile: 14 }, backgroundColor: ACCENT, color: '#ffffff', paddingX: 28, paddingY: 14, borderRadius: 999, fontWeight: '600' }, animation: { in: { effect: 'slideUp', delay: 830, duration: 1050, easing: 'expoOut' } } },
		{ type: 'button', text: b.secondary[0], label: __('Secondary button', 'merck-del-moro-scene-slider'), action: { kind: 'link', href: b.secondary[1] }, position: { desktop: { x: afterButton(b.primary[0], FRAME.width), y: 72 }, laptop: { x: afterButton(b.primary[0], 1025 - 2 * FRAME.padding.desktop), y: 72 }, tablet: { x: 0, y: 73 }, mobile: { x: 0, y: 84 } }, style: { fontSize: { desktop: 15, tablet: 13, mobile: 14 }, backgroundColor: 'transparent', borderColor: '#ffffff', borderWidth: 1, color: '#ffffff', paddingX: 28, paddingY: 14, borderRadius: 999, fontWeight: '600' }, animation: { in: { effect: 'slideUp', delay: 980, duration: 1050, easing: 'expoOut' } } },
		{ type: 'text', text: `${String(index + 1).padStart(2, '0')}  /  ${String(total).padStart(2, '0')}`, label: __('Counter', 'merck-del-moro-scene-slider'), position: { desktop: { x: 85, y: 90 }, tablet: { x: 85, y: 80 } }, size: { desktop: { w: 15 } }, visibility: { desktop: true, laptop: true, tablet: true, mobile: false }, style: { fontSize: { desktop: 12 }, letterSpacing: 3, color: '#bdb8e0', textAlign: { desktop: 'right' } }, animation: { in: { effect: 'fade', delay: 1200, duration: 1200 } } },
	],
});

const BANNERS = (): Banner[] => [
	{ eyebrow: __('Introducing Scene Slider', 'merck-del-moro-scene-slider'), title: __('Make every page\nfeel *alive.*', 'merck-del-moro-scene-slider'), text: __('Layered scenes, cinematic motion and pixel-perfect\nlayouts on every screen size.', 'merck-del-moro-scene-slider'), primary: [__('Get started', 'merck-del-moro-scene-slider'), '/'], secondary: [__('See the features', 'merck-del-moro-scene-slider'), '#features'] },
	{ eyebrow: __('Built for speed', 'merck-del-moro-scene-slider'), title: __('Lightweight by\n*design.*', 'merck-del-moro-scene-slider'), text: __('No frameworks on your site, no layout shift.\nJust smooth, accessible motion.', 'merck-del-moro-scene-slider'), primary: [__('Learn more', 'merck-del-moro-scene-slider'), '/'], secondary: [__('Contact us', 'merck-del-moro-scene-slider'), '/contact'] },
	{ eyebrow: __('Works everywhere', 'merck-del-moro-scene-slider'), title: __('Blocks, shortcodes\nand *Elementor.*', 'merck-del-moro-scene-slider'), text: __('Place the same slider anywhere. Publish once,\nevery page updates.', 'merck-del-moro-scene-slider'), primary: [__('Start building', 'merck-del-moro-scene-slider'), '/'], secondary: [__('Read the guide', 'merck-del-moro-scene-slider'), '/'] },
];

export const TEMPLATES = (): SliderTemplate[] => [
	{ id: 'showcase', name: __('Showcase banners', 'merck-del-moro-scene-slider'), description: __('Three cinematic banners aligned to your content width: aurora backdrop, sweeping headlines, two buttons and a floating orb.', 'merck-del-moro-scene-slider'), build: (assets) => {
		const banners = BANNERS();
		return {
			version: 1,
			settings: { kind: 'slider', layout: 'fullWidth', height: { desktop: 680, laptop: 620, tablet: 360, mobile: 740 }, autoplay: true, delay: 8000, pauseOnHover: true, loop: true, transition: 'fade', transitionSpeed: 1000, arrows: false, bullets: 'lines', swipe: true, keyboard: true, backgroundColor: '#0b0b16', accentColor: ACCENT, contentWidth: FRAME.width, contentPadding: FRAME.padding },
			slides: banners.map((b, index) => banner(b, index, banners.length, assets)),
		};
	} },
	{ id: 'hero-scene', name: __('Hero scene', 'merck-del-moro-scene-slider'), description: __('One animated scene: headline, text, button and a floating object.', 'merck-del-moro-scene-slider'), build: (assets) => ({
		version: 1, settings: { kind: 'hero', layout: 'fullWidth', height: { desktop: 620, tablet: 540, mobile: 600 }, accentColor: ACCENT },
		slides: [slide({ background: { kind: 'image', image: `${assets}aurora.svg`, imageAlt: '', kenBurns: 'zoomIn', overlayColor: '#000000', overlayOpacity: 0.2 }, layers: [
			...heroText(__('New season', 'merck-del-moro-scene-slider'), __('Stand out from the *crowd.*', 'merck-del-moro-scene-slider'), __('A bold first impression for the people who matter most.', 'merck-del-moro-scene-slider'), __('Explore now', 'merck-del-moro-scene-slider')),
			{ type: 'image', src: `${assets}orb.svg`, alt: '', label: __('Orb', 'merck-del-moro-scene-slider'), position: { desktop: { x: 62, y: 12 }, tablet: { x: 58, y: 18 }, mobile: { x: 50, y: 4 } }, size: { desktop: { w: 30, h: 76 }, mobile: { w: 44, h: 30 } }, visibility: { desktop: true, laptop: true, tablet: true, mobile: false }, style: { objectFit: 'contain' }, animation: { in: { effect: 'slideLeft', delay: 400, duration: 1200, easing: 'expoOut' }, loop: { effect: 'float', duration: 4000 } } },
		] })],
	}) },
	{ id: 'fullscreen-slider', name: __('Full-screen slider', 'merck-del-moro-scene-slider'), description: __('Three full-screen slides with Ken Burns backgrounds, bullets and a progress bar.', 'merck-del-moro-scene-slider'), build: (assets) => ({
		version: 1, settings: { kind: 'slider', layout: 'fullScreen', transition: 'parallax', transitionSpeed: 1000, delay: 7000, bullets: 'lines', progressBar: true, arrowStyle: 'minimal', accentColor: ACCENT },
		slides: [
			slide({ background: { kind: 'image', image: `${assets}dusk.svg`, kenBurns: 'zoomIn', overlayColor: '#000000', overlayOpacity: 0.3 }, layers: heroText(__('Chapter one', 'merck-del-moro-scene-slider'), __('Made for the *bold.*', 'merck-del-moro-scene-slider'), __('Big ideas deserve a big stage. Tell your story one screen at a time.', 'merck-del-moro-scene-slider'), __('Discover more', 'merck-del-moro-scene-slider')) }),
			slide({ background: { kind: 'gradient', gradient: { from: '#0d0c1d', to: '#3a2a7a', angle: 120 } }, layers: [
				...heroText(__('Fast and free', 'merck-del-moro-scene-slider'), __('Free delivery *worldwide.*', 'merck-del-moro-scene-slider'), __('On every order over $50. Tracked from our door to yours.', 'merck-del-moro-scene-slider'), __('Start shopping', 'merck-del-moro-scene-slider')),
				{ type: 'icon', icon: 'truck', label: __('Delivery', 'merck-del-moro-scene-slider'), position: { desktop: { x: 70, y: 34 }, mobile: { x: 70, y: 6 } }, style: { fontSize: { desktop: 160, mobile: 64 }, color: WARM, opacity: 0.85 }, animation: { in: { effect: 'slideLeft', delay: 300, duration: 1000, easing: 'expoOut' }, steps: [{ at: 2200, duration: 900, x: 12, easing: 'easeInOut' }, { at: 3300, duration: 900, x: 0, easing: 'easeInOut' }] } },
			] }),
			slide({ background: { kind: 'image', image: `${assets}aurora.svg`, position: 'top', kenBurns: 'panLeft', overlayColor: '#0b0612', overlayOpacity: 0.35 }, layers: heroText(__('Made to share', 'merck-del-moro-scene-slider'), __('Gift it. *Love it.*', 'merck-del-moro-scene-slider'), __('Gift-ready packaging on request, with a handwritten note.', 'merck-del-moro-scene-slider'), __('Find a gift', 'merck-del-moro-scene-slider')) }),
		],
	}) },
	{ id: 'split-promo', name: __('Split promo', 'merck-del-moro-scene-slider'), description: __('Visual on one side, the offer on the other. Stacks on phones.', 'merck-del-moro-scene-slider'), build: (assets) => ({
		version: 1, settings: { kind: 'slider', layout: 'boxed', maxWidth: 1240, borderRadius: 18, height: { desktop: 520, tablet: 520, mobile: 640 }, transition: 'fade', bullets: 'dots', backgroundColor: '#0f0e1a', accentColor: ACCENT, shadow: 'lg' },
		slides: [slide({ background: { kind: 'gradient', gradient: { from: '#100f1c', to: '#2b2160', angle: 90 } }, layers: [
			{ type: 'shape', shape: 'circle', label: __('Glow', 'merck-del-moro-scene-slider'), position: { desktop: { x: 56, y: 10 }, mobile: { x: 18, y: 2 } }, size: { desktop: { w: 38, h: 80 }, mobile: { w: 64, h: 36 } }, style: { backgroundColor: ACCENT, opacity: 0.25, blur: 30 }, animation: { in: { effect: 'zoomIn', duration: 1400 }, loop: { effect: 'pulse', duration: 5000 } } },
			{ type: 'image', src: `${assets}orb.svg`, alt: '', label: __('Orb', 'merck-del-moro-scene-slider'), position: { desktop: { x: 60, y: 10 }, mobile: { x: 25, y: 3 } }, size: { desktop: { w: 30, h: 80 }, mobile: { w: 50, h: 40 } }, style: { objectFit: 'contain' }, animation: { in: { effect: 'slideUp', delay: 200, duration: 1100, easing: 'expoOut' }, loop: { effect: 'float', duration: 4200 } } },
			{ type: 'text', text: __('LIMITED OFFER', 'merck-del-moro-scene-slider'), label: __('Eyebrow', 'merck-del-moro-scene-slider'), position: { desktop: { x: 7, y: 24 }, mobile: { x: 6, y: 48 } }, style: { fontSize: { desktop: 13 }, letterSpacing: 4, fontWeight: '700', color: WARM }, animation: { in: { effect: 'fade', delay: 300 } } },
			{ type: 'heading', text: __('*20% off* your\nfirst order', 'merck-del-moro-scene-slider'), level: 2, label: __('Headline', 'merck-del-moro-scene-slider'), position: { desktop: { x: 7, y: 31 }, mobile: { x: 6, y: 53 } }, size: { desktop: { w: 46 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 54, tablet: 44, mobile: 34 }, fontWeight: '800', lineHeight: 1.05, color: '#ffffff' }, highlight: { style: 'box', color: WARM }, animation: { in: { effect: 'slideUp', delay: 450, duration: 900, easing: 'expoOut' } } },
			{ type: 'text', text: __('Use code WELCOME20 at checkout. Ends Sunday.', 'merck-del-moro-scene-slider'), label: __('Text', 'merck-del-moro-scene-slider'), position: { desktop: { x: 7, y: 60 }, mobile: { x: 6, y: 77 } }, size: { desktop: { w: 40 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 17, mobile: 15 }, color: '#d4d4dc' }, animation: { in: { effect: 'fade', delay: 800 } } },
			{ type: 'button', text: __('Claim the offer', 'merck-del-moro-scene-slider'), label: __('Button', 'merck-del-moro-scene-slider'), action: { kind: 'link', href: '/' }, position: { desktop: { x: 7, y: 72 }, mobile: { x: 6, y: 86 } }, style: { fontSize: { desktop: 15 }, backgroundColor: ACCENT, color: '#ffffff', paddingX: 28, paddingY: 14, borderRadius: 8, fontWeight: '700' }, animation: { in: { effect: 'zoomIn', delay: 1050, duration: 600, easing: 'backOut' } } },
		] })],
	}) },
	{ id: 'card-carousel', name: __('Card carousel', 'merck-del-moro-scene-slider'), description: __('Several cards side by side that swipe: features, collections, reasons to buy.', 'merck-del-moro-scene-slider'), build: () => {
		const card = (icon: string, title: string, text: string, from: string) => ({ background: { kind: 'gradient' as const, gradient: { from, to: '#0f0e18', angle: 160 } }, layers: [
			{ type: 'icon' as const, icon, label: title, position: { desktop: { x: 10, y: 12 } }, style: { fontSize: { desktop: 40 }, color: WARM }, animation: { in: { effect: 'zoomIn' as const, duration: 600, easing: 'backOut' as const } } },
			{ type: 'heading' as const, text: title, level: 3, position: { desktop: { x: 10, y: 46 } }, size: { desktop: { w: 80 } }, style: { fontSize: { desktop: 26, mobile: 24 }, fontWeight: '700' as const, color: '#ffffff' }, animation: { in: { effect: 'slideUp' as const, delay: 150, duration: 700 } } },
			{ type: 'text' as const, text, position: { desktop: { x: 10, y: 64 } }, size: { desktop: { w: 80 } }, style: { fontSize: { desktop: 15 }, lineHeight: 1.5, color: '#cfcfdc' }, animation: { in: { effect: 'fade' as const, delay: 300, duration: 700 } } },
		] });
		return { version: 1, settings: { kind: 'carousel', layout: 'boxed', maxWidth: 1240, height: { desktop: 340, mobile: 320 }, itemsPerView: { desktop: 3, tablet: 2, mobile: 1 }, gap: { desktop: 24, mobile: 14 }, borderRadius: 16, autoplay: true, delay: 4000, transitionSpeed: 600, bullets: 'dots', backgroundColor: 'transparent', accentColor: ACCENT }, slides: [
			slide(card('rocket', __('Launch faster', 'merck-del-moro-scene-slider'), __('Start from a template and publish in minutes.', 'merck-del-moro-scene-slider'), '#2a2155')),
			slide(card('shield', __('Secure by design', 'merck-del-moro-scene-slider'), __('Every slider is checked before it is saved.', 'merck-del-moro-scene-slider'), '#16263a')),
			slide(card('zap', __('Lightning quick', 'merck-del-moro-scene-slider'), __('A tiny player and no layout shift.', 'merck-del-moro-scene-slider'), '#3a1f3f')),
			slide(card('globe', __('Translation ready', 'merck-del-moro-scene-slider'), __('Every label of the player can be translated.', 'merck-del-moro-scene-slider'), '#1c2a30')),
			slide(card('award', __('Accessible', 'merck-del-moro-scene-slider'), __('Keyboard, screen readers and reduced motion.', 'merck-del-moro-scene-slider'), '#33280f')),
		] };
	} },
	{ id: 'quote-slider', name: __('Testimonial slider', 'merck-del-moro-scene-slider'), description: __('Customer quotes that fade one after another.', 'merck-del-moro-scene-slider'), build: () => {
		const quote = (text: string, who: string) => ({ background: { kind: 'color' as const, color: '#121220' }, layers: [
			{ type: 'icon' as const, icon: 'quote', label: __('Quote mark', 'merck-del-moro-scene-slider'), position: { desktop: { x: 47, y: 12 }, mobile: { x: 43, y: 10 } }, style: { fontSize: { desktop: 40 }, color: ACCENT }, animation: { in: { effect: 'zoomIn' as const, duration: 600, easing: 'backOut' as const } } },
			{ type: 'heading' as const, text: `“${text}”`, level: 3, position: { desktop: { x: 15, y: 32 }, mobile: { x: 6, y: 28 } }, size: { desktop: { w: 70 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 32, mobile: 22 }, fontWeight: '500' as const, lineHeight: 1.35, color: '#ffffff', fontFamily: 'serif' as const, italic: true, textAlign: { desktop: 'center' as const } }, animation: { in: { effect: 'blurIn' as const, delay: 200, duration: 1000 } } },
			{ type: 'text' as const, text: who, position: { desktop: { x: 15, y: 76 }, mobile: { x: 6, y: 80 } }, size: { desktop: { w: 70 }, mobile: { w: 88 } }, style: { fontSize: { desktop: 14 }, letterSpacing: 3, color: WARM, textTransform: 'uppercase' as const, textAlign: { desktop: 'center' as const } }, animation: { in: { effect: 'fade' as const, delay: 900 } } },
		] });
		return { version: 1, settings: { kind: 'slider', layout: 'boxed', maxWidth: 1000, borderRadius: 16, height: { desktop: 380, mobile: 420 }, transition: 'fade', delay: 6500, arrows: false, bullets: 'dots', accentColor: ACCENT }, slides: [
			slide(quote(__('Exactly what we needed. Our home page finally feels premium.', 'merck-del-moro-scene-slider'), __('Maria S. · Designer', 'merck-del-moro-scene-slider'))),
			slide(quote(__('Set up in minutes and it looks perfect on phones.', 'merck-del-moro-scene-slider'), __('Paolo R. · Shop owner', 'merck-del-moro-scene-slider'))),
			slide(quote(__('The animations are smooth and the page stays fast.', 'merck-del-moro-scene-slider'), __('Jen D. · Developer', 'merck-del-moro-scene-slider'))),
		] };
	} },
	{ id: 'announcement', name: __('Announcement strip', 'merck-del-moro-scene-slider'), description: __('A slim rotating strip for short news and offers.', 'merck-del-moro-scene-slider'), build: () => {
		const line = (text: string, href: string) => ({ background: { kind: 'color' as const, color: '#111018' }, link: href, layers: [
			{ type: 'text' as const, text, position: { desktop: { x: 0, y: 28 }, mobile: { x: 0, y: 22 } }, size: { desktop: { w: 100 } }, style: { fontSize: { desktop: 14, mobile: 12 }, letterSpacing: 1, color: '#ffffff', textAlign: { desktop: 'center' as const } }, highlight: { style: 'color' as const, color: WARM }, animation: { in: { effect: 'slideUp' as const, duration: 500 }, out: { effect: 'slideUp' as const, duration: 300 } } },
		] });
		return { version: 1, settings: { kind: 'slider', layout: 'fullWidth', height: { desktop: 44, mobile: 44 }, transition: 'fade', transitionSpeed: 400, delay: 4000, arrows: false, bullets: 'none', swipe: true, accentColor: ACCENT }, slides: [
			slide(line(__('*Free delivery* on orders over $50', 'merck-del-moro-scene-slider'), '/')),
			slide(line(__('New: the *winter collection* is here', 'merck-del-moro-scene-slider'), '/')),
			slide(line(__('Easy returns within *30 days*', 'merck-del-moro-scene-slider'), '/')),
		] };
	} },
	{ id: 'scroll-story', name: __('Scroll story', 'merck-del-moro-scene-slider'), description: __('Pinned while visitors scroll: each screen of scrolling shows the next slide.', 'merck-del-moro-scene-slider'), build: (assets) => ({
		version: 1, settings: { kind: 'slider', layout: 'fullScreen', scrollEffect: 'pin', transition: 'fade', transitionSpeed: 700, autoplay: false, arrows: false, bullets: 'lines', accentColor: ACCENT },
		slides: [
			slide({ background: { kind: 'image', image: `${assets}dusk.svg`, overlayColor: '#000000', overlayOpacity: 0.35 }, layers: heroText(__('Chapter one', 'merck-del-moro-scene-slider'), __('Where it *began.*', 'merck-del-moro-scene-slider'), __('Keep scrolling to follow the story.', 'merck-del-moro-scene-slider'), __('Skip ahead', 'merck-del-moro-scene-slider')) }),
			slide({ background: { kind: 'gradient', gradient: { from: '#0d0c1d', to: '#2b2160', angle: 160 } }, layers: heroText(__('Chapter two', 'merck-del-moro-scene-slider'), __('What we *built.*', 'merck-del-moro-scene-slider'), __('Every detail, crafted with care.', 'merck-del-moro-scene-slider'), __('See the work', 'merck-del-moro-scene-slider')) }),
			slide({ background: { kind: 'image', image: `${assets}aurora.svg`, position: 'bottom', overlayColor: '#0b0612', overlayOpacity: 0.4 }, layers: heroText(__('Chapter three', 'merck-del-moro-scene-slider'), __('Where we\'re *going.*', 'merck-del-moro-scene-slider'), __('Join us for what comes next.', 'merck-del-moro-scene-slider'), __('Get in touch', 'merck-del-moro-scene-slider')) }),
		],
	}) },
	{ id: 'blank', name: __('Blank slider', 'merck-del-moro-scene-slider'), description: __('One empty slide to build from scratch.', 'merck-del-moro-scene-slider'), build: () => emptySlider() },
];
