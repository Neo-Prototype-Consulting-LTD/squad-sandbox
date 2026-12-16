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

// Short codes for shared links.
const CODE = { spear: "s", sword: "w", axe: "a", bow: "b", gun: "g", cannon: "c", healer: "h", wizard: "z", bard: "d", shield: "p", lance: "l", dualaxes: "x", dualswords: "v", assassin: "n", mage: "m" };
const FROM_CODE = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]));

// ---------- state ----------
// state.boards[set][side]["lane-col"] = unit id
let state = loadState();
let selected = null;   // { side, key } of the attacker being looked at
let targetKey = null;  // key on the enemy side
let armed = null;      // unit id armed for tap-to-place
let drag = null;

function emptyBoards() { return { atlantica: { blue: {}, red: {} }, ideas: { blue: {}, red: {} } }; }

function loadState() {
  const fromHash = parseHash(location.hash);
  if (fromHash) return fromHash;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.boards && UNITS[saved.set]) return saved;
  } catch (_) { /* ignore */ }
  return { set: "atlantica", boards: emptyBoards() };
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* storage may be off */ }
}
const board = side => state.boards[state.set][side];
function keysInOrder() { return LANES.flatMap(l => COLS.map(c => `${l}-${c}`)); }

function encodeSide(side) {
  return keysInOrder().map(k => (board(side)[k] ? CODE[board(side)[k]] : ".")).join("");
}
function parseHash(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const set = p.get("set");
  if (!UNITS[set] || !p.has("blue") || !p.has("red")) return null;
  const boards = emptyBoards();
  for (const side of SIDES) {
    const s = p.get(side);
    keysInOrder().forEach((k, i) => {
      const id = FROM_CODE[s[i]];
      if (id && unitDef(set, id)) boards[set][side][k] = id;
    });
  }
  return { set, boards };
}

// ---------- attack rules ----------
const enemyOf = side => (side === "blue" ? "red" : "blue");
const parseKey = k => { const [l, c] = k.split("-"); return { lane: +l, ci: COLS.indexOf(c) }; };
const key = (lane, ci) => `${lane}-${COLS[ci]}`;
const inBoard = (lane, ci) => lane >= 1 && lane <= 3 && ci >= 0 && ci <= 2;

function pickable(def, enemy) {
  const out = new Set();
  if (def.pick === "melee") {
    for (const lane of LANES) {
      for (let ci = 0; ci < 3; ci++) if (enemy[key(lane, ci)]) { out.add(key(lane, ci)); break; }
    }
  } else {
    for (const k of Object.keys(enemy)) out.add(k);
  }
  return out;
}

// Units in front of this cell in its lane (empty cells don't count).
const depth = (enemy, lane, ci) => [0, 1, 2].filter(i => i < ci && enemy[key(lane, i)]).length;
const FALL_HIT = [100, 80, 60], FALL_DMG = [100, 90, 80];

