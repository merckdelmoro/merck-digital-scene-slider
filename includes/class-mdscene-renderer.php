<?php
/**
 * Prints a slider on the site. The block, the shortcode and the Elementor widget all call
 * MDScene_Renderer::render(), so a slider looks and behaves the same wherever it is placed,
 * and several sliders (even the same one twice) can share a page without interfering: each
 * host is drawn on its own by the player (build/player/index.js), whose assets load once.
 *
 * The markup holds no content of the slider, only its published document as a JSON attribute
 * (escaped) and a placeholder at the slider's size, so the page does not jump while it loads.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Site output and the player's assets.
 */
class MDScene_Renderer {

	const HANDLE = 'mdscene-player';

	/**
	 * The built asset of an entry: its URL, dependencies and version.
	 *
	 * @param string $entry The entry folder in build/ (player, admin, block).
	 * @return array { js, css, deps, version, exists }
	 */
	public static function asset( $entry ) {
		$dir   = MDSCENE_DIR . 'build/' . $entry . '/';
		$asset = array(
			'dependencies' => array(),
			'version'      => MDSCENE_VERSION,
		);
		if ( file_exists( $dir . 'index.asset.php' ) ) {
			$asset = array_merge( $asset, (array) include $dir . 'index.asset.php' );
		}
		return array(
			'js'      => MDSCENE_URL . 'build/' . $entry . '/index.js',
			'css'     => MDSCENE_URL . 'build/' . $entry . '/index.css',
			'deps'    => $asset['dependencies'],
			'version' => $asset['version'],
			'exists'  => file_exists( $dir . 'index.js' ),
			'has_css' => file_exists( $dir . 'index.css' ),
		);
	}

