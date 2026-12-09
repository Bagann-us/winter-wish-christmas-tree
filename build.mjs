import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Script } from 'node:vm';

const root = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.join(root, 'src');
const result = await build({
  stdin: { contents: "import './tree.js'; import './app.js';", resolveDir: sourceRoot, sourcefile: 'entry.js' },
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
  .replace('<!-- INLINE_STYLE -->', () => `<style>\n${style}\n</style>`)
  .replace('<!-- INLINE_SCRIPTS -->', () => `<!-- Three.js license\n${license}\n-->\n<script>\n${script}\n</script>`);
if (/\b(?:src|href)=["'](?:\.\/|https?:\/\/)/i.test(html)) throw new Error('Unexpected runtime asset dependency.');
if (html.includes('<!-- INLINE_')) throw new Error('An unexpanded template marker remains.');
new Script(html.match(/<script>\n([\s\S]*)\n<\/script>/)[1], { filename: 'inline-christmas-tree.js' });
await mkdir(path.join(root, 'docs'), { recursive: true });
await writeFile(path.join(root, 'docs/index.html'), html);
console.log(`Built self-contained HTML: ${Buffer.byteLength(html).toLocaleString()} bytes`);
