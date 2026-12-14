<?php
/**
 * Wires the plugin into WordPress.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The plugin.
 */
final class MDScene_Plugin {

	/**
	 * The instance.
	 *
	 * @var MDScene_Plugin|null
	 */
	private static $instance = null;

	/**
	 * The instance, created on first use.
	 *
	 * @return MDScene_Plugin
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * The capability needed to create, edit and publish sliders.
	 *
	 * @return string
	 */
	public static function capability() {
		/**
		 * Filters the capability that lets a user manage sliders (default: edit_pages, so
		 * editors and administrators).
		 *
		 * @param string $capability The capability.
		 */
		return (string) apply_filters( 'mdscene_capability', 'edit_pages' );
	}

	/**
	 * A setting.
	 *
	 * @param string $key     The setting.
	 * @param mixed  $default Its default.
	 * @return mixed
	 */
	public static function setting( $key, $default = false ) {
		$settings = get_option( 'mdscene_settings', array() );
		return is_array( $settings ) && array_key_exists( $key, $settings ) ? $settings[ $key ] : $default;
	}

	/**
	 * Hooks.
	 */
	private function __construct() {
		add_action( 'init', array( 'MDScene_Renderer', 'register_assets' ), 5 );
		add_action( 'init', array( 'MDScene_Shortcode', 'register' ) );
		add_action( 'init', array( 'MDScene_Block', 'register' ) );
		add_action( 'rest_api_init', array( 'MDScene_Rest', 'register_routes' ) );
		add_action( 'admin_init', array( 'MDScene_Installer', 'maybe_upgrade' ) );
		add_action( 'wp_initialize_site', array( 'MDScene_Installer', 'on_new_site' ), 20 );
		add_filter( 'wpmu_drop_tables', array( 'MDScene_Installer', 'on_delete_site_tables' ) );
		add_action( 'wp_enqueue_scripts', array( $this, 'maybe_enqueue_everywhere' ) );
		add_action( 'plugins_loaded', array( $this, 'integrations' ) );

		if ( is_admin() ) {
			MDScene_Admin::init();
		}
	}

	/**
	 * Page builders and themes that load content after the page (AJAX, popups) may need the
	 * player on every page: the "Load the player on every page" setting.
	 */
	public function maybe_enqueue_everywhere() {
		if ( self::setting( 'always_enqueue', false ) ) {
			MDScene_Renderer::enqueue();
		}
	}

	/**
	 * Integrations with other plugins, loaded only when they are active.
	 */
	public function integrations() {
		require_once MDSCENE_DIR . 'includes/integrations/elementor/class-mdscene-elementor.php';
		MDScene_Elementor::init();
	}
}
