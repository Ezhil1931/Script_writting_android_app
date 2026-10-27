# Session history — Key Scripts (Android, Expo SDK 57)

Notes to continue the build tomorrow.

## Projects
- **Android app (this folder):** Expo / React Native, Expo Router (`src/app`), SQLite, PDF/.fdx/.keyscript import and export, Courier Prime font.
- **PC version:** `D:\app` — Electron + TypeScript, "Key Scripts". Same feature set plus many script formats.
  - Format definitions: `D:\app\src\model\scriptFormats.ts` (also `format.ts`, `pdfLayout.ts`, `types.ts`, `screenplay.ts`, `ScriptFormatPicker.tsx`).
  - PC formats include: Screenplay, Two-Column Audio-Visual (video | audio, `twoColumn: true`), Multi-Cam sitcom, Stage Play, Audio/Podcast, and others.
  - Android only has one format (film screenplay): elements in `src/models/screenplay.js`, layout in `src/format/screenplayFormats.js`.
- `git pull` failed: remote `https://github.com/Ezhil1931/Script_writting_android_app.git` returned "repository not found" (check the remote URL / access). Work was done on local code.

## Done today (kept)
1. **Splash screen app name** now uses Courier Prime Bold, hidden until the font loads (`src/app/_layout.js`).
2. **Film script parenthetical brackets** were sitting too low; the row is now top-aligned instead of centred (`src/app/editor/[id].js`, `parentheticalRow`).

## Two-column experiment (REMOVED at end of session)
- Built a separate two-column editor (VIDEO | AUDIO rows, scene heading rows, + Row / + Scene bar, autosave) with its own SQLite table `twocol_scripts`, a format picker on New Script, and a route `/twocol/[id]`.
- Fixed a "Text strings must be rendered within a <Text>" error caused by a stray space next to a JSX comment.
- All of it (src/twocol, src/app/twocol and the hooks in `new-script.js` and `index.js`) was deleted so it can be built properly tomorrow. Any test scripts created with it may still have a leftover `twocol_scripts` table on the device (harmless).

## Plan agreed for tomorrow
Build all formats properly, not as a side experiment:
1. **Data model:** add a `format` column to `scripts` (DB migration, bump `DATABASE_VERSION` in `src/db/database.js`), so trash, scene trash, export, import and breakdown work for every format. Store two-column rows in the normal content blocks (element types `video` / `audio`; `parseBlocks` in `src/models/screenplay.js` currently coerces unknown types to Action, so it must learn the new types).
2. **Port formats from the PC `scriptFormats.ts`:** elements, smart "next element", capitalisation rules, PDF layout, title page text. Do two-column first, test on a phone, then add the other formats one at a time.
3. **New Script screen:** format picker listing every format (Film first, then others).
4. **Mobile-friendly UI** (do not just shrink the PC layout):
   - Two-column: Video and Audio side by side in portrait with compact font, a column-width toggle, tap a column for full-screen typing, full width in landscape.
   - Other formats: single column with phone-sized indents; the element toolbar shows only that format's elements and scrolls sideways above the keyboard.
   - Scene details: a bottom sheet showing only the fields that apply to the format (PC `panel` spec per format: location, props, characters).
   - Enter moves to the next logical element; autosave.
5. **Import / export parity with PC:** `.fdx`, `.keyscript` and PDF must record the format and round-trip between PC and mobile for every format, including two-column row mapping.
6. **Character rename** in the film script on mobile, extended to every format with characters/speakers: updates all dialogue blocks, the character list and exports.
7. **Scene details page** per format with the right script elements, properly aligned, exporting without issues.

## Reminders
- Read `AGENTS.md`: use `npx expo install` for packages, run `npx expo lint` and `npx tsc --noEmit` before calling a task done.
- `node_modules` was not installed in this folder when checked; run `npm install` before running the app.

---

## Update: all PC formats are now built on Android (not yet tested on a device)

Formats: `film`, `tv_multicam`, `av` (two-column Video | Audio), `stage`, `audio`.

- **Format definitions:** `src/format/scriptFormats.js` (ported from the PC `scriptFormats.ts`), `src/format/pdfLayout.js` (PC pagination engine), `src/format/formatStats.js` (running time, cast stats, cues), `src/format/formatTheme.js` (home-screen colours from existing theme tokens).
- **Data:** DB version 7 adds `scripts.format` (default `film`). `createScript` takes `format`; scripts carry `script.format`.
- **Exports** (PDF, FDX, Fountain, TXT, HTML, DOCX, `.keyscript`) are the PC exporters ported to JS, all format-aware. `.keyscript` is version 2 with `scriptFormat`; `.fdx` carries `KeyScriptsFormat` / `KeyScriptsType`. Importers read both, so files round-trip with the PC app. Version 1 files import as film. `PROJECT_FORMAT.md` is updated.
- **UI:** New Script has a format picker; home cards show a format badge and per-format colour; the editor toolbar, Enter flow, typography and capitalisation follow the format; two-column scripts show Video and Audio side by side with a fixed header; Characters (Speakers for audio) and a Script Details card (running time, cast stats, cues) appear where the PC panel offers them.
- **Still film-only (same as the PC app):** Scene Breakdown, Characters, Locations and Props pages. Scene-only editor mode is film-only.
- **Checked:** `npx expo lint` and `npx tsc --noEmit` pass; a Node test round-trips every format through FDX and `.keyscript` and paginates a long script per format.
- **Still to check on a phone:** the two-column editor layout and keyboard behaviour, PDF output for each format, the New Script picker, and the home badges in light/dark.
