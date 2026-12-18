// Squad Sandbox: two 3x3 squads on the beach arena, with drag and drop and an attack preview.
// Layout and look follow Figma "Unit Fight Cards" › "Website · Squad Sandbox" and HacknPlan wiki #198.
// Pointer events are used instead of the HTML5 drag API so it also works on touch screens.

"use strict";

const SVGNS = "http://www.w3.org/2000/svg";
const IMG_W = 1672;
const SIDES = ["blue", "red"];
const LANES = [1, 2, 3];
const COLS = ["front", "middle", "back"];
const STORAGE_KEY = "squad-sandbox:v2";

// ---------- arena geometry (image pixels, from assets/arena/cells.json) ----------
const ROW_Y = [318, 457, 596, 734];
const COL_LINES = {
  // left to right on screen
  blue: { top: [253, 395, 537, 680], bottom: [182, 342, 503, 663], order: ["back", "middle", "front"] },
  red: { top: [990, 1133, 1276, 1418], bottom: [1007, 1169, 1331, 1493], order: ["front", "middle", "back"] },
};
const xAt = (side, i, y) => {
  const l = COL_LINES[side];
  return l.top[i] + (l.bottom[i] - l.top[i]) * (y - ROW_Y[0]) / (ROW_Y[3] - ROW_Y[0]);
};
function cellGeom(side, lane, col) {
  const i = COL_LINES[side].order.indexOf(col);
  const y0 = ROW_Y[lane - 1], y1 = ROW_Y[lane];
  const quad = [[xAt(side, i, y0), y0], [xAt(side, i + 1, y0), y0], [xAt(side, i + 1, y1), y1], [xAt(side, i, y1), y1]];
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4;
  return { quad, cx, cy: (y0 + y1) / 2, feetY: y1 - 12 };
}
const GEOM = {};
for (const side of SIDES) for (const lane of LANES) for (const col of COLS) GEOM[`${side}:${lane}-${col}`] = cellGeom(side, lane, col);

// ---------- half-tile spots (Idea 12 "Guarding spot", only in the "Our ideas" set) ----------
// Lane 1.5 = H12 (between lanes 1 and 2), lane 2.5 = H23 (between lanes 2 and 3). Keys look like "1.5-front".
const HALF_LANES = [1.5, 2.5];
const HALF_SPOT_SETS = ["ideas"];

function halfGeom(side, lane, col) {
  const i = COL_LINES[side].order.indexOf(col);
  const above = Math.floor(lane);
  const y0 = (ROW_Y[above - 1] + ROW_Y[above]) / 2, y1 = (ROW_Y[above] + ROW_Y[above + 1]) / 2;
  const quad = [[xAt(side, i, y0), y0], [xAt(side, i + 1, y0), y0], [xAt(side, i + 1, y1), y1], [xAt(side, i, y1), y1]];
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4;
  return { quad, cx, cy: (y0 + y1) / 2, feetY: y1 - 12 };
}
for (const side of SIDES) for (const lane of HALF_LANES) for (const col of COLS) GEOM[`${side}:${lane}-${col}`] = halfGeom(side, lane, col);

// ---------- units ----------
// pick: "melee" = first ground unit in each enemy lane; "any" = any enemy.
const UNITS = {
  atlantica: [
    { id: "spear", name: "Spear", pick: "melee", rule: "Hits the target and the unit right behind it at 50%." },
    { id: "sword", name: "Sword", pick: "melee", rule: "Hits one target. Can't hit flyers." },
    { id: "axe", name: "Axe", pick: "melee", rule: "Hits the target and its neighbours in the same row at 50% (50% is a proposal)." },
    { id: "bow", name: "Bow", pick: "any", rule: "Hits any one enemy, flyers too." },
    { id: "gun", name: "Gun", pick: "any", rule: "Shoots down the target's lane, even across a gap: first unit 100%, the ones behind 50%." },
    { id: "cannon", name: "Cannon", pick: "any", rule: "Plus shape around the target: centre 100%, arms 50% (proposal). No flyers." },
    { id: "healer", name: "Healer", pick: "any", magic: true, rule: "Weak magic hit on any enemy. Magic adds no stun." },
    { id: "wizard", name: "Wizard", pick: "any", magic: true, rule: "Magic hit on any enemy, flyers too. Magic adds no stun." },
    { id: "bard", name: "Bard", pick: "any", rule: "Hits the target and the unit right behind it at 50% (proposal). Stops at a gap." },
  ],
  ideas: [
    { id: "spear", name: "Spear", pick: "melee", rule: "Target 100%, the unit right behind it 50%, for hit and damage." },
    { id: "axe", name: "Axe", pick: "melee", rule: "Target 100%, its neighbours in the same row 50%, for hit and damage." },
    { id: "shield", name: "Sword + Shield", sprite: "sword", pick: "melee", rule: "Hits one target. Takes direct hits aimed at the ally right behind it." },
    { id: "bow", name: "Bow", pick: "any", rule: "Any enemy, weaker the deeper it stands: 1st in lane 100/100, 2nd 80/90, 3rd 60/80 (hit/dmg)." },
    { id: "lance", name: "Lance", pick: "melee", rule: "Hits one target and pushes it back 1 slot if the cell behind is empty. Can't push a spear." },
    { id: "gun", name: "Gun", pick: "any", rule: "Same as the Atlantica gun: shoots down the target's lane, even across a gap. First unit 100%, the ones behind 50%." },
    { id: "cannon", name: "Cannon", sprite: "idea-cannon", pick: "any", toDecide: true, rule: "To decide. Shows one 100% hit on the target until its rules are set." },
    { id: "dualaxes", name: "Dual Axes", sprite: "idea-dualaxes", pick: "melee", toDecide: true, rule: "To decide. Shows one 100% hit on the target until its rules are set." },
    { id: "dualswords", name: "Dual Swords", sprite: "idea-dualswords", pick: "melee", toDecide: true, rule: "To decide. Shows one 100% hit on the target until its rules are set." },
    { id: "assassin", name: "Assassin", sprite: "idea-assassin", pick: "any", toDecide: true, rule: "To decide. Shows one 100% hit on the target until its rules are set." },
    { id: "mage", name: "Mage", sprite: "idea-mage", pick: "any", magic: true, toDecide: true, rule: "To decide. Magic hit on the target, 100% until its rules are set." },
  ],
};
const PLACEHOLDER = {};
const unitDef = (set, id) => UNITS[set].find(u => u.id === id);
const spriteUrl = (side, id, set) => {
  const def = unitDef(set, id);
  const sid = (def && def.sprite) || id;
  return PLACEHOLDER[sid] ? `assets/placeholders/${side}-${sid}.svg` : `assets/units/${side}/${sid}.png`;
};

