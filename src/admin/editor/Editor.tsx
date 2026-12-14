// Scene Slider › Sliders › Edit: the visual slider editor over the whole admin screen.
//
//   left    slides (add, duplicate, hide, drag to reorder) and the slide's layers (search, show or
//           hide on this screen size, lock, duplicate, drag to change the stacking order, groups:
//           Ctrl-click several layers and group them, drag a layer onto a group to put it inside)
//   centre  the stage at the chosen screen size (desktop, laptop, tablet, phone): drag layers,
//           resize them from the corner handle, snap to a grid and to the stage's centre and edges
//   bottom  the timeline (drag bars to change when layers enter)
//   right   the inspector: layer, slide and slider settings
//
// Changes autosave as a draft about 1.5 s after the last edit, version-checked: when someone else
// saved in the meantime, you choose whose version to keep. Visitors see the slider once it is
// published.
import { createPortal, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from '@wordpress/element';
import type { CSSProperties, DragEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	ArrowLeft, Check, ChevronDown, ChevronRight, ChevronUp, CircleAlert, Copy, Eye, EyeOff, Grid3x3, Group as GroupIcon, Heading, Image as ImageIcon, Keyboard, Laptop, Loader2, Lock, Monitor, MousePointerClick,
	Pilcrow, Play, Plus, RectangleHorizontal, RectangleVertical, Redo2, RotateCcw, Search, Shapes, Smartphone, Sparkles, Square, Tablet, Trash2, Undo2, Ungroup, Unlock,
} from 'lucide-react';
import { cssColor } from '../../shared/css';
import { MDSceneSlider, safeMedia, type RenderOptions } from '../../shared/render';
import { createLayer, createSlide } from '../../shared/templates';
import { LIMITS, byDevice, deviceForWidth, groupChildren, topLayers, type Breakpoint, type Layer, type LayerPosition, type LayerType, type Slide, type SliderDocument } from '../../shared/types';
import { api, env, type ApiError } from '../api';
import { confirmDialog, notify } from '../ui';
import { cloneLayer, cloneSlide, mapLayer, mapSlide, moveItem, setIn, useHistory } from './editorState';
import { canMove, duplicateGroup, groupLayers, isGroup, moveAmongSiblings, parentOf, setLayerGroup, ungroupLayers, type Box } from './groups';
import { Inspector, type InspectorTab } from './Inspector';
import { Timeline } from './Timeline';
import { layerName } from './names';

type SaveState = { kind: 'saved' } | { kind: 'dirty' } | { kind: 'saving' } | { kind: 'error'; message: string };
type Loaded = { doc: SliderDocument; version: number; name: string; status: 'draft' | 'published'; shortcode: string };

/**
 * The screens the stage can show. Phones and tablets also turn sideways (`height` is the screen's
 * other side): a phone held sideways is 844px wide, so it gets the slider's tablet values, and a
 * tablet sideways gets the laptop values, as on a real device (the player measures its width).
 */
type Screen = { id: Breakpoint; label: string; width: number; height?: number; icon: typeof Monitor };
const DEVICES = (): Screen[] => [
	{ id: 'desktop', label: __('Desktop', 'merck-del-moro-scene-slider'), width: 1440, icon: Monitor },
	{ id: 'laptop', label: __('Laptop', 'merck-del-moro-scene-slider'), width: 1200, icon: Laptop },
	{ id: 'tablet', label: __('Tablet', 'merck-del-moro-scene-slider'), width: 820, height: 1180, icon: Tablet },
	{ id: 'mobile', label: __('Phone', 'merck-del-moro-scene-slider'), width: 390, height: 844, icon: Smartphone },
];
const SIZE_NAME = (): Record<Breakpoint, string> => ({ desktop: __('desktop', 'merck-del-moro-scene-slider'), laptop: __('laptop', 'merck-del-moro-scene-slider'), tablet: __('tablet', 'merck-del-moro-scene-slider'), mobile: __('phone', 'merck-del-moro-scene-slider') });
const LAYER_BUTTONS = (): { type: LayerType; label: string; icon: typeof Heading }[] => [
	{ type: 'heading', label: __('Heading', 'merck-del-moro-scene-slider'), icon: Heading }, { type: 'text', label: __('Text', 'merck-del-moro-scene-slider'), icon: Pilcrow }, { type: 'button', label: __('Button', 'merck-del-moro-scene-slider'), icon: MousePointerClick },
	{ type: 'image', label: __('Image', 'merck-del-moro-scene-slider'), icon: ImageIcon }, { type: 'shape', label: __('Shape', 'merck-del-moro-scene-slider'), icon: Shapes }, { type: 'icon', label: __('Icon', 'merck-del-moro-scene-slider'), icon: Sparkles },
];
const LAYER_ICON: Record<LayerType, typeof Heading> = { heading: Heading, text: Pilcrow, button: MousePointerClick, image: ImageIcon, shape: Square, icon: Sparkles, group: GroupIcon };
const GRID_STEPS = [0, 1, 2.5, 5];

function slideThumb(slide: Slide): CSSProperties {
	const bg = slide.background ?? {};
	const image = bg.kind === 'image' ? safeMedia(bg.image) : null;
	if (image) return { backgroundImage: `url("${image}")` };
	if (bg.kind === 'gradient' && bg.gradient) { const from = cssColor(bg.gradient.from); const to = cssColor(bg.gradient.to); if (from && to) return { background: `linear-gradient(${bg.gradient.angle ?? 135}deg, ${from}, ${to})` }; }
	if (bg.kind === 'none') return {};
	return { background: cssColor(bg.color) ?? '#1e1b2e' };
}

/**
 * A layer's box in % of `area` (the layer area, or a group's box), from layout offsets: they ignore
 * the animation transforms and the stage's zoom, so the box stays put while a layer plays.
 */
function boxIn(area: HTMLElement | null, node: HTMLElement | null | undefined): Box | null {
	if (!area || !node) return null;
	const w = area.clientWidth; const h = area.clientHeight;
	if (!w || !h) return null;
	let x = 0; let y = 0; let el: HTMLElement | null = node;
	while (el && el !== area) {
		x += el.offsetLeft; y += el.offsetTop;
		el = el.offsetParent as HTMLElement | null;
		if (el && el !== area && !area.contains(el)) return null;
	}
	if (el !== area) return null;
	const round = (value: number) => Math.round(value * 10) / 10;
	return { left: round((x / w) * 100), top: round((y / h) * 100), width: round((node.offsetWidth / w) * 100), height: round((node.offsetHeight / h) * 100) };
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
const sameBox = (a: Box | null, b: Box | null) => a === b || Boolean(a && b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);

// ---------------------------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------------------------

export function Editor({ sliderId, onExit }: { sliderId: number; onExit: () => void }) {
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [loadError, setLoadError] = useState('');
	useEffect(() => {
		let live = true;
		api.get(sliderId).then(({ slider }) => { if (live) setLoaded({ doc: slider.draft, version: slider.draftVersion, name: slider.name, status: slider.status, shortcode: slider.shortcode }); }, (err: Error) => { if (live) setLoadError(err.message); });
		return () => { live = false; };
	}, [sliderId]);
	if (loadError) return <div className="mdsc-admin mdsc-ed mdsc-ed-center"><div className="mdsc-ed-card">
		<CircleAlert size={28} aria-hidden="true" />
		<h2>{__('Could not open the slider', 'merck-del-moro-scene-slider')}</h2><p>{loadError}</p>
		<button type="button" className="mdsc-btn is-primary" onClick={onExit}><ArrowLeft size={15} aria-hidden="true" /> {__('Back to sliders', 'merck-del-moro-scene-slider')}</button>
	</div></div>;
	if (!loaded) return <div className="mdsc-admin mdsc-ed mdsc-ed-loading" aria-busy="true">
		<div className="mdsc-ed-top"><div className="mdsc-sk mdsc-sk-line" style={{ width: 220 }} /><div className="mdsc-sk mdsc-sk-line" style={{ width: 280 }} /><div className="mdsc-sk mdsc-sk-line" style={{ width: 160 }} /></div>
		<div className="mdsc-ed-body"><div className="mdsc-ed-left"><div className="mdsc-sk mdsc-sk-block" /></div><div className="mdsc-ed-main"><div className="mdsc-sk mdsc-sk-stage"><Loader2 size={26} className="mdsc-spin" aria-hidden="true" /></div></div><div className="mdsc-ed-inspector"><div className="mdsc-sk mdsc-sk-block" /></div></div>
		<span className="screen-reader-text">{__('Loading the slider…', 'merck-del-moro-scene-slider')}</span>
	</div>;
	return <Workspace sliderId={sliderId} initial={loaded} onExit={onExit} />;
}

// ---------------------------------------------------------------------------------------------
// The stage: the real player, drawn by the shared renderer
// ---------------------------------------------------------------------------------------------

/**
 * The player on the editor canvas. A change to the selected slide's look is patched in (so dragging
 * a layer or a colour stays smooth); anything else rebuilds it. `onArea` gets the selected slide's
 * layer area, where the editor draws its overlay (grid, guides, resize handle).
 */
function Stage({ doc, slideId, playing, replay, layerAttrs, preview, label, onArea }: { doc: SliderDocument; slideId: string; playing: boolean; replay: number; layerAttrs: NonNullable<RenderOptions['layerAttrs']>; preview: boolean; label: string; onArea: (area: HTMLElement | null) => void }) {
	const host = useRef<HTMLDivElement>(null);
	const slider = useRef<MDSceneSlider | null>(null);
	const view = useRef<unknown[]>([]);
	useLayoutEffect(() => {
		const el = host.current;
		if (!el) return;
		const nextView = [slideId, playing, replay, preview, label];
		const sameView = nextView.every((value, i) => value === view.current[i]);
		view.current = nextView;
		try {
			if (!sameView || preview || !slider.current?.patch(doc, layerAttrs)) {
				slider.current?.destroy();
				slider.current = null;
				slider.current = new MDSceneSlider(el, doc, preview ? { label, labels: env.labels } : { editing: true, selectedSlideId: slideId, playing, layerAttrs, label, labels: env.labels });
			}
		} catch (err) {
			// eslint-disable-next-line no-console
			console.error('Scene Slider: could not draw the slider', err);
		}
		onArea(preview ? null : el.querySelector<HTMLElement>(`[data-mdsc-area="${CSS.escape(slideId)}"]`));
	}, [doc, slideId, playing, replay, layerAttrs, preview, label, onArea]);
	useLayoutEffect(() => () => { slider.current?.destroy(); slider.current = null; }, []);
	return <div ref={host} className="mdsc-ed-host" />;
}

// ---------------------------------------------------------------------------------------------
// The workspace
// ---------------------------------------------------------------------------------------------

function Workspace({ sliderId, initial, onExit }: { sliderId: number; initial: Loaded; onExit: () => void }) {
	const history = useHistory(initial.doc);
	const { doc, change, undo, redo, reset } = history;
	const devices = useMemo(DEVICES, []);
	const sizeName = useMemo(SIZE_NAME, []);
	const layerButtons = useMemo(LAYER_BUTTONS, []);
	const [name, setName] = useState(initial.name);
	const [status, setStatus] = useState(initial.status);
	// The screen shown, and whether a phone or tablet is held sideways. `device` is the screen size
	// the stage really uses at that width: every edit is written for it, so what you change is what
	// you see.
	const [screenId, setScreenId] = useState<Breakpoint>('desktop');
	const [landscape, setLandscape] = useState(false);
	const screen = devices.find((item) => item.id === screenId)!;
	const turned = landscape && screen.height !== undefined;
	const deviceWidth = turned ? screen.height! : screen.width;
	const screenHeight = turned ? screen.width : screen.height;
	const device: Breakpoint = deviceForWidth(deviceWidth);
	const [slideId, setSlideId] = useState(initial.doc.slides[0]?.id ?? '');
	const [layerId, setLayerId] = useState<string | null>(null);
	// Layers Ctrl- or Shift-clicked together (for grouping); the last one picked is `layerId`.
	const [picked, setPicked] = useState<string[]>([]);
	const [collapsed, setCollapsed] = useState<string[]>([]);
	const [tab, setTab] = useState<InspectorTab>('slide');
	const [grid, setGrid] = useState(1);
	const [playing, setPlaying] = useState(false);
	const [replay, setReplay] = useState(0);
	const [preview, setPreview] = useState(false);
	const [layerQuery, setLayerQuery] = useState('');
	const [showKeys, setShowKeys] = useState(false);

	const slideIndex = Math.max(0, doc.slides.findIndex((slide) => slide.id === slideId));
	const slide = doc.slides[slideIndex];
	const layer = slide?.layers.find((item) => item.id === layerId) ?? null;
	useEffect(() => { if (!doc.slides.some((item) => item.id === slideId) && doc.slides[0]) setSlideId(doc.slides[0].id); }, [doc.slides, slideId]);
	useEffect(() => { if (layerId && !slide?.layers.some((item) => item.id === layerId)) setLayerId(null); }, [slide, layerId]);
	useEffect(() => { setPicked((current) => { const next = current.filter((id) => slide?.layers.some((item) => item.id === id)); return next.length === current.length ? current : next; }); }, [slide]);

	const selectLayer = useCallback((id: string | null) => { setLayerId(id); setPicked([]); if (id) setTab('layer'); }, []);
	/** Ctrl- or Shift-click: adds the layer to the picked ones, or takes it out. */
	const pickLayer = (id: string) => {
		const current = picked.length ? picked : layerId ? [layerId] : [];
		const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
		setPicked(next.length > 1 ? next : []);
		setLayerId(next[next.length - 1] ?? null);
		setTab(next.length ? 'layer' : 'slide');
	};
	const layerLimit = () => notify(sprintf(__('A slide holds up to %d layers.', 'merck-del-moro-scene-slider'), LIMITS.layersPerSlide), 'error');

	// ---- Saving (autosave, version-checked) ----
	const version = useRef(initial.version);
	const savedDoc = useRef(initial.doc);
	const latest = useRef(doc);
	latest.current = doc;
	const inFlight = useRef<Promise<boolean> | null>(null);
	const [save, setSave] = useState<SaveState>({ kind: 'saved' });

	const saveNow = useCallback(async (force = false): Promise<boolean> => {
		if (inFlight.current) await inFlight.current;
		const target = latest.current;
		if (target === savedDoc.current && !force) return true;
		setSave({ kind: 'saving' });
		const run = (async (): Promise<boolean> => {
			try {
				const result = await api.saveDraft(sliderId, target, version.current, force || undefined);
				version.current = result.draftVersion;
				savedDoc.current = target;
				setSave(latest.current === target ? { kind: 'saved' } : { kind: 'dirty' });
				return true;
			} catch (err) {
				const error = err as ApiError;
				if (error.status === 409 && error.data?.document) {
					version.current = error.data.draftVersion ?? version.current;
					const keepMine = await confirmDialog({
						title: __('Someone else saved this slider', 'merck-del-moro-scene-slider'),
						message: <p>{__('Another person saved changes while you were editing. Keep your version (theirs is replaced), or load theirs (your changes since the last save are lost).', 'merck-del-moro-scene-slider')}</p>,
						confirmLabel: __('Keep my version', 'merck-del-moro-scene-slider'),
						cancelLabel: __('Load their version', 'merck-del-moro-scene-slider'),
					});
					if (keepMine) { inFlight.current = null; return saveNow(true); }
					const theirs = error.data.document;
					savedDoc.current = theirs;
					reset(theirs);
					setSave({ kind: 'saved' });
					return false;
				}
				setSave({ kind: 'error', message: error.message });
				return false;
			}
		})();
		inFlight.current = run;
		const ok = await run;
		if (inFlight.current === run) inFlight.current = null;
		return ok;
	}, [sliderId, reset]);

	useEffect(() => {
		if (doc === savedDoc.current) return;
		setSave((current) => (current.kind === 'saving' || current.kind === 'dirty' ? current : { kind: 'dirty' }));
		const timer = window.setTimeout(() => void saveNow(), 1500);
		return () => window.clearTimeout(timer);
	}, [doc, saveNow]);
	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => { if (latest.current !== savedDoc.current) { event.preventDefault(); event.returnValue = ''; } };
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	}, []);

	const exit = async () => {
		if (latest.current !== savedDoc.current && !(await saveNow())) {
			const leave = await confirmDialog({ title: __('Leave without saving?', 'merck-del-moro-scene-slider'), message: <p>{__('Your latest changes could not be saved.', 'merck-del-moro-scene-slider')}</p>, confirmLabel: __('Leave', 'merck-del-moro-scene-slider'), danger: true });
			if (!leave) return;
			savedDoc.current = latest.current;
		}
		onExit();
	};

	const [publishing, setPublishing] = useState(false);
	const publish = async () => {
		setPublishing(true);
		try {
			if (!(await saveNow())) return;
			const { slider } = await api.publish(sliderId);
			setStatus(slider.status);
			notify(__('Published: pages using this slider show the new version.', 'merck-del-moro-scene-slider'), 'success');
		} catch (err) {
			setSave({ kind: 'error', message: (err as Error).message });
			notify((err as Error).message, 'error');
		} finally {
			setPublishing(false);
		}
	};
	const unpublish = async () => {
		const ok = await confirmDialog({ title: __('Take this slider offline?', 'merck-del-moro-scene-slider'), message: <p>{__('Pages using it show nothing in its place until it is published again.', 'merck-del-moro-scene-slider')}</p>, confirmLabel: __('Unpublish', 'merck-del-moro-scene-slider') });
		if (!ok) return;
		try { const { slider } = await api.unpublish(sliderId); setStatus(slider.status); notify(__('Taken offline.', 'merck-del-moro-scene-slider')); } catch (err) { notify((err as Error).message, 'error'); }
	};
	const rename = async (next: string) => {
		const clean = next.replace(/[<>]/g, '').trim().slice(0, 120);
		if (!clean || clean === name) return;
		try { await api.rename(sliderId, clean); setName(clean); } catch (err) { notify((err as Error).message, 'error'); }
	};
	const [copied, setCopied] = useState(false);
	const copyShortcode = () => { void navigator.clipboard?.writeText(initial.shortcode).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); };

	// ---- Document operations ----
	const addLayer = (type: LayerType) => {
		if (!slide || slide.layers.length >= LIMITS.layersPerSlide) { layerLimit(); return; }
		const created = createLayer(type, env.assetsUrl);
		change((current) => mapSlide(current, slide.id, (item) => ({ ...item, layers: [...item.layers, created] })));
		selectLayer(created.id);
	};
	const duplicateLayer = (id: string) => {
		if (!slide) return;
		const source = slide.layers.find((item) => item.id === id);
		if (!source) return;
		const adds = isGroup(source) ? 1 + groupChildren(slide, id).length : 1;
		if (slide.layers.length + adds > LIMITS.layersPerSlide) { layerLimit(); return; }
		if (isGroup(source)) {
			const made = duplicateGroup(slide, id);
			if (made) { change((current) => mapSlide(current, slide.id, () => made.slide)); selectLayer(made.groupId); }
			return;
		}
		const copy = cloneLayer(source);
		const nudged = { ...copy, position: Object.fromEntries(Object.entries(copy.position).map(([bp, p]) => [bp, p && { ...p, x: Math.min(150, p.x + 2), y: Math.min(150, p.y + 2) }])) } as Layer;
		change((current) => mapSlide(current, slide.id, (item) => { const at = item.layers.findIndex((l) => l.id === id); const layers = [...item.layers]; layers.splice(at + 1, 0, nudged); return { ...item, layers }; }));
		selectLayer(nudged.id);
	};
	// Deleting a group deletes its layers too (Ungroup keeps them).
	const deleteLayer = async (id: string) => {
		const target = slide?.layers.find((item) => item.id === id);
		const kids = slide && isGroup(target) ? groupChildren(slide, id).length : 0;
		if (kids) {
			const ok = await confirmDialog({ title: __('Delete this group?', 'merck-del-moro-scene-slider'), message: <p>{sprintf(_n('Its %d layer is deleted too. Ungroup keeps the layers.', 'Its %d layers are deleted too. Ungroup keeps the layers.', kids, 'merck-del-moro-scene-slider'), kids)}</p>, confirmLabel: __('Delete', 'merck-del-moro-scene-slider'), danger: true });
			if (!ok) return;
		}
		change((current) => ({ ...current, slides: current.slides.map((item) => ({ ...item, layers: item.layers.filter((l) => l.id !== id && l.group !== id) })) }));
		if (layerId === id) setLayerId(null);
	};
	const setLayerPath = (id: string, path: (string | number)[], value: unknown, key?: string) => change((current) => mapLayer(current, id, (item) => setIn(item, path, value)), key ?? `${id}:${path.join('.')}`);
	const editSlide = (fn: (item: Slide) => Slide) => slide && change((current) => mapSlide(current, slide.id, fn));
	const moveLayer = (id: string, dir: 1 | -1) => editSlide((item) => moveAmongSiblings(item, id, dir));

	// ---- Stage elements ----
	const canvas = useRef<HTMLDivElement>(null);
	const [area, setArea] = useState<HTMLElement | null>(null);
	// The selected slide's layer area: the whole stage, or the centred content box (settings.contentWidth).
	// Positions, sizes, snapping and the selection box are all measured against it.
	const stageEl = () => canvas.current?.querySelector<HTMLElement>(`[data-mdsc-area="${CSS.escape(slide?.id ?? '')}"]`) ?? null;
	/** What a layer's position and size are measured in: its group's box, or the layer area. */
	const frameOf = (item: Layer | null | undefined) => { const stage = stageEl(); return item?.group ? stage?.querySelector<HTMLElement>(`[data-mdsc-group-area="${CSS.escape(item.group)}"]`) ?? stage : stage; };
	const layerNode = (id: string) => stageEl()?.querySelector<HTMLElement>(`[data-mdsc-layer="${CSS.escape(id)}"]`) ?? null;

	// ---- Groups ----
	/** Groups the picked layers (or the selected one) in a box around them as the stage shows them. */
	const groupSelection = () => {
		if (!slide) return;
		const ids = (picked.length ? picked : layerId ? [layerId] : []).filter((id) => { const item = slide.layers.find((l) => l.id === id); return item && !item.group && !isGroup(item); });
		if (!ids.length) { notify(__('Pick layers that are not in a group yet (Ctrl-click to pick several).', 'merck-del-moro-scene-slider')); return; }
		if (slide.layers.length >= LIMITS.layersPerSlide) { layerLimit(); return; }
		const stage = stageEl();
		const boxes = ids.map((id) => boxIn(stage, layerNode(id))).filter((item): item is Box => Boolean(item));
		const bounds: Box = boxes.length
			? (() => { const left = Math.min(...boxes.map((b) => b.left)); const top = Math.min(...boxes.map((b) => b.top)); return { left, top, width: Math.max(...boxes.map((b) => b.left + b.width)) - left, height: Math.max(...boxes.map((b) => b.top + b.height)) - top }; })()
			: { left: 0, top: 0, width: 100, height: 100 };
		const made = groupLayers(slide, ids, bounds);
		if (!made) return;
		change((current) => mapSlide(current, slide.id, () => made.slide));
		selectLayer(made.groupId);
		notify(sprintf(_n('Grouped %d layer. Double-click a layer on the stage to select it inside the group.', 'Grouped %d layers. Double-click a layer on the stage to select it inside the group.', ids.length, 'merck-del-moro-scene-slider'), ids.length), 'success');
	};
	const ungroup = (id: string) => { if (!slide) return; const first = groupChildren(slide, id)[0]?.id ?? null; editSlide((item) => ungroupLayers(item, id)); selectLayer(first); };
	const moveToGroup = (id: string, groupId: string | null) => editSlide((item) => setLayerGroup(item, id, groupId));

	const addSlide = () => {
		if (doc.slides.length >= LIMITS.slides) { notify(sprintf(__('A slider holds up to %d slides.', 'merck-del-moro-scene-slider'), LIMITS.slides), 'error'); return; }
		const made = createSlide();
		// With a background for all slides, a new slide shows it rather than covering it.
		const created = doc.settings.background ? { ...made, background: { kind: 'none' as const } } : made;
		change((current) => { const slides = [...current.slides]; slides.splice(slideIndex + 1, 0, created); return { ...current, slides }; });
		setSlideId(created.id); setLayerId(null); setTab('slide');
	};
	const duplicateSlide = (id: string) => {
		if (doc.slides.length >= LIMITS.slides) { notify(sprintf(__('A slider holds up to %d slides.', 'merck-del-moro-scene-slider'), LIMITS.slides), 'error'); return; }
		const at = doc.slides.findIndex((item) => item.id === id);
		const copy = cloneSlide(doc.slides[at]);
		change((current) => { const slides = [...current.slides]; slides.splice(at + 1, 0, copy); return { ...current, slides }; });
		setSlideId(copy.id);
	};
	const deleteSlide = async (id: string) => {
		if (doc.slides.length <= 1) { notify(__('A slider needs at least one slide.', 'merck-del-moro-scene-slider')); return; }
		const ok = await confirmDialog({ title: __('Delete this slide?', 'merck-del-moro-scene-slider'), message: <p>{__('The slide and its layers are removed. Undo (Ctrl+Z) brings them back.', 'merck-del-moro-scene-slider')}</p>, confirmLabel: __('Delete slide', 'merck-del-moro-scene-slider'), danger: true });
		if (ok) change((current) => ({ ...current, slides: current.slides.filter((item) => item.id !== id) }));
	};

	// ---- Keyboard ----
	const nudge = (dx: number, dy: number) => {
		if (!layer || !slide || layer.locked || parentOf(slide, layer)?.locked) return;
		const p = byDevice(layer.position, device) ?? { x: 0, y: 0 };
		// Measured from the right or the bottom, the value grows the other way.
		const sx = p.anchorX === 'right' ? -1 : 1; const sy = p.anchorY === 'bottom' ? -1 : 1;
		setLayerPath(layer.id, ['position', device], { ...p, x: Math.min(150, Math.max(-50, +(p.x + sx * dx).toFixed(2))), y: Math.min(150, Math.max(-50, +(p.y + sy * dy).toFixed(2))) }, `nudge:${layer.id}`);
	};
	const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
	keys.current = (event: KeyboardEvent) => {
		// Not while a dialog or the media library (body.modal-open) is open.
		if (document.querySelector('.mdsc-modal-backdrop') || document.body.classList.contains('modal-open')) return;
		const mod = event.ctrlKey || event.metaKey;
		const key = event.key.toLowerCase();
		if (mod && key === 's') { event.preventDefault(); void saveNow(); return; }
		if (typing(event.target) || preview) return;
		if (mod && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
		if (mod && key === 'y') { event.preventDefault(); redo(); return; }
		if (mod && key === 'd' && layer) { event.preventDefault(); duplicateLayer(layer.id); return; }
		if (mod && key === 'g') { event.preventDefault(); if (event.shiftKey) { const group = isGroup(layer) ? layer : parentOf(slide, layer); if (group) ungroup(group.id); } else groupSelection(); return; }
		if ((event.key === 'Delete' || event.key === 'Backspace') && layer) { event.preventDefault(); void deleteLayer(layer.id); return; }
		// Esc steps out: from a grouped layer to its group, then to the slide.
		if (event.key === 'Escape') { const group = parentOf(slide, layer); if (group) { selectLayer(group.id); return; } setLayerId(null); setPicked([]); setTab('slide'); return; }
		const step = event.shiftKey ? 5 : 0.5;
		if (event.key === 'ArrowLeft') { event.preventDefault(); nudge(-step, 0); }
		if (event.key === 'ArrowRight') { event.preventDefault(); nudge(step, 0); }
		if (event.key === 'ArrowUp') { event.preventDefault(); nudge(0, -step); }
		if (event.key === 'ArrowDown') { event.preventDefault(); nudge(0, step); }
		if (event.key === ' ' && !mod && (event.target === document.body || canvas.current?.contains(event.target as Node))) { event.preventDefault(); setPlaying(true); setReplay((n) => n + 1); }
	};
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => keys.current(event);
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	// ---- Stage: drag to move, corner handle to resize, snapping ----
	const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
	const dragState = useRef<{ id: string; mode: 'move' | 'resize'; startX: number; startY: number; stage: DOMRect; start: LayerPosition; box: { w: number; h: number }; key: string; grouped: boolean } | null>(null);

	const onCanvasPointerDown = (event: ReactPointerEvent) => {
		if (preview || event.button !== 0 || !slide) return;
		const target = event.target as HTMLElement;
		const handle = target.closest<HTMLElement>('[data-mdsc-resize]');
		const node = handle ? null : target.closest<HTMLElement>('[data-mdsc-layer]');
		const stage = stageEl();
		if (!stage) return;
		const hit = handle?.dataset.mdscResize ?? node?.dataset.mdscLayer;
		if (!hit) { if (target.closest('[data-mdsc-stage]')) { setLayerId(null); setPicked([]); setTab('slide'); } return; }
		const clicked = slide.layers.find((item) => item.id === hit);
		if (!clicked) return;
		// A click on a grouped layer picks its group (so the group moves as one), unless you are already
		// working inside that group; double-click goes inside.
		const parent = parentOf(slide, clicked);
		const inside = !parent || handle || layerId === clicked.id || (layer && layer.group === parent.id);
		const id = inside ? clicked.id : parent.id;
		if (event.ctrlKey || event.metaKey || event.shiftKey) { pickLayer(id); return; }
		const current = slide.layers.find((item) => item.id === id);
		if (!current) return;
		if (id !== layerId || picked.length) selectLayer(id);
		if (current.locked || parentOf(slide, current)?.locked) return;
		event.preventDefault();
		const frame = frameOf(current) ?? stage;
		const stageRect = frame.getBoundingClientRect();
		const layerRect = layerNode(id)?.getBoundingClientRect();
		const position = byDevice(current.position, device) ?? { x: 0, y: 0 };
		const size = byDevice(current.size, device);
		dragState.current = {
			id, mode: handle ? 'resize' : 'move', startX: event.clientX, startY: event.clientY, stage: stageRect, start: position,
			box: { w: size?.w ?? (layerRect ? (layerRect.width / stageRect.width) * 100 : 20), h: size?.h ?? (layerRect ? (layerRect.height / stageRect.height) * 100 : 10) },
			key: `drag:${id}:${Date.now()}`, grouped: Boolean(current.group),
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	};
	const onCanvasPointerMove = (event: ReactPointerEvent) => {
		const state = dragState.current;
		if (!state) return;
		const dx = ((event.clientX - state.startX) / state.stage.width) * 100;
		const dy = ((event.clientY - state.startY) / state.stage.height) * 100;
		const snap = (value: number) => (grid ? Math.round(value / grid) * grid : Math.round(value * 10) / 10);
		if (state.mode === 'resize') {
			const w = Math.min(200, Math.max(1, snap(state.box.w + dx)));
			const h = Math.min(200, Math.max(1, snap(state.box.h + dy)));
			const current = slide?.layers.find((item) => item.id === state.id);
			const keepHeight = current && (current.type === 'image' || current.type === 'shape' || current.type === 'group' || byDevice(current.size, device)?.h !== undefined);
			setLayerPath(state.id, ['size', device], keepHeight ? { w, h } : { w }, state.key);
			return;
		}
		// Measured from the right or the bottom, the value grows the other way; the snapping below
		// works the same on the mirrored value, and the guides are mirrored back.
		const right = state.start.anchorX === 'right'; const bottom = state.start.anchorY === 'bottom';
		let x = snap(state.start.x + (right ? -dx : dx));
		let y = snap(state.start.y + (bottom ? -dy : dy));
		// Snap the layer's centre and edges to the stage's centre and edges (inside a group: the
		// group's, without guides, which are drawn on the stage).
		let gx: number | null = null; let gy: number | null = null;
		const near = (a: number, b: number) => Math.abs(a - b) < 0.8;
		for (const [edge, offset] of [[0, 0], [50, state.box.w / 2], [100, state.box.w]] as const) if (near(x + offset, edge)) { x = edge - offset; gx = edge; }
		for (const [edge, offset] of [[0, 0], [50, state.box.h / 2], [100, state.box.h]] as const) if (near(y + offset, edge)) { y = edge - offset; gy = edge; }
		setGuides(state.grouped ? { x: null, y: null } : { x: gx === null || !right ? gx : 100 - gx, y: gy === null || !bottom ? gy : 100 - gy });
		setLayerPath(state.id, ['position', device], { ...state.start, x: Math.min(150, Math.max(-50, +x.toFixed(2))), y: Math.min(150, Math.max(-50, +y.toFixed(2))) }, state.key);
	};
	const onCanvasPointerUp = () => { dragState.current = null; setGuides({ x: null, y: null }); };
	const onCanvasDoubleClick = (event: ReactMouseEvent) => {
		if (preview) return;
		// The frame captured the pointer while dragging, so the event's target is the frame: find the
		// front-most layer under the pointer instead.
		const under = document.elementsFromPoint(event.clientX, event.clientY).find((el) => canvas.current?.contains(el) && el.closest('[data-mdsc-layer]'));
		const id = under?.closest<HTMLElement>('[data-mdsc-layer]')?.dataset.mdscLayer;
		if (id && slide?.layers.some((item) => item.id === id)) selectLayer(id);
	};

	// ---- Canvas size: the device width, scaled to fit ----
	const frameWrap = useRef<HTMLDivElement>(null);
	const [available, setAvailable] = useState(1200);
	const [frameHeight, setFrameHeight] = useState(400);
	useEffect(() => {
		const el = frameWrap.current;
		if (!el) return;
		const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		// Layout size, unaffected by the scale transform.
		const observer = new ResizeObserver(() => setFrameHeight(el.offsetHeight));
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	const zoom = Math.min(1, Math.max(0.2, (available - 48) / deviceWidth));

	// The selection box and resize handle follow the selected layer.
	// `box` is on the stage (for the handle); `ownBox` is in the layer's own frame (its group's box
	// for a grouped layer), where the inspector measures positions.
	const [box, setBox] = useState<Box | null>(null);
	const [ownBox, setOwnBox] = useState<Box | null>(null);
	useLayoutEffect(() => {
		const node = layer ? layerNode(layer.id) : null;
		const next = boxIn(area, node);
		const nextOwn = layer?.group ? boxIn(frameOf(layer), node) : next;
		setBox((current) => (sameBox(current, next) ? current : next));
		setOwnBox((current) => (sameBox(current, nextOwn) ? current : nextOwn));
	}, [layer, area, available, preview]); // eslint-disable-line react-hooks/exhaustive-deps

	const layerAttrs = useCallback((item: Layer): Record<string, string> => ({
		'data-mdsc-layer': item.id,
		class: `mdsc-ed-layer${item.id === layerId ? ' is-selected' : ''}${picked.includes(item.id) ? ' is-picked' : ''}${item.locked ? ' is-locked' : ''}${layer && (layer.id === item.group || (layer.group && layer.group === item.group)) ? ' is-in-group' : ''}`,
	}), [layerId, picked, layer]);

	// A dashed outline marks the layer area when it is narrower than the stage (Slider › Layer area).
	const boxedArea = Boolean(doc.settings.contentWidth || doc.settings.contentPadding);
	const overlay = area && !preview ? createPortal(<div className={`mdsc-ed-overlay${boxedArea ? ' is-boxed' : ''}`} aria-hidden="true">
		{grid > 0 && <div className="mdsc-ed-grid" style={{ '--mdsc-ed-grid': `${grid}%` } as CSSProperties} />}
		{guides.x !== null && <i className="mdsc-ed-guide is-v" style={{ left: `${guides.x}%` }} />}
		{guides.y !== null && <i className="mdsc-ed-guide is-h" style={{ top: `${guides.y}%` }} />}
		{box && layer && slide && !layer.locked && !parentOf(slide, layer)?.locked && <span className="mdsc-ed-handle" data-mdsc-resize={layer.id} style={{ left: `${box.left + box.width}%`, top: `${box.top + box.height}%` }} title={__('Drag to resize', 'merck-del-moro-scene-slider')} />}
	</div>, area) : null;

	// ---- Panels ----
	const dragFrom = useRef<number | null>(null);
	const dragLayer = useRef<string | null>(null);
	const [dropSlide, setDropSlide] = useState<number | null>(null);
	// The layer list, front first: the area's layers, each group followed by its own layers (indented).
	const layerRows = useMemo(() => {
		if (!slide) return [];
		const query = layerQuery.trim().toLowerCase();
		const matches = (item: Layer) => !query || `${layerName(item)} ${item.type}`.toLowerCase().includes(query);
		const rows: { item: Layer; child: boolean; count: number }[] = [];
		for (const item of [...topLayers(slide)].reverse()) {
			const kids = isGroup(item) ? [...groupChildren(slide, item.id)].reverse() : [];
			const shown = query ? kids.filter(matches) : collapsed.includes(item.id) ? [] : kids;
			if (matches(item) || shown.length) rows.push({ item, child: false, count: kids.length });
			for (const kid of shown) rows.push({ item: kid, child: true, count: 0 });
		}
		return rows;
	}, [slide, layerQuery, collapsed]);
	// Dropping a layer on a group puts it inside; on any other row, in front of that layer (moving it
	// in or out of a group as needed). Groups only move among the area's layers.
	const dropOn = (target: Layer) => {
		const id = dragLayer.current;
		dragLayer.current = null;
		const dragged = slide?.layers.find((item) => item.id === id);
		if (!id || !dragged || id === target.id || (isGroup(dragged) && target.group === id)) return;
		editSlide((item) => {
			if (isGroup(target) && !isGroup(dragged)) return setLayerGroup(item, id, target.id);
			const next = setLayerGroup(item, id, isGroup(dragged) ? null : target.group ?? null);
			const layers = [...next.layers];
			const [moved] = layers.splice(layers.findIndex((l) => l.id === id), 1);
			const anchor = isGroup(dragged) && target.group ? target.group : target.id;
			layers.splice(layers.findIndex((l) => l.id === anchor) + 1, 0, moved);
			return { ...next, layers };
		});
	};
	const groupable = Boolean(slide) && (picked.length ? picked : layerId ? [layerId] : []).some((id) => { const item = slide.layers.find((l) => l.id === id); return item && !item.group && !isGroup(item); });
	const saveBadge = save.kind === 'saved' ? <span className="mdsc-save is-saved"><Check size={13} aria-hidden="true" /> {__('Saved', 'merck-del-moro-scene-slider')}</span>
		: save.kind === 'saving' ? <span className="mdsc-save"><Loader2 size={13} className="mdsc-spin" aria-hidden="true" /> {__('Saving…', 'merck-del-moro-scene-slider')}</span>
		: save.kind === 'dirty' ? <span className="mdsc-save is-dirty">{__('Unsaved changes', 'merck-del-moro-scene-slider')}</span>
		: <button type="button" className="mdsc-save is-error" title={save.message} onClick={() => void saveNow()}><CircleAlert size={13} aria-hidden="true" /> {__('Not saved, retry', 'merck-del-moro-scene-slider')}</button>;

	if (!slide) return null;

	return <div className="mdsc-admin mdsc-ed">
		<header className="mdsc-ed-top">
			<div className="mdsc-ed-top-left">
				<button type="button" className="mdsc-icon-btn is-bordered" onClick={() => void exit()} title={__('Back to sliders', 'merck-del-moro-scene-slider')} aria-label={__('Back to sliders', 'merck-del-moro-scene-slider')}><ArrowLeft size={16} /></button>
				<span className="mdsc-logo is-sm" aria-hidden="true" />
				<input className="mdsc-input mdsc-ed-name" defaultValue={name} maxLength={120} aria-label={__('Slider name', 'merck-del-moro-scene-slider')} onBlur={(event) => void rename(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }} />
				<span className={`mdsc-status${status === 'published' ? ' is-live' : ''}`}><span aria-hidden="true" />{status === 'published' ? __('Published', 'merck-del-moro-scene-slider') : __('Draft', 'merck-del-moro-scene-slider')}</span>
				{saveBadge}
			</div>
			<div className="mdsc-ed-top-center">
				<span className="mdsc-ed-cluster">
					<button type="button" className="mdsc-icon-btn" onClick={undo} disabled={!history.canUndo} title={__('Undo (Ctrl+Z)', 'merck-del-moro-scene-slider')} aria-label={__('Undo', 'merck-del-moro-scene-slider')}><Undo2 size={16} /></button>
					<button type="button" className="mdsc-icon-btn" onClick={redo} disabled={!history.canRedo} title={__('Redo (Ctrl+Shift+Z)', 'merck-del-moro-scene-slider')} aria-label={__('Redo', 'merck-del-moro-scene-slider')}><Redo2 size={16} /></button>
				</span>
				<span className="mdsc-ed-cluster" role="group" aria-label={__('Screen size', 'merck-del-moro-scene-slider')}>
					{devices.map(({ id, label, icon: Icon, width }) => <button key={id} type="button" className={`mdsc-icon-btn${screenId === id ? ' is-on' : ''}`} onClick={() => setScreenId(id)} title={`${label} (${width}px)`} aria-label={label} aria-pressed={screenId === id}><Icon size={16} /></button>)}
					{screen.height !== undefined && <>
						<span className="mdsc-ed-sep" />
						<button type="button" className={`mdsc-icon-btn${!landscape ? ' is-on' : ''}`} onClick={() => setLandscape(false)} title={sprintf(__('Portrait (%1$d × %2$dpx)', 'merck-del-moro-scene-slider'), screen.width, screen.height)} aria-label={__('Portrait', 'merck-del-moro-scene-slider')} aria-pressed={!landscape}><RectangleVertical size={15} /></button>
						<button type="button" className={`mdsc-icon-btn${landscape ? ' is-on' : ''}`} onClick={() => setLandscape(true)} title={sprintf(__('Landscape (%1$d × %2$dpx)', 'merck-del-moro-scene-slider'), screen.height, screen.width)} aria-label={__('Landscape', 'merck-del-moro-scene-slider')} aria-pressed={landscape}><RectangleHorizontal size={15} /></button>
					</>}
				</span>
				<span className="mdsc-ed-zoom" title={sprintf(__('%dpx wide', 'merck-del-moro-scene-slider'), deviceWidth)}>{deviceWidth}px · {Math.round(zoom * 100)}%</span>
				{device !== screenId && <span className="mdsc-ed-uses" title={sprintf(__('At %1$dpx the slider uses its %2$s values, so your changes here are saved for %2$s.', 'merck-del-moro-scene-slider'), deviceWidth, sizeName[device])}>{sprintf(__('Uses %s values', 'merck-del-moro-scene-slider'), sizeName[device])}</span>}
				<label className="mdsc-ed-gridpick" title={__('Snap to grid', 'merck-del-moro-scene-slider')}><Grid3x3 size={15} aria-hidden="true" /><select className="mdsc-input" value={grid} onChange={(event) => setGrid(Number(event.target.value))} aria-label={__('Snap to grid', 'merck-del-moro-scene-slider')}>{GRID_STEPS.map((step) => <option key={step} value={step}>{step ? `${step}%` : __('Off', 'merck-del-moro-scene-slider')}</option>)}</select></label>
			</div>
			<div className="mdsc-ed-top-right">
				<button type="button" className={`mdsc-btn is-ghost mdsc-ed-shortcode${copied ? ' is-done' : ''}`} onClick={copyShortcode} title={__('Copy the shortcode', 'merck-del-moro-scene-slider')}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}<code>{initial.shortcode}</code></button>
				<button type="button" className={`mdsc-btn${preview ? ' is-on' : ''}`} onClick={() => { setPreview(!preview); setPlaying(false); }} title={__('Try it as visitors will: autoplay, arrows, swipe', 'merck-del-moro-scene-slider')}><Eye size={14} aria-hidden="true" /> {preview ? __('Back to editing', 'merck-del-moro-scene-slider') : __('Preview', 'merck-del-moro-scene-slider')}</button>
				{status === 'published' && <button type="button" className="mdsc-btn" onClick={() => void unpublish()}>{__('Unpublish', 'merck-del-moro-scene-slider')}</button>}
				<button type="button" className="mdsc-btn is-primary" disabled={publishing || save.kind === 'saving'} onClick={() => void publish()}>{publishing ? <Loader2 size={14} className="mdsc-spin" aria-hidden="true" /> : null}{publishing ? __('Publishing…', 'merck-del-moro-scene-slider') : status === 'published' ? __('Update', 'merck-del-moro-scene-slider') : __('Publish', 'merck-del-moro-scene-slider')}</button>
			</div>
		</header>

		<div className="mdsc-ed-body">
			<aside className="mdsc-ed-left">
				<section className="mdsc-ed-slides">
					<div className="mdsc-ed-section-head"><strong>{__('Slides', 'merck-del-moro-scene-slider')}</strong><small>{doc.slides.length}/{LIMITS.slides}</small><button type="button" className="mdsc-icon-btn" onClick={addSlide} title={__('Add a slide', 'merck-del-moro-scene-slider')} aria-label={__('Add a slide', 'merck-del-moro-scene-slider')}><Plus size={15} /></button></div>
					<ol>
						{doc.slides.map((item, i) => <li key={item.id} draggable
							onDragStart={(event: DragEvent) => { dragFrom.current = i; event.dataTransfer.effectAllowed = 'move'; }}
							onDragOver={(event) => { event.preventDefault(); if (dropSlide !== i) setDropSlide(i); }}
							onDragLeave={() => setDropSlide(null)}
							onDragEnd={() => setDropSlide(null)}
							onDrop={() => { if (dragFrom.current !== null) { const from = dragFrom.current; change((current) => ({ ...current, slides: moveItem(current.slides, from, i) })); } dragFrom.current = null; setDropSlide(null); }}
							className={`mdsc-ed-slide${item.id === slide.id ? ' is-selected' : ''}${item.hidden ? ' is-hidden' : ''}${dropSlide === i ? ' is-drop' : ''}`}>
							<button type="button" className="mdsc-ed-slide-pick" onClick={() => { setSlideId(item.id); setLayerId(null); setTab('slide'); }}>
								<span className="mdsc-ed-thumb" style={slideThumb(item)}>{i + 1}</span>
								<span className="mdsc-ed-slide-name"><span title={item.label || sprintf(__('Slide %d', 'merck-del-moro-scene-slider'), i + 1)}>{item.label || sprintf(__('Slide %d', 'merck-del-moro-scene-slider'), i + 1)}</span><small>{sprintf(_n('%d layer', '%d layers', item.layers.length, 'merck-del-moro-scene-slider'), item.layers.length)}{item.hidden ? ` · ${__('hidden', 'merck-del-moro-scene-slider')}` : ''}</small></span>
							</button>
							<span className="mdsc-ed-row-actions">
								<button type="button" className="mdsc-icon-btn" title={item.hidden ? __('Show to visitors', 'merck-del-moro-scene-slider') : __('Hide from visitors', 'merck-del-moro-scene-slider')} aria-label={item.hidden ? __('Show to visitors', 'merck-del-moro-scene-slider') : __('Hide from visitors', 'merck-del-moro-scene-slider')} onClick={() => change((current) => mapSlide(current, item.id, (s) => setIn(s, ['hidden'], item.hidden ? undefined : true)))}>{item.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
								<button type="button" className="mdsc-icon-btn" title={__('Duplicate', 'merck-del-moro-scene-slider')} aria-label={__('Duplicate', 'merck-del-moro-scene-slider')} onClick={() => duplicateSlide(item.id)}><Copy size={13} /></button>
								<button type="button" className="mdsc-icon-btn is-danger" title={__('Delete', 'merck-del-moro-scene-slider')} aria-label={__('Delete', 'merck-del-moro-scene-slider')} onClick={() => void deleteSlide(item.id)}><Trash2 size={13} /></button>
							</span>
						</li>)}
					</ol>
				</section>
				<section className="mdsc-ed-layers">
					<div className="mdsc-ed-section-head"><strong>{__('Layers', 'merck-del-moro-scene-slider')}</strong><small>{__('front first', 'merck-del-moro-scene-slider')}</small>
						{groupable && <button type="button" className="mdsc-btn is-sm mdsc-ed-group-btn" onClick={groupSelection} title={__('Put the picked layers in a group (Ctrl+G). Ctrl-click layers to pick several.', 'merck-del-moro-scene-slider')}><GroupIcon size={13} aria-hidden="true" /> {__('Group', 'merck-del-moro-scene-slider')}{picked.length > 1 ? ` ${picked.length}` : ''}</button>}
					</div>
					<label className="mdsc-search is-sm"><Search size={13} aria-hidden="true" /><input type="search" value={layerQuery} onChange={(event) => setLayerQuery(event.target.value)} placeholder={__('Find a layer', 'merck-del-moro-scene-slider')} aria-label={__('Find a layer', 'merck-del-moro-scene-slider')} /></label>
					<ul>
						{layerRows.map(({ item, child, count }) => {
							const Icon = LAYER_ICON[item.type] ?? Square;
							const visible = item.visibility?.[device] !== false;
							const open = !collapsed.includes(item.id);
							return <li key={item.id} draggable
								onDragStart={(event: DragEvent) => { dragLayer.current = item.id; event.dataTransfer.effectAllowed = 'move'; }}
								onDragOver={(event) => event.preventDefault()}
								onDrop={(event) => { event.preventDefault(); dropOn(item); }}
								className={`mdsc-ed-layer-row${item.id === layerId ? ' is-selected' : ''}${picked.includes(item.id) ? ' is-picked' : ''}${visible ? '' : ' is-faded'}${child ? ' is-child' : ''}${isGroup(item) ? ' is-group' : ''}`}>
								{isGroup(item) && <button type="button" className="mdsc-ed-twist" onClick={() => setCollapsed(open ? [...collapsed, item.id] : collapsed.filter((id) => id !== item.id))} aria-expanded={open} title={open ? __('Fold the group', 'merck-del-moro-scene-slider') : __('Unfold the group', 'merck-del-moro-scene-slider')}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>}
								<button type="button" className="mdsc-ed-layer-pick" onClick={(event) => { if (event.ctrlKey || event.metaKey || event.shiftKey) pickLayer(item.id); else selectLayer(item.id); }}>
									<Icon size={13} aria-hidden="true" /><span>{layerName(item)}</span>{isGroup(item) && <small className="mdsc-ed-count">{count}</small>}
								</button>
								<span className="mdsc-ed-row-actions">
									<button type="button" className="mdsc-icon-btn" title={__('Bring forward', 'merck-del-moro-scene-slider')} aria-label={__('Bring forward', 'merck-del-moro-scene-slider')} disabled={!canMove(slide, item.id, 1)} onClick={() => moveLayer(item.id, 1)}><ChevronUp size={13} /></button>
									<button type="button" className="mdsc-icon-btn" title={__('Send backward', 'merck-del-moro-scene-slider')} aria-label={__('Send backward', 'merck-del-moro-scene-slider')} disabled={!canMove(slide, item.id, -1)} onClick={() => moveLayer(item.id, -1)}><ChevronDown size={13} /></button>
									<button type="button" className="mdsc-icon-btn" title={visible ? sprintf(__('Hide on %s', 'merck-del-moro-scene-slider'), sizeName[device]) : sprintf(__('Show on %s', 'merck-del-moro-scene-slider'), sizeName[device])} aria-label={visible ? sprintf(__('Hide on %s', 'merck-del-moro-scene-slider'), sizeName[device]) : sprintf(__('Show on %s', 'merck-del-moro-scene-slider'), sizeName[device])} onClick={() => { const current = item.visibility ?? { desktop: true, laptop: true, tablet: true, mobile: true }; const next = { ...current, [device]: !visible }; setLayerPath(item.id, ['visibility'], Object.values(next).every(Boolean) ? undefined : next); }}>{visible ? <Eye size={13} /> : <EyeOff size={13} />}</button>
									<button type="button" className="mdsc-icon-btn" title={item.locked ? __('Unlock', 'merck-del-moro-scene-slider') : __('Lock', 'merck-del-moro-scene-slider')} aria-label={item.locked ? __('Unlock', 'merck-del-moro-scene-slider') : __('Lock', 'merck-del-moro-scene-slider')} onClick={() => setLayerPath(item.id, ['locked'], item.locked ? undefined : true)}>{item.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
									{isGroup(item)
										? <button type="button" className="mdsc-icon-btn" title={__('Ungroup (Ctrl+Shift+G)', 'merck-del-moro-scene-slider')} aria-label={__('Ungroup', 'merck-del-moro-scene-slider')} onClick={() => ungroup(item.id)}><Ungroup size={13} /></button>
										: <button type="button" className="mdsc-icon-btn" title={__('Duplicate (Ctrl+D)', 'merck-del-moro-scene-slider')} aria-label={__('Duplicate', 'merck-del-moro-scene-slider')} onClick={() => duplicateLayer(item.id)}><Copy size={13} /></button>}
									<button type="button" className="mdsc-icon-btn is-danger" title={__('Delete', 'merck-del-moro-scene-slider')} aria-label={__('Delete', 'merck-del-moro-scene-slider')} onClick={() => void deleteLayer(item.id)}><Trash2 size={13} /></button>
								</span>
							</li>;
						})}
						{!slide.layers.length && <li className="mdsc-ed-empty-row">{__('No layers yet. Add one from the bar above the stage.', 'merck-del-moro-scene-slider')}</li>}
					</ul>
				</section>
			</aside>

			<main className="mdsc-ed-main">
				<div className="mdsc-ed-toolbar">
					<span className="mdsc-ed-toolbar-label">{__('Add', 'merck-del-moro-scene-slider')}</span>
					{layerButtons.map(({ type, label, icon: Icon }) => <button key={type} type="button" className="mdsc-btn is-sm" onClick={() => addLayer(type)} disabled={preview}><Icon size={14} aria-hidden="true" /> {label}</button>)}
					<span className="mdsc-ed-sep" />
					<button type="button" className={`mdsc-btn is-sm${playing ? ' is-on' : ''}`} disabled={preview} onClick={() => { setPlaying(true); setReplay((n) => n + 1); }} title={__("Play this slide's animations (Space)", 'merck-del-moro-scene-slider')}><Play size={14} aria-hidden="true" /> {__('Play', 'merck-del-moro-scene-slider')}</button>
					{playing && <button type="button" className="mdsc-btn is-sm" onClick={() => setPlaying(false)}><RotateCcw size={14} aria-hidden="true" /> {__('Still', 'merck-del-moro-scene-slider')}</button>}
					<span className="mdsc-ed-toolbar-end">
						<button type="button" className={`mdsc-icon-btn${showKeys ? ' is-on' : ''}`} onClick={() => setShowKeys(!showKeys)} title={__('Keyboard shortcuts', 'merck-del-moro-scene-slider')} aria-label={__('Keyboard shortcuts', 'merck-del-moro-scene-slider')} aria-expanded={showKeys}><Keyboard size={15} /></button>
					</span>
				</div>
				{showKeys && <dl className="mdsc-ed-keys">
					{([
						[__('Drag', 'merck-del-moro-scene-slider'), __('Move a layer; the corner handle resizes it', 'merck-del-moro-scene-slider')],
						[__('Arrows', 'merck-del-moro-scene-slider'), __('Nudge (Shift: more)', 'merck-del-moro-scene-slider')],
						['Space', __('Play the slide', 'merck-del-moro-scene-slider')],
						['Ctrl+D', __('Duplicate', 'merck-del-moro-scene-slider')],
						['Ctrl+G', __('Group the picked layers (Ctrl-click to pick)', 'merck-del-moro-scene-slider')],
						['Ctrl+Shift+G', __('Ungroup', 'merck-del-moro-scene-slider')],
						[__('Double-click', 'merck-del-moro-scene-slider'), __('Select a layer inside a group', 'merck-del-moro-scene-slider')],
						['Ctrl+Z / Ctrl+Shift+Z', __('Undo / redo', 'merck-del-moro-scene-slider')],
						['Ctrl+S', __('Save now', 'merck-del-moro-scene-slider')],
						['Del', __('Delete', 'merck-del-moro-scene-slider')],
						['Esc', __('Step out of a group, then deselect', 'merck-del-moro-scene-slider')],
					] as [string, string][]).map(([key, text]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{text}</dd></div>)}
				</dl>}
				<div className={`mdsc-ed-canvas${preview ? ' is-preview' : ''}`} ref={frameWrap}>
					<div className="mdsc-ed-frame-box" style={{ width: deviceWidth * zoom, height: frameHeight * zoom }}>
						<div className="mdsc-ed-frame" style={{ width: deviceWidth, transform: `scale(${zoom})`, ...(screenHeight && { '--mdsc-ed-fold': `${screenHeight}px` }) } as CSSProperties}
							data-fold={screenHeight ? sprintf(__('Bottom of a %1$d × %2$d screen', 'merck-del-moro-scene-slider'), deviceWidth, screenHeight) : undefined}
							ref={canvas}
							onPointerDown={onCanvasPointerDown} onPointerMove={onCanvasPointerMove} onPointerUp={onCanvasPointerUp} onPointerCancel={onCanvasPointerUp} onDoubleClick={onCanvasDoubleClick}
							onClickCapture={(event) => { if (preview && (event.target as HTMLElement).closest('a')) { event.preventDefault(); notify(__('Links are not followed in the preview.', 'merck-del-moro-scene-slider')); } }}>
							<Stage doc={doc} slideId={slide.id} playing={playing} replay={replay} layerAttrs={layerAttrs} preview={preview} label={name} onArea={setArea} />
							{overlay}
						</div>
					</div>
				</div>
				{!preview && <Timeline doc={doc} slide={slide} selectedLayerId={layerId} onSelect={selectLayer} change={change} playing={playing} replay={replay} />}
			</main>

			<Inspector doc={doc} device={device} slide={slide} slideIndex={slideIndex} layer={layer} tab={tab} setTab={setTab} layerBox={ownBox} change={change} onDuplicateLayer={duplicateLayer} onDeleteLayer={(id) => void deleteLayer(id)} onUngroup={ungroup} onMoveToGroup={moveToGroup} onSelectLayer={selectLayer} />
		</div>
	</div>;
}
