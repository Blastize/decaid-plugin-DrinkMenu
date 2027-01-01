# Developing Drink Menu

Plain JavaScript, HTML and CSS, no framework and nothing to install. [Node](https://nodejs.org) 22 or newer puts the parts together.

## Build

```
node dev/build.mjs            dist/drink-menu/: what decaid runs
node dev/pack.mjs             the same as one zip for a release: dist/drink-menu-<version>.zip
node dev/plugin-checks.mjs    the checks of the plugin, in a stand-in for decaid. One of them asks tclsh, which comes with Git for Windows
```

`plugin.js` in this folder is not finished: the build puts the rules, the drinks, the art and the page into it. So decaid cannot take the plugin from a branch, only from a release.

To try a build, open **Plugins** in decaid, then the cogwheel, **Install plugin**, **ZIP file**.

| File | What |
|---|---|
| `manifest.json`, `plugin.js` | the plugin: one stored document, and the answers to its page and to a skin |
| `rules.js` | what a drink is and what is right. The plugin and the page judge with the same file |
| `presets.js` | the 43 drinks, 19 ingredients and 8 glasses, taken from the Drink Menu 1.19.0 of the old DE1 app by a script |
| `cups.js` | the art: every cup is calculated from its recipe, as an SVG |
| `page/` | the page. Colors in `look.css`, words in `words.js`: another language is another list there |
| `dev/host.mjs` | the stand-in for decaid. It can serve the page as well |

## Rules

- **Two permissions, `api` and `pluginStorage`.** No request to the machine, shots, beans, profiles, the workflow or the internet. A check fails on any.
- **One document with a format number.** It is read before each change and written only by a change. A newer format is never touched. What is broken is repaired in memory only.
- **A change says what it was based on.** Another page may have been faster: then it is refused and nothing is overwritten. Each change can be sent twice without harm.
- **The page opens with what is stored.** `ui` puts the answer of `state` into the page, unless the storage needs longer than 0.3 s; then the page asks for it.
- **The cups are kept in the browser** (IndexedDB, `drink-menu-cups`), under the version, the look, the size and the recipe. It only saves time: the page has to work without it. New art needs a new version number, or the old pictures stay.
- **Text is only text.** Names can hold anything; they go through `esc()`.
- **LF line endings** in every file, and `plugin.js` in the package is plain ASCII.
- **The presets are never changed** by the plugin. A person changes a copy.

## A release

1. The version stands in `manifest.json` and in the first lines of `plugin.js`, and the first entry of `CHANGELOG.md` is about it. `dev/pack.mjs` makes no zip when they differ.
2. The tag is that version, `X.Y.Z` or `vX.Y.Z`; decaid refuses any other.
3. The release gets exactly one zip. The id stays `drink-menu`, or decaid sees another plugin and the records stay behind.
4. A new permission would stop the silent update until each person agrees.

## For a skin

All addresses begin with `/api/v1/plugins/drink-menu/`. Times are whole seconds since 1970. `cup` is always a small, flat SVG picture of 56 x 40; `?look=light` gives it for a light background.

**`GET drinks`** answers `{ ok, format, rev, unit, drinks: [{ id, name, starred, own, ml, amount, cup, layers: [{ name, amount, color }] }] }`. `layers` go from the bottom up. For most drinks that is also the order in which they are made, but not for Mocha, Mocha breve, Borgia and Dirty chai: their steps begin with the chocolate or the chai, and the espresso lies at the bottom. Hidden drinks are left out.
`?only=starred` gives the starred ones, `?id=latte` one drink by its id (a hidden one too, an empty list when it is gone).

**`GET pinned`** answers `{ ok, rev, pinned }`. `pinned` is null or `{ id, at, shots, name, cup, layers: [{ name, amount, colour }] }`. `shots` is 1 or 2; the amounts are those of that many shots. Here the layers stand in the order in which they are poured, also for the four drinks above.

**`GET diary`** answers `{ ok, rev, entries, from, drinks: [{ id, name, cup }] }`: up to three drinks that are the most likely at this time of day, taken only from your own diary (`from` is "diary"): what was made within two hours of this time in the last 90 days, then what was made most often. With fewer than five entries it is the starred ones (`from` is "starred").
`?list=1` answers `{ ok, rev, entries, list }` instead, every entry as `[drink, name then, when, shot, pin]`. The end is left out where there is none.

**`POST change`** takes one of these. Sent twice, each does the same as sent once.

| Body | What it does |
|---|---|
| `{ do: "pin", id }` | Pins it, in place of another. `shots: 2` pins the double recipe. |
| `{ do: "unpin", at }` | Takes it off. An `at` that is no longer the pinned one takes nothing off. |
| `{ do: "made", id, at }` | One entry in the diary, and off the home screen. `at` is the one of the pin, so a double tap counts once. With `shot`, the entry belongs to that shot. |
| `{ do: "log", id, shot }` | One entry for this shot. Another drink for the same shot takes its place. Without a shot: `at`, when it was made. |
| `{ do: "unlog", entry }`, `{ do: "back", entry }` | Takes an entry of `list` out, puts it back. |

The answer is the new state, or `{ ok: false, reason }`: `unknown` (not understood), `gone` (no such drink), `diaryFull`.

## Its records

`GET /api/v1/store/drink-menu/document` of decaid shows the stored document, and `DELETE` on the same address removes it for good, diary and all. Read it and keep a copy first.

## Licenses

The license of Drink Menu is the file `LICENSE` and is named nowhere else. Fonts: Figtree and Red Hat Mono (SIL Open Font License). Icons: Phosphor (MIT). Their texts are in `page/fonts/`.