// Samples: grid[lane][col], col 0 = front.
const SAMPLES = {
  atlantica: {
    blue: [["spear", null, "wizard"], ["sword", "bow", "healer"], ["axe", "gun", null]],
    red: [["sword", "bow", null], ["axe", null, "wizard"], [null, "gun", "bard"]],
  },
  ideas: {
    blue: [["spear", null, "bow"], ["shield", "gun", null], ["axe", "lance", null]],
    red: [["shield", "bow", null], ["axe", null, "gun"], [null, "bow", "axe"]],
  },
};

// Extra "Our ideas" sample, same as the Figma card "Idea 12 · Guarding spot".
const GUARD_SAMPLE = {
  blue: { "2-front": "shield" },
  red: { "1.5-front": "shield", "1-middle": "bow", "2-middle": "gun", "3-front": "axe" },
};

// Short codes for shared links.
const CODE = { spear: "s", sword: "w", axe: "a", bow: "b", gun: "g", cannon: "c", healer: "h", wizard: "z", bard: "d", shield: "p", lance: "l", dualaxes: "x", dualswords: "v", assassin: "n", mage: "m" };
const FROM_CODE = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]));

// ---------- state ----------
// state.boards[set][side]["lane-col"] = unit id
// state.stunned[side]["lane-col"] = true for a stunned unit on a half-tile spot ("Our ideas" only)
let state = loadState();
let selected = null;   // { side, key } of the attacker being looked at
let targetKey = null;  // key on the enemy side
let armed = null;      // unit id armed for tap-to-place
let drag = null;

function emptyBoards() { return { atlantica: { blue: {}, red: {} }, ideas: { blue: {}, red: {} } }; }

function noStuns() { return { blue: {}, red: {} }; }
const stunsOf = side => (hasHalfSpots() ? state.stunned[side] : {});

function loadState() {
  const fromHash = parseHash(location.hash);
  if (fromHash) return fromHash;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.boards && UNITS[saved.set]) return { ...saved, stunned: saved.stunned || noStuns() };
  } catch (_) { /* ignore */ }
  return { set: "atlantica", boards: emptyBoards(), stunned: noStuns() };
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* storage may be off */ }
}
const board = side => state.boards[state.set][side];
function keysInOrder() { return LANES.flatMap(l => COLS.map(c => `${l}-${c}`)); }
const hasHalfSpots = () => HALF_SPOT_SETS.includes(state.set);
function halfKeys() { return HALF_LANES.flatMap(l => COLS.map(c => `${l}-${c}`)); }
// Every spot of the current set, top to bottom.
function spotsInOrder() {
  if (!hasHalfSpots()) return keysInOrder();
  return [1, 1.5, 2, 2.5, 3].flatMap(l => COLS.map(c => `${l}-${c}`));
}

function encodeSide(side) {
  return keysInOrder().map(k => (board(side)[k] ? CODE[board(side)[k]] : ".")).join("");
}
// Half-tile units go in their own link part, so links without them look the same as before.
// Example: "1.5fp!,2.5mb" = stunned Sword + Shield on H12 front, Bow on H23 middle.
function encodeHalves(side) {
  return halfKeys().filter(k => board(side)[k]).map(k => {
    const [lane, col] = k.split("-");
    return lane + col[0] + CODE[board(side)[k]] + (stunsOf(side)[k] ? "!" : "");
  }).join(",");
}
function parseHalves(text, set, b, stun) {
  for (const part of text.split(",")) {
    const m = /^([12]\.5)([fmb])([a-z])(!?)$/.exec(part);
    if (!m) continue;
    const k = `${m[1]}-${COLS.find(c => c[0] === m[2])}`;
    const id = FROM_CODE[m[3]];
    if (id && unitDef(set, id) && !b[k] && isOpen(b, k)) {
      b[k] = id;
      if (m[4]) stun[k] = true;
    }
  }
}
function parseHash(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const set = p.get("set");
  if (!UNITS[set] || !p.has("blue") || !p.has("red")) return null;
  const boards = emptyBoards(), stunned = noStuns();
  for (const side of SIDES) {
    const s = p.get(side);
    keysInOrder().forEach((k, i) => {
      const id = FROM_CODE[s[i]];
      if (id && unitDef(set, id)) boards[set][side][k] = id;
    });
    if (HALF_SPOT_SETS.includes(set)) parseHalves(p.get(`${side}Half`) || "", set, boards[set][side], stunned[side]);
  }
  return { set, boards, stunned };
}

// ---------- attack rules ----------
const enemyOf = side => (side === "blue" ? "red" : "blue");
function parseKey(k) { const [l, c] = k.split("-"); return { lane: +l, ci: COLS.indexOf(c) }; }
const key = (lane, ci) => `${lane}-${COLS[ci]}`;
const inBoard = (lane, ci) => lane >= 1 && lane <= 3 && ci >= 0 && ci <= 2;

// Function declarations here, because loadState() reads shared links before this line runs.
function isHalf(k) { return !Number.isInteger(parseKey(k).lane); }
// A spot is closed when a unit stands half a lane away in the same column. `ignore` = the spot a moving unit leaves.
function isOpen(b, k, ignore) {
  const [lane, col] = k.split("-");
  return ![+lane - 0.5, +lane + 0.5].some(l => b[`${l}-${col}`] && `${l}-${col}` !== ignore);
}
// The lanes a spot stands in: one for a full tile, two for a half-tile spot.
const lanesOf = k => { const { lane } = parseKey(k); return isHalf(k) ? [lane - 0.5, lane + 0.5] : [lane]; };
// Units standing in this lane and column, on the full tile or on a half-tile spot that touches the lane.
const occupants = (b, lane, ci) => [lane - 0.5, lane, lane + 0.5].map(l => key(l, ci)).filter(k => b[k]);

