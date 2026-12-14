<?php
/**
 * Finds where sliders are placed: in post content (the block and the shortcode) and in
 * Elementor layouts. Used by the admin list ("Used on") and when deleting a slider.
 *
 * phpcs:disable WordPress.DB.DirectDatabaseQuery -- A search across post content and Elementor data; WP_Query cannot search post meta values with LIKE efficiently. Admin only.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Slider usage.
 */
class MDScene_Usage {

	/**
	 * Every place a slider is used: slider id => list of { id, title, type, status, live, via, editUrl, viewUrl }.
	 *
	 * @return array
	 */
	public static function map() {
		global $wpdb;
		$usage    = array();
		$statuses = array( 'publish', 'draft', 'pending', 'private', 'future' );
		$in       = implode( ',', array_fill( 0, count( $statuses ), '%s' ) );

		// Blocks and shortcodes in post content.
		$posts = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT ID, post_title, post_type, post_status, post_content FROM {$wpdb->posts} WHERE post_content LIKE %s AND post_type NOT IN ('revision', 'nav_menu_item') AND post_status IN ({$in}) ORDER BY post_modified DESC LIMIT 400", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $in holds only placeholders.
				array_merge( array( '%' . $wpdb->esc_like( 'mdscene' ) . '%' ), $statuses )
			)
		);
		foreach ( (array) $posts as $post ) {
			$ids = array();
			if ( preg_match_all( '/\[mdscene[^\]]*\bid\s*=\s*["\']?(\d+)/i', $post->post_content, $m ) ) {
				$ids = array_merge( $ids, $m[1] );
			}
			if ( preg_match_all( '/<!--\s*wp:mdscene\/slider\s+\{[^}]*"sliderId"\s*:\s*(\d+)/', $post->post_content, $m ) ) {
				$ids = array_merge( $ids, $m[1] );
			}
			foreach ( array_unique( array_map( 'intval', $ids ) ) as $id ) {
				$usage[ $id ][] = self::entry( $post, 'block' );
			}
		}

		// Elementor layouts.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT p.ID, p.post_title, p.post_type, p.post_status, m.meta_value FROM {$wpdb->postmeta} m INNER JOIN {$wpdb->posts} p ON p.ID = m.post_id WHERE m.meta_key = '_elementor_data' AND m.meta_value LIKE %s AND p.post_type <> 'revision' AND p.post_status IN ({$in}) LIMIT 400", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $in holds only placeholders.
				array_merge( array( '%' . $wpdb->esc_like( 'merck-del-moro-scene-slider' ) . '%' ), $statuses )
			)
		);
		foreach ( (array) $rows as $row ) {
			if ( preg_match_all( '/"slider_id"\s*:\s*"?(\d+)/', $row->meta_value, $m ) ) {
				foreach ( array_unique( array_map( 'intval', $m[1] ) ) as $id ) {
					$usage[ $id ][] = self::entry( $row, 'elementor' );
				}
			}
		}
		return $usage;
	}

	/**
	 * One place.
	 *
	 * @param object $post A row with ID, post_title, post_type and post_status.
	 * @param string $via  block (block or shortcode) or elementor.
	 * @return array
	 */
	private static function entry( $post, $via ) {
		$title = '' !== trim( $post->post_title ) ? $post->post_title : __( '(no title)', 'merck-del-moro-scene-slider' );
		return array(
			'id'      => (int) $post->ID,
			'title'   => wp_strip_all_tags( $title ),
			'type'    => (string) $post->post_type,
			'status'  => (string) $post->post_status,
			'live'    => 'publish' === $post->post_status,
			'via'     => $via,
			'editUrl' => 'elementor' === $via ? add_query_arg(
				array(
					'post'   => (int) $post->ID,
					'action' => 'elementor',
				),
				admin_url( 'post.php' )
			) : get_edit_post_link( (int) $post->ID, 'raw' ),
			'viewUrl' => get_permalink( (int) $post->ID ),
		);
	}
}
