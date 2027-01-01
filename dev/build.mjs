// Puts the rules (presets.js, rules.js), the art (cups.js) and the page (page/*) into the plugin and writes the package folder dist/<id>/.
//   node dev/build.mjs          `page()` and `build()` are also used by the tests, `files()` by dev/pack.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const text = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), once = (s, from, to) => { if (s.split(from).length !== 2) throw new Error(`expected exactly once: ${from}`); return s.replace(from, () => to); };
// change: { file, from, to } or a list of them, each one place of one file made different: for the broken copies of the tests
const reader = (change) => (f) => [change || []].flat().filter((c) => c.file === f).reduce((t, c) => once(t, c.from, c.to), text(f));

// The style is written in px of the drawing. In a frame that is shown smaller the page draws itself larger (app.js sets the size of 1rem), so every length becomes rem
export const lengths = (css) => css.replace(/@media[^{]*\{/g, (m) => m.replace(/px/g, 'PX')).replace(/(?<![\w#-])(-?\d*\.?\d+)px\b/g, (_, n) => (Math.abs(n) <= 1 ? `${n}px` : `${+(n / 10).toFixed(4)}rem`)).replace(/PX/g, 'px');
export function page(change) {
  const read = reader(change), css = read('page/look.css') + lengths(read('page/style.css')).replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'page', f)).toString('base64')})`);
  const js = once(['presets.js', 'rules.js', 'cups.js', 'page/words.js', 'page/icons.js', 'page/app.js'].map(read).join(''), '{version}', JSON.parse(read('manifest.json')).version); if (/<\/script/i.test(js)) throw new Error('a closing script tag inside the script'); new vm.Script(js); // a broken copy that cannot even run would be found for the wrong reason
  const html = once(once(read('page/index.html'), '<link rel="stylesheet" href="style.css">', `<style>\n${css}</style>`), '<script src="app.js"></script>', `<script>\n${js}</script>`);
  const out = html.match(/(?:src|href)="(?!data:)[^"]*"|url\((?!data:|#)[^)]*\)/g); if (out) throw new Error('the page would ask for: ' + out.join());
  return html;
}
export function build({ change, withPage = true } = {}) {
  const read = reader(change), literal = withPage ? JSON.stringify(page(change)).replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : '""';
  const plugin = once(once(read('plugin.js'), 'const PAGE = "";', `const PAGE = ${literal};`), '/*RULES*/', read('presets.js') + read('rules.js') + read('cups.js')), manifest = read('manifest.json'); new vm.Script(plugin); if (/[^\n\x20-\x7e]/.test(plugin)) throw new Error('plugin.js has to be plain ASCII');
  const { id, version } = JSON.parse(manifest); if (!plugin.includes(`const ID = "${id}", VERSION = "${version}"`)) throw new Error('number or version of plugin.js and manifest.json differ'); return { plugin, manifest, id, version };
}
// What is in the package. The licence of Drink Menu itself is the file LICENSE and stands nowhere else: another one is put in there
export function files(change) {
  const { plugin, manifest, id, version } = build({ change }), end = (s) => (s.endsWith('\n') ? s : s + '\n');
  const licences = 'Inside plugin.js, in its page:\n\n' + ['figtree', 'red-hat-mono', 'phosphor'].map((n) => `===== ${n} =====\n${text(`page/fonts/LICENSE-${n}.txt`)}`).join('\n');
  return { id, version, entries: Object.entries({ 'manifest.json': manifest, 'plugin.js': plugin, LICENSE: text('LICENSE'), 'LICENCES.txt': licences }).map(([f, s]) => [f, Buffer.from(end(s))]) };
}
export function write({ id, entries }) { const out = path.join(root, 'dist', id); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); for (const [f, data] of entries) fs.writeFileSync(path.join(out, f), data); return out; }
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = files(), out = write(p), kb = (n) => (n / 1024).toFixed(0);
  console.log(`${p.id} ${p.version}: page ${kb(page().length)} KB, plugin.js ${kb(p.entries.find(([f]) => f === 'plugin.js')[1].length)} KB, in ${path.relative(process.cwd(), out)}`);
}
