// Small UI pieces shared by the slider list and the editor: confirmation dialogs, toasts, and the
// slider preview (the real player, drawn still and scaled to fit a card).
import { createPortal, useEffect, useLayoutEffect, useRef, useState } from '@wordpress/element';
import type { ReactNode } from 'react';
import { __ } from '@wordpress/i18n';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { MDSceneSlider } from '../shared/render';
import type { SliderDocument } from '../shared/types';
import { env } from './api';

// ---------------------------------------------------------------------------------------------
// Dialogs: `await confirmDialog({ … })` resolves true (confirm) or false (cancel / Esc).
// ---------------------------------------------------------------------------------------------

type DialogRequest = { title: string; message?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean; resolve: (ok: boolean) => void };
let pushDialog: ((request: DialogRequest) => void) | null = null;

export function confirmDialog(options: Omit<DialogRequest, 'resolve'>): Promise<boolean> {
	return new Promise((resolve) => {
		if (!pushDialog) { resolve(window.confirm(options.title)); return; }
		pushDialog({ ...options, resolve });
	});
}

// ---------------------------------------------------------------------------------------------
// Toasts: notify('Saved', 'success').
// ---------------------------------------------------------------------------------------------

type Toast = { id: number; message: string; tone: 'info' | 'success' | 'error' };
let pushToast: ((toast: Omit<Toast, 'id'>) => void) | null = null;
export const notify = (message: string, tone: Toast['tone'] = 'info') => pushToast?.({ message, tone });

/** Renders dialogs and toasts; mount it once at the app's root. */
export function Overlays() {
	const [dialogs, setDialogs] = useState<DialogRequest[]>([]);
	const [toasts, setToasts] = useState<Toast[]>([]);
	useEffect(() => {
		pushDialog = (request) => setDialogs((list) => [...list, request]);
		let next = 1;
		pushToast = (toast) => {
			const id = next++;
			setToasts((list) => [...list.slice(-3), { ...toast, id }]);
			window.setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), toast.tone === 'error' ? 6000 : 3200);
		};
		return () => { pushDialog = null; pushToast = null; };
	}, []);
	const dialog = dialogs[0];
	const close = (ok: boolean) => { dialog?.resolve(ok); setDialogs((list) => list.slice(1)); };
	return createPortal(<>
		{dialog && <Dialog key={dialogs.length} request={dialog} onClose={close} />}
		<div className="mdsc-toasts" role="status" aria-live="polite">
			{toasts.map((toast) => {
				const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertTriangle : Info;
				return <div key={toast.id} className={`mdsc-toast is-${toast.tone}`}><Icon size={16} aria-hidden="true" /><span>{toast.message}</span></div>;
			})}
		</div>
	</>, document.body);
}

function Dialog({ request, onClose }: { request: DialogRequest; onClose: (ok: boolean) => void }) {
	const confirmRef = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		confirmRef.current?.focus();
		const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(false); } };
		window.addEventListener('keydown', onKey, true);
		return () => window.removeEventListener('keydown', onKey, true);
	}, [onClose]);
	return <div className="mdsc-admin mdsc-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(false); }}>
		<div className="mdsc-modal" role="alertdialog" aria-modal="true" aria-labelledby="mdsc-modal-title">
			<header className="mdsc-modal-head">
				<span className={`mdsc-modal-icon${request.danger ? ' is-danger' : ''}`} aria-hidden="true">{request.danger ? <AlertTriangle size={18} /> : <Info size={18} />}</span>
				<h2 id="mdsc-modal-title">{request.title}</h2>
				<button type="button" className="mdsc-icon-btn" onClick={() => onClose(false)} aria-label={__('Close', 'merck-del-moro-scene-slider')}><X size={16} /></button>
			</header>
			{request.message && <div className="mdsc-modal-body">{request.message}</div>}
			<footer className="mdsc-modal-foot">
				<button type="button" className="mdsc-btn" onClick={() => onClose(false)}>{request.cancelLabel ?? __('Cancel', 'merck-del-moro-scene-slider')}</button>
				<button type="button" ref={confirmRef} className={`mdsc-btn ${request.danger ? 'is-danger' : 'is-primary'}`} onClick={() => onClose(true)}>{request.confirmLabel ?? __('Confirm', 'merck-del-moro-scene-slider')}</button>
			</footer>
		</div>
	</div>;
}

// ---------------------------------------------------------------------------------------------
// Previews
// ---------------------------------------------------------------------------------------------

/**
 * A slider drawn by the real player, standing still, at `width` pixels and scaled down to the
 * box it is given (cards in the list, template thumbnails, the block placeholder).
 */
export function MiniPreview({ doc, width = 1440, ratio = 16 / 9, className = '' }: { doc: SliderDocument | null; width?: number; ratio?: number; className?: string }) {
	const box = useRef<HTMLDivElement>(null);
	const host = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(0.25);
	useLayoutEffect(() => {
		const el = box.current;
		if (!el || typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width));
		observer.observe(el);
		return () => observer.disconnect();
	}, [width]);
	useEffect(() => {
		const el = host.current;
		if (!el || !doc) return;
		// The first slide only, still: no autoplay, timers or links in a thumbnail.
		const still: SliderDocument = { ...doc, settings: { ...doc.settings, layout: 'fullWidth', scrollEffect: 'none' }, slides: doc.slides.slice(0, 1) };
		let slider: MDSceneSlider | null = null;
		try { slider = new MDSceneSlider(el, still, { editing: true, selectedSlideId: still.slides[0]?.id, labels: env.labels }); } catch { /* an unreadable document shows the empty frame */ }
		return () => slider?.destroy();
	}, [doc]);
	return <div ref={box} className={`mdsc-mini ${className}`} style={{ aspectRatio: String(ratio) }} aria-hidden="true">
		<div ref={host} className="mdsc-mini-host" style={{ width, transform: `scale(${scale}) translateY(-50%)` }} />
	</div>;
}

/** A labelled section of a panel. */
export function Section({ title, children, actions }: { title: ReactNode; children: ReactNode; actions?: ReactNode }) {
	return <section className="mdsc-section">
		<header className="mdsc-section-head"><h2>{title}</h2>{actions}</header>
		{children}
	</section>;
}
