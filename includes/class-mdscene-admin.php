<?php
/**
 * The admin: the Scene Slider menu, the builder app (build/admin, a React app on WordPress'
 * own React) and the settings page.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Admin screens.
 */
class MDScene_Admin {

	const SLUG          = 'mdscene';
	const SETTINGS_SLUG = 'mdscene-settings';
	const HANDLE        = 'mdscene-admin';
	const DONATE_URL    = 'https://paypal.me/MDelMoro';

	/**
	 * The builder's hook suffix.
	 *
	 * @var string
	 */
	private static $hook = '';

	/**
	 * The settings page's hook suffix.
	 *
	 * @var string
	 */
	private static $settings_hook = '';

	/**
	 * Hooks.
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( MDSCENE_FILE ), array( __CLASS__, 'action_links' ) );
		add_filter( 'admin_body_class', array( __CLASS__, 'body_class' ) );
		add_filter( 'plugin_row_meta', array( __CLASS__, 'row_meta' ), 10, 2 );
	}

	/**
	 * The menu icon: the plugin's mark as a data URI (WordPress tints it like dashicons).
	 *
	 * @return string
	 */
	private static function menu_icon() {
		$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path fill="black" d="M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 12.5zm2 6.8 3-3.3 2.4 2.4 1.6-1.6 3 2.5V5H5zM7 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2m3 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2m3 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2"/></svg>';
		return 'data:image/svg+xml;base64,' . base64_encode( $svg ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- The menu icon as a data URI, as add_menu_page() documents.
	}

	/**
	 * The menu.
	 */
	public static function menu() {
		$cap        = MDScene_Plugin::capability();
		self::$hook = (string) add_menu_page(
			__( 'Scene Sliders', 'merck-del-moro-scene-slider' ),
			__( 'Scene Slider', 'merck-del-moro-scene-slider' ),
			$cap,
			self::SLUG,
			array( __CLASS__, 'render_app' ),
			self::menu_icon(),
			58
		);
		add_submenu_page( self::SLUG, __( 'All sliders', 'merck-del-moro-scene-slider' ), __( 'All sliders', 'merck-del-moro-scene-slider' ), $cap, self::SLUG, array( __CLASS__, 'render_app' ) );
		add_submenu_page( self::SLUG, __( 'Add new slider', 'merck-del-moro-scene-slider' ), __( 'Add new', 'merck-del-moro-scene-slider' ), $cap, 'admin.php?page=' . self::SLUG . '&new=1' );
		self::$settings_hook = (string) add_submenu_page( self::SLUG, __( 'Scene Slider settings', 'merck-del-moro-scene-slider' ), __( 'Settings', 'merck-del-moro-scene-slider' ), 'manage_options', self::SETTINGS_SLUG, array( __CLASS__, 'render_settings' ) );
	}

	/**
	 * Marks the builder screen so its styles stay inside it.
	 *
	 * @param string $classes Body classes.
	 * @return string
	 */
	public static function body_class( $classes ) {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( $screen && self::$hook && $screen->id === self::$hook ) {
			$classes .= ' mdsc-admin-screen';
		}
		return $classes;
	}

	/**
	 * Theme colours and fonts (theme.json), offered in the builder's colour and font pickers.
	 *
	 * @return array { colors: array, fonts: array }
	 */
	private static function theme_presets() {
		$colors = array();
		$fonts  = array();
		if ( function_exists( 'wp_get_global_settings' ) ) {
			$palette = wp_get_global_settings( array( 'color', 'palette' ) );
			foreach ( array( 'theme', 'custom', 'default' ) as $origin ) {
				if ( empty( $palette[ $origin ] ) || ! is_array( $palette[ $origin ] ) ) {
					continue;
				}
				foreach ( $palette[ $origin ] as $entry ) {
					if ( isset( $entry['slug'], $entry['color'] ) && preg_match( '/^[a-z0-9][a-z0-9-]{0,39}$/', $entry['slug'] ) && ! isset( $colors[ $entry['slug'] ] ) ) {
						$colors[ $entry['slug'] ] = array(
							'slug'  => $entry['slug'],
							'name'  => isset( $entry['name'] ) ? wp_strip_all_tags( $entry['name'] ) : $entry['slug'],
							'color' => (string) $entry['color'],
						);
					}
				}
			}
			$families = wp_get_global_settings( array( 'typography', 'fontFamilies' ) );
			foreach ( array( 'theme', 'custom' ) as $origin ) {
				if ( empty( $families[ $origin ] ) || ! is_array( $families[ $origin ] ) ) {
					continue;
				}
				foreach ( $families[ $origin ] as $entry ) {
					if ( isset( $entry['slug'] ) && preg_match( '/^[a-z0-9][a-z0-9-]{0,39}$/', $entry['slug'] ) ) {
						$fonts[] = array(
							'slug' => $entry['slug'],
							'name' => isset( $entry['name'] ) ? wp_strip_all_tags( $entry['name'] ) : $entry['slug'],
						);
					}
				}
			}
		}
		return array(
			'colors' => array_slice( array_values( $colors ), 0, 24 ),
			'fonts'  => array_slice( $fonts, 0, 24 ),
		);
	}

	/**
	 * Loads the builder app on its screen, and the settings styles on the settings page.
	 *
	 * @param string $hook The screen's hook suffix.
	 */
	public static function enqueue( $hook ) {
		if ( $hook !== self::$hook && $hook !== self::$settings_hook ) {
			return;
		}
		$asset = MDScene_Renderer::asset( 'admin' );
		if ( $asset['has_css'] ) {
			wp_enqueue_style( self::HANDLE, $asset['css'], array( 'wp-components' ), $asset['version'] );
			wp_style_add_data( self::HANDLE, 'rtl', 'replace' );
		}
		if ( $hook === self::$settings_hook || ! $asset['exists'] ) {
			return;
		}

		wp_enqueue_media();
		wp_enqueue_style( MDScene_Renderer::HANDLE );
		// The theme's colour and font presets (--wp--preset--*), so sliders using them look the
		// same in the builder as on the site. Custom properties only: no theme styles load here.
		if ( function_exists( 'wp_get_global_stylesheet' ) ) {
			wp_add_inline_style( MDScene_Renderer::HANDLE, wp_get_global_stylesheet( array( 'variables' ) ) );
		}
		wp_enqueue_script( self::HANDLE, $asset['js'], $asset['deps'], $asset['version'], true );
		wp_set_script_translations( self::HANDLE, 'merck-del-moro-scene-slider', MDSCENE_DIR . 'languages' );

		$presets = self::theme_presets();
		wp_localize_script(
			self::HANDLE,
			'mdsceneAdmin',
			array(
				'version'     => MDSCENE_VERSION,
				'adminUrl'    => admin_url( 'admin.php?page=' . self::SLUG ),
				'settingsUrl' => current_user_can( 'manage_options' ) ? admin_url( 'admin.php?page=' . self::SETTINGS_SLUG ) : '',
				'assetsUrl'   => MDSCENE_URL . 'assets/images/',
				'homeUrl'     => home_url( '/' ),
				'colors'      => $presets['colors'],
				'fonts'       => $presets['fonts'],
				'elementor'   => did_action( 'elementor/loaded' ) > 0,
				'labels'      => MDScene_Renderer::labels(),
				'donateUrl'   => self::DONATE_URL,
			)
		);
	}

	/**
	 * The builder's mount point.
	 */
	public static function render_app() {
		$asset = MDScene_Renderer::asset( 'admin' );
		echo '<div class="wrap mdsc-wrap">';
		if ( ! $asset['exists'] ) {
			echo '<div class="notice notice-error"><p>' . esc_html__( 'Merck Del Moro - Scene Slider is not built yet. Run "npm install" and "npm run build" in the plugin folder, or install the release package.', 'merck-del-moro-scene-slider' ) . '</p></div>';
		}
		echo '<h1 class="screen-reader-text">' . esc_html__( 'Scene Sliders', 'merck-del-moro-scene-slider' ) . '</h1>';
		echo '<div id="mdscene-app" class="mdsc-admin"><div class="mdsc-boot"><span class="mdsc-boot-spinner" aria-hidden="true"></span>' . esc_html__( 'Loading the slider builder…', 'merck-del-moro-scene-slider' ) . '</div></div>';
		echo '<noscript><div class="notice notice-warning"><p>' . esc_html__( 'The slider builder needs JavaScript.', 'merck-del-moro-scene-slider' ) . '</p></div></noscript>';
		echo '</div>';
	}

	/**
	 * Settings.
	 */
	public static function register_settings() {
		register_setting(
			'mdscene_settings_group',
			'mdscene_settings',
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize_settings' ),
				'default'           => array(
					'remove_data'    => false,
					'always_enqueue' => false,
				),
			)
		);
		add_settings_section( 'mdscene_main', __( 'Loading', 'merck-del-moro-scene-slider' ), '__return_false', self::SETTINGS_SLUG );
		add_settings_field(
			'always_enqueue',
			__( 'Player assets', 'merck-del-moro-scene-slider' ),
			array( __CLASS__, 'checkbox_field' ),
			self::SETTINGS_SLUG,
			'mdscene_main',
			array(
				'key'   => 'always_enqueue',
				'label' => __( 'Load the player on every page', 'merck-del-moro-scene-slider' ),
				'help'  => __( 'Normally the player loads only on pages that show a slider. Turn this on if a theme or plugin loads sliders after the page (pop-ups, tabs loaded with AJAX).', 'merck-del-moro-scene-slider' ),
			)
		);
		add_settings_section( 'mdscene_data', __( 'Data', 'merck-del-moro-scene-slider' ), '__return_false', self::SETTINGS_SLUG );
		add_settings_field(
			'remove_data',
			__( 'Uninstall', 'merck-del-moro-scene-slider' ),
			array( __CLASS__, 'checkbox_field' ),
			self::SETTINGS_SLUG,
			'mdscene_data',
			array(
				'key'   => 'remove_data',
				'label' => __( 'Remove all sliders and settings when the plugin is deleted', 'merck-del-moro-scene-slider' ),
				'help'  => __( 'Off by default, so deleting and reinstalling the plugin keeps your sliders. Deactivating never removes anything.', 'merck-del-moro-scene-slider' ),
			)
		);
	}

