<?php
/**
 * Elementor integration: registers the "Merck Del Moro - Scene Slider" widget when Elementor is active.
 * Nothing here runs, and no Elementor class is referenced, without Elementor.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Elementor hooks.
 */
class MDScene_Elementor {

	/**
	 * Hooks into Elementor once it has loaded.
	 */
	public static function init() {
		if ( ! did_action( 'elementor/loaded' ) ) {
			return;
		}
		add_action( 'elementor/widgets/register', array( __CLASS__, 'register_widget' ) );
		add_action( 'elementor/elements/categories_registered', array( __CLASS__, 'register_category' ) );
		// The player must be registered before Elementor asks for the widget's dependencies.
		add_action( 'elementor/frontend/after_register_scripts', array( 'MDScene_Renderer', 'register_assets' ) );
		add_action( 'elementor/frontend/after_register_styles', array( 'MDScene_Renderer', 'register_assets' ) );
		add_action( 'elementor/editor/after_enqueue_styles', array( __CLASS__, 'editor_styles' ) );
	}

	/**
	 * Registers the widget.
	 *
	 * @param \Elementor\Widgets_Manager $widgets_manager Elementor's widget manager.
	 */
	public static function register_widget( $widgets_manager ) {
		require_once __DIR__ . '/class-mdscene-elementor-widget.php';
		$widgets_manager->register( new MDScene_Elementor_Widget() );
	}

	/**
	 * A "Scene Slider" category in the widget panel.
	 *
	 * @param \Elementor\Elements_Manager $elements_manager Elementor's elements manager.
	 */
	public static function register_category( $elements_manager ) {
		$elements_manager->add_category(
			'mdscene',
			array(
				'title' => esc_html__( 'Scene Slider', 'merck-del-moro-scene-slider' ),
				'icon'  => 'eicon-slider-push',
			)
		);
	}

	/**
	 * A small style for the widget's panel note.
	 */
	public static function editor_styles() {
		wp_register_style( 'mdscene-elementor-editor', false, array(), MDSCENE_VERSION );
		wp_enqueue_style( 'mdscene-elementor-editor' );
		wp_add_inline_style( 'mdscene-elementor-editor', '.mdsc-el-note{line-height:1.5}.mdsc-el-note a{font-weight:600}.mdsc-el-note code{user-select:all}' );
	}
}
