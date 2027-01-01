// The page of Drink Menu. It shows the presets and what the plugin has stored, and asks the plugin for each change (see plugin.js). It asks for no address but those of its own plugin.
(() => {
  'use strict';
  const R = RULES, root = document.documentElement, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], app = $('#app'), sheet = $('#sheet'), toastBox = $('#toast'), query = new URLSearchParams(location.search);
  const HERE = location.pathname.replace(/[^/]*$/, ''), framed = window.top !== window, wait = (ms) => new Promise((go) => setTimeout(go, ms));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), ic = (n) => `<svg class="i" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${ICONS[n]}</svg>`;

  /* ---------- words ---------- */
  const lang = [query.get('lang'), ...(navigator.languages || [])].map((l) => String(l || '').slice(0, 2)).find((l) => WORDS[l]) || 'en', word = (k, list = WORDS[lang]) => k.split('.').reduce((o, x) => (o == null ? undefined : o[x]), list);
  const w = (k) => word(k) ?? word(k, WORDS.en), fill = (s, o = {}) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? ''), t = (k, o) => fill(w(k), o), many = (k, n) => fill(w(k)[n === 1 ? 0 : 1], { n });
  const more = (k, id, own) => word(`more.${k}.${id}`) ?? own, vesselName = (id) => more('vessel', id, R.VES[id].name), drinkName = (id, d) => (R.isOwn(S.data, id) ? d.name : more('drink', id, d.name)), ingName = (d, id) => (R.ING[id] ? more('ingredient', id, R.ING[id].name) : R.ingredient(d, id).name || id);
  const garnish = (g) => g.map((x) => more('garnish', x, x.replace(/_/g, ' '))).join(', '), amount = (ml) => fill('{n} {u}', { n: R.number(ml, S.data.unit), u: t(S.data.unit) }), layerAmount = (d, l) => (R.ingredient(d, l[0]).unit === 'g' ? `${l[1]} ${t('g')}` : amount(l[1]));
  const wrong = (no) => { if (no[0] !== 'exceeds') return t('wrong.' + no[0], { n: no[1] }); const n = R.number(no[1], S.data.unit); return t('wrong.exceeds', { n: `${n === '0.0' ? '0.1' : n} ${t(S.data.unit)}` }); };

  /* ---------- size and look ---------- */
  let k = 1, low = false, slim = false, tall = false; // k: in the frame of a skin that is shown smaller, the page draws itself larger
  function measure() {
    const W = innerWidth, screenW = Math.min(screen.width || 1e9, outerWidth > 300 ? outerWidth : 1e9); k = framed && W > screenW ? Math.min(1.6, W * 1.04 / screenW) : 1; // a frame is never quite as wide as the screen: 4 % for its edge
    const x = W / k, y = innerHeight / k; slim = x < 540; tall = !slim && x < 760; low = !slim && !tall && y < 540; root.style.fontSize = 10 * k + 'px'; for (const [c, on] of Object.entries({ low, slim, tall, framed })) root.classList.toggle(c, on);
  }
  const lightWanted = matchMedia('(prefers-color-scheme: light)');
  const look = () => { const house = query.get('house') || getComputedStyle(root).getPropertyValue('--house').trim(); root.dataset.look = house === 'brown' ? 'brown' : ['light', 'dark'].includes(query.get('look')) ? query.get('look') : lightWanted.matches ? 'light' : 'dark'; };

  /* ---------- what is known, and the plugin ---------- */
  const S = { data: null, trouble: null, tab: 'all', shots: 1, busy: '', view: { name: 'list', id: null }, at: 0 };
  let book = null, reading = 0; // the diary as it was read last: { rev, list, bytes }. It is asked for only while it is looked at
  let draft = null; // what is being written: { id, was, from, isNew, d, start }
  async function ask(path, body, ms = 8000) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
    try { const r = await fetch(HERE + path, { cache: 'no-store', signal: stop.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }), a = await r.json(); if (typeof a?.ok !== 'boolean') throw new Error('not an answer of the plugin'); return a; } finally { clearTimeout(timer); }
  }
  const take = (a) => { S.data = { rev: a.rev, unit: a.unit, favorites: a.favorites, hidden: a.hidden, custom: a.custom, pinned: a.pinned || null, entries: a.entries || 0 }; S.trouble = null; };
  let tries = 0, retry = 0, asked = 0;
  // "Loading" is said only after half a second: a shorter wait is over before the word is read
  let waits = 0; const spin = () => (performance.now() - waits >= 500 ? `<i class="spin"></i><h2>${esc(t('loading'))}</h2>` : ''), patience = () => { waits = performance.now(); setTimeout(() => { if (S.data ? S.view.name === 'diary' && !book : !S.trouble) paint(); }, 510); };
  async function load() {
    clearTimeout(retry); const n = ++asked; let a; try { a = await ask('state'); tries = 0; } catch { a = { ok: false, reason: 'silent' }; } if (n !== asked || S.busy) return; // something newer is under way
    const was = JSON.stringify(S.data); if (a.ok) take(a); else if (!S.data || a.reason !== 'silent') { S.trouble = a.reason; S.data = null; } if (!a.ok) retry = setTimeout(load, Math.min(15000, 1500 * ++tries));
    if (JSON.stringify(S.data) !== was || !S.data) paint();
  }
  async function readBook() {
    const n = ++reading; clearTimeout(readBook.again); let a = null; try { a = await ask('diary?list=1'); } catch { /* once more below */ } if (n !== reading || S.view.name !== 'diary') return;
    if (a?.ok) { book = { rev: a.rev, list: a.list.map((e, i) => ({ e, i })).sort((x, y) => y.e[2] - x.e[2] || y.i - x.i).map((x) => x.e), bytes: R.bytes(JSON.stringify(a.list)) + R.bytes(JSON.stringify(S.data?.custom || [])) }; paint(); } else if (S.data) readBook.again = setTimeout(readBook, 1500);
  }
  // One change. Each can be sent twice without harm: when no answer comes the very same is sent again
  // One after the other: a tap made while another change is on its way waits its turn. Only the same one twice (a double tap) counts once
  const inLine = new Set(); let line = Promise.resolve();
  function change(body, key) { if (inLine.has(key)) return Promise.resolve(null); inLine.add(key); const mine = line.then(() => send(body, key)).finally(() => inLine.delete(key)); line = mine.catch(() => 0); return mine; }
  async function send(body, key) {
    S.busy = key; asked++; paint(); let a = null;
    for (let i = 0; i < 3 && !a; i++) { if (i) await wait(600); try { a = await ask('change', body); } catch { /* once more */ } }
    S.busy = ''; if (a && a.ok) take(a); else { a = a || { ok: false, reason: 'silent' }; if (a.reason === 'newer' || a.reason === 'unreadable') load(); if (!(a.reason === 'changed' && body.do === 'save' && !body.was)) toast(a.reason === 'wrong' ? wrong(a.wrong) : t('no.' + (w('no')[a.reason] ? a.reason : 'unknown'))); }
    return a;
  }

  /* ---------- days ---------- */
  const locale = (navigator.languages || []).find((l) => l.slice(0, 2) === lang) || lang, dayOf = (t, by = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + by); return +d; }, two = (n) => String(n).padStart(2, '0'), half = (h) => t(h < 12 ? 'diary.am' : 'diary.pm');
  // The hour as the device writes it, whatever language the words are in. Where it does not say, with AM and PM, as Lumen does
  const h12 = (() => { try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 !== false; } catch { return true; } })(), hourOf = (d) => h12 ? String(d.getHours() % 12 || 12) : two(d.getHours()), clock = (at) => { const d = new Date(at); return `${hourOf(d)}:${two(d.getMinutes())}${h12 ? ' ' + half(d.getHours()) : ''}`; };
  const weekStart = (() => { try { const l = new Intl.Locale(locale); return ((l.getWeekInfo ? l.getWeekInfo() : l.weekInfo)?.firstDay ?? 1) % 7; } catch { return 1; } })(); // 0: Sunday
  const dayName = (at) => { const d = dayOf(at), n = dayOf(Date.now()); return d === n ? t0('day') : d === dayOf(n, -1) ? t('diary.yesterday') : new Date(d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(d).getFullYear() === new Date(n).getFullYear() ? {} : { year: 'numeric' }) }); }, t0 = (k) => t('diary.ranges.' + k);
  const RANGES = ['day', 'week', 'month', 'year', 'all'], since = (range) => { const d = new Date(dayOf(Date.now())); if (range === 'week') return dayOf(+d, -((d.getDay() - weekStart + 7) % 7)); if (range === 'month') d.setDate(1); if (range === 'year') d.setMonth(0, 1); return range === 'all' ? -Infinity : +d; };

  /* ---------- cups ---------- */
  // The drawing itself is in cups.js. In the menu each cup is drawn once into a picture and kept: 43 live drawings are too slow to scroll and to repaint on a tablet
  const CW = 180, CH = 112, kept = new Map(), theLook = () => root.dataset.look, drawing = (d, W, H, id) => `<svg class="cup" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${CUPS.cup(d, W, H, { id, look: theLook(), tile: true }).svg}</svg>`;
  const put = (c, from) => { c.width = from.width; c.height = from.height; c.getContext('2d').drawImage(from, 0, 0); c.classList.add('on'); };
  async function picture(d, z) { const c = document.createElement('canvas'), i = new Image(); c.width = Math.round(CW * z); c.height = Math.round(CH * z); i.src = 'data:image/svg+xml,' + encodeURIComponent(drawing(d, CW, CH, 'p')); await i.decode(); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; }
  const tiny = (d, W = 56, H = 40) => `<svg class="tiny" viewBox="0 0 ${W} ${H}" aria-hidden="true">${CUPS.tiny(d, W, H, theLook())}</svg>`;
  // let the screen show what is there; a page in the background gets no frames, so a clock goes along
  const breathe = () => new Promise((ok) => { const n = setTimeout(ok, 80); requestAnimationFrame(() => { clearTimeout(n); setTimeout(ok); }); });
  // A drawn cup is kept for the next opening too, as a PNG in this browser's own store. That only saves time: without a store, or with one that does not answer, everything is drawn as at the first time
  const MADE = '{version}', MOST = 400, placeOf = () => [MADE, theLook(), Math.min(3, devicePixelRatio * k)].join('|') + '|', later = new Map(), late = (p, or) => Promise.race([p, wait(400).then(() => or)]);
  const cupboard = new Promise((ok) => { try { const r = indexedDB.open('drink-menu-cups', 1); r.onupgradeneeded = () => r.result.createObjectStore('cups'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } });
  const over = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = no; }), readKept = async (from) => { try { const db = await cupboard; if (!db) return new Map(); const s = db.transaction('cups').objectStore('cups'), all = IDBKeyRange.bound(from, from + String.fromCharCode(0xffff)), [keys, pngs] = await Promise.all([over(s.getAllKeys(all)), over(s.getAll(all))]); return new Map(keys.map((key, i) => [key, pngs[i]])); } catch { return new Map(); } };
  const fetched = new Map(), fromBefore = (from) => { if (!fetched.has(from)) fetched.set(from, readKept(from)); return late(fetched.get(from), new Map()); };
  const unpack = async (png) => { try { return await createImageBitmap(new Blob([png], { type: 'image/png' })); } catch { return null; } };
  async function keep() { // one after the other and not before those on the screen are drawn, so that a tap is never in its way. Who leaves early finds at least those the next time
    if (keep.on || !later.size) return; keep.on = true;
    try {
      const db = await cupboard; if (!db) return later.clear(); const write = (f) => new Promise((ok) => { const x = db.transaction('cups', 'readwrite'); x.oncomplete = x.onerror = x.onabort = ok; f(x.objectStore('cups')); });
      if (!keep.tidy) { keep.tidy = true; const keys = await over(db.transaction('cups').objectStore('cups').getAllKeys()), gone = keys.length > MOST ? keys : keys.filter((x) => !x.startsWith(MADE + '|')); if (gone.length) await write((s) => gone.forEach((x) => s.delete(x))); } // those of another version, or far too many
      while (later.size) { const part = []; for (const [key, c] of [...later].slice(0, 8)) { later.delete(key); await breathe(); const b = await new Promise((ok) => c.toBlob(ok)); if (b) part.push([key, new Uint8Array(await b.arrayBuffer())]); } await write((s) => part.forEach(([key, png]) => s.put(png, key))); }
    } catch { later.clear(); } finally { keep.on = false; }
  }
  let round = 0;
  async function pictures() {
    const n = ++round, z = Math.min(3, devicePixelRatio * k), here = placeOf(), todo = []; root.dataset.cups = 'wait'; if (kept.size > 300) kept.clear();
    for (const c of $$('canvas.cup', app)) { const d = R.drink(S.data, c.dataset.id), key = here + JSON.stringify([d.vessel, d.layers, d.garnish, d.custom_ings]); if (kept.has(key)) put(c, kept.get(key)); else todo.push({ c, d, key, y: c.getBoundingClientRect().top }); }
    const off = (x) => x.y < 0 || x.y > innerHeight; todo.sort((a, b) => off(a) - off(b)); // what is on the screen first
    if (todo.length) { // the list stands before the first cup is drawn. Those of an earlier opening are only unpacked
      await breathe(); if (n !== round) return; const had = await fromBefore(here); if (n !== round) return; const there = todo.filter((x) => had.has(x.key));
      for (let i = 0; i < there.length; i += 12) { const part = there.slice(i, i + 12), got = await Promise.all(part.map((x) => unpack(had.get(x.key)))); if (n !== round) return; part.forEach((x, j) => { if (!got[j]) return; kept.set(x.key, got[j]); put(x.c, got[j]); todo.splice(todo.indexOf(x), 1); }); }
    }
    let t0 = performance.now(); for (const x of todo) { const { c, d, key } = x; if (performance.now() - t0 > 40) { if (off(x)) keep(); await breathe(); if (n !== round) return; t0 = performance.now(); } try { let p = kept.get(key); if (!p) { p = await picture(d, z); later.set(key, p); } kept.set(key, p); if (n !== round) return; put(c, p); } catch { if (n !== round) return; c.outerHTML = drawing(d, CW, CH, 'x' + Math.random().toString(36).slice(2)); } } root.dataset.cups = 'done'; keep();
  }
  // The large cup, drawn for the room it has. Its labels stand at the left, away from the handle
  let filling = null; const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(d, named) {
    filling = null; const box = $('#art'); if (!box) return null; const W = box.clientWidth / k, H = box.clientHeight / k; if (W < 60 || H < 40) return null; let wide = named ? Math.min(190, W * .42) : 0; box.classList.remove('late-in');
    const names = named ? d.layers.map((l) => `<b>${esc(ingName(d, l[0]))}</b><em>${layerAmount(d, l)}</em>`) : []; if (names.length) { box.innerHTML = names.map((n) => `<p style="max-width:${wide / 10}rem">${n}</p>`).join(''); wide = Math.min(wide, Math.max(...$$('p', box).map((p) => p.offsetWidth / k)) + 1); }
    const x = named ? wide + 34 : 0, room = Math.max(40, W - x), cup = (e, still) => CUPS.cup(e, room, H, { id: 'big', look: theLook(), still }), c = cup(d, false), list = named ? c.marks.slice().sort((a, b) => b.y - a.y) : [];
    box.innerHTML = `<svg class="cup" viewBox="0 0 ${W} ${H}" aria-hidden="true"><g transform="translate(${x} 0)">${c.svg}</g></svg>` + names.map((n) => `<p style="width:${wide / 10}rem;top:0">${n}</p>`).join('');
    const ps = $$('p', box), art = $('svg>g', box); if (list.length) {
      const high = () => Math.max(...ps.map((p) => p.offsetHeight / k)) + 3; let pitch = high(); if (pitch * list.length > H) { box.classList.add('tight'); pitch = Math.min(high(), H / list.length); } else box.classList.remove('tight');
      const ys = R.labels(list.map((q) => q.y), pitch, 0, H), lines = list.map((q, n) => { ps[q.i].style.top = ys[n] / 10 + 'rem'; return `<path d="M${wide + 7} ${ys[n].toFixed(1)}h7L${wide + 26} ${q.y.toFixed(1)}H${(x + q.x - 3).toFixed(1)}"/>`; }).join(''); $('svg', box).insertAdjacentHTML('beforeend', `<g class="lines">${lines}</g>`);
    }
    return { box, part: (t) => { const l = CUPS.poured(d, t); art.innerHTML = cup({ ...d, layers: l }, true).svg; l.forEach(([, ml], i) => ps[i]?.classList.toggle('dry', ml <= 0)); $('.lines', box)?.classList.add('dry'); }, whole: () => { art.innerHTML = c.svg; $$('.dry', box).forEach((e) => e.classList.remove('dry')); } };
  }
  // A drink that is opened fills, layer by layer in the order of its steps, in 1.5 s. A tap ends it at once
  const FILL = 1500, full = () => { if (!filling) return; const f = filling; filling = null; f.whole(); f.box.classList.add('late-in'); };
  function fillUp(f) { if (!f || calm.matches || document.hidden) return; filling = f; let t0 = 0; const step = (t) => { if (filling !== f) return; t0 ||= t; const part = (t - t0) / FILL; if (part >= 1) return full(); f.part(part); requestAnimationFrame(step); }; f.part(0); requestAnimationFrame(step); }
  document.addEventListener('pointerdown', full, true);

  /* ---------- pieces ---------- */
  const seg = (act, now, list, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${list.map(([v, x]) => `<button data-act="${act}" data-v="${v}" data-k="${act}-${v}" aria-pressed="${v === now}">${esc(x)}</button>`).join('')}</div>`, units = () => seg('unit', S.data.unit, [['ml', t('ml')], ['oz', t('oz')]], `${t('ml')}, ${t('oz')}`);
  const close = () => (framed ? '' : `<button class="b sq" data-act="close" data-k="close" aria-label="${esc(t('close'))}">${ic('close')}</button>`), back = (label, act = 'back') => `<button class="b" data-act="${act}" data-k="back" aria-label="${esc(label)}">${ic('left')}<span class="wide">${esc(label)}</span></button>`;
  const total = (d) => { const g = d.layers.filter((l) => R.ingredient(d, l[0]).unit === 'g'); return [R.number(R.total(d), S.data.unit), g.length]; };

  /* ---------- the menu ---------- */
  function tile(id) {
    const d = R.drink(S.data, id), name = drinkName(id, d), on = S.data.favorites.includes(id), own = R.isOwn(S.data, id);
    return `<div class="tile" data-id="${esc(id)}"><button class="open" data-act="open" data-id="${esc(id)}" data-k="o-${esc(id)}"><canvas class="cup" data-id="${esc(id)}" aria-hidden="true"></canvas><b>${esc(name)}</b><span class="ml">${amount(R.total(d))}</span></button><button class="star" data-act="star" data-id="${esc(id)}" data-k="s-${esc(id)}" data-over aria-pressed="${on}" aria-label="${esc(t('star', { name }))}" ${S.busy === 'star' + id ? 'disabled' : ''}>${ic(on ? 'starred' : 'star')}</button>${own ? `<span class="own" role="img" aria-label="${esc(t('own'))}">${ic('edit')}</span>` : ''}</div>`;
  }
  const tabs = () => `<div class="seg" id="tabs" role="group" aria-label="${esc(t('title'))}">${R.TABS.map((x) => `<button data-act="tab" data-v="${x}" data-k="t-${x}" aria-pressed="${x === S.tab}">${esc(t('tab.' + x))}</button>`).join('')}</div>`;
  const nothing = (key, extra = '') => `<div class="why">${ic(key === 'hidden' ? 'show' : key === 'fav' ? 'star' : 'cup')}<h2>${esc(w('none.' + key)[0])}</h2><p>${esc(w('none.' + key)[1])}</p>${extra}</div>`, oldButton = () => `<button class="b soft" data-act="old" data-k="old">${ic('paste')}${esc(t('old.button'))}</button>`;
  function list() {
    const l = R.visible(S.data, S.tab), h = R.visible(S.data, 'hidden').length, mine = S.tab === 'custom';
    return `<header class="top"><h1>${esc(t('title'))}${slim ? '' : `<small>${many('count', l.length)}</small>`}</h1>${low ? tabs() : '<span class="gap"></span>'}${units()}<button class="b ${low || slim || tall ? 'sq' : ''}" data-act="diary" data-k="diary" aria-label="${esc(t('diary.title'))}">${ic('diary')}${low || slim || tall ? '' : esc(t('diary.title'))}</button>${h && !slim ? `<button class="b" data-act="hidden" data-k="hidden" aria-label="${esc(t('hiddenButton', { n: h }))}">${ic('hide')}${h}</button>` : ''}<button class="b go" data-act="new" data-k="new" aria-label="${esc(t('newDrink'))}">${ic('plus')}${low || (tall && h) ? '' : `<span class="wide">${esc(t('newDrink'))}</span>`}</button>${close()}</header>
      <main class="main"><section class="pane" id="board">${low ? '' : tabs()}${l.length ? `<div class="scroll" id="grid" data-s="grid-${S.tab}">${l.map(tile).join('')}${mine ? `<div class="tile old">${oldButton()}</div>` : ''}${h && slim ? `<div class="tile old"><button class="b" data-act="hidden" data-k="hidden">${ic('hide')}${esc(t('hiddenButton', { n: h }))}</button></div>` : ''}</div>` : nothing(mine || S.tab === 'fav' ? S.tab : 'other', mine ? oldButton() : '')}</section></main>`;
  }
  function hidden() {
    const l = R.visible(S.data, 'hidden'); return `<header class="top">${back(t('all'))}<h1>${esc(t('hidden'))}<small>${many('countHidden', l.length)}</small></h1><span class="gap"></span>${close()}</header><main class="main"><section class="pane" id="board">${l.length ? `<div class="scroll" id="grid" data-s="hid">${l.map(tile).join('')}</div>` : nothing('hidden')}</section></main>`;
  }

  /* ---------- one drink ---------- */
  const order = () => R.visible(S.data, S.data.hidden.includes(S.view.id) ? 'hidden' : S.tab), beside = (by) => { const l = order(), at = l.indexOf(S.view.id); return at < 0 ? null : l[at + by] || null; };
  function drink() {
    const id = S.view.id, src = R.drink(S.data, id), d = R.sized(src, S.shots), own = R.isOwn(S.data, id), name = drinkName(id, src), r = R.ratio(d), fav = S.data.favorites.includes(id), hid = S.data.hidden.includes(id), steps = R.cleanSteps(word('more.steps.' + id) && !own ? word('more.steps.' + id) : src.steps), marks = [d.over && t('over'), own && t('yours')].filter(Boolean).map((x) => ` (${x})`).join('');
    drink.d = d; const arrow = (by, icon, label) => `<button class="b sq" data-act="beside" data-by="${by}" data-k="b${by}" aria-label="${esc(t(label))}" ${beside(by) ? '' : 'disabled'}>${ic(icon)}</button>`;
    const pin = S.data.pinned, on = pin?.id === id && (pin.shots || 1) === S.shots, pinB = `<button class="b ${on ? '' : 'go'}" data-act="pin" data-k="pin" aria-pressed="${on}">${ic(on ? 'pinned' : 'pin')}${esc(t(on ? 'pinned' : 'pin'))}</button>`;
    const vessel = esc(t('vesselLine', { vessel: vesselName(d.vessel), n: amount(R.capacity(d)) }) + marks);
    return `<header class="top">${back(t(hid ? 'hidden' : 'all'))}<h1>${esc(name)}${slim || tall ? '' : `<small>${vessel}</small>`}</h1><span class="gap"></span>${slim || tall ? '' : pinB}${arrow(-1, 'left', 'prev')}${arrow(1, 'right', 'next')}${close()}</header>
      <main class="main"><section class="pane" id="hero"><div class="sets">${units()}${seg('shots', String(S.shots), [['1', t('shot1')], ['2', t('shot2')]], `${t('shot1')}, ${t('shot2')}`)}</div><div id="art"></div>${slim || tall ? `<p class="extra">${vessel}</p>` : ''}${src.garnish.length ? `<p class="extra"><b>${esc(t('garnish'))}:</b> ${esc(garnish(R.cleanGarnish(src.garnish)))}</p>` : ''}</section>
      <div class="side"><section class="pane" id="sum"><div><b class="n">${total(d)[0]}</b><span>${esc(t('total', { unit: t(S.data.unit) }))}</span></div><div><div class="r">${r.numbers}</div><ul>${r.ids.map((x) => `<li><i class="sw" style="background:${CUPS.color(d, x)}"></i>${esc(ingName(d, x))}</li>`).join('')}</ul></div></section>
      <section class="pane" id="how"><h2>${esc(t('method'))}</h2><div class="scroll" data-s="how">${steps.length ? `<ol>${steps.map((s, i) => `<li class="step"><b class="num">${i + 1}</b><span>${esc(s)}</span></li>`).join('')}</ol>` : own ? `<button class="b soft s48" data-act="edit" data-k="addm">${ic('plus')}${esc(t('addMethod'))}</button>` : `<p class="quiet">${esc(t('noMethod'))}</p>`}</div></section>
      <section class="pane" id="do">${slim || tall ? pinB : ''}<button class="b" data-act="star" data-id="${esc(id)}" data-k="fav" aria-pressed="${fav}">${ic(fav ? 'starred' : 'star')}${esc(t('favorite'))}</button><button class="b" data-act="hide" data-k="hide">${ic(hid ? 'show' : 'hide')}${esc(t(hid ? 'unhide' : 'hide'))}</button><button class="b wide-b" data-act="edit" data-k="edit">${ic(own ? 'edit' : 'copy')}${esc(t(own ? 'edit' : 'copyEdit'))}</button></section></div></main>`;
  }

  /* ---------- the diary ---------- */
  const nameNow = (id, then) => { const d = R.drink(S.data, id); return d ? drinkName(id, d) : then; }, cupOf = (id) => { const d = R.drink(S.data, id); return d ? tiny(d) : `<span class="tiny">${ic('cup')}</span>`; };
  let range = 'week', upTo = 60, adding = null;
  function diary() {
    if (!book || book.rev !== S.data.rev) readBook(); const l = book ? book.list : null, head = `<header class="top">${back(t('all'))}<h1>${esc(t('diary.title'))}</h1><span class="gap"></span><button class="b go" data-act="note" data-k="note">${ic('plus')}${esc(t('diary.add'))}</button>${close()}</header>`, note = `<p class="quiet open-note">${esc(t('diary.open'))}${book && book.bytes > R.MOST.bytes * .9 ? ` <b class="full">${esc(t('diary.nearly', { n: Math.min(100, Math.floor(book.bytes / R.MOST.bytes * 100)) }))}</b>` : ''}</p>`;
    if (!l) return `${head}<main class="main one"><section class="pane"><div class="why">${spin()}</div></section></main>`; if (!l.length) return `${head}<main class="main one"><section class="pane"><div class="why">${ic('diary')}<h2>${esc(t('diary.empty'))}</h2><p>${esc(t('diary.emptyHow'))}</p>${note}</div></section></main>`;
    const n = {}; for (const r of RANGES) { const from = since(r) / 1000; n[r] = 0; for (const e of l) if (e[2] >= from) n[r]++; else break; } const per = new Map(); for (const [id, name] of l.slice(0, n[range])) { const x = per.get(id) || { id, name, n: 0 }; x.n++; per.set(id, x); } const drinks = [...per.values()].sort((a, b) => b.n - a.n), top = drinks[0]?.n || 1;
    const counts = `<div class="ranges" role="group" aria-label="${esc(t('diary.title'))}">${RANGES.map((r) => `<button data-act="range" data-v="${r}" data-k="r-${r}" aria-pressed="${r === range}"><b class="n">${n[r]}</b><span>${esc(t0(r))}</span></button>`).join('')}</div>`;
    const rows = drinks.length ? `<ul class="per scroll" data-s="per-${range}">${drinks.map((x) => `<li style="--part:${(x.n / top).toFixed(3)}">${cupOf(x.id)}<span>${esc(nameNow(x.id, x.name))}</span><b>${x.n}</b></li>`).join('')}</ul>` : `<p class="quiet nil">${esc(t('diary.none.' + range))}</p>`;
    let day = null, days = ''; for (const e of l.slice(0, upTo)) { const at = e[2] * 1000, d = dayOf(at), when = `${dayName(at)}, ${clock(at)}`; if (d !== day) { days += `${day === null ? '' : '</ul>'}<h2>${esc(dayName(at))}</h2><ul class="made">`; day = d; } const face = esc(JSON.stringify(e)); days += `<li>${cupOf(e[0])}<span>${esc(e[1])}</span><em>${esc(clock(at))}</em><button class="b sq s48" data-act="unlog" data-e="${face}" data-k="e-${face}" aria-label="${esc(t('diary.out', { name: e[1], when }))}">${ic('close')}</button></li>`; }
    return `${head}<main class="main"><section class="pane" id="counts">${counts}${rows}${note}</section><section class="pane" id="days"><div class="scroll" data-s="days">${days}</ul>${l.length > upTo ? `<button class="b soft" data-act="older" data-k="older">${esc(t('diary.more'))}</button>` : ''}</div></section></main>`;
  }
  // A drink of which this machine knows no shot: which one, and when. "When" starts at now and cannot lie ahead
  const whichSheet = () => pick(t('diary.which'), 'ing', R.visible(S.data, 'all').map((id) => { const d = R.drink(S.data, id); return `<button data-act="made" data-v="${esc(id)}">${tiny(d)}${esc(drinkName(id, d))}</button>`; }), true);
  const moved = (what, by) => { const d = new Date(adding.at); if (what === 'day') d.setDate(d.getDate() + by); else if (what === 'hour') d.setHours(d.getHours() + by); else d.setMinutes(by > 0 ? Math.floor(d.getMinutes() / 5) * 5 + 5 : Math.ceil(d.getMinutes() / 5) * 5 - 5); return +d; };
  function whenSheet() {
    const d = R.drink(S.data, adding.id), at = new Date(adding.at), line = (what, value) => { const o = { what: t('diary.' + what) }, b = (by, icon, label, dis) => `<button class="b sq" data-act="moved" data-v="${what}" data-by="${by}" aria-label="${esc(t(label, o))}" ${dis ? 'disabled' : ''}>${ic(icon)}</button>`; return `<div class="when"><span>${esc(o.what)}</span>${b(-1, 'minus', 'diary.before')}<b>${esc(value)}</b>${b(1, 'plus', 'diary.after', moved(what, 1) > Date.now())}</div>`; };
    openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(drinkName(adding.id, d))}</h2><p>${esc(t('diary.when'))}</p>${line('day', dayOf(adding.at) === dayOf(Date.now()) || dayOf(adding.at) === dayOf(Date.now(), -1) ? dayName(adding.at) : at.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }))}${line('hour', hourOf(at) + (h12 ? ' ' + half(at.getHours()) : ''))}${line('minute', two(at.getMinutes()))}<div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button><button class="b go" data-act="note-it">${ic('check')}${esc(t('diary.put'))}</button></div></div>`);
  }

  /* ---------- the editor ---------- */
  const now = () => Math.floor(Date.now() / 1000), dirty = () => !!draft && JSON.stringify(draft.d) !== draft.start;
  function begin(id) {
    const src = id && R.drink(S.data, id), own = id && R.isOwn(S.data, id), name = !src ? t('newName') : own ? src.name : `${drinkName(id, src)} ${t('copyWord')}`.slice(0, R.MOST.name).trim();
    const d = src ? R.draftOf(src, name) : R.blank(name); draft = { from: id || null, id: own ? id : R.newId(S.data, now()), isNew: !own, was: own ? R.copy(src) : null, d, start: JSON.stringify(d) };
  }
  function edit() {
    const d = draft.d, no = R.wrong(R.clean(d)), room = R.room(d), n = d.layers.length, off = S.busy ? 'disabled' : '', sq = (act, icon, i, label, dis) => `<button class="b sq s48" data-act="${act}" data-i="${i}" data-k="${act}${i}" aria-label="${esc(label)}" ${dis || off ? 'disabled' : ''}>${ic(icon)}</button>`;
    // A row: a grip to take it by, what it is, and a small menu with Up, Down and Remove for whoever cannot drag. data-n: its place on the screen
    const one = (list, i, n, name, who, extra = '') => `<li class="lay" data-list="${list}" data-n="${n}"><button class="grip" data-list="${list}" data-n="${n}" data-k="grip-${list}${n}" aria-label="${esc(t('grip', { name }))}">${ic('grip')}</button>${who}<span class="bs">${extra}<button class="b sq s48" data-act="menu" data-list="${list}" data-n="${n}" data-k="menu-${list}${n}" aria-label="${esc(t('rowMenu', { name }))}" ${off}>${ic('dots')}</button></span></li>`;
    const layers = d.layers.map((l, i) => { const name = ingName(d, l[0]), own = !R.ING[l[0]], o = { name }, who = `<i class="sw" style="background:${CUPS.color(d, l[0])}"></i><b>${esc(name)}</b>`; return one('layers', i, n - 1 - i, name, `${own ? `<button class="who tap" data-act="own" data-i="${i}" data-k="own${i}" aria-label="${esc(t('change', o))}">${who}${ic('edit')}</button>` : `<span class="who">${who}</span>`}<span class="am">${layerAmount(d, l)}</span>`, sq('less', 'minus', i, t('less', o), l[1] <= 5) + sq('more', 'plus', i, t('more_', o), room < 1)); }).reverse().join('');
    const steps = d.steps.map((s, i) => one('steps', i, i, t('stepN', { n: i + 1 }), `<button class="who tap" data-act="step" data-i="${i}" data-k="step${i}"><b class="num">${i + 1}</b><b>${esc(s)}</b></button>`)).join('');
    const row = (act, label, value) => `<button class="row" data-act="${act}" data-k="${act}"><span>${esc(label)}</span><b>${esc(value)}</b>${ic('edit')}</button>`;
    return `<header class="top">${back(t('cancel'), 'back')}<h1>${esc(t(draft.was ? 'editTitle' : draft.from ? 'copyTitle' : 'newTitle'))}</h1><span class="gap"></span><button class="b go" data-act="save" data-k="save" ${no || S.busy ? 'disabled' : ''}>${ic('check')}${esc(t('save'))}</button>${close()}</header>
      <main class="main"><section class="pane" id="see"><div id="art"></div><p class="tot">${esc(t('totalLine', { n: amount(R.total(d)) }))}</p><p class="quiet">${esc(t('vesselLine', { vessel: vesselName(d.vessel), n: amount(R.capacity(d)) }))}</p><p class="no ${no ? '' : 'ok'}" role="status">${no ? ic('warn') + `<span>${esc(wrong(no))}</span>` : `<span>${esc(room > 0 ? t('fits', { n: amount(room) }) : t('full'))}</span>`}</p></section>
      <section class="pane" id="form"><div class="scroll" data-s="form">${row('name', t('name'), d.name)}<div class="pair">${row('vessel', t('vessel'), vesselName(d.vessel))}${row('group', t('group'), t('groups.' + d.group))}</div>
      <h2>${esc(t('inCup'))}<em>${esc(t('topFirst'))}</em></h2><button class="b soft" data-act="add" data-k="add" ${n >= R.MOST.layers || room < 5 || off ? 'disabled' : ''}>${ic('plus')}${esc(n >= R.MOST.layers ? t('wrong.layersMany') : room < 5 ? t('wrong.noRoom') : t('addLayer'))}</button>${layers && `<ul class="rows">${layers}</ul>`}
      <h2>${esc(t('garnish'))}</h2>${row('garnish', '', R.garnishText(d.garnish) || t('garnishNone'))}<h2>${esc(t('method'))}<em>${esc(t('stepsMost', { n: R.MOST.steps }))}</em></h2>${steps && `<ul class="rows">${steps}</ul>`}${d.steps.length < R.MOST.steps ? `<button class="b soft" data-act="step" data-i="-1" data-k="step-1">${ic('plus')}${esc(t('addStep'))}</button>` : ''}
      ${draft.was ? `<div class="two-b"><button class="b" data-act="copy" data-k="copy" ${no || S.busy ? 'disabled' : ''}>${ic('copy')}${esc(t('saveCopy'))}</button><button class="b red" data-act="delete" data-k="delete" ${off}>${ic('bin')}${esc(t('delete'))}</button></div>` : ''}</div></section></main>`;
  }
  const set = (d) => { if (d !== draft.d) { draft.d = { ...draft.d, ...d }; paint(); } };
  async function store(id, d, was) {
    let a = await change({ do: 'save', id, drink: R.clean(d), was }, 'save'); if (a && !a.ok && a.reason === 'changed' && !was) { await load(); id = R.newId(S.data, now() + 1); a = await change({ do: 'save', id, drink: R.clean(d), was: null }, 'save'); } // the number was taken by another page
    if (!a || !a.ok) return paint(); draft = null; go('drink', id, true); toast(t('saved', { name: R.clean(d).name }));
  }
  const copyName = () => { const n = draft.d.name.trim(); return (draft.was && n === draft.was.name.trim() ? `${n} ${t('copyWord')}` : n).slice(0, R.MOST.name).trim(); };

  /* ---------- rows that can be moved ---------- */
  // A list as it stands on the screen: the layers from the top down, the steps as they are
  const shown = (list) => (list === 'layers' ? draft.d.layers.slice().reverse() : draft.d.steps), withRows = (l) => R.withLayers(draft.d, l.slice().reverse()), putRows = (list, l) => set(list === 'layers' ? withRows(l) : { steps: l });
  const grip = (list, n) => app.querySelector(`[data-k="${CSS.escape(`grip-${list}${n}`)}"]`), nameOf = (list, n) => (list === 'layers' ? ingName(draft.d, shown(list)[n][0]) : t('stepN', { n: n + 1 }));
  function moveRow(list, from, to, focus = 'grip') { const l = shown(list); if (to < 0 || to >= l.length) return; putRows(list, R.placed(l, from, to)); const e = app.querySelector(`[data-k="${CSS.escape(`${focus}-${list}${to}`)}"]`); if (e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } }
  function rowMenu(list, n) { const last = shown(list).length - 1, b = (act, icon, word, by, dis, red) => `<button class="b ${red ? 'red' : ''}" data-act="${act}" data-list="${list}" data-n="${n}" data-by="${by}" ${dis ? 'disabled' : ''}>${ic(icon)}${esc(t(word))}</button>`; openSheet(`<div class="card small" role="dialog" aria-modal="true"><h2>${esc(nameOf(list, n))}</h2><div class="acts">${b('shift', 'up', 'up', -1, !n)}${b('shift', 'down', 'down', 1, n === last)}${b('remove', 'bin', 'remove', 0, false, true)}</div><div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button></div></div>`); }
  // Hold a row, or take its grip: it lifts, the others make room, the cup follows. A finger that scrolls lifts nothing. Anything unforeseen puts it back
  const HOLD = 350, NEAR = 20; /* less than half of the lowest row (52), so the middle of a whole row never makes the list go on */ let drag = null, press = null;
  const letGo = () => { if (press) clearTimeout(press.timer); press = null; };
  function lift(p) {
    letGo(); const { row, list, id, x, y } = p, rows = [...row.parentElement.children], box = slim ? null : row.closest('.scroll'), from = rows.indexOf(row), rects = rows.map((r) => r.getBoundingClientRect()); try { row.setPointerCapture(id); } catch { /* it is gone already */ }
    drag = { row, rows, list, id, x, y, y0: y, from, to: from, box, s0: box ? box.scrollTop : scrollY, top: rects.map((r) => r.top), high: rects.map((r) => r.height), gap: rects[1] ? rects[1].top - rects[0].bottom : 8, last: 0 }; row.classList.add('up'); root.classList.add('lifting'); document.activeElement?.blur(); drag.raf = requestAnimationFrame(roll); place();
  }
  const scrolled = () => (drag.box ? drag.box.scrollTop : scrollY) - drag.s0, outside = () => { const r = $('#form').getBoundingClientRect(), m = 12; return drag.x < r.left - m || drag.x > r.right + m || drag.y < r.top - m || drag.y > r.bottom + m; };
  function place() {
    const { rows, from, top, high, gap, row, list } = drag, n = rows.length - 1, away = outside(), by = Math.max(top[0] - top[from] - 24, Math.min(top[n] + high[n] - top[from] - high[from] + 24, drag.y - drag.y0 + scrolled())), a = top[from] + by, b = a + high[from]; let to = from;
    if (!away) { for (let i = n; i > from; i--) if (b > top[i] + high[i] / 2) { to = i; break; } if (to === from) for (let i = 0; i < from; i++) if (a < top[i] + high[i] / 2) { to = i; break; } }
    row.style.transform = `translateY(${by}px)`; row.classList.toggle('off', away); rows.forEach((r, i) => { if (r !== row) r.style.transform = i > from && i <= to ? `translateY(${-high[from] - gap}px)` : i < from && i >= to ? `translateY(${high[from] + gap}px)` : ''; });
    if (to !== drag.to) { drag.to = to; if (list === 'layers') draw(withRows(R.placed(shown(list), from, to)), false); }
  }
  function roll(now) { // at the edge of the list it goes on, as far as there are rows
    if (!drag) return; const d = drag, r = d.box ? d.box.getBoundingClientRect() : { top: 70, bottom: innerHeight }, n = d.rows.length - 1, s = scrolled(), first = d.top[0] - s, end = d.top[n] + d.high[n] - s, ms = Math.min(40, d.last ? now - d.last : 16); d.last = now; let v = 0;
    if (!outside()) { if (d.y > r.bottom - NEAR && end > r.bottom - 14) v = Math.min(1, (d.y - r.bottom + NEAR) / NEAR); else if (d.y < r.top + NEAR && first < r.top + 14) v = -Math.min(1, (r.top + NEAR - d.y) / NEAR); } if (v) { const by = v * ms * .7 * k; if (d.box) d.box.scrollTop += by; else scrollBy(0, by); place(); } d.raf = requestAnimationFrame(roll);
  }
  function drop(good) {
    letGo(); if (!drag) return; const d = drag, to = good && !outside() ? d.to : d.from, y = d.row.getBoundingClientRect().top; cancelAnimationFrame(d.raf); drag = null; root.classList.remove('lifting'); if (to !== d.from) putRows(d.list, R.placed(shown(d.list), d.from, to)); else { paint.html = ''; paint(); }
    const e = grip(d.list, to)?.closest('.lay'), by = e ? y - e.getBoundingClientRect().top : 0; if (e && by && !calm.matches) e.animate([{ transform: `translateY(${by}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 170, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }
  document.addEventListener('pointerdown', (e) => {
    if (drag) return drop(false); letGo(); if (!e.isPrimary || e.button || !draft || S.busy || !sheet.hidden) return; const row = e.target.closest?.('.lay'), g = e.target.closest?.('.grip'); if (!row || (!g && e.target.closest('.bs')) || row.parentElement.children.length < 2) return;
    const p = { row, list: row.dataset.list, id: e.pointerId, x: e.clientX, y: e.clientY }; if (g) return lift(p); press = p; p.timer = setTimeout(() => lift(p), HOLD);
  });
  document.addEventListener('pointermove', (e) => { if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) letGo(); if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; place(); } });
  document.addEventListener('pointerup', (e) => { if (!drag) return letGo(); if (e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; place(); drop(true); } }); document.addEventListener('pointercancel', () => drop(false));
  document.addEventListener('contextmenu', (e) => { if (drag || press) e.preventDefault(); });
  addEventListener('blur', () => drop(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(false); });

  /* ---------- sheets ---------- */
  let before = null;
  function openSheet(html, cls = '') { if (sheet.hidden) before = document.activeElement?.dataset?.k; sheet.className = cls; sheet.innerHTML = html; sheet.hidden = false; app.inert = true; edges(); const f = $('input,textarea', sheet) || $('[aria-pressed=true]', sheet) || $('button', sheet); if (f) f.focus({ preventScroll: true }); if (f && f.select && f.tagName === 'INPUT') f.select(); }
  function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; app.inert = false; question.yes = null; const e = before && app.querySelector(`[data-k="${CSS.escape(before)}"]`); if (e && !e.disabled) e.focus({ preventScroll: true }); if (innerWidth !== size[0] || innerHeight !== size[1]) resized(); }
  function question(title, words, yes, act, { red = false, no = t('cancel') } = {}) { openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${words ? `<p>${esc(words)}</p>` : ''}<div class="two-b"><button class="b" data-act="shut">${esc(no)}</button><button class="b ${red ? 'red' : 'go'}" data-act="yes">${esc(yes)}</button></div></div>`); question.yes = act; }
  // One field, at the top of the screen, with its Done beside it: the keyboard never covers either
  function write(title, value, most, hint, done, empty = false) {
    openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ''}<div class="fld"><input id="field" value="${esc(value)}" maxlength="${most}" enterkeyhint="done" autocomplete="off" aria-label="${esc(title)}"><button class="b go" data-act="written">${ic('check')}${esc(t('done'))}</button></div><div class="fld"><span class="quiet" id="left">${esc(t('write.left', { n: most - value.length }))}</span><span class="gap"></span><button class="b s48" data-act="shut">${esc(t('cancel'))}</button></div></div>`, 'write'); write.done = done; write.empty = empty;
  }
  function written() { const f = $('#field'), v = f.value.trim(), act = write.done; if (!v && !write.empty) return f.focus(); closeSheet(); act(v); }
  const pick = (title, cls, items, wide) => openSheet(`<div class="card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><div class="pick scroll ${cls}">${items.join('')}</div><div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button></div></div>`);
  let own = null; // an ingredient of one's own while it is written: { id: '' for a new one, name, unit, color }
  function ownSheet() { openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(t('ownTitle'))}</h2><button class="row" data-act="ownname"><span>${esc(t('name'))}</span><b>${esc(own.name)}</b>${ic('edit')}</button>${seg('ownunit', own.unit, [['ml', t('ml')], ['g', t('g')]], t('measured'))}<div class="cols">${R.COLORS.map((c, i) => `<button data-act="owncolor" data-v="${c}" style="background:${c}" aria-label="${esc(t('color', { n: i + 1 }))}" aria-pressed="${c === own.color}"></button>`).join('')}</div><div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button><button class="b go" data-act="owndone">${ic('check')}${esc(t(own.id ? 'done' : 'add'))}</button></div></div>`); }
  const ownName = (then) => write(t('write.ingredient'), own.name, R.MOST.name, '', (v) => { own.name = v; then(); });

  /* ---------- old drinks ---------- */
  let old = null;
  const oldSheet = (v = '', no = '') => openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(t('old.title'))}</h2><p>${esc(no || t('old.how'))}</p><div class="fld"><textarea id="paste" rows="3" spellcheck="false" autocomplete="off" aria-label="${esc(t('old.title'))}">${esc(v)}</textarea></div><div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button><button class="b go" data-act="lookold">${esc(t('old.look'))}</button></div></div>`, 'write');
  function lookOld() {
    const v = $('#paste').value; let o = null; try { o = JSON.parse(v); } catch { /* said below */ } const c = R.coming(S.data, o); if (!c) return oldSheet(v, t('old.not')); old = o; const names = (ids) => ids.map((id) => { const d = R.drink({ custom: S.data.custom.concat(c.add) }, id); return R.DRINKS[id] ? more('drink', id, d.name) : d.name; }).join(', '), part = (key, x) => (x ? `<li><h3>${esc(t('old.' + key))}</h3>${esc(x)}</li>` : ''), any = c.add.length + c.favorites.length + c.hidden.length;
    openSheet(`<div class="card" role="dialog" aria-modal="true"><h2>${esc(t(any ? 'old.comes' : 'old.nothing'))}</h2><ul class="news scroll">${part('drinks', c.add.map((d) => d.name).join(', '))}${part('stars', names(c.favorites))}${part('hides', names(c.hidden))}${part('there', c.there.map((d) => d.name).join(', '))}${part('bad', c.bad.map((b) => `${b.name || '?'} (${wrong(b.no)})`).join(', '))}</ul><p>${esc(t('old.safe'))}</p><div class="two-b"><button class="b" data-act="shut">${esc(t('cancel'))}</button>${any ? `<button class="b go" data-act="addold">${ic('plus')}${esc(t('old.add'))}</button>` : ''}</div></div>`);
  }

  /* ---------- drawing ---------- */
  const VIEWS = { list, hidden, drink, edit, diary };
  function why() { const r = S.trouble; return `<header class="top"><h1>${esc(t('title'))}</h1><span class="gap"></span>${close()}</header><main class="main"><section class="pane"><div class="why" style="margin:12vh auto">${r ? `${ic(r === 'silent' ? 'away' : 'warn')}<h2>${esc(w('why.' + r)[0])}</h2><p>${esc(w('why.' + r)[1])}</p><button class="b soft" data-act="again">${esc(t('again'))}</button>` : spin()}</div></section></main>`; }
  function paint() {
    if (drag) return; // a row is in the hand: it is painted when it is put down
    let name = S.view.name; if (!S.data) name = 'why'; else if (name === 'drink' && !R.drink(S.data, S.view.id)) { toast(t('gone')); return go('list'); }
    const key = name + S.view.id, fresh = paint.was !== key, focus = document.activeElement?.dataset?.k, at = {}, y = scrollY; for (const e of $$('[data-s]', app)) at[e.dataset.s] = e.scrollTop; if (paint.was) paint.kept = { ...paint.kept, ...(paint.was.startsWith('list') ? { ...at, y } : {}) }; paint.was = key; root.dataset.view = name;
    const html = name === 'why' ? why() : VIEWS[name](); if (!fresh && html === paint.html) return; paint.html = html; app.innerHTML = html; if (name === 'drink') { const f = draw(drink.d, true); if (fresh) fillUp(f); } if (name === 'edit') { draw(draft.d, false); for (const e of $$('.rows', app)) e.addEventListener('touchmove', (m) => { if (drag) m.preventDefault(); }, { passive: false }); }
    const to = fresh ? (name === 'list' ? paint.kept || {} : {}) : at; for (const e of $$('[data-s]', app)) if (to[e.dataset.s]) e.scrollTop = to[e.dataset.s]; if (slim) scrollTo(0, fresh ? (name === 'list' && to.y) || 0 : y);
    pictures(); // only now: what is on the screen comes first
    if (focus && sheet.hidden) { const e = app.querySelector(`[data-k="${CSS.escape(focus)}"]`); if (e && !e.disabled) e.focus({ preventScroll: true }); } edges();
  }
  function edges() { for (const e of $$('.scroll')) { e.classList.toggle('more', e.scrollTop + e.clientHeight < e.scrollHeight - 4); e.classList.toggle('above', e.scrollTop > 4); } } document.addEventListener('scroll', edges, { capture: true, passive: true });
  function toast(text, label, act) { clearTimeout(toast.t); toast.act = act || null; toastBox.className = label ? '' : 'plain'; toastBox.innerHTML = `<span>${esc(text)}</span>${label ? `<button class="b s48" data-act="toast">${esc(label)}</button>` : ''}`; toastBox.hidden = false; toast.t = setTimeout(hideToast, label ? 8000 : 5000); } const hideToast = () => { clearTimeout(toast.t); toastBox.hidden = true; };

  /* ---------- where to ---------- */
  const leave = (then) => question(t('ask.leave'), '', t('ask.discard'), () => { draft = null; then(); }, { red: true, no: t('ask.keep') });
  function go(name, id = null, sure = false) {
    if (!sure && dirty() && name !== 'edit') return leave(() => go(name, id, true)); if (name !== 'edit') draft = null; else if (!draft) begin(id); if (name === 'drink' && !(S.view.name === 'edit' && S.view.id === id)) S.shots = S.data.pinned?.id === id && S.data.pinned.shots === 2 ? 2 : 1; if (name === 'diary') { upTo = 60; range = 'week'; if (!book) patience(); } hideToast(); const hash = name === 'list' ? '' : '#' + [name, id].filter(Boolean).map(encodeURIComponent).join('/'); S.view = { name, id };
    if (location.hash !== hash) history[framed ? 'replaceState' : 'pushState'](null, '', hash || location.pathname + location.search); paint();
  }
  function route() { // the address in the bar, also after the way back of the browser
    let name = 'list', id = null; try { [name, id] = location.hash.slice(1).split('/').map(decodeURIComponent); } catch { /* the menu */ } id = id || null; if (!VIEWS[name] || name === 'list' || (id && !R.drink(S.data, id)) || (name === 'drink' && !id)) { name = 'list'; id = null; } if (name === S.view.name && id === S.view.id) return;
    if (dirty()) { const v = S.view; history.pushState(null, '', '#' + [v.name, v.id].filter(Boolean).map(encodeURIComponent).join('/')); return leave(() => go(name, id, true)); } go(name, id, true);
  }
  // Back to where it was opened from: the address says it (?return=, only on this host), else the skin on port 3000
  function away() { let to = `http://${location.hostname}:3000/`; try { const r = new URL(query.get('return'), location.href); if (query.get('return') && /^https?:$/.test(r.protocol) && r.hostname === location.hostname) to = r.href; } catch { /* the skin */ } location.href = to; }

  const layer = (e) => draft.d.layers[+e.i], ACT = {
    close() { if (dirty()) leave(away); else away(); }, again: () => load(), shut: () => closeSheet(), yes() { const f = question.yes; closeSheet(); f(); }, toast() { const f = toast.act; hideToast(); if (f) f(); },
    tab(e) { S.tab = e.v; paint(); const g = $('#grid'); if (g) g.scrollTop = 0; edges(); }, async unit(e) { if (e.v !== S.data.unit) { await change({ do: 'unit', unit: e.v }, 'unit' + e.v); paint(); } }, shots(e) { S.shots = +e.v; paint(); },
    open: (e) => go('drink', e.id), hidden: () => go('hidden'), new: () => go('edit'), back() { const v = S.view; if (v.name === 'edit' && v.id) go('drink', v.id); else if (v.name === 'drink' && S.data.hidden.includes(v.id)) go('hidden'); else go('list'); }, beside(e) { const id = beside(+e.by); if (id) go('drink', id); },
    async star(e) { await change({ do: 'favorite', id: e.id, on: !S.data.favorites.includes(e.id) }, 'star' + e.id); paint(); },
    async hide() { const id = S.view.id, on = !S.data.hidden.includes(id), name = drinkName(id, R.drink(S.data, id)), a = await change({ do: 'hidden', id, on }, 'hide' + id); if (!a || !a.ok) return paint(); go(on || !S.data.hidden.length ? 'list' : 'hidden'); toast(t(on ? 'isHidden' : 'isShown', { name }), on ? t('undo') : '', on && (async () => { await change({ do: 'hidden', id, on: false }, 'hide' + id); paint(); })); },
    async pin() {
      const id = S.view.id, was = S.data.pinned, name = drinkName(id, R.drink(S.data, id)), off = was?.id === id && (was.shots || 1) === S.shots, a = await change(off ? { do: 'unpin', at: was.at } : { do: 'pin', id, shots: S.shots }, 'pin' + id); paint(); if (!a?.ok) return;
      const old = !off && was && was.id !== id && R.drink(S.data, was.id); toast(old ? t('isPinnedFor', { name, old: drinkName(was.id, old) }) : t(off ? 'isUnpinned' : 'isPinned', { name }));
    },
    diary: () => go('diary'), range(e) { range = e.v; paint(); }, older() { upTo += 200; paint(); }, note: () => whichSheet(), made(e) { closeSheet(); adding = { id: e.v, at: Date.now() }; whenSheet(); }, moved(e) { adding.at = Math.min(Date.now(), moved(e.v, +e.by)); whenSheet(); const b = $(`[data-v="${e.v}"][data-by="${e.by}"]`, sheet); if (b && !b.disabled) b.focus({ preventScroll: true }); },
    async 'note-it'() { const { id } = adding, name = drinkName(id, R.drink(S.data, id)); let at = Math.floor(adding.at / 1000); while (book?.list.some((e) => e[0] === id && e[2] === at)) at--; closeSheet(); const a = await change({ do: 'log', id, at }, 'log' + id + at); paint(); if (a?.ok) toast(t('diary.isIn', { name })); },
    async unlog(e) { const entry = JSON.parse(e.e), name = entry[1], a = await change({ do: 'unlog', entry }, 'unlog' + e.e); paint(); if (a?.ok) toast(t('diary.isOut', { name }), t('undo'), async () => { await change({ do: 'back', entry }, 'back' + e.e); paint(); }); },
    edit: () => go('edit', S.view.id),
    name: () => write(t('write.name'), draft.d.name, R.MOST.name, '', (v) => set({ name: v })), garnish: () => write(t('write.garnish'), R.garnishText(draft.d.garnish), 110, t('write.garnishHint'), (v) => set({ garnish: R.garnishFrom(v) }), true),
    vessel: () => pick(t('chooseVessel'), 'ves', Object.keys(R.VES).map((id) => `<button data-act="setvessel" data-v="${id}" aria-pressed="${id === draft.d.vessel}">${drawing({ vessel: id, layers: [] }, 120, 78, 'v' + id)}<span>${esc(vesselName(id))}</span><em>${amount(R.VES[id].capacity)}</em></button>`), true), setvessel(e) { closeSheet(); set({ vessel: e.v }); },
    group: () => pick(t('chooseGroup'), 'two', [...R.GROUPS, 'custom'].map((g) => `<button data-act="setgroup" data-v="${g}" aria-pressed="${g === draft.d.group}">${esc(t('groups.' + g))}</button>`)), setgroup(e) { closeSheet(); set({ group: e.v }); },
    add: () => pick(t('chooseIngredient'), 'ing', [...Object.keys(R.ING).map((id) => `<button data-act="addlayer" data-v="${id}"><i class="sw" style="background:${CUPS.color(null, id)}"></i>${esc(ingName(null, id))}</button>`), `<button class="soft" data-act="newown">${ic('plus')}${esc(t('ownIngredient'))}</button>`], true),
    addlayer(e) { closeSheet(); const r = R.addLayer(draft.d, e.v); if (r.no) toast(wrong(r.no)); set(r.d); },
    newown() { own = { id: '', name: '', unit: 'ml', color: R.COLORS[0] }; closeSheet(); ownName(ownSheet); }, own(e) { const id = layer(e)[0]; own = { id, ...R.ingredient(draft.d, id) }; ownSheet(); }, ownname: () => ownName(ownSheet), ownunit(e) { own.unit = e.v; ownSheet(); }, owncolor(e) { own.color = e.v; ownSheet(); },
    owndone() { closeSheet(); const id = own.id || R.ownId(draft.d), d = { ...draft.d, custom_ings: { ...draft.d.custom_ings, [id]: { name: own.name, color: own.color, unit: own.unit } } }; if (own.id) return set(d); const r = R.addLayer(d, id); if (r.no) return toast(wrong(r.no)); set(r.d); },
    less: (e) => set(R.stepLayer(draft.d, +e.i, -1, S.data.unit)), more: (e) => set(R.stepLayer(draft.d, +e.i, 1, S.data.unit)),
    menu: (e) => rowMenu(e.list, +e.n), shift(e) { closeSheet(); moveRow(e.list, +e.n, +e.n + +e.by, 'menu'); }, remove(e) { closeSheet(); const l = shown(e.list); putRows(e.list, R.without(l, +e.n)); },
    step(e) { const i = +e.i, l = draft.d.steps; write(t('write.step', { n: (i < 0 ? l.length : i) + 1 }), l[i] || '', R.MOST.step, t('write.stepHint'), (v) => set({ steps: R.stepsWith(draft.d.steps, i, v) })); },
    save() { const { d, id, was } = draft; question(t(was ? 'ask.save' : 'ask.saveNew', { name: d.name.trim() }), '', t('save'), () => store(id, d, was)); }, copy() { const d = { ...draft.d, name: copyName() }; question(t('ask.copy', { name: d.name }), '', t('saveCopy'), () => store(R.newId(S.data, now()), d, null)); },
    delete() { const { id, was } = draft; question(t('ask.delete', { name: was.name }), t('ask.deleteMore'), t('delete'), async () => { const a = await change({ do: 'delete', id }, 'delete'); if (!a || !a.ok) return paint(); draft = null; go('list', null, true); toast(t('deleted', { name: was.name })); }, { red: true }); },
    written: () => written(), old: () => oldSheet(), lookold: () => lookOld(), async addold() { closeSheet(); const a = await change({ do: 'bring', old }, 'old'); paint(); if (a && a.ok) toast(t('old.done')); },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset); else if (e.target === sheet && !$('input,textarea', sheet)) closeSheet(); });
  document.addEventListener('input', (e) => { if (e.target.id === 'field') $('#left').textContent = t('write.left', { n: e.target.maxLength - e.target.value.length }); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) return drop(false); if (e.key === 'Escape' && !sheet.hidden) return closeSheet(); const g = e.target.closest?.('.grip'); if (g && !drag && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); return moveRow(g.dataset.list, +g.dataset.n, +g.dataset.n + (e.key === 'ArrowUp' ? -1 : 1)); } if (e.key === 'Enter' && !e.isComposing && e.target.id === 'field') { e.preventDefault(); written(); } });

  let size = [innerWidth, innerHeight]; const resized = () => { size = [innerWidth, innerHeight]; measure(); paint.html = ''; paint(); };
  addEventListener('resize', () => { drop(false); if ($('input,textarea', sheet) && innerWidth === size[0]) return; resized(); }); // the keyboard makes the window lower: nothing moves for that
  addEventListener('popstate', () => { if (S.data) { if (!sheet.hidden) closeSheet(); route(); } }); lightWanted.addEventListener('change', () => { look(); paint.html = ''; paint(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); }); addEventListener('focus', () => load()); setInterval(() => { if (!document.hidden) load(); }, 20000); // another page, a backup
  history.scrollRestoration = 'manual'; // the page knows itself where each list stood. The browser would move it once more after the first picture
  document.title = t('title'); root.lang = lang; look(); measure(); patience(); fromBefore(placeOf()); // the kept cups are fetched while the list is made
  // What is stored came along with the page: the first picture is the menu. Asked is all the same, once that stands
  let given = null; try { given = JSON.parse($('#known').textContent); } catch { /* it came without */ } if (given?.ok) { take(given); route(); } else if (given) S.trouble = given.reason;
  if (!paint.was) paint(); breathe().then(load).then(function first() { if (S.data) route(); else setTimeout(first, 300); });
})();
