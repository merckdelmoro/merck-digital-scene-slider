# Merck Digital - Scene Slider

A visual slider, carousel and hero builder for WordPress. Sliders are designed in a full-screen editor under **Scene Slider › Sliders** and placed with a **block**, a **shortcode** (`[mdscene id="1"]`) or an **Elementor widget**. All three print the slider through the same PHP renderer and the same front-end player, so they never conflict, even on one page.

The WordPress.org listing text is in [`readme.txt`](../readme.txt). This file is for developers.

---

## Building

Requirements: Node.js 22.22.2+, npm. PHP is not needed to build.

```bash
npm install
npm run build        # production build into build/
npm run start        # watch mode while developing
npm run typecheck    # TypeScript check (the build itself does not type-check)
npm run plugin-zip   # build, then pack merck-digital-scene-slider.zip from the INCLUDE list in tools/plugin-zip.mjs
```

Translations (needs [WP-CLI](https://wp-cli.org/)):

```bash
npm run make-pot     # languages/merck-digital-scene-slider.pot, from the PHP and the built JS
npm run make-json    # JSON files for the JS strings, after translating .po files
```

Content icons: `npm run icons` regenerates `src/shared/icons.ts` from the installed `lucide-react` (see `tools/build-icons.mjs` for the icon list).

## Source and build output

The JavaScript and CSS in `build/` are compiled from the TypeScript and CSS in `src/` with `@wordpress/scripts` (webpack), from three entry points:

* `src/player/index.ts`: the slider player loaded on the site.
* `src/admin/index.tsx`: the slider builder in the admin.
* `src/block/index.tsx`: the Merck Digital - Scene Slider block.

The build is **not minified** (`optimization.minimize: false` in `webpack.config.js`, and `postcss.config.js` leaves out cssnano). The zip ships without `src/`; `readme.txt` links to the public repository (https://github.com/merckdelmoro/merck-digital-scene-slider) instead, as WordPress.org requires. Keep that repository public and push the sources for every release. `build/` stays human-readable to make reviews easier.

## What goes into the plugin zip

`npm run plugin-zip` packs only what WordPress runs, from the `INCLUDE` list in `tools/plugin-zip.mjs`:

* `merck-digital-scene-slider.php`, `uninstall.php`, `readme.txt`, `LICENSE.txt`
* `includes/`, `assets/`, `build/`, `languages/`

Everything else is never zipped: `src/`, `tools/`, `node_modules/`, `package.json`, `package-lock.json`, `webpack.config.js`, `postcss.config.js`, `tsconfig.json`, this file and `screenshots & logo/`. `.distignore` lists the same files for `wp dist-archive`.

## Layout

```
merck-digital-scene-slider.php           plugin header, constants, activation hooks
uninstall.php                   removes data only when the "remove all data" setting is on
includes/
  class-mdscene-plugin.php       bootstrap: hooks, capability, settings
  class-mdscene-installer.php    custom table (dbDelta) on activation and on upgrade; multisite
  class-mdscene-schema.php       server-side validator for slider documents (the authority)
  class-mdscene-repository.php   table access, object cache, version-checked draft saves
  class-mdscene-rest.php         REST API: mdscene/v1/sliders…
  class-mdscene-usage.php        which posts use which slider (blocks, shortcodes, Elementor)
  class-mdscene-renderer.php     the one renderer used by block, shortcode and widget
  class-mdscene-shortcode.php    [mdscene id="…" class="…"]
  class-mdscene-block.php        registers build/block/block.json (dynamic block)
  class-mdscene-admin.php        menu, builder screen, settings page
  integrations/elementor/           widget, loaded only when Elementor is active
src/
  shared/      types, CSS builder, renderer (vanilla DOM), templates, icons: used everywhere
  player/      the front-end player entry (auto-initialises, watches the DOM) + player.css
  admin/       the builder app (React via @wordpress/element)
    list/        slider list, templates, import/export
    editor/      full-screen editor: stage, layers, timeline, inspector, history, groups
  block/       block.json, editor component, editor styles
assets/images/ bundled template artwork (SVG)
tools/         build-icons.mjs
```

## How a slider gets on the page

1. The block, shortcode or widget asks `MDScene_Renderer::render( $id )`.
2. The renderer loads the **published** document (cached in the `mdscene` object-cache group), applies the `mdscene_slider_document` filter, and prints:

   ```html
   <div class="mdsc-host" data-mdsc="12" data-mdsc-name="…" data-mdsc-labels="{…}" data-mdsc-doc="{…}" style="--mdsc-ph-d:600px;…">
     <div class="mdsc-placeholder"></div>
   </div>
   ```

   The JSON is attribute-escaped, so no inline script is printed (safer with optimisation plugins and strict CSPs). The placeholder reserves the slider's height per screen size from numbers only, so there is no layout shift.
3. It enqueues the `mdscene-player` script (deferred, in the footer) and style.
4. `build/player/index.js` mounts every `.mdsc-host[data-mdsc]`, and a `MutationObserver` mounts hosts added later (Elementor's live preview, AJAX content) and destroys sliders whose host is removed. `window.MDScene = { init, mount, Slider }` is available for custom integrations.

Drafts are never shown to visitors: an unpublished or missing slider prints nothing, and a short notice for users who can edit sliders.

## Documents

A slider is a JSON document (`version`, `settings`, `slides[]`, each slide with `layers[]`). Types are in `src/shared/types.ts`; the server validator in `includes/class-mdscene-schema.php` mirrors them and is the authority: every save goes through it (strict keys, ranges, enums, safe text, safe links and media URLs, size and depth limits). Change both together.

Documents hold data only: no HTML, scripts or CSS strings. Text is rendered with `textContent`, links are checked (`/path`, `#anchor`, `http(s)`, `mailto:`, `tel:`), and colours are hex, `transparent` or `theme:<slug>` (a theme.json palette colour, printed as `var(--wp--preset--color--slug)`). Fonts are built-in stacks or `font:<slug>` (a theme.json font family).

## Database

One table, `{$wpdb->prefix}mdscene_sliders`, created with `dbDelta()` on activation (each site on network activation, and for new sites) and upgraded on `admin_init` when `mdscene_db_version` is behind `MDSCENE_DB_VERSION`. To change the schema: edit `MDScene_Installer::install()` and bump `MDSCENE_DB_VERSION`.

Each row keeps a `draft` and a `published` document. Draft saves send the `draftVersion` they started from; a stale version gets a 409 with the newer document, and the editor asks whose version to keep.

## REST API (`mdscene/v1`)

All routes need the `mdscene_capability` (default `edit_pages`).

| Method | Route | |
| --- | --- | --- |
| GET | `/sliders` | list with summaries and where each is used |
| POST | `/sliders` | create (`name`, optional `document`) |
| GET | `/sliders/options` | id, name, status (pickers) |
| GET / PATCH / DELETE | `/sliders/{id}` | read (both documents), rename, delete |
| PUT | `/sliders/{id}/draft` | save the draft (`document`, `baseVersion`, optional `force`) |
| POST | `/sliders/{id}/publish`, `/unpublish`, `/duplicate` | |

## Hooks

| Hook | Type | |
| --- | --- | --- |
| `mdscene_capability` | filter | capability for the builder and the API (default `edit_pages`) |
| `mdscene_slider_document` | filter | the published document (object) before it is printed; args: `$doc, $id` |
| `mdscene_slider_classes` | filter | wrapper classes; args: `$classes, $id` |
| `mdscene_slider_created` / `_published` / `_unpublished` / `_deleted` | action | arg: `$id` |

## Keeping the three integrations apart

* **Block** (`mdscene/slider`): dynamic, saves only `sliderId`; its editor preview uses the shared renderer in editing mode (still, no timers).
* **Shortcode** (`[mdscene]`): the same renderer.
* **Elementor widget** (`merck-digital-scene-slider`): registered only after `elementor/loaded`; it depends on the same `mdscene-player` handles and marks itself dynamic, so Elementor never caches stale markup. The REST API clears Elementor's element cache for posts that use a slider when it is published.

All CSS is scoped under `.mdsc` (front end) and the builder screens (admin), and all PHP symbols use the `MDScene_` / `MDSCENE_` / `mdscene_` prefixes.

## Release checklist

1. Bump the version in `merck-digital-scene-slider.php` (header and `MDSCENE_VERSION`), `readme.txt` (`Stable tag`, changelog), `package.json` and `src/block/block.json`.
2. Set `Tested up to` in `readme.txt` to the current WordPress version.
3. `npm run build`, `npm run make-pot`, then test with the [Plugin Check](https://wordpress.org/plugins/plugin-check/) plugin.
4. `npm run plugin-zip` and upload. For SVN, put the zip's contents (not this whole folder) in trunk and tag: see "What goes into the plugin zip" above.
