# Design

ITS Checker is a working tool used one-handed in a bright arrivals hall, so it is light, high-contrast and has one job on screen. Its world is the arrivals desk: security paper, stamp-pad ink, and a verdict that is stamped rather than listed.

## Rules

- **One field, no button.** The answer appears on the eighth digit and the field clears for the next number.
- **The verdict is a colour first.** Green ink is a live tour ID, red ink is none. Both also carry a drawn tick or cross and words, never colour alone.
- **Each colour has a job.** Violet is interaction (caret, focus, primary button). Green and red are verdicts only. Navy is the desk (header band, text). Amber only ever means a late sync.
- **Mono is for identifiers.** ITS numbers and tour IDs are set in B612 Mono; everything else, dates included, is B612.
- **The tour ID's fixed prefix steps back.** `NKERP/TOUR/` is small; `2026/4647`, the part people read out, is large.
- **Motion is the stamp.** The verdict's ink floods from where the seal lands (0.26 s) and the seal thuds in over the first 0.16 s, so it lands as the ink reaches the far edge. Rows drop in with a small stamped tick. Nothing else moves, nothing loops except the sync icon while syncing, and reduced-motion users get a short fade.
- **The verdict must clear the keypad.** On a phone the field keeps focus, so the tour ID, name, first city and arrival sit within about 340px of the top of the screen. Shrink margins before type.
- **Old phones count.** Colours are plain `oklch()` tokens (no relative colour syntax) and the scripts avoid regex lookbehind and newer array methods, so the app runs on Safari 15.4 and Chrome 111 onward.

## Tokens (`site/app.css`)

| Token                                  | Value                                                                   | Use                                  |
| -------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| `--paper`                              | `oklch(96.6% 0.011 200)`                                                | Page ground                          |
| `--sheet`                              | `oklch(99.4% 0.004 195)`                                                | Slots, inputs, quiet buttons         |
| `--line`                               | `oklch(85% 0.024 220)`                                                  | Hairlines and resting borders        |
| `--ink` / `--ink-soft`                 | `oklch(24% 0.05 275)` / `oklch(43% 0.045 272)`                          | Text, secondary text                 |
| `--desk` / `--on-desk`                 | `oklch(25% 0.08 284)` / `oklch(96% 0.015 285)`                          | Header band and its text             |
| `--violet`                             | `oklch(48% 0.2 293)`                                                    | Caret, focus ring, primary button    |
| `--violet-hover` / `-active` / `-glow` | lightness 43% / 38% / 20% alpha of violet                               | Button states, focus halo            |
| `--slot-edge` / `--slot-filled`        | `oklch(60% 0.04 235)` / `oklch(24% 0.05 275 / 0.75)`                    | Empty and filled slot borders (3:1+) |
| `--rule`                               | `oklch(100% 0 0 / 0.3)`                                                 | Hairline on a verdict card           |
| `--yes` / `--yes-tint` / `--yes-ink`   | `oklch(45.5% 0.14 152)` / `oklch(89% 0.09 153)` / `oklch(30% 0.09 153)` | Verdict card / table row / row text  |
| `--no` / `--no-tint` / `--no-ink`      | `oklch(48% 0.19 27)` / `oklch(88.5% 0.075 25)` / `oklch(35% 0.14 27)`   | Verdict card / table row / row text  |
| `--yes-pale` / `--no-pale`             | tints of each ink                                                       | Secondary text on a verdict card     |
| `--amber`                              | `oklch(82% 0.15 82)`                                                    | Late-sync dot                        |
| `--out`                                | `cubic-bezier(0.16, 1, 0.3, 1)`                                         | Every entrance                       |

Type: B612 400/700 and B612 Mono 400/700, self-hosted in `site/fonts/` (SIL Open Font License). Body 15px, labels 13px, verdict heading 26 to 40px. Radii: 8px controls and rows, 14px verdict card, full pills for quiet buttons. Touch targets are at least 44px.

## Components

- **Header band**: app name with the text-free seal mark (`#mark`), sync status on the right (dot, label, refresh icon). Labels stay short so they fit a 360px screen: "Synced 4m ago" (amber dot once it is over 25 minutes old), "Offline · 4m ago", "No sync · 4m ago", "Syncing". A fine guilloche line pattern (`site/guilloche.svg`) runs through the band.
- **Slots**: eight boxes drawn over one real `<input inputmode="numeric">`. The next empty slot carries the violet caret.
- **Verdict card**: full-colour card with the seal top right. Green: tour ID, name, then first city, arrival, departure, ITS and tour status. Red: "No tour ID" and one sentence saying why.
- **Table**: tinted rows with a round tick or cross, columns ITS, Tour ID, Arrival, Departure. The first city sits under the arrival date as "NAJAF first", never the bare city, which would read as the landing airport. A red row spans the last three columns with "No tour ID".
- **Seals**: `#seal-yes` and `#seal-no` in `site/index.html`. The `#ink` SVG filter roughens the rings and lettering so they print like ink; the tick or cross stays solid because it carries the answer. 72px on phones, 112px on wide screens, always clear of the text beside and below it.
- **App icons**: `site/icon-180.png`, `icon-192.png` and `icon-512.png` are `site/icon.svg` rendered at those sizes; redraw the SVG and re-render to change them.
- **Icons**: drawn SVG symbols (`#i-check`, `#i-cross`, `#i-sync`), 2px round strokes. No emoji, no icon font.
