import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Script } from 'node:vm';
import { UPLOADED_AUDIO } from './src/audio-library.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.join(root, 'src');
const preview = process.argv.includes('--preview');
const outputRoot = path.join(root, preview ? 'docs/preview' : 'docs');
const audioAssets = Object.entries(UPLOADED_AUDIO).map(([track, recording]) => {
  if (!['jingle-bells', 'mistletoe', 'last-christmas'].includes(track) ||
      !recording || !/^\.\/audio\/[a-zA-Z0-9_-]+\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(recording.src)) {
    throw new Error(`Invalid uploaded audio configuration for ${track}.`);
  }
  const relativePath = recording.src.slice(2);
  return { source: path.join(sourceRoot, relativePath), target: path.join(outputRoot, relativePath) };
});
const result = await build({
  stdin: { contents: "import './tree.js'; import './app.js'; import './memories.js';", resolveDir: sourceRoot, sourcefile: 'entry.js' },
  bundle: true, minify: true, format: 'iife', target: ['es2020'],
  write: false, legalComments: 'inline', logLevel: 'warning'
});
const [template, style, license] = await Promise.all([
  readFile(path.join(sourceRoot, 'index.html'), 'utf8'),
  readFile(path.join(sourceRoot, 'style.css'), 'utf8'),
  readFile(path.join(root, 'node_modules/three/LICENSE'), 'utf8')
]);
const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = template
  .replace('<!-- SHARE_BASE -->', preview ? 'https://bagann-us.github.io/winter-wish-christmas-tree/preview/' : 'https://bagann-us.github.io/winter-wish-christmas-tree/')
  .replace('<!-- INLINE_STYLE -->', () => `<style>\n${style}\n</style>`)
  .replace('<!-- INLINE_SCRIPTS -->', () => `<!-- Three.js license\n${license}\n-->\n<script>\n${script}\n</script>`);
if (/\b(?:src|href)=["'](?:\.\/|https?:\/\/)/i.test(html)) throw new Error('Unexpected runtime asset dependency.');
if (html.includes('<!-- INLINE_')) throw new Error('An unexpanded template marker remains.');
new Script(html.match(/<script>\n([\s\S]*)\n<\/script>/)[1], { filename: 'inline-christmas-tree.js' });
await mkdir(outputRoot, { recursive: true });
for (const asset of audioAssets) {
  await mkdir(path.dirname(asset.target), { recursive: true });
  await copyFile(asset.source, asset.target);
}
await writeFile(path.join(outputRoot, 'index.html'), html);
console.log(`Built ${preview ? 'preview' : 'live'} standalone tree HTML: ${Buffer.byteLength(html).toLocaleString()} bytes; ${audioAssets.length} uploaded recordings.`);
