// Scene Slider › Sliders: every slider, with where each one is placed. Create one from a template
// (or import a file), then edit it in the full-screen editor. Pages show a slider with the block,
// the [mdscene] shortcode or the Elementor widget, which store only its id.
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import type { FormEvent } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Check, Copy, Download, ExternalLink, Heart, Eye, EyeOff, FileUp, GalleryHorizontal, Globe, Layers, LayoutTemplate, Loader2, PencilRuler, Plus, RefreshCw, Search, Settings, Sparkles, Trash2, X } from 'lucide-react';
import { TEMPLATES } from '../../shared/templates';
import type { SliderDocument } from '../../shared/types';
import { api, env, type ApiError, type SliderItem } from '../api';
import { MiniPreview, confirmDialog, notify } from '../ui';

type Filter = 'all' | 'published' | 'draft' | 'unused';

const kindLabel = (kind: string) => (kind === 'carousel' ? __('Carousel', 'merck-del-moro-scene-slider') : kind === 'hero' ? __('Hero scene', 'merck-del-moro-scene-slider') : __('Slider', 'merck-del-moro-scene-slider'));
const layoutLabel = (layout: string) => (layout === 'fullScreen' ? __('Full screen', 'merck-del-moro-scene-slider') : layout === 'boxed' ? __('Boxed', 'merck-del-moro-scene-slider') : layout === 'auto' ? __('Auto width', 'merck-del-moro-scene-slider') : __('Full width', 'merck-del-moro-scene-slider'));
const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** The file format of an exported slider. */
type ExportFile = { format: 'merck-del-moro-scene-slider'; version: 1; name: string; document: SliderDocument };

