/**
 * PostCSS for the build: the same plugins @wordpress/scripts uses, without cssnano, so the CSS in
 * build/ stays readable (the plugin ships without src/; see webpack.config.js).
 */
module.exports = {
	plugins: require( '@wordpress/postcss-plugins-preset' ),
};
