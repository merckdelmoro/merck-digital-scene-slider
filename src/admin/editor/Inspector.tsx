// The editor's right panel: the selected layer (content, position, style, animation), the selected
// slide (background, timing, link) and the slider (type, size, autoplay, navigation, scroll
// effects). Per-device values edit the screen size being previewed and show the inherited value as
// a placeholder.
import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import type { ReactNode } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import { ChevronDown, ChevronRight, Copy, Group as GroupIcon, ImagePlus, Laptop, Monitor, Pipette, Plus, RotateCcw, Search, Smartphone, Tablet, Trash2, Ungroup, X } from 'lucide-react';
import { ICONS, ICON_NAMES } from '../../shared/icons';
import { EASINGS, IN_EFFECTS, LIMITS, LOOP_EFFECTS, OUT_EFFECTS, TRANSITIONS, byDevice, groupChildren, type Breakpoint, type Layer, type LayerPosition, type Slide, type SlideBackground, type SliderDocument } from '../../shared/types';
import { env, pickMedia } from '../api';
import { getIn, mapLayer, mapSlide, paletteFrom, setIn, usedColors } from './editorState';
import { layerName, layerTypeName, optionName } from './names';

type Change = (next: (doc: SliderDocument) => SliderDocument, key?: string) => void;
type Path = (string | number)[];
export type InspectorTab = 'layer' | 'slide' | 'module';

const DEVICE_ICON = { desktop: Monitor, laptop: Laptop, tablet: Tablet, mobile: Smartphone };
const opts = (values: readonly string[]) => values.map((value) => ({ value, label: optionName(value) }));

// ---------------------------------------------------------------------------------------------
// Field kit
// ---------------------------------------------------------------------------------------------

function Row({ label, children, help, device, onReset }: { label: string; children: ReactNode; help?: ReactNode; device?: Breakpoint; onReset?: () => void }) {
	const Icon = device ? DEVICE_ICON[device] : null;
	return <div className="mdsc-field">
		<div className="mdsc-field-label">
			<span>{label}</span>
			{Icon && device && <span className="mdsc-device-badge" title={sprintf(__('Editing the %s value', 'merck-del-moro-scene-slider'), optionName(device))}><Icon size={11} aria-hidden="true" /></span>}
			{onReset && <button type="button" className="mdsc-icon-btn is-xs mdsc-reset" onClick={onReset} title={__('Use the inherited value', 'merck-del-moro-scene-slider')} aria-label={__('Use the inherited value', 'merck-del-moro-scene-slider')}><RotateCcw size={11} /></button>}
		</div>
		{children}
		{help && <p className="mdsc-help">{help}</p>}
	</div>;
}

function Num({ value, onChange, min, max, step = 1, unit, placeholder, slider = true, label }: { value: number | undefined; onChange: (value: number | undefined) => void; min: number; max: number; step?: number; unit?: string; placeholder?: number; slider?: boolean; label?: string }) {
	const [text, setText] = useState(value === undefined ? '' : String(value));
	useEffect(() => { setText(value === undefined ? '' : String(value)); }, [value]);
	const commit = (raw: string) => {
		setText(raw);
		if (raw.trim() === '') { onChange(undefined); return; }
		const number = Number(raw);
		if (Number.isFinite(number)) onChange(Math.min(max, Math.max(min, number)));
	};
	return <div className={`mdsc-number${slider ? ' has-range' : ''}`}>
		{slider && <input type="range" min={min} max={max} step={step} value={value ?? placeholder ?? min} onChange={(event) => commit(event.target.value)} aria-hidden="true" tabIndex={-1} />}
		<span className="mdsc-number-box">
			<input className="mdsc-input" type="number" inputMode="decimal" min={min} max={max} step={step} value={text} placeholder={placeholder === undefined ? '' : String(placeholder)} onChange={(event) => commit(event.target.value)} aria-label={label} />
			{unit && <span className="mdsc-unit">{unit}</span>}
		</span>
	</div>;
}

function Select({ value, onChange, options, empty, label }: { value: string | undefined; onChange: (value: string | undefined) => void; options: { value: string; label: string }[]; empty?: string; label?: string }) {
	return <select className="mdsc-input" value={value ?? ''} onChange={(event) => onChange(event.target.value || undefined)} aria-label={label}>
		{empty !== undefined && <option value="">{empty}</option>}
		{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
	</select>;
}

function Toggle({ label, checked, onChange, help }: { label: string; checked: boolean; onChange: (value: boolean) => void; help?: string }) {
	return <label className="mdsc-toggle">
		<input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
		<span className="mdsc-toggle-track" aria-hidden="true" />
		<span className="mdsc-toggle-text">{label}{help && <small>{help}</small>}</span>
	</label>;
}

type EyeDropperApi = { open: () => Promise<{ sRGBHex: string }> };

/** The swatch colour of a stored value: hex, transparent, or a theme preset. */
const swatch = (value: string | undefined) => {
	if (!value) return undefined;
	if (value.startsWith('theme:')) return env.colors.find((item) => item.slug === value.slice(6))?.color ?? `var(--wp--preset--color--${value.slice(6)})`;
	return value;
};

/**
 * Holds back a fast stream of values (dragging in the browser's colour picker) to one per frame:
 * `draft` is the newest value, for showing at once. Each value goes to the handler it was made for,
 * and the last one is never lost, even when the field goes away first.
 */
function useFrameCommit<T>(onChange: (value: T) => void) {
	const [draft, setDraft] = useState<T | undefined>(undefined);
	const pending = useRef<(() => void) | null>(null);
	const frame = useRef(0);
	const flush = () => {
		cancelAnimationFrame(frame.current);
		frame.current = 0;
		const run = pending.current;
		pending.current = null;
		run?.();
	};
	const push = (value: T) => {
		setDraft(value);
		pending.current = () => { onChange(value); setDraft(undefined); };
		if (!frame.current) frame.current = requestAnimationFrame(flush);
	};
	useEffect(() => flush, []); // eslint-disable-line react-hooks/exhaustive-deps
	return { draft, push };
}

/**
 * A colour: hex, the eyedropper (where the browser has one), the theme's palette (stored as
 * theme:<slug>, so it follows the theme), the slider's colours and a palette made from this one.
 */
function ColorField({ value: stored, onChange, doc }: { value: string | undefined; onChange: (value: string | undefined) => void; doc: SliderDocument }) {
	const [open, setOpen] = useState(false);
	const { draft, push } = useFrameCommit<string | undefined>(onChange);
	const value = draft ?? stored;
	const isHex = Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value));
	const theme = value?.startsWith('theme:') ? env.colors.find((item) => item.slug === value.slice(6)) : undefined;
	const Dropper = (window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper;
	const pick = async () => { if (!Dropper) return; try { const result = await new Dropper().open(); onChange(result.sRGBHex.slice(0, 7)); } catch { /* cancelled */ } };
	const used = open ? usedColors(doc).filter((color) => !color.startsWith('theme:')) : [];
	const generated = open && isHex ? paletteFrom(value!) : [];
	return <div className="mdsc-color">
		<div className="mdsc-color-row">
			<span className={`mdsc-color-chip${value === 'transparent' ? ' is-clear' : ''}`} style={{ background: value === 'transparent' ? undefined : swatch(value) }}>
				<input type="color" value={isHex ? value : '#000000'} onChange={(event) => push(event.target.value)} aria-label={__('Pick a colour', 'merck-del-moro-scene-slider')} />
			</span>
			{theme
				? <button type="button" className="mdsc-input mdsc-color-theme" onClick={() => setOpen(true)} title={value}>{theme.name}<small>{__('theme', 'merck-del-moro-scene-slider')}</small></button>
				: <input className="mdsc-input" value={value ?? ''} placeholder="#1a1a1a" maxLength={46} onChange={(event) => onChange(event.target.value.trim() || undefined)} aria-label={__('Colour value', 'merck-del-moro-scene-slider')} />}
			{Dropper && <button type="button" className="mdsc-icon-btn is-xs" onClick={() => void pick()} title={__('Pick a colour from the screen', 'merck-del-moro-scene-slider')} aria-label={__('Pick a colour from the screen', 'merck-del-moro-scene-slider')}><Pipette size={13} /></button>}
			<button type="button" className={`mdsc-icon-btn is-xs${open ? ' is-on' : ''}`} onClick={() => setOpen(!open)} title={__('Palettes', 'merck-del-moro-scene-slider')} aria-label={__('Palettes', 'merck-del-moro-scene-slider')} aria-expanded={open}><span className="mdsc-swatch-icon" aria-hidden="true" /></button>
			{value && <button type="button" className="mdsc-icon-btn is-xs" onClick={() => onChange(undefined)} title={__('Clear', 'merck-del-moro-scene-slider')} aria-label={__('Clear', 'merck-del-moro-scene-slider')}><X size={12} /></button>}
		</div>
		{open && <div className="mdsc-palettes">
			{env.colors.length > 0 && <>
				<small>{__('Theme palette', 'merck-del-moro-scene-slider')}</small>
				<div className="mdsc-swatches">{env.colors.map((item) => <button type="button" key={item.slug} className={value === `theme:${item.slug}` ? 'is-on' : ''} style={{ background: item.color }} title={`${item.name} (${__('follows the theme', 'merck-del-moro-scene-slider')})`} aria-label={item.name} onClick={() => onChange(`theme:${item.slug}`)} />)}</div>
			</>}
			<small>{__('In this slider', 'merck-del-moro-scene-slider')}</small>
			<div className="mdsc-swatches">
				{used.map((color) => <button type="button" key={color} style={{ background: color }} title={color} aria-label={color} onClick={() => onChange(color)} />)}
				<button type="button" title={__('Transparent', 'merck-del-moro-scene-slider')} aria-label={__('Transparent', 'merck-del-moro-scene-slider')} className="is-clear" onClick={() => onChange('transparent')} />
			</div>
			{generated.length > 0 && <><small>{__('Made from this colour', 'merck-del-moro-scene-slider')}</small><div className="mdsc-swatches">{generated.map((color, i) => <button type="button" key={`${color}${i}`} style={{ background: color }} title={color} aria-label={color} onClick={() => onChange(color)} />)}</div></>}
		</div>}
	</div>;
}

