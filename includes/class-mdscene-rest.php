<?php
/**
 * The REST API used by the builder, the block editor and the Elementor widget.
 *
 * Namespace mdscene/v1, every route for users with the plugin's capability
 * (MDScene_Plugin::capability(), "edit_pages" by default):
 *
 *   GET    /sliders                 list, with a summary of each and the pages that use it
 *   GET    /sliders/options         id, name and status of every slider (pickers)
 *   POST   /sliders                 create { name, document? }
 *   GET    /sliders/<id>            one slider with its draft and published documents
 *   PATCH  /sliders/<id>            rename { name }
 *   DELETE /sliders/<id>            delete it
 *   PUT    /sliders/<id>/draft      save the editor's document { document, baseVersion, force? };
 *                                   409 { draftVersion, document } when someone saved in between
 *   POST   /sliders/<id>/publish    publish the draft
 *   POST   /sliders/<id>/unpublish  take it off the site
 *   POST   /sliders/<id>/duplicate  copy as a new draft
 *
 * Every document goes through MDScene_Schema::parse() before it is stored.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * REST routes.
 */
class MDScene_Rest {

	const NS = 'mdscene/v1';

	/**
	 * Registers the routes.
	 */
	public static function register_routes() {
		$id_arg = array(
			'id' => array(
				'type'              => 'integer',
				'required'          => true,
				'minimum'           => 1,
				'sanitize_callback' => 'absint',
			),
		);
		$can    = array( __CLASS__, 'can_edit' );

		register_rest_route(
			self::NS,
			'/sliders',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'list_sliders' ),
					'permission_callback' => $can,
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'create_slider' ),
					'permission_callback' => $can,
					'args'                => array(
						'name'     => array(
							'type'     => 'string',
							'required' => true,
						),
						'document' => array(
							'type' => 'object',
						),
					),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/sliders/options',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'list_options' ),
				'permission_callback' => $can,
			)
		);

		register_rest_route(
			self::NS,
			'/sliders/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'get_slider' ),
					'permission_callback' => $can,
					'args'                => $id_arg,
				),
				array(
					'methods'             => 'PATCH',
					'callback'            => array( __CLASS__, 'rename_slider' ),
					'permission_callback' => $can,
					'args'                => array_merge(
						$id_arg,
						array(
							'name' => array(
								'type'     => 'string',
								'required' => true,
							),
						)
					),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( __CLASS__, 'delete_slider' ),
					'permission_callback' => $can,
					'args'                => $id_arg,
				),
			)
		);

		register_rest_route(
			self::NS,
			'/sliders/(?P<id>\d+)/draft',
			array(
				'methods'             => 'PUT',
				'callback'            => array( __CLASS__, 'save_draft' ),
				'permission_callback' => $can,
				'args'                => array_merge(
					$id_arg,
					array(
						'baseVersion' => array(
							'type'     => 'integer',
							'required' => true,
							'minimum'  => 0,
						),
						'force'       => array(
							'type'    => 'boolean',
							'default' => false,
						),
					)
				),
			)
		);

		foreach ( array( 'publish', 'unpublish', 'duplicate' ) as $action ) {
			register_rest_route(
				self::NS,
				'/sliders/(?P<id>\d+)/' . $action,
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, $action . '_slider' ),
					'permission_callback' => $can,
					'args'                => $id_arg,
				)
			);
		}
	}

	/**
	 * Permission callback.
	 *
	 * @return bool|WP_Error
	 */
	public static function can_edit() {
		if ( current_user_can( MDScene_Plugin::capability() ) ) {
			return true;
		}
		return new WP_Error( 'mdscene_forbidden', __( 'You are not allowed to manage sliders.', 'merck-del-moro-scene-slider' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * A clean name: plain text, at most 120 characters.
	 *
	 * @param mixed $value The name.
	 * @return string|WP_Error
	 */
	private static function clean_name( $value ) {
		$name = trim( sanitize_text_field( (string) $value ) );
		$name = mb_substr( str_replace( array( '<', '>' ), '', $name ), 0, 120 );
		if ( '' === $name ) {
			return new WP_Error( 'mdscene_name', __( 'Give the slider a name.', 'merck-del-moro-scene-slider' ), array( 'status' => 400 ) );
		}
		return $name;
	}

	/**
	 * A 422 response with the validator's issues.
	 *
	 * @param array $issues The issues.
	 * @return WP_Error
	 */
	private static function invalid( $issues ) {
		$first   = isset( $issues[0] ) ? $issues[0] : array(
			'path'    => '',
			'message' => '',
		);
		$message = $first['message'] ? ( $first['path'] ? $first['path'] . ': ' : '' ) . $first['message'] : __( 'The slider is not valid.', 'merck-del-moro-scene-slider' );
		return new WP_Error(
			'mdscene_invalid',
			$message,
			array(
				'status' => 422,
				'issues' => $issues,
			)
		);
	}

	/**
	 * 404 for a missing slider.
	 *
	 * @return WP_Error
	 */
	private static function missing() {
		return new WP_Error( 'mdscene_not_found', __( 'This slider no longer exists.', 'merck-del-moro-scene-slider' ), array( 'status' => 404 ) );
	}

	/**
	 * The slider of a request, or an error.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return array|WP_Error
	 */
	private static function row( $request ) {
		$row = MDScene_Repository::find( (int) $request['id'] );
		return $row ? $row : self::missing();
	}

	/**
	 * GET /sliders.
	 *
	 * @return WP_REST_Response
	 */
	public static function list_sliders() {
		$usage = MDScene_Usage::map();
		$items = array();
		foreach ( MDScene_Repository::all() as $row ) {
			$id      = (int) $row['id'];
			$items[] = MDScene_Repository::to_api( $row, false, isset( $usage[ $id ] ) ? $usage[ $id ] : array() );
		}
		return rest_ensure_response( array( 'sliders' => $items ) );
	}

	/**
	 * GET /sliders/options.
	 *
	 * @return WP_REST_Response
	 */
	public static function list_options() {
		return rest_ensure_response( array( 'sliders' => MDScene_Repository::options() ) );
	}

	/**
	 * POST /sliders.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function create_slider( $request ) {
		$name = self::clean_name( $request->get_param( 'name' ) );
		if ( is_wp_error( $name ) ) {
			return $name;
		}
		$params = $request->get_json_params();
		$input  = is_array( $params ) && isset( $params['document'] ) ? $params['document'] : MDScene_Schema::empty_document();
		$parsed = MDScene_Schema::parse( $input );
		if ( ! $parsed['ok'] ) {
			return self::invalid( $parsed['issues'] );
		}
		$id = MDScene_Repository::create( $name, $parsed['document'] );
		if ( ! $id ) {
			return new WP_Error( 'mdscene_db', __( 'The slider could not be saved. Please try again.', 'merck-del-moro-scene-slider' ), array( 'status' => 500 ) );
		}
		/**
		 * Fires after a slider is created.
		 *
		 * @param int $id The slider id.
		 */
		do_action( 'mdscene_slider_created', $id );
		$response = rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( MDScene_Repository::find( $id ) ) ) );
		$response->set_status( 201 );
		return $response;
	}

	/**
	 * GET /sliders/<id>.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		return rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( $row, true ) ) );
	}

	/**
	 * PATCH /sliders/<id>.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function rename_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$name = self::clean_name( $request->get_param( 'name' ) );
		if ( is_wp_error( $name ) ) {
			return $name;
		}
		MDScene_Repository::rename( (int) $row['id'], $name );
		return rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( MDScene_Repository::find( (int) $row['id'] ) ) ) );
	}

	/**
	 * PUT /sliders/<id>/draft.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function save_draft( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$params = $request->get_json_params();
		$parsed = MDScene_Schema::parse( is_array( $params ) && isset( $params['document'] ) ? $params['document'] : null );
		if ( ! $parsed['ok'] ) {
			return self::invalid( $parsed['issues'] );
		}
		$id      = (int) $row['id'];
		$written = MDScene_Repository::save_draft( $id, $parsed['document'], (int) $request->get_param( 'baseVersion' ), (bool) $request->get_param( 'force' ) );
		$current = MDScene_Repository::find( $id );
		if ( ! $current ) {
			return self::missing();
		}
		if ( ! $written ) {
			return new WP_Error(
				'mdscene_conflict',
				__( 'Someone else saved this slider while you were editing.', 'merck-del-moro-scene-slider' ),
				array(
					'status'       => 409,
					'draftVersion' => (int) $current['draft_version'],
					'document'     => MDScene_Schema::decode( $current['draft'] ),
				)
			);
		}
		return rest_ensure_response(
			array(
				'draftVersion' => (int) $current['draft_version'],
				'updatedAt'    => MDScene_Repository::to_api( $current )['updatedAt'],
			)
		);
	}

	/**
	 * POST /sliders/<id>/publish.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function publish_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$parsed = MDScene_Schema::parse( MDScene_Schema::decode( $row['draft'], true ) );
		if ( ! $parsed['ok'] ) {
			return self::invalid( $parsed['issues'] );
		}
		MDScene_Repository::publish( (int) $row['id'], $parsed['document'] );
		self::purge_caches( (int) $row['id'] );
		/**
		 * Fires after a slider is published (for example, to clear a page cache).
		 *
		 * @param int $id The slider id.
		 */
		do_action( 'mdscene_slider_published', (int) $row['id'] );
		return rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( MDScene_Repository::find( (int) $row['id'] ) ) ) );
	}

	/**
	 * POST /sliders/<id>/unpublish.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function unpublish_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		MDScene_Repository::unpublish( (int) $row['id'] );
		self::purge_caches( (int) $row['id'] );
		/**
		 * Fires after a slider is taken off the site.
		 *
		 * @param int $id The slider id.
		 */
		do_action( 'mdscene_slider_unpublished', (int) $row['id'] );
		return rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( MDScene_Repository::find( (int) $row['id'] ) ) ) );
	}

	/**
	 * POST /sliders/<id>/duplicate.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function duplicate_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$parsed = MDScene_Schema::parse( MDScene_Schema::decode( $row['draft'], true ) );
		if ( ! $parsed['ok'] ) {
			return self::invalid( $parsed['issues'] );
		}
		/* translators: %s: the name of the slider that was copied. */
		$name = mb_substr( sprintf( __( '%s (copy)', 'merck-del-moro-scene-slider' ), $row['name'] ), 0, 120 );
		$id   = MDScene_Repository::create( $name, $parsed['document'] );
		if ( ! $id ) {
			return new WP_Error( 'mdscene_db', __( 'The slider could not be copied. Please try again.', 'merck-del-moro-scene-slider' ), array( 'status' => 500 ) );
		}
		$response = rest_ensure_response( array( 'slider' => MDScene_Repository::to_api( MDScene_Repository::find( $id ) ) ) );
		$response->set_status( 201 );
		return $response;
	}

	/**
	 * DELETE /sliders/<id>.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function delete_slider( $request ) {
		$row = self::row( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		MDScene_Repository::delete( (int) $row['id'] );
		self::purge_caches( (int) $row['id'] );
		/**
		 * Fires after a slider is deleted.
		 *
		 * @param int $id The slider id.
		 */
		do_action( 'mdscene_slider_deleted', (int) $row['id'] );
		return rest_ensure_response(
			array(
				'deleted' => true,
				'id'      => (int) $row['id'],
			)
		);
	}

	/**
	 * Pages show sliders inline, so a full-page cache would keep the old version: clear the
	 * pages that place this slider (WordPress' own caches; cache plugins listen to the actions above).
	 *
	 * @param int $id The slider id.
	 */
	private static function purge_caches( $id ) {
		$usage = MDScene_Usage::map();
		if ( empty( $usage[ $id ] ) ) {
			return;
		}
		foreach ( $usage[ $id ] as $place ) {
			clean_post_cache( (int) $place['id'] );
			if ( 'elementor' === $place['via'] ) {
				// Elementor caches rendered widgets per post; dropping the cache makes it render again.
				delete_post_meta( (int) $place['id'], '_elementor_element_cache' );
			}
		}
	}
}
