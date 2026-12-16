// Squad Sandbox: two 3x3 boards and a unit list, with drag and drop.
// Pointer events are used instead of the HTML5 drag API so it also works on touch screens.

const UNITS = [
  { id: "spear",  name: "Spear",  icon: "🔱" },
  { id: "sword",  name: "Sword",  icon: "🗡️" },
  { id: "axe",    name: "Axe",    icon: "🪓" },
  { id: "bow",    name: "Bow",    icon: "🏹" },
  { id: "gun",    name: "Gun",    icon: "🔫" },
  { id: "cannon", name: "Cannon", icon: "💣" },
  { id: "healer", name: "Healer", icon: "✚" },
  { id: "wizard", name: "Wizard", icon: "🧙" },
  { id: "bard",   name: "Bard",   icon: "🪕" },
];
const UNIT_BY_ID = Object.fromEntries(UNITS.map(u => [u.id, u]));
const COLUMN_NAMES = { front: "Front", middle: "Middle", back: "Back" };
const LANES = [1, 2, 3];
const STORAGE_KEY = "squad-sandbox:v1";

// state.ours / state.enemy map "lane-column" (e.g. "2-front") to a unit id.
let state = loadState();

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.ours && saved.enemy) return saved;
  } catch (_) { /* ignore bad or missing data */ }
  return { ours: {}, enemy: {} };
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* storage may be off */ }
}

function makeUnitEl(unitId) {
  const u = UNIT_BY_ID[unitId];
  const el = document.createElement("div");
  el.className = "unit";
  el.dataset.unit = u.id;
  el.innerHTML = `<span class="icon" aria-hidden="true">${u.icon}</span><span class="name">${u.name}</span>`;
  return el;
}

// ---------- rendering ----------

function renderUnitList() {
  const list = document.getElementById("unit-list");
  list.innerHTML = "";
  for (const u of UNITS) {
    const li = document.createElement("li");
    const el = makeUnitEl(u.id);
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${u.name}: select, then choose a cell`);
    li.appendChild(el);
    list.appendChild(li);
  }
}

function renderBoard(boardEl) {
  const side = boardEl.dataset.side;
  const cols = boardEl.dataset.cols.split(",");
  boardEl.innerHTML = "";

  boardEl.appendChild(label(""));
  for (const c of cols) boardEl.appendChild(label(COLUMN_NAMES[c]));

  for (const lane of LANES) {
    boardEl.appendChild(label(`Lane ${lane}`));
    for (const col of cols) {
      const key = `${lane}-${col}`;
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.side = side;
      cell.dataset.key = key;
      cell.tabIndex = 0;
      cell.setAttribute("aria-label", `${side === "ours" ? "Our" : "Enemy"} lane ${lane}, ${COLUMN_NAMES[col]}`);
      const unitId = state[side][key];
      if (unitId && UNIT_BY_ID[unitId]) cell.appendChild(makeUnitEl(unitId));
      boardEl.appendChild(cell);
    }
  }
}

function label(text) {
  const el = document.createElement("div");
  el.className = "label";
  el.textContent = text;
  return el;
}

function renderBoards() {
  document.querySelectorAll(".board").forEach(renderBoard);
}

// ---------- state changes ----------

function place(unitId, side, key, from) {
  if (from) delete state[from.side][from.key];
  const displaced = state[side][key];
  state[side][key] = unitId;
  // Moving onto an occupied cell swaps the two units.
  if (from && displaced) state[from.side][from.key] = displaced;
  saveState();
  renderBoards();
}

function remove(side, key) {
  delete state[side][key];
  saveState();
  renderBoards();
}

// ---------- pointer drag and drop ----------

let drag = null;     // { unitId, from, ghost, startX, startY, moved, target }
let selected = null; // unit id chosen by click, for click-to-place

function targetAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  return el.closest(".cell") || el.closest(".units");
}

function setHighlight(target) {
  if (drag.target === target) return;
  if (drag.target) drag.target.classList.remove("drop-target");
  drag.target = target;
  if (target) target.classList.add("drop-target");
}

document.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  const unitEl = e.target.closest(".unit");
  if (!unitEl) return;
  const cell = unitEl.closest(".cell");
  drag = {
    unitId: unitEl.dataset.unit,
    from: cell ? { side: cell.dataset.side, key: cell.dataset.key } : null,
    source: unitEl,
    ghost: null,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    target: null,
  };
  unitEl.setPointerCapture(e.pointerId);
  e.preventDefault();
});

document.addEventListener("pointermove", e => {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return;
    drag.moved = true;
    drag.ghost = makeUnitEl(drag.unitId);
    drag.ghost.classList.add("drag-ghost");
    document.body.appendChild(drag.ghost);
  }
  drag.ghost.style.left = `${e.clientX}px`;
  drag.ghost.style.top = `${e.clientY}px`;
  setHighlight(targetAt(e.clientX, e.clientY));
});

document.addEventListener("pointerup", e => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.ghost) d.ghost.remove();
  if (d.target) d.target.classList.remove("drop-target");

  if (!d.moved) { handleClick(d); return; }

  const target = targetAt(e.clientX, e.clientY);
  if (target && target.classList.contains("cell")) {
    place(d.unitId, target.dataset.side, target.dataset.key, d.from);
  } else if (d.from && (!target || target.classList.contains("units"))) {
    // Dropped back on the unit list or off the boards: remove it.
    remove(d.from.side, d.from.key);
  }
});

document.addEventListener("pointercancel", () => {
  if (!drag) return;
  if (drag.ghost) drag.ghost.remove();
  if (drag.target) drag.target.classList.remove("drop-target");
  drag = null;
});

// ---------- click / keyboard to place ----------

function select(unitId) {
  selected = selected === unitId ? null : unitId;
  document.querySelectorAll("#unit-list .unit").forEach(el =>
    el.classList.toggle("selected", el.dataset.unit === selected));
}

function handleClick(d) {
  if (!d.from) select(d.unitId);           // clicked a unit in the list
  else if (selected) {                     // clicked an occupied cell while holding a unit
    place(selected, d.from.side, d.from.key, null);
  }
}

function activateCell(cell) {
  if (selected) place(selected, cell.dataset.side, cell.dataset.key, null);
}

document.addEventListener("click", e => {
  const cell = e.target.closest(".cell");
  if (cell && !cell.querySelector(".unit")) activateCell(cell);
});

document.addEventListener("dblclick", e => {
  const cell = e.target.closest(".cell");
  if (cell && cell.querySelector(".unit")) remove(cell.dataset.side, cell.dataset.key);
});

document.addEventListener("keydown", e => {
  const unitEl = e.target.closest && e.target.closest("#unit-list .unit");
  const cell = e.target.closest && e.target.closest(".cell");
  if (unitEl && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    select(unitEl.dataset.unit);
  } else if (cell && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    activateCell(cell);
  } else if (cell && (e.key === "Delete" || e.key === "Backspace")) {
    e.preventDefault();
    remove(cell.dataset.side, cell.dataset.key);
  } else if (e.key === "Escape") {
    select(null);
  }
});

document.getElementById("reset").addEventListener("click", () => {
  state = { ours: {}, enemy: {} };
  saveState();
  renderBoards();
});

renderUnitList();
renderBoards();
