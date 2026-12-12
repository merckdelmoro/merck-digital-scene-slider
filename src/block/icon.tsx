// The block's icon: a slide with a picture and three bullets.
import { SVG, Path } from '@wordpress/primitives';

export function BlockIcon() {
	return <SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={24} height={24} aria-hidden="true" focusable="false">
		<Path d="M4.5 4h15A1.5 1.5 0 0 1 21 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-10A1.5 1.5 0 0 1 4.5 4Zm0 1.5v8.4l4-4.15 3 3 2-2 6 5.25V5.5h-15Zm9.75 1.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM8 19a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm4 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm4 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
	</SVG>;
}
