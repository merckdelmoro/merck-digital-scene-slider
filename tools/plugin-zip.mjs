// Builds merck-del-moro-scene-slider.zip with only the files WordPress runs: no sources (src/), build tools
// or other development files. The sources are public in the repository linked from readme.txt.
// `npm run plugin-zip` runs the build first, then this script.
//
// Everything that goes into the zip is listed in INCLUDE; anything else stays on your computer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = 'merck-del-moro-scene-slider';
const OUT = path.join(ROOT, `${SLUG}.zip`);

/** Files and folders shipped in the plugin. */
const INCLUDE = [
	'merck-del-moro-scene-slider.php',
	'uninstall.php',
	'readme.txt',
	'LICENSE.txt',
	'includes',
	'assets',
	'build',
	'languages',
];

/** Never shipped, even inside an included folder. */
const SKIP = [/(^|\/)node_modules(\/|$)/, /(^|\/)\.[^/]+$/, /(^|\/)Thumbs\.db$/i, /\.map$/i, /\.log$/i];

/** These must exist, or the zip would not work. */
const REQUIRED = ['merck-del-moro-scene-slider.php', 'readme.txt', 'build/player/index.js', 'build/admin/index.js', 'build/block/index.js', 'build/block/block.json'];

const missing = REQUIRED.filter((file) => !fs.existsSync(path.join(ROOT, file)));
if (missing.length) {
	console.error(`Missing ${missing.join(', ')}. Run "npm run build" first.`);
	process.exit(1);
}

const files = [];
const walk = (rel) => {
	const abs = path.join(ROOT, rel);
	if (!fs.existsSync(abs)) return;
	if (fs.statSync(abs).isDirectory()) {
		for (const name of fs.readdirSync(abs).sort()) walk(`${rel}/${name}`);
	} else if (!SKIP.some((rule) => rule.test(rel))) {
		files.push(rel);
	}
};
INCLUDE.forEach(walk);

const zip = new AdmZip();
for (const rel of files) zip.addFile(`${SLUG}/${rel}`, fs.readFileSync(path.join(ROOT, rel)));
fs.rmSync(OUT, { force: true });
zip.writeZip(OUT);

const size = fs.statSync(OUT).size;
console.log(`${SLUG}.zip: ${files.length} files, ${(size / 1024).toFixed(0)} KB`);
for (const rel of files) console.log(`  ${rel}`);
