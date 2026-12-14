<?php
/**
 * The Elementor widget: choose a slider; it prints the same markup as the block and the
 * shortcode (MDScene_Renderer). The live preview in Elementor's editor is drawn by the
 * player, which picks up widgets as Elementor adds or re-renders them.
 *
 * @package Merck_Del_Moro_Scene_Slider
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Merck Del Moro - Scene Slider widget.
 */
class MDScene_Elementor_Widget extends \Elementor\Widget_Base {

	/**
	 * Widget name.
	 *
	 * @return string
	 */
	public function get_name() {
		return 'merck-del-moro-scene-slider';
	}

	/**
	 * Widget title.
	 *
	 * @return string
	 */
	public function get_title() {
		return esc_html__( 'Merck Del Moro - Scene Slider', 'merck-del-moro-scene-slider' );
	}

	/**
	 * Widget icon.
	 *
	 * @return string
	 */
	public function get_icon() {
		return 'eicon-slider-push';
	}

	/**
	 * Widget categories.
	 *
	 * @return string[]
	 */
	public function get_categories() {
		return array( 'mdscene', 'general' );
	}

	/**
	 * Search keywords.
	 *
	 * @return string[]
	 */
	public function get_keywords() {
		return array( 'slider', 'carousel', 'hero', 'banner', 'slideshow', 'mdscene' );
	}

	/**
	 * Scripts the widget needs.
	 *
	 * @return string[]
	 */
	public function get_script_depends() {
		return array( MDScene_Renderer::HANDLE );
	}

	/**
	 * Styles the widget needs.
	 *
	 * @return string[]
	 */
	public function get_style_depends() {
		return array( MDScene_Renderer::HANDLE );
	}

	/**
	 * The output depends on the slider, which changes outside Elementor: never cache it.
	 *
	 * @return bool
	 */
	protected function is_dynamic_content(): bool {
		return true;
	}

	/**
	 * Controls.
	 */
	protected function register_controls() {
		$options = array( '' => esc_html__( '— Choose a slider —', 'merck-del-moro-scene-slider' ) );
		foreach ( MDScene_Repository::options() as $slider ) {
			$options[ (string) $slider['id'] ] = 'published' === $slider['status']
				? $slider['name']
				/* translators: %s: slider name. */
				: sprintf( esc_html__( '%s (draft)', 'merck-del-moro-scene-slider' ), $slider['name'] );
		}

		$this->start_controls_section(
			'section_slider',
			array( 'label' => esc_html__( 'Slider', 'merck-del-moro-scene-slider' ) )
		);

		$this->add_control(
			'slider_id',
			array(
				'label'   => esc_html__( 'Slider', 'merck-del-moro-scene-slider' ),
				'type'    => \Elementor\Controls_Manager::SELECT,
				'options' => $options,
				'default' => '',
			)
		);

		$this->add_control(
			'slider_note',
			array(
				'type'            => \Elementor\Controls_Manager::RAW_HTML,
				'raw'             => sprintf(
					'<div class="mdsc-el-note">%1$s <a href="%2$s" target="_blank" rel="noopener">%3$s</a></div>',
					esc_html__( 'Design and publish sliders in the Scene Slider builder. Visitors see a slider once it is published.', 'merck-del-moro-scene-slider' ),
					esc_url( admin_url( 'admin.php?page=mdscene' ) ),
					esc_html__( 'Open Scene Slider', 'merck-del-moro-scene-slider' )
				),
				'content_classes' => 'elementor-descriptor',
			)
		);

		$this->end_controls_section();
	}

	/**
	 * Front-end and preview output.
	 */
	protected function render() {
		$settings = $this->get_settings_for_display();
		$id       = isset( $settings['slider_id'] ) ? absint( $settings['slider_id'] ) : 0;
		echo MDScene_Renderer::render( $id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- MDScene_Renderer::render() escapes every value it prints.
	}
}
