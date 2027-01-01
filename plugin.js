/* Drink Menu for decaid. It keeps which drinks are starred and hidden, the unit, the drinks you built, the one pinned to the home screen
   and the diary, and serves its page. It asks nobody for
   anything: no machine, no shots, no beans, no profiles, no workflow, nothing outside. Permissions: "api" (to answer its page) and "pluginStorage".
     GET  ui                         the page. What `state` says comes along inside it, so that the first picture can be the menu; when the storage is slow the page comes without and asks
     GET  state                      { ok, rev, unit, favorites, hidden, custom, pinned, entries } or { ok: false, reason: "newer" | "unreadable" | "silent" }
     POST change                     { do: "unit", unit } | { do: "favorite" | "hidden", id, on } | { do: "save", id, drink, was } | { do: "delete", id } | { do: "bring", old }
                                  { do: "pin", id, shots } | { do: "unpin", at } | { do: "made", id, at, shot }      at: that of the pin. made: into the diary, and off the home screen. shots (1, 2) and shot may be missing
                                  { do: "log", id, shot, at } | { do: "unlog", entry } | { do: "back", entry }       log: with a shot, or with a time, or both. Another drink for the same shot takes the place of the first
     GET  pinned[?look=light]   { ok, rev, pinned: null | { id, at, shots, name, cup, layers: [{ name, amount, colour }] } }     layers: as they are poured
     GET  diary[?look=light]    { ok, rev, entries, from: "diary" | "starred", drinks: [{ id, name, cup }] }     the three most likely now. ?list=1: { ok, rev, list: [[drink, name, when, shot, pin], ...] }
     GET  drinks[?look=light][&only=starred][&id=latte]   for a widget of a skin: { ok, format, rev, unit, drinks: [{ id, name, starred, own, ml, amount, cup, layers: [{ name, amount, color }] }] }
                                cup: an SVG document, 56 x 40, for about that size. layers: from the bottom up (the steps of a few drinks begin with another one). id: only this one, a hidden one too; none when it is gone
   Times are seconds since 1970. Everything is one stored document with a format number. It is read before each change and written only by a change. A newer format is never touched. */
