/* The rules of Drink Menu, taken over from the DrinkMenu.tcl 1.19.0 of the old DE1 app and compared with it. Pure: nothing here asks, shows or
   stores. The build puts this file into the plugin and into its page, so that both judge a drink the same way.
   A drink: { name, group, vessel, layers: [[ingredient, amount], ...] from the bottom up, garnish: [..], steps: [..], custom_ings: { c1: { name, color, unit } } } */
const RULES = (() => {
  const ING = PRESETS.ingredients, VES = PRESETS.vessels, DRINKS = PRESETS.drinks, OZ = 29.5735, FORMAT = 1, OLD = "drink-menu-old";
  const GROUPS = ["straight", "water", "milk_small", "milk_cup", "chocolate", "cold"], TABS = ["all", "hot", "cold", "milk", "nomilk", "fav", "custom"];
  const COLORS = ["#f4e3c1", "#e8c39e", "#b5651d", "#7b3f00", "#4a2c17", "#c0392b", "#e67e22", "#f1c40f", "#7fb069", "#2e86ab", "#d7e6ec", "#f7f1e6"];
  const MOST = { name: 24, layers: 6, steps: 4, step: 80, garnish: 4, garnishName: 24, drinks: 500, bytes: 1048576, shot: 100 };
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), plain = o => !!o && typeof o === "object" && !Array.isArray(o), copy = v => JSON.parse(JSON.stringify(v));
  const text = v => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").trim(), list = v => (Array.isArray(v) ? v : []);
  const OWN_ID = /^custom_[0-9]+(_[0-9]+)?$/, goodGroup = g => GROUPS.indexOf(g) >= 0 || g === "custom";

  /* ---------- ingredients and amounts ---------- */
  const ingredient = (d, id) => (has(ING, id) ? ING[id] : d && has(d.custom_ings, id) ? d.custom_ings[id] : {});
  const role = id => (has(ING, id) ? ING[id].role : "base"), isCoffee = id => role(id) === "coffee";
  const tenth = x => (x * 4 % 4 === 1 ? Math.floor(x) + ".2" : x.toFixed(1)); // .25 goes to the even .2, as Tcl writes it
  const number = (ml, unit) => (unit === "oz" ? tenth(ml / OZ) : String(Math.round(ml)));
  const amount = (ml, unit) => number(ml, unit) + (unit === "oz" ? " oz" : " ml");
  const layerAmount = (d, id, ml, unit) => (ingredient(d, id).unit === "g" ? Math.round(ml) + " g" : amount(ml, unit));
  const total = d => d.layers.reduce((n, l) => n + l[1], 0), capacity = d => (has(VES, d.vessel) ? VES[d.vessel].capacity : 0);
  const flags = d => { const f = []; for (const l of d.layers) for (const x of (has(ING, l[0]) ? ING[l[0]].flags : [])) if (f.indexOf(x) < 0) f.push(x); return f; };

  // The ratio: coffee first, the same coffee added up; then the others as they lie, equal neighbours added up; ice and sugar left out; the first coffee is 1
  function ratio(d) {
    const coffee = [], others = [];
    for (const [id, ml] of d.layers) {
      if (role(id) === "minor") continue; const into = isCoffee(id) ? coffee : others, same = isCoffee(id) ? coffee.find(p => p[0] === id) : others.length && others[others.length - 1][0] === id ? others[others.length - 1] : null;
      if (same) same[1] += ml; else into.push([id, ml]);
    }
    if (!coffee.length || coffee[0][1] <= 0) return { numbers: "", ids: [] };
    const all = coffee.concat(others); return { numbers: all.map(p => tenth(p[1] / coffee[0][1]).replace(/\.0$/, "")).join(" : "), ids: all.map(p => p[0]) };
  }
  // 1 or 2 shots: only the coffee doubles; what no longer fits goes into the next larger vessel, at most two sizes up
  function sized(d, shots) {
    const o = Object.assign({}, d, { layers: d.layers.map(l => [l[0], shots === 2 && isCoffee(l[0]) ? l[1] * 2 : l[1]]), ups: 0 }), n = total(o);
    while (shots === 2 && o.ups < 2 && capacity(o) > 0 && n > capacity(o)) { const up = VES[o.vessel].up; if (up === o.vessel || !has(VES, up)) break; o.vessel = up; o.ups++; }
    o.over = capacity(o) > 0 && n > capacity(o); return o;
  }

  /* ---------- what a drink has to be ---------- */
  // null when it is good, else [what is wrong, with what]: the words for it are in page/words.js
  function wrong(d) {
    if (!plain(d)) return ["notDrink"]; const name = text(d.name); if (!name) return ["nameEmpty"]; if (name.length > MOST.name) return ["nameLong"];
    if (!has(VES, d.vessel)) return ["vesselUnknown"]; const own = d.custom_ings === undefined ? {} : d.custom_ings; if (!plain(own)) return ["ownMalformed"];
    for (const id of Object.keys(own)) {
      const c = own[id]; if (!/^c[0-9]+$/.test(id)) return ["ownId", id]; if (!plain(c)) return ["ownOneMalformed"]; const n = text(c.name); if (!n || n.length > MOST.name) return ["ownName"];
      if (typeof c.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(c.color)) return ["ownColor"]; if (c.unit !== "ml" && c.unit !== "g") return ["ownUnit"];
    }
    const layers = d.layers === undefined ? [] : d.layers; if (!Array.isArray(layers) || layers.some(l => !Array.isArray(l) || l.length !== 2)) return ["layersMalformed"];
    if (!layers.length) return ["layersNone"]; if (layers.length > MOST.layers) return ["layersMany"]; let n = 0, coffee = false;
    for (const [id, ml] of layers) { if (!has(ING, id) && !has(own, id)) return ["ingredientUnknown", String(id)]; if (!Number.isInteger(ml)) return ["amountWhole"]; if (ml < 5) return ["amountSmall"]; n += ml; if (isCoffee(id)) coffee = true; }
    if (!coffee) return ["noCoffee"]; if (n > VES[d.vessel].capacity) return ["exceeds", n - VES[d.vessel].capacity]; return null;
  }
  const cleanSteps = v => list(v).map(text).filter(s => s && s.length <= MOST.step).slice(0, 6), cleanGarnish = v => list(v).map(text).filter(Boolean).slice(0, MOST.garnish).map(s => s.slice(0, MOST.garnishName));
  const garnishText = g => cleanGarnish(g).map(s => s.replace(/_/g, " ")).join(", "), garnishFrom = t => String(t).split(",").map(s => s.trim()).filter(Boolean).slice(0, MOST.garnish).map(s => s.replace(/\s+/g, "_").slice(0, MOST.garnishName));

  /* ---------- the stored document ---------- */
  const fresh = () => ({ format: FORMAT, rev: 0, writer: "", unit: "ml", favorites: [], hidden: [], custom: [], aside: [], pinned: null, diary: [] });
  // One entry of the diary: [drink, its name then, when, shot, pin]. Times are seconds since 1970. shot: the number of the shot or "", pin: the `at` of the pinned drink that was made, or 0.
  // What is not there at the end is left out. An entry is known by its shot, by its pin, or by drink and time
  const goodTime = n => Number.isInteger(n) && n > 1e9 && n < 1e11, goodShot = s => typeof s === "string" && s.length > 0 && s.length <= MOST.shot && !/[\u0000-\u001f]/.test(s);
  const entry = (id, name, at, shot, pin) => (pin ? [id, name, at, shot || "", pin] : shot ? [id, name, at, shot] : [id, name, at]);
  const goodEntry = e => Array.isArray(e) && e.length >= 3 && e.length <= 5 && typeof e[0] === "string" && e[0].length > 0 && e[0].length <= 60 && typeof e[1] === "string" && e[1].length > 0 && e[1].length <= 60 && goodTime(e[2]) && (!e[3] || goodShot(e[3])) && (!e[4] || goodTime(e[4]));
  const known = (l, e) => l.findIndex(x => (e[3] ? x[3] === e[3] : e[4] ? x[4] === e[4] : !x[3] && !x[4] && x[0] === e[0] && x[2] === e[2]));
  const bytes = s => { let n = s.length; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 127) n += c > 2047 && (c < 0xd800 || c > 0xdfff) ? 2 : 1; } return n; };
  // The three drinks most likely at this hour, from nothing but the diary: first what was made within two hours of this time of day in the last 90 days, then what was made most often. The later one wins a tie
  function likely(d, now, most = 3) {
    if (d.diary.length < 5) return { from: "starred", ids: visible(d, "fav").slice(0, most) }; const minute = t => { const x = new Date(t * 1000); return x.getHours() * 60 + x.getMinutes(); }, m = minute(now), n = {};
    for (const [id, , at] of d.diary) { if (!drink(d, id) || d.hidden.indexOf(id) >= 0) continue; const x = n[id] = n[id] || { id, near: 0, all: 0, last: 0 }, by = Math.abs(minute(at) - m); x.all++; x.last = Math.max(x.last, at); if (Math.min(by, 1440 - by) <= 120 && now - at < 90 * 86400) x.near++; }
    return { from: "diary", ids: Object.keys(n).map(k => n[k]).sort((a, b) => b.near - a.near || b.all - a.all || b.last - a.last).slice(0, most).map(x => x.id) };
  }
  // Repairs in memory what is not right, as the old plugin does on loading. A drink that cannot be shown is not thrown away but put aside, unseen
  function tidy(raw) {
    const d = Object.assign(fresh(), copy(raw)), seen = {}, good = []; d.rev = Number.isInteger(d.rev) && d.rev >= 0 ? d.rev : 0; d.unit = d.unit === "oz" ? "oz" : "ml"; d.aside = list(d.aside);
    for (const x of list(d.custom)) {
      if (!plain(x) || typeof x.id !== "string" || !OWN_ID.test(x.id) || seen[x.id]) { d.aside.push(x); continue; }
      if (!goodGroup(x.group)) x.group = "custom"; if (wrong(x)) { d.aside.push(x); continue; }
      x.steps = cleanSteps(x.steps); x.garnish = cleanGarnish(x.garnish); seen[x.id] = true; good.push(x);
    }
    d.custom = good; for (const k of ["favorites", "hidden"]) d[k] = list(d[k]).filter((id, i, l) => l.indexOf(id) === i && (has(DRINKS, id) || seen[id] === true));
    const p = d.pinned; d.pinned = plain(p) && typeof p.id === "string" && (has(DRINKS, p.id) || seen[p.id] === true) && goodTime(p.at) ? pin(p.id, p.at, p.shots) : null; const l = d.diary; d.diary = []; for (const e of list(l)) if (goodEntry(e)) d.diary.push(entry(e[0], e[1], e[2], e[3], e[4])); else d.aside.push(e); return d;
  }
  const pin = (id, at, shots) => (shots === 2 ? { id, at, shots } : { id, at });
  const isOwn = (s, id) => s.custom.some(d => d.id === id), drink = (s, id) => s.custom.find(d => d.id === id) || (has(DRINKS, id) ? DRINKS[id] : null);

  /* ---------- the menu ---------- */
  function inTab(s, id, d, tab) {
    const f = flags(d); return tab === "all" ? true : tab === "hot" ? f.indexOf("cold") < 0 : tab === "cold" ? f.indexOf("cold") >= 0 : tab === "milk" ? f.indexOf("dairy") >= 0 : tab === "nomilk" ? f.indexOf("dairy") < 0
      : tab === "fav" ? s.favorites.indexOf(id) >= 0 : tab === "custom" ? isOwn(s, id) : tab === "hidden" ? s.hidden.indexOf(id) >= 0 : false;
  }
  // Each group: its presets, then the own drinks that were put into it, as they were made. At the end the own drinks of no group
  function visible(s, tab) {
    const out = []; for (const g of GROUPS) { for (const id of Object.keys(DRINKS)) if (DRINKS[id].group === g) out.push(id); for (const d of s.custom) if (d.group === g) out.push(d.id); } for (const d of s.custom) if (GROUPS.indexOf(d.group) < 0) out.push(d.id);
    return out.filter(id => (tab === "hidden" || s.hidden.indexOf(id) < 0) && inTab(s, id, drink(s, id), tab));
  }

  /* ---------- the editor ---------- */
  const firstAmount = id => (/^c[0-9]+$/.test(id) ? 10 : id === "ice" ? 60 : id === "sugar" ? 5 : id === "milk_foam" || id === "cold_foam" ? 20 : 30), stepOf = unit => (unit === "oz" ? 7 : 5);
  const withLayers = (d, layers) => Object.assign({}, d, { layers }), room = d => capacity(d) - total(d);
  function addLayer(d, id) { if (d.layers.length >= MOST.layers) return { d, no: ["layersMany"] }; if (room(d) < 5) return { d, no: ["noRoom"] }; return { d: withLayers(d, d.layers.concat([[id, Math.min(firstAmount(id), room(d))]])), no: null }; }
  function stepLayer(d, i, dir, unit) { const l = d.layers[i]; if (!l) return d; const n = Math.min(Math.max(5, l[1] + dir * stepOf(unit)), room(d) + l[1]); return n < 5 ? d : withLayers(d, d.layers.map((x, k) => (k === i ? [x[0], n] : x))); }
  const without = (l, i) => l.filter((x, k) => k !== i);
  const placed = (l, from, to) => { if (from === to || !(from in l) || !(to in l)) return l; const o = l.slice(); o.splice(to, 0, o.splice(from, 1)[0]); return o; };
  function stepsWith(l, i, t) { const s = text(t).slice(0, MOST.step).trim(); if (!s) return l; if (i < 0) return l.length >= MOST.steps ? l : l.concat([s]); return i < l.length ? l.map((x, k) => (k === i ? s : x)) : l; }
  function newId(s, now) { let id = "custom_" + now; for (let n = 2; isOwn(s, id); n++) id = "custom_" + now + "_" + n; return id; }
  const ownId = d => { let n = 1; while (has(d.custom_ings, "c" + n)) n++; return "c" + n; };
  const blank = name => ({ name, vessel: "cup", layers: [], garnish: [], steps: [], group: "custom" });
  const draftOf = (d, name) => Object.assign({ name, vessel: d.vessel, layers: copy(d.layers), garnish: cleanGarnish(d.garnish), steps: cleanSteps(d.steps), group: goodGroup(d.group) ? d.group : "custom" }, d.custom_ings ? { custom_ings: copy(d.custom_ings) } : {}, text(d.profile_fn) ? { profile_fn: d.profile_fn, profile_title: d.profile_title } : {});
  // What is stored of a draft: only what belongs to a drink, and no own ingredient that no layer uses any more
  function clean(d) {
    const o = { name: text(d.name), vessel: d.vessel, layers: list(d.layers) }, own = {}; for (const l of o.layers) if (Array.isArray(l) && has(d.custom_ings, l[0])) { const c = d.custom_ings[l[0]]; own[l[0]] = plain(c) ? { name: text(c.name), color: c.color, unit: c.unit } : c; } if (Object.keys(own).length) o.custom_ings = own;
    o.garnish = cleanGarnish(d.garnish); o.steps = cleanSteps(d.steps); o.group = goodGroup(d.group) ? d.group : "custom"; const p = text(d.profile_fn); if (p) { o.profile_fn = p.slice(0, 128); o.profile_title = (text(d.profile_title) || p).slice(0, 80); } return copy(o);
  }
  const face = d => { const c = clean(d); return JSON.stringify([c.name, c.vessel, c.layers, c.custom_ings ? Object.keys(c.custom_ings).sort().map(k => [k, c.custom_ings[k].name, c.custom_ings[k].color, c.custom_ings[k].unit]) : [], c.garnish, c.steps, c.group]); }, same = (a, b) => face(a) === face(b);

  // Old drinks that are brought over: what would come. Nothing that is there is changed: a drink with a number that is taken gets a new one
  function coming(s, o) {
    if (!plain(o) || o.format !== OLD || !Array.isArray(o.custom)) return null; const add = [], there = [], bad = [], to = {}, all = { custom: s.custom.slice() };
    for (const x of o.custom) {
      const id = plain(x) ? text(x.id) : "", d = plain(x) ? clean(Object.assign({}, x, { group: goodGroup(x.group) ? x.group : "custom" })) : null, no = d ? wrong(d) : ["notDrink"]; if (no || !OWN_ID.test(id)) { bad.push({ name: d && d.name || id, no: no || ["notDrink"] }); continue; }
      const twin = all.custom.find(y => same(y, d)); if (twin) { to[id] = twin.id; there.push(twin); continue; } const free = isOwn(all, id) ? newId(all, id.split("_")[1]) : id; to[id] = free; const n = Object.assign({ id: free }, d); all.custom.push(n); add.push(n);
    }
    const marks = k => list(o[k]).map(id => (has(to, id) ? to[id] : id)).filter((id, i, l) => l.indexOf(id) === i && s[k].indexOf(id) < 0 && (has(DRINKS, id) || isOwn(all, id)));
    return { add, there, bad, favorites: marks("favorites"), hidden: marks("hidden") };
  }

  /* ---------- the cup ---------- */
  // Where a vessel stands in a box, in the units of the box. A tile shows small vessels a little smaller
  function geometry(vessel, x, y, w, h, tile) {
    const v = VES[vessel], st = v.stem.length ? v.stem : [0, 0, 0, 0], max = Math.max.apply(null, v.profile.map(p => p[1])), half = Math.max(max, st[2] / 2), dw = 2 * half + v.handle, dh = v.height + st[1] + st[3] + 6, s = Math.min(w / dw, h / dh) * (tile ? v.tile : 1);
    const bx = x + (w - dw * s) / 2, by = y + (h - dh * s) / 2, cx = bx + half * s, ih = v.height * s, floor = by + ih, g = { cx, floor, rim: by, ih, s, profile: v.profile.map(p => [p[0], p[1] * s]) };
    g.half = f => { const p = g.profile; if (f <= 0) return p[0][1]; if (f >= 1) return p[p.length - 1][1]; for (let i = 1; i < p.length; i++) if (f <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (f - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; };
    g.slice = (a, b) => { const fs = [a].concat(g.profile.map(p => p[0]).filter(f => f > a && f < b), [b]), at = f => floor - f * ih; return fs.slice().reverse().map(f => [cx - g.half(f), at(f)]).concat(fs.map(f => [cx + g.half(f), at(f)])); };
    g.handle = v.handle ? [cx + g.half(.55) - v.handle * s * .35, floor - .78 * ih, cx + (max + v.handle) * s, floor - .22 * ih] : null;
    const a = floor + st[1] * s, b = a + st[3] * s, sw = st[0] * s / 2, fw = st[2] * s / 2; g.stem = st[1] ? [[cx - sw, floor], [cx - sw, a], [cx - fw, a], [cx - fw, b], [cx + fw, b], [cx + fw, a], [cx + sw, a], [cx + sw, floor]] : null; g.foot = g.stem ? [b, fw] : [floor, g.half(0)]; return g;
  }
  // From where to where each layer goes, 0 the floor and 1 the rim. A thin layer stays visible (least: in units of the box)
  function spans(layers, cap, ih, least) {
    const raw = []; let f = 0; for (const l of layers) { raw.push([Math.min(f, 1), Math.min(f + l[1] / cap, 1)]); f += l[1] / cap; }
    let at = 0; const out = raw.map((r, i) => { let n = r[1] - r[0]; if (layers[i][1] > 0 && n < least / ih) n = least / ih; const o = [at, at + n]; at += n; return o; }); return at > 1 ? out.map(o => [o[0] / at, o[1] / at]) : out;
  }
  const r2 = n => Math.round(n * 100) / 100, points = p => p.map(q => r2(q[0]) + "," + r2(q[1])).join(" ");
  // The handle: only what shows outside the bowl, from where it leaves the glass to where it comes back
  function ring(g) {
    const q = g.handle, cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, a = (q[2] - q[0]) / 2, b = (q[3] - q[1]) / 2, at = t => [cx + a * Math.cos(t), cy + b * Math.sin(t)], out = t => { const p = at(t); return p[0] > g.cx + g.half((g.floor - p[1]) / g.ih); };
    const edge = way => { let lo = 0, hi = Math.PI; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (out(way * m)) lo = m; else hi = m; } return way * lo; }, up = edge(-1), low = edge(1), p = at(up), e = at(low);
    return `M${r2(p[0])} ${r2(p[1])}A${r2(a)} ${r2(b)} 0 ${low - up > Math.PI ? 1 : 0} 1 ${r2(e[0])} ${r2(e[1])}`;
  }
  // The drawing: o { ink, wash, line, shadow, tile, least }, colours as a style may hold them
  function cup(d, w, h, o) {
    const g = geometry(d.vessel, 0, 0, w, h, o.tile), line = `fill:none;stroke:${o.ink};stroke-width:${o.line};stroke-linejoin:round`, sp = spans(d.layers, capacity(d) || 1, g.ih, o.least), rx = Math.min(g.foot[1] + 10 * g.s, g.cx, w - g.cx), out = [];
    for (const k of [1, .82, .62]) out.push(`<ellipse cx="${r2(g.cx)}" cy="${r2(g.foot[0] + 3 * g.s)}" rx="${r2(rx * k)}" ry="${r2(3 * g.s * k)}" style="fill:${o.shadow}"/>`);
    if (g.handle) out.push(`<path class="handle" d="${ring(g)}" style="${line}"/>`);
    if (g.stem) out.push(`<polygon points="${points(g.stem)}" style="fill:${o.wash};stroke:${o.ink};stroke-width:${o.line};stroke-linejoin:round"/>`);
    const bowl = points(g.slice(0, 1)); out.push(`<polygon points="${bowl}" style="fill:${o.solid || o.wash}"/>`); if (o.solid) out.push(`<polygon points="${bowl}" style="fill:${o.wash}"/>`);
    d.layers.forEach((l, i) => out.push(`<polygon points="${points(g.slice(sp[i][0], sp[i][1]))}" style="fill:${ingredient(d, l[0]).color || "#888888"}"/>`)); out.push(`<polygon points="${bowl}" style="${line}"/>`);
    return { svg: out.join(""), g, spans: sp };
  }
  // Labels beside the layers, the lowest first: pushed apart, and the whole column back into its place
  function labels(mids, pitch, top, bottom) {
    const ys = []; for (const m of mids) ys.push(ys.length && m > ys[ys.length - 1] - pitch ? ys[ys.length - 1] - pitch : m); if (!ys.length) return ys;
    const min = Math.min.apply(null, ys), max = Math.max.apply(null, ys); let by = 0; if (min - pitch / 2 < top) by = top + pitch / 2 - min; if (max + by + pitch / 2 > bottom) by = bottom - pitch / 2 - max; return ys.map(y => y + by);
  }
  return { entry, goodEntry, goodTime, goodShot, known, bytes, likely, pin, ING, VES, DRINKS, FORMAT, OLD, GROUPS, TABS, COLORS, MOST, OWN_ID, copy, text, ingredient, role, isCoffee, number, amount, layerAmount, total, capacity, flags, ratio, sized, wrong, cleanSteps, cleanGarnish, garnishText, garnishFrom, fresh, tidy, isOwn, drink, visible, room, addLayer, stepLayer, withLayers, without, placed, stepsWith, newId, ownId, blank, draftOf, clean, same, coming, geometry, spans, cup, labels, firstAmount, stepOf };
})();
