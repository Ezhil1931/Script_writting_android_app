# Key Scripts Project File Format (`.keyscript`)

A `.keyscript` file is a single, self-contained XML document that stores a whole
writing project: the screenplay, its characters, locations, props and the
per-scene breakdown (location, props, notes).

It is meant **only** to round-trip between copies of Key Scripts. It is not a
screenplay interchange format — use `.fdx` for Final Draft compatibility or
`.fountain` for plain text. Key Scripts never reads or writes FDX differently
because of this format.

The extension is `.keyscript` and the MIME type is `application/xml`.

---

## 1. Top-level structure

```xml
<?xml version="1.0" encoding="UTF-8"?>
<KeyScriptProject version="2" scriptFormat="film" generator="Key Scripts">
  <Script>...</Script>
  <Characters>...</Characters>
  <Locations>...</Locations>
  <Props>...</Props>
  <SceneMetadata>...</SceneMetadata>
</KeyScriptProject>
```

| Element / attribute | Required | Notes |
| --- | --- | --- |
| `KeyScriptProject` | yes | Root element. |
| `@version` | yes | Integer format version. Current value: `2`. |
| `@scriptFormat` | no | Writing format of the script: `film`, `tv_multicam`, `av`, `stage` or `audio`. Missing or unknown means `film` (every version `1` file is a film script). |
| `@generator` | no | Free text, informational only. |

All text is UTF-8. XML special characters in attributes and text must be escaped
(`&`, `<`, `>`, `"`, `'`).

Within **attribute values**, multi-line text (scene notes, location/prop notes,
etc.) is written with newlines/tabs encoded as character references (`&#10;`,
`&#13;`, `&#9;`). XML attribute-value normalization turns literal CR/LF/TAB into
spaces, so written literally the line breaks would be lost on read; the
character-reference form is preserved. Readers therefore need no special
handling — `getAttribute` returns the real newlines.

---

## 2. `<Script>` — title page + screenplay blocks

```xml
<Script>
  <Title>My Screenplay</Title>
  <Author>Jane Doe</Author>
  <Description>A short logline.</Description>
  <Blocks>
    <Block id="blk_abc_123" type="scene_heading">INT. KITCHEN - DAY</Block>
    <Block id="blk_abc_124" type="action">She pours a coffee.</Block>
    <Block id="blk_abc_125" type="character">JANE</Block>
    <Block id="blk_abc_126" type="parenthetical">whispering</Block>
    <Block id="blk_abc_127" type="dialogue">We need to talk.</Block>
    <Block id="blk_abc_128" type="transition">CUT TO:</Block>
    <Block id="blk_abc_129" type="shot">CLOSE ON THE DOOR</Block>
  </Blocks>
</Script>
```

- `Title`, `Author`, `Description`: optional free text (may be empty).
- `Block` order is the screenplay order.
- `Block` text is the element's **stored** text. Capitalization rules already
  applied by the app:
  - `scene_heading`, `character`, `transition`, `shot` are stored UPPERCASE in a
    film script; the other formats uppercase the elements their profile lists.
  - `parenthetical` is stored **without** the surrounding brackets, lowercased.
  - `action` and `dialogue` are stored as typed.
- `@id` is the block id. **Scene metadata references these ids**, so an importer
  must preserve them, or rewrite the `SceneMetadata` references to match.
- `@type` is one of: `scene_heading`, `action`, `character`, `parenthetical`,
  `dialogue`, `transition`, `shot`, `act_heading`, `stage_direction`, `video`,
  `audio`, `episode_heading`, `timecode`, `sfx`, `music`, `note`. Each format
  only offers some of them (film: the first seven; `tv_multicam`: act heading,
  scene heading, action, character, dialogue, parenthetical, transition; `av`:
  scene heading, video, audio, note, transition; `stage`: act heading, scene
  heading, stage direction, character, dialogue, parenthetical, transition;
  `audio`: episode heading, timecode, character, dialogue, sfx, music, note).
  A type the script's format does not offer is read as that format's plain-text
  element (`action`, `stage_direction`, `video` or `note`). In a two-column
  `av` script a `video` block followed by an `audio` block forms one row.