function download(name: string, data: unknown) {
	const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `${name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'slider'}.mdscene.json`;
	document.body.append(a);
	a.click();
	a.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SliderList({ initialCreate, onOpen }: { initialCreate: boolean; onOpen: (id: number) => void }) {
	const [sliders, setSliders] = useState<SliderItem[] | null>(null);
	const [error, setError] = useState('');
	const [filter, setFilter] = useState<Filter>('all');
	const [query, setQuery] = useState('');
	const [creating, setCreating] = useState(initialCreate);
	const [refreshing, setRefreshing] = useState(false);
	const fileInput = useRef<HTMLInputElement>(null);

	const load = async () => {
		setRefreshing(true);
		try { const { sliders: list } = await api.list(); setSliders(list); setError(''); } catch (err) { setError((err as Error).message); } finally { setRefreshing(false); }
	};
	useEffect(() => { void load(); }, []);
	useEffect(() => { setCreating(initialCreate); }, [initialCreate]);

	const list = sliders ?? [];
	const matches = (item: SliderItem, which: Filter) => which === 'all' || (which === 'unused' ? !item.usedOn.length : item.status === which);
	const term = query.trim().toLowerCase();
	const shown = list.filter((item) => matches(item, filter) && (!term || item.name.toLowerCase().includes(term) || item.shortcode.includes(term)));
	const count = (which: Filter) => list.filter((item) => matches(item, which)).length;
	const live = list.filter((item) => item.status === 'published' && item.usedOn.some((place) => place.live)).length;

	const importFile = async (file: File) => {
		try {
			const data = JSON.parse(await file.text()) as Partial<ExportFile> | SliderDocument;
			const doc = ('document' in data && data.document ? data.document : data) as SliderDocument;
			if (!doc || !Array.isArray(doc.slides)) throw new Error(__('This file is not a Scene Slider export.', 'merck-del-moro-scene-slider'));
			const name = 'name' in data && typeof data.name === 'string' && data.name ? data.name : file.name.replace(/\.mdscene\.json$|\.json$/i, '');
			const { slider } = await api.create(name.slice(0, 120), doc);
			notify(sprintf(__('Imported "%s".', 'merck-del-moro-scene-slider'), slider.name), 'success');
			await load();
		} catch (err) {
			notify(sprintf(__('Could not import the file: %s', 'merck-del-moro-scene-slider'), (err as ApiError).message), 'error');
		}
	};

	return <div className="mdsc-admin mdsc-list">
		<header className="mdsc-hero">
			<div className="mdsc-hero-brand">
				<span className="mdsc-logo" aria-hidden="true" />
				<div>
					<p className="mdsc-eyebrow">{__('Merck Del Moro - Scene Slider', 'merck-del-moro-scene-slider')}{env.version && <span className="mdsc-version">v{env.version}</span>}</p>
					<h1 className="mdsc-hero-title">{__('Sliders', 'merck-del-moro-scene-slider')}</h1>
					<p className="mdsc-hero-text">{__('Design animated sliders, carousels and hero scenes, then place them with the block, the shortcode or Elementor.', 'merck-del-moro-scene-slider')}</p>
				</div>
			</div>
			<div className="mdsc-hero-actions">
				{env.donateUrl && <a className="mdsc-btn is-ghost mdsc-donate" href={env.donateUrl} target="_blank" rel="noopener noreferrer" title={__('Merck Del Moro - Scene Slider is free. Donations keep it updated.', 'merck-del-moro-scene-slider')}><Heart size={15} aria-hidden="true" /> {__('Donate', 'merck-del-moro-scene-slider')}</a>}
				{env.settingsUrl && <a className="mdsc-btn is-ghost" href={env.settingsUrl}><Settings size={15} aria-hidden="true" /> {__('Settings', 'merck-del-moro-scene-slider')}</a>}
				<button type="button" className="mdsc-btn is-ghost" onClick={() => fileInput.current?.click()}><FileUp size={15} aria-hidden="true" /> {__('Import', 'merck-del-moro-scene-slider')}</button>
				<input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importFile(file); }} />
				<button type="button" className="mdsc-btn is-primary is-lg" onClick={() => setCreating(!creating)} aria-expanded={creating}><Plus size={16} aria-hidden="true" /> {__('New slider', 'merck-del-moro-scene-slider')}</button>
			</div>
		</header>

		<div className="mdsc-kpis">
			<Kpi icon={GalleryHorizontal} label={__('Sliders', 'merck-del-moro-scene-slider')} value={list.length} />
			<Kpi icon={Globe} tone="green" label={__('Published', 'merck-del-moro-scene-slider')} value={count('published')} />
			<Kpi icon={Eye} tone="blue" label={__('Live on pages', 'merck-del-moro-scene-slider')} value={live} />
			<Kpi icon={EyeOff} tone="amber" label={__('Not placed yet', 'merck-del-moro-scene-slider')} value={count('unused')} />
		</div>

		{creating && <CreatePanel onCancel={() => setCreating(false)} onCreated={(id) => onOpen(id)} />}

		<section className="mdsc-panel">
			<div className="mdsc-toolbar">
				<div className="mdsc-tabs" role="tablist" aria-label={__('Filter sliders', 'merck-del-moro-scene-slider')}>
					{([['all', __('All', 'merck-del-moro-scene-slider')], ['published', __('Published', 'merck-del-moro-scene-slider')], ['draft', __('Drafts', 'merck-del-moro-scene-slider')], ['unused', __('Not placed', 'merck-del-moro-scene-slider')]] as [Filter, string][]).map(([id, label]) => (
						<button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? 'is-on' : ''} onClick={() => setFilter(id)}>{label}<span className="mdsc-count">{count(id)}</span></button>
					))}
				</div>
				<div className="mdsc-toolbar-end">
					<label className="mdsc-search"><Search size={14} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={__('Search sliders', 'merck-del-moro-scene-slider')} aria-label={__('Search sliders', 'merck-del-moro-scene-slider')} /></label>
					<button type="button" className="mdsc-icon-btn is-bordered" onClick={() => void load()} title={__('Refresh', 'merck-del-moro-scene-slider')} aria-label={__('Refresh', 'merck-del-moro-scene-slider')}><RefreshCw size={15} className={refreshing ? 'mdsc-spin' : ''} /></button>
				</div>
			</div>
			{error && <div className="mdsc-alert is-error" role="alert">{error}</div>}
			{sliders === null && !error
				? <div className="mdsc-grid">{[0, 1, 2].map((i) => <div key={i} className="mdsc-card is-skeleton"><div className="mdsc-sk mdsc-sk-cover" /><div className="mdsc-card-body"><div className="mdsc-sk mdsc-sk-line" /><div className="mdsc-sk mdsc-sk-line is-short" /></div></div>)}</div>
				: shown.length
					? <div className="mdsc-grid">{shown.map((item) => <SliderCard key={item.id} item={item} onOpen={onOpen} onChanged={load} />)}</div>
					: <Empty hasAny={list.length > 0} onCreate={() => setCreating(true)} />}
		</section>
	</div>;
}