// Returns { hits: [{key, role, hit, dmg, note}], notes: [] }
function attackPreview(set, def, tKey, enemy) {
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
  const guardCheck = () => {
    // A sword + shield right in front of a direct target takes the hit.
    if (t.ci > 0 && enemy[key(t.lane, t.ci - 1)] === "shield") return key(t.lane, t.ci - 1);
    return null;
  };
  switch (def.id) {
    case "spear": {
      add(tKey, "target", 100, 100);
      const b = behind(t.lane, t.ci);
      if (b) add(b, "also", 50, 50);
      break;
    }
    case "axe":
      add(tKey, "target", 100, 100);
      for (const l of [t.lane - 1, t.lane + 1]) if (inBoard(l, t.ci)) add(key(l, t.ci), "also", 50, 50);
      break;
    case "shield":
      add(tKey, "target", 100, 100);
      break;
    case "lance": {
      add(tKey, "target", 100, 100);
      const b = behind(t.lane, t.ci);
      if (enemy[tKey] === "spear") notes.push("No push: a lance can't push a spear.");
      else if (!b) notes.push("No push: the target is already in the back row.");
      else if (enemy[b]) notes.push("No push: someone stands right behind the target.");
      else { hits[0].note = "PUSHED BACK 1"; notes.push("The target is pushed back 1 slot."); }
      break;
    }
    case "bow": {
      const d = depth(enemy, t.lane, t.ci);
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
      const inLane = [0, 1, 2].filter(i => enemy[key(t.lane, i)]);
      inLane.forEach((ci, n) => add(key(t.lane, ci), ci === t.ci ? "target" : "also", 100, n === 0 ? 100 : 50));
      notes.push("Same as the Atlantica gun. Hit 100% is a proposal; the 50% behind comes from an older guide.");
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
  const picks = pickable(def, enemy);
  if (!targetKey || !picks.has(targetKey)) targetKey = keysInOrder().find(k => picks.has(k)) || null;
  const pv = targetKey ? attackPreview(state.set, def, targetKey, enemy) : { hits: [], notes: [] };
  return { def, enemySide, enemy, picks, ...pv };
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

  // sprites and name pills
  const gs = $("g-sprites");
  gs.innerHTML = "";
  for (const side of SIDES) {
    let n = 0;
    for (const k of keysInOrder()) {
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
      pill(gs, g.cx, g.feetY - 160, label, side === "blue" ? "#3b82f6" : "#ef4444", { h: 28, charW: 10 });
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
    const ax = a.cx, ay = a.cy - 30, tx = tg.cx, ty = tg.cy - 30;
    const len = Math.hypot(tx - ax, ty - ay) || 1;
    const ex = tx - (tx - ax) * 40 / len, ey = ty - (ty - ay) * 40 / len;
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
      let topY = g.feetY - 192;
      if (h.note) { pill(gb, g.cx, topY, h.note, h.note === "GUARD" ? "#1d4ed8" : "#f59e0b", { h: 26, charW: 9.5 }); topY -= 30; }
      if (h.stun) pill(gb, g.cx, topY, "STUN · 1/3", "#8b5cf6", { h: 26, charW: 9.5 });
    }
  }
}

function sideWhere(side, k) {
  const { lane, ci } = parseKey(k);
  return `${side === "blue" ? "Blue" : "Red"} · ${COLS[ci]} row · lane ${lane}`;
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
    ? `<dt>Target</dt><dd>${nameOf(target.key)} (lane ${parseKey(target.key).lane}, ${COLS[parseKey(target.key).ci]})</dd>
       <dt>Hit</dt><dd>${target.hit}%</dd><dt>Damage</dt><dd>${target.dmg}%</dd>
       <dt>Also hit</dt><dd>${also.length ? also.map(h => `${nameOf(h.key)} ${h.dmg}%`).join(", ") : "none"}</dd>
       ${state.set === "atlantica" ? `<dt>Stun</dt><dd>${pv.def.magic ? "magic, adds no stun" : "+1 to each unit hit"}</dd>` : ""}`
    : `<dt>Target</dt><dd>No enemy to pick yet</dd>`;
  const notes = pv.notes.length ? `<p class="rule muted">${pv.notes.join(" ")}</p>` : "";
  const ph = PLACEHOLDER[pv.def.sprite || pv.def.id] ? " (placeholder art)" : "";

  info.className = "info";
  info.innerHTML = `
    <div class="portrait ${selected.side}"><img src="${spriteUrl(selected.side, id, state.set)}" alt=""></div>
    <div class="who">
      <h3>${pv.def.name}${ph}</h3>
      <div class="where">${sideWhere(selected.side, selected.key)}</div>
      ${tag}
      <p class="rule">${pv.def.rule}</p>${notes}
    </div>
    <div class="turn"><h4>THIS TURN</h4><dl>${rows}</dl></div>
    <div class="info-actions"><button type="button" class="remove" data-act="remove">Remove</button></div>`;

  sheet.innerHTML = `
    <div class="sheet-head">
      <img src="${spriteUrl(selected.side, id, state.set)}" alt="">
      <div><h3>${pv.def.name}</h3><div class="where">${sideWhere(selected.side, selected.key)}</div></div>
      <button type="button" class="close" data-act="close" aria-label="Back to the unit list">✕</button>
    </div>
    <dl>${rows}</dl>
    <p class="rule">${pv.def.rule}</p>${notes}
    <button type="button" class="remove" data-act="remove">Remove from board</button>`;
}

// ---------- actions ----------
function commit() { saveState(); render(); }

function place(side, k, id) { board(side)[k] = id; }
function removeAt(side, k) {
  delete board(side)[k];
  if (selected && selected.side === side && selected.key === k) selected = null;
}
function moveOrSwap(from, to) {
  if (from.side === to.side && from.key === to.key) return;
  const a = board(from.side)[from.key];
  const b = board(to.side)[to.key];
  board(to.side)[to.key] = a;
  if (b) board(from.side)[from.key] = b; else delete board(from.side)[from.key];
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
  if (pv && side === pv.enemySide && pv.picks.has(k) && k !== targetKey) {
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
  const over = cellAt(x, y);
  const onList = !!drag.from && overList(x, y);
  drag.over = over;
  drag.onList = onList;
  document.querySelectorAll("#g-cells .cell").forEach(p => {
    const side = p.dataset.side, k = p.dataset.key;
    const isFrom = drag.from && drag.from.side === side && drag.from.key === k;
    const occ = board(side)[k];
    let cls = "cell";
    if (isFrom) cls += onList ? " removing" : ` occ-${side}`;
    else if (over && over.side === side && over.key === k) cls += occ ? " swap-over" : " over";
    else cls += occ ? " swap" : " drop";
    p.setAttribute("class", cls);
  });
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
    const side = p.dataset.side, k = p.dataset.key;
    if (board(side)[k] && !armed) startPointer(e, { side, key: k });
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
    selected = { side: "blue", key: "1-front" }; targetKey = null;
    closeMenu(); commit();
  });
  $("btn-swap").addEventListener("click", () => {
    const b = state.boards[state.set];
    [b.blue, b.red] = [b.red, b.blue];
    if (selected) selected = { side: enemyOf(selected.side), key: selected.key };
    targetKey = null;
    closeMenu(); commit();
  });
  $("btn-clear").addEventListener("click", () => {
    state.boards[state.set] = { blue: {}, red: {} };
    selected = null; targetKey = null;
    closeMenu(); commit();
  });
  $("btn-link").addEventListener("click", async () => {
    const hash = `#set=${state.set}&blue=${encodeSide("blue")}&red=${encodeSide("red")}`;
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
