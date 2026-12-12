/**
 * Build: @wordpress/scripts' own webpack setup, with the plugin's three entries.
 *
 *   build/player/   the site player (script + styles), loaded only where a slider is shown
 *   build/admin/    the builder app (Scene Slider › Sliders)
 *   build/block/    the block's editor script and styles; block.json is copied from src/block/
 *
 * WordPress packages (element, i18n, components, …) and React stay external: they come from
 * WordPress itself, listed in each entry's index.asset.php.
 */
const path = require( 'path' );
const scriptsConfig = require( '@wordpress/scripts/config/webpack.config' );

// Newer @wordpress/scripts versions may export one config per module type.
const defaultConfig = Array.isArray( scriptsConfig ) ? scriptsConfig[ 0 ] : scriptsConfig;

module.exports = {
	...defaultConfig,
	entry: {
		'player/index': path.resolve( __dirname, 'src/player/index.ts' ),
		'admin/index': path.resolve( __dirname, 'src/admin/index.tsx' ),
		'block/index': path.resolve( __dirname, 'src/block/index.tsx' ),
	},
	output: {
		...defaultConfig.output,
		path: path.resolve( __dirname, 'build' ),
	},
	// Not minified: the plugin ships without src/ (readme.txt links to the public repository), so
	// the built JavaScript and CSS stay human-readable for WordPress.org's review.
	optimization: {
		...defaultConfig.optimization,
		minimize: false,
	},
	// Unminified files are larger; the builder is an admin screen, loaded once.
	performance: {
		...defaultConfig.performance,
		maxAssetSize: 1200000,
		maxEntrypointSize: 1200000,
	},
};
