import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
const names = ['check','star','heart','truck','shield','gift','clock','phone','mail','map-pin','shopping-bag','tag','award','zap','leaf','sparkles','users','store','credit-card','refresh-ccw','thumbs-up','smile','package','globe','lock','arrow-right','info','sun','moon','camera','music','coffee','flame','crown','compass','footprints',
'house','rocket','calendar','bell','bookmark','search','shopping-cart','percent','badge-check','circle-check','headphones','briefcase','graduation-cap','car','plane','wifi','shirt','gem','diamond','quote','play','chevron-right','arrow-down','mouse-pointer-click'];
const lines = [];
for (const n of names) {
  const ALIAS = { smile: "face-slightly-smiling", music: "eighth-notes" };
  const m = await import(pathToFileURL(`${dir}/${ALIAS[n] ?? n}.mjs`).href);
  const node = m.__iconData.node.map(([tag, attrs]) => { const { key, ...rest } = attrs; return [tag, rest]; });
  lines.push(`  '${n}': ${JSON.stringify(node)},`);
}
writeFileSync(out, `// Icon outlines a slider may use, as [tag, attributes] lists drawn into a 24 × 24 SVG.
// Generated from Lucide (https://lucide.dev), ISC License, Copyright (c) Lucide Contributors.
// Regenerate with \`npm run icons\` (tools/build-icons.mjs) rather than editing by hand.
export type IconNode = [string, Record<string, string>][];

export const ICONS: Record<string, IconNode> = {
${lines.join('\n')}
};

export const ICON_NAMES = Object.keys(ICONS);
`);
console.log(names.length, 'icons');
