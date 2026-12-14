<?php
/**
 * Reads and writes sliders in the plugin's table.
 *
 * Every query is prepared. Published documents are cached in the object cache (group
 * "mdscene"), since the site reads them on every page that shows a slider; the cache is
 * cleared whenever a slider is published, taken offline, saved or deleted.
 *
 * phpcs:disable WordPress.DB.DirectDatabaseQuery -- A custom table: there is no WordPress API for it. Reads are cached.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Slider storage.
 */
class MDScene_Repository {

	const CACHE_GROUP = 'mdscene';

	/**
	 * The current time in UTC, for the datetime columns.
	 *
	 * @return string
	 */
	private static function now() {
		return current_time( 'mysql', true );
	}

	/**
	 * Clears the cached copies of one slider.
	 *
	 * @param int $id The slider id.
	 */
	public static function flush( $id ) {
		wp_cache_delete( 'published_' . (int) $id, self::CACHE_GROUP );
		wp_cache_delete( 'row_' . (int) $id, self::CACHE_GROUP );
		wp_cache_delete( 'list', self::CACHE_GROUP );
	}

	/**
	 * All sliders, newest change first, without their documents.
	 *
	 * @param int $limit Maximum rows.
	 * @return array Rows as associative arrays (with draft, for the summary).
	 */
	public static function all( $limit = 500 ) {
		global $wpdb;
		$table = MDScene_Installer::table();
		return (array) $wpdb->get_results(
			$wpdb->prepare( "SELECT id, name, status, draft, draft_version, author_id, modified_by, created_at, updated_at, published_at, (published IS NOT NULL) AS has_published FROM %i ORDER BY updated_at DESC, id DESC LIMIT %d", $table, $limit ),
			ARRAY_A
		);
	}

	/**
	 * Id, name and status of every slider (for the block and widget pickers). Cached.
	 *
	 * @return array
	 */
	public static function options() {
		$cached = wp_cache_get( 'list', self::CACHE_GROUP );
		if ( is_array( $cached ) ) {
			return $cached;
		}
		global $wpdb;
		$table = MDScene_Installer::table();
		$rows  = (array) $wpdb->get_results( $wpdb->prepare( "SELECT id, name, status FROM %i ORDER BY name ASC LIMIT 1000", $table ), ARRAY_A );
		$rows  = array_map(
			static function ( $row ) {
				return array(
					'id'     => (int) $row['id'],
					'name'   => (string) $row['name'],
					'status' => (string) $row['status'],
				);
			},
			$rows
		);
		wp_cache_set( 'list', $rows, self::CACHE_GROUP, HOUR_IN_SECONDS );
		return $rows;
	}

