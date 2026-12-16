# Squad Sandbox

A small static web version of our 3x3 squad board game.

- Two 3x3 boards: ours and the enemy's. Columns are Front, Middle and Back; rows are lanes 1 to 3.
  The two Front columns face each other in the middle of the screen.
- A unit list (spear, sword, axe, bow, gun, cannon, healer, wizard, bard) to drag onto cells.

## How to use

- Drag a unit from the list onto any cell. The same unit can be placed more than once.
- Drag a placed unit to another cell to move it; dropping onto an occupied cell swaps the two.
- Drag a placed unit back to the list (or off the boards) to remove it, or double-click it.
- Without dragging: click a unit, then click a cell. Keyboard: Tab to a unit, Enter, Tab to a cell, Enter; Delete clears a cell.
- "Clear both boards" empties everything. The layout is saved in the browser (localStorage).

Works with mouse and touch.

## Running

Plain HTML, CSS and JS, no build step. Open `index.html` in a browser, or serve it with GitHub Pages
(Settings → Pages → Deploy from a branch → `main` / root).
