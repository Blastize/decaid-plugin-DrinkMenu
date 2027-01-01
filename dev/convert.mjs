// Turns the settings file of the old DE1 app's Drink Menu into the text that the new page takes ("Yours", then "Bring over old drinks").
//   node dev/convert.mjs <settings.tdb> <out.json>      reads the first file only; the second must not lie in this project: own drinks are private
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse, dict } from './tcl.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)), R = vm.runInNewContext(fs.readFileSync(path.join(root, 'presets.js'), 'utf8') + fs.readFileSync(path.join(root, 'rules.js'), 'utf8') + ';RULES'), number = (s) => (/^\s*[+-]?\d+\s*$/.test(s) ? parseInt(s, 10) : s);
export function convert(text) {
  const s = dict(text.replace(/^\ufeff/, '')), list = (k) => parse(s.get(k) || ''), drinks = [], bad = [];
  for (const [id, raw] of dict(s.get('custom') || '')) try {
    const d = dict(raw), l = parse(d.get('layers') || ''), o = { id, name: (d.get('name') || '').trim(), vessel: d.get('vessel') || '', layers: Array.from({ length: Math.ceil(l.length / 2) }, (_, i) => l.slice(2 * i, 2 * i + 2).map((x, j) => (j ? number(x) : x))) };
    if (d.has('custom_ings') && dict(d.get('custom_ings')).size) o.custom_ings = Object.fromEntries([...dict(d.get('custom_ings'))].map(([k, v]) => [k, Object.fromEntries(dict(v))])); o.garnish = parse(d.get('garnish') || ''); o.steps = parse(d.get('steps') || ''); o.group = d.get('group') || 'custom'; for (const k of ['profile_fn', 'profile_title']) if (d.get(k)) o[k] = d.get(k); drinks.push(o);
  } catch (e) { bad.push([id, e.message]); }
  return { out: { format: R.OLD, version: 1, unit: s.get('unit') || 'ml', favorites: list('favorites'), hidden: list('hidden'), custom: drinks }, bad };
}
export const line = (o) => JSON.stringify(o).replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [from, to] = process.argv.slice(2); if (!from || !to) { console.log('node dev/convert.mjs <settings.tdb> <out.json>'); process.exit(1); } if (!path.relative(root, path.resolve(to)).startsWith('..') && !path.isAbsolute(path.relative(root, path.resolve(to)))) { console.log('Not into this project: these drinks are private.'); process.exit(1); }
  const { out, bad } = convert(fs.readFileSync(from, 'utf8')), c = R.coming(R.fresh(), out); fs.writeFileSync(to, line(out) + '\n');
  console.log(`${c.add.length} drinks, ${c.favorites.length} favorites, ${c.hidden.length} hidden, unit ${out.unit}: ${to}`); const no = bad.length + c.bad.length + c.there.length; if (no) console.log(`${no} not taken: ${[...bad.map((b) => b[1]), ...c.bad.map((b) => b.no.join(' ')), ...c.there.map(() => 'twice in the file')].join('; ')}`);
}
