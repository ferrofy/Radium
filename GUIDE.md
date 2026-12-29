# Radium Studio Guide

This workspace powers multi-account vertical video production. Every path below is relative to this workspace root.

## Folder Layout

| Path | Purpose |
| --- | --- |
| `Accounts/<AccountName>/GUIDE.md` | Account-specific rules, defaults, and current assets |
| `Accounts/<AccountName>/Scripts/` | Ordered video queue (`queue.json`) and one text file per video |
| `Accounts/<AccountName>/Skills/` | Skills assigned to this account |
| `Accounts/<AccountName>/References/` | Reference videos, links, and companion `<Name>_Ref.md` breakdowns |
| `Accounts/<AccountName>/Style/entities.json` | Extracted visual bible for this account |
| `Accounts/<AccountName>/Output/` | Final rendered `.mp4` videos |
| `.agents/skills/` | Built-in shared video skills |
| `engine/`, `scripts/`, `templates/` | Shared HyperFrames rendering pipeline |

## Global Video Contract

- Aspect ratio is locked to `9:16` vertical (`1080x1920`).
- Video duration is independent per script — pace each video naturally to fit its narration and hooks.
- Voice defaults to AI choice (`voiceMode: "ai"`). When an account sets `voiceMode: "custom"`, use the exact `voice` value from `account.json`.
- Always write final rendered `.mp4` files inside `Accounts/<AccountName>/Output/`.

## Reading Scripts (`Scripts/queue.json`)

- Each entry in `Scripts/queue.json` points to one textual script file (`.md`, `.txt`, `.srt`, `.vtt`, `.json`, `.csv`, `.rtf`).
- Scripts sharing the same non-null `linkGroupId` are **interlinked**: read them together as a connected series or multi-part narrative before writing or rendering.
- Scripts with `linkGroupId: null` are **independent**: treat each one as its own standalone video.
- Respect the ascending `order` field when producing queued videos.

## Analyzing References (`References/<Name>_Ref.md`)

When asked to analyze a reference video or link:

1. Inspect the source frame by frame (or review the linked video thoroughly).
2. Update `Accounts/<AccountName>/References/<Name>_Ref.md` filling every section: pacing, cuts, camera zooms, transitions, typography, captions, color grade, BGM, SFX, editing style, and checklist.
3. Extract **every** recurring visual element into `Accounts/<AccountName>/Style/entities.json` using the schema below.

## Style Bible (`Style/entities.json`)

Allowed entity types: `character`, `sub_character`, `creature`, `object`, `background`, `visual_style`.

```json
[
  {
    "id": "ent_unique",
    "type": "character",
    "name": "Hero Name",
    "role": "Lead host",
    "colors": ["#0A0D10", "#4AF6A8"],
    "height": "1.75m athletic build",
    "face": "Expressive clean stylized face",
    "outfit": "Minimal charcoal hoodie",
    "details": "Key visual cues",
    "attributes": {},
    "sourceRef": "Vid_1",
    "enabled": true
  }
]
```

Rules for `Style/entities.json`:

- Extract characters, sub-characters, creatures/animals, vehicles/trees/props (`object`), environments (`background`), and overall look (`visual_style`).
- Never include `height` on `background` or `visual_style` entries.
- Always treat the latest `Style/entities.json` as source of truth: honor user renames, color edits, height/attribute edits, `enabled: false`, and deleted entries.
- Do not re-add entities the user deleted unless explicitly asked.

## Active Workflow

1. Read `Accounts/<AccountName>/GUIDE.md` and `account.json`.
2. Read `Scripts/queue.json` and the target script(s) (plus any scripts sharing its `linkGroupId`).
3. Apply assigned `Skills/` and enabled entries from `Style/entities.json`.
4. Consult `References/*_Ref.md` for pacing, transitions, typography, and audio feel.
5. Render the final `9:16` video to `Accounts/<AccountName>/Output/`.