function createPlugin(host) {
  "use strict";
  const ID = "drink-menu", VERSION = "0.4.0", KEY = "document";
  const PAGE = "";
  /*RULES*/

  /* ---------- storage: one key, answers come as events ---------- */
  let nextRequest = 0; const waiting = new Map();
  const storage = c => new Promise((resolve, reject) => { const requestId = nextRequest++; waiting.set(requestId, { resolve, reject }); host.storage(Object.assign({}, c, { key: KEY, version: 2, requestId })); });
  function stored(p) { const w = waiting.get(p.requestId); if (!w) return; waiting.delete(p.requestId); if (p.ok) w.resolve(p.value); else w.reject(new Error(p.error && p.error.code)); }

  const refuse = (reason, more) => Object.assign({ ok: false, reason }, more), plain = o => !!o && typeof o === "object" && !Array.isArray(o);
  async function read() {
    let d; try { d = await storage({ type: "read" }); } catch (e) { return { no: refuse("silent") }; }
    if (d === null || d === undefined) return { doc: RULES.fresh() }; if (!plain(d) || !Number.isInteger(d.format) || d.format < 1) return { no: refuse("unreadable") };
    return d.format > RULES.FORMAT ? { no: refuse("newer") } : { doc: RULES.tidy(d) };
  }
  const view = d => ({ ok: true, rev: d.rev, unit: d.unit, favorites: d.favorites, hidden: d.hidden, custom: d.custom, pinned: d.pinned, entries: d.diary.length }), seconds = () => Math.floor(Date.now() / 1000);

  // One after the other: each reads what is stored, changes a copy of it and writes that. Said to be saved only when it is
  let last = Promise.resolve(); const inTurn = f => { const p = last.then(f, f); last = p.catch(() => {}); return p; };
  const change = body => inTurn(async () => {
    const r = await read(); if (r.no) return r.no; const d = r.doc, before = JSON.stringify(d), no = apply(d, body); if (no) return no; const after = JSON.stringify(d); if (after === before) return view(d);
    if (after.length > before.length && RULES.bytes(after) > RULES.MOST.bytes - (/^(log|made|back|save|bring)$/.test(body.do) ? 2000 : 200)) return refuse(body.do === "save" || body.do === "bring" ? "full" : "diaryFull"); // nothing old is thrown away to make room. A pin and a star still fit in
    d.rev++; d.writer = String(Date.now()) + "-" + Math.floor(Math.random() * 1e9); d.savedAt = seconds(); d.savedBy = VERSION;
    try { await storage({ type: "write", data: d }); } catch (e) { const a = await read(); if (!a.doc || a.doc.writer !== d.writer) return refuse("notSaved"); } // reported as failed, and yet it may have arrived
    return view(d);
  });

  // Changes the document, or says why not. Sent twice, each does the same as sent once
  function apply(d, b) {
    if (!plain(b)) return refuse("unknown"); const mark = (k, id, on) => { d[k] = d[k].filter(x => x !== id); if (on) d[k].push(id); };
    if (b.do === "unit") { if (b.unit !== "ml" && b.unit !== "oz") return refuse("unknown"); d.unit = b.unit; return null; }
    if (b.do === "favorite" || b.do === "hidden") { if (!RULES.drink(d, b.id)) return refuse("gone"); const k = b.do === "favorite" ? "favorites" : "hidden"; if ((d[k].indexOf(b.id) >= 0) !== (b.on === true)) mark(k, b.id, b.on === true); return null; }
    if (b.do === "save") {
      if (typeof b.id !== "string" || !RULES.OWN_ID.test(b.id) || !plain(b.drink)) return refuse("unknown"); const n = RULES.clean(b.drink), no = RULES.wrong(n); if (no) return refuse("wrong", { wrong: no });
      const at = d.custom.findIndex(x => x.id === b.id); if (at >= 0 && RULES.same(d.custom[at], n)) return null;
      if (at >= 0 && !(plain(b.was) && RULES.same(d.custom[at], b.was))) return refuse("changed"); // another page was faster, or the number is taken: nothing is overwritten
      if (at < 0 && d.custom.length >= RULES.MOST.drinks) return refuse("full"); const x = Object.assign({ id: b.id }, n, { source: "custom" }); if (at < 0) d.custom.push(x); else d.custom[at] = x; return null;
    }
    if (b.do === "delete") { if (typeof b.id !== "string" || !RULES.OWN_ID.test(b.id)) return refuse("unknown"); d.custom = d.custom.filter(x => x.id !== b.id); mark("favorites", b.id, false); mark("hidden", b.id, false); if (d.pinned && d.pinned.id === b.id) d.pinned = null; return null; }
    if (b.do === "pin") {
      const x = RULES.drink(d, b.id), p = d.pinned, shots = b.shots === 2 ? 2 : 1; if (!x) return refuse("gone"); if (p && p.id === b.id && (p.shots || 1) === shots) return null;
      let at = seconds(); while ((p && at <= p.at) || d.diary.some(e => e[4] === at)) at++; d.pinned = RULES.pin(b.id, at, shots); return null; // each pin has a time of its own: it is the key under which it is made
    }
    if (b.do === "unpin") { if (!RULES.goodTime(b.at)) return refuse("unknown"); if (d.pinned && d.pinned.at === b.at) d.pinned = null; return null; }
    if (b.do === "made") {
      const x = RULES.drink(d, b.id), shot = b.shot === undefined || b.shot === null ? "" : b.shot; if (!RULES.goodTime(b.at) || (shot && !RULES.goodShot(shot))) return refuse("unknown"); const off = () => { if (d.pinned && d.pinned.at === b.at) d.pinned = null; return null; };
      if (d.diary.some(e => e[4] === b.at)) return off(); if (!x) return refuse("gone"); const n = shot ? d.diary.findIndex(e => e[3] === shot) : -1, e = RULES.entry(b.id, x.name, n < 0 ? seconds() : d.diary[n][2], shot, b.at); if (n < 0) d.diary.push(e); else d.diary[n] = e; return off();
    }
    if (b.do === "log") {
      const x = RULES.drink(d, b.id), shot = b.shot === undefined || b.shot === null ? "" : b.shot, at = b.at === undefined ? seconds() : b.at; if ((!shot && b.at === undefined) || (shot && !RULES.goodShot(shot)) || !RULES.goodTime(at) || at > seconds() + 86400) return refuse("unknown"); if (!x) return refuse("gone");
      const e = RULES.entry(b.id, x.name, at, shot), n = RULES.known(d.diary, e); if (n < 0) d.diary.push(e); else if (d.diary[n][0] !== b.id) d.diary[n] = RULES.entry(b.id, x.name, d.diary[n][2], shot, d.diary[n][4]); return null;
    }
    if (b.do === "unlog" || b.do === "back") {
      if (!RULES.goodEntry(b.entry)) return refuse("unknown"); const e = RULES.entry.apply(null, b.entry); if (b.do === "unlog") { const face = JSON.stringify(e); d.diary = d.diary.filter(x => JSON.stringify(x) !== face); return null; }
      if (RULES.known(d.diary, e) < 0 && !(e[4] && d.diary.some(x => x[4] === e[4]))) d.diary.push(e); return null;
    }
    if (b.do === "bring") {
      const c = RULES.coming(d, b.old); if (!c) return refuse("unknown"); if (d.custom.length + c.add.length > RULES.MOST.drinks) return refuse("full");
      d.custom = d.custom.concat(c.add.map(x => Object.assign({ source: "custom" }, x))); d.favorites = d.favorites.concat(c.favorites); d.hidden = d.hidden.concat(c.hidden); return null;
    }
    return refuse("unknown");
  }

  const small = (x, q) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 40">' + CUPS.tiny(x, 56, 40, q.look === "light" ? "light" : "dark") + "</svg>";
  function pinned(d, q) {
    const p = d.pinned; if (!p) return { ok: true, rev: d.rev, pinned: null }; const x = RULES.sized(RULES.drink(d, p.id), p.shots || 1);
    return { ok: true, rev: d.rev, pinned: { id: p.id, at: p.at, shots: p.shots || 1, name: x.name, cup: small(x, q), layers: CUPS.made(x).map(i => { const l = x.layers[i]; return { name: RULES.ingredient(x, l[0]).name, amount: RULES.layerAmount(x, l[0], l[1], d.unit), colour: CUPS.color(x, l[0]) }; }) } };
  }
  function diary(d, q) { if (q.list) return { ok: true, rev: d.rev, entries: d.diary.length, list: d.diary }; const l = RULES.likely(d, seconds()); return { ok: true, rev: d.rev, entries: d.diary.length, from: l.from, drinks: l.ids.map(id => { const x = RULES.drink(d, id); return { id, name: x.name, cup: small(x, q) }; }) }; }
  function forSkin(d, q) {
    const l = (q.id !== undefined ? [q.id].filter(id => RULES.drink(d, id)) : RULES.visible(d, q.only === "starred" ? "fav" : "all")).map(id => { const x = RULES.drink(d, id), ml = RULES.total(x); return { id, name: x.name, starred: d.favorites.indexOf(id) >= 0, own: RULES.isOwn(d, id), ml, amount: RULES.amount(ml, d.unit), cup: small(x, q), layers: x.layers.map(y => { const g = RULES.ingredient(x, y[0]); return { name: g.name, amount: RULES.layerAmount(x, y[0], y[1], d.unit), color: g.color }; }) }; });
    return { ok: true, format: 1, rev: d.rev, unit: d.unit, drinks: l };
  }

  const METHODS = { ui: "GET", state: "GET", change: "POST", drinks: "GET", pinned: "GET", diary: "GET" }, NO_PAGE = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Drink Menu</title><p>This version comes without a page.</p></html>';
  // For the page: what is stored, as text that cannot end the element it stands in. Never waited for longer than 0.3 s
  const soon = p => Promise.race([p, new Promise(ok => setTimeout(() => ok(null), 300))]), known = r => () => !r || (r.no && r.no.reason === "silent") ? "" : '<script type="application/json" id="known">' + JSON.stringify(r.no || view(r.doc)).replace(/</g, "\\u003c") + "</script>";
  async function answer(req) {
    const send = (status, type, body) => ({ status, headers: { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store" }, body }), json = (code, body) => send(code, "application/json", JSON.stringify(body)), what = req.endpoint;
    if (!Object.prototype.hasOwnProperty.call(METHODS, what)) return json(404, { error: "unknown" }); if (req.method !== METHODS[what]) return json(405, { error: "only " + METHODS[what] });
    if (what === "ui") return send(200, "text/html", PAGE ? PAGE.replace("<!--KNOWN-->", known(await soon(inTurn(read)))) : NO_PAGE); if (what === "change") return json(200, await change(req.body));
    const r = await inTurn(read); return json(200, r.no || (what === "state" ? view(r.doc) : { drinks: forSkin, pinned, diary }[what](r.doc, req.query || {})));
  }

  return { id: ID, version: VERSION, onLoad() {}, onUnload() {}, onEvent(event) { if (event.name === "storageResult") stored(event.payload); }, __httpRequestHandler: answer };
}