function Kpi({ icon: Icon, label, value, tone = 'violet' }: { icon: typeof Globe; label: string; value: number; tone?: 'violet' | 'green' | 'blue' | 'amber' }) {
	return <div className={`mdsc-kpi is-${tone}`}><span className="mdsc-kpi-icon"><Icon size={18} aria-hidden="true" /></span><div><strong>{value}</strong><span>{label}</span></div></div>;
}

function Empty({ hasAny, onCreate }: { hasAny: boolean; onCreate: () => void }) {
	if (hasAny) return <div className="mdsc-empty-state"><Search size={28} aria-hidden="true" /><h3>{__('No sliders match', 'merck-del-moro-scene-slider')}</h3><p>{__('Try another search or filter.', 'merck-del-moro-scene-slider')}</p></div>;
	return <div className="mdsc-empty-state is-welcome">
		<span className="mdsc-empty-art" aria-hidden="true"><Sparkles size={30} /></span>
		<h3>{__('Create your first slider', 'merck-del-moro-scene-slider')}</h3>
		<p>{__('Start from a ready-made template, change anything you like, publish, and place it anywhere.', 'merck-del-moro-scene-slider')}</p>
		<button type="button" className="mdsc-btn is-primary is-lg" onClick={onCreate}><Plus size={16} aria-hidden="true" /> {__('New slider', 'merck-del-moro-scene-slider')}</button>
		<ol className="mdsc-steps">
			<li><strong>{__('Block editor', 'merck-del-moro-scene-slider')}</strong><span>{__('Add the “Merck Del Moro - Scene Slider” block.', 'merck-del-moro-scene-slider')}</span></li>
			<li><strong>{__('Shortcode', 'merck-del-moro-scene-slider')}</strong><span><code>[mdscene id="1"]</code></span></li>
			<li><strong>{__('Elementor', 'merck-del-moro-scene-slider')}</strong><span>{__('Drag in the “Merck Del Moro - Scene Slider” widget.', 'merck-del-moro-scene-slider')}</span></li>
		</ol>
	</div>;
}

function CreatePanel({ onCancel, onCreated }: { onCancel: () => void; onCreated: (id: number) => void }) {
	const templates = useMemo(() => TEMPLATES(), []);
	// One built document per template, so the previews stand still while you choose.
	const previews = useMemo(() => Object.fromEntries(templates.map((template) => [template.id, template.build(env.assetsUrl)])), [templates]);
	const [name, setName] = useState('');
	const [templateId, setTemplateId] = useState(templates[0].id);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const template = templates.find((item) => item.id === templateId) ?? templates[0];
		setBusy(true); setError('');
		try {
			const { slider } = await api.create(name.trim() || template.name, template.build(env.assetsUrl));
			onCreated(slider.id);
		} catch (err) { setError((err as Error).message); setBusy(false); }
	};
	return <section className="mdsc-panel mdsc-create">
		<header className="mdsc-panel-head">
			<div><h2><LayoutTemplate size={18} aria-hidden="true" /> {__('New slider', 'merck-del-moro-scene-slider')}</h2><p>{__('Start from a template; everything in it can be changed. New sliders are drafts until you publish them.', 'merck-del-moro-scene-slider')}</p></div>
			<button type="button" className="mdsc-icon-btn" onClick={onCancel} aria-label={__('Close', 'merck-del-moro-scene-slider')}><X size={16} /></button>
		</header>
		<form onSubmit={submit} className="mdsc-create-form">
			<fieldset className="mdsc-templates">
				<legend className="screen-reader-text">{__('Template', 'merck-del-moro-scene-slider')}</legend>
				{templates.map((template) => <label key={template.id} className={`mdsc-template${templateId === template.id ? ' is-on' : ''}`}>
					<input type="radio" name="mdsc-template" value={template.id} checked={templateId === template.id} onChange={() => setTemplateId(template.id)} />
					<MiniPreview doc={previews[template.id]} className="mdsc-template-preview" />
					<span className="mdsc-template-text"><strong>{template.name}</strong><small>{template.description}</small></span>
					<span className="mdsc-template-check" aria-hidden="true"><Check size={13} /></span>
				</label>)}
			</fieldset>
			<div className="mdsc-create-foot">
				<label className="mdsc-field is-inline"><span>{__('Name', 'merck-del-moro-scene-slider')}</span><input className="mdsc-input" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder={__('Home hero (the template name when empty)', 'merck-del-moro-scene-slider')} /></label>
				<div className="mdsc-create-actions">
					<button type="button" className="mdsc-btn" onClick={onCancel}>{__('Cancel', 'merck-del-moro-scene-slider')}</button>
					<button type="submit" className="mdsc-btn is-primary" disabled={busy}>{busy ? <Loader2 size={15} className="mdsc-spin" aria-hidden="true" /> : <PencilRuler size={15} aria-hidden="true" />} {busy ? __('Creating…', 'merck-del-moro-scene-slider') : __('Create and open the editor', 'merck-del-moro-scene-slider')}</button>
				</div>
			</div>
			{error && <div className="mdsc-alert is-error" role="alert">{error}</div>}
		</form>
	</section>;
}

