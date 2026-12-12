=== Merck Digital - Scene Slider ===
Contributors: merckdelmoro
Donate link: https://paypal.me/MDelMoro
Tags: slider, carousel, hero, slideshow, elementor
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Visual slider, carousel and hero builder with layers, keyframe animations and device layouts. Use it as a block, shortcode or Elementor widget.

== Description ==

Merck Digital - Scene Slider is a visual builder for sliders, carousels and hero scenes. Design on a real stage at desktop, laptop, tablet and phone sizes, animate every layer on a timeline, publish, and place the slider anywhere on your site.

= Three ways to place a slider, one result =

* **Block editor**: add the *Merck Digital - Scene Slider* block and choose a slider.
* **Shortcode**: `[mdscene id="1"]`, in any post, page, widget or theme template.
* **Elementor**: drag the *Merck Digital - Scene Slider* widget onto the page (when Elementor is active).

All three print the slider the same way and load the same small player only on pages that show a slider, so you can use them side by side on one page without conflicts.

= The builder =

* **Layers**: headings, text, buttons, images, shapes, icons (60 built-in), and groups that move, hide and animate as one.
* **Stage editing**: drag to move, resize from the corner handle, snap to a grid and to the centre and edges, nudge with the arrow keys, lock layers, and measure positions from any edge.
* **Four screen sizes**: every position, size, font size and alignment can differ on desktop, laptop, tablet and phone; phones and tablets also turn sideways. Hide any layer on any screen size.
* **Animations**: 14 entrance effects, 9 exit effects, 7 looping effects, up to 6 keyframe steps per layer, and a timeline where you drag bars to change timing.
* **Highlighted words**: put `*asterisks*` around words to give them an accent colour, an underline, a box (with its own text colour) or a colour sweep.
* **Backgrounds**: colour, gradient, image or muted looping video, with overlay, blur and Ken Burns zoom or pan, per slide or one background behind every slide.
* **Slider types**: slider (one slide at a time, 7 transitions), carousel (several items side by side, per screen size) and hero scene (one slide, no navigation).
* **Navigation**: arrows in three styles, dots, lines or numbers, thumbnails, a progress bar, swipe, keyboard, autoplay with pause on hover, and a pause button.
* **Scroll effects**: parallax backgrounds, or pin the slider and scroll through its slides.
* **Layer area**: keep layers in a centred box matching your theme's content width while backgrounds stay edge to edge.
* **Theme aware**: colours and fonts from your theme's palette (theme.json) stay linked, so the slider follows a theme change.
* **Templates**: start from 9 ready-made designs (showcase, hero scene, full-screen slider, split promo, card carousel, quotes, announcement, scroll story, or blank).
* **Safe editing**: drafts save automatically; visitors see a slider only after you publish it. If two people edit the same slider, nobody's work is overwritten by surprise.
* **Undo and redo**, duplicate slides and layers, import and export sliders as files, and a list that shows where each slider is used.

= Built for visitors =

* The page holds the slider's space before it starts, so the page does not jump.
* Respects "reduce motion": animations, autoplay and scroll effects turn off for visitors who ask for less motion.
* Keyboard and screen-reader friendly: labelled controls, slide announcements, and a pause button.
* Autoplay pauses when the slider is off screen or the tab is hidden.
* No jQuery, no external requests, no tracking. The player script is deferred and loads only where a slider is shown.

= Privacy =

Merck Digital - Scene Slider does not collect any data, set cookies, or contact any external service. Images and videos you add are loaded from the addresses you choose (usually your own media library).

== Installation ==

1. Upload the `merck-digital-scene-slider` folder to `/wp-content/plugins/`, or install the plugin from **Plugins › Add New**.
2. Activate it. The plugin creates its database table on activation (on multisite, for every site when network-activated).
3. Go to **Scene Slider › Add new**, pick a template and design your slider.
4. Click **Publish**, then place it with the block, the shortcode or the Elementor widget.

== Frequently Asked Questions ==

= Do I need Elementor? =

No. The block and the shortcode work on any site. The Elementor widget appears only when Elementor is active.

= Can I use the same slider several times on one page? =

Yes. Each copy runs on its own, and you can mix the block, the shortcode and the widget on one page.

= Why do visitors see nothing where I placed a slider? =

The slider is still a draft. Open it in **Scene Slider › Sliders** and click **Publish**. Signed-in editors see a short notice in its place to remind them; visitors see nothing.

= My page builder or optimisation plugin loads content later. Will the slider still start? =

Yes. The player watches the page and starts sliders that appear later (AJAX content, Elementor's live preview, infinite scroll), and stops sliders that are removed.

= Can I load the player on every page? =

Yes: **Scene Slider › Settings › Load the player on every page**. This helps when a theme or plugin prints sliders in a way WordPress cannot see in advance (for example, shortcodes in custom fields rendered late).

= Who can create and edit sliders? =

Users who can edit pages (Editors and Administrators). Developers can change this with the `mdscene_capability` filter.

= What happens to my sliders if I delete the plugin? =

They are kept, so reinstalling brings them back. To remove everything when the plugin is deleted, turn on **Scene Slider › Settings › Remove all sliders and settings when the plugin is deleted**.

= Can I move a slider to another site? =

Yes. Use **Export** on the slider's card to download a `.mdscene.json` file, and **Import** on the other site. Images keep their addresses, so upload them to the new site if needed.

= Is there a hook to change a slider before it is shown? =

Yes. `mdscene_slider_document` filters the published document (an object) and `mdscene_slider_classes` filters the wrapper's CSS classes. Actions run when a slider is created, published, unpublished or deleted: `mdscene_slider_created`, `mdscene_slider_published`, `mdscene_slider_unpublished`, `mdscene_slider_deleted`.

== Screenshots ==

1. The slider list: previews, status, shortcodes and where each slider is used.
2. Starting a slider from one of the templates.
3. The visual editor: slides and layers, the stage, the timeline and the inspector.
4. Per-device editing: the same slide laid out for a phone.
5. The Merck Digital - Scene Slider block in the block editor.
6. The Elementor widget.
7. On the site: an announcement strip and a full-width hero.
8. On the site: a card carousel and a testimonial slider.
9. On the site: a full-screen slider.
10. Settings: how the player loads, and what happens on uninstall.

== Source code ==

The uncompiled TypeScript, React and CSS sources and the build tools are public at [github.com/merckdelmoro/merck-digital-scene-slider](https://github.com/merckdelmoro/merck-digital-scene-slider).

To rebuild the files in `build/`, run `npm install`, then `npm run build` (Node.js 22.22.2 or newer).

== Credits ==

* Interface and content icons: [Lucide](https://lucide.dev), ISC License, Copyright (c) Lucide Contributors.
* Built with WordPress' own React (`@wordpress/element`) and `@wordpress/scripts`.

== Support the plugin ==

Merck Digital - Scene Slider is free. If it saves you time, you can [buy me a coffee through PayPal](https://paypal.me/MDelMoro). Thank you!

== Changelog ==

= 1.1.0 =
* New: a text colour for highlighted words in the Box style.
* Improved: dragging in the colour picker is smooth. The editor now updates only what changed instead of redrawing the whole slider.
* Fixed: notices from WordPress and other plugins no longer appear inside the header of the Settings page.

= 1.0.0 =
* First release: visual builder with layers, groups, animations, keyframes and a timeline; slider, carousel and hero types; four screen sizes; block, shortcode and Elementor widget; templates; import and export.

== Upgrade Notice ==

= 1.1.0 =
Adds a text colour for boxed words and makes choosing colours in the editor smooth. Existing sliders look the same.

= 1.0.0 =
First release.
