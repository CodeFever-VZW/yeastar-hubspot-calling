import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  outfile: 'public/dist/main.js',
});

// Cache-bust: the page asks for the script and stylesheet by content hash, so a deploy reaches
// colleagues as soon as the page itself is fresh, not when their cached copy of the script expires.
const version = createHash('sha256')
  .update(readFileSync('public/dist/main.js'))
  .update(readFileSync('public/panel.css'))
  .digest('hex')
  .slice(0, 10);
writeFileSync('public/index.html', readFileSync('src/index.html', 'utf8').replaceAll('__VERSION__', version));
console.log(`built public/dist/main.js and public/index.html (v=${version})`);