	/**
	 * Registers the player script and stylesheet (loaded only where a slider is shown, unless
	 * the "Load the player on every page" setting is on).
	 */
	public static function register_assets() {
		$asset = self::asset( 'player' );
		wp_register_script(
			self::HANDLE,
			$asset['js'],
			$asset['deps'],
			$asset['version'],
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
		wp_register_style( self::HANDLE, $asset['css'], array(), $asset['version'] );
		wp_style_add_data( self::HANDLE, 'rtl', 'replace' );
	}

	/**
	 * Loads the player.
	 */
	public static function enqueue() {
		wp_enqueue_script( self::HANDLE );
		wp_enqueue_style( self::HANDLE );
	}

	/**
	 * The player's words, translated.
	 *
	 * @return array
	 */
	public static function labels() {
		return array(
			'region'   => __( 'Slider', 'merck-del-moro-scene-slider' ),
			/* translators: 1: slide number, 2: number of slides. */
			'slide'    => __( '%1$d of %2$d', 'merck-del-moro-scene-slider' ),
			'previous' => __( 'Previous slide', 'merck-del-moro-scene-slider' ),
			'next'     => __( 'Next slide', 'merck-del-moro-scene-slider' ),
			/* translators: %1$d: slide number. */
			'goTo'     => __( 'Go to slide %1$d', 'merck-del-moro-scene-slider' ),
			/* translators: %1$d: slide number. */
			'show'     => __( 'Show slide %1$d', 'merck-del-moro-scene-slider' ),
			'pause'    => __( 'Pause the slideshow', 'merck-del-moro-scene-slider' ),
			'play'     => __( 'Play the slideshow', 'merck-del-moro-scene-slider' ),
			'image'    => __( 'Image', 'merck-del-moro-scene-slider' ),
			'empty'    => __( 'This slider has no slides.', 'merck-del-moro-scene-slider' ),
		);
	}

	/**
	 * The HTML of a slider.
	 *
	 * @param int   $id   The slider id.
	 * @param array $args { class?: string, align?: string }.
	 * @return string
	 */
	public static function render( $id, $args = array() ) {
		$id = absint( $id );
		if ( ! $id ) {
			return self::notice( __( 'Choose a slider to show here.', 'merck-del-moro-scene-slider' ) );
		}
		$slider = MDScene_Repository::published( $id );
		if ( ! $slider ) {
			$row = MDScene_Repository::find( $id );
			return self::notice(
				$row
					/* translators: %s: slider name. */
					? sprintf( __( 'The slider "%s" is not published yet, so visitors see nothing here. Publish it in Scene Slider › Sliders.', 'merck-del-moro-scene-slider' ), $row['name'] )
					/* translators: %d: slider id. */
					: sprintf( __( 'There is no slider with the id %d.', 'merck-del-moro-scene-slider' ), $id )
			);
		}

		self::enqueue();

		$json = $slider['json'];
		if ( has_filter( 'mdscene_slider_document' ) ) {
			/**
			 * Filters the document a slider is drawn from (for example, to translate its text).
			 * The document is decoded as objects; the player checks every value again as it draws.
			 *
			 * @param object $document The published document.
			 * @param int    $id       The slider id.
			 */
			$filtered = apply_filters( 'mdscene_slider_document', MDScene_Schema::decode( $json ), $id );
			if ( is_object( $filtered ) ) {
				$json = MDScene_Schema::encode( $filtered );
			}
		}
		$frame = MDScene_Schema::frame( $json );

		$classes = array( 'mdsc-host' );
		if ( 'boxed' === $frame['layout'] ) {
			$classes[] = 'is-boxed';
		}
		if ( 'fullScreen' === $frame['layout'] ) {
			$classes[] = 'is-fullscreen';
		}
		if ( ! empty( $args['align'] ) && in_array( $args['align'], array( 'wide', 'full', 'left', 'right', 'center' ), true ) ) {
			$classes[] = 'align' . $args['align'];
		}
		if ( ! empty( $args['class'] ) ) {
			foreach ( preg_split( '/\s+/', (string) $args['class'] ) as $class ) {
				$class = sanitize_html_class( $class );
				if ( $class ) {
					$classes[] = $class;
				}
			}
		}

		// The placeholder's size, as numbers only.
		$vars  = array();
		$short = array(
			'desktop' => 'd',
			'laptop'  => 'l',
			'tablet'  => 't',
			'mobile'  => 'm',
		);
		foreach ( $frame['height'] as $bp => $height ) {
			$vars[] = sprintf( '--mdsc-ph-%s:%dpx', $short[ $bp ], (int) $height );
		}
		if ( isset( $frame['maxWidth'] ) ) {
			$vars[] = sprintf( '--mdsc-ph-max:%dpx', (int) $frame['maxWidth'] );
		}
		if ( isset( $frame['fullScreenOffset'] ) ) {
			$vars[] = sprintf( '--mdsc-ph-offset:%dpx', (int) $frame['fullScreenOffset'] );
		}
		if ( isset( $frame['radius'] ) ) {
			$vars[] = sprintf( '--mdsc-ph-radius:%dpx', (int) $frame['radius'] );
		}
		if ( isset( $frame['backgroundColor'] ) && preg_match( '/^(#[0-9a-fA-F]{3,8}|transparent)$/', $frame['backgroundColor'] ) ) {
			$vars[] = '--mdsc-ph-bg:' . $frame['backgroundColor'];
		}

		/**
		 * Filters the classes of a slider's host element.
		 *
		 * @param string[] $classes The classes.
		 * @param int      $id      The slider id.
		 */
		$classes = apply_filters( 'mdscene_slider_classes', $classes, $id );

		return sprintf(
			'<div class="%1$s" data-mdsc="%2$d" data-mdsc-name="%3$s" data-mdsc-labels="%4$s" data-mdsc-doc="%5$s" style="%6$s"><div class="mdsc-placeholder" aria-hidden="true"></div></div>',
			esc_attr( implode( ' ', array_map( 'sanitize_html_class', (array) $classes ) ) ),
			(int) $id,
			esc_attr( $slider['name'] ),
			esc_attr( MDScene_Schema::encode( self::labels() ) ),
			esc_attr( $json ),
			esc_attr( implode( ';', $vars ) )
		);
	}

	/**
	 * A note for people who can edit sliders (visitors see nothing).
	 *
	 * @param string $message The note.
	 * @return string
	 */
	private static function notice( $message ) {
		if ( ! current_user_can( MDScene_Plugin::capability() ) ) {
			return '';
		}
		self::enqueue();
		return '<div class="mdsc-notice" role="note"><strong>' . esc_html__( 'Merck Del Moro - Scene Slider', 'merck-del-moro-scene-slider' ) . ':</strong> ' . esc_html( $message ) . '</div>';
	}
}
