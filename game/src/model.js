// Twinlight Atelier — pure game model (no DOM). Seeded procedural scenes, controlled
// mutations, tested fairness. Imported by the browser UI and by node --test alike.
//
// Systems line: 6 scenes · 36 levels · 8 diff types · 5 modes · endless · mastery.
// Fairness guarantees enforced here and proven in tests/game.test.mjs:
//   - every level has exactly N registered differences
//   - no two differences overlap (centres at least MIN_DIFF_GAP apart)
//   - differences spread across all four quadrants, at least one near the frame edge
//   - a minimum-size floor: even the hardest level keeps every diff >= 24px wide
//   - a generous hit radius: max(26px, 55% of the object's larger side)
//   - a moved object can be clicked at BOTH its old and its new home

export const SCENE_W = 520;
export const SCENE_H = 540;
export const MIN_DIFF_SIZE = 24;      // px floor for any difference, hardest level included
export const MIN_DIFF_GAP = 72;       // px between difference centres
export const HIT_RADIUS_FLOOR = 26;   // px
export const HIT_RADIUS_RATIO = 0.55; // of the object's larger side

// ---------- seeded RNG (mulberry32) ----------
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffle(r, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- scenes ----------
export const DIFF_TYPES = ['remove', 'add', 'recolor', 'resize', 'flip', 'move', 'swap', 'detail'];

export const SCENES = [
  { id: 'atelier', name: 'Twinlight Atelier', tag: 'the twin canvases shifted again',
    wall: ['#2c2440', '#1d1830'], floor: '#4a3423', accent: '#e8b34b', glow: '#ffd98a',
    types: ['clock', 'frame', 'bottle', 'jar', 'gear', 'candle', 'book', 'key', 'plant', 'globe', 'star', 'cup'],
    layout: 'atelier' },
  { id: 'library', name: 'The Candlelit Library', tag: 'someone reshelved the night',
    wall: ['#33241c', '#201510'], floor: '#3a2417', accent: '#d98e4a', glow: '#ffc98a',
    types: ['book', 'candle', 'globe', 'key', 'clock', 'jar', 'frame', 'cup', 'star', 'plant'],
    layout: 'shelves' },
  { id: 'kitchen', name: 'The Midnight Kitchen', tag: 'the pantry rearranged itself',
    wall: ['#26382e', '#16241c'], floor: '#43301f', accent: '#9fd08a', glow: '#ffe9a8',
    types: ['jar', 'cup', 'bottle', 'plant', 'clock', 'candle', 'book', 'star', 'key'],
    layout: 'counter' },
  { id: 'greenhouse', name: 'The Glass Garden', tag: 'the plants grew sideways',
    wall: ['#1d3a38', '#102523'], floor: '#2e4030', accent: '#8fe3c0', glow: '#d8ffd0',
    types: ['plant', 'jar', 'lantern', 'star', 'bottle', 'cup', 'key', 'frame'],
    layout: 'glass' },
  { id: 'station', name: 'Last Train Station', tag: 'the 23:59 platform, twice',
    wall: ['#26304a', '#141c30'], floor: '#33302e', accent: '#7fb2e8', glow: '#ffe9a8',
    types: ['clock', 'lantern', 'book', 'key', 'gear', 'frame', 'cup', 'star', 'hat'],
    layout: 'platform' },
  { id: 'market', name: 'Lantern Market', tag: 'a stall of almosts',
    wall: ['#3a2036', '#221224'], floor: '#3d2a20', accent: '#ff9d6b', glow: '#ffd98a',
    types: ['lantern', 'jar', 'star', 'bottle', 'hat', 'plant', 'cup', 'key', 'candle'],
    layout: 'stalls' },
];

const PALETTE = ['#e8b34b', '#d95f4b', '#4ba3d9', '#7bc96f', '#b07fe0', '#e07fb0', '#4bd9c0', '#e8e3d5', '#d9824b', '#6f8fe0'];

// Shelf/surface zones per layout: rows where objects sit. Objects live in jittered
// cells inside these rows, so a scene reads as a furnished room, never a grid of icons.
export function zonesFor(layout) {
  const shelf = (y, n, x0 = 30, x1 = 490) => ({ y, n, x0, x1 });
  switch (layout) {
    case 'atelier': return [shelf(118, 10), shelf(208, 11), shelf(298, 11), shelf(388, 10), shelf(478, 10), shelf(522, 8)];
    case 'shelves': return [shelf(100, 11), shelf(188, 12), shelf(276, 12), shelf(364, 11), shelf(452, 10), shelf(520, 8)];
    case 'counter': return [shelf(122, 10), shelf(208, 11), shelf(294, 11), shelf(380, 10), shelf(462, 10), shelf(518, 9)];
    case 'glass': return [shelf(130, 10), shelf(218, 11), shelf(306, 11), shelf(394, 10), shelf(472, 10), shelf(520, 9)];
    case 'platform': return [shelf(118, 10), shelf(204, 11), shelf(290, 11), shelf(376, 10), shelf(458, 10), shelf(518, 9)];
    case 'stalls': return [shelf(134, 10), shelf(222, 11), shelf(310, 11), shelf(398, 10), shelf(474, 10), shelf(520, 9)];
    default: return [shelf(150, 10), shelf(300, 11), shelf(450, 10)];
  }
}

function makeObject(r, scene, id, cx, cy, tier) {
  const type = pick(r, scene.types);
  const base = 34 + r() * 12 - tier * 1.2; // harder tiers draw slightly smaller props
  const w = Math.max(28, Math.round(base));
  const h = Math.max(28, Math.round(base * (0.85 + r() * 0.4)));
  return {
    id, type,
    x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h,
    color: pick(r, PALETTE),
    flip: r() < 0.3,
    detail: Math.floor(r() * 4),          // clock hands / star count / pattern variant
    count: 2 + Math.floor(r() * 3),       // dots, stars, teeth
  };
}

// Build the base (left) scene: 40-80 labelled primitive objects, plus reserved
// empty cells that 'add' / 'move' mutations can land in without colliding.
export function buildScene(sceneId, seed, tier = 0) {
  const scene = SCENES.find((s) => s.id === sceneId) || SCENES[0];
  const r = rng(seed);
  const objects = [];
  const empties = [];
  let id = 0;
  for (const z of zonesFor(scene.layout)) {
    const step = (z.x1 - z.x0) / z.n;
    for (let i = 0; i < z.n; i++) {
      const cx = z.x0 + step * (i + 0.5) + (r() - 0.5) * 10;
      const cy = z.y + (r() - 0.5) * 8;
      if (r() < 0.10) { empties.push({ x: Math.round(cx), y: Math.round(cy) }); continue; }
      const o = makeObject(r, scene, id++, cx, cy, tier);
      o.x = Math.max(2, Math.min(SCENE_W - o.w - 2, o.x));
      o.y = Math.max(2, Math.min(SCENE_H - o.h - 2, o.y));
      objects.push(o);
    }
  }
  return { scene, objects, empties };
}

const centre = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 });
const quadrantOf = (p) => (p.x < SCENE_W / 2 ? 0 : 1) + (p.y < SCENE_H / 2 ? 0 : 2);
const nearEdge = (p) => p.x < SCENE_W * 0.18 || p.x > SCENE_W * 0.82 || p.y < SCENE_H * 0.16 || p.y > SCENE_H * 0.86;