	/**
	 * Sanitizes the settings.
	 *
	 * @param mixed $input The submitted settings.
	 * @return array
	 */
	public static function sanitize_settings( $input ) {
		$input = is_array( $input ) ? $input : array();
		return array(
			'remove_data'    => ! empty( $input['remove_data'] ),
			'always_enqueue' => ! empty( $input['always_enqueue'] ),
		);
	}

	/**
	 * A checkbox setting.
	 *
	 * @param array $args { key, label, help }.
	 */
	public static function checkbox_field( $args ) {
		$key = $args['key'];
		printf(
			'<label class="mdsc-switch"><input type="checkbox" name="mdscene_settings[%1$s]" value="1" %2$s /> <span>%3$s</span></label><p class="description">%4$s</p>',
			esc_attr( $key ),
			checked( (bool) MDScene_Plugin::setting( $key, false ), true, false ),
			esc_html( $args['label'] ),
			esc_html( $args['help'] )
		);
	}

	/**
	 * The settings page.
	 */
	public static function render_settings() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		?>
		<div class="wrap mdsc-settings">
			<?php // WordPress moves admin notices to just after this marker; without it they land inside the header. ?>
			<hr class="wp-header-end">
			<header class="mdsc-settings-head">
				<span class="mdsc-settings-logo" aria-hidden="true"></span>
				<div>
					<h1><?php esc_html_e( 'Scene Slider settings', 'merck-del-moro-scene-slider' ); ?></h1>
					<p><?php esc_html_e( 'How the slider player loads, and what happens to your sliders when the plugin is deleted.', 'merck-del-moro-scene-slider' ); ?></p>
				</div>
			</header>
			<form action="options.php" method="post" class="mdsc-settings-card">
				<?php
				settings_fields( 'mdscene_settings_group' );
				do_settings_sections( self::SETTINGS_SLUG );
				submit_button();
				?>
			</form>
			<section class="mdsc-settings-card mdsc-settings-help">
				<h2><?php esc_html_e( 'Placing a slider', 'merck-del-moro-scene-slider' ); ?></h2>
				<ul>
					<li><strong><?php esc_html_e( 'Block editor', 'merck-del-moro-scene-slider' ); ?>:</strong> <?php esc_html_e( 'add the "Merck Del Moro - Scene Slider" block and choose the slider.', 'merck-del-moro-scene-slider' ); ?></li>
					<li><strong><?php esc_html_e( 'Shortcode', 'merck-del-moro-scene-slider' ); ?>:</strong> <code>[mdscene id="1"]</code> <?php esc_html_e( '(copy it from the slider list).', 'merck-del-moro-scene-slider' ); ?></li>
					<li><strong><?php esc_html_e( 'Elementor', 'merck-del-moro-scene-slider' ); ?>:</strong> <?php esc_html_e( 'drag the "Merck Del Moro - Scene Slider" widget onto the page.', 'merck-del-moro-scene-slider' ); ?></li>
				</ul>
			</section>
			<section class="mdsc-settings-card mdsc-settings-donate">
				<div>
					<h2><?php esc_html_e( 'Enjoying Merck Del Moro - Scene Slider?', 'merck-del-moro-scene-slider' ); ?></h2>
					<p><?php esc_html_e( 'It is free. A small donation helps keep it updated.', 'merck-del-moro-scene-slider' ); ?></p>
				</div>
				<a class="button mdsc-donate" href="<?php echo esc_url( self::DONATE_URL ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Donate with PayPal', 'merck-del-moro-scene-slider' ); ?></a>
			</section>
		</div>
		<?php
	}

	/**
	 * Links on the Plugins screen.
	 *
	 * @param array $links The links.
	 * @return array
	 */
	public static function action_links( $links ) {
		$mine = array( '<a href="' . esc_url( admin_url( 'admin.php?page=' . self::SLUG ) ) . '">' . esc_html__( 'Sliders', 'merck-del-moro-scene-slider' ) . '</a>' );
		if ( current_user_can( 'manage_options' ) ) {
			$mine[] = '<a href="' . esc_url( admin_url( 'admin.php?page=' . self::SETTINGS_SLUG ) ) . '">' . esc_html__( 'Settings', 'merck-del-moro-scene-slider' ) . '</a>';
		}
		return array_merge( $mine, $links );
	}

	/**
	 * A "Donate" link under the plugin's description on the Plugins screen.
	 *
	 * @param array  $meta The links.
	 * @param string $file The plugin file.
	 * @return array
	 */
	public static function row_meta( $meta, $file ) {
		if ( plugin_basename( MDSCENE_FILE ) === $file ) {
			$meta[] = '<a href="' . esc_url( self::DONATE_URL ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Donate', 'merck-del-moro-scene-slider' ) . '</a>';
		}
		return $meta;
	}
}
