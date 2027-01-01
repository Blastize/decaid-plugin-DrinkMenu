// Makes the one zip of a release from what the build makes: dist/<id>-<version>.zip, with everything in one folder <id>/.   node dev/pack.mjs
// decaid takes a plugin from a GitHub release only when the release has exactly one .zip, holding manifest.json and plugin.js flat or in one folder, and when its tag (X.Y.Z or vX.Y.Z)
// is the version in manifest.json. What can be looked at before that day is looked at here, and with something wrong there is no zip.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { files, write } from './build.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)), NAMES = ['manifest.json', 'plugin.js', 'LICENSE', 'LICENCES.txt'], MAY = ['api', 'pluginStorage'];

export function zip(entries) { // plain zip, one fixed date, so the same files always give the same zip
  const parts = [], dir = [], DATE = (2026 - 1980) << 9 | 12 << 5 | 31; let at = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name), z = zlib.deflateRawSync(data, { level: 9 }), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(DATE, 8); h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6); c.writeUInt32LE(at, 42);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), h, n, z]); parts.push(local); dir.push(c, n); at += local.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, e]);
}
export function unzip(b) { // -> [[name, data]], read from the list at the end as every program does
  const e = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), out = []; let at = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i--;) { const n = b.readUInt16LE(at + 28), from = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + n), start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), data = zlib.inflateRawSync(b.subarray(start, start + b.readUInt32LE(at + 20))); if (zlib.crc32(data) !== b.readUInt32LE(at + 16)) throw new Error('damaged: ' + name); out.push([name, data]); at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32); }
  return out;
}

// What decaid would refuse, and what must not go out by mistake -> in words
export function wrong(entries, news) {
  const out = [], of = (n) => entries.find(([f]) => f === n)?.[1].toString('utf8') ?? '', names = entries.map(([n]) => n).sort().join(); if (names !== [...NAMES].sort().join()) out.push('not exactly the four files of a package: ' + names);
  for (const [n, data] of entries) { if (data.includes(13)) out.push(n + ': Windows line endings'); if (!data.length) out.push(n + ': empty'); }
  let m = {}; try { m = JSON.parse(of('manifest.json')); } catch { out.push('manifest.json cannot be read'); }
  if (!/^[a-z][a-z0-9.-]*$/.test(m.id || '') || /(^|[-.])(dev|test)$/.test(m.id)) out.push('not an id for a release: ' + m.id); if (!/^\d+\.\d+\.\d+$/.test(m.version || '')) out.push('a tag has to be X.Y.Z, the version is ' + m.version); if (m.author !== 'Blastize') out.push('the author is ' + m.author);
  if (JSON.stringify(m.permissions) !== JSON.stringify(MAY)) out.push('other permissions than ' + MAY.join(' and ') + ': ' + JSON.stringify(m.permissions));
  try { const p = vm.runInNewContext(`${of('plugin.js')}\n;createPlugin({})`, {}); if (p.id !== m.id || p.version !== m.version) out.push(`plugin.js says ${p.id} ${p.version}, manifest.json ${m.id} ${m.version}`); } catch (e) { out.push('plugin.js does not run: ' + e.message); }
  if (!/const PAGE = "<!doctype html>/.test(of('plugin.js'))) out.push('plugin.js has no page in it'); if (!/licen[cs]e/i.test(of('LICENSE'))) out.push('LICENSE is no licence'); if (news !== undefined && news.match(/^## (\S+)/m)?.[1] !== m.version) out.push(`the first entry of CHANGELOG.md is ${news.match(/^## (\S+)/m)?.[1]}, the version ${m.version}`);
  return out;
}

export function pack({ change, look = () => [], out = path.join(root, 'dist') } = {}) {
  const p = files(change), bad = [...wrong(p.entries, fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')), ...p.entries.flatMap(([n, data]) => look(n, data))]; if (bad.length) throw new Error('there is no zip:\n  ' + bad.join('\n  '));
  const data = zip(p.entries.map(([n, d]) => [`${p.id}/${n}`, d])), name = `${p.id}-${p.version}.zip`, back = unzip(data); if (back.length !== p.entries.length || back.some(([n, d], i) => n !== `${p.id}/${p.entries[i][0]}` || !d.equals(p.entries[i][1]))) throw new Error('the zip does not give back what went in');
  fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) if (f.startsWith(p.id + '-') && f.endsWith('.zip')) fs.rmSync(path.join(out, f)); // one zip and not two: an older one could be put into the release beside it
  fs.writeFileSync(path.join(out, name), data); return { ...p, file: path.join(out, name), bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) (async () => { // not awaited: gate.mjs waits for this file
  const gate = fs.existsSync(new URL('./gate.mjs', import.meta.url)) ? await import('./gate.mjs') : null, r = pack({ look: gate?.look }); write(r);
  console.log(`${path.relative(process.cwd(), r.file)}\n${r.bytes} bytes, SHA-256 ${r.sha256}\n  ${r.entries.map(([n, d]) => `${r.id}/${n}  ${d.length}`).join('\n  ')}\nThe tag of the release: ${r.version} or v${r.version}`);
})().catch((e) => { console.log(e.message); process.exitCode = 1; });
