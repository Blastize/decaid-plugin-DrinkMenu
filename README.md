# Drink Menu

A plugin for [decaid](https://github.com/decentespresso/decaid), the app for the Decent espresso machine. By Blastize.

**43 espresso drinks, each with its cup, its amounts and how it is made.** Star the ones you like, hide the ones you never make, build your own, and keep a diary of what you had.

![The menu: every drink in its glass](docs/menu.png)

## What it does

- **The menu.** Every drink stands in a glass, and the layers are as high as the amounts say. Look at all of them, or only hot, cold, with milk, without milk, your favorites, or your own.
- **One drink.** Its cup drawn large with the amount of each layer, the ratio and the method, in ml or oz, with one shot or two. When you open it, it fills layer by layer in the order of its steps; a tap ends that at once.
- **Your own drinks.** Begin with nothing or with a copy of one that is there. Choose the glass, add layers, and move them by dragging. The cup is drawn as you go. The 43 drinks themselves are never changed.
- **Pin to home.** One drink can be pinned. A skin that knows Drink Menu shows it on its home screen; [Lumen](https://github.com/Blastize/decaid-skin-Lumen) does.
- **A diary.** What you made today, this week, this month, this year and in all, for each drink and by day. You can add a drink by hand and take an entry out, with Undo.
- **Your old drinks.** It takes over what you built in the Drink Menu of the old DE1 app. See below.

![One drink: its cup, the amounts and the method](docs/drink.png)

*The diary and the favorites in these pictures are made up.*

## What it never does

- It starts nothing on the machine, and it asks nothing of it.
- It reads and changes no shot, no bean, no bag and no profile. An entry in the diary only names the shot it belongs to, when a skin sends that name along.
- It asks nothing of the internet. Fonts and icons are inside.
- It has two permissions: `api`, to show its page, and `pluginStorage`, to keep its own records.

## Install

You need **decaid 0.9.5 or newer**.

1. In decaid open the **Launcher**, then **Plugins**, then the cogwheel, then **Install plugin**.
2. Choose **GitHub Release**, type `Blastize/decaid-plugin-DrinkMenu`, leave the other field empty, and tap **Install**. Take the release and not "GitHub Branch": the branch holds the parts, not the finished plugin.
3. On the card of Drink Menu turn on **Auto-load on startup**, so that it is there after every start. If it does not run yet, tap the three dots on the card and then **Load**.

"Allow machine control" can stay off. Drink Menu does not need it.

**Open it** from your skin, if the skin shows plugins: in Lumen it is in the dock. In any browser at home the address is `http://<address of the tablet>:8080/api/v1/plugins/drink-menu/ui`.

**Is it gone after a restart?** Look at "Auto-load on startup" once more. On Linux we saw decaid forget it after another setting was changed.

## Update

decaid looks for new versions by itself when automatic update checks are on, or at once with **Check for updates** behind the same cogwheel. Your drinks, stars and diary stay.

## Remove

Tap the three dots on its card, then **Remove**. The plugin is gone; what you wrote down stays in decaid's own store and is there again if you install it once more. There is no button that deletes all of it at once. Your own drinks and single entries of the diary you can delete on the page before.

## What is kept, and who can see it

Everything is one record in decaid's store, under the name `drink-menu`: your stars, the drinks you hid, your own drinks, the pinned drink, ml or oz, and the diary. Apart from that record, the finished pictures of the cups are kept in the browser of the device that shows them, each with the amounts and ingredients it was drawn from, so that they need not be drawn at every opening. Clearing the data of that browser removes them, and they are drawn again.

Everybody in your home network can read that record, and can change it. There is no password; that is how decaid is built. So the diary holds no names of people, and the page says that others can read it. Do not make decaid reachable from the internet.

**How much fits:** 1 MiB. That is about 13,000 entries with a shot, almost twelve years at three drinks a day. From 90 percent on the diary says so. When it is full, a new entry is refused with the reason. Nothing old is thrown away; taking entries out makes room.

## Bring over drinks from the old DE1 app

This needs a PC with [Node](https://nodejs.org) and the files of this repository.

1. Copy the file `settings.tdb` from the folder `de1plus/plugins/DrinkMenu` of the tablet to the PC.
2. `node dev/convert.mjs settings.tdb ../old-drinks.json` turns it into a text. The old file is only read.
3. On the page: **Yours**, then **Bring over old drinks**. Paste the text.
4. Look at what would come, and add it. It replaces nothing, and doing it twice adds nothing twice.

## What was not tried

- It is new. It runs on one Android tablet, with one Decent machine beside it.
- On a phone, and with the tablet standing upright, it was tried in a browser on a PC only.
- decaid on an iPad, an iPhone, a Mac or Windows was not tried.
- It speaks English only.

## Something is wrong?

Open an issue here and say: the version of Drink Menu (its card shows it) and of decaid, the device, what you did, what you saw and what you expected. A picture helps. Look at it first: it may show your diary.

## License

Drink Menu is free software; its license is the file [LICENSE](LICENSE). The fonts and icons inside have licenses of their own, which the build puts beside it as `LICENCES.txt`. Drink Menu is made by Blastize, not by Decent. Want to change something, or show the drinks in your own skin? Read [DEVELOPING.md](DEVELOPING.md).