// `stun` = { key: true } for the stunned units of that side. A stunned half-tile unit doesn't guard (decided).
const blocksLane = (k, stun) => !isHalf(k) || !stun[k];
// Idea 3: does this Sword + Shield take aimed hits for the ally behind it? Not on a half-tile spot.
const shieldTakesAimedHits = k => !isHalf(k);
// First half-tile guard that stands in front of column ci in this lane.
function halfGuardAhead(enemy, lane, ci, stun) {
  for (let i = 0; i < ci; i++) {
    const g = occupants(enemy, lane, i).find(k => isHalf(k) && blocksLane(k, stun));
    if (g) return g;
  }
  return null;
}

function pickable(def, enemy, stun = {}) {
  const out = new Set();
  if (def.pick === "melee") {
    for (const lane of LANES) {
      for (let ci = 0; ci < 3; ci++) {
        const occ = occupants(enemy, lane, ci);
        occ.forEach(k => out.add(k));
        if (occ.some(k => blocksLane(k, stun))) break;
      }
    }
  } else {
    for (const k of Object.keys(enemy)) {
      // A gun can't pick past a half-tile guard. Every other "any" unit ignores it.
      if (def.id === "gun" && lanesOf(k).every(l => halfGuardAhead(enemy, l, parseKey(k).ci, stun))) continue;
      out.add(k);
    }
  }
  return out;
}
// Allies that a half-tile guard keeps safe from this attacker's pick.
function protectedBy(def, enemy, picks, stun = {}) {
  if (def.pick !== "melee" && def.id !== "gun") return new Set();
  return new Set(Object.keys(enemy).filter(k => !picks.has(k) && lanesOf(k).some(l => halfGuardAhead(enemy, l, parseKey(k).ci, stun))));
}
// The lane a gun shoots down. For a half-tile target: a lane with no guard in front first, then the one with more units.
function gunLane(enemy, tKey, stun) {
  const { ci } = parseKey(tKey);
  const count = l => [0, 1, 2].filter(i => occupants(enemy, l, i).length).length;
  const score = l => (halfGuardAhead(enemy, l, ci, stun) ? 0 : 10) + count(l);
  return lanesOf(tKey).reduce((best, l) => (score(l) > score(best) ? l : best));
}

// Units in front of this spot in its lane (empty cells don't count). On a half-tile spot: the lane with fewer.
const depth = (enemy, k) => Math.min(...lanesOf(k).map(l => [0, 1, 2].filter(i => i < parseKey(k).ci && occupants(enemy, l, i).length).length));
const FALL_HIT = [100, 80, 60], FALL_DMG = [100, 90, 80];

// Returns { hits: [{key, role, hit, dmg, note}], notes: [] }
function attackPreview(set, def, tKey, enemy, stun = {}) {
  const hits = [];
  const notes = [];
  const t = parseKey(tKey);
  const add = (k, role, hit, dmg, note) => { if (enemy[k]) hits.push({ key: k, role, hit, dmg, note }); };
  const behind = (lane, ci) => (inBoard(lane, ci + 1) ? key(lane, ci + 1) : null);

  if (set === "atlantica") {
    switch (def.id) {
      case "spear":
      case "bard": {
        add(tKey, "target", 100, 100);
        const b = behind(t.lane, t.ci);
        if (b) add(b, "also", 100, 50);
        break;
      }
      case "axe":
        add(tKey, "target", 100, 100);
        for (const l of [t.lane - 1, t.lane + 1]) if (inBoard(l, t.ci)) add(key(l, t.ci), "also", 100, 50);
        break;
      case "gun": {
        const inLane = [0, 1, 2].filter(i => enemy[key(t.lane, i)]);
        inLane.forEach((ci, n) => add(key(t.lane, ci), ci === t.ci ? "target" : "also", 100, n === 0 ? 100 : 50));
        break;
      }
      case "cannon":
        add(tKey, "target", 100, 100);
        for (const [l, ci] of [[t.lane - 1, t.ci], [t.lane + 1, t.ci], [t.lane, t.ci - 1], [t.lane, t.ci + 1]]) {
          if (inBoard(l, ci)) add(key(l, ci), "also", 100, 50);
        }
        break;
      default:
        add(tKey, "target", 100, 100);
    }
    if (!def.magic) for (const h of hits) h.stun = true;
    notes.push("Atlantica gives no hit rates, so hit shows 100%.");
    return { hits, notes };
  }

  // Our ideas
  // Units in a column next to these lanes' units; a half-tile unit is listed once even when it touches two lanes.
  const unitsIn = (lanes, ci) => [...new Set(lanes.flatMap(l => (inBoard(l, ci) ? occupants(enemy, l, ci) : [])))];
  const tLanes = lanesOf(tKey);
  const guardCheck = () => {
    // A sword + shield right in front of a direct target takes the hit.
    return unitsIn(tLanes, t.ci - 1).find(k => enemy[k] === "shield" && shieldTakesAimedHits(k)) || null;
  };
  switch (def.id) {
    case "spear": {
      add(tKey, "target", 100, 100);
      for (const k of unitsIn(tLanes, t.ci + 1)) add(k, "also", 50, 50);
      break;
    }
    case "axe": {
      add(tKey, "target", 100, 100);
      const near = [tLanes[0] - 1, ...tLanes, tLanes[tLanes.length - 1] + 1];
      for (const k of unitsIn(near, t.ci)) if (k !== tKey) add(k, "also", 50, 50);
      break;
    }
    case "shield":
      add(tKey, "target", 100, 100);
      break;
    case "lance": {
      add(tKey, "target", 100, 100);
      const b = behind(t.lane, t.ci);
      if (enemy[tKey] === "spear") notes.push("No push: a lance can't push a spear.");
      else if (!b) notes.push("No push: the target is already in the back row.");
      else if (enemy[b] || !isOpen(enemy, b)) notes.push("No push: someone stands right behind the target.");
      else { hits[0].note = "PUSHED BACK 1"; notes.push("The target is pushed back 1 slot."); }
      break;
    }
    case "bow": {
      const d = depth(enemy, tKey);
      const guard = guardCheck();
      if (guard) {
        hits.push({ key: guard, role: "target", hit: FALL_HIT[d], dmg: FALL_DMG[d], note: "GUARD" });
        hits.push({ key: tKey, role: "protected", note: "PROTECTED" });
        notes.push("The sword + shield in front takes the shot for its ally.");
      } else {
        add(tKey, "target", FALL_HIT[d], FALL_DMG[d]);
      }
      break;
    }
    case "gun": {
      // Same as the Atlantica gun (Nam, Dec 16): the whole lane, even across a gap.
      // A half-tile guard in front becomes the target and the line goes on behind it (Idea 12).
      const lane = gunLane(enemy, tKey, stun);
      const main = halfGuardAhead(enemy, lane, t.ci, stun) || tKey;
      const inLane = [0, 1, 2].map(ci => occupants(enemy, lane, ci)).filter(ks => ks.length);
      inLane.forEach((ks, n) => ks.forEach(k => add(k, k === main ? "target" : "also", 100, n === 0 ? 100 : 50)));
      if (isHalf(main)) notes.push(`Shoots down lane ${lane}. Tap a unit behind the guard to aim down its lane.`);
      notes.push("Hit 100% is a proposal; the 50% behind comes from an older guide.");
      break;
    }
    default:
      add(tKey, "target", 100, 100);
  }
  return { hits, notes };
}

