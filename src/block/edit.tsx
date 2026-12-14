// The block's editor view: pick a slider, then see it as a still preview (the real player in its
// editing mode, so no timers run in the editor). The block saves only the slider's id; the page
// is drawn on the server (includes/class-mdscene-block.php).
import apiFetch from '@wordpress/api-fetch';
import { BlockControls, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { Button, ExternalLink, Notice, PanelBody, Placeholder, SelectControl, Spinner, TextControl, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useEffect, useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { MDSceneSlider } from '../shared/render';
import type { SliderDocument } from '../shared/types';
import { BlockIcon } from './icon';

type Option = { id: number; name: string; status: 'draft' | 'published' };
type Full = { id: number; name: string; status: 'draft' | 'published'; draft: SliderDocument; published: SliderDocument | null };
type Env = { adminUrl: string; labels: Record<string, string> };

declare global { interface Window { mdsceneBlock?: Env } }
const env: Env = window.mdsceneBlock ?? { adminUrl: '', labels: {} };
const editUrl = (id: number) => (env.adminUrl ? `${env.adminUrl}&slider=${id}` : '');
const newUrl = () => (env.adminUrl ? `${env.adminUrl}&new=1` : '');

/** Every slider (id, name, status), once per editor session. */
let optionsRequest: Promise<Option[]> | null = null;
function loadOptions(refresh = false): Promise<Option[]> {
	if (!optionsRequest || refresh) {
		optionsRequest = apiFetch<{ sliders: Option[] }>({ path: '/mdscene/v1/sliders/options' }).then((result) => result.sliders);
		optionsRequest.catch(() => { optionsRequest = null; });
	}
	return optionsRequest;
}

/** The player, still, inside the editor canvas (which may be an iframe). */
function Preview({ doc, label }: { doc: SliderDocument; label: string }) {
	const host = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const el = host.current;
		if (!el) return;
		const first = doc.slides.find((slide) => !slide.hidden) ?? doc.slides[0];
		let slider: MDSceneSlider | null = null;
		try {
			slider = new MDSceneSlider(el, { ...doc, settings: { ...doc.settings, scrollEffect: 'none' } }, { editing: true, selectedSlideId: first?.id, label, labels: env.labels });
		} catch { /* an unreadable document shows nothing */ }
		return () => slider?.destroy();
	}, [doc, label]);
	return <div ref={host} className="mdsc-block-preview" />;
}