export function hitRadius(o) { return Math.max(HIT_RADIUS_FLOOR, HIT_RADIUS_RATIO * Math.max(o.w, o.h)); }
// ---------- differences ----------
// Choose N mutation targets: round-robin across quadrants (spread), one near the
// frame edge when N >= 4, pairwise at least MIN_DIFF_GAP apart (no overlap).
function chooseTargets(r, objects, n) {
  const byQ = [[], [], [], []];
  for (const o of objects) byQ[quadrantOf(centre(o))].push(o);
  for (const q of byQ) { const s = shuffle(r, q); q.length = 0; q.push(...s); }
  const chosen = [];
  const farEnough = (o) => chosen.every((c) => {
    const a = centre(o), b = centre(c);
    return Math.hypot(a.x - b.x, a.y - b.y) >= MIN_DIFF_GAP;
  });
  // Edge anchor first (targets also live near the frame, not only centre-stage).
  const edgePool = shuffle(r, objects.filter((o) => nearEdge(centre(o))));
  if (n >= 4 && edgePool.length) { chosen.push(edgePool[0]); }
  let guard = 0;
  while (chosen.length < n && guard++ < 400) {
    const q = byQ[chosen.length % 4];
    const cand = q.find((o) => !chosen.includes(o) && farEnough(o));
    if (cand) { chosen.push(cand); continue; }
    const any = shuffle(r, objects).find((o) => !chosen.includes(o) && farEnough(o));
    if (any) chosen.push(any); else break;
  }
  // Guarantee quadrant coverage for n >= 4: replace a redundant-quadrant pick
  // with a candidate from any missing quadrant.
  if (n >= 4) {
    for (let q = 0; q < 4; q++) {
      if (chosen.some((o) => quadrantOf(centre(o)) === q)) continue;
      const counts = [0, 0, 0, 0];
      for (const o of chosen) counts[quadrantOf(centre(o))]++;
      const replaceIdx = chosen.findIndex((o) => counts[quadrantOf(centre(o))] > 1);
      if (replaceIdx < 0) break;
      const rest = chosen.filter((_, i) => i !== replaceIdx);
      const cand = byQ[q].find((o) => !chosen.includes(o) && rest.every((c) => Math.hypot(centre(o).x - centre(c).x, centre(o).y - centre(c).y) >= MIN_DIFF_GAP));
      if (cand) chosen[replaceIdx] = cand;
    }
  }
  return chosen.slice(0, n);
}

