# Engine Assets Reference

Compact reference for `engine/` modules loaded by `templates/composition-template.html` and `scripts/build_video.mjs`.

## Script Load Order

1. `engine/core.css`
2. `engine/gsap.min.js`
3. `engine/backgrounds.js`
4. `engine/characters.js`
5. `engine/character-motion.js`
6. `engine/subtitles.js`
7. `engine/stage.js`

Call `window.AIVideoEngine.stage.renderStage(document.getElementById("root"), SPEC, { subtitles })` and register `window.__timelines[compositionId] = STAGE.timeline`.

## Formats & Safe Zones

| Format | Dimensions | Safe Area (T / R / B / L) | Subtitle Position | Default Cue Limits |
| :--- | :--- | :--- | :--- | :--- |
| `vertical` | `1080x1920` | `120 / 144 / 340 / 72` px | `bottom: 350px`, `font: 56px` | `5` words, `26` chars |
| `landscape` | `1920x1080` | `72 / 120 / 96 / 120` px | `bottom: 84px`, `font: 46px` | `8` words, `46` chars |

Use `x: 0.5` to align props with centered background geometry (well inside the `72..936px` safe column for compact cards/titles), or `x: 0.467` to center strictly inside the asymmetric `72/144px` safe margins. Keep character anchor `y` at `0.70–0.72` (vertical) or `0.76–0.78` (landscape) so feet stay clear of subtitles.

## Backgrounds (`engine/backgrounds.js`)

| Preset | Tone | Description |
| :--- | :--- | :--- |
| `studio-grid` | Dark | Perspective grid floor, horizon glow, subtle rings |
| `neon-lab` | Dark | Tech bay shelving with pulsing LED accent strips |
| `warm-desk` | Light | Cream studio wall, light beam, desk shelf and plant |
| `sky-horizon` | Light | Daytime sky gradient, sun glow, drifting clouds, hills |
| `minimal-dark` | Dark | Spotlight beam, floor glow rings, floating motes |

Light presets (`warm-desk`, `sky-horizon`) automatically switch prop cards, titles, and chips to light styling unless overridden with `theme`.

## Characters (`engine/characters.js`)

| Type | Alias | Size (`viewBox`) | Default Accent | Stances |
| :--- | :--- | :--- | :--- | :--- |
| `robot` | Nova | `360x460` | `#22d3ee` | `standing`, `hover` |
| `helper` | Byte | `280x280` | `#fb923c` | floating halo drone |

Coordinates `x` and `y` are normalized `0..1` and anchor the character's bottom center (`transform-origin: 50% 100%`).

Options: `id`, `type`, `stance`, `accent`, `shellLight`, `shellMid`, `joint`, `x`, `y`, `scale`, `expression`, `idle` (`true`), `idleOptions`, `blinks` (scene-relative seconds array), `enter`, `exit`, `actions`.

## Expressions

| Name | Eyes | Brows | Mouth |
| :--- | :--- | :--- | :--- |
| `neutral` | Open | Level | Bar |
| `happy` | Curved arcs | Lifted | Smile |
| `excited` | Wide open | High | Grin |
| `surprised` | Widest open | Very high | Open O |
| `thinking` | Narrowed + normal | Asymmetric | Smirk |
| `sad` | Lowered | Angled down | Frown |
| `blink` | Closed line | Relaxed | Bar |
| `talking` | Open | Slight lift | Equalizer bars |
| `wink` | Left open, right arc | Right raised | Smirk |
| `proud` | Curved arcs | Confident lift | Smirk |

## Motions (`engine/character-motion.js`)

| Action `type` | Key Parameters | Effect |
| :--- | :--- | :--- |
| `enter` (char field) | `type: left\|right\|bottom\|top\|pop`, `at`, `duration`, `distance` | Animated character entrance |
| `exit` (char field) | `type: left\|right\|bottom\|top\|pop`, `at`, `duration`, `distance` | Animated character exit |
| `wave` | `side: left\|right`, `at`, `cycles` | Raises arm and waves |
| `nod` | `at`, `count` | Vertical head nod |
| `bounce` / `jump` | `at`, `height` | Squash-and-stretch hop with shadow |
| `talk` | `start`, `end`, `rate`, `endExpression` | Equalizer mouth + chest bars + head sway |
| `point` | `side: left\|right`, `at`, `hold` | Points outward with subtle pulse |
| `gesture` | `at`, `hold` | Opens both arms |
| `tiltHead` | `angle`, `at`, `duration`, `hold`, `keep` | Tilts head toward cue or partner |
| `walkSlide` | `fromX`, `toX`, `at`, `duration` | Sliding stride (`0..1` normalized or px) |
| `setExpression` | `expression`, `at`, `duration` | Smooth visor expression change |

`idleFloat` runs automatically around `bounce`/`jump` windows when `idle !== false`. Pass scene-relative timestamps in `blinks: [t1, t2]` for natural eye blinks.

## Cameras (`engine/stage.js`)

| Type | Key Options | Motion |
| :--- | :--- | :--- |
| `static` | — | Locked frame |
| `zoomIn` | `fromScale`, `scale`, `ease` | Smooth push-in |
| `zoomOut` | `scale`, `toScale`, `ease` | Smooth pull-back |
| `panLeft` / `panRight` | `distance` | Horizontal glide at `1.08x` scale |
| `panUp` / `panDown` | `distance` | Vertical glide at `1.08x` scale |
| `kenBurns` | `dx`, `dy` | Slow diagonal drift (`1.02x -> 1.1x`) |
| `shakeSubtle` | `amplitude` | Gentle handheld micro-shake |
| `focusCharacter` | `target`, `scale`, `at`, `duration` | Zooms toward character `id` |

## Transitions (`engine/stage.js`)

| Type | Key Options | Visual |
| :--- | :--- | :--- |
| `cut` | — | Instant switch |
| `fade` | `duration` | Cross-fade |
| `slideLeft` / `slideRight` | `duration` | Horizontal push slide |
| `wipeUp` | `duration` | Bottom-to-top clip wipe |
| `irisCircle` | `duration`, `cx`, `cy` | Expanding circular reveal |
| `flashClean` | `duration`, `color` | Brief flash cut |

## Props & Icons (`engine/stage.js`)

Props anchor at their center (`x`, `y` in `0..1`). Common fields: `start`, `end` (scene-relative), `enter` (`pop|up|down|left|right|fade`), `enterDuration`, `exit` (`pop|up|down|fade`), `theme` (`dark|light`), `accent`.

| Prop `type` | Fields |
| :--- | :--- |
| `title` | `badge`, `title`, `subtitle` |
| `card` | `label`, `value`, `note`, `progress` (`0..1`), `width` (px) |
| `chip` | `icon`, `text` |

Available icons: `bolt`, `spark`, `cpu`, `check`, `star`, `clock`, `layers`, `play`, `code`, `wave`.

## Subtitles (`engine/subtitles.js`)

Accepts `{ segments, words }` JSON from `generate_voice.py` or `transcribe_whisper.py`, or an array of `{ text, start, end, words? }`.

Style options (`subtitleStyle`): `style` (`pill|clean`), `theme` (`dark|light`), `maxWords`, `maxChars`, `highlightColor`, `highlightBg`.