// ---------- svg helpers ----------
function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function pill(parent, x, y, text, fill, opts = {}) {
  const h = opts.h || 30;
  const w = Math.max(h, text.length * (opts.charW || 10.5) + 22);
  const g = el("g", {}, parent);
  el("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: h / 2, fill, stroke: opts.stroke || "none", "stroke-width": opts.stroke ? 2 : 0 }, g);
  const t = el("text", { x, y: y + 6, "text-anchor": "middle", class: opts.cls || "pill-text" }, g);
  t.textContent = text;
  return g;
}
const $ = id => document.getElementById(id);

// ---------- static arena parts ----------
function buildArena() {
  const cells = $("g-cells");
  for (const side of SIDES) for (const lane of LANES) for (const col of COLS) {
    const k = `${lane}-${col}`;
    const g = GEOM[`${side}:${k}`];
    el("polygon", { points: g.quad.map(p => p.join(",")).join(" "), class: "cell", "data-side": side, "data-key": k }, cells);
  }
  // Half-tile spots lie on top of the full cells and stay hidden until they are open or filled.
  for (const side of SIDES) for (const k of halfKeys()) {
    const g = GEOM[`${side}:${k}`];
    el("polygon", { points: g.quad.map(p => p.join(",")).join(" "), class: "cell half-off", "data-side": side, "data-key": k }, cells);
  }
  const labels = $("g-labels");
  for (const side of SIDES) {
    for (const col of COLS) {
      const g = GEOM[`${side}:3-${col}`];
      const t = el("text", { x: g.quad[2][0] / 2 + g.quad[3][0] / 2, y: 768, "text-anchor": "middle", class: "lbl" }, labels);
      t.textContent = col.toUpperCase();
    }
    for (const lane of LANES) {
      const edge = side === "blue" ? GEOM[`blue:${lane}-back`] : GEOM[`red:${lane}-back`];
      const x = side === "blue" ? edge.quad[0][0] / 2 + edge.quad[3][0] / 2 - 26 : edge.quad[1][0] / 2 + edge.quad[2][0] / 2 + 26;
      const t = el("text", { x, y: edge.cy + 8, "text-anchor": "middle", class: "lbl" }, labels);
      t.textContent = `L${lane}`;
    }
  }
}

// ---------- rendering ----------
function render() {
  document.querySelectorAll(".set-toggle button").forEach(b => b.classList.toggle("active", b.dataset.set === state.set));
  renderList();
  renderArena();
  renderInfo();
  document.body.classList.toggle("has-selection", !!selected);
  document.body.classList.toggle("has-half-spots", hasHalfSpots());
}

function renderList() {
  const list = $("unit-list");
  list.innerHTML = "";
  for (const u of UNITS[state.set]) {
    const li = document.createElement("li");
    const card = document.createElement("div");
    card.className = "unit-card" + (armed === u.id ? " armed" : "");
    card.dataset.unit = u.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${u.name}: drag onto a cell, or tap then tap a cell`);
    const tag = u.pick === "melee" ? '<span class="tag melee">FIRST IN EACH LANE</span>' : '<span class="tag any">ANY ENEMY</span>';
    const decide = u.toDecide ? '<span class="tag decide">TO DECIDE</span>' : "";
    const ph = PLACEHOLDER[u.sprite || u.id] ? '<span class="ph">placeholder art</span>' : "";
    card.innerHTML = `<img src="${spriteUrl("blue", u.id, state.set)}" alt=""><span class="name">${u.name}</span>${ph}${u.toDecide ? decide : tag}`;
    li.appendChild(card);
    list.appendChild(li);
  }
}

function currentPreview() {
  if (!selected) return null;
  const id = board(selected.side)[selected.key];
  if (!id) return null;
  const def = unitDef(state.set, id);
  const enemySide = enemyOf(selected.side);
  const enemy = board(enemySide);
  const stun = stunsOf(enemySide);
  const picks = pickable(def, enemy, stun);
  const safe = protectedBy(def, enemy, picks, stun);
  // Tapping an ally behind a guard aims the gun down that lane; the guard still takes the first hit.
  const aims = def.id === "gun" ? safe : new Set();
  if (!targetKey || !(picks.has(targetKey) || aims.has(targetKey))) targetKey = spotsInOrder().find(k => picks.has(k)) || null;
  const pv = targetKey ? attackPreview(state.set, def, targetKey, enemy, stun) : { hits: [], notes: [] };
  return { def, enemySide, enemy, picks, safe, aims, ...pv };
}

function renderArena() {
  const pv = currentPreview();
  const roleAt = {};
  if (pv) for (const h of pv.hits) roleAt[h.key] = h;

  // cells
  document.querySelectorAll("#g-cells .cell").forEach(p => {
    const side = p.dataset.side, k = p.dataset.key;
    const occ = board(side)[k];
    let cls = "cell";
    if (!occ && (isHalf(k) || (armed && !isOpen(board(side), k)))) {
      p.setAttribute("class", isHalf(k) ? "cell half-off" : "cell");
      return;
    }
    if (armed) cls += occ ? ` occ-${side}` : " armed-target";
    else if (occ) cls += ` occ-${side}`;
    if (pv && side === pv.enemySide && occ) {
      const h = roleAt[k];
      if (h && h.role === "target") cls += " target";
      else if (h && h.role === "also") cls += " also";
      else if (pv.picks.has(k)) cls += " can-pick";
      else cls += " cant-reach";
    }
    if (selected && selected.side === side && selected.key === k) cls += " selected";
    p.setAttribute("class", cls);
  });

  renderDots(!!armed);

  // sprites and name pills
  const gs = $("g-sprites");
  gs.innerHTML = "";
  for (const side of SIDES) {
    let n = 0;
    for (const k of spotsInOrder()) {
      const id = board(side)[k];
      if (!id) continue;
      n++;
      const g = GEOM[`${side}:${k}`];
      const dim = pv && side === pv.enemySide && !pv.picks.has(k) && !roleAt[k];
      const lifted = drag && drag.from && drag.from.side === side && drag.from.key === k;
      el("image", {
        href: spriteUrl(side, id, state.set), x: g.cx - 80, y: g.feetY - 150, width: 160, height: 150,
        preserveAspectRatio: "xMidYMax meet", class: "sprite" + (dim ? " dim" : "") + (lifted ? " lifted" : ""),
      }, gs);
      const def = unitDef(state.set, id);
      const label = `${n} · ${(def ? def.name : id).toUpperCase()}`;
      const color = side === "blue" ? "#3b82f6" : "#ef4444";
      const name = pill(gs, g.cx, g.feetY - 160, label, color, { h: 28, charW: 10 });
      if (isHalf(k)) {
        // With H12 and H23 both filled these pills lie over the upper unit, so they must not catch taps.
        const guard = pill(gs, g.cx, g.feetY - 187, stunsOf(side)[k] ? "STUNNED · 3/3" : "GUARD · 2 LANES", stunsOf(side)[k] ? "#8b5cf6" : color, { h: 22, charW: 8, cls: "guard-text" });
        for (const n of [name, guard]) n.setAttribute("pointer-events", "none");
      }
    }
  }

  // team counts under the painted team bars
  const gc = $("g-counts");
  gc.innerHTML = "";
  const countPos = { blue: [410, 214], red: [1254, 214] };
  for (const side of SIDES) {
    const n = Object.keys(board(side)).length;
    pill(gc, countPos[side][0], countPos[side][1], `${side.toUpperCase()} · ${n} / 9`, "rgba(18,20,26,.85)",
      { h: 34, charW: 12, stroke: side === "blue" ? "#3b82f6" : "#ef4444", cls: "count-text" });
  }

  // attack line and badges
  const gl = $("g-lines"), gb = $("g-badges");
  gl.innerHTML = "";
  gb.innerHTML = "";
  if (pv && targetKey) {
    const a = GEOM[`${selected.side}:${selected.key}`];
    const mainHit = pv.hits.find(h => h.role === "target");
    const tg = GEOM[`${pv.enemySide}:${mainHit ? mainHit.key : targetKey}`];
    // On a half-tile spot the line ends right at the centre.
    const toHalf = isHalf(mainHit ? mainHit.key : targetKey);
    const ax = a.cx, ay = a.cy - 30, tx = tg.cx, ty = toHalf ? tg.cy : tg.cy - 30;
    const gap = toHalf ? 0 : 40;
    const len = Math.hypot(tx - ax, ty - ay) || 1;
    const ex = tx - (tx - ax) * gap / len, ey = ty - (ty - ay) * gap / len;
    const anyPick = pv.def.pick === "any";
    el("line", {
      x1: ax, y1: ay, x2: ex, y2: ey, stroke: anyPick ? "#8b5cf6" : "#f87171", "stroke-width": 6,
      "stroke-linecap": "round", "stroke-dasharray": anyPick ? "18 12" : "none",
      "marker-end": `url(#${anyPick ? "arrow-purple" : "arrow-red"})`,
    }, gl);

    for (const h of pv.hits) {
      const g = GEOM[`${pv.enemySide}:${h.key}`];
      const bx = g.cx + (pv.enemySide === "red" ? 44 : -44);
      if (h.role === "protected") {
        pill(gb, g.cx, g.cy - 6, "🛡 PROTECTED", "#1d4ed8", { h: 28, charW: 9.5 });
        continue;
      }
      const isT = h.role === "target";
      pill(gb, bx, g.cy - 38, `HIT ${h.hit}%`, isT ? "#2563eb" : "#1d4ed8", { h: 26, charW: 9.5 });
      pill(gb, bx, g.cy - 9, `DMG ${h.dmg}%`, isT ? "#ef4444" : "#f97316", { h: 26, charW: 9.5 });
      let topY = g.feetY - (isHalf(h.key) ? 214 : 192);
      if (h.note) { pill(gb, g.cx, topY, h.note, h.note === "GUARD" ? "#1d4ed8" : "#f59e0b", { h: 26, charW: 9.5 }); topY -= 30; }
      if (h.stun) pill(gb, g.cx, topY, "STUN · 1/3", "#8b5cf6", { h: 26, charW: 9.5 });
    }
  }
  if (pv) for (const k of pv.safe) {
    if (roleAt[k]) continue; // the gun's line still hits this one
    const g = GEOM[`${pv.enemySide}:${k}`];
    pill(gb, g.cx, g.cy - 6, "🛡 PROTECTED", "#2563eb", { h: 28, charW: 9.5 });
  }
}