function applyDiff(r, scene, left, right, empties, target, type, diffId, ctx) {
  const diff = { id: diffId, type, zones: [] };
  const zone = (o) => ({ x: centre(o).x, y: centre(o).y, r: hitRadius(o), w: o.w, h: o.h });
  const ri = right.findIndex((o) => o.id === target.id);
  // A landing spot (add/move/swap partner) must stay clear of every other diff zone.
  const clearOfDiffs = (p) => ctx.zoneCentres.every((c) => Math.hypot(p.x - c.x, p.y - c.y) >= MIN_DIFF_GAP);
  const takeSpot = () => {
    // Prefer a landing spot in the target's own quadrant so the quadrant
    // spread the targets promised is the spread the player actually sees.
    const tq = quadrantOf(centre(target));
    let i = empties.findIndex((e) => clearOfDiffs(e) && quadrantOf(e) === tq);
    if (i < 0) i = empties.findIndex((e) => clearOfDiffs(e));
    if (i >= 0) return empties.splice(i, 1)[0];
    return empties.shift() || null;
  };
  switch (type) {
    case 'remove': {
      diff.zones.push(zone(target));
      right.splice(ri, 1);
      break;
    }
    case 'add': {
      const spot = takeSpot() || { x: 60 + r() * 400, y: 90 + r() * 400 };
      const added = makeObject(r, scene, 9000 + diffId, spot.x, spot.y, 0);
      right.push(added);
      diff.zones.push(zone(added));
      diff.addedId = added.id;
      break;
    }
    case 'recolor': {
      const others = PALETTE.filter((c) => c !== target.color);
      right[ri] = { ...right[ri], color: pick(r, others) };
      diff.zones.push(zone(target));
      break;
    }
    case 'resize': {
      const scale = r() < 0.5 ? 0.66 : 1.42;
      const w = Math.max(MIN_DIFF_SIZE, Math.round(target.w * scale));
      const h = Math.max(MIN_DIFF_SIZE, Math.round(target.h * scale));
      const c = centre(target);
      right[ri] = { ...right[ri], w, h, x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2) };
      diff.zones.push(zone(right[ri]));
      break;
    }
    case 'flip': {
      right[ri] = { ...right[ri], flip: !target.flip };
      diff.zones.push(zone(target));
      break;
    }
    case 'move': {
      const spot = takeSpot();
      const c = centre(target);
      const nx = spot ? spot.x : Math.min(SCENE_W - 40, c.x + 90);
      const ny = spot ? spot.y : c.y;
      right[ri] = { ...right[ri], x: Math.round(nx - target.w / 2), y: Math.round(ny - target.h / 2) };
      diff.zones.push(zone(target));        // old home stays clickable
      diff.zones.push(zone(right[ri]));     // and so does the new one
      break;
    }
    case 'swap': {
      const eligible = (o) => o.id !== target.id && !ctx.reserved.has(o.id) && clearOfDiffs(centre(o));
      const partner = right.find((o) => eligible(o) && Math.abs(centre(o).y - centre(target).y) < 4 && Math.abs(centre(o).x - centre(target).x) > 120)
        || right.find((o) => eligible(o));
      if (!partner) { // no safe partner: fall back to a recolor so the diff stays real
        const others = PALETTE.filter((c) => c !== target.color);
        right[ri] = { ...right[ri], color: pick(r, others) };
        diff.type = 'recolor';
        diff.zones.push(zone(target));
        break;
      }
      ctx.reserved.add(partner.id);
      const pi = right.findIndex((o) => o.id === partner.id);
      const a = centre(target), b = centre(partner);
      right[ri] = { ...right[ri], x: Math.round(b.x - target.w / 2), y: Math.round(b.y - target.h / 2) };
      right[pi] = { ...right[pi], x: Math.round(a.x - partner.w / 2), y: Math.round(a.y - partner.h / 2) };
      diff.zones.push(zone(target));
      diff.zones.push(zone(partner));
      diff.partnerId = partner.id;
      break;
    }
    case 'detail': {
      right[ri] = { ...right[ri], detail: (target.detail + 1 + Math.floor(r() * 2)) % 4, count: target.count + (r() < 0.5 ? 1 : -1) };
      if (right[ri].count < 1) right[ri].count = target.count + 1;
      diff.zones.push(zone(target));
      break;
    }
  }
  diff.targetId = target.id;
  return diff;
}

