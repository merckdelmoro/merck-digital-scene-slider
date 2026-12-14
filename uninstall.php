<?php
/**
 * Runs when the plugin is deleted from the Plugins screen.
 *
 * Sliders are removed only when "Remove all sliders and settings when the plugin is deleted"
 * is on (Scene Slider › Settings), so deleting and reinstalling the plugin keeps them by default.
 * On multisite, each site follows its own setting.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

/**
 * Removes the plugin's data on the current site, if its setting says so.
 */
function mdscene_slider_uninstall_site() {
	global $wpdb;
	$settings = get_option( 'mdscene_settings', array() );
	if ( ! is_array( $settings ) || empty( $settings['remove_data'] ) ) {
		return;
	}
	$table = $wpdb->prefix . 'mdscene_sliders';
	$wpdb->query( $wpdb->prepare( "DROP TABLE IF EXISTS %i", $table ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Dropping the plugin's own table on uninstall.
	delete_option( 'mdscene_settings' );
	delete_option( 'mdscene_db_version' );
	wp_cache_flush_group( 'mdscene' );
}

if ( is_multisite() ) {
	$mdscene_sites = get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	);
	foreach ( $mdscene_sites as $mdscene_site ) {
		switch_to_blog( (int) $mdscene_site );
		mdscene_slider_uninstall_site();
		restore_current_blog();
	}
} else {
	mdscene_slider_uninstall_site();
}
