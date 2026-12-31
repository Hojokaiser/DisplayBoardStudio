# Plan: Display Board Studio in separate parts

Goal: a bug in Export is fixed in Export, tested there, and released as a new Export. Nothing else changes.

## Where it stands (24 December 2026)

Built: way B from the table below. The app has 12 parts, listed in `ui/parts.txt`, each with its own version. `./part.py release video "Fixed the sound"` tests, signs and packs one part. People install it under **Boards > Updates**, from the update address or from a file, and can pass it on to their screens. A wrong signature or an older version is refused, and a part that does not start is taken back by itself.

Still open:

- An update address. Put it in `ui/updates.txt` (ending in `/`) and build the app once; until then updates come as files.
- `ui/designer.js` is still one large part: board editor, page builder, look, brand and PINs. Taking it apart is step 5.
- Elements (menu, clock, QR code and so on) are still together in `slides.js` and `page.js`: step 4.
- Changes to the core (Rust, Java, `host.js`) always need a new app.
- Read the rules of the Microsoft Store, Google Play and Flathub before the update address is used in versions for those stores.

The rest of this page is the plan as it was written.

## Components (31 December 2026)

Besides the parts, the app can get **components**: bigger pieces made by another of these apps, downloaded only by those who want them. The first is BSFX (`src/bsfx.rs`): Luma & Sonus Studio's effects library, the same archive that Luma & Sonus Studio and LumaWorship offer. Its entry (address, SHA-256, size) is in `src/components.json`, taken from `VideoBlockSplicer/components/components.json`; nothing of it is copied into this project or its packages. A new version of the library needs no new app, unless its calls change (BSFX_ABI).

## What it looks like today

The app is already several files, but it is released as one block with one version number.

- `ui/designer.js` is the problem: 927 lines with the flow, the side panel, the page builder, animations, Look, brand, PINs, saving and export in one file.
- The files share everything with each other. Nothing says which file may use what, so a change in one can break another.
- The PC core is written in Rust and the Android core in Java. They do the same job twice and are kept equal by `android/test.py`.

## The parts

| Part | What is in it | Comes from |
|---|---|---|
| **Core** | Files, safe saving, the local service, Wi-Fi link to screens, PIN keys, loading and checking parts | `src/`, `android/java/` |
| **Board format** | What a board file looks like, its number, changing old boards to new | spread over several files today |
| **Drawing** | Themes, fitting text, screen shapes | `slides.js`, `slides.css` |
| **Player** | Order, looping, timing, notices | `player.js` |
| **Flow editor** | Cards, lines, side panel | `designer.js` |
| **Page builder** | Grid, dragging, animations | `designer.js`, `page.js` |
| **Screens** | List, status, sending, turning, notices | `screens.js` |
| **Export and import** | Board files | `designer.js`, `host.js` |
| **Phone version** | Web file and QR card | `share.js`, `web.js` |
| **Live data** | Google Sheet, CSV, JSON | `data.js` |
| **Look and brand** | Colours, logo, currency | `designer.js` |
| **Roles** | PIN pages, what staff may do | `lock.js`, `designer.js` |
| **Viewer** | The page on the TV | `viewer.js` |

**Elements**, one small file each: menu, picture or video, numbers, workload, server check, text, clock, countdown, news line, QR code, box. Each says how it is drawn, what its side panel asks, what it looks like on a phone, and how it starts when it is new. A new element is then a new file, with no change anywhere else.

## Rules that keep it easy to maintain

1. Each part has its own folder with its code, its tests, a version number and a short list of changes.
2. A part says which parts it needs, and from which version, for example: Export 1.4 needs Core 2 and Board format 3.
3. A part may only use what another part offers openly. An automatic check refuses anything else.
4. A part that fails is switched off with a message. The rest keeps working, and a TV keeps playing.
5. An element the TV does not know yet is skipped, with a note in the Screens list. It never stops the board.

```
parts/
  export/      part.json  export.js  export.test.js  CHANGES.md
  player/      ...
  elements/
    menu/      part.json  menu.js  menu.css  menu.test.js
```

## How an update reaches people

This is the real decision. The parts are the same in all three.

| | A. Whole app, made from parts | B. The app fetches single parts | C. Both |
|---|---|---|---|
| What people download | The whole app, 0.3 to 2 MB today | Only the changed part, a few KB | Parts where allowed, else the whole app |
| Work for you | Release files as now | Run an update address and guard a signing key | Most |
| Without internet | Works | Needs another way in | Works |
| Stores | Fits all of them | May break store rules on code that is loaded later | Switched off in store versions |
| Risk | Low | Whoever gets the signing key can change every user's app | As B, for part of the users |

**Recommendation: start with A, built so that B can be switched on later.**
The whole app is so small that fetching one part saves almost nothing. What you want, fixing only Export without touching or retesting the rest, comes from the parts and their tests, not from the download. The update text would simply say "Export 1.4.1: fixed ...".

If B comes later, it needs all of this:

- Every part is signed, and the app refuses a part with a missing or wrong signature, or an older version than it has.
- The signing key stays offline with you. It is never on the update server.
- The previous version of a part is kept. If the new one fails to start, the app goes back by itself.
- Only screens and logic can be updated this way. A change in Core always needs a new app.
- Companies can switch it off.
- The rules of the Microsoft Store, Google Play and Flathub are read before it is switched on there.

## Steps

Each step ends with a working app and all checks passing. Nothing changes on the screen for users.

1. **Safety net.** Automatic tests of what users do: make, edit, play, send, export, phone version. Today much of this is only checked by hand.
2. **Folders and rules.** `parts/` with `part.json`, the build that puts them together, and the check of who uses what. The files move as they are.
3. **Export first.** The smallest part with its own tests and version, as the example for the rest.
4. **Elements.** One file each.
5. **Take `designer.js` apart:** Look and brand, Roles, Page builder, Flow editor.
6. **Core.** Clear sections in Rust and Java, and one written description of what the core offers, tested on both.
7. **About page.** Shows the version of every part, so someone who reports a bug can tell you which one they have.
8. **Decide on B.**

Put the project in git before step 1. It has no history now, so a wrong step could not be undone.

## Decisions for you

1. Update way A, B or C. Recommended: A now.
2. Test on a real phone, TV and Windows PC before or after this work. Recommended: before, so that known faults are not carried into the new parts.