/** An image or video: the media library, or any http(s) address. */
function MediaField({ value, onChange, kind = 'image', onAlt }: { value: string | undefined; onChange: (value: string | undefined) => void; kind?: 'image' | 'video'; onAlt?: (alt: string) => void }) {
	const choose = async () => { const file = await pickMedia(kind); if (file) { onChange(file.url); if (file.alt && onAlt) onAlt(file.alt); } };
	return <div className="mdsc-media">
		{value && kind === 'image' && <button type="button" className="mdsc-media-thumb" onClick={() => void choose()} title={__('Replace', 'merck-del-moro-scene-slider')}><img src={value} alt="" /></button>}
		{value && kind === 'video' && <video className="mdsc-media-thumb" src={value} muted preload="metadata" />}
		<div className="mdsc-media-row">
			<input className="mdsc-input" value={value ?? ''} placeholder={kind === 'video' ? 'https://….mp4' : 'https://…'} onChange={(event) => onChange(event.target.value.trim() || undefined)} aria-label={kind === 'video' ? __('Video address', 'merck-del-moro-scene-slider') : __('Image address', 'merck-del-moro-scene-slider')} />
			<button type="button" className="mdsc-btn is-sm" onClick={() => void choose()}><ImagePlus size={14} aria-hidden="true" /> {__('Library', 'merck-del-moro-scene-slider')}</button>
		</div>
	</div>;
}

/** One of the bundled icons, drawn from its outline. */
function Glyph({ name, size = 16 }: { name: string; size?: number }) {
	const node = ICONS[name];
	if (!node) return null;
	return createElement('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
		node.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs })));
}

function IconPicker({ value, onChange, allowNone }: { value: string | undefined; onChange: (value: string | undefined) => void; allowNone: boolean }) {
	const [query, setQuery] = useState('');
	const term = query.trim().toLowerCase();
	const names = term ? ICON_NAMES.filter((name) => name.includes(term)) : ICON_NAMES;
	return <div className="mdsc-icon-picker">
		<label className="mdsc-search is-sm"><Search size={13} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={__('Find an icon', 'merck-del-moro-scene-slider')} aria-label={__('Find an icon', 'merck-del-moro-scene-slider')} /></label>
		<div className="mdsc-icons" role="listbox" aria-label={__('Icons', 'merck-del-moro-scene-slider')}>
			{allowNone && <button type="button" role="option" aria-selected={!value} className={`mdsc-icon-choice${!value ? ' is-on' : ''}`} onClick={() => onChange(undefined)} title={__('None', 'merck-del-moro-scene-slider')}><X size={14} aria-hidden="true" /></button>}
			{names.map((name) => <button type="button" role="option" aria-selected={value === name} key={name} title={name} aria-label={name} className={`mdsc-icon-choice${value === name ? ' is-on' : ''}`} onClick={() => onChange(name)}><Glyph name={name} /></button>)}
		</div>
	</div>;
}

function Group({ title, children, initial = true }: { title: string; children: ReactNode; initial?: boolean }) {
	const [open, setOpen] = useState(initial);
	return <div className={`mdsc-group${open ? ' is-open' : ''}`}>
		<button type="button" className="mdsc-group-head" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />} {title}</button>
		{open && <div className="mdsc-group-body">{children}</div>}
	</div>;
}

/** A per-device number: edits the previewed screen size, shows the inherited value. */
function DeviceNum({ label, value, device, onChange, min, max, step, unit, help }: { label: string; value: Partial<Record<Breakpoint, number>> | undefined; device: Breakpoint; onChange: (value: number | undefined) => void; min: number; max: number; step?: number; unit?: string; help?: string }) {
	const own = value?.[device];
	const inherited = byDevice(value, device);
	return <Row label={label} device={device} help={help} onReset={own !== undefined && device !== 'desktop' ? () => onChange(undefined) : undefined}>
		<Num value={own} placeholder={inherited} onChange={onChange} min={min} max={max} step={step} unit={unit} label={label} />
	</Row>;
}

/** Two-way switch (left / right, top / bottom). */
function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (value: T) => void; label: string }) {
	return <div className="mdsc-seg" role="radiogroup" aria-label={label}>
		{options.map(([id, text]) => <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'is-on' : ''} onClick={() => { if (value !== id) onChange(id); }}>{text}</button>)}
	</div>;
}

// ---------------------------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------------------------

type Props = {
	doc: SliderDocument;
	device: Breakpoint;
	slide: Slide;
	slideIndex: number;
	layer: Layer | null;
	tab: InspectorTab;
	setTab: (tab: InspectorTab) => void;
	/** The selected layer's measured box, in % of the layer area (or of its group's box). */
	layerBox: { left: number; top: number; width: number; height: number } | null;
	change: Change;
	onDuplicateLayer: (id: string) => void;
	onDeleteLayer: (id: string) => void;
	onUngroup: (groupId: string) => void;
	/** Moves a layer into a group, or out of one (null), keeping it where it is. */
	onMoveToGroup: (layerId: string, groupId: string | null) => void;
	onSelectLayer: (id: string) => void;
};