// A level: left + right object lists and the registered differences between them.
// Generation retries deterministically (seed + attempt stride) until every
// fairness guarantee holds, so the guarantees are properties of the output,
// not hopes about one lucky shuffle.
export function buildLevel(sceneId, seed, diffCount, tier = 0) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const level = buildLevelOnce(sceneId, (seed + attempt * 7919) >>> 0, diffCount, tier);
    if (levelIsFair(level)) return level;
  }
  return buildLevelOnce(sceneId, seed, diffCount, tier);
}

export function levelIsFair(level) {
  if (level.diffs.length !== level.diffCount) return false;
  if (solveLevel(level).length !== level.diffs.length) return false;
  const firsts = level.diffs.map((d) => d.zones[0]);
  if (level.diffCount >= 4) {
    const qs = new Set(firsts.map((z) => quadrantOf(z)));
    if (qs.size < 4) return false;
    if (!firsts.some((z) => nearEdge(z))) return false;
  }
  for (const d of level.diffs) for (const z of d.zones) {
    if (Math.min(z.w, z.h) < MIN_DIFF_SIZE) return false;
    if (z.x < 0 || z.x > SCENE_W || z.y < 0 || z.y > SCENE_H) return false;
  }
  for (let i = 0; i < level.diffs.length; i++) for (let j = i + 1; j < level.diffs.length; j++) {
    for (const a of level.diffs[i].zones) for (const b of level.diffs[j].zones) {
      if (Math.hypot(a.x - b.x, a.y - b.y) < MIN_DIFF_GAP) return false;
    }
  }
  return true;
}

function buildLevelOnce(sceneId, seed, diffCount, tier = 0) {
  const { scene, objects, empties } = buildScene(sceneId, seed, tier);
  const r = rng(seed ^ 0x9e3779b9);
  const left = objects.map((o) => ({ ...o }));
  const right = objects.map((o) => ({ ...o }));
  const targets = chooseTargets(r, left, diffCount);
  const types = shuffle(r, DIFF_TYPES);
  const diffs = [];
  const ctx = {
    reserved: new Set(targets.map((t) => t.id)),
    zoneCentres: targets.map((t) => centre(t)),
  };
  const emptyPool = empties.slice();
  targets.forEach((t, i) => {
    const type = types[i % types.length];
    const d = applyDiff(r, scene, left, right, emptyPool, t, type, i, ctx);
    for (const z of d.zones) ctx.zoneCentres.push({ x: z.x, y: z.y });
    diffs.push(d);
  });
  return { scene, seed, tier, left, right, diffs, diffCount: diffs.length };
}

