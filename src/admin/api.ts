// The builder's REST client (mdscene/v1, includes/class-mdscene-rest.php). apiFetch adds
// WordPress' REST nonce, so every request is made as the signed-in user.
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';
import type { SliderDocument } from '../shared/types';

export type UsedOn = { id: number; title: string; type: string; status: string; live: boolean; via: 'block' | 'elementor'; editUrl: string | null; viewUrl: string | null };
export type SliderSummary = { kind: 'slider' | 'carousel' | 'hero'; layout: string; slides: number; layers: number; preview: SliderDocument | null };
export type SliderItem = {
	id: number; name: string; status: 'draft' | 'published'; draftVersion: number; createdAt: string | null; updatedAt: string | null; publishedAt: string | null;
	editedBy: string | null; shortcode: string; summary: SliderSummary; usedOn: UsedOn[];
};
export type SliderFull = SliderItem & { draft: SliderDocument; published: SliderDocument | null };

/** An API error: the message, the HTTP status and the error's data (issues, or the 409 conflict). */
export type ApiError = Error & { status?: number; code?: string; data?: { status?: number; draftVersion?: number; document?: SliderDocument; issues?: { path: string; message: string }[] } };

const BASE = '/mdscene/v1/sliders';

async function call<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
	try {
		return await apiFetch<T>({ path: `${BASE}${path}`, method, ...(data !== undefined && { data }) });
	} catch (raw) {
		const body = raw as { message?: string; code?: string; data?: ApiError['data'] };
		const error = new Error(body?.message || __('The request failed.', 'merck-del-moro-scene-slider')) as ApiError;
		error.code = body?.code;
		error.data = body?.data;
		error.status = body?.data?.status;
		throw error;
	}
}

export const api = {
	list: () => call<{ sliders: SliderItem[] }>(''),
	get: (id: number) => call<{ slider: SliderFull }>(`/${id}`),
	create: (name: string, document?: SliderDocument) => call<{ slider: SliderItem }>('', 'POST', { name, ...(document && { document }) }),
	rename: (id: number, name: string) => call<{ slider: SliderItem }>(`/${id}`, 'PATCH', { name }),
	saveDraft: (id: number, document: SliderDocument, baseVersion: number, force?: boolean) => call<{ draftVersion: number; updatedAt: string }>(`/${id}/draft`, 'PUT', { document, baseVersion, ...(force && { force: true }) }),
	publish: (id: number) => call<{ slider: SliderItem }>(`/${id}/publish`, 'POST'),
	unpublish: (id: number) => call<{ slider: SliderItem }>(`/${id}/unpublish`, 'POST'),
	duplicate: (id: number) => call<{ slider: SliderItem }>(`/${id}/duplicate`, 'POST'),
	remove: (id: number) => call<{ deleted: boolean }>(`/${id}`, 'DELETE'),
};

export type AdminEnv = {
	version: string; adminUrl: string; settingsUrl: string; assetsUrl: string; homeUrl: string;
	colors: { slug: string; name: string; color: string }[];
	fonts: { slug: string; name: string }[];
	elementor: boolean;
	labels: Record<string, string>;
	/** Where the "Donate" button points (PayPal). */
	donateUrl?: string;
};

declare global {
	interface Window { mdsceneAdmin?: AdminEnv; wp?: { media?: (options: Record<string, unknown>) => WpMediaFrame } }
}
export type WpMediaFrame = { on: (event: string, cb: () => void) => void; open: () => void; state: () => { get: (key: string) => { first: () => { toJSON: () => { url: string; alt?: string; mime?: string } } } } };

export const env: AdminEnv = window.mdsceneAdmin ?? { version: '', adminUrl: '', settingsUrl: '', assetsUrl: '', homeUrl: '/', colors: [], fonts: [], elementor: false, labels: {} };

/** Opens the WordPress media library and resolves with the chosen file's URL (or null). */
export function pickMedia(kind: 'image' | 'video' = 'image'): Promise<{ url: string; alt?: string } | null> {
	return new Promise((resolve) => {
		const media = window.wp?.media;
		if (!media) { resolve(null); return; }
		let done = false;
		const frame = media({ title: kind === 'video' ? __('Choose a video', 'merck-del-moro-scene-slider') : __('Choose an image', 'merck-del-moro-scene-slider'), library: { type: kind }, multiple: false, button: { text: __('Use this file', 'merck-del-moro-scene-slider') } });
		frame.on('select', () => { done = true; const file = frame.state().get('selection').first().toJSON(); resolve({ url: file.url, alt: file.alt }); });
		frame.on('close', () => { window.setTimeout(() => { if (!done) resolve(null); }, 0); });
		frame.open();
	});
}
