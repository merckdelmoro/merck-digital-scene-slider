<?php
/**
 * The slider document format, and the only gate a slider passes before it is stored.
 *
 * A slider is JSON, never markup: slides hold layers (heading, text, button, image, shape, icon,
 * group), every value is typed and bounded, and the player draws it with DOM nodes whose text is
 * set as text. Positions, sizes, colours and animation timings are numbers and closed lists, so
 * the stylesheet built from them can never carry free CSS.
 *
 * Defence in depth: a whole-document walk (size, depth, forbidden keys), strict objects (unknown
 * keys are refused), the unsafe-text check on every string, link and media checks, limits on
 * every number, unique ids and valid group references.
 *
 * Keep src/shared/types.ts in step with this file.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Validates slider documents.
 */
class MDScene_Schema {

	const VERSION = 1;

	const MAX_SLIDES = 30;
	const MAX_LAYERS = 40;
	const MAX_STEPS  = 6;
	const MAX_BYTES  = 786432;
	const MAX_DEPTH  = 16;

	const BREAKPOINTS  = array( 'desktop', 'laptop', 'tablet', 'mobile' );
	const LAYER_TYPES  = array( 'heading', 'text', 'button', 'image', 'shape', 'icon', 'group' );
	const EASINGS      = array( 'linear', 'ease', 'easeIn', 'easeOut', 'easeInOut', 'backOut', 'expoOut', 'bounce' );
	const IN_EFFECTS   = array( 'none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'rotateIn', 'flipX', 'flipY', 'blurIn', 'maskUp', 'maskLeft' );
	const OUT_EFFECTS  = array( 'none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'blurOut' );
	const LOOP_EFFECTS = array( 'none', 'pulse', 'float', 'wobble', 'spin', 'bounce', 'glow' );
	const TRANSITIONS  = array( 'slide', 'fade', 'zoom', 'slideUp', 'parallax', 'flip', 'none' );
	const ICONS        = array(
		'check', 'star', 'heart', 'truck', 'shield', 'gift', 'clock', 'phone', 'mail', 'map-pin', 'shopping-bag', 'tag', 'award', 'zap', 'leaf', 'sparkles', 'users', 'store', 'credit-card', 'refresh-ccw', 'thumbs-up', 'smile', 'package', 'globe', 'lock', 'arrow-right', 'info', 'sun', 'moon', 'camera', 'music', 'coffee', 'flame', 'crown', 'compass', 'footprints',
		'house', 'rocket', 'calendar', 'bell', 'bookmark', 'search', 'shopping-cart', 'percent', 'badge-check', 'circle-check', 'headphones', 'briefcase', 'graduation-cap', 'car', 'plane', 'wifi', 'shirt', 'gem', 'diamond', 'quote', 'play', 'chevron-right', 'arrow-down', 'mouse-pointer-click',
	);

	/**
	 * The document spec, built once.
	 *
	 * @var array|null
	 */
	private static $spec = null;

	// ---------------------------------------------------------------------------------------------
	// Public API
	// ---------------------------------------------------------------------------------------------

	/**
	 * Validates a slider document.
	 *
	 * @param mixed $input The decoded JSON (associative arrays).
	 * @return array { ok: true, document: object } with defaults filled in, or { ok: false, issues: array }.
	 */
	public static function parse( $input ) {
		$issues = self::precheck( $input );
		if ( $issues ) {
			return array(
				'ok'     => false,
				'issues' => $issues,
			);
		}
		$issues   = array();
		$document = self::check( self::spec(), $input, array(), $issues );
		if ( $issues ) {
			return array(
				'ok'     => false,
				'issues' => array_slice( $issues, 0, 20 ),
			);
		}
		$issues = array_merge( self::duplicate_ids( $document ), self::group_issues( $document ) );
		if ( $issues ) {
			return array(
				'ok'     => false,
				'issues' => array_slice( $issues, 0, 20 ),
			);
		}
		return array(
			'ok'       => true,
			'document' => $document,
		);
	}

	/**
	 * A stored document, decoded. Stored documents were validated on save; the player checks
	 * every value again as it draws.
	 *
	 * Decoded as objects (the default), empty objects stay {} when encoded again, which the
	 * editor and the player need. Decode as arrays only to read values.
	 *
	 * @param string|null $json  The stored JSON.
	 * @param bool        $assoc Decode objects as associative arrays.
	 * @return array|object|null
	 */
	public static function decode( $json, $assoc = false ) {
		if ( ! is_string( $json ) || '' === $json ) {
			return null;
		}
		$data = json_decode( $json, $assoc );
		return is_array( $data ) || is_object( $data ) ? $data : null;
	}

	/**
	 * JSON for storage or for printing in the page (safe inside <script> and attributes).
	 *
	 * @param mixed $value The value.
	 * @return string
	 */
	public static function encode( $value ) {
		return (string) wp_json_encode( $value, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
	}

	/**
	 * A one-slide slider with a headline and a button, for a slider created without a template.
	 *
	 * @return array
	 */
	public static function empty_document() {
		return array(
			'version'  => self::VERSION,
			'settings' => array(
				'kind'   => 'slider',
				'layout' => 'fullWidth',
			),
			'slides'   => array(
				array(
					'id'         => 'sl' . strtolower( wp_generate_password( 10, false ) ),
					'background' => array(
						'kind'     => 'gradient',
						'gradient' => array(
							'from'  => '#12101f',
							'to'    => '#2a1f5c',
							'angle' => 135,
						),
					),
					'layers'     => array(
						array(
							'id'        => 'ly' . strtolower( wp_generate_password( 10, false ) ),
							'type'      => 'heading',
							'text'      => __( 'Your *headline* here', 'merck-del-moro-scene-slider' ),
							'level'     => 2,
							'position'  => array(
								'desktop' => array(
									'x' => 8,
									'y' => 36,
								),
								'mobile'  => array(
									'x' => 6,
									'y' => 30,
								),
							),
							'size'      => array(
								'desktop' => array( 'w' => 60 ),
								'mobile'  => array( 'w' => 88 ),
							),
							'style'     => array(
								'fontSize'   => array(
									'desktop' => 56,
									'mobile'  => 32,
								),
								'fontWeight' => '700',
								'color'      => '#ffffff',
							),
							'highlight' => array(
								'style' => 'sweep',
								'color' => '#8f7cff',
							),
							'animation' => array(
								'in' => array(
									'effect'   => 'slideUp',
									'delay'    => 200,
									'duration' => 900,
									'easing'   => 'expoOut',
								),
							),
						),
					),
				),
			),
		);
	}

	/**
	 * What lists and pickers show of a document: its type, counts and a preview (the settings and
	 * the first visible slide), never the whole document.
	 *
	 * @param string|null $json A stored document.
	 * @return array
	 */
	public static function summarize( $json ) {
		$doc      = self::decode( $json );
		$slides   = is_object( $doc ) && isset( $doc->slides ) && is_array( $doc->slides ) ? $doc->slides : array();
		$settings = is_object( $doc ) && isset( $doc->settings ) && is_object( $doc->settings ) ? $doc->settings : new stdClass();
		$first    = null;
		$layers   = 0;
		foreach ( $slides as $slide ) {
			$layers += isset( $slide->layers ) && is_array( $slide->layers ) ? count( $slide->layers ) : 0;
			if ( null === $first && empty( $slide->hidden ) ) {
				$first = $slide;
			}
		}
		if ( null === $first && $slides ) {
			$first = $slides[0];
		}
		return array(
			'kind'    => isset( $settings->kind ) ? (string) $settings->kind : 'slider',
			'layout'  => isset( $settings->layout ) ? (string) $settings->layout : 'fullWidth',
			'slides'  => count( $slides ),
			'layers'  => $layers,
			'preview' => $first ? array(
				'version'  => self::VERSION,
				'settings' => $settings,
				'slides'   => array( $first ),
			) : null,
		);
	}

	/**
	 * The size of a slider without its content: what a page needs to hold the slider's place
	 * while the player draws it, so nothing moves when it appears.
	 *
	 * @param string $json A stored document.
	 * @return array { layout, maxWidth?, fullScreenOffset?, height?, backgroundColor?, radius? }
	 */
	public static function frame( $json ) {
		$document = self::decode( $json, true );
		$s        = isset( $document['settings'] ) && is_array( $document['settings'] ) ? $document['settings'] : array();
		$layout = isset( $s['layout'] ) && in_array( $s['layout'], array( 'auto', 'boxed', 'fullWidth', 'fullScreen' ), true ) ? $s['layout'] : 'fullWidth';
		$frame  = array( 'layout' => $layout );
		if ( 'boxed' === $layout ) {
			$frame['maxWidth'] = self::clamp_int( isset( $s['maxWidth'] ) ? $s['maxWidth'] : 1240, 320, 2400 );
		}
		if ( 'fullScreen' === $layout ) {
			$frame['fullScreenOffset'] = self::clamp_int( isset( $s['fullScreenOffset'] ) ? $s['fullScreenOffset'] : 0, 0, 400 );
		}
		$heights = isset( $s['height'] ) && is_array( $s['height'] ) ? $s['height'] : array(
			'desktop' => 560,
			'tablet'  => 460,
			'mobile'  => 420,
		);
		$frame['height'] = array();
		foreach ( self::BREAKPOINTS as $bp ) {
			if ( isset( $heights[ $bp ] ) && is_numeric( $heights[ $bp ] ) ) {
				$frame['height'][ $bp ] = self::clamp_int( $heights[ $bp ], 40, 1600 );
			}
		}
		if ( isset( $s['backgroundColor'] ) && self::is_color( $s['backgroundColor'] ) ) {
			$frame['backgroundColor'] = $s['backgroundColor'];
		}
		if ( isset( $s['borderRadius'] ) && is_numeric( $s['borderRadius'] ) ) {
			$frame['radius'] = self::clamp_int( $s['borderRadius'], 0, 80 );
		}
		return $frame;
	}

	// ---------------------------------------------------------------------------------------------
	// Value checks (also used by the renderer)
	// ---------------------------------------------------------------------------------------------

	/**
	 * Plain text with no markup, script or template syntax.
	 *
	 * @param string $value The text.
	 * @return bool
	 */
	public static function is_safe_text( $value ) {
		$patterns = array(
			'/<\s*\/?\s*[a-z!?]/i',
			'/&(lt|gt|#0*60|#x0*3c);?\s*\/?\s*[a-z]/i',
			'/\b(java|vb)script\s*:/i',
			'/\bdata\s*:\s*text\/html/i',
			'/\bon[a-z]{3,}\s*=/i',
			'/\bexpression\s*\(/i',
			'/\{\{|\}\}|\$\{/',
			'/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',
		);
		foreach ( $patterns as $pattern ) {
			if ( preg_match( $pattern, $value ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * A link: /path, #anchor, http(s)://, mailto: or tel:.
	 *
	 * @param mixed $value The link.
	 * @return bool
	 */
	public static function is_safe_link( $value ) {
		if ( ! is_string( $value ) || '' === $value || strlen( $value ) > 2048 || preg_match( '/[\s<>"\'`\\\\]/', $value ) ) {
			return false;
		}
		if ( '#' === $value[0] ) {
			return (bool) preg_match( '/^#[A-Za-z][A-Za-z0-9_-]*$/', $value );
		}
		if ( '/' === $value[0] ) {
			return 0 !== strpos( $value, '//' );
		}
		if ( preg_match( '/^mailto:[^@\s]+@[^@\s]+$/i', $value ) || preg_match( '/^tel:\+?[0-9().-]{3,30}$/i', $value ) ) {
			return true;
		}
		return (bool) preg_match( '#^https?://[^/?\#\s]+#i', $value ) && false !== filter_var( $value, FILTER_VALIDATE_URL );
	}

	/**
	 * An image address: a site path or an http(s) URL.
	 *
	 * @param mixed $value The URL.
	 * @return bool
	 */
	public static function is_safe_media( $value ) {
		return self::is_safe_link( $value ) && ( '/' === $value[0] || preg_match( '#^https?://#i', $value ) );
	}

	/**
	 * A colour: #rgb, #rgba, #rrggbb, #rrggbbaa, transparent, or theme:<slug> (the theme palette).
	 *
	 * @param mixed $value The colour.
	 * @return bool
	 */
	public static function is_color( $value ) {
		return is_string( $value ) && (bool) preg_match( '/^(#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|transparent|theme:[a-z0-9][a-z0-9-]{0,39})$/', $value );
	}

	/**
	 * Clamps a number to an integer range.
	 *
	 * @param mixed $value The number.
	 * @param int   $min   The minimum.
	 * @param int   $max   The maximum.
	 * @return int
	 */
	public static function clamp_int( $value, $min, $max ) {
		return (int) max( $min, min( $max, round( (float) $value ) ) );
	}

	// ---------------------------------------------------------------------------------------------
	// The spec
	// ---------------------------------------------------------------------------------------------

	/**
	 * Builds a field spec.
	 *
	 * @param string $type  The type.
	 * @param array  $extra Extra keys (min, max, values, default, fields, item, req…).
	 * @return array
	 */
	private static function t( $type, $extra = array() ) {
		return array_merge( array( 'type' => $type ), $extra );
	}

	/**
	 * An integer field.
	 *
	 * @param int      $min     Minimum.
	 * @param int      $max     Maximum.
	 * @param int|null $default Default when missing (null: optional).
	 * @return array
	 */
	private static function int( $min, $max, $default = null ) {
		return self::t( 'int', array_filter( compact( 'min', 'max', 'default' ), array( __CLASS__, 'is_set' ) ) );
	}

	/**
	 * A number field.
	 *
	 * @param float      $min     Minimum.
	 * @param float      $max     Maximum.
	 * @param float|null $default Default when missing.
	 * @return array
	 */
	private static function num( $min, $max, $default = null ) {
		return self::t( 'num', array_filter( compact( 'min', 'max', 'default' ), array( __CLASS__, 'is_set' ) ) );
	}

	/**
	 * A closed list.
	 *
	 * @param array       $values  Allowed values.
	 * @param string|null $default Default when missing.
	 * @return array
	 */
	private static function enum( $values, $default = null ) {
		return self::t( 'enum', array_filter( compact( 'values', 'default' ), array( __CLASS__, 'is_set' ) ) );
	}

	/**
	 * A boolean field.
	 *
	 * @param bool|null $default Default when missing.
	 * @return array
	 */
	private static function bool( $default = null ) {
		return null === $default ? self::t( 'bool' ) : self::t( 'bool', array( 'default' => $default ) );
	}

	/**
	 * Plain text.
	 *
	 * @param int $max Maximum length.
	 * @return array
	 */
	private static function text( $max ) {
		return self::t( 'text', array( 'max' => $max ) );
	}

	/**
	 * A strict object.
	 *
	 * @param array $fields Field specs by key.
	 * @param array $extra  Extra keys (default => array() fills nested defaults, req, refine).
	 * @return array
	 */
	private static function obj( $fields, $extra = array() ) {
		return self::t( 'obj', array_merge( array( 'fields' => $fields ), $extra ) );
	}

	/**
	 * One value per screen size.
	 *
	 * @param array $item  The value spec.
	 * @param array $extra Extra keys.
	 * @return array
	 */
	private static function responsive( $item, $extra = array() ) {
		$fields = array();
		foreach ( self::BREAKPOINTS as $bp ) {
			$fields[ $bp ] = $item;
		}
		return self::obj( $fields, $extra );
	}

	/**
	 * Array_filter callback: keeps values that are not null.
	 *
	 * @param mixed $value The value.
	 * @return bool
	 */
	private static function is_set( $value ) {
		return null !== $value;
	}

	/**
	 * The whole document spec.
	 *
	 * @return array
	 */
	private static function spec() {
		if ( null !== self::$spec ) {
			return self::$spec;
		}
		$color = self::t( 'color' );

		$background = self::obj(
			array(
				'kind'           => self::enum( array( 'none', 'color', 'image', 'video', 'gradient' ), 'color' ),
				'color'          => $color,
				'image'          => self::t( 'media' ),
				'imageAlt'       => self::text( 255 ),
				'video'          => self::t( 'video' ),
				'gradient'       => self::obj(
					array(
						'from'  => array_merge( $color, array( 'req' => true ) ),
						'to'    => array_merge( $color, array( 'req' => true ) ),
						'angle' => self::int( 0, 360, 135 ),
					)
				),
				'fit'            => self::enum( array( 'cover', 'contain' ), 'cover' ),
				'position'       => self::enum( array( 'center', 'top', 'bottom', 'left', 'right' ), 'center' ),
				'kenBurns'       => self::enum( array( 'none', 'zoomIn', 'zoomOut', 'panLeft', 'panRight' ), 'none' ),
				'overlayColor'   => $color,
				'overlayOpacity' => self::num( 0, 1, 0 ),
				'blur'           => self::int( 0, 20, 0 ),
			)
		);

		$settings = self::obj(
			array(
				'kind'             => self::enum( array( 'slider', 'carousel', 'hero' ), 'slider' ),
				'layout'           => self::enum( array( 'auto', 'boxed', 'fullWidth', 'fullScreen' ), 'fullWidth' ),
				'maxWidth'         => self::int( 320, 2400, 1240 ),
				'height'           => self::responsive(
					self::int( 40, 1600 ),
					array(
						'default' => array(
							'desktop' => 560,
							'tablet'  => 460,
							'mobile'  => 420,
						),
					)
				),
				'contentWidth'     => self::int( 320, 2400 ),
				'contentPadding'   => self::responsive( self::int( 0, 200 ) ),
				'fullScreenOffset' => self::int( 0, 400, 0 ),
				'autoplay'         => self::bool( true ),
				'delay'            => self::int( 1000, 60000, 6000 ),
				'pauseOnHover'     => self::bool( true ),
				'loop'             => self::bool( true ),
				'transition'       => self::enum( self::TRANSITIONS, 'slide' ),
				'transitionSpeed'  => self::int( 100, 4000, 800 ),
				'itemsPerView'     => self::responsive(
					self::int( 1, 6 ),
					array(
						'default' => array(
							'desktop' => 3,
							'tablet'  => 2,
							'mobile'  => 1,
						),
					)
				),
				'gap'              => self::responsive(
					self::int( 0, 120 ),
					array(
						'default' => array(
							'desktop' => 24,
							'mobile'  => 12,
						),
					)
				),
				'arrows'           => self::bool( true ),
				'arrowStyle'       => self::enum( array( 'round', 'square', 'minimal' ), 'round' ),
				'bullets'          => self::enum( array( 'none', 'dots', 'lines', 'numbers' ), 'dots' ),
				'thumbnails'       => self::bool( false ),
				'progressBar'      => self::bool( false ),
				'swipe'            => self::bool( true ),
				'keyboard'         => self::bool( true ),
				'scrollEffect'     => self::enum( array( 'none', 'parallax', 'pin' ), 'none' ),
				'backgroundColor'  => $color,
				'background'       => $background,
				'accentColor'      => $color,
				'borderRadius'     => self::int( 0, 80, 0 ),
				'shadow'           => self::enum( array( 'none', 'sm', 'md', 'lg' ), 'none' ),
			),
			array( 'default' => array() )
		);

		$style = self::obj(
			array(
				'fontSize'        => self::responsive( self::int( 6, 240 ) ),
				'lineHeight'      => self::num( 0.7, 3 ),
				'letterSpacing'   => self::num( -5, 40 ),
				'fontWeight'      => self::enum( array( '300', '400', '500', '600', '700', '800', '900' ) ),
				'fontFamily'      => self::t( 'font' ),
				'italic'          => self::bool(),
				'textTransform'   => self::enum( array( 'none', 'uppercase', 'lowercase', 'capitalize' ) ),
				'textAlign'       => self::responsive( self::enum( array( 'left', 'center', 'right' ) ) ),
				'color'           => $color,
				'backgroundColor' => $color,
				'borderColor'     => $color,
				'borderWidth'     => self::int( 0, 20 ),
				'borderRadius'    => self::int( 0, 999 ),
				'paddingX'        => self::int( 0, 200 ),
				'paddingY'        => self::int( 0, 200 ),
				'opacity'         => self::num( 0, 1 ),
				'rotate'          => self::num( -360, 360 ),
				'shadow'          => self::enum( array( 'none', 'sm', 'md', 'lg', 'glow' ) ),
				'textShadow'      => self::bool(),
				'blur'            => self::int( 0, 30 ),
				'objectFit'       => self::enum( array( 'cover', 'contain' ) ),
			)
		);

		$position = self::obj(
			array(
				'x'       => array_merge( self::num( -50, 150 ), array( 'req' => true ) ),
				'y'       => array_merge( self::num( -50, 150 ), array( 'req' => true ) ),
				'anchorX' => self::enum( array( 'left', 'right' ) ),
				'anchorY' => self::enum( array( 'top', 'bottom' ) ),
			)
		);

		$visibility = array();
		foreach ( self::BREAKPOINTS as $bp ) {
			$visibility[ $bp ] = array_merge( self::bool(), array( 'req' => true ) );
		}

		$layer = self::obj(
			array(
				'id'        => self::t( 'id', array( 'req' => true ) ),
				'type'      => array_merge( self::enum( self::LAYER_TYPES ), array( 'req' => true ) ),
				'label'     => self::text( 80 ),
				'locked'    => self::bool(),
				'group'     => self::t( 'id' ),
				'text'      => self::text( 1000 ),
				'level'     => self::int( 1, 6 ),
				'src'       => self::t( 'media' ),
				'alt'       => self::text( 255 ),
				'icon'      => self::enum( self::ICONS ),
				'shape'     => self::enum( array( 'rect', 'circle', 'line' ) ),
				'position'  => self::responsive(
					$position,
					array(
						'req'    => true,
						'refine' => array( __CLASS__, 'has_desktop' ),
					)
				),
				'size'      => self::responsive(
					self::obj(
						array(
							'w' => self::num( 1, 200 ),
							'h' => self::num( 1, 200 ),
						)
					)
				),
				'visibility' => self::obj( $visibility ),
				'style'     => $style,
				'animation' => self::obj(
					array(
						'in'    => self::obj(
							array(
								'effect'   => self::enum( self::IN_EFFECTS, 'fade' ),
								'delay'    => self::int( 0, 60000, 0 ),
								'duration' => self::int( 0, 10000, 800 ),
								'easing'   => self::enum( self::EASINGS, 'easeOut' ),
							)
						),
						'out'   => self::obj(
							array(
								'effect'   => self::enum( self::OUT_EFFECTS, 'none' ),
								'duration' => self::int( 0, 5000, 500 ),
								'easing'   => self::enum( self::EASINGS, 'easeIn' ),
							)
						),
						'loop'  => self::obj(
							array(
								'effect'   => self::enum( self::LOOP_EFFECTS, 'none' ),
								'duration' => self::int( 200, 20000, 2000 ),
							)
						),
						'steps' => self::t(
							'arr',
							array(
								'max'  => self::MAX_STEPS,
								'item' => self::obj(
									array(
										'at'       => array_merge( self::int( 0, 60000 ), array( 'req' => true ) ),
										'duration' => self::int( 50, 20000, 600 ),
										'easing'   => self::enum( self::EASINGS, 'easeInOut' ),
										'x'        => self::num( -500, 500, 0 ),
										'y'        => self::num( -500, 500, 0 ),
										'scale'    => self::num( 0.05, 10, 1 ),
										'rotate'   => self::num( -1440, 1440, 0 ),
										'opacity'  => self::num( 0, 1, 1 ),
									)
								),
							)
						),
					)
				),
				'highlight' => self::obj(
					array(
						'style'     => self::enum( array( 'none', 'underline', 'box', 'sweep', 'color' ), 'none' ),
						'color'     => $color,
						'textColor' => $color,
					)
				),
				'action'    => self::obj(
					array(
						'kind'   => self::enum( array( 'none', 'link', 'next', 'prev', 'slide' ), 'none' ),
						'href'   => self::t( 'link' ),
						'newTab' => self::bool( false ),
						'slide'  => self::int( 0, self::MAX_SLIDES - 1 ),
					)
				),
			)
		);

		$slide = self::obj(
			array(
				'id'         => self::t( 'id', array( 'req' => true ) ),
				'label'      => self::text( 80 ),
				'hidden'     => self::bool( false ),
				'duration'   => self::int( 1000, 60000 ),
				'background' => array_merge( $background, array( 'default' => array() ) ),
				'link'       => self::t( 'link' ),
				'newTab'     => self::bool( false ),
				'layers'     => self::t(
					'arr',
					array(
						'max'  => self::MAX_LAYERS,
						'req'  => true,
						'item' => $layer,
					)
				),
			)
		);

		self::$spec = self::obj(
			array(
				'version'  => self::t(
					'enum',
					array(
						'values' => array( self::VERSION ),
						'req'    => true,
					)
				),
				'settings' => $settings,
				'slides'   => self::t(
					'arr',
					array(
						'min'  => 1,
						'max'  => self::MAX_SLIDES,
						'req'  => true,
						'item' => $slide,
					)
				),
			),
			array( 'req' => true )
		);
		return self::$spec;
	}

	/**
	 * Refine callback: a layer needs a desktop position.
	 *
	 * @param object $value The cleaned position object.
	 * @return string|null An error message, or null.
	 */
	public static function has_desktop( $value ) {
		return isset( $value->desktop ) ? null : __( 'Give the layer a desktop position.', 'merck-del-moro-scene-slider' );
	}

	// ---------------------------------------------------------------------------------------------
	// Checking
	// ---------------------------------------------------------------------------------------------

	/**
	 * Records an issue.
	 *
	 * @param array  $issues  The issues so far.
	 * @param array  $path    Where.
	 * @param string $message What.
	 */
	private static function issue( &$issues, $path, $message ) {
		$issues[] = array(
			'path'    => implode( '.', $path ),
			'message' => $message,
		);
	}

	/**
	 * Whether an array is a list (0..n-1 keys). PHP 7.4 has no array_is_list.
	 *
	 * @param array $value The array.
	 * @return bool
	 */
	private static function is_list( $value ) {
		return array() === $value || array_keys( $value ) === range( 0, count( $value ) - 1 );
	}

	/**
	 * Checks a value against a spec and returns the cleaned value (objects become stdClass, so
	 * empty objects stay {} in JSON).
	 *
	 * @param array $spec   The spec.
	 * @param mixed $value  The value.
	 * @param array $path   Where the value is.
	 * @param array $issues Collected issues.
	 * @return mixed
	 */
	private static function check( $spec, $value, $path, &$issues ) {
		switch ( $spec['type'] ) {
			case 'int':
				if ( is_float( $value ) && is_finite( $value ) && floor( $value ) === $value ) {
					$value = (int) $value;
				}
				if ( ! is_int( $value ) ) {
					self::issue( $issues, $path, __( 'Expected a whole number.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				if ( $value < $spec['min'] || $value > $spec['max'] ) {
					/* translators: 1: minimum, 2: maximum. */
					self::issue( $issues, $path, sprintf( __( 'Use a number from %1$s to %2$s.', 'merck-del-moro-scene-slider' ), $spec['min'], $spec['max'] ) );
					return null;
				}
				return $value;

			case 'num':
				if ( ! ( is_int( $value ) || ( is_float( $value ) && is_finite( $value ) ) ) ) {
					self::issue( $issues, $path, __( 'Expected a number.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				if ( $value < $spec['min'] || $value > $spec['max'] ) {
					/* translators: 1: minimum, 2: maximum. */
					self::issue( $issues, $path, sprintf( __( 'Use a number from %1$s to %2$s.', 'merck-del-moro-scene-slider' ), $spec['min'], $spec['max'] ) );
					return null;
				}
				return $value;

			case 'bool':
				if ( ! is_bool( $value ) ) {
					self::issue( $issues, $path, __( 'Expected true or false.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'enum':
				if ( ! in_array( $value, $spec['values'], true ) ) {
					self::issue( $issues, $path, __( 'This value is not one of the allowed choices.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'text':
				if ( ! is_string( $value ) ) {
					self::issue( $issues, $path, __( 'Expected text.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				if ( mb_strlen( $value ) > $spec['max'] ) {
					/* translators: %d: maximum number of characters. */
					self::issue( $issues, $path, sprintf( __( 'Use at most %d characters.', 'merck-del-moro-scene-slider' ), $spec['max'] ) );
					return null;
				}
				if ( ! self::is_safe_text( $value ) ) {
					self::issue( $issues, $path, __( 'HTML, scripts and code are not allowed here. Use plain text.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'id':
				if ( ! is_string( $value ) || ! preg_match( '/^[A-Za-z0-9_-]{4,40}$/', $value ) ) {
					self::issue( $issues, $path, __( 'Invalid id.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'color':
				if ( ! self::is_color( $value ) ) {
					self::issue( $issues, $path, __( 'Use a hex colour such as #1a1a1a.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'font':
				if ( ! is_string( $value ) || ! preg_match( '/^(inherit|sans|serif|mono|display|font:[a-z0-9][a-z0-9-]{0,39})$/', $value ) ) {
					self::issue( $issues, $path, __( 'Choose a font from the list.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'link':
				if ( ! self::is_safe_link( $value ) ) {
					self::issue( $issues, $path, __( 'Use a link starting with /, #, https://, mailto: or tel:.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'media':
				if ( ! self::is_safe_media( $value ) ) {
					self::issue( $issues, $path, __( 'Use an image from the media library or an https:// address.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'video':
				if ( ! self::is_safe_media( $value ) || ! preg_match( '/\.(mp4|webm)(\?|$)/i', $value ) ) {
					self::issue( $issues, $path, __( 'Use the address of an .mp4 or .webm file.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				return $value;

			case 'arr':
				if ( ! is_array( $value ) || ! self::is_list( $value ) ) {
					self::issue( $issues, $path, __( 'Expected a list.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				if ( isset( $spec['min'] ) && count( $value ) < $spec['min'] ) {
					self::issue( $issues, $path, 'slides' === end( $path ) ? __( 'A slider needs at least one slide.', 'merck-del-moro-scene-slider' ) : __( 'This list is empty.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				if ( isset( $spec['max'] ) && count( $value ) > $spec['max'] ) {
					/* translators: %d: the maximum number of items. */
					self::issue( $issues, $path, sprintf( __( 'Use at most %d items here.', 'merck-del-moro-scene-slider' ), $spec['max'] ) );
					return null;
				}
				$out = array();
				foreach ( $value as $i => $item ) {
					$out[] = self::check( $spec['item'], $item, array_merge( $path, array( (string) $i ) ), $issues );
				}
				return $out;

			case 'obj':
				if ( ! is_array( $value ) || ( array() !== $value && self::is_list( $value ) ) ) {
					self::issue( $issues, $path, __( 'Expected an object.', 'merck-del-moro-scene-slider' ) );
					return null;
				}
				$out = new stdClass();
				foreach ( $value as $key => $item ) {
					if ( ! isset( $spec['fields'][ $key ] ) ) {
						/* translators: %s: a setting name. */
						self::issue( $issues, array_merge( $path, array( (string) $key ) ), sprintf( __( 'Unknown setting "%s".', 'merck-del-moro-scene-slider' ), sanitize_key( (string) $key ) ) );
					}
				}
				foreach ( $spec['fields'] as $key => $field ) {
					$here = array_merge( $path, array( $key ) );
					if ( array_key_exists( $key, $value ) && null !== $value[ $key ] ) {
						$out->$key = self::check( $field, $value[ $key ], $here, $issues );
					} elseif ( array_key_exists( 'default', $field ) ) {
						$out->$key = 'obj' === $field['type'] ? self::check( $field, $field['default'], $here, $issues ) : $field['default'];
					} elseif ( ! empty( $field['req'] ) ) {
						self::issue( $issues, $here, __( 'This value is required.', 'merck-del-moro-scene-slider' ) );
					}
				}
				if ( isset( $spec['refine'] ) && is_callable( $spec['refine'] ) ) {
					$message = call_user_func( $spec['refine'], $out );
					if ( $message ) {
						self::issue( $issues, $path, $message );
					}
				}
				return $out;
		}
		self::issue( $issues, $path, __( 'Invalid value.', 'merck-del-moro-scene-slider' ) );
		return null;
	}

	/**
	 * The whole-document walk: size, depth and forbidden keys, before anything else.
	 *
	 * @param mixed $input The decoded input.
	 * @return array Issues.
	 */
	private static function precheck( $input ) {
		if ( ! is_array( $input ) ) {
			return array(
				array(
					'path'    => '',
					'message' => __( 'The slider is not valid JSON.', 'merck-del-moro-scene-slider' ),
				),
			);
		}
		$json = wp_json_encode( $input );
		if ( false === $json ) {
			return array(
				array(
					'path'    => '',
					'message' => __( 'The slider is not valid JSON.', 'merck-del-moro-scene-slider' ),
				),
			);
		}
		if ( strlen( $json ) > self::MAX_BYTES ) {
			return array(
				array(
					'path'    => '',
					/* translators: 1: size in KB, 2: limit in KB. */
					'message' => sprintf( __( 'The slider is too large (%1$d KB; the limit is %2$d KB).', 'merck-del-moro-scene-slider' ), (int) round( strlen( $json ) / 1024 ), (int) ( self::MAX_BYTES / 1024 ) ),
				),
			);
		}
		$issues = array();
		self::walk( $input, 0, array(), $issues );
		return $issues;
	}

	/**
	 * Recursive part of precheck().
	 *
	 * @param mixed $value  The value.
	 * @param int   $depth  How deep.
	 * @param array $path   Where.
	 * @param array $issues Collected issues.
	 */
	private static function walk( $value, $depth, $path, &$issues ) {
		if ( count( $issues ) > 10 ) {
			return;
		}
		if ( $depth > self::MAX_DEPTH ) {
			self::issue( $issues, $path, __( 'The slider is nested too deeply.', 'merck-del-moro-scene-slider' ) );
			return;
		}
		if ( ! is_array( $value ) ) {
			return;
		}
		foreach ( $value as $key => $item ) {
			if ( is_string( $key ) && in_array( strtolower( $key ), array( '__proto__', 'constructor', 'prototype' ), true ) ) {
				self::issue( $issues, array_merge( $path, array( 'key' ) ), __( 'This key is not allowed.', 'merck-del-moro-scene-slider' ) );
				continue;
			}
			self::walk( $item, $depth + 1, array_merge( $path, array( (string) $key ) ), $issues );
		}
	}

	/**
	 * Every slide and layer id is used once.
	 *
	 * @param object $document The cleaned document.
	 * @return array Issues.
	 */
	private static function duplicate_ids( $document ) {
		$seen   = array();
		$issues = array();
		foreach ( $document->slides as $s => $slide ) {
			if ( isset( $seen[ $slide->id ] ) ) {
				/* translators: %s: an id. */
				self::issue( $issues, array( 'slides', (string) $s, 'id' ), sprintf( __( 'The id "%s" is used twice.', 'merck-del-moro-scene-slider' ), $slide->id ) );
			}
			$seen[ $slide->id ] = true;
			foreach ( $slide->layers as $l => $layer ) {
				if ( isset( $seen[ $layer->id ] ) ) {
					/* translators: %s: an id. */
					self::issue( $issues, array( 'slides', (string) $s, 'layers', (string) $l, 'id' ), sprintf( __( 'The id "%s" is used twice.', 'merck-del-moro-scene-slider' ), $layer->id ) );
				}
				$seen[ $layer->id ] = true;
			}
		}
		return $issues;
	}

	/**
	 * Every group reference points at a group layer of the same slide, and groups hold no groups.
	 *
	 * @param object $document The cleaned document.
	 * @return array Issues.
	 */
	private static function group_issues( $document ) {
		$issues = array();
		foreach ( $document->slides as $s => $slide ) {
			$by_id = array();
			foreach ( $slide->layers as $layer ) {
				$by_id[ $layer->id ] = $layer;
			}
			foreach ( $slide->layers as $l => $layer ) {
				if ( ! isset( $layer->group ) ) {
					continue;
				}
				$path = array( 'slides', (string) $s, 'layers', (string) $l, 'group' );
				if ( 'group' === $layer->type ) {
					self::issue( $issues, $path, __( 'A group cannot be inside another group.', 'merck-del-moro-scene-slider' ) );
				} elseif ( ! isset( $by_id[ $layer->group ] ) || 'group' !== $by_id[ $layer->group ]->type ) {
					/* translators: %s: a group id. */
					self::issue( $issues, $path, sprintf( __( 'There is no group "%s" on this slide.', 'merck-del-moro-scene-slider' ), $layer->group ) );
				}
			}
		}
		return $issues;
	}
}
