// The editor's timeline: one row per layer of the slide, with its entrance as a bar from
// "starts after" to its end, keyframe steps as marks and the loop as a stripe. Drag a bar to change
// when the layer enters; drag its right edge to change how long the entrance lasts.
import { useRef } from '@wordpress/element';
import type { CSSProperties, PointerEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import { groupChildren, slideDuration, topLayers, type Layer, type Slide, type SliderDocument } from '../../shared/types';
import { mapLayer } from './editorState';
import { layerName } from './names';

type Change = (next: (doc: SliderDocument) => SliderDocument, key?: string) => void;
const SNAP_MS = 50;

export function Timeline({ doc, slide, selectedLayerId, onSelect, change, playing, replay }: { doc: SliderDocument; slide: Slide; selectedLayerId: string | null; onSelect: (id: string) => void; change: Change; playing: boolean; replay: number }) {
	const total = Math.max(1000, slideDuration(doc, slide), ...slide.layers.map((layer) => Math.max((layer.animation?.in?.delay ?? 0) + (layer.animation?.in?.duration ?? 0), ...(layer.animation?.steps ?? []).map((step) => step.at + (step.duration ?? 600)))));
	const track = useRef<HTMLDivElement>(null);
	const drag = useRef<{ id: string; mode: 'move' | 'end'; startX: number; delay: number; duration: number; width: number } | null>(null);

	const begin = (event: PointerEvent, layer: Layer, mode: 'move' | 'end') => {
		if (!layer.animation?.in || !track.current) return;
		event.preventDefault();
		event.stopPropagation();
		onSelect(layer.id);
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		drag.current = { id: layer.id, mode, startX: event.clientX, delay: layer.animation.in.delay ?? 0, duration: layer.animation.in.duration ?? 800, width: track.current.getBoundingClientRect().width };
	};
	const move = (event: PointerEvent) => {
		const state = drag.current;
		if (!state) return;
		const ms = Math.round((((event.clientX - state.startX) / state.width) * total) / SNAP_MS) * SNAP_MS;
		change((current) => mapLayer(current, state.id, (layer) => {
			const input = layer.animation?.in;
			if (!input) return layer;
			const next = state.mode === 'move' ? { ...input, delay: Math.min(60000, Math.max(0, state.delay + ms)) } : { ...input, duration: Math.min(10000, Math.max(0, state.duration + ms)) };
			return { ...layer, animation: { ...layer.animation, in: next } };
		}), `timeline:${state.id}:${state.mode}`);
	};
	const end = () => { drag.current = null; };
	const pct = (ms: number) => `${Math.min(100, (ms / total) * 100)}%`;
	const ticks = Array.from({ length: Math.floor(total / 1000) + 1 }, (_, i) => i);

	return <section className="mdsc-ed-timeline" aria-label={__('Timeline', 'merck-del-moro-scene-slider')}>
		<div className="mdsc-ed-tl-head">
			<span>{__('Timeline', 'merck-del-moro-scene-slider')}</span>
			<div className="mdsc-ed-tl-ruler" ref={track}>
				{ticks.map((second) => <span key={second} style={{ left: pct(second * 1000) }}>{second}s</span>)}
				{playing && <i key={replay} className="mdsc-ed-playhead" style={{ '--mdsc-tl-ms': `${total}ms` } as CSSProperties} />}
			</div>
		</div>
		<div className="mdsc-ed-tl-rows">
			{slide.layers.length === 0 && <p className="mdsc-ed-tl-empty">{__('This slide has no layers yet.', 'merck-del-moro-scene-slider')}</p>}
			{/* The layer list's order: front first, each group followed by its own layers. */}
			{[...topLayers(slide)].reverse().flatMap((layer) => [layer, ...(layer.type === 'group' ? [...groupChildren(slide, layer.id)].reverse() : [])]).map((layer) => {
				const input = layer.animation?.in;
				const start = input?.delay ?? 0;
				const length = input?.duration ?? 0;
				const name = layerName(layer);
				return <div key={layer.id} className={`mdsc-ed-tl-row${layer.id === selectedLayerId ? ' is-selected' : ''}${layer.group ? ' is-child' : ''}${layer.type === 'group' ? ' is-group' : ''}`} onClick={() => onSelect(layer.id)}>
					<span className="mdsc-ed-tl-name" title={name}>{name}</span>
					<div className="mdsc-ed-tl-track">
						{input
							? <span className="mdsc-ed-tl-bar" style={{ left: pct(start), width: `max(6px, ${pct(length)})` }} onPointerDown={(event) => begin(event, layer, 'move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} title={sprintf(__('%1$s · starts at %2$d ms · lasts %3$d ms', 'merck-del-moro-scene-slider'), input.effect ?? '', start, length)}>
								<small>{input.effect}</small>
								<i className="mdsc-ed-tl-handle" onPointerDown={(event) => begin(event, layer, 'end')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} aria-label={__('Drag to change the length', 'merck-del-moro-scene-slider')} />
							</span>
							: <span className="mdsc-ed-tl-static" title={__('No entrance: shown from the start', 'merck-del-moro-scene-slider')} />}
						{layer.animation?.loop && <span className="mdsc-ed-tl-loop" style={{ left: pct(start + length) }} title={sprintf(__('Loop: %s', 'merck-del-moro-scene-slider'), layer.animation.loop.effect ?? '')} />}
						{(layer.animation?.steps ?? []).map((step, i) => <span key={i} className="mdsc-ed-tl-step" style={{ left: pct(step.at), width: pct(step.duration ?? 600) }} title={sprintf(__('Step %1$d at %2$d ms', 'merck-del-moro-scene-slider'), i + 1, step.at)} />)}
					</div>
				</div>;
			})}
		</div>
	</section>;
}
