# Changelog

## 0.4.0 (2027-01-01)

- The page opens with less waiting. What is stored comes along with it, so the first picture is the menu itself. The list stands before the cups are drawn, and those on the screen come first.
- A drawn cup is kept in the browser for the next opening. A changed drink, another look, another size and another version are drawn anew. Where a browser keeps nothing, every cup is drawn as before.
- "Loading" is said only when something takes longer than half a second, in the menu and in the diary.
- Measured on a PC slowed down five times, opened again (0.3.2, then 0.4.0): "Loading" 0.28 s, then none; the list after 0.57 and 0.46 s; the cups on the screen after 0.78 and 0.68 s; all 43 after 1.76 and 0.83 s. At the very first opening all cups still have to be drawn, about 3 s in both. The finished picture is the same.
- A license, one zip for a release, and a README for those who use it.

What is stored: nothing new in decaid. The document and all that is written to it are the same as in 0.3.2. New is a store of the browser, `drink-menu-cups`: at most about 400 small pictures, each under the amounts and ingredients it was drawn from. Those of another version are removed.

Safety: `ui` now reads the plugin's own document, as `state` does, and writes nothing. No request to the machine, shots, beans, profiles, the workflow or the internet. Permissions unchanged.

## 0.3.2 (2026-12-31)

- Repaired: a layer or a step led to the next row stays there, however long the finger rests. With the tablet lying in Lumen the second row stood where the list scrolls by itself, and the layer ran on to the end. Now the list goes on only within 20 px of its edge (60 before), less than half a row, in every layout. A long list still goes on at both ends.

Safety: nothing else is different. What is stored and written is the same as in 0.3.1: one document in its own storage. No request to the machine, shots, beans, profiles, the workflow or the internet. Permissions unchanged.

## 0.3.1 (2026-12-31)

- The final id: `drink-menu` instead of the test id `drink-menu-dev`. All addresses begin with `/api/v1/plugins/drink-menu/` now. Nothing else is different in behaviour.
- decaid sees another plugin than the test build. What was kept under `drink-menu-dev` stays there and does not come over. Later versions keep this id, and with it the records.
- Repaired: in the low layout (the tablet lying, in Lumen) every window with a text field stands 4 px higher. The buttons of "Bring over old drinks" ended 3 px below the middle of the screen, where the tablet's keyboard may begin. Lumen has shown plugin pages at their full size since 0.40, so they are larger there.
- For developers: two broken copies of the test in Lumen's frame broke nothing any more at that size. They do again. The test on the real decaid brings the rows to the middle before it drags one.

Safety: the stored document and all that is written are the same as in 0.3.0, now under the new id. One document in its own storage and nothing else. No request to the machine, shots, beans, profiles, the workflow or the internet. Permissions unchanged.

## 0.3.0 (2026-12-30)

- "Pin to home" on the page of a drink. One drink at a time; "Pinned" takes it off again. A skin reads it from `pinned`: name, small cup, layers in the order in which they are poured.
- A diary with a page of its own: counts for today, week, month, year and in all, for each drink, and a list by day. Take out with Undo, add by hand.
- Times with AM and PM or with 24 hours, as the device has it; where it does not say, AM and PM as in Lumen.
- `diary` gives a skin the three most likely drinks at this time of day, from the person's own entries only.
- `drinks`, `pinned` and `diary` give the small cup for a button (`CUPS.tiny`).

What is written: `change` has six new kinds (`pin`, `unpin`, `made`, `log`, `unlog`, `back`), all of them only in the same one document of the plugin's own storage. The document keeps its format 1 and gets two new fields, `pinned` and `diary`. Records of 0.1.0 and 0.2.0 open without loss, and 0.2.0 leaves the new fields alone.
The document may grow to 1 MiB, about 13,000 entries with a shot. After that a new entry is refused with a reason; nothing old is removed.

Safety: a shot is never read or changed, only its id is written down when a skin sends it. No names of people. No request to the machine, shots, beans, profiles, the workflow or the internet. Permissions unchanged.

## 0.2.0 (2026-12-30)

- New art: every cup is double walled glass, with crema, latte art, foam, cream, ice, steam and garnish. It works for any drink a person can build.
- The menu draws each cup once into a picture and keeps it, those on the screen first. Steam moves only at the large cup.
- A very small cup of about 40 px for a button (`CUPS.tiny`): flat colours, no thin lines. The page itself does not use it yet.
- Layers and steps are dragged: hold a row or take its grip. The cup follows at once. Letting go outside, a second finger, a turned tablet or a call puts the row back. The arrows are gone.
- Without dragging: arrow keys on the grip, or Move up, Move down and Remove behind the dots of a row.
- An opened drink fills layer by layer in 1.5 s, in the order of its steps. A tap ends it. Not with "reduce motion".
- Fixed: a tap made while another change was being saved was lost without a word, for example the second of two quick stars. It waits its turn now.
- `drinks` also gives the layers of each drink, and one drink by its id.

Safety: the stored document and all that is written are the same as in 0.1.0. One document in its own storage and nothing else. No request to the machine, shots, beans, profiles, the workflow or the internet.

## 0.1.0 (2026-12-30)

First version. Drink Menu of the old DE1 app (1.19.0) as a plugin for decaid with a page of its own.

- The 43 drinks, 19 ingredients and 8 vessels of today, with the same ratios, sizes and checks.
- Filters, favorites, hidden drinks, ml and oz, one shot or two, the large cup with labels, the method.
- The editor: layers, vessel, group, garnish, method, own ingredients with color and unit, save as a copy, delete after a question.
- Old drinks: a converter on the PC and a place to paste its text. It shows what comes, asks, and adds.
- `drinks`, an answer for a skin that wants to show the starred drinks.
- Two looks in one file: Lumen's glass (dark and light) and the old warm brown.

Safety: it writes one document in its own storage and nothing else. No request to the machine, shots, beans, profiles or the workflow, none to the internet.
A change based on an older state of a drink is refused. Records of a newer version are not touched.