function SliderCard({ item, onOpen, onChanged }: { item: SliderItem; onOpen: (id: number) => void; onChanged: () => Promise<void> }) {
	const [busy, setBusy] = useState(false);
	const [copied, setCopied] = useState(false);
	const published = item.status === 'published';
	const act = async (action: () => Promise<unknown>, done: string) => {
		setBusy(true);
		try { await action(); notify(done, 'success'); await onChanged(); } catch (err) { notify((err as Error).message, 'error'); } finally { setBusy(false); }
	};
	const remove = async () => {
		const places = item.usedOn.map((place) => place.title);
		const ok = await confirmDialog({
			title: sprintf(__('Delete “%s”?', 'merck-del-moro-scene-slider'), item.name),
			message: <>
				<p>{__('This cannot be undone.', 'merck-del-moro-scene-slider')}</p>
				{places.length > 0 && <><p>{_n('It is placed on this page, which will show nothing in its place:', 'It is placed on these pages, which will show nothing in its place:', places.length, 'merck-del-moro-scene-slider')}</p><ul className="mdsc-modal-list">{places.map((title, i) => <li key={i}>{title}</li>)}</ul></>}
			</>,
			confirmLabel: __('Delete slider', 'merck-del-moro-scene-slider'),
			danger: true,
		});
		if (ok) await act(() => api.remove(item.id), sprintf(__('Deleted “%s”.', 'merck-del-moro-scene-slider'), item.name));
	};
	const unpublish = async () => {
		const ok = await confirmDialog({ title: sprintf(__('Take “%s” offline?', 'merck-del-moro-scene-slider'), item.name), message: <p>{__('Pages using it show nothing in its place until it is published again.', 'merck-del-moro-scene-slider')}</p>, confirmLabel: __('Unpublish', 'merck-del-moro-scene-slider') });
		if (ok) await act(() => api.unpublish(item.id), __('Taken offline.', 'merck-del-moro-scene-slider'));
	};
	const copy = () => { void navigator.clipboard?.writeText(item.shortcode).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); };
	const exportSlider = async () => {
		try { const { slider } = await api.get(item.id); download(slider.name, { format: 'merck-del-moro-scene-slider', version: 1, name: slider.name, document: slider.draft } satisfies ExportFile); } catch (err) { notify((err as Error).message, 'error'); }
	};
	const livePlace = item.usedOn.find((place) => place.live && place.viewUrl);
	return <article className={`mdsc-card${published ? ' is-published' : ''}`}>
		<button type="button" className="mdsc-card-cover" onClick={() => onOpen(item.id)} aria-label={sprintf(__('Edit %s', 'merck-del-moro-scene-slider'), item.name)}>
			<MiniPreview doc={item.summary.preview} />
			<span className="mdsc-card-top">
				<span className={`mdsc-status${published ? ' is-live' : ''}`}><span aria-hidden="true" />{published ? __('Published', 'merck-del-moro-scene-slider') : __('Draft', 'merck-del-moro-scene-slider')}</span>
				<span className="mdsc-chip"><Layers size={12} aria-hidden="true" /> {sprintf(_n('%d slide', '%d slides', item.summary.slides, 'merck-del-moro-scene-slider'), item.summary.slides)}</span>
			</span>
			<span className="mdsc-card-open"><PencilRuler size={14} aria-hidden="true" /> {__('Open the editor', 'merck-del-moro-scene-slider')}</span>
		</button>
		<div className="mdsc-card-body">
			<h3 className="mdsc-card-name" title={item.name}>{item.name}</h3>
			<button type="button" className={`mdsc-shortcode${copied ? ' is-done' : ''}`} onClick={copy} title={__('Copy the shortcode', 'merck-del-moro-scene-slider')}>
				<code>{item.shortcode}</code>{copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}<span className="screen-reader-text">{copied ? __('Copied', 'merck-del-moro-scene-slider') : __('Copy the shortcode', 'merck-del-moro-scene-slider')}</span>
			</button>
			<dl className="mdsc-facts">
				<div><dt>{__('Type', 'merck-del-moro-scene-slider')}</dt><dd>{kindLabel(item.summary.kind)} · {layoutLabel(item.summary.layout)}</dd></div>
				<div><dt>{__('Edited', 'merck-del-moro-scene-slider')}</dt><dd>{formatDate(item.updatedAt)}{item.editedBy && <span className="mdsc-muted"> · {item.editedBy}</span>}</dd></div>
				<div><dt>{__('Used on', 'merck-del-moro-scene-slider')}</dt><dd>{item.usedOn.length
					? item.usedOn.slice(0, 4).map((place, i) => <span key={`${place.id}-${place.via}`}>{i > 0 && ', '}{place.editUrl ? <a href={place.editUrl}>{place.title}</a> : place.title}{!place.live && <span className="mdsc-muted"> ({__('draft', 'merck-del-moro-scene-slider')})</span>}</span>)
					: <span className="mdsc-muted">{__('Not placed on a page yet', 'merck-del-moro-scene-slider')}</span>}
				{item.usedOn.length > 4 && <span className="mdsc-muted"> {sprintf(__('+%d more', 'merck-del-moro-scene-slider'), item.usedOn.length - 4)}</span>}</dd></div>
			</dl>
		</div>
		<footer className="mdsc-card-actions">
			<div className="mdsc-card-actions-main">
				<button type="button" className="mdsc-btn is-primary is-sm" onClick={() => onOpen(item.id)}><PencilRuler size={13} aria-hidden="true" /> {__('Edit', 'merck-del-moro-scene-slider')}</button>
				{published
					? <button type="button" className="mdsc-btn is-sm" disabled={busy} onClick={() => void unpublish()}>{__('Unpublish', 'merck-del-moro-scene-slider')}</button>
					: <button type="button" className="mdsc-btn is-sm" disabled={busy} onClick={() => void act(() => api.publish(item.id), __('Published.', 'merck-del-moro-scene-slider'))}>{__('Publish', 'merck-del-moro-scene-slider')}</button>}
			</div>
			<div className="mdsc-card-actions-icons">
				{livePlace?.viewUrl && <a className="mdsc-icon-btn" href={livePlace.viewUrl} target="_blank" rel="noreferrer" title={__('See it live', 'merck-del-moro-scene-slider')} aria-label={__('See it live', 'merck-del-moro-scene-slider')}><ExternalLink size={15} /></a>}
				<button type="button" className="mdsc-icon-btn" disabled={busy} title={__('Duplicate', 'merck-del-moro-scene-slider')} aria-label={__('Duplicate', 'merck-del-moro-scene-slider')} onClick={() => void act(() => api.duplicate(item.id), __('Duplicated.', 'merck-del-moro-scene-slider'))}><Copy size={15} /></button>
				<button type="button" className="mdsc-icon-btn" title={__('Export as a file', 'merck-del-moro-scene-slider')} aria-label={__('Export as a file', 'merck-del-moro-scene-slider')} onClick={() => void exportSlider()}><Download size={15} /></button>
				<button type="button" className="mdsc-icon-btn is-danger" disabled={busy} title={__('Delete', 'merck-del-moro-scene-slider')} aria-label={__('Delete', 'merck-del-moro-scene-slider')} onClick={() => void remove()}><Trash2 size={15} /></button>
			</div>
		</footer>
	</article>;
}