export function Edit({ attributes, setAttributes }: { attributes: { sliderId?: number }; setAttributes: (next: { sliderId?: number }) => void }) {
	const sliderId = attributes.sliderId ?? 0;
	const blockProps = useBlockProps({ className: 'mdsc-block' });
	const [options, setOptions] = useState<Option[] | null>(null);
	const [optionsError, setOptionsError] = useState('');
	const [slider, setSlider] = useState<Full | null>(null);
	const [sliderError, setSliderError] = useState('');
	const [manualId, setManualId] = useState('');

	const refresh = (force = false) => {
		setOptionsError('');
		loadOptions(force).then(setOptions, (err: { message?: string }) => setOptionsError(err?.message || __('The sliders could not be loaded.', 'merck-del-moro-scene-slider')));
	};
	useEffect(() => { refresh(); }, []);
	useEffect(() => {
		setSlider(null);
		setSliderError('');
		if (!sliderId) return;
		let live = true;
		apiFetch<{ slider: Full }>({ path: `/mdscene/v1/sliders/${sliderId}` }).then(
			(result) => { if (live) setSlider(result.slider); },
			(err: { message?: string; code?: string }) => { if (live) setSliderError(err?.code === 'mdscene_not_found' ? __('This slider no longer exists. Choose another one.', 'merck-del-moro-scene-slider') : err?.message || __('The slider could not be loaded.', 'merck-del-moro-scene-slider')); },
		);
		return () => { live = false; };
	}, [sliderId]);

	const choices = [
		{ value: '0', label: __('— Choose a slider —', 'merck-del-moro-scene-slider') },
		...(options ?? []).map((item) => ({ value: String(item.id), label: item.status === 'published' ? item.name : sprintf(__('%s (draft)', 'merck-del-moro-scene-slider'), item.name) })),
	];
	const picker = <SelectControl __nextHasNoMarginBottom __next40pxDefaultSize label={__('Slider', 'merck-del-moro-scene-slider')} value={String(sliderId)} options={choices} onChange={(value: string) => setAttributes({ sliderId: Number(value) || 0 })} />;

	const sidebar = <InspectorControls>
		<PanelBody title={__('Slider', 'merck-del-moro-scene-slider')}>
			{options ? picker : optionsError ? <Notice status="warning" isDismissible={false}>{optionsError}</Notice> : <Spinner />}
			{sliderId > 0 && <p className="mdsc-block-shortcode">{__('Shortcode:', 'merck-del-moro-scene-slider')} <code>[mdscene id="{sliderId}"]</code></p>}
			<div className="mdsc-block-links">
				{sliderId > 0 && editUrl(sliderId) && <ExternalLink href={editUrl(sliderId)}>{__('Edit this slider', 'merck-del-moro-scene-slider')}</ExternalLink>}
				{env.adminUrl && <ExternalLink href={env.adminUrl}>{__('Manage sliders', 'merck-del-moro-scene-slider')}</ExternalLink>}
			</div>
		</PanelBody>
	</InspectorControls>;

	if (!sliderId) {
		return <div {...blockProps}>
			{sidebar}
			<Placeholder icon={<BlockIcon />} label={__('Merck Del Moro - Scene Slider', 'merck-del-moro-scene-slider')} instructions={__('Choose a slider to show here. Make and edit sliders in Scene Slider › Sliders.', 'merck-del-moro-scene-slider')} className="mdsc-block-placeholder">
				{options === null && !optionsError && <Spinner />}
				{optionsError && <div className="mdsc-block-manual">
					<Notice status="warning" isDismissible={false}>{optionsError}</Notice>
					<TextControl __nextHasNoMarginBottom __next40pxDefaultSize label={__('Slider id', 'merck-del-moro-scene-slider')} type="number" min={1} value={manualId} onChange={(value: string) => setManualId(value)} />
					<Button variant="primary" disabled={!(Number(manualId) > 0)} onClick={() => setAttributes({ sliderId: Number(manualId) })}>{__('Use this slider', 'merck-del-moro-scene-slider')}</Button>
				</div>}
				{options && options.length > 0 && <div className="mdsc-block-pick">{picker}</div>}
				{options && options.length === 0 && <p className="mdsc-block-empty">{__('You have no sliders yet.', 'merck-del-moro-scene-slider')}</p>}
				{options && <div className="mdsc-block-actions">
					{newUrl() && <Button variant={options.length ? 'secondary' : 'primary'} href={newUrl()} target="_blank" rel="noreferrer">{__('Create a slider', 'merck-del-moro-scene-slider')}</Button>}
					<Button variant="tertiary" onClick={() => refresh(true)}>{__('Refresh the list', 'merck-del-moro-scene-slider')}</Button>
				</div>}
			</Placeholder>
		</div>;
	}

	const doc = slider ? slider.published ?? slider.draft : null;
	return <div {...blockProps}>
		{sidebar}
		<BlockControls>
			<ToolbarGroup>
				<ToolbarButton onClick={() => setAttributes({ sliderId: 0 })}>{__('Replace', 'merck-del-moro-scene-slider')}</ToolbarButton>
				{editUrl(sliderId) && <ToolbarButton onClick={() => window.open(editUrl(sliderId), '_blank', 'noopener')}>{__('Edit slider', 'merck-del-moro-scene-slider')}</ToolbarButton>}
			</ToolbarGroup>
		</BlockControls>
		{sliderError
			? <Placeholder icon={<BlockIcon />} label={__('Merck Del Moro - Scene Slider', 'merck-del-moro-scene-slider')} instructions={sliderError}>
				{options ? <div className="mdsc-block-pick">{picker}</div> : null}
			</Placeholder>
			: !doc
				? <div className="mdsc-block-loading"><Spinner /></div>
				: <div className="mdsc-block-frame">
					<Preview doc={doc} label={slider!.name} />
					{slider!.status !== 'published' && <span className="mdsc-block-badge">{__('Draft: visitors see nothing here until it is published', 'merck-del-moro-scene-slider')}</span>}
				</div>}
	</div>;
}
