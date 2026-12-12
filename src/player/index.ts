// The site player. Every slider placed with the shortcode, the block or the Elementor widget is
// printed by the same PHP renderer (includes/class-mdscene-renderer.php) as
//
//   <div class="mdsc-host" data-mdsc="ID" data-mdsc-labels="{…}" data-mdsc-doc="{ the published document }">
//     <div class="mdsc-placeholder"></div>               holds the place at the slider's size
//   </div>
//
// (the JSON is attribute-escaped by PHP, so no inline script is printed).
//
// and drawn here. Hosts added later (Elementor's live preview, AJAX-loaded content, infinite
// scroll) are picked up by a MutationObserver, and sliders whose host leaves the page are
// stopped, so the three ways of placing a slider never interfere with each other.
import { MDSceneSlider, type Labels } from '../shared/render';
import type { SliderDocument } from '../shared/types';
import './player.css';

const SELECTOR = '.mdsc-host[data-mdsc]';
const live = new Map<HTMLElement, MDSceneSlider>();

function readJson<T>(text: string | null | undefined): T | null {
	if (!text) return null;
	try { return JSON.parse(text) as T; } catch { return null; }
}

/** Draws one host (once). */
export function mount(host: HTMLElement): MDSceneSlider | null {
	if (live.has(host) || host.classList.contains('is-ready')) return live.get(host) ?? null;
	const doc = readJson<SliderDocument>(host.getAttribute('data-mdsc-doc'));
	if (!doc || !Array.isArray(doc.slides)) return null;
	const labels = readJson<Partial<Labels>>(host.getAttribute('data-mdsc-labels')) ?? {};
	const slider = new MDSceneSlider(host, doc, { label: host.getAttribute('data-mdsc-name') ?? undefined, labels });
	live.set(host, slider);
	host.classList.add('is-ready');
	return slider;
}

/** Draws every host inside `scope` that is not drawn yet. */
export function init(scope: ParentNode = document) {
	if (scope instanceof HTMLElement && scope.matches(SELECTOR)) mount(scope);
	scope.querySelectorAll<HTMLElement>(SELECTOR).forEach((host) => mount(host));
}

/** Stops sliders whose host is no longer on the page (timers, observers, scroll listeners). */
function sweep() {
	for (const [host, slider] of live) {
		if (!host.isConnected) { slider.destroy(); live.delete(host); }
	}
}

function start() {
	init();
	if (typeof MutationObserver === 'undefined') return;
	let queued = false;
	const observer = new MutationObserver((mutations) => {
		let added = false;
		let removed = false;
		for (const mutation of mutations) {
			if (mutation.addedNodes.length) added = true;
			if (mutation.removedNodes.length) removed = true;
		}
		if (queued || (!added && !removed)) return;
		queued = true;
		requestAnimationFrame(() => { queued = false; if (removed) sweep(); if (added) init(); });
	});
	observer.observe(document.body, { childList: true, subtree: true });
}

declare global {
	interface Window {
		MDScene?: { init: typeof init; mount: typeof mount; Slider: typeof MDSceneSlider };
	}
}

window.MDScene = { init, mount, Slider: MDSceneSlider };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