export function Inspector(props: Props) {
	const { tab, setTab, layer } = props;
	const tabs: [InspectorTab, string][] = [['layer', __('Layer', 'merck-del-moro-scene-slider')], ['slide', __('Slide', 'merck-del-moro-scene-slider')], ['module', __('Slider', 'merck-del-moro-scene-slider')]];
	return <aside className="mdsc-ed-inspector">
		<nav className="mdsc-ed-tabs" role="tablist" aria-label={__('Settings', 'merck-del-moro-scene-slider')}>
			{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>{label}</button>)}
		</nav>
		<div className="mdsc-ed-inspector-body">
			{tab === 'layer' && (layer ? <LayerPanel key={layer.id} {...props} layer={layer} /> : <div className="mdsc-ed-empty"><p>{__('Select a layer on the stage or in the layer list, or add one from the bar above the stage.', 'merck-del-moro-scene-slider')}</p></div>)}
			{tab === 'slide' && <SlidePanel {...props} />}
			{tab === 'module' && <ModulePanel {...props} />}
		</div>
	</aside>;
}

function LayerPanel({ doc, device, slide, layer, layerBox, change, onDuplicateLayer, onDeleteLayer, onUngroup, onMoveToGroup, onSelectLayer }: Props & { layer: Layer }) {
	const set = (path: Path, value: unknown, key = path.join('.')) => change((current) => mapLayer(current, layer.id, (item) => setIn(item, path, value)), `${layer.id}:${key}`);
	const get = (path: Path) => getIn(layer, path);
	const position: LayerPosition = byDevice(layer.position, device) ?? { x: 0, y: 0 };
	const size = byDevice(layer.size, device) ?? {};
	const own = layer.position[device];
	const fromRight = position.anchorX === 'right';
	const fromBottom = position.anchorY === 'bottom';
	// Writes this screen size's own position (starting from the inherited one), keeping its anchors.
	const setPosition = (patch: Partial<LayerPosition>) => {
		const next: LayerPosition = { ...position, ...own, ...patch };
		if (next.anchorX === 'left') delete next.anchorX;
		if (next.anchorY === 'top') delete next.anchorY;
		set(['position', device], next);
	};
	// Switching the side keeps the layer where it is: the new value is measured on the stage.
	const round = (value: number) => Math.min(150, Math.max(-50, Math.round(value * 10) / 10));
	const anchorX = (side: 'left' | 'right') => setPosition({ anchorX: side, ...(layerBox && { x: round(side === 'right' ? 100 - layerBox.left - layerBox.width : layerBox.left) }) });
	const anchorY = (side: 'top' | 'bottom') => setPosition({ anchorY: side, ...(layerBox && { y: round(side === 'bottom' ? 100 - layerBox.top - layerBox.height : layerBox.top) }) });
	const ownSize = layer.size?.[device];
	const textual = layer.type === 'heading' || layer.type === 'text' || layer.type === 'button';
	const actionKind = layer.action?.kind ?? 'none';
	const steps = layer.animation?.steps ?? [];
	const visibility = layer.visibility ?? { desktop: true, laptop: true, tablet: true, mobile: true };
	const isGroup = layer.type === 'group';
	const groups = slide.layers.filter((item) => item.type === 'group');
	const members = isGroup ? groupChildren(slide, layer.id) : [];
	const parent = layer.group ? groups.find((item) => item.id === layer.group) : undefined;
	const deviceName = optionName(device).toLowerCase();
	const fonts = [{ value: 'sans', label: __('Sans serif', 'merck-del-moro-scene-slider') }, { value: 'serif', label: __('Serif', 'merck-del-moro-scene-slider') }, { value: 'display', label: __('Display', 'merck-del-moro-scene-slider') }, { value: 'mono', label: __('Monospace', 'merck-del-moro-scene-slider') },
		...env.fonts.map((font) => ({ value: `font:${font.slug}`, label: sprintf(__('%s (theme)', 'merck-del-moro-scene-slider'), font.name) }))];

	return <>
		<header className="mdsc-ed-panel-head">
			<div><strong>{layerTypeName(layer.type)}</strong><small>{layerName(layer)}</small></div>
			<div className="mdsc-ed-panel-actions">
				{isGroup && <button type="button" className="mdsc-icon-btn" title={__('Ungroup (Ctrl+Shift+G)', 'merck-del-moro-scene-slider')} aria-label={__('Ungroup', 'merck-del-moro-scene-slider')} onClick={() => onUngroup(layer.id)}><Ungroup size={14} /></button>}
				<button type="button" className="mdsc-icon-btn" title={__('Duplicate (Ctrl+D)', 'merck-del-moro-scene-slider')} aria-label={__('Duplicate', 'merck-del-moro-scene-slider')} onClick={() => onDuplicateLayer(layer.id)}><Copy size={14} /></button>
				<button type="button" className="mdsc-icon-btn is-danger" title={__('Delete (Del)', 'merck-del-moro-scene-slider')} aria-label={__('Delete', 'merck-del-moro-scene-slider')} onClick={() => onDeleteLayer(layer.id)}><Trash2 size={14} /></button>
			</div>
		</header>

		{isGroup && <section className="mdsc-ed-groupbox">
			<p className="mdsc-help">{__("The group moves, shows, hides and animates as one. Its layers are placed in % of its box, so resizing the group scales their layout.", 'merck-del-moro-scene-slider')}</p>
			{members.length
				? <div className="mdsc-ed-members">{members.map((item) => <button key={item.id} type="button" className="mdsc-ed-member" onClick={() => onSelectLayer(item.id)} title={__('Select this layer (or double-click it on the stage)', 'merck-del-moro-scene-slider')}>{layerName(item)}</button>)}</div>
				: <p className="mdsc-help">{__('This group is empty. Drag layers onto it in the layer list.', 'merck-del-moro-scene-slider')}</p>}
			<button type="button" className="mdsc-btn is-sm" onClick={() => onUngroup(layer.id)}><Ungroup size={14} aria-hidden="true" /> {__('Ungroup', 'merck-del-moro-scene-slider')}</button>
		</section>}
		{!isGroup && (parent || groups.length > 0) && <section className="mdsc-ed-groupbox">
			<Row label={__('Group', 'merck-del-moro-scene-slider')} help={parent ? __("Positions and sizes below are % of the group's box.", 'merck-del-moro-scene-slider') : __('Moving a layer into a group keeps it where it is on the stage.', 'merck-del-moro-scene-slider')}>
				<div className="mdsc-ed-group-pick">
					<Select value={layer.group} empty={__('None (on its own)', 'merck-del-moro-scene-slider')} onChange={(value) => onMoveToGroup(layer.id, value ?? null)} options={groups.map((item) => ({ value: item.id, label: layerName(item) }))} />
					{parent && <button type="button" className="mdsc-btn is-sm" onClick={() => onSelectLayer(parent.id)} title={__('Select the group (Esc)', 'merck-del-moro-scene-slider')}><GroupIcon size={14} aria-hidden="true" /> {__('Select', 'merck-del-moro-scene-slider')}</button>}
				</div>
			</Row>
		</section>}

		<Group title={__('Content', 'merck-del-moro-scene-slider')}>
			{textual && <Row label={layer.type === 'button' ? __('Label', 'merck-del-moro-scene-slider') : __('Text', 'merck-del-moro-scene-slider')} help={layer.type === 'button' ? undefined : __('Put *asterisks* around words to highlight them. A new line breaks the text.', 'merck-del-moro-scene-slider')}>
				<textarea className="mdsc-input" rows={layer.type === 'button' ? 1 : 3} maxLength={1000} value={layer.text ?? ''} onChange={(event) => set(['text'], event.target.value || undefined)} />
			</Row>}
			{layer.type === 'heading' && <Row label={__('Heading level', 'merck-del-moro-scene-slider')}><Select value={String(layer.level ?? 2)} onChange={(value) => set(['level'], Number(value ?? 2))} options={[1, 2, 3, 4, 5, 6].map((level) => ({ value: String(level), label: level === 1 ? __('H1 (one per page)', 'merck-del-moro-scene-slider') : `H${level}` }))} /></Row>}
			{layer.type === 'image' && <>
				<Row label={__('Image', 'merck-del-moro-scene-slider')}><MediaField value={layer.src} onChange={(value) => set(['src'], value)} onAlt={(alt) => { if (!layer.alt) set(['alt'], alt.slice(0, 255)); }} /></Row>
				<Row label={__('Alternative text', 'merck-del-moro-scene-slider')} help={__('Describes the image for screen readers.', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={255} value={layer.alt ?? ''} onChange={(event) => set(['alt'], event.target.value || undefined)} /></Row>
				<Row label={__('Fit', 'merck-del-moro-scene-slider')}><Select value={layer.style?.objectFit ?? 'cover'} onChange={(value) => set(['style', 'objectFit'], value)} options={[{ value: 'cover', label: __('Fill the box (crop)', 'merck-del-moro-scene-slider') }, { value: 'contain', label: __('Fit inside (no crop)', 'merck-del-moro-scene-slider') }]} /></Row>
			</>}
			{layer.type === 'shape' && <Row label={__('Shape', 'merck-del-moro-scene-slider')}><Select value={layer.shape ?? 'rect'} onChange={(value) => set(['shape'], value)} options={[{ value: 'rect', label: __('Rectangle', 'merck-del-moro-scene-slider') }, { value: 'circle', label: __('Circle / oval', 'merck-del-moro-scene-slider') }, { value: 'line', label: __('Line', 'merck-del-moro-scene-slider') }]} /></Row>}
			{(layer.type === 'icon' || layer.type === 'button') && <Row label={__('Icon', 'merck-del-moro-scene-slider')}><IconPicker value={layer.icon} allowNone={layer.type === 'button'} onChange={(value) => set(['icon'], value)} /></Row>}
			{(layer.type === 'icon' || layer.type === 'shape') && <Row label={__('Accessible name', 'merck-del-moro-scene-slider')} help={__('Read by screen readers when the layer is a link or carries meaning. Leave empty for decoration.', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={80} value={layer.label ?? ''} onChange={(event) => set(['label'], event.target.value.replace(/[<>]/g, '') || undefined)} /></Row>}
			{layer.type !== 'icon' && layer.type !== 'shape' && <Row label={__('Name in the layer list', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={80} value={layer.label ?? ''} placeholder={layerTypeName(layer.type)} onChange={(event) => set(['label'], event.target.value.replace(/[<>]/g, '') || undefined)} /></Row>}
		</Group>

		{!isGroup && <Group title={__('Click action', 'merck-del-moro-scene-slider')}>
			<Row label={__('When clicked', 'merck-del-moro-scene-slider')}><Select value={actionKind} onChange={(value) => set(['action'], value === 'none' ? undefined : { ...layer.action, kind: value })} options={[{ value: 'none', label: __('Nothing', 'merck-del-moro-scene-slider') }, { value: 'link', label: __('Open a link', 'merck-del-moro-scene-slider') }, { value: 'next', label: __('Next slide', 'merck-del-moro-scene-slider') }, { value: 'prev', label: __('Previous slide', 'merck-del-moro-scene-slider') }, { value: 'slide', label: __('Go to a slide', 'merck-del-moro-scene-slider') }]} /></Row>
			{actionKind === 'link' && <>
				<Row label={__('Link', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={2048} value={layer.action?.href ?? ''} placeholder="/shop, #section, https://…" onChange={(event) => set(['action', 'href'], event.target.value.trim() || undefined)} /></Row>
				<Toggle label={__('Open in a new tab', 'merck-del-moro-scene-slider')} checked={Boolean(layer.action?.newTab)} onChange={(value) => set(['action', 'newTab'], value || undefined)} />
			</>}
			{actionKind === 'slide' && <Row label={__('Slide', 'merck-del-moro-scene-slider')}><Select value={String(layer.action?.slide ?? 0)} onChange={(value) => set(['action', 'slide'], Number(value ?? 0))} options={doc.slides.map((item, i) => ({ value: String(i), label: `${i + 1}. ${item.label || __('Slide', 'merck-del-moro-scene-slider')}` }))} /></Row>}
		</Group>}

		<Group title={__('Position and size', 'merck-del-moro-scene-slider')}>
			<p className="mdsc-help mdsc-note">{parent
				? sprintf(__('Drag the layer on the stage, or type values in %% of the group “%1$s”. They apply to the %2$s view and smaller screens that have no value of their own.', 'merck-del-moro-scene-slider'), layerName(parent), deviceName)
				: sprintf(__('Drag the layer on the stage, or type values. They apply to the %s view and smaller screens that have no value of their own.', 'merck-del-moro-scene-slider'), deviceName)}</p>
			<Row label={__('Measure the position from', 'merck-del-moro-scene-slider')} device={device} help={__('A layer measured from the right or the bottom stays at that edge when the stage gets wider or taller.', 'merck-del-moro-scene-slider')}>
				<div className="mdsc-seg-pair">
					<Segmented label={__('Horizontally from', 'merck-del-moro-scene-slider')} value={fromRight ? 'right' : 'left'} options={[['left', optionName('left')], ['right', optionName('right')]]} onChange={anchorX} />
					<Segmented label={__('Vertically from', 'merck-del-moro-scene-slider')} value={fromBottom ? 'bottom' : 'top'} options={[['top', optionName('top')], ['bottom', optionName('bottom')]]} onChange={anchorY} />
				</div>
			</Row>
			<div className="mdsc-two">
				<Row label={fromRight ? optionName('right') : optionName('left')} device={device} onReset={own && device !== 'desktop' ? () => set(['position', device], undefined) : undefined}><Num value={own?.x} placeholder={position.x} min={-50} max={150} step={0.5} unit="%" slider={false} onChange={(value) => { if (value === undefined) { if (device !== 'desktop') set(['position', device], undefined); return; } setPosition({ x: value }); }} /></Row>
				<Row label={fromBottom ? optionName('bottom') : optionName('top')} device={device}><Num value={own?.y} placeholder={position.y} min={-50} max={150} step={0.5} unit="%" slider={false} onChange={(value) => { if (value === undefined) { if (device !== 'desktop') set(['position', device], undefined); return; } setPosition({ y: value }); }} /></Row>
				<Row label={__('Width', 'merck-del-moro-scene-slider')} device={device} onReset={ownSize && device !== 'desktop' ? () => set(['size', device], undefined) : undefined}><Num value={ownSize?.w} placeholder={size.w} min={1} max={200} step={0.5} unit="%" slider={false} onChange={(value) => set(['size', device, 'w'], value)} /></Row>
				<Row label={__('Height', 'merck-del-moro-scene-slider')} device={device}><Num value={ownSize?.h} placeholder={size.h} min={1} max={200} step={0.5} unit="%" slider={false} onChange={(value) => set(['size', device, 'h'], value)} /></Row>
			</div>
			<Row label={__('Show on', 'merck-del-moro-scene-slider')}>
				<div className="mdsc-devices">{(['desktop', 'laptop', 'tablet', 'mobile'] as Breakpoint[]).map((bp) => { const Icon = DEVICE_ICON[bp]; return <label key={bp} className={visibility[bp] ? 'is-on' : ''} title={optionName(bp)}><input type="checkbox" checked={visibility[bp]} onChange={(event) => { const next = { ...visibility, [bp]: event.target.checked }; set(['visibility'], Object.values(next).every(Boolean) ? undefined : next); }} /><Icon size={14} aria-hidden="true" /><span className="screen-reader-text">{optionName(bp)}</span></label>; })}</div>
			</Row>
			<Toggle label={__('Lock (cannot be dragged)', 'merck-del-moro-scene-slider')} checked={Boolean(layer.locked)} onChange={(value) => set(['locked'], value || undefined)} />
		</Group>

		<Group title={__('Style', 'merck-del-moro-scene-slider')}>
			{layer.type !== 'image' && layer.type !== 'shape' && !isGroup && <DeviceNum label={layer.type === 'icon' ? __('Icon size', 'merck-del-moro-scene-slider') : __('Font size', 'merck-del-moro-scene-slider')} value={layer.style?.fontSize} device={device} min={6} max={240} unit="px" onChange={(value) => set(['style', 'fontSize', device], value)} />}
			{textual && <>
				<div className="mdsc-two">
					<Row label={__('Weight', 'merck-del-moro-scene-slider')}><Select value={layer.style?.fontWeight} empty={__('Default', 'merck-del-moro-scene-slider')} onChange={(value) => set(['style', 'fontWeight'], value)} options={['300', '400', '500', '600', '700', '800', '900'].map((w) => ({ value: w, label: w }))} /></Row>
					<Row label={__('Font', 'merck-del-moro-scene-slider')}><Select value={layer.style?.fontFamily} empty={__('Theme font', 'merck-del-moro-scene-slider')} onChange={(value) => set(['style', 'fontFamily'], value)} options={fonts} /></Row>
					<Row label={__('Line height', 'merck-del-moro-scene-slider')}><Num value={layer.style?.lineHeight} min={0.7} max={3} step={0.05} slider={false} onChange={(value) => set(['style', 'lineHeight'], value)} /></Row>
					<Row label={__('Letter spacing', 'merck-del-moro-scene-slider')}><Num value={layer.style?.letterSpacing} min={-5} max={40} step={0.5} unit="px" slider={false} onChange={(value) => set(['style', 'letterSpacing'], value)} /></Row>
					<Row label={__('Letter case', 'merck-del-moro-scene-slider')}><Select value={layer.style?.textTransform} empty={__('As typed', 'merck-del-moro-scene-slider')} onChange={(value) => set(['style', 'textTransform'], value)} options={opts(['uppercase', 'lowercase', 'capitalize'])} /></Row>
					<Row label={__('Align', 'merck-del-moro-scene-slider')} device={device}><Select value={layer.style?.textAlign?.[device]} empty={byDevice(layer.style?.textAlign, device) ? sprintf(__('Inherited: %s', 'merck-del-moro-scene-slider'), optionName(byDevice(layer.style?.textAlign, device)!)) : optionName('left')} onChange={(value) => set(['style', 'textAlign', device], value)} options={opts(['left', 'center', 'right'])} /></Row>
				</div>
				<Toggle label={__('Italic', 'merck-del-moro-scene-slider')} checked={Boolean(layer.style?.italic)} onChange={(value) => set(['style', 'italic'], value || undefined)} />
				<Toggle label={__('Text shadow', 'merck-del-moro-scene-slider')} checked={Boolean(layer.style?.textShadow)} onChange={(value) => set(['style', 'textShadow'], value || undefined)} />
			</>}
			{layer.type !== 'image' && !isGroup && <Row label={layer.type === 'shape' ? __('Colour', 'merck-del-moro-scene-slider') : __('Text colour', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={layer.type === 'shape' ? layer.style?.backgroundColor : layer.style?.color} onChange={(value) => set(['style', layer.type === 'shape' ? 'backgroundColor' : 'color'], value)} /></Row>}
			{layer.type !== 'shape' && <Row label={__('Background', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={layer.style?.backgroundColor} onChange={(value) => set(['style', 'backgroundColor'], value)} /></Row>}
			<div className="mdsc-two">
				{!isGroup && <><Row label={__('Padding sides', 'merck-del-moro-scene-slider')}><Num value={layer.style?.paddingX} min={0} max={200} unit="px" slider={false} onChange={(value) => set(['style', 'paddingX'], value)} /></Row>
				<Row label={__('Padding top / bottom', 'merck-del-moro-scene-slider')}><Num value={layer.style?.paddingY} min={0} max={200} unit="px" slider={false} onChange={(value) => set(['style', 'paddingY'], value)} /></Row></>}
				<Row label={__('Corner radius', 'merck-del-moro-scene-slider')}><Num value={layer.style?.borderRadius} min={0} max={999} unit="px" slider={false} onChange={(value) => set(['style', 'borderRadius'], value)} /></Row>
				<Row label={__('Border', 'merck-del-moro-scene-slider')}><Num value={layer.style?.borderWidth} min={0} max={20} unit="px" slider={false} onChange={(value) => set(['style', 'borderWidth'], value)} /></Row>
			</div>
			{Boolean(get(['style', 'borderWidth'])) && <Row label={__('Border colour', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={layer.style?.borderColor} onChange={(value) => set(['style', 'borderColor'], value)} /></Row>}
			<Row label={__('Opacity', 'merck-del-moro-scene-slider')}><Num value={layer.style?.opacity} placeholder={1} min={0} max={1} step={0.05} onChange={(value) => set(['style', 'opacity'], value)} /></Row>
			<Row label={__('Rotation', 'merck-del-moro-scene-slider')}><Num value={layer.style?.rotate} placeholder={0} min={-360} max={360} unit="°" onChange={(value) => set(['style', 'rotate'], value || undefined)} /></Row>
			<Row label={__('Blur', 'merck-del-moro-scene-slider')}><Num value={layer.style?.blur} placeholder={0} min={0} max={30} unit="px" onChange={(value) => set(['style', 'blur'], value || undefined)} /></Row>
			<Row label={__('Shadow', 'merck-del-moro-scene-slider')}><Select value={layer.style?.shadow} empty={__('None', 'merck-del-moro-scene-slider')} onChange={(value) => set(['style', 'shadow'], value)} options={[{ value: 'sm', label: optionName('sm') }, { value: 'md', label: optionName('md') }, { value: 'lg', label: optionName('lg') }, { value: 'glow', label: __('Accent glow', 'merck-del-moro-scene-slider') }]} /></Row>
		</Group>

		{(layer.type === 'heading' || layer.type === 'text') && <Group title={__('Highlighted words', 'merck-del-moro-scene-slider')}>
			<p className="mdsc-help mdsc-note">{__('Words between *asterisks* stand out. Colour sweep turns the letters the highlight colour from left to right; underline and box draw in. All start after the layer appears.', 'merck-del-moro-scene-slider')}</p>
			<Row label={__('Style', 'merck-del-moro-scene-slider')}><Select value={layer.highlight?.style ?? 'none'} onChange={(value) => set(['highlight', 'style'], value === 'none' ? undefined : value)} options={[{ value: 'none', label: __('Accent colour', 'merck-del-moro-scene-slider') }, { value: 'color', label: __('Colour', 'merck-del-moro-scene-slider') }, { value: 'underline', label: __('Underline', 'merck-del-moro-scene-slider') }, { value: 'sweep', label: __('Colour sweep (text)', 'merck-del-moro-scene-slider') }, { value: 'box', label: __('Box', 'merck-del-moro-scene-slider') }]} /></Row>
			<Row label={layer.highlight?.style === 'box' ? __('Box colour', 'merck-del-moro-scene-slider') : __('Colour', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={layer.highlight?.color} onChange={(value) => set(['highlight', 'color'], value)} /></Row>
			{layer.highlight?.style === 'box' && <Row label={__('Text colour', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={layer.highlight?.textColor} onChange={(value) => set(['highlight', 'textColor'], value)} /></Row>}
		</Group>}

		<Group title={__('Animation', 'merck-del-moro-scene-slider')}>
			<p className="mdsc-help mdsc-note">{__('Times count from the moment the slide appears. Press Play above the stage to watch.', 'merck-del-moro-scene-slider')}</p>
			<Row label={__('Entrance', 'merck-del-moro-scene-slider')}><Select value={layer.animation?.in?.effect ?? 'none'} onChange={(value) => set(['animation', 'in'], value === 'none' ? undefined : { delay: 0, duration: 800, easing: 'easeOut', ...layer.animation?.in, effect: value })} options={opts(IN_EFFECTS)} /></Row>
			{layer.animation?.in && <div className="mdsc-two">
				<Row label={__('Starts after', 'merck-del-moro-scene-slider')}><Num value={layer.animation.in.delay} placeholder={0} min={0} max={60000} step={50} unit="ms" slider={false} onChange={(value) => set(['animation', 'in', 'delay'], value ?? 0)} /></Row>
				<Row label={__('Lasts', 'merck-del-moro-scene-slider')}><Num value={layer.animation.in.duration} placeholder={800} min={0} max={10000} step={50} unit="ms" slider={false} onChange={(value) => set(['animation', 'in', 'duration'], value ?? 800)} /></Row>
				<Row label={__('Easing', 'merck-del-moro-scene-slider')}><Select value={layer.animation.in.easing ?? 'easeOut'} onChange={(value) => set(['animation', 'in', 'easing'], value)} options={opts(EASINGS)} /></Row>
			</div>}
			<Row label={__('Loop while shown', 'merck-del-moro-scene-slider')}><Select value={layer.animation?.loop?.effect ?? 'none'} onChange={(value) => set(['animation', 'loop'], value === 'none' ? undefined : { duration: 2000, ...layer.animation?.loop, effect: value })} options={opts(LOOP_EFFECTS)} /></Row>
			{layer.animation?.loop && <Row label={__('Loop length', 'merck-del-moro-scene-slider')}><Num value={layer.animation.loop.duration} min={200} max={20000} step={100} unit="ms" slider={false} onChange={(value) => set(['animation', 'loop', 'duration'], value ?? 2000)} /></Row>}
			<Row label={__('Exit (as the slide leaves)', 'merck-del-moro-scene-slider')}><Select value={layer.animation?.out?.effect ?? 'none'} onChange={(value) => set(['animation', 'out'], value === 'none' ? undefined : { duration: 500, easing: 'easeIn', ...layer.animation?.out, effect: value })} options={opts(OUT_EFFECTS)} /></Row>
			{layer.animation?.out && <Row label={__('Exit length', 'merck-del-moro-scene-slider')}><Num value={layer.animation.out.duration} min={0} max={5000} step={50} unit="ms" slider={false} onChange={(value) => set(['animation', 'out', 'duration'], value ?? 500)} /></Row>}
		</Group>

		<Group title={sprintf(__('Keyframes (%1$d/%2$d)', 'merck-del-moro-scene-slider'), steps.length, LIMITS.steps)} initial={steps.length > 0}>
			<p className="mdsc-help mdsc-note">{__("Extra moves after the entrance. Each step moves the layer to its values: x / y in % of the layer's own size, scale, rotation and opacity.", 'merck-del-moro-scene-slider')}</p>
			{steps.map((step, i) => <div className="mdsc-ed-step" key={i}>
				<div className="mdsc-ed-step-head"><strong>{sprintf(__('Step %d', 'merck-del-moro-scene-slider'), i + 1)}</strong><button type="button" className="mdsc-icon-btn is-xs is-danger" title={__('Remove the step', 'merck-del-moro-scene-slider')} aria-label={__('Remove the step', 'merck-del-moro-scene-slider')} onClick={() => set(['animation', 'steps'], steps.filter((_, j) => j !== i), 'steps')}><Trash2 size={13} /></button></div>
				<div className="mdsc-two">
					<Row label={__('At', 'merck-del-moro-scene-slider')}><Num value={step.at} min={0} max={60000} step={50} unit="ms" slider={false} onChange={(value) => set(['animation', 'steps', i, 'at'], value ?? 0)} /></Row>
					<Row label={__('Lasts', 'merck-del-moro-scene-slider')}><Num value={step.duration} placeholder={600} min={50} max={20000} step={50} unit="ms" slider={false} onChange={(value) => set(['animation', 'steps', i, 'duration'], value)} /></Row>
					<Row label={__('Move x', 'merck-del-moro-scene-slider')}><Num value={step.x} placeholder={0} min={-500} max={500} unit="%" slider={false} onChange={(value) => set(['animation', 'steps', i, 'x'], value)} /></Row>
					<Row label={__('Move y', 'merck-del-moro-scene-slider')}><Num value={step.y} placeholder={0} min={-500} max={500} unit="%" slider={false} onChange={(value) => set(['animation', 'steps', i, 'y'], value)} /></Row>
					<Row label={__('Scale', 'merck-del-moro-scene-slider')}><Num value={step.scale} placeholder={1} min={0.05} max={10} step={0.05} slider={false} onChange={(value) => set(['animation', 'steps', i, 'scale'], value)} /></Row>
					<Row label={__('Rotate (2D)', 'merck-del-moro-scene-slider')}><Num value={step.rotate} placeholder={0} min={-1440} max={1440} unit="°" slider={false} onChange={(value) => set(['animation', 'steps', i, 'rotate'], value)} /></Row>
					<Row label={__('Opacity', 'merck-del-moro-scene-slider')}><Num value={step.opacity} placeholder={1} min={0} max={1} step={0.05} slider={false} onChange={(value) => set(['animation', 'steps', i, 'opacity'], value)} /></Row>
					<Row label={__('Easing', 'merck-del-moro-scene-slider')}><Select value={step.easing ?? 'easeInOut'} onChange={(value) => set(['animation', 'steps', i, 'easing'], value)} options={opts(EASINGS)} /></Row>
				</div>
			</div>)}
			<button type="button" className="mdsc-btn is-sm is-dashed" disabled={steps.length >= LIMITS.steps} onClick={() => {
				const last = steps[steps.length - 1];
				const start = last ? last.at + (last.duration ?? 600) + 200 : (layer.animation?.in?.delay ?? 0) + (layer.animation?.in?.duration ?? 0) + 600;
				set(['animation', 'steps'], [...steps, { at: start, duration: 600, easing: 'easeInOut', x: 0, y: -10, scale: 1, rotate: 0, opacity: 1 }], 'steps');
			}}><Plus size={14} aria-hidden="true" /> {__('Add a step', 'merck-del-moro-scene-slider')}</button>
		</Group>
	</>;
}

/**
 * The fields of a background: a slide's own, or (global) the slider's one behind every slide,
 * which has no Ken Burns (it stays still while the slides change).
 */
function BackgroundFields({ doc, bg, set, global = false }: { doc: SliderDocument; bg: SlideBackground; set: (path: Path, value: unknown) => void; global?: boolean }) {
	const kind = bg.kind ?? 'color';
	const kinds = [
		...(global ? [] : [{ value: 'none', label: doc.settings.background ? __('None (show the slider background)', 'merck-del-moro-scene-slider') : __('None (see-through)', 'merck-del-moro-scene-slider') }]),
		{ value: 'color', label: __('Colour', 'merck-del-moro-scene-slider') }, { value: 'gradient', label: __('Gradient', 'merck-del-moro-scene-slider') }, { value: 'image', label: __('Image', 'merck-del-moro-scene-slider') }, { value: 'video', label: __('Video (.mp4 / .webm)', 'merck-del-moro-scene-slider') },
	];
	return <>
		<Row label={__('Type', 'merck-del-moro-scene-slider')}><Select value={kind} onChange={(value) => set(['kind'], value)} options={kinds} /></Row>
		{(kind === 'color' || kind === 'image' || kind === 'video') && <Row label={kind === 'color' ? __('Colour', 'merck-del-moro-scene-slider') : __('Colour behind', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={bg.color} onChange={(value) => set(['color'], value)} /></Row>}
		{kind === 'gradient' && <>
			<Row label={__('From', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={bg.gradient?.from} onChange={(value) => set(['gradient'], { angle: 135, to: '#000000', ...bg.gradient, from: value ?? '#000000' })} /></Row>
			<Row label={__('To', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={bg.gradient?.to} onChange={(value) => set(['gradient'], { angle: 135, from: '#000000', ...bg.gradient, to: value ?? '#000000' })} /></Row>
			<Row label={__('Angle', 'merck-del-moro-scene-slider')}><Num value={bg.gradient?.angle} placeholder={135} min={0} max={360} unit="°" onChange={(value) => set(['gradient'], { from: '#000000', to: '#333333', ...bg.gradient, angle: value ?? 135 })} /></Row>
		</>}
		{kind === 'image' && <>
			<Row label={__('Image', 'merck-del-moro-scene-slider')}><MediaField value={bg.image} onChange={(value) => set(['image'], value)} /></Row>
			<Row label={__('Alternative text', 'merck-del-moro-scene-slider')} help={__('Leave empty for decorative pictures.', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={255} value={bg.imageAlt ?? ''} onChange={(event) => set(['imageAlt'], event.target.value || undefined)} /></Row>
		</>}
		{kind === 'video' && <Row label={__('Video file', 'merck-del-moro-scene-slider')} help={__('Plays muted and loops. Use a short, small file.', 'merck-del-moro-scene-slider')}><MediaField kind="video" value={bg.video} onChange={(value) => set(['video'], value)} /></Row>}
		{(kind === 'image' || kind === 'video') && <>
			<div className="mdsc-two">
				<Row label={__('Fit', 'merck-del-moro-scene-slider')}><Select value={bg.fit ?? 'cover'} onChange={(value) => set(['fit'], value)} options={[{ value: 'cover', label: __('Fill', 'merck-del-moro-scene-slider') }, { value: 'contain', label: __('Fit inside', 'merck-del-moro-scene-slider') }]} /></Row>
				<Row label={__('Focus', 'merck-del-moro-scene-slider')}><Select value={bg.position ?? 'center'} onChange={(value) => set(['position'], value)} options={opts(['center', 'top', 'bottom', 'left', 'right'])} /></Row>
			</div>
			{!global && <Row label={__('Slow zoom or pan (Ken Burns)', 'merck-del-moro-scene-slider')}><Select value={bg.kenBurns ?? 'none'} onChange={(value) => set(['kenBurns'], value)} options={[{ value: 'none', label: __('None', 'merck-del-moro-scene-slider') }, { value: 'zoomIn', label: __('Zoom in', 'merck-del-moro-scene-slider') }, { value: 'zoomOut', label: __('Zoom out', 'merck-del-moro-scene-slider') }, { value: 'panLeft', label: __('Pan left', 'merck-del-moro-scene-slider') }, { value: 'panRight', label: __('Pan right', 'merck-del-moro-scene-slider') }]} /></Row>}
			<Row label={__('Blur', 'merck-del-moro-scene-slider')}><Num value={bg.blur} placeholder={0} min={0} max={20} unit="px" onChange={(value) => set(['blur'], value)} /></Row>
		</>}
		{kind !== 'none' && <>
			<Row label={__('Overlay colour', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={bg.overlayColor} onChange={(value) => set(['overlayColor'], value)} /></Row>
			<Row label={__('Overlay strength', 'merck-del-moro-scene-slider')}><Num value={bg.overlayOpacity} placeholder={0} min={0} max={1} step={0.05} onChange={(value) => set(['overlayOpacity'], value)} /></Row>
		</>}
	</>;
}

function SlidePanel({ doc, slide, slideIndex, change }: Props) {
	const set = (path: Path, value: unknown, key = path.join('.')) => change((current) => mapSlide(current, slide.id, (item) => setIn(item, path, value)), `${slide.id}:${key}`);
	return <>
		<header className="mdsc-ed-panel-head"><div><strong>{sprintf(__('Slide %d', 'merck-del-moro-scene-slider'), slideIndex + 1)}</strong><small>{slide.label || sprintf(_n('%d layer', '%d layers', slide.layers.length, 'merck-del-moro-scene-slider'), slide.layers.length)}</small></div></header>
		<Group title={__('Slide', 'merck-del-moro-scene-slider')}>
			<Row label={__('Name', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={80} value={slide.label ?? ''} placeholder={sprintf(__('Slide %d', 'merck-del-moro-scene-slider'), slideIndex + 1)} onChange={(event) => set(['label'], event.target.value.replace(/[<>]/g, '') || undefined)} /></Row>
			<Row label={__('Shows for', 'merck-del-moro-scene-slider')} help={sprintf(__("Empty: the slider's %s s.", 'merck-del-moro-scene-slider'), ((doc.settings.delay ?? 6000) / 1000).toFixed(1))}><Num value={slide.duration} placeholder={doc.settings.delay ?? 6000} min={1000} max={60000} step={250} unit="ms" slider={false} onChange={(value) => set(['duration'], value)} /></Row>
			<Toggle label={__('Hide this slide', 'merck-del-moro-scene-slider')} help={__('Kept here, skipped for visitors.', 'merck-del-moro-scene-slider')} checked={Boolean(slide.hidden)} onChange={(value) => set(['hidden'], value || undefined)} />
			<Row label={__('Link for the whole slide', 'merck-del-moro-scene-slider')}><input className="mdsc-input" maxLength={2048} value={slide.link ?? ''} placeholder="/shop, https://…" onChange={(event) => set(['link'], event.target.value.trim() || undefined)} /></Row>
			{slide.link && <Toggle label={__('Open in a new tab', 'merck-del-moro-scene-slider')} checked={Boolean(slide.newTab)} onChange={(value) => set(['newTab'], value || undefined)} />}
		</Group>
		<Group title={__('Background', 'merck-del-moro-scene-slider')}>
			{doc.settings.background && <p className="mdsc-help mdsc-note">{__('This slider has a background behind every slide (Slider tab). Choose None to show it on this slide.', 'merck-del-moro-scene-slider')}</p>}
			<BackgroundFields doc={doc} bg={slide.background ?? {}} set={(path, value) => set(['background', ...path], value)} />
		</Group>
	</>;
}

function ModulePanel({ doc, device, change }: Props) {
	const s = doc.settings;
	const set = (path: Path, value: unknown, key = path.join('.')) => change((current) => ({ ...current, settings: setIn(current.settings, path, value) }), `settings:${key}`);
	const kind = s.kind ?? 'slider';
	return <>
		<header className="mdsc-ed-panel-head"><div><strong>{__('Slider settings', 'merck-del-moro-scene-slider')}</strong><small>{__('Apply to every slide', 'merck-del-moro-scene-slider')}</small></div></header>
		<Group title={__('Type and size', 'merck-del-moro-scene-slider')}>
			<Row label={__('Type', 'merck-del-moro-scene-slider')}><Select value={kind} onChange={(value) => set(['kind'], value)} options={[{ value: 'slider', label: __('Slider: one slide at a time', 'merck-del-moro-scene-slider') }, { value: 'carousel', label: __('Carousel: several items side by side', 'merck-del-moro-scene-slider') }, { value: 'hero', label: __('Hero scene: one slide, no navigation', 'merck-del-moro-scene-slider') }]} /></Row>
			<Row label={__('Width', 'merck-del-moro-scene-slider')}><Select value={s.layout ?? 'fullWidth'} onChange={(value) => set(['layout'], value)} options={[{ value: 'fullWidth', label: __('Full width of its container', 'merck-del-moro-scene-slider') }, { value: 'boxed', label: __('Boxed (up to a maximum width)', 'merck-del-moro-scene-slider') }, { value: 'auto', label: __('Auto (the column width)', 'merck-del-moro-scene-slider') }, { value: 'fullScreen', label: __('Full screen (window height)', 'merck-del-moro-scene-slider') }]} /></Row>
			{s.layout === 'boxed' && <Row label={__('Maximum width', 'merck-del-moro-scene-slider')}><Num value={s.maxWidth} placeholder={1240} min={320} max={2400} step={10} unit="px" onChange={(value) => set(['maxWidth'], value)} /></Row>}
			<DeviceNum label={s.layout === 'fullScreen' ? __('Height in the editor', 'merck-del-moro-scene-slider') : __('Height', 'merck-del-moro-scene-slider')} value={s.height} device={device} min={40} max={1600} step={10} unit="px" onChange={(value) => set(['height', device], value)} help={s.layout === 'fullScreen' ? __('Visitors see the full window height.', 'merck-del-moro-scene-slider') : undefined} />
			{s.layout === 'fullScreen' && <Row label={__('Leave for the site header', 'merck-del-moro-scene-slider')}><Num value={s.fullScreenOffset} placeholder={0} min={0} max={400} unit="px" onChange={(value) => set(['fullScreenOffset'], value)} /></Row>}
			{kind === 'carousel' && <>
				<DeviceNum label={__('Items visible', 'merck-del-moro-scene-slider')} value={s.itemsPerView} device={device} min={1} max={6} onChange={(value) => set(['itemsPerView', device], value)} />
				<DeviceNum label={__('Space between items', 'merck-del-moro-scene-slider')} value={s.gap} device={device} min={0} max={120} unit="px" onChange={(value) => set(['gap', device], value)} />
			</>}
			<div className="mdsc-two">
				<Row label={__('Corner radius', 'merck-del-moro-scene-slider')}><Num value={s.borderRadius} placeholder={0} min={0} max={80} unit="px" slider={false} onChange={(value) => set(['borderRadius'], value)} /></Row>
				<Row label={__('Shadow', 'merck-del-moro-scene-slider')}><Select value={s.shadow ?? 'none'} onChange={(value) => set(['shadow'], value)} options={opts(['none', 'sm', 'md', 'lg'])} /></Row>
			</div>
		</Group>
		<Group title={__('Background for all slides', 'merck-del-moro-scene-slider')}>
			<p className="mdsc-help">{__('One background behind every slide. It stays still while the slides change, and shows on slides whose own background is None.', 'merck-del-moro-scene-slider')}</p>
			<Toggle label={__('Use a background behind every slide', 'merck-del-moro-scene-slider')} checked={Boolean(s.background)} onChange={(value) => set(['background'], value ? { kind: 'color', color: s.backgroundColor ?? '#111111' } : undefined)} />
			{s.background && <>
				<BackgroundFields doc={doc} bg={s.background} set={(path, value) => set(['background', ...path], value)} global />
				<button type="button" className="mdsc-btn is-sm is-block" onClick={() => change((current) => ({ ...current, slides: current.slides.map((item) => ({ ...item, background: { kind: 'none' } })) }), 'settings:all-see-through')}>{__('Show it on every slide', 'merck-del-moro-scene-slider')}</button>
				<p className="mdsc-help">{__("Sets every slide's own background to None. Undo (Ctrl+Z) brings them back.", 'merck-del-moro-scene-slider')}</p>
			</>}
			<Row label={__('Base colour', 'merck-del-moro-scene-slider')} help={__('Under everything, while images load.', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={s.backgroundColor} onChange={(value) => set(['backgroundColor'], value)} /></Row>
		</Group>
		<Group title={__('Layer area', 'merck-del-moro-scene-slider')}>
			<p className="mdsc-help">{__("Keep the layers in a centred box, like your theme's content width, while backgrounds stay edge to edge. Layer positions and sizes are measured in this box (the dashed outline on the stage).", 'merck-del-moro-scene-slider')}</p>
			<Row label={__('Content width', 'merck-del-moro-scene-slider')} help={__('Empty: the layers use the whole width.', 'merck-del-moro-scene-slider')}><Num value={s.contentWidth} min={320} max={2400} step={10} unit="px" onChange={(value) => set(['contentWidth'], value)} /></Row>
			<DeviceNum label={__('Space at the sides', 'merck-del-moro-scene-slider')} value={s.contentPadding} device={device} min={0} max={200} unit="px" onChange={(value) => set(['contentPadding', device], value)} help={__('The least space between the layers and the edges of the screen.', 'merck-del-moro-scene-slider')} />
		</Group>
		{kind !== 'hero' && <Group title={__('Playback', 'merck-del-moro-scene-slider')}>
			<Toggle label={__('Play automatically', 'merck-del-moro-scene-slider')} checked={s.autoplay !== false} onChange={(value) => set(['autoplay'], value)} />
			<Row label={__('Each slide shows for', 'merck-del-moro-scene-slider')}><Num value={s.delay} placeholder={6000} min={1000} max={60000} step={250} unit="ms" slider={false} onChange={(value) => set(['delay'], value)} /></Row>
			<Toggle label={__('Pause while the pointer is over it', 'merck-del-moro-scene-slider')} checked={s.pauseOnHover !== false} onChange={(value) => set(['pauseOnHover'], value)} />
			<Toggle label={__('Loop back to the start', 'merck-del-moro-scene-slider')} checked={s.loop !== false} onChange={(value) => set(['loop'], value)} />
			{kind === 'slider' && <Row label={__('Transition', 'merck-del-moro-scene-slider')}><Select value={s.transition ?? 'slide'} onChange={(value) => set(['transition'], value)} options={opts(TRANSITIONS)} /></Row>}
			<Row label={__('Transition length', 'merck-del-moro-scene-slider')}><Num value={s.transitionSpeed} placeholder={800} min={100} max={4000} step={50} unit="ms" onChange={(value) => set(['transitionSpeed'], value)} /></Row>
			<Toggle label={__('Swipe and drag', 'merck-del-moro-scene-slider')} checked={s.swipe !== false} onChange={(value) => set(['swipe'], value)} />
			<Toggle label={__('Arrow keys', 'merck-del-moro-scene-slider')} checked={s.keyboard !== false} onChange={(value) => set(['keyboard'], value)} />
		</Group>}
		{kind !== 'hero' && <Group title={__('Navigation', 'merck-del-moro-scene-slider')}>
			<Toggle label={__('Arrows', 'merck-del-moro-scene-slider')} checked={s.arrows !== false} onChange={(value) => set(['arrows'], value)} />
			{s.arrows !== false && <Row label={__('Arrow style', 'merck-del-moro-scene-slider')}><Select value={s.arrowStyle ?? 'round'} onChange={(value) => set(['arrowStyle'], value)} options={opts(['round', 'square', 'minimal'])} /></Row>}
			<Row label={__('Bullets', 'merck-del-moro-scene-slider')}><Select value={s.bullets ?? 'dots'} onChange={(value) => set(['bullets'], value)} options={opts(['none', 'dots', 'lines', 'numbers'])} /></Row>
			{kind === 'slider' && <Toggle label={__('Thumbnails under the slides', 'merck-del-moro-scene-slider')} checked={Boolean(s.thumbnails)} onChange={(value) => set(['thumbnails'], value)} />}
			<Toggle label={__('Progress bar', 'merck-del-moro-scene-slider')} checked={Boolean(s.progressBar)} onChange={(value) => set(['progressBar'], value)} />
			<Row label={__('Accent colour', 'merck-del-moro-scene-slider')} help={__('Arrows, bullets and the progress bar.', 'merck-del-moro-scene-slider')}><ColorField doc={doc} value={s.accentColor} onChange={(value) => set(['accentColor'], value)} /></Row>
		</Group>}
		<Group title={__('Scrolling', 'merck-del-moro-scene-slider')}>
			<Row label={__('Scroll effect', 'merck-del-moro-scene-slider')} help={s.scrollEffect === 'pin' ? __('The slider stays on screen while visitors scroll; each screen of scrolling shows the next slide. Autoplay is off.', 'merck-del-moro-scene-slider') : undefined}><Select value={s.scrollEffect ?? 'none'} onChange={(value) => set(['scrollEffect'], value)} options={[{ value: 'none', label: __('None', 'merck-del-moro-scene-slider') }, { value: 'parallax', label: __('Parallax background', 'merck-del-moro-scene-slider') }, { value: 'pin', label: __('Pin and scroll through slides', 'merck-del-moro-scene-slider') }]} /></Row>
		</Group>
	</>;
}
