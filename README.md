# Display Board Studio

Illuminate your displays with menus, adverts and live data. One app for Windows, Linux and Android: make a board, edit a board, or be the screen.

**[See the web page and download it](https://hojokaiser.github.io/DisplayBoardStudio/)**

![A burger advert made with Display Board Studio](docs/pic/burger.webp)

Free and open source for everyone, also for paid work. There is no paid version. You may use, change, compile and share it under the [GPL-3](LICENSE); whoever passes it on must give the source code too. The small credit "Made with free open source app: Display Board Studio" always stays on (see [NOTICE](NOTICE)).

## Compile it yourself

You need no key, account or permission.

- **Linux:** install [Rust](https://rustup.rs) and a C compiler, then run `cargo build --release`. The app is `target/release/display-board-studio`.
- **Windows:** the same command should work with Rust and the Visual Studio build tools, but has not been tried there. The published files are cross-compiled on Linux.
- **Android:** put `android.jar` and a `build-tools` folder from the Android SDK in one folder and run `DBS_ANDROID=that/folder android/build.sh`. It uses the Freedesktop SDK Flatpak with its OpenJDK 17 extension. Android wants every app signed, so the script makes a signing key of your own the first time. Your version then can't update the published app; uninstall that one first.

`build.sh` and `package.sh` make all published packages in one go. They expect the maker's folders with tools; `packaging/where.sh` says which.

Tests: `node tests/data.test.js`, `node tests/flow.test.js` and the other files in `tests/`, and `python3 tests/qr.test.py`.

`android/` holds the Android app: plain Java that does what `src/` does on a PC, and a WebView that shows the same `ui/`. `python3 android/test.py` tests it against the PC program.
`keys/` is made on the PC that compiles and never belongs in Git: Android only installs updates signed with the same key.

Still to do: Raspberry Pi build (needs Rust's ARM library), a test on a real Windows PC, phone and TV.

## The sealed credit

`ui/credit.js` holds the "Made with" line, the icon, the page behind the QR code and the coffee link. Its first line is a seal (RSA-4096 with SHA-512) that only the maker's private key can make; `ui/credit.key` is the public half. The app checks it when it starts, on the PC and on Android, and a copy whose file was changed says so instead of starting. The file comes with the source, so compiling needs no key: leave `ui/credit.js` as it is. `./seal.py check` tells whether a copy is the maker's own.

## Ready-made boards, columns and automatic order
- **Templates** (`ui/templates.js`): 22 boards with their own CC0 drawings. Add one to the list in `TEMPLATES`; `tests/templates.test.js` checks it.
- **Workspace** (`ui/studio.js`): tabs, toolbox, outline, rulers, zoom, status line, right-click menu, lining up (`alignTo`) and the list of things to check (`toCheck`). Used by the page builder and the large view; phones get a simpler layout from the same code.
- **Toolbox** (`TOOLS` and `side` in `ui/studio.js`, `toolGroups` in `ui/designer.js`): works like the one in Visual Studio. A new group needs one line in `TOOLS` and its block in `BLOCKS`. Own blocks are in `state.mine`, choices in `state.tools`. Interactive menus for phones are an idea for later: blocks that can be pressed would be such a group, drawn by `ui/web.js`.
- **Windows installer** (`src/install.rs`): the program itself under a name with "setup". `/S` installs without questions. `tests/windows-setup.sh` tries it with Wine.
- **Microsoft Store** (`packaging/store`): `msix.py` makes the package on Linux. It is a draft until `identity.json` has the three values from Partner Center (Product identity). The Store signs it.
- **PortableApps.com** (`src/portable.rs`, `packaging/portableapps.py`): a small starter passes the folder `Data` on in `DISPLAY_BOARD_STUDIO_DATA`. `packaging/paf.py` packs the folder with PortableApps.com's own standard installer, unchanged: no extra pages, no own code. It uses the unpacked Installer and NSIS in LumaCast's build folder (`packaging/where.sh`). `tests/portableapps.sh` installs, runs and updates it with Wine as the menu does.
- **Large view** (`ui/order.js`): double-click a card. Menus keep the column of a row in `row.col` ('a', 'b', 'c') and their number in `card.columns`; without it, columns are automatic. Tall screens and linked lists always use automatic columns.
- **Auto order** on pages (`page.auto`): each element has a `zone` (top, a, b, foot, back) and gets a normal x/y/w/h from it, so screens need nothing new.

## Editing on the page
- **Typing** (`ui/inline.js`): `mark(node, object, key)` in `slides.js` remembers where words come from; pressing them twice opens a field over them. The bar sets type (`is`, `size`), colour, tags and link. `WHAT` lists the types, `BLOCKS` the blocks behind +.
- **One live value**: `o.data = {url, path, before, after, digits, every, key, last}` on a text block or a list row. `valuesIn` and `valueAt` in `data.js` read JSON, CSV and Google Sheets. The last value is also stored as normal text, so older screens show it. Exchange rates: frankfurter.dev (European Central Bank).
- **Till prices** (`ui/till.js`, `src/till.rs`, Android `Till.java`): reads prices from a CSV file, a link, Loyverse or Zoho Inventory/Books; it never writes to the till. Keys are kept in the file `till` of the data folder, never in a board or on the page. A menu line follows an item through `tillId`; each category has a rule (ask, by itself, at a time, never), and a price of 0 or a jump of more than half always asks. Changed boards go to the screens that had the newest one. Tests: `tests/till.test.js`, `tests/till.py <program>` and `tests/till.window.js` with a pretend till.
- **Photo effects** (`effects/*.bsfx`, `ui/effects.js`, part `effects`): effects in the open BSFX format 0.1. `node effects/pack.js` checks them against its rules and writes `ui/looks.js`. They run on the graphics card (WebGPU); the six that come with the app also run on the processor (`CPU` in `effects.js`), which gives the same picture. A new effect: put its folder in `effects/`, run `pack.js`, then `./part.py release effects "…"`. The finished photo is an ordinary picture, so screens need nothing; `photo.fx` keeps the original and the settings. `node tests/effects.window.js [engine | app]`.
- **BSFX component** (`src/bsfx.rs`, `src/components.json`): more effects (sepia, posterize, levels, exposure, pixelize, threshold, lift/gamma/gain) from Luma & Sonus Studio's BSFX library, which is not built in. Effects > Get them downloads it once (or From a file: the same archive), checks its SHA-256 and unpacks it into `components/bsfx/<version>` of the data folder; the program then loads `libbsfx` at run time (`dlopen`) and runs those effects for the page (`api/bsfx/run`). Without it nothing changes. Linux x86-64 only for now: the Windows program is 32-bit and the library has no Windows build. `src/components.json` comes from `VideoBlockSplicer/components/components.json` (`packaging/components.py`, run by `build.sh`): re-run it after `bsfx/pack.sh`. Tests: `python3 tests/bsfx.py <program>`, `node tests/bsfx.window.js <program>`.
- **Editor checks**: `node tests/editor.js [part of a name, or 1/3 for a third of them]`. **TV checks**: `node tests/player.js`. **What the program sends and keeps**: `python3 tests/page.py <program>`.
- **Small and quick**: `packaging/shorten.js` makes shorter copies of the scripts, `build.rs` packs the page's files, and the page gets one script (`src/page.rs`). In the flow only cards whose look changed are drawn again (`looks` in `ui/designer.js`), and `fitWords` in `ui/slides.js` remembers sizes that fitted. The Windows program is 32-bit and runs on both kinds of Windows (`packaging/windows.sh`).
- **Steady**: `tests/steady.py <program>` (memory, threads, open files, and ending after its window) and `tests/steady.js` (memory of the pages).
- **Change many** (`ui/many.js`): prices and times by tag. Tags come from the heading above a row, plus `o.tags`. `kindOf`, `shiftPrice` and `shiftTime` are in `data.js`, tested by `tests/values.test.js`.

## PowerPoint and Morph

Boards > "Open a file or PowerPoint" opens a `.pptx`, `.ppsx` or `.pptm`. Each slide becomes a page card: words, pictures, shapes, tables, charts and movements stay editable, and the slides play in their order without clicks. A window says what could not come along. Code: `ui/pptx.js`; tests: `node tests/pptx.window.js [folder]` with a file made by `tests/slides.js`.

"Morph" (a page card > How it comes) moves what is on both pages from its old place, size and angle to the new one: `ui/morph.js`. It needs no graphics card and is also in the exported video. `effects/morph.bsfx` does the same between any two pictures as a BSFX 0.2 transition, for programs that play those; the app itself doesn't need it. Test: `CARD=1 node tests/morph.window.js [folder]`.

## Screens, notices, roles
- **Screens** (button "Send to screen"): every connected screen with its state, sending to one or all, adding one by IP address (port 47811).
- **Internet updates**: Screens > More. The screen reads a `.displayboard` file at a link once a minute and plays it when it changes (every 15 minutes if the site sends neither ETag nor Last-Modified).
- **Notices**: a strip or a red full-screen emergency, now or at a set time. The screen keeps planned ones itself.
- **Phone notifications** (Android app, off until someone turns them on): `WatchService` asks the screens each minute while on their network. Normal notifications (channel `trouble`) with the phone's own sound profile and a number on the icon; each phone chooses its kinds per screen (`o`, `p`, `t`, `v`).
- **Roles**: manager and staff PINs, kept as salted PBKDF2 hashes in `shows.json` of each device. They lock the pages, they do not encrypt files. Forgotten manager PIN: close the app and remove `"pins"` from `shows.json`.
- Tests: `node tests/flow.test.js`, `node tests/data.test.js`, `python3 android/test.py` (the PC program against the Android service; port 47811 must be free).

## Screens of any shape
Every screen reports its size. A board fills each screen in that screen's own shape; pages someone built are rearranged (`otherShape` in `ui/page.js`), unless "Rearrange this board" is off under Look. A TV mostly can't tell that it hangs on its side: set it under Screens > More, or on the screen itself (kept in the file `turn`).

## Phone version
Screens > Phone version makes one web file (`ui/share.js`, `ui/web.js`, `ui/web.css`) to upload to a website, and a card with its QR code. Links, server addresses and PINs are left out of it.

## Photos
`ui/photo.js` turns what people add into JPG or PNG, at most 3840 dots long, without the place where it was taken: everything the browser reads, SVG, TIFF, Photoshop (8 bit) and camera files (the JPEG inside them). HEIC is recognised but not opened. `ui/cutout.js` removes backgrounds.

## Choices
`ui/choice.js` (the card and its form) and the first part of `ui/player.js` (what plays). A choice is a card of type `choice` with up to six `paths` (`{name, when, to}`) and `other` for when none fits. It works like CASE WHEN: the first path that fits plays, then the card after the choice (`next`). A path's last card may be linked to its own first card (repeats while it fits), to another path or to card 1. When a path's time is over, the board chooses again at once. A choice never plays or draws: `flowOrder` leaves it out, exports use `flowFlat`, and the phone page only gets the times (`pathRules`), never names. Countdowns with `follow` count to the end of their own times, their card's or their path's (`endsOf`).

## Watching quietly
`ui/watch.js`, `watchText` in `ui/slides.js`. `show.watch` lists servers and numbers that the screens check without drawing anything. Trouble goes to staff phones in the screen's report; numbers carry `\tv` at the end of their line. A card or dish with `unless: <id>` stays off the board while that lasts. Customers must never see a problem: only a Choice path with `when: {bad: id}` shows it, meant for IT teams, with a warning in the form.

## Schedule
`ui/schedule.js`. A board has times of day (`show.parts`, by default breakfast, lunch and dinner). A card keeps a copy of its times in `when`, so screens need nothing else. `when.dates` (`{from, to, yearly}`) limits it to days of the year.

## Videos
`ui/video.js` draws every frame itself: each moving thing becomes one picture, which is moved as the page's own animations say, and WebCodecs makes H.264 of it. `ui/mp4.js` writes the file and shares cards out over short videos. Sound needs an AAC encoder in the browser; Chrome on Linux has none, so videos made there are silent.

## Free pictures and music
`ui/free.js` asks Openverse, then Wikimedia Commons, for CC0 works only. Openverse allows 10 searches a day per connection without an account; searches are kept for a week.

## Updating single parts
Every copy looks once a day at the address in `ui/updates.txt` (`docs/parts` on the web page): `list.txt` names newer parts, till systems and a newer whole app. The designer then shows one small line; a playing board never does.

**Till systems** are one JSON file each: `ui/till-*.json` come with the app, later ones are signed with `./part.py till <file>` and added by people under Till > Look for more till systems. The file says where to ask, which fields to type and where id, name, price and category are in the answer (`tillItems` in `ui/till.js`).

See the top of `part.py` and `src/parts.rs`. `keys/parts.pem` signs them: keep it private and backed up.

## Licences
Only open source, royalty-free things go in. `packaging/licenses.py` runs with every build: it writes `ui/licenses.txt` and stops if a library has a licence that is not on its list. Free pictures and music are checked one by one (CC0 only), and `src` in each picture or song says where it came from.

## Properties, timeline and screens
- `ui/props.js`: the properties panel (element type, font, size, B/I/U, times) and the timeline under a page. An element's `wait` and `till` are seconds on its card; `when` ({from, to, days}) is the time of day, also on single list rows. `dueKey` in `data.js` tells the player when something comes or goes.
- Fonts: Inter, Open Sans, Source Serif, Caladea and Source Code Pro are in the app (`FONTS` in `slides.js`, texts of their licences in `ui/LICENSE-*`), so a board looks the same on every screen.
- `ui/manage.js`: the page for all screens. A known screen keeps `board` (what was sent from here), `print` (which version) and `alerts` (o: offline, p: not playing, t: trouble with a server or link).

## Displays and social media export
- **Billboards** (`ui/billboard.js`): `bill` = {w, h} on a board gives it that size in dots; `baseOf` in `player.js` gives the dots it is drawn with. A screen that feeds a billboard keeps its size in the file `turn`. `SCREENS` holds sizes from JCDecaux South Africa's published specifications (jcdecauxafrica.com/media-specifications-0), read on 2026-12-25; check them again now and then. The app holds no laws: every user is responsible for those of their own country.
- **Displays** (`ui/manage.js`): a table with device name, resolution, IP address, slide number and status. The screen's page reports at every new slide; the third line of a report is card, size, turn and place (`3/6`), separated by tabs. Older screens leave the place out.
- **Social media export** (`ui/campaign.js`): slides as pictures (`video.picture`) or videos, once for every size that the chosen formats need, a message, a link, a code and days. They are kept as `campaigns` in `shows.json`. The person always posts it; the app never posts or sends by itself. WhatsApp gets *bold* marks, other apps plain text.
- **Social media formats** (`ui/formats.js`, a part of its own): app, name, size and longest video. When an app changes its sizes, edit `docs/formats.json`, raise its `on` date and push: every copy of the app fetches it from the web page, at most once a day, when Social media export is opened. Copy the change to `FORMATS` too (a test compares them). `formats` in `shows.json` keeps what the person deleted (`gone`), added (`own`) and the fetched list (`web`).
- **Reminders**: on a PC a bar and a notification while the app is open. On Android the page writes the file `remind` (time, id, name) and `Remind.java` sets an alarm, so it also works when the app is closed.
- **Steps** (`ui/steps.js`, `stepFrames` in `ui/page.js`): keyframes. `e.steps` is a list of `{secs, dx, dy, turn, size, see}`, `e.begin` how it starts, `e.again` what follows. They become one `@keyframes` rule in a box of their own, so they mix with coming in, moving by itself and leaving, and videos need nothing extra.
- **QR code and page** (`PAGE` in `ui/slides.js`): the QR code beside the line leads to `THANKS`, a small page to say thank you (`docs/thanks/`). Boards of version 2026.12.26.14.01 and older lead to `PAGE` itself. Never change these addresses: boards, videos and pictures out there keep pointing to them.
- **Made with** (`MADE` in `ui/slides.js`): the line the licence asks to keep: white letters with a black edge, above everything. `drawSlide` puts it on every card, so previews and the editor have it too; `player.js` keeps one on the screen all the time, also over notices; `madeWith` draws it on pictures and videos; `web.js` puts it under the phone pages.
- **Source code**: `./package.sh` also makes a source package. It names its files one by one; `keys/` never goes in.

## The web page

`docs/` is the app's page for GitHub Pages (branch `main`, folder `/docs`), at https://hojokaiser.github.io/DisplayBoardStudio/. `package.sh` writes the current version into its download links, so each version needs a GitHub release named `v` + version with all files from the package folders. Its pictures are real ones from the app.
