// Names the editor shows for layers and option values.
import { __ } from '@wordpress/i18n';
import type { Layer, LayerType } from '../../shared/types';

export const layerTypeName = (type: LayerType): string => ({
	heading: __('Heading', 'merck-digital-scene-slider'), text: __('Text', 'merck-digital-scene-slider'), button: __('Button', 'merck-digital-scene-slider'), image: __('Image', 'merck-digital-scene-slider'),
	shape: __('Shape', 'merck-digital-scene-slider'), icon: __('Icon', 'merck-digital-scene-slider'), group: __('Group', 'merck-digital-scene-slider'),
}[type] ?? type);

/** The layer's own name, its first words, or its type. */
export const layerName = (layer: Layer): string => layer.label || layer.text?.replace(/\*/g, '').split('\n')[0].slice(0, 32) || layerTypeName(layer.type);

/** Translated names of the effect, easing and other option values (camelCase keys). */
export function optionName(value: string): string {
	const names: Record<string, string> = {
		none: __('None', 'merck-digital-scene-slider'), fade: __('Fade', 'merck-digital-scene-slider'), slideUp: __('Slide up', 'merck-digital-scene-slider'), slideDown: __('Slide down', 'merck-digital-scene-slider'),
		slideLeft: __('Slide left', 'merck-digital-scene-slider'), slideRight: __('Slide right', 'merck-digital-scene-slider'), zoomIn: __('Zoom in', 'merck-digital-scene-slider'), zoomOut: __('Zoom out', 'merck-digital-scene-slider'),
		rotateIn: __('Rotate in', 'merck-digital-scene-slider'), flipX: __('Flip horizontally', 'merck-digital-scene-slider'), flipY: __('Flip vertically', 'merck-digital-scene-slider'), blurIn: __('Blur in', 'merck-digital-scene-slider'),
		blurOut: __('Blur out', 'merck-digital-scene-slider'), maskUp: __('Reveal upwards', 'merck-digital-scene-slider'), maskLeft: __('Reveal to the left', 'merck-digital-scene-slider'),
		pulse: __('Pulse', 'merck-digital-scene-slider'), float: __('Float', 'merck-digital-scene-slider'), wobble: __('Wobble', 'merck-digital-scene-slider'), spin: __('Spin', 'merck-digital-scene-slider'), bounce: __('Bounce', 'merck-digital-scene-slider'), glow: __('Glow', 'merck-digital-scene-slider'),
		linear: __('Linear', 'merck-digital-scene-slider'), ease: __('Ease', 'merck-digital-scene-slider'), easeIn: __('Ease in', 'merck-digital-scene-slider'), easeOut: __('Ease out', 'merck-digital-scene-slider'), easeInOut: __('Ease in and out', 'merck-digital-scene-slider'),
		backOut: __('Overshoot', 'merck-digital-scene-slider'), expoOut: __('Fast then slow', 'merck-digital-scene-slider'),
		slide: __('Slide', 'merck-digital-scene-slider'), zoom: __('Zoom', 'merck-digital-scene-slider'), parallax: __('Parallax', 'merck-digital-scene-slider'), flip: __('Flip', 'merck-digital-scene-slider'),
		round: __('Round', 'merck-digital-scene-slider'), square: __('Square', 'merck-digital-scene-slider'), minimal: __('Minimal', 'merck-digital-scene-slider'),
		dots: __('Dots', 'merck-digital-scene-slider'), lines: __('Lines', 'merck-digital-scene-slider'), numbers: __('Numbers', 'merck-digital-scene-slider'),
		sm: __('Small', 'merck-digital-scene-slider'), md: __('Medium', 'merck-digital-scene-slider'), lg: __('Large', 'merck-digital-scene-slider'),
		left: __('Left', 'merck-digital-scene-slider'), center: __('Centre', 'merck-digital-scene-slider'), right: __('Right', 'merck-digital-scene-slider'), top: __('Top', 'merck-digital-scene-slider'), bottom: __('Bottom', 'merck-digital-scene-slider'),
		uppercase: __('UPPERCASE', 'merck-digital-scene-slider'), lowercase: __('lowercase', 'merck-digital-scene-slider'), capitalize: __('Capitalise Each Word', 'merck-digital-scene-slider'),
		desktop: __('Desktop', 'merck-digital-scene-slider'), laptop: __('Laptop', 'merck-digital-scene-slider'), tablet: __('Tablet', 'merck-digital-scene-slider'), mobile: __('Phone', 'merck-digital-scene-slider'),
	};
	return names[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();
}
