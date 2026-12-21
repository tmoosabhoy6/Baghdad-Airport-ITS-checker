# Design

ITS Checker is a working tool used one-handed in a bright arrivals hall, so it is light, high-contrast and has one job on screen. Its world is the arrivals desk: security paper, stamp-pad ink, and a verdict that is stamped rather than listed.

## Rules

- **One field, no button.** The answer appears on the eighth digit and the field clears for the next number.
- **The verdict is a colour first.** Green ink is a live tour ID, red ink is none. Both also carry a drawn tick or cross and words, never colour alone.
- **Each colour has a job.** Violet is interaction (caret, focus, primary button). Green and red are verdicts only. Navy is the desk (header band, text). Amber only ever means a late sync.
- **Mono is for identifiers.** ITS numbers and tour IDs are set in B612 Mono; everything else, dates included, is B612.
- **The tour ID's fixed prefix steps back.** `NKERP/TOUR/` is small; `2026/4647`, the part people read out, is large.
- **Motion is the stamp.** The verdict's ink floods from where the seal lands and the seal thuds in (about 0.3 s, `--out` easing). Rows drop in with a small stamped tick. Nothing else moves, nothing loops except the sync icon while syncing, and reduced-motion users get a short fade.

## Tokens (`site/app.css`)

| Token                                | Value                    | Use                                   |
| ------------------------------------ | ------------------------ | ------------------------------------- |
| `--paper`                            | `oklch(96.6% 0.011 200)` | Page ground                           |
| `--sheet`                            | `oklch(99.4% 0.004 195)` | Slots, inputs, quiet buttons          |
| `--line`                             | `oklch(85% 0.024 220)`   | Hairlines and resting borders         |
| `--ink` / `--ink-soft`               | `oklch(24% 0.05 275)` / `oklch(43% 0.045 272)` | Text, secondary text |
| `--desk` / `--on-desk`               | `oklch(25% 0.08 284)` / `oklch(96% 0.015 285)` | Header band and its text |
| `--violet`                           | `oklch(48% 0.2 293)`     | Caret, focus ring, primary button     |
| `--yes` / `--yes-tint` / `--yes-ink` | `oklch(45.5% 0.14 152)` / `oklch(89% 0.09 153)` / `oklch(30% 0.09 153)` | Verdict card / table row / row text |
| `--no` / `--no-tint` / `--no-ink`    | `oklch(48% 0.19 27)` / `oklch(88.5% 0.075 25)` / `oklch(35% 0.14 27)` | Verdict card / table row / row text |
| `--yes-pale` / `--no-pale`           | tints of each ink        | Secondary text on a verdict card      |
| `--amber`                            | `oklch(82% 0.15 82)`     | Late-sync dot                         |
| `--out`                              | `cubic-bezier(0.16, 1, 0.3, 1)` | Every entrance                 |

Type: B612 400/700 and B612 Mono 400/700, self-hosted in `site/fonts/` (SIL Open Font License). Body 15px, labels 13px, verdict heading 26 to 40px. Radii: 8px controls and rows, 14px verdict card, full pills for quiet buttons. Touch targets are at least 44px.

## Components

- **Header band**: app name with the seal mark, sync status pill on the right (dot, "Synced 4 min ago", refresh icon). A fine guilloche line pattern (`site/guilloche.svg`) runs through it.
- **Slots**: eight boxes drawn over one real `<input inputmode="numeric">`. The next empty slot carries the violet caret.
- **Verdict card**: full-colour card with the seal top right. Green: tour ID, name, then arrival, departure, ITS and tour status. Red: "No tour ID" and one sentence saying why.
- **Table**: tinted rows with a round tick or cross, columns ITS, Tour ID, Arrival, Departure. A red row spans the last three columns with "No tour ID".
- **Seals**: `#seal-yes` and `#seal-no` in `site/index.html`, roughened by the `#ink` SVG filter so they print like ink.
- **Icons**: drawn SVG symbols (`#i-check`, `#i-cross`, `#i-sync`), 2px round strokes. No emoji, no icon font.