const laneText = k => (isHalf(k) ? `lanes ${lanesOf(k).join("-")}` : `lane ${parseKey(k).lane}`);
function sideWhere(side, k) {
  if (isHalf(k)) {
    const col = COLS[parseKey(k).ci];
    return `${side === "blue" ? "Blue" : "Red"} · ${col[0].toUpperCase()}${col.slice(1)} row · Lanes ${lanesOf(k).join("-")}`;
  }
  return `${side === "blue" ? "Blue" : "Red"} · ${COLS[parseKey(k).ci]} row · ${laneText(k)}`;
}

function renderInfo() {
  const info = $("info"), sheet = $("sheet");
  const pv = currentPreview();
  if (!pv) {
    info.className = "info empty";
    info.textContent = armed
      ? `Tap a cell to place ${unitDef(state.set, armed).name}.`
      : "Tap a unit on the arena to see who it can hit.";
    sheet.innerHTML = "";
    return;
  }
  const id = board(selected.side)[selected.key];
  const tag = pv.def.pick === "melee" ? '<span class="tag melee">FIRST IN EACH LANE</span>' : '<span class="tag any">ANY ENEMY</span>';
  const target = pv.hits.find(h => h.role === "target");
  const also = pv.hits.filter(h => h.role === "also");
  const nameOf = k => { const d = unitDef(state.set, pv.enemy[k]); return d ? d.name : pv.enemy[k]; };
  const rows = target
    ? `<dt>Target</dt><dd>${nameOf(target.key)} (${laneText(target.key)}, ${COLS[parseKey(target.key).ci]})</dd>
       <dt>Hit</dt><dd>${target.hit}%</dd><dt>Damage</dt><dd>${target.dmg}%</dd>
       <dt>Also hit</dt><dd>${also.length ? also.map(h => `${nameOf(h.key)} ${h.dmg}%`).join(", ") : pv.safe.size ? `None · ${pv.safe.size} unit${pv.safe.size > 1 ? "s" : ""} protected` : "none"}</dd>
       ${state.set === "atlantica" ? `<dt>Stun</dt><dd>${pv.def.magic ? "magic, adds no stun" : "+1 to each unit hit"}</dd>` : ""}`
    : `<dt>Target</dt><dd>No enemy to pick yet</dd>`;
  const notes = pv.notes.length ? `<p class="rule muted">${pv.notes.join(" ")}</p>` : "";
  const guards = isHalf(selected.key) ? `<p class="rule">Guards lanes ${lanesOf(selected.key).join(" and ")} against melee picks. While stunned it doesn't guard.</p>` : "";
  const stunned = !!stunsOf(selected.side)[selected.key];
  const guardTag = !isHalf(selected.key) ? "" : stunned ? ' <span class="tag any">STUNNED · 3/3</span>' : ` <span class="tag guard-${selected.side}">GUARD · 2 LANES</span>`;
  const stunBtn = isHalf(selected.key) ? `<button type="button" data-act="stun">${stunned ? "Clear stun" : "Stun"}</button>` : "";
  const ph = PLACEHOLDER[pv.def.sprite || pv.def.id] ? " (placeholder art)" : "";

  info.className = "info";
  info.innerHTML = `
    <div class="portrait ${selected.side}"><img src="${spriteUrl(selected.side, id, state.set)}" alt=""></div>
    <div class="who">
      <h3>${pv.def.name}${ph}</h3>
      <div class="where">${sideWhere(selected.side, selected.key)}</div>
      ${tag}${guardTag}
      <p class="rule">${pv.def.rule}</p>${guards}${notes}
    </div>
    <div class="turn"><h4>THIS TURN</h4><dl>${rows}</dl></div>
    <div class="info-actions">${stunBtn}<button type="button" class="remove" data-act="remove">Remove</button></div>`;

  sheet.innerHTML = `
    <div class="sheet-head">
      <img src="${spriteUrl(selected.side, id, state.set)}" alt="">
      <div><h3>${pv.def.name}</h3><div class="where">${sideWhere(selected.side, selected.key)}</div>${guardTag}</div>
      <button type="button" class="close" data-act="close" aria-label="Back to the unit list">✕</button>
    </div>
    <dl>${rows}</dl>
    <p class="rule">${pv.def.rule}</p>${guards}${notes}
    ${stunBtn}<button type="button" class="remove" data-act="remove">Remove from board</button>`;
}

