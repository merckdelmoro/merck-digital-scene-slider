<?php
/**
 * The "Merck Del Moro - Scene Slider" block (mdscene/slider): a dynamic block that stores only the
 * slider's id and prints it with MDScene_Renderer, like the shortcode and the widget.
 *
 * The block's editor script and its block.json live in build/block/ (from src/block/).
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Block registration.
 */
class MDScene_Block {

	/**
	 * Registers the block type from its built block.json.
	 */
	public static function register() {
		$dir = MDSCENE_DIR . 'build/block';
		if ( ! file_exists( $dir . '/block.json' ) ) {
			return;
		}
		register_block_type(
			$dir,
			array(
				'render_callback' => array( __CLASS__, 'render' ),
			)
		);
		$handle = generate_block_asset_handle( 'mdscene/slider', 'editorScript' );
		wp_set_script_translations( $handle, 'merck-del-moro-scene-slider', MDSCENE_DIR . 'languages' );
		wp_localize_script(
			$handle,
			'mdsceneBlock',
			array(
				'adminUrl' => admin_url( 'admin.php?page=mdscene' ),
				'labels'   => MDScene_Renderer::labels(),
			)
		);
	}

	/**
	 * Renders the block.
	 *
	 * @param array $attributes The block attributes.
	 * @return string
	 */
	public static function render( $attributes ) {
		$id   = isset( $attributes['sliderId'] ) ? absint( $attributes['sliderId'] ) : 0;
		$html = MDScene_Renderer::render( $id );
		if ( '' === $html ) {
			return '';
		}
		// The wrapper carries the block's own classes (alignment, "Additional CSS class").
		$wrapper = get_block_wrapper_attributes();
		return '<div ' . $wrapper . '>' . $html . '</div>';
	}
}
