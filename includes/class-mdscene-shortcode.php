<?php
/**
 * The [mdscene] shortcode: [mdscene id="12"] or [mdscene id="12" class="my-hero"].
 *
 * It prints the same markup as the block and the Elementor widget (MDScene_Renderer), so
 * the three can be mixed on one page.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Shortcode.
 */
class MDScene_Shortcode {

	const TAG = 'mdscene';

	/**
	 * Registers the shortcode.
	 */
	public static function register() {
		add_shortcode( self::TAG, array( __CLASS__, 'render' ) );
	}

	/**
	 * Renders the shortcode.
	 *
	 * @param array|string $atts The attributes.
	 * @return string
	 */
	public static function render( $atts ) {
		$atts = shortcode_atts(
			array(
				'id'    => 0,
				'class' => '',
			),
			is_array( $atts ) ? $atts : array(),
			self::TAG
		);
		return MDScene_Renderer::render(
			absint( $atts['id'] ),
			array( 'class' => sanitize_text_field( $atts['class'] ) )
		);
	}
}
