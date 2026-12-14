// Names the editor shows for layers and option values.
import { __ } from '@wordpress/i18n';
import type { Layer, LayerType } from '../../shared/types';

export const layerTypeName = (type: LayerType): string => ({
	heading: __('Heading', 'merck-del-moro-scene-slider'), text: __('Text', 'merck-del-moro-scene-slider'), button: __('Button', 'merck-del-moro-scene-slider'), image: __('Image', 'merck-del-moro-scene-slider'),
	shape: __('Shape', 'merck-del-moro-scene-slider'), icon: __('Icon', 'merck-del-moro-scene-slider'), group: __('Group', 'merck-del-moro-scene-slider'),
}[type] ?? type);

/** The layer's own name, its first words, or its type. */
export const layerName = (layer: Layer): string => layer.label || layer.text?.replace(/\*/g, '').split('\n')[0].slice(0, 32) || layerTypeName(layer.type);

/** Translated names of the effect, easing and other option values (camelCase keys). */
export function optionName(value: string): string {
	const names: Record<string, string> = {
		none: __('None', 'merck-del-moro-scene-slider'), fade: __('Fade', 'merck-del-moro-scene-slider'), slideUp: __('Slide up', 'merck-del-moro-scene-slider'), slideDown: __('Slide down', 'merck-del-moro-scene-slider'),
		slideLeft: __('Slide left', 'merck-del-moro-scene-slider'), slideRight: __('Slide right', 'merck-del-moro-scene-slider'), zoomIn: __('Zoom in', 'merck-del-moro-scene-slider'), zoomOut: __('Zoom out', 'merck-del-moro-scene-slider'),
		rotateIn: __('Rotate in', 'merck-del-moro-scene-slider'), flipX: __('Flip horizontally', 'merck-del-moro-scene-slider'), flipY: __('Flip vertically', 'merck-del-moro-scene-slider'), blurIn: __('Blur in', 'merck-del-moro-scene-slider'),
		blurOut: __('Blur out', 'merck-del-moro-scene-slider'), maskUp: __('Reveal upwards', 'merck-del-moro-scene-slider'), maskLeft: __('Reveal to the left', 'merck-del-moro-scene-slider'),
		pulse: __('Pulse', 'merck-del-moro-scene-slider'), float: __('Float', 'merck-del-moro-scene-slider'), wobble: __('Wobble', 'merck-del-moro-scene-slider'), spin: __('Spin', 'merck-del-moro-scene-slider'), bounce: __('Bounce', 'merck-del-moro-scene-slider'), glow: __('Glow', 'merck-del-moro-scene-slider'),
		linear: __('Linear', 'merck-del-moro-scene-slider'), ease: __('Ease', 'merck-del-moro-scene-slider'), easeIn: __('Ease in', 'merck-del-moro-scene-slider'), easeOut: __('Ease out', 'merck-del-moro-scene-slider'), easeInOut: __('Ease in and out', 'merck-del-moro-scene-slider'),
		backOut: __('Overshoot', 'merck-del-moro-scene-slider'), expoOut: __('Fast then slow', 'merck-del-moro-scene-slider'),
		slide: __('Slide', 'merck-del-moro-scene-slider'), zoom: __('Zoom', 'merck-del-moro-scene-slider'), parallax: __('Parallax', 'merck-del-moro-scene-slider'), flip: __('Flip', 'merck-del-moro-scene-slider'),
		round: __('Round', 'merck-del-moro-scene-slider'), square: __('Square', 'merck-del-moro-scene-slider'), minimal: __('Minimal', 'merck-del-moro-scene-slider'),
		dots: __('Dots', 'merck-del-moro-scene-slider'), lines: __('Lines', 'merck-del-moro-scene-slider'), numbers: __('Numbers', 'merck-del-moro-scene-slider'),
		sm: __('Small', 'merck-del-moro-scene-slider'), md: __('Medium', 'merck-del-moro-scene-slider'), lg: __('Large', 'merck-del-moro-scene-slider'),
		left: __('Left', 'merck-del-moro-scene-slider'), center: __('Centre', 'merck-del-moro-scene-slider'), right: __('Right', 'merck-del-moro-scene-slider'), top: __('Top', 'merck-del-moro-scene-slider'), bottom: __('Bottom', 'merck-del-moro-scene-slider'),
		uppercase: __('UPPERCASE', 'merck-del-moro-scene-slider'), lowercase: __('lowercase', 'merck-del-moro-scene-slider'), capitalize: __('Capitalise Each Word', 'merck-del-moro-scene-slider'),
		desktop: __('Desktop', 'merck-del-moro-scene-slider'), laptop: __('Laptop', 'merck-del-moro-scene-slider'), tablet: __('Tablet', 'merck-del-moro-scene-slider'), mobile: __('Phone', 'merck-del-moro-scene-slider'),
	};
	return names[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();
}
