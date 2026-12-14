// The "Merck Del Moro - Scene Slider" block (mdscene/slider). Its settings are in block.json; it is a
// dynamic block, so it saves nothing but its attributes and the server draws it.
import { registerBlockType, type BlockConfiguration } from '@wordpress/blocks';
import metadata from './block.json';
import { Edit } from './edit';
import { BlockIcon } from './icon';
import './editor.css';

registerBlockType(metadata as unknown as BlockConfiguration<{ sliderId: number }>, {
	icon: <BlockIcon />,
	edit: Edit,
	save: () => null,
});
