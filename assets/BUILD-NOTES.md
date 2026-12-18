# Squad Sandbox website · build notes (Dec 16, 2026)

Matches Figma "Turn-Based RPG – Unit Fight Cards", section "Website · Squad Sandbox", and HacknPlan wiki #198.
Only "drag units onto the 3x3 board" and the beach arena look are Nam's asks. Everything else is a proposal.

## Files in this folder
- `arena/beach-arena.png` (1672x941, also `.jpg` 320 KB): Nam's beach arena without the title banner. The "Blue Team" / "Red Team" bars, their 4 slot boxes and the VS are painted into this image; there are no separate banner or VS files.
- `arena/cells.json`: the 18 grid cells as slanted quads in image pixels (side, lane 1-3, column front/middle/back, quad corners, center, feet point). Scale every number by `displayedWidth / 1672`.
- `units/blue/*.png`, `units/red/*.png`: spear, sword (also used for Sword + Shield), axe, bow, cannon, healer, wizard, lance. Transparent PNG, about 300-420 px; red faces left.
- Gun and Bard (blue and red) are in assets/units/{blue,red}/, exported from the Figma fight cards (Gun 14:345, Bard 14:861).

## Arena geometry (image pixels)
- Row lines y: 318, 457, 596, 734 (lanes 1, 2, 3).
- Blue column lines: top x 253, 395, 537, 680; bottom x 182, 342, 503, 663. Left to right = back, middle, front.
- Red column lines: top x 990, 1133, 1276, 1418; bottom x 1007, 1169, 1331, 1493. Left to right = front, middle, back.
- x on a slanted line at height y: `xTop + (xBottom - xTop) * (y - 318) / 416`.
- Sprite: about 150 px tall in image pixels, bottom-centred on the cell's feet point (cell bottom minus 12).
- Easiest build: one `<svg viewBox="0 0 1672 941">` over the `<img>`, cells as `<polygon>` from cells.json, sprites as `<image>`. Hit-testing and drop targets then follow the slant.

## Desktop layout (1440 wide)
- Top bar 64 px: "SQUAD SANDBOX" (Pixelify Sans Bold), toggle Atlantica 9 / Our ideas, buttons Load sample, Swap sides, Clear board, Copy link (primary, blue).
- Left unit list: x 16, width 272. Cards 2 per row: sprite, name, pick tag (teal "FIRST IN EACH LANE" for melee: spear, sword, axe, sword + shield, lance; purple "ANY ENEMY" for the rest).
- Arena: x 304, width 1120 (scale 0.67, height 630), rounded 12.
- Under it: colour key row (48 px), then the unit info bar (132 px): portrait, name, side · row · lane, pick tag, rule line; right side "THIS TURN" Target / Hit / Damage / Also hit; Remove button.
- Count pill under each team bar: "BLUE · 7 / 9", dark fill, team-colour border.
- Column names FRONT / MIDDLE / BACK under each grid, L1-L3 beside it, brown #5b3a12 bold.

## Colours
- Page #12141a, panels #161922, cards/cells #1b1f2b, lines #2b3245, text #c9d0db, muted #8b93a7.
- Blue #3b82f6, Red #ef4444, Green #22c55e, Grey #6b7280, Orange #f97316, Amber #f59e0b, Teal #0d9488, Purple #8b5cf6.
- Fonts: Inter (Regular, Semi Bold, Bold), Pixelify Sans Bold for the logo.

## Overlays on the arena
- Name pill above each placed unit: "1 · SPEAR" (number = order on that side), team colour fill, white bold text, fully rounded.
- Occupied cell: team colour fill about 20% with a 2 px team-colour edge.
- Attack line: red #f87171, about 4 px, arrow at the target, from attacker centre to target centre. Units that pick any enemy: dashed purple instead.
- Target badges, two separate pills stacked on the target cell: "HIT 100%" blue #2563eb and "DMG 100%" red. Also-hit cells: "HIT 50%" darker blue #1d4ed8 and "DMG 50%" orange.
- Stun counter pill above the target: purple "STUN · 1/3" (proposal); a stunned unit shows "STUNNED · 3/3".