	/**
	 * One slider with both documents.
	 *
	 * @param int $id The slider id.
	 * @return array|null
	 */
	public static function find( $id ) {
		global $wpdb;
		$table = MDScene_Installer::table();
		$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM %i WHERE id = %d", $table, (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * The published document and name of a slider, for the site. Cached.
	 *
	 * @param int $id The slider id.
	 * @return array|null { id, name, json } or null while it is not published.
	 */
	public static function published( $id ) {
		$id  = (int) $id;
		$key = 'published_' . $id;
		$hit = wp_cache_get( $key, self::CACHE_GROUP );
		if ( is_array( $hit ) ) {
			return $hit['found'] ? $hit['value'] : null;
		}
		global $wpdb;
		$table = MDScene_Installer::table();
		$row   = $wpdb->get_row( $wpdb->prepare( "SELECT id, name, published FROM %i WHERE id = %d AND status = 'published'", $table, $id ), ARRAY_A );
		$value = $row && is_string( $row['published'] ) && '' !== $row['published'] ? array(
			'id'   => (int) $row['id'],
			'name' => (string) $row['name'],
			'json' => $row['published'],
		) : null;
		wp_cache_set(
			$key,
			array(
				'found' => (bool) $value,
				'value' => $value,
			),
			self::CACHE_GROUP,
			DAY_IN_SECONDS
		);
		return $value;
	}

	/**
	 * Creates a slider as a draft.
	 *
	 * @param string $name     The name.
	 * @param object $document A validated document.
	 * @return int|false The new id.
	 */
	public static function create( $name, $document ) {
		global $wpdb;
		$now = self::now();
		$ok  = $wpdb->insert(
			MDScene_Installer::table(),
			array(
				'name'          => $name,
				'status'        => 'draft',
				'draft'         => MDScene_Schema::encode( $document ),
				'draft_version' => 1,
				'author_id'     => get_current_user_id(),
				'modified_by'   => get_current_user_id(),
				'created_at'    => $now,
				'updated_at'    => $now,
			),
			array( '%s', '%s', '%s', '%d', '%d', '%d', '%s', '%s' )
		);
		if ( ! $ok ) {
			return false;
		}
		$id = (int) $wpdb->insert_id;
		self::flush( $id );
		return $id;
	}

	/**
	 * Renames a slider.
	 *
	 * @param int    $id   The slider id.
	 * @param string $name The new name.
	 * @return bool
	 */
	public static function rename( $id, $name ) {
		global $wpdb;
		$ok = false !== $wpdb->update(
			MDScene_Installer::table(),
			array(
				'name'        => $name,
				'modified_by' => get_current_user_id(),
				'updated_at'  => self::now(),
			),
			array( 'id' => (int) $id ),
			array( '%s', '%d', '%s' ),
			array( '%d' )
		);
		self::flush( $id );
		return $ok;
	}

	/**
	 * Saves the editor's draft. The version check runs inside the write, so two saves cannot
	 * both win: with a stale $base_version nothing is written.
	 *
	 * @param int    $id           The slider id.
	 * @param object $document     A validated document.
	 * @param int    $base_version The draft version the editor started from.
	 * @param bool   $force        Save even if someone else saved in between.
	 * @return bool Whether the draft was written.
	 */
	public static function save_draft( $id, $document, $base_version, $force = false ) {
		global $wpdb;
		$table = MDScene_Installer::table();
		$json  = MDScene_Schema::encode( $document );
		if ( $force ) {
			$rows = $wpdb->query( $wpdb->prepare( "UPDATE %i SET draft = %s, draft_version = draft_version + 1, modified_by = %d, updated_at = %s WHERE id = %d", $table, $json, get_current_user_id(), self::now(), (int) $id ) );
		} else {
			$rows = $wpdb->query( $wpdb->prepare( "UPDATE %i SET draft = %s, draft_version = draft_version + 1, modified_by = %d, updated_at = %s WHERE id = %d AND draft_version = %d", $table, $json, get_current_user_id(), self::now(), (int) $id, (int) $base_version ) );
		}
		self::flush( $id );
		return (int) $rows > 0;
	}

	/**
	 * Publishes a validated document (the draft).
	 *
	 * @param int    $id       The slider id.
	 * @param object $document The validated draft.
	 * @return bool
	 */
	public static function publish( $id, $document ) {
		global $wpdb;
		$now = self::now();
		$ok  = false !== $wpdb->update(
			MDScene_Installer::table(),
			array(
				'published'    => MDScene_Schema::encode( $document ),
				'status'       => 'published',
				'published_at' => $now,
				'updated_at'   => $now,
				'modified_by'  => get_current_user_id(),
			),
			array( 'id' => (int) $id ),
			array( '%s', '%s', '%s', '%s', '%d' ),
			array( '%d' )
		);
		self::flush( $id );
		return $ok;
	}

	/**
	 * Takes a slider off the site (pages placing it show nothing in its place).
	 *
	 * @param int $id The slider id.
	 * @return bool
	 */
	public static function unpublish( $id ) {
		global $wpdb;
		$table = MDScene_Installer::table();
		$ok    = false !== $wpdb->query( $wpdb->prepare( "UPDATE %i SET published = NULL, status = 'draft', published_at = NULL, updated_at = %s, modified_by = %d WHERE id = %d", $table, self::now(), get_current_user_id(), (int) $id ) );
		self::flush( $id );
		return $ok;
	}

	/**
	 * Deletes a slider.
	 *
	 * @param int $id The slider id.
	 * @return bool
	 */
	public static function delete( $id ) {
		global $wpdb;
		$ok = (bool) $wpdb->delete( MDScene_Installer::table(), array( 'id' => (int) $id ), array( '%d' ) );
		self::flush( $id );
		return $ok;
	}

	/**
	 * The row as the REST API returns it.
	 *
	 * @param array $row          A database row.
	 * @param bool  $with_docs    Include the draft and published documents.
	 * @param array $used_on      Where the slider is placed.
	 * @return array
	 */
	public static function to_api( $row, $with_docs = false, $used_on = array() ) {
		$draft_json = isset( $row['draft'] ) ? $row['draft'] : '';
		$item       = array(
			'id'           => (int) $row['id'],
			'name'         => (string) $row['name'],
			'status'       => 'published' === $row['status'] ? 'published' : 'draft',
			'draftVersion' => (int) $row['draft_version'],
			'createdAt'    => self::iso( $row['created_at'] ),
			'updatedAt'    => self::iso( $row['updated_at'] ),
			'publishedAt'  => self::iso( $row['published_at'] ),
			'editedBy'     => self::user_name( (int) $row['modified_by'] ),
			'shortcode'    => sprintf( '[mdscene id="%d"]', (int) $row['id'] ),
			'summary'      => MDScene_Schema::summarize( $draft_json ),
			'usedOn'       => $used_on,
		);
		if ( $with_docs ) {
			$draft             = MDScene_Schema::decode( $draft_json );
			$item['draft']     = $draft ? $draft : MDScene_Schema::empty_document();
			$item['published'] = isset( $row['published'] ) ? MDScene_Schema::decode( $row['published'] ) : null;
		}
		return $item;
	}

	/**
	 * A UTC datetime column as ISO 8601.
	 *
	 * @param string|null $value The column.
	 * @return string|null
	 */
	private static function iso( $value ) {
		if ( ! $value || '0000-00-00 00:00:00' === $value ) {
			return null;
		}
		$time = strtotime( $value . ' UTC' );
		return $time ? gmdate( 'Y-m-d\TH:i:s\Z', $time ) : null;
	}

	/**
	 * A user's display name.
	 *
	 * @param int $user_id The user id.
	 * @return string|null
	 */
	private static function user_name( $user_id ) {
		if ( ! $user_id ) {
			return null;
		}
		$user = get_userdata( $user_id );
		return $user ? $user->display_name : null;
	}
}