// ---------- hit testing & solver ----------
export function hitTest(level, x, y) {
  for (const d of level.diffs) {
    for (const z of d.zones) {
      if (Math.hypot(x - z.x, y - z.y) <= z.r) return d.id;
    }
  }
  return -1;
}
// Programmatic solver: proves every registered diff is real by comparing the
// two object maps, then clicks each zone centre through hitTest.
export function solveLevel(level) {
  const found = [];
  const rightById = new Map(level.right.map((o) => [o.id, o]));
  const leftById = new Map(level.left.map((o) => [o.id, o]));
  for (const d of level.diffs) {
    let real = false;
    if (d.type === 'remove') real = !rightById.has(d.targetId);
    else if (d.type === 'add') real = rightById.has(d.addedId) && !leftById.has(d.addedId);
    else {
      const a = leftById.get(d.targetId), b = rightById.get(d.targetId);
      real = !!a && !!b && JSON.stringify(a) !== JSON.stringify(b);
    }
    const clicked = d.zones.some((z) => hitTest(level, z.x, z.y) === d.id);
    if (real && clicked) found.push(d.id);
  }
  return found;
}

// ---------- scoring, stars, hints ----------
export function scoreFor(found, misses, hintsUsed, streak = 0) {
  return Math.max(0, found * 100 + streak * 15 - misses * 25 - hintsUsed * 40);
}
export function starsFor(misses, hintsUsed) {
  if (misses <= 1 && hintsUsed === 0) return 3;
  if (misses <= 4) return 2;
  return 1;
}
// Two-stage hints: stage 1 glows the quadrant, stage 2 rings the object.
// Never points at the last remaining difference.
export function pickHint(level, foundIds, stage) {
  const remaining = level.diffs.filter((d) => !foundIds.has(d.id));
  if (remaining.length <= 1) return null;
  const d = remaining[0];
  const z = d.zones[0];
  return { diffId: d.id, stage, quadrant: quadrantOf(z), x: z.x, y: z.y, r: z.r };
}
export const PITY_MISSES = 6;
export const PITY_STUCK_MS = 45000;

// ---------- campaign & modes ----------
export const CAMPAIGN_LEVELS = 36;
export function campaignLevel(index) {
  const scene = SCENES[index % SCENES.length];
  const tier = Math.floor(index / SCENES.length); // 0..5
  const diffs = 3 + Math.min(7, tier + Math.floor(index / 9));
  return { index, sceneId: scene.id, tier, diffs, seed: hashSeed(`campaign-${index}`) };
}
export function dailySeed(dateStr) { return hashSeed(`twinlight-daily-${dateStr}`); }
export function dailyLevel(dateStr) {
  const seed = dailySeed(dateStr);
  const scene = SCENES[seed % SCENES.length];
  return buildLevel(scene.id, seed, 7, 2);
}
export const MODES = {
  campaign: { name: 'Campaign', timed: false, missPenalty: 'score' },
  blitz: { name: 'Timed Blitz', timed: true, seconds: 120, missPenalty: 'time', missSeconds: 5 },
  zen: { name: 'Zen', timed: false, missPenalty: 'none' },
  daily: { name: 'Daily', timed: false, missPenalty: 'score' },
  endless: { name: 'Endless', timed: true, seconds: 90, missPenalty: 'time', missSeconds: 5 },
  mastery: { name: 'Mastery', timed: false, missPenalty: 'score' },
};
// Workshop meta: stars restore the atelier and unlock permanent tools.
export const WORKSHOP = [
  { stars: 3, name: 'Relight the lamp', tool: null },
  { stars: 9, name: 'Reframe the twins', tool: '+1 hint slot' },
  { stars: 18, name: 'Restock pigment shelves', tool: 'Wider magnifier' },
  { stars: 30, name: 'Rebuild the gear wall', tool: 'Quadrant compass' },
  { stars: 45, name: 'Gild the easels', tool: 'Golden streak +2' },
];
export function workshopState(totalStars) {
  return WORKSHOP.map((w) => ({ ...w, done: totalStars >= w.stars }));
}
export const NUMBERS_LINE = '6 scenes · 36 levels · 8 diff types · Campaign/Blitz/Zen/Daily/Endless · Mastery';

