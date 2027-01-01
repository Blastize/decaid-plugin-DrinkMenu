// A small stand-in for the part of decaid 0.9.5 a plugin sees, strict where decaid is: no global that decaid does not give, permissions from the manifest, everything
// crosses as JSON, storage answers as events. `fetch` is there and fails the check that uses it: Drink Menu may ask nobody.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import { build } from './build.mjs';
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), settle = () => new Promise((r) => setImmediate(r));
const built = (dir) => { const [plugin, manifest] = ['plugin.js', 'manifest.json'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')); return { plugin, manifest, id: JSON.parse(manifest).id }; };
export class Decaid {
  constructor({ change, store = {}, withPage = false, at = 1893456000, folder } = {}) { const b = folder ? built(folder) : build({ change, withPage }); // folder: a package that is built already, an older one for example
    Object.assign(this, { src: b.plugin, manifest: JSON.parse(b.manifest), id: b.id, store, at, writes: 0, reads: 0, asked: [], fail: null, slow: 0, gen: null, onWrite: null }); }
  need(p) { if (!this.manifest.permissions.includes(p)) throw new Error('PluginPermissionError: ' + p); }
  async start() {
    const me = this, gen = (this.gen = {}); let high = -1; const never = (what) => (...a) => { me.asked.push(`${what} ${a[0]}`); throw new Error('not allowed'); };
    const ctx = vm.createContext({ setTimeout: (f, ms) => setTimeout(() => me.gen === gen && f(), ms), clearTimeout, fetch: async (...a) => never('fetch')(...a), __now: () => me.at * 1000 });
    vm.runInContext('{ const D = Date; Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(__now()); } static now() { return __now(); } }; }', ctx);
    ctx.host = { storageVersion: 2, log: () => me.need('log'), emit: () => me.need('emit'), storage: (c) => {
      me.need('pluginStorage'); c = copy(c); if (c.version !== 2 || !(c.requestId > high)) throw new Error('storage: bad request id or version'); high = c.requestId;
      const answer = (r) => setTimeout(() => { if (me.gen === gen) me.plugin.onEvent({ name: 'storageResult', payload: copy({ requestId: c.requestId, operation: c.type, ...r }) }); }, me.slow), no = (code) => answer({ ok: false, error: { code, message: code } });
      if (c.type === 'read') { me.reads++; return me.fail === 'read' ? no('timeout') : answer({ ok: true, value: copy(me.store[c.key]) ?? null }); } if (c.type !== 'write' || c.data === undefined || c.data === null) return no('invalid_command');
      if (me.fail === 'write') return no('storage_error'); me.writes++; me.store[c.key] = c.data; if (me.fail === 'indeterminate') { me.fail = null; return no('write_indeterminate'); } answer({ ok: true });
    } };
    this.plugin = vm.runInContext(`(function () { ${this.src}\n; return createPlugin(host); })()`, ctx); if (this.plugin.id !== this.manifest.id) throw new Error('the number is not the one of the manifest'); this.plugin.onLoad({}); await settle(); return this;
  }
  stop() { this.plugin.onUnload(); this.gen = null; }
  async ask(endpoint, body, query = {}) { const r = await this.plugin.__httpRequestHandler({ requestId: 'r', endpoint, method: body === undefined ? 'GET' : 'POST', headers: {}, body: copy(body) ?? null, query }); return { ...r, json: (() => { try { return JSON.parse(r.body); } catch { return null; } })() }; }
  get doc() { return this.store.document; }
  // The same over http, for the page. mute: decaid is gone. lose: the next n answers do not arrive, although the change was done
  async serve() {
    const base = `/api/v1/plugins/${this.id}/`; this.seen = []; this.mute = false; this.lose = 0; this.posts = [];
    const server = http.createServer(async (q, s) => {
      const u = new URL(q.url, 'http://x'); this.seen.push(`${q.method} ${u.pathname}`); if (this.mute) return q.socket.destroy(); let raw = ''; for await (const c of q) raw += c;
      if (u.pathname === '/frame') { s.setHeader('Content-Type', 'text/html'); return s.end(`<!doctype html><body style="margin:0;background:#000"><iframe sandbox="allow-scripts allow-same-origin allow-forms" src="${base}ui?look=dark" style="border:0;width:100vw;height:100vh"></iframe>`); }
      if (!u.pathname.startsWith(base)) { s.statusCode = 404; return s.end('{}'); } const body = q.method === 'POST' ? JSON.parse(raw) : undefined; if (body) this.posts.push(body); const r = await this.ask(u.pathname.slice(base.length), body, Object.fromEntries(u.searchParams));
      if (body && this.lose > 0) { this.lose--; s.statusCode = 502; return s.end('gone'); } s.writeHead(r.status, r.headers); s.end(r.body);
    }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); this.server = server; this.origin = `http://127.0.0.1:${server.address().port}`; this.url = this.origin + base + 'ui'; return this;
  }
  async end() { this.stop(); if (this.server) { this.server.closeAllConnections(); await new Promise((r) => this.server.close(r)); } }
}
