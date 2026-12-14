<?php
/**
 * Creates and updates the plugin's database table.
 *
 * The table is created on activation and brought up to date whenever the stored schema version
 * differs from MDSCENE_DB_VERSION (activation hooks do not run when a plugin is updated, so
 * the check also runs on every admin request, which costs one cached option read). On multisite,
 * a network activation installs the table on every site, and sites created later get it too.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Installation, upgrades and the table definition.
 */
class MDScene_Installer {

	const OPTION_DB_VERSION = 'mdscene_db_version';

	/**
	 * The sliders table, with the site's prefix.
	 *
	 * @return string
	 */
	public static function table() {
		global $wpdb;
		return $wpdb->prefix . 'mdscene_sliders';
	}

	/**
	 * Activation: install on this site, or on every site of a network activation.
	 *
	 * @param bool $network_wide Whether the plugin is being activated for the whole network.
	 */
	public static function activate( $network_wide = false ) {
		if ( is_multisite() && $network_wide ) {
			$sites = get_sites(
				array(
					'fields' => 'ids',
					'number' => 0,
				)
			);
			foreach ( $sites as $site_id ) {
				switch_to_blog( (int) $site_id );
				self::install();
				restore_current_blog();
			}
			return;
		}
		self::install();
	}

	/**
	 * Deactivation keeps every slider: data is removed only by uninstall.php, and only when the
	 * "Remove all data when the plugin is deleted" setting is on.
	 */
	public static function deactivate() {
		wp_cache_flush_group( 'mdscene' );
	}

	/**
	 * A site created on a network where the plugin is network-active.
	 *
	 * @param WP_Site $site The new site.
	 */
	public static function on_new_site( $site ) {
		if ( ! function_exists( 'is_plugin_active_for_network' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		if ( is_plugin_active_for_network( plugin_basename( MDSCENE_FILE ) ) ) {
			switch_to_blog( (int) $site->blog_id );
			self::install();
			restore_current_blog();
		}
	}

	/**
	 * Drops the table of a site that is deleted.
	 *
	 * @param array $tables The tables WordPress drops with the site.
	 * @return array
	 */
	public static function on_delete_site_tables( $tables ) {
		$tables[] = self::table();
		return $tables;
	}

	/**
	 * Upgrades the table when the plugin was updated in place.
	 */
	public static function maybe_upgrade() {
		if ( get_option( self::OPTION_DB_VERSION ) !== MDSCENE_DB_VERSION ) {
			self::install();
		}
	}

	/**
	 * Creates the table or brings it up to date (dbDelta only adds what is missing).
	 */
	public static function install() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$table           = self::table();
		$charset_collate = $wpdb->get_charset_collate();

		// dbDelta is strict about this format: one column per line, two spaces after PRIMARY KEY,
		// and KEY rather than INDEX.
		$sql = "CREATE TABLE {$table} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  name varchar(191) NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'draft',
  draft longtext NOT NULL,
  published longtext NULL,
  draft_version int(10) unsigned NOT NULL DEFAULT 1,
  author_id bigint(20) unsigned NOT NULL DEFAULT 0,
  modified_by bigint(20) unsigned NOT NULL DEFAULT 0,
  created_at datetime NULL DEFAULT NULL,
  updated_at datetime NULL DEFAULT NULL,
  published_at datetime NULL DEFAULT NULL,
  PRIMARY KEY  (id),
  KEY status (status),
  KEY updated_at (updated_at)
) {$charset_collate};";

		dbDelta( $sql );

		update_option( self::OPTION_DB_VERSION, MDSCENE_DB_VERSION, true );
		if ( false === get_option( 'mdscene_settings' ) ) {
			add_option(
				'mdscene_settings',
				array(
					'remove_data'    => false,
					'always_enqueue' => false,
				)
			);
		}
	}
}