// ---------- actions ----------
function commit() { saveState(); render(); }

function place(side, k, id) { board(side)[k] = id; delete stunsOf(side)[k]; }
function removeAt(side, k) {
  delete board(side)[k];
  delete stunsOf(side)[k];
  if (selected && selected.side === side && selected.key === k) selected = null;
}
function moveOrSwap(from, to) {
  if (from.side === to.side && from.key === to.key) return;
  const a = board(from.side)[from.key];
  const b = board(to.side)[to.key];
  board(to.side)[to.key] = a;
  if (b) board(from.side)[from.key] = b; else delete board(from.side)[from.key];
  // Stun goes with the unit, but is only kept on half-tile spots, where it changes the rules.
  const sa = stunsOf(from.side)[from.key], sb = stunsOf(to.side)[to.key];
  delete stunsOf(from.side)[from.key];
  delete stunsOf(to.side)[to.key];
  if (sa && isHalf(to.key)) stunsOf(to.side)[to.key] = true;
  if (sb && isHalf(from.key)) stunsOf(from.side)[from.key] = true;
  if (selected && selected.side === from.side && selected.key === from.key) selected = { ...to };
}
function setArmed(id) {
  armed = armed === id ? null : id;
  const hint = $("hint");
  if (armed) {
    const n = unitDef(state.set, armed).name;
    hint.textContent = `Tap a cell to place ${n} · tap ${n} again to cancel`;
    hint.hidden = false;
  } else hint.hidden = true;
  render();
}

function onCellTap(side, k) {
  if (armed) {
    place(side, k, armed);
    selected = { side, key: k };
    targetKey = null;
    setArmed(armed); // turns it off and renders
    saveState();
    return;
  }
  const occ = board(side)[k];
  const pv = currentPreview();
  if (pv && side === pv.enemySide && (pv.picks.has(k) || pv.aims.has(k)) && k !== targetKey) {
    targetKey = k;
  } else if (occ) {
    if (selected && selected.side === side && selected.key === k) selected = null;
    else { selected = { side, key: k }; targetKey = null; }
  } else {
    selected = null;
  }
  render();
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 1800);
}

