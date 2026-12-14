<?php
/**
 * Plugin Name:       Merck Del Moro - Scene Slider
 * Plugin URI:        https://wordpress.org/plugins/merck-del-moro-scene-slider/
 * Description:       A visual slider, carousel and hero builder with layers, keyframe animations, Ken Burns backgrounds and per-device layouts. Place sliders with the block, the shortcode or the Elementor widget.
 * Version:           1.1.0
 * Requires at least: 6.6
 * Requires PHP:      7.4
 * Author:            merckdelmoro
 * Author URI:        https://profiles.wordpress.org/merckdelmoro/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       merck-del-moro-scene-slider
 * Domain Path:       /languages
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'MDSCENE_VERSION', '1.1.0' );
define( 'MDSCENE_DB_VERSION', '1.0.0' );
define( 'MDSCENE_FILE', __FILE__ );
define( 'MDSCENE_DIR', plugin_dir_path( __FILE__ ) );
define( 'MDSCENE_URL', plugin_dir_url( __FILE__ ) );

require_once MDSCENE_DIR . 'includes/class-mdscene-installer.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-schema.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-repository.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-usage.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-renderer.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-rest.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-shortcode.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-block.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-admin.php';
require_once MDSCENE_DIR . 'includes/class-mdscene-plugin.php';

register_activation_hook( __FILE__, array( 'MDScene_Installer', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'MDScene_Installer', 'deactivate' ) );

MDScene_Plugin::instance();