- `@name` (optional) is a block label used by the editor (e.g. a scene tag).

---

## 3. `<Characters>` — character profiles

```xml
<Characters>
  <Character id="..." name="JANE" gender="Female" age="34" role="Protagonist"
             details="Sharp, guarded." relationship="Sister of Mark" />
</Characters>
```

Every field is an attribute. `name` is required; the rest default to empty.
These are editor-side profiles and are independent of the character cues in
`<Script>`.

---

## 4. `<Locations>` — locations

```xml
<Locations>
  <Location id="..." name="KITCHEN" note="Tight, warm." intExt="INT" dayNight="DAY" />
</Locations>
```

| Attribute | Meaning |
| --- | --- |
| `id` | Location id, referenced by `SceneMetadata/@locationId`. |
| `name` | Location name (required). |
| `note` | Free-text note. |
| `intExt` | `INT`, `EXT` or empty. |
| `dayNight` | e.g. `DAY`, `NIGHT` or empty. |

---

## 5. `<Props>` — props

```xml
<Props>
  <Prop id="..." name="RING" note="Engraved." status="ready" />
</Props>
```

`status` is one of `ready`, `not_ready`, `not_available` (default `not_ready`).
`id` is referenced by `SceneMetadata/Scene/Prop/@id`.

---

## 6. `<SceneMetadata>` — per-scene breakdown

A scene is identified by the `id` of its Scene Heading block.

```xml
<SceneMetadata>
  <Scene id="blk_abc_123" locationId="..." notes="Rain outside.">
    <Prop id="..." />
    <Prop id="..." />
  </Scene>
</SceneMetadata>
```

| Field | Meaning |
| --- | --- |
| `Scene/@id` | Id of the scene-heading block this metadata belongs to. |
| `Scene/@locationId` | Id of a `<Location>` (or empty). |
| `Scene/@notes` | Free-text scene notes. |
| `Scene/Prop/@id` | Ids of `<Prop>` entries used in this scene. |

A `<Scene>` element only needs to be present when it actually has a location,
props or notes.

---

## 7. Import rules (what a reader must do)

1. Parse the XML. Reject the file if the root is not `KeyScriptProject` or the
   document is malformed. A missing/unknown `version` should be treated as `1`,
   and a missing/unknown `scriptFormat` as `film`.
2. Create a brand-new script from `<Script>` (title/author/description +
   blocks). **Preserve block ids** so scene metadata still resolves.
2. Insert every `<Character>` as a character profile of the new script.
3. Insert each `<Location>` and `Prop` as new rows, building old-id → new-id maps
   (the app generates fresh ids on import).
   - Keep the `Prop` status if valid, otherwise `not_ready`.
2. For each `<Scene>`: map `locationId` and each `Prop/@id` through the id maps
   and store the location, props and notes against the scene-heading block id.
   Drop references whose source id is unknown.
3. Blocks with empty text may be dropped. Characters/locations/props with an
   empty `name` must be skipped.

Importers should be tolerant: ignore unknown elements/attributes and fall back
to defaults rather than failing the whole file.

---

## 8. Minimal example

```xml
<?xml version="1.0" encoding="UTF-8"?>
<KeyScriptProject version="2" scriptFormat="film" generator="Key Scripts">
  <Script>
    <Title>Short</Title>
    <Author/>
    <Description/>
    <Blocks>
      <Block id="b1" type="scene_heading">INT. ROOM - DAY</Block>
      <Block id="b2" type="action">A chair.</Block>
    </Blocks>
  </Script>
  <Characters>
    <Character id="c1" name="JANE" gender="" age="" role="" details="" relationship="" />
  </Characters>
  <Locations>
    <Location id="l1" name="ROOM" note="" intExt="INT" dayNight="DAY" />
  </Locations>
  <Props>
    <Prop id="p1" name="CHAIR" note="" status="ready" />
  </Props>
  <SceneMetadata>
    <Scene id="b1" locationId="l1" notes="Open on the chair.">
      <Prop id="p1" />
    </Scene>
  </SceneMetadata>
</KeyScriptProject>
```