// ---------- drag and drop ----------
function cellAt(x, y) {
  const hit = document.elementFromPoint(x, y);
  if (hit && hit.classList && hit.classList.contains("cell")) return { side: hit.dataset.side, key: hit.dataset.key };
  return null;
}
// The spot a unit would land on, or null. The band around a lane line (the middle half of a half-tile
// spot's height) means the half-tile spot; anywhere else means the full tile under the pointer.
function spotAt(x, y, from) {
  if (!hasHalfSpots()) return cellAt(x, y);
  const svg = $("arena"), under = document.elementFromPoint(x, y);
  if (!under || !svg.contains(under)) return null;
  const pt = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  const row = LANES.find(l => pt.y >= ROW_Y[l - 1] && pt.y <= ROW_Y[l]);
  if (!row) return null;
  for (const side of SIDES) for (const col of COLS) {
    const i = COL_LINES[side].order.indexOf(col);
    if (pt.x < xAt(side, i, pt.y) || pt.x > xAt(side, i + 1, pt.y)) continue;
    const halves = HALF_LANES.map(l => ({ k: `${l}-${col}`, g: GEOM[`${side}:${l}-${col}`] }));
    const inBand = halves.find(h => Math.abs(pt.y - h.g.cy) <= (h.g.quad[2][1] - h.g.quad[0][1]) / 4 && canDrop(side, h.k, from));
    if (inBand) return { side, key: inBand.k };
    // A unit already on a half-tile spot can be swapped from anywhere on its spot.
    const filled = halves.find(h => board(side)[h.k] && pt.y >= h.g.quad[0][1] && pt.y <= h.g.quad[2][1]
      && !(from && from.side === side && from.key === h.k));
    if (filled) return { side, key: filled.k };
    return canDrop(side, `${row}-${col}`, from) ? { side, key: `${row}-${col}` } : null;
  }
  return null;
}
function canDrop(side, k, from) {
  return !!board(side)[k] || isOpen(board(side), k, from && from.side === side ? from.key : undefined);
}
// A purple dot on every open half-tile spot, while placing a unit.
function renderDots(show, from) {
  const gd = $("g-dots");
  gd.innerHTML = "";
  if (!show || !hasHalfSpots()) return;
  for (const side of SIDES) for (const k of halfKeys()) {
    if (board(side)[k] || !canDrop(side, k, from)) continue;
    const g = GEOM[`${side}:${k}`];
    el("circle", { cx: g.cx, cy: g.cy, r: 10.5, class: "half-dot" }, gd);
  }
}
function overList(x, y) {
  const r = $("units-panel").getBoundingClientRect();
  return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function startPointer(e, source) {
  if (e.button !== undefined && e.button !== 0) return;
  drag = { source, startX: e.clientX, startY: e.clientY, active: false, pointerId: e.pointerId };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}

function beginDrag() {
  drag.active = true;
  const s = drag.source;
  drag.unit = s.unit || board(s.side)[s.key];
  drag.from = s.unit ? null : { side: s.side, key: s.key };
  const side = drag.from ? drag.from.side : "blue";
  const ghost = document.createElement("img");
  ghost.className = "ghost";
  ghost.src = spriteUrl(side, drag.unit, state.set);
  ghost.alt = "";
  document.body.appendChild(ghost);
  drag.ghost = ghost;
  if (s.cardEl) s.cardEl.classList.add("dragging");
  document.body.classList.add("is-dragging");
  if (armed) setArmed(armed);
  renderArena();
  paintDrag(drag.startX, drag.startY);
}

function paintDrag(x, y) {
  drag.ghost.style.transform = `translate(${x - 48}px, ${y - 80}px)`;
  const over = spotAt(x, y, drag.from);
  const overHalf = over && isHalf(over.key) && !board(over.side)[over.key] ? over : null;
  const closing = overHalf ? lanesOf(over.key).map(l => key(l, parseKey(over.key).ci)) : [];
  const onList = !!drag.from && overList(x, y);
  drag.over = over;
  drag.ghost.style.visibility = overHalf ? "hidden" : ""; // it would cover the spot's label
  drag.onList = onList;
  document.querySelectorAll("#g-cells .cell").forEach(p => {
    const side = p.dataset.side, k = p.dataset.key;
    const isFrom = drag.from && drag.from.side === side && drag.from.key === k;
    const occ = board(side)[k];
    let cls = "cell";
    if (isFrom) cls += onList ? " removing" : ` occ-${side}`;
    else if (over && over.side === side && over.key === k) cls += occ ? " swap-over" : overHalf ? " half-over" : " over";
    else if (isHalf(k) && !occ) cls += " half-off";
    else if (overHalf && side === over.side && closing.includes(k)) cls += " cant-reach";
    else if (canDrop(side, k, drag.from)) cls += occ ? " swap" : " drop";
    p.setAttribute("class", cls);
  });
  renderDots(true, drag.from);
  const panel = $("units-panel");
  panel.classList.toggle("remove-zone", !!drag.from);
  panel.classList.toggle("remove-over", onList);
  const gp = $("g-preview");
  gp.innerHTML = "";
  if (over && !(drag.from && drag.from.side === over.side && drag.from.key === over.key)) {
    const g = GEOM[`${over.side}:${over.key}`];
    el("image", {
      href: spriteUrl(over.side, drag.unit, state.set), x: g.cx - 80, y: g.feetY - 150, width: 160, height: 150,
      preserveAspectRatio: "xMidYMax meet", opacity: 0.5,
    }, gp);
    if (overHalf) pill(gp, g.cx, g.quad[0][1] - 34, `HALF-TILE SPOT · LANES ${lanesOf(over.key).join("-")}`, "#8b5cf6", { h: 28, charW: 10 });
  }
}

function onMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    beginDrag();
  }
  e.preventDefault();
  paintDrag(e.clientX, e.clientY);
}