## Cell states (fill opacity / edge)
- Can pick: green 38% / green 3 px. Can't reach: dark 50% / grey 1.5 px, sprite at 45%.
- Target: red 50% / red 3 px. Also hit: orange 42% / orange 3 px. Selected unit: blue 30% / white 4 px.
- Drag from list: empty cells dashed green "drop here" (15%), filled cells dashed amber "swap" (12%). Under the pointer: green 50% (empty) or amber 50% (filled) with a 50% sprite preview.
- Remove: drag a unit back onto the unit list (list turns red "Drop to remove"); the cell shows a dashed red edge.
- Dropped outside: the unit slides back, nothing changes. One unit per cell, 9 per side.

## Phone
- Upright: full-screen "Turn your phone sideways" (proposal: no upright layout yet).
- Sideways 844 x 390: top bar 40 (logo, set toggle, ⋯ menu with the buttons), arena cropped to image x 150-1530, y 40-800 at 600 px wide on the left, unit list 220 px on the right (2 columns).
- Tap to place: tap a unit in the list (blue edge), then tap a cell; hint pill "Tap a cell to place Bow".
- Tap a placed unit: the unit list becomes its info sheet (Target, Hit, Damage, Also hit, Stun, Remove from board, ✕ back).

## Attack rules shown in the preview (from the fight cards)
- Melee (first in each lane) picks the first ground unit in each enemy lane; an empty front cell lets it reach behind.
- Bow, gun, cannon, instrument and staff pick any enemy.
- Spear (Our ideas): target 100% damage and hit, unit right behind 50% / 50%.
- Ideas 7-11 (cannon, dual axes, dual swords, assassin, mage) are assets/units/{blue,red}/idea-*.png: the Figma AI placeholder sprites with the background removed, a team base added, and the red copy mirrored and recoloured.

## Half-tile spots (Idea 12 "Guarding spot", "Our ideas" set only)
Rules: HacknPlan wiki #195 "Idea 12 · Guarding spot" and #198 section 6. Figma: rule card 101:466, website frames 6a-6d (105:514, 105:709, 105:904, 105:1208).

Geometry
- Two per column: H12 (y 387.5 to 526.5) and H23 (y 526.5 to 665.5), on the same slanted column lines. Feet = bottom minus 12.
- In code they are lanes 1.5 and 2.5, for example `1.5-front`. They are computed in `script.js`, not stored in cells.json.
- Units half a lane apart in a column close each other: H12 closes L1 and L2, H23 closes L2 and L3, and the other way round. H12 and H23 can both be used.
- Pointer zones (proposal): the band around a lane line (the middle half of the spot's height) means the half-tile spot, anywhere else the full tile. A filled half-tile spot can be swapped from anywhere on it. A closed spot does nothing.

Decided rules
- Any unit can stand there. It stands in both lanes and guards the same way whatever unit it is.
- Sword + Shield's Idea 3 guard against aimed hits is not used there (`shieldTakesAimedHits` in `script.js`).
- A stunned unit there doesn't guard (`blocksLane`). It can still be picked itself.
- Assassin ignores the guard. Lance pushes a half-tile unit to the same spot one column back.

Proposals
- Melee can't pick allies behind a guard in its two lanes. If H12 and H23 are both filled, both units are first in lane 2.
- Gun can't pick past the guard. The guard takes 100% and the line goes on behind it at 50%. Tap an ally behind the guard to aim down that ally's lane. Tapping the guard itself uses the lane with more units (the lower lane number on a tie).
- Bow, cannon, staff and instrument ignore the guard when picking. It still counts as a unit in front for the bow's fall-off.
- Spear hits every unit right behind, so a half-tile target can have two. Axe hits neighbours of either lane. Each unit takes a given hit once.
- Lance: no push if the half-tile spot behind is closed or the unit is in the back column.

Look
- While placing: a purple #8b5cf6 dot (55%, white ring) on each open half-tile spot. Dragging over one fills it purple (40%) with a label, and greys the 2 full tiles it would close.
- Filled: team colour, "GUARD · 2 LANES" above the name, or "STUNNED · 3/3" while stunned.
- Guarded allies: "can't reach" style and a blue #2563eb "PROTECTED" pill. An ally the gun's line still hits shows "also hit" instead.
- The Stun / Clear stun button (a proposal, only for half-tile units) is in the info bar and the phone sheet.

Links
- Extra parts `blueHalf` / `redHalf`, for example `redHalf=1.5fp!` = lane 1.5, front, unit code p, `!` = stunned. Links without half-tile units are unchanged.