function endDrag() {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", onCancel);
  document.body.classList.remove("is-dragging");
  const panel = $("units-panel");
  panel.classList.remove("remove-zone", "remove-over");
  document.querySelectorAll(".unit-card.dragging").forEach(c => c.classList.remove("dragging"));
  $("g-preview").innerHTML = "";
  renderDots(false);
}

function onUp(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  endDrag();
  if (!d.active) {
    drag = null;
    const s = d.source;
    if (s.unit) setArmed(s.unit);
    else onCellTap(s.side, s.key);
    return;
  }
  const ghost = d.ghost;
  drag = null;
  if (d.over) {
    if (d.from) moveOrSwap(d.from, d.over);
    else { place(d.over.side, d.over.key, d.unit); selected = { ...d.over }; targetKey = null; }
    ghost.remove();
    commit();
  } else if (d.from && d.onList) {
    removeAt(d.from.side, d.from.key);
    ghost.remove();
    commit();
  } else {
    // dropped outside: slide back, nothing changes
    ghost.classList.add("back");
    setTimeout(() => ghost.remove(), 220);
    render();
  }
}
function onCancel(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  endDrag();
  drag = null;
  if (d.ghost) d.ghost.remove();
  render();
}

// ---------- wiring ----------
function wire() {
  $("unit-list").addEventListener("pointerdown", e => {
    const card = e.target.closest(".unit-card");
    if (!card) return;
    e.preventDefault();
    startPointer(e, { unit: card.dataset.unit, cardEl: card });
  });
  $("unit-list").addEventListener("keydown", e => {
    const card = e.target.closest(".unit-card");
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setArmed(card.dataset.unit); }
  });
  $("g-cells").addEventListener("pointerdown", e => {
    const p = e.target.closest(".cell");
    if (!p) return;
    e.preventDefault();
    if (armed) {
      const spot = spotAt(e.clientX, e.clientY);
      if (spot) onCellTap(spot.side, spot.key);
      return;
    }
    const side = p.dataset.side, k = p.dataset.key;
    if (board(side)[k]) startPointer(e, { side, key: k });
    else onCellTap(side, k);
  });

  document.querySelectorAll(".set-toggle button").forEach(b => b.addEventListener("click", () => {
    if (state.set === b.dataset.set) return;
    state.set = b.dataset.set;
    selected = null; targetKey = null; armed = null; $("hint").hidden = true;
    commit();
  }));
  $("btn-sample").addEventListener("click", () => {
    const s = SAMPLES[state.set];
    for (const side of SIDES) {
      state.boards[state.set][side] = {};
      s[side].forEach((row, li) => row.forEach((id, ci) => { if (id) state.boards[state.set][side][key(li + 1, ci)] = id; }));
    }
    if (hasHalfSpots()) state.stunned = noStuns();
    selected = { side: "blue", key: "1-front" }; targetKey = null;
    closeMenu(); commit();
  });
  $("btn-guard-sample").addEventListener("click", () => {
    state.boards.ideas = { blue: { ...GUARD_SAMPLE.blue }, red: { ...GUARD_SAMPLE.red } };
    state.stunned = noStuns();
    selected = { side: "blue", key: "2-front" }; targetKey = null;
    closeMenu(); commit();
  });
  $("btn-swap").addEventListener("click", () => {
    const b = state.boards[state.set];
    [b.blue, b.red] = [b.red, b.blue];
    if (hasHalfSpots()) state.stunned = { blue: state.stunned.red, red: state.stunned.blue };
    if (selected) selected = { side: enemyOf(selected.side), key: selected.key };
    targetKey = null;
    closeMenu(); commit();
  });
  $("btn-clear").addEventListener("click", () => {
    state.boards[state.set] = { blue: {}, red: {} };
    if (hasHalfSpots()) state.stunned = noStuns();
    selected = null; targetKey = null;
    closeMenu(); commit();
  });
  $("btn-link").addEventListener("click", async () => {
    let hash = `#set=${state.set}&blue=${encodeSide("blue")}&red=${encodeSide("red")}`;
    if (hasHalfSpots()) for (const side of SIDES) {
      const halves = encodeHalves(side);
      if (halves) hash += `&${side}Half=${halves}`;
    }
    const url = location.href.split("#")[0] + hash;
    history.replaceState(null, "", hash);
    try { await navigator.clipboard.writeText(url); toast("Link copied"); }
    catch (_) { toast("Link is in the address bar"); }
    closeMenu();
  });
  $("btn-menu").addEventListener("click", () => {
    const open = !$("actions").classList.contains("open");
    $("actions").classList.toggle("open", open);
    $("btn-menu").setAttribute("aria-expanded", String(open));
  });
  const actOn = e => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "remove" && selected) { removeAt(selected.side, selected.key); commit(); }
    if (b.dataset.act === "stun" && selected) {
      const stun = stunsOf(selected.side);
      if (stun[selected.key]) delete stun[selected.key]; else stun[selected.key] = true;
      commit();
    }
    if (b.dataset.act === "close") { selected = null; render(); }
  };
  $("info").addEventListener("click", actOn);
  $("sheet").addEventListener("click", actOn);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { if (armed) setArmed(armed); selected = null; render(); }
    if ((e.key === "Delete" || e.key === "Backspace") && selected && !e.target.closest("input,textarea")) {
      removeAt(selected.side, selected.key); commit();
    }
  });
  window.addEventListener("hashchange", () => {
    const s = parseHash(location.hash);
    if (s) { state = s; selected = null; targetKey = null; commit(); }
  });
  // phone sideways: crop the arena to the boards
  const mq = window.matchMedia("(max-height: 500px) and (orientation: landscape)");
  const crop = () => $("arena").setAttribute("viewBox", mq.matches ? "150 40 1380 760" : `0 0 ${IMG_W} 941`);
  mq.addEventListener ? mq.addEventListener("change", crop) : mq.addListener(crop);
  crop();
}
function closeMenu() { $("actions").classList.remove("open"); $("btn-menu").setAttribute("aria-expanded", "false"); }

buildArena();
wire();
render();
