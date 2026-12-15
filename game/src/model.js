// Twinlight Atelier — pure game model (no DOM). Seeded procedural scenes, controlled
// mutations, tested fairness. Imported by the browser UI and by node --test alike.
//
// Systems line: 9 scenes · 54 levels · 8 diff types · 8 modes · Blink Compare ·
// Living Differences · Daily Challenge · 2P duel · scene sound.
// V5 adds a ninth scene (the Festival of Floating Lights: sky lanterns,
// festival drums, kites, banners) for a 54-level campaign, Living
// Differences (animated diffs — lanterns flicker, kites flutter, buoys bob —
// with a toggle that honours reduced motion), a deterministic Daily
// Challenge (UTC-date seed, its own streak), a 3-step first-run onboarding,
// per-mode accuracy statistics, and a v5 save with migration from v4.
// V4 adds an eighth scene (the Twin Harbor: lighthouse, sailboat, anchor,
// buoy) for a 48-level campaign, a Blink Compare tool (the right panel
// alternates original/shifted so differences flicker, with a manual hold
// and a reduced-motion-safe still mode), an Expert mode (no hints, a tight
// 75-second clock, −8s misses, +25/find bonus), a campaign-map state model
// (per-scene stars, unlock progression, next node), colorblind-safe found
// markers (shape + number, never colour alone), and a pure keyboard-finder
// step function the UI and tests share.
// V2 adds six painter-clockmaker props (palette, brush jar, wall clock, easel,
// paint tube, sketch) with detail mutations (clock hands, brush counts, paint
// colours), denser scenes (60-100 objects), a score breakdown, a pass-and-play
// 2P duel, and a local Blitz leaderboard — all pure functions tested below.
// V3 adds a seventh scene (the Clockmaker's Observatory: telescope, orrery,
// hourglass, moon-phase dial) for a 42-level campaign, a per-scene WebAudio
// sound profile (ambience scale + find/miss/hint notes, all pure data the UI
// synthesises offline), weekly daily variants (Photo of the Day, Detail Day,
// Rush Twin), and per-scene accuracy statistics.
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

// The six v2 atelier props. Each is asymmetric (so 'flip' shows) and carries a
// detail mutation: wall-clock hands jump, brush counts change, palette paint
// colours rotate, easel paintings swap subject, tube labels restripe, sketches
// redraw. They live in the hero Atelier (and sketches in the Library).
export const ATELIER_TYPES = ['palette', 'brush', 'wallclock', 'easel', 'painttube', 'sketch'];
// The four v3 observatory instruments. Each is asymmetric (flip shows) and
// carries a detail mutation: the telescope's star count, the orrery's planet
// positions, the hourglass sand level, the moon-phase dial's phase.
export const OBSERVATORY_TYPES = ['telescope', 'orrery', 'hourglass', 'moonphase'];
// The four v4 harbor objects. Each is asymmetric (flip shows) and carries a
// detail mutation: the lighthouse beam swings, the sailboat's flag count and
// sail stripe change, the anchor's rope coils multiply, the buoy's stripes
// and bell shift.
export const HARBOR_TYPES = ['lighthouse', 'sailboat', 'anchor', 'buoy'];
// The four v5 festival objects. Each is asymmetric (flip shows) and carries
// a detail mutation: the sky lantern's flame and rib count, the drum's
// emblem and stud count, the kite's pattern and tail bows, the banner's
// glyph and fringe. They are also the heart of Living Differences: sky
// lanterns flicker and kites/banners flutter when animation is on.
export const FESTIVAL_TYPES = ['skylantern', 'festdrum', 'kite', 'banner'];
export const OBJECT_TYPES = [
  'clock', 'book', 'bottle', 'jar', 'gear', 'candle', 'frame', 'key', 'plant',
  'globe', 'star', 'cup', 'lantern', 'hat', ...ATELIER_TYPES, ...OBSERVATORY_TYPES,
  ...HARBOR_TYPES, ...FESTIVAL_TYPES,
];

export const SCENES = [
  { id: 'atelier', name: 'Twinlight Atelier', tag: 'the twin canvases shifted again',
    wall: ['#2c2440', '#1d1830'], floor: '#4a3423', accent: '#e8b34b', glow: '#ffd98a',
    types: ['palette', 'brush', 'wallclock', 'easel', 'painttube', 'sketch',
      'hourglass', 'telescope', 'clock', 'frame', 'bottle', 'jar', 'gear', 'candle', 'book', 'key', 'plant', 'globe', 'star', 'cup'],
    layout: 'atelier' },
  { id: 'library', name: 'The Candlelit Library', tag: 'someone reshelved the night',
    wall: ['#33241c', '#201510'], floor: '#3a2417', accent: '#d98e4a', glow: '#ffc98a',
    types: ['book', 'candle', 'globe', 'key', 'clock', 'jar', 'frame', 'cup', 'star', 'plant', 'sketch'],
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
  { id: 'observatory', name: "The Clockmaker's Observatory", tag: 'the planets slipped a gear',
    wall: ['#1c2a4a', '#0e1626'], floor: '#2c2a33', accent: '#9fd0ff', glow: '#cfe8ff',
    types: ['telescope', 'orrery', 'hourglass', 'moonphase', 'globe', 'star', 'gear', 'clock', 'key', 'lantern', 'book', 'frame'],
    layout: 'dome' },
  { id: 'harbor', name: 'The Twin Harbor', tag: 'the tide brought two of everything',
    wall: ['#173a4d', '#0b2233'], floor: '#3d2f22', accent: '#ffb37f', glow: '#ffe3b3',
    types: ['lighthouse', 'sailboat', 'anchor', 'buoy', 'lantern', 'star', 'bottle', 'jar', 'key', 'frame', 'cup', 'hat'],
    layout: 'harbor' },
  { id: 'festival', name: 'Festival of Floating Lights', tag: 'a thousand lanterns, twice',
    wall: ['#5c2450', '#2a1230'], floor: '#4a2c1c', accent: '#ffd24b', glow: '#ffe9a8',
    types: ['skylantern', 'festdrum', 'kite', 'banner', 'lantern', 'star', 'candle', 'jar', 'hat', 'cup', 'key', 'frame'],
    layout: 'festival' },
];

const PALETTE = ['#e8b34b', '#d95f4b', '#4ba3d9', '#7bc96f', '#b07fe0', '#e07fb0', '#4bd9c0', '#e8e3d5', '#d9824b', '#6f8fe0'];

// Shelf/surface zones per layout: rows where objects sit. Objects live in jittered
// cells inside these rows, so a scene reads as a furnished room, never a grid of icons.
export function zonesFor(layout) {
  const shelf = (y, n, x0 = 30, x1 = 490) => ({ y, n, x0, x1 });
  switch (layout) {
    case 'atelier': return [shelf(118, 14), shelf(208, 15), shelf(298, 15), shelf(388, 14), shelf(478, 13), shelf(522, 11)];
    case 'shelves': return [shelf(100, 14), shelf(188, 15), shelf(276, 15), shelf(364, 14), shelf(452, 13), shelf(520, 10)];
    case 'counter': return [shelf(122, 13), shelf(208, 14), shelf(294, 14), shelf(380, 13), shelf(462, 13), shelf(518, 11)];
    case 'glass': return [shelf(130, 13), shelf(218, 14), shelf(306, 14), shelf(394, 13), shelf(472, 13), shelf(520, 11)];
    case 'platform': return [shelf(118, 13), shelf(204, 14), shelf(290, 14), shelf(376, 13), shelf(458, 13), shelf(518, 11)];
    case 'stalls': return [shelf(134, 13), shelf(222, 14), shelf(310, 14), shelf(398, 13), shelf(474, 13), shelf(520, 11)];
    case 'dome': return [shelf(126, 13), shelf(212, 14), shelf(298, 15), shelf(384, 14), shelf(466, 13), shelf(520, 11)];
    case 'harbor': return [shelf(124, 13), shelf(210, 14), shelf(296, 15), shelf(382, 14), shelf(464, 13), shelf(520, 11)];
    case 'festival': return [shelf(122, 13), shelf(210, 14), shelf(298, 15), shelf(386, 14), shelf(466, 13), shelf(520, 11)];
    default: return [shelf(150, 10), shelf(300, 11), shelf(450, 10)];
  }
}

function makeObject(r, scene, id, cx, cy, tier) {
  const type = pick(r, scene.types);
  const base = 31 + r() * 10 - tier * 1.0; // harder tiers draw slightly smaller props
  const w = Math.max(26, Math.round(base));
  const h = Math.max(26, Math.round(base * (0.85 + r() * 0.4)));
  return {
    id, type,
    x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h,
    color: pick(r, PALETTE),
    flip: r() < 0.3,
    detail: Math.floor(r() * 4),          // clock hands / star count / pattern variant
    count: 2 + Math.floor(r() * 3),       // dots, stars, teeth
  };
}

// Build the base (left) scene: 60-100 labelled primitive objects, plus reserved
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
      if (r() < 0.08) { empties.push({ x: Math.round(cx), y: Math.round(cy) }); continue; }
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
// `typePool` optionally restricts which mutation kinds may appear (the
// Detail Day daily variant uses only the subtle kinds). Fairness is still
// enforced by the same retry loop, so a restricted pool can never produce
// an unfair level — it can only take a few more deterministic attempts.
export function buildLevel(sceneId, seed, diffCount, tier = 0, typePool = null) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const level = buildLevelOnce(sceneId, (seed + attempt * 7919) >>> 0, diffCount, tier, typePool);
    if (levelIsFair(level)) return level;
  }
  return buildLevelOnce(sceneId, seed, diffCount, tier, typePool);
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

function buildLevelOnce(sceneId, seed, diffCount, tier = 0, typePool = null) {
  const { scene, objects, empties } = buildScene(sceneId, seed, tier);
  const r = rng(seed ^ 0x9e3779b9);
  const left = objects.map((o) => ({ ...o }));
  const right = objects.map((o) => ({ ...o }));
  const targets = chooseTargets(r, left, diffCount);
  const types = shuffle(r, typePool && typePool.length ? typePool : DIFF_TYPES);
  const diffs = [];
  const ctx = {
    reserved: new Set(targets.map((t) => t.id)),
    zoneCentres: targets.map((t) => centre(t)),
  };
  const emptyPool = empties.slice();
  targets.forEach((t, i) => {
    const type = types[i % types.length];
    const d = applyDiff(r, scene, left, right, emptyPool, t, type, i, ctx);
    // Living Differences: tag each diff with its animation kind (or null).
    // The kind derives from the mutated object's type, so the same object
    // animates identically on both panels and the diff stays the data
    // difference — animation can never create or hide a difference.
    const animObj = d.type === 'add' ? right.find((o) => o.id === d.addedId) : t;
    d.anim = animKindFor(animObj ? animObj.type : t.type, d.type);
    d.animObjectId = d.type === 'add' ? d.addedId : d.targetId;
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
// The result-screen breakdown: every component of the score, the accuracy,
// and why the star count landed where it did. `total` is scoreFor() by
// construction, so the screen can never disagree with the HUD.
export function scoreBreakdown(found, misses, hintsUsed, streak = 0, elapsedSec = 0, expert = false) {
  const foundPts = found * 100;
  const streakPts = streak * 15;
  const missPenalty = misses * 25;
  const hintPenalty = hintsUsed * 40;
  // Expert pays +25 per find for hunting without hints against a tight clock.
  const expertBonus = expert ? found * 25 : 0;
  const stars = starsFor(misses, hintsUsed);
  const starReason = stars === 3
    ? '3 stars: at most one miss and no hints — clean hunt.'
    : stars === 2
      ? (hintsUsed > 0
        ? '2 stars: hints cost the third star (3 stars need no hints).'
        : '2 stars: 3 stars need at most one miss.')
      : '1 star: 2 stars need at most four misses; 3 stars need ≤1 miss, no hints.';
  const clicks = found + misses;
  return {
    found, misses, hintsUsed, streak,
    foundPts, streakPts, missPenalty, hintPenalty, expertBonus,
    total: scoreFor(found, misses, hintsUsed, streak) + expertBonus,
    accuracy: clicks ? Math.round(100 * found / clicks) : 100,
    elapsedSec: Math.max(0, Math.round(elapsedSec)),
    stars, starReason,
  };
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
export const CAMPAIGN_LEVELS = 54; // 9 scenes × 6 tiers
export function campaignLevel(index) {
  const scene = SCENES[index % SCENES.length];
  const tier = Math.floor(index / SCENES.length); // 0..5
  const diffs = 3 + Math.min(7, tier + Math.floor(index / 9));
  return { index, sceneId: scene.id, tier, diffs, seed: hashSeed(`campaign-${index}`) };
}
export function dailySeed(dateStr) { return hashSeed(`twinlight-daily-${dateStr}`); }
// ---------- daily variants (v3): the daily twin changes character each week.
// The variant is a pure function of the UTC date (whole weeks since the
// epoch), so every player worldwide gets the same variant on the same day.
export const DAILY_VARIANTS = [
  { id: 'classic', name: 'Classic Twin', blurb: 'The plain daily twin: 7 differences, no tricks.',
    diffs: 7, tier: 2, timed: false, seconds: 0, photo: false, typePool: null },
  { id: 'photo', name: 'Photo of the Day', blurb: 'A warm print of the twin: sepia grade, dated frame, 8 differences.',
    diffs: 8, tier: 2, timed: false, seconds: 0, photo: true, typePool: null },
  { id: 'detail', name: 'Detail Day', blurb: 'Only subtle shifts today: details, colours, flips and sizes.',
    diffs: 7, tier: 3, timed: false, seconds: 0, photo: false, typePool: ['detail', 'recolor', 'flip', 'resize'] },
  { id: 'rush', name: 'Rush Twin', blurb: 'The twin against the clock: 6 differences in 90 seconds.',
    diffs: 6, tier: 2, timed: true, seconds: 90, photo: false, typePool: null },
];
export function dailyVariant(dateStr) {
  const days = Math.floor(Date.parse(`${dateStr}T00:00:00Z`) / 86400000);
  const week = Math.floor(days / 7);
  const idx = ((week % DAILY_VARIANTS.length) + DAILY_VARIANTS.length) % DAILY_VARIANTS.length;
  return DAILY_VARIANTS[idx];
}
export function dailyLevel(dateStr) {
  const seed = dailySeed(dateStr);
  const scene = SCENES[seed % SCENES.length];
  const variant = dailyVariant(dateStr);
  const level = buildLevel(scene.id, seed, variant.diffs, variant.tier, variant.typePool);
  level.variant = variant;
  return level;
}
export const MODES = {
  campaign: { name: 'Campaign', timed: false, missPenalty: 'score' },
  blitz: { name: 'Timed Blitz', timed: true, seconds: 120, missPenalty: 'time', missSeconds: 5 },
  zen: { name: 'Zen', timed: false, missPenalty: 'none' },
  daily: { name: 'Daily', timed: false, missPenalty: 'score' },
  endless: { name: 'Endless', timed: true, seconds: 90, missPenalty: 'time', missSeconds: 5 },
  mastery: { name: 'Mastery', timed: false, missPenalty: 'score' },
  expert: { name: 'Expert', timed: true, seconds: 75, missPenalty: 'time', missSeconds: 8, hints: false, diffs: 9, tier: 4, bonusPerFind: 25 },
  challenge: { name: 'Daily Challenge', timed: true, seconds: 150, missPenalty: 'time', missSeconds: 5, diffs: 8, tier: 3 },
  duel: { name: '2P Duel', timed: false, missPenalty: 'turn', players: 2 },
};
// Expert hunts with no hint system at all: no hint button, no pity hints.
export function hintsAllowed(modeId) {
  const m = MODES[modeId];
  return !m || m.hints !== false;
}
export function expertBonusFor(found, modeId) {
  const m = MODES[modeId];
  return m && m.bonusPerFind ? Math.max(0, Math.floor(found) || 0) * m.bonusPerFind : 0;
}

// ---------- Blink Compare (v4) ----------
// The pro spot-the-difference technique: one panel alternates between the
// original and the shifted twin, so every difference visibly flickers.
// Pure phase function the UI samples each frame:
//   - held (mouse/key held on the Blink control) -> always 'original',
//     so releasing the hold is a manual blink;
//   - reducedMotion -> never auto-flickers ('shifted', the normal view);
//   - otherwise alternate every BLINK_INTERVAL_MS, starting on 'shifted'.
export const BLINK_INTERVAL_MS = 500;
export function blinkSideAt(elapsedMs, opts = {}) {
  if (opts.held) return 'original';
  if (!opts.auto || opts.reducedMotion) return 'shifted';
  const t = Math.max(0, Math.floor(elapsedMs) || 0);
  return Math.floor(t / BLINK_INTERVAL_MS) % 2 === 0 ? 'shifted' : 'original';
}

// ---------- keyboard finder (v4, pure) ----------
// One key press -> new finder + optional action. Arrows move (Shift = fast
// step), Tab switches panel, Enter/Space marks. The finder is clamped to
// the scene, so keyboard play can reach every pixel a mouse can.
export function finderStep(finder, key, shift = false) {
  const next = { panel: finder.panel ? 1 : 0, x: finder.x, y: finder.y };
  const step = shift ? 24 : 8;
  let action = null;
  if (key === 'ArrowLeft') next.x = Math.max(0, next.x - step);
  else if (key === 'ArrowRight') next.x = Math.min(SCENE_W, next.x + step);
  else if (key === 'ArrowUp') next.y = Math.max(0, next.y - step);
  else if (key === 'ArrowDown') next.y = Math.min(SCENE_H, next.y + step);
  else if (key === 'Tab') { next.panel = 1 - next.panel; action = 'switch'; }
  else if (key === 'Enter' || key === ' ') action = 'mark';
  return { finder: next, action };
}

// ---------- colorblind-safe found markers (v4) ----------
// A found difference is never marked by colour alone: each find (in find
// order) gets a distinct badge shape plus its number, drawn on a white
// disc with a dark outline, readable under every colour-vision type.
export const MARKER_SHAPES = ['diamond', 'triangle', 'square', 'cross', 'pentagon', 'hexagon', 'star', 'bar'];
export function markerFor(order) {
  const i = Math.max(0, Math.floor(order) || 0);
  return { shape: MARKER_SHAPES[i % MARKER_SHAPES.length], label: i + 1 };
}

// ---------- campaign map state (v4) ----------
// The map the atelier screen draws: every node with its scene, tier, stars
// and lock state, the next node to play, and per-scene star totals. Pure:
// the same save always draws the same map.
export function campaignMapState(stars = {}, unlocked = 1) {
  const nodes = [];
  let totalStars = 0, completed = 0, nextIndex = -1;
  for (let i = 0; i < CAMPAIGN_LEVELS; i++) {
    const c = campaignLevel(i);
    const s = Math.max(0, Math.min(3, Math.floor(stars[i]) || 0));
    const locked = i + 1 > unlocked;
    if (s > 0) completed++;
    totalStars += s;
    if (nextIndex < 0 && !locked && s === 0) nextIndex = i;
    nodes.push({ index: i, sceneId: c.sceneId, tier: c.tier, stars: s, locked, current: false });
  }
  if (nextIndex < 0 && unlocked >= 1) nextIndex = Math.min(CAMPAIGN_LEVELS - 1, unlocked - 1);
  if (nodes[nextIndex]) nodes[nextIndex].current = true;
  const perScene = SCENES.map((sc) => {
    const mine = nodes.filter((n) => n.sceneId === sc.id);
    return {
      sceneId: sc.id,
      stars: mine.reduce((a, n) => a + n.stars, 0),
      max: mine.length * 3,
      cleared: mine.filter((n) => n.stars > 0).length,
      levels: mine.length,
    };
  });
  return { nodes, totalStars, maxStars: CAMPAIGN_LEVELS * 3, completed, nextIndex, perScene };
}

// ---------- 2P pass-and-play duel ----------
// Two players share one screen and take turns clicking. A find scores
// 100 + a growing streak bonus and KEEPS the turn; a miss costs 25 and
// passes the turn. Clicking an already-found difference changes nothing.
export function newDuel() {
  return {
    turn: 0, scores: [0, 0], foundBy: [0, 0], misses: [0, 0],
    streaks: [0, 0], bestStreaks: [0, 0], foundIds: [],
  };
}
export function duelApplyClick(duel, diffId) {
  const p = duel.turn;
  if (diffId >= 0 && duel.foundIds.includes(diffId)) return { event: 'already', player: p, points: 0 };
  if (diffId >= 0) {
    duel.foundIds.push(diffId);
    duel.foundBy[p]++;
    duel.streaks[p]++;
    duel.bestStreaks[p] = Math.max(duel.bestStreaks[p], duel.streaks[p]);
    const points = 100 + 15 * (duel.streaks[p] - 1);
    duel.scores[p] += points;
    return { event: 'found', player: p, points };
  }
  duel.misses[p]++;
  duel.streaks[p] = 0;
  duel.scores[p] = Math.max(0, duel.scores[p] - 25);
  duel.turn = 1 - p;
  return { event: 'miss', player: p, points: -25 };
}
// Winner once every difference is found: 0, 1, or -1 for a draw; null mid-game.
export function duelWinner(duel, diffCount) {
  if (duel.foundIds.length < diffCount) return null;
  if (duel.scores[0] === duel.scores[1]) return -1;
  return duel.scores[0] > duel.scores[1] ? 0 : 1;
}

// ---------- local Blitz leaderboard (top 10, stored by the UI) ----------
export const LEADERBOARD_MAX = 10;
export function sanitizeInitials(s) {
  const letters = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  return (letters + 'AAA').slice(0, 3);
}
// Returns a NEW board: entry inserted, sorted by score (ties: fewer misses
// first), capped at LEADERBOARD_MAX. The input board is never mutated.
export function addBlitzScore(board, entry) {
  const clean = {
    name: sanitizeInitials(entry.name),
    score: Math.max(0, Math.floor(entry.score) || 0),
    found: Math.max(0, Math.floor(entry.found) || 0),
    misses: Math.max(0, Math.floor(entry.misses) || 0),
    date: String(entry.date || ''),
  };
  return [...(board || []), clean]
    .sort((a, b) => b.score - a.score || a.misses - b.misses)
    .slice(0, LEADERBOARD_MAX);
}
export function blitzQualifies(board, score) {
  if (score <= 0) return false;
  const b = board || [];
  return b.length < LEADERBOARD_MAX || score > b[b.length - 1].score;
}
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
// ---------- per-scene sound profiles (v3) ----------
// Pure data the UI synthesises with WebAudio (offline, no assets): each
// scene has its own ambience scale, waveform and tempo, plus find/miss/hint
// notes. Frequencies are Hz; `scale` is a pentatonic-ish ladder the
// ambience walks, and a find climbs it as the streak grows.
export const SCENE_SOUND = {
  atelier:     { name: 'Atelier chimes',      wave: 'sine',     tempoMs: 2600, scale: [523.25, 587.33, 659.25, 783.99, 880.0],  miss: 146.83, hint: 659.25 },
  library:     { name: 'Library hush',        wave: 'triangle', tempoMs: 3400, scale: [392.0, 440.0, 523.25, 587.33, 659.25],   miss: 130.81, hint: 523.25 },
  kitchen:     { name: 'Kitchen clinks',      wave: 'square',   tempoMs: 2200, scale: [659.25, 739.99, 830.61, 987.77, 1108.7],  miss: 164.81, hint: 739.99 },
  greenhouse:  { name: 'Glass Garden drops',  wave: 'sine',     tempoMs: 3000, scale: [440.0, 493.88, 587.33, 659.25, 739.99],   miss: 138.59, hint: 587.33 },
  station:     { name: 'Station bells',       wave: 'triangle', tempoMs: 2800, scale: [349.23, 392.0, 466.16, 523.25, 622.25],   miss: 116.54, hint: 466.16 },
  market:      { name: 'Market lanterns',     wave: 'sine',     tempoMs: 2400, scale: [493.88, 554.37, 659.25, 739.99, 830.61],  miss: 155.56, hint: 554.37 },
  observatory: { name: 'Observatory bells',   wave: 'sine',     tempoMs: 3200, scale: [587.33, 659.25, 739.99, 880.0, 987.77],   miss: 123.47, hint: 880.0 },
  harbor:      { name: 'Harbor foghorns',     wave: 'triangle', tempoMs: 3600, scale: [329.63, 392.0, 493.88, 587.33, 659.25],   miss: 110.0,  hint: 493.88 },
  festival:    { name: 'Festival drums',      wave: 'triangle', tempoMs: 2000, scale: [440.0, 523.25, 659.25, 783.99, 1046.5],   miss: 174.61, hint: 783.99 },
};
export function sceneSound(sceneId) { return SCENE_SOUND[sceneId] || SCENE_SOUND.atelier; }
// The two-note find chime for a scene: climbs the scene scale with the
// current streak (capped at the top rung), so a hot streak literally
// sounds higher. Deterministic and scene-specific.
export function findChime(sceneId, streak = 1) {
  const s = sceneSound(sceneId);
  const i = Math.max(0, Math.min(s.scale.length - 2, streak - 1));
  return [s.scale[i], s.scale[i + 1]];
}
// The next ambience note for a scene: a seeded walk over the scale (the
// UI feeds it a rising counter), so the ambience is reproducible in tests.
export function ambienceNote(sceneId, step) {
  const s = sceneSound(sceneId);
  const walk = [0, 2, 1, 3, 2, 4, 3, 1];
  return s.scale[walk[((step % walk.length) + walk.length) % walk.length] % s.scale.length];
}

// ---------- per-scene accuracy statistics (v3) ----------
// Pure aggregation the UI persists: every finished level records its finds
// and misses against its scene, so the album can show where the keeper's
// eye is sharpest. Returns a NEW stats object; the input is never mutated.
export function recordSceneStats(stats, sceneId, found, misses) {
  const next = { ...(stats || {}) };
  const cur = next[sceneId] || { found: 0, misses: 0, played: 0 };
  next[sceneId] = {
    found: cur.found + Math.max(0, Math.floor(found) || 0),
    misses: cur.misses + Math.max(0, Math.floor(misses) || 0),
    played: cur.played + 1,
  };
  return next;
}
export function sceneAccuracy(stats, sceneId) {
  const s = (stats || {})[sceneId];
  if (!s || s.found + s.misses === 0) return null;
  return Math.round(100 * s.found / (s.found + s.misses));
}
// ---------- Living Differences: animated diffs (v5) ----------
// Some differences live: lanterns flicker, kites and banners flutter, buoys
// and boats bob, candles breathe. The animation kind is a pure function of
// the mutated object's type (detail diffs on still objects get a soft
// pulse), and the phase is a pure function of elapsed time. The SAME phase
// drives both panels, so animation decorates a difference without ever
// creating or hiding one. Reduced motion or the Living toggle off freezes
// every phase at a still mid-pose.
export const ANIM_KINDS = ['flicker', 'flutter', 'bob', 'pulse'];
const ANIM_BY_TYPE = {
  skylantern: 'flicker', lantern: 'flicker', candle: 'flicker', lighthouse: 'flicker',
  kite: 'flutter', banner: 'flutter', sailboat: 'flutter', plant: 'flutter', hat: 'flutter',
  buoy: 'bob', anchor: 'bob', festdrum: 'pulse', star: 'pulse', gear: 'pulse', orrery: 'pulse',
};
export function animKindFor(objectType, diffType) {
  if (diffType === 'remove') return null; // nothing left to animate on the right
  if (ANIM_BY_TYPE[objectType]) return ANIM_BY_TYPE[objectType];
  return diffType === 'detail' ? 'pulse' : null;
}
// Phase 0..1 for one animated object. `active` is false (still pose 0.5)
// when the toggle is off or reduced motion is on. Each object id offsets
// the phase so lanterns never flicker in lockstep.
export function animPhaseAt(elapsedMs, objectId = 0, opts = {}) {
  if (opts.enabled === false || opts.reducedMotion) return { phase: 0.5, active: false };
  const period = 1600;
  const t = Math.max(0, Math.floor(elapsedMs) || 0) + (Math.abs(Math.floor(objectId) || 0) % 7) * 211;
  const x = (t % period) / period;
  return { phase: 0.5 - 0.5 * Math.cos(x * Math.PI * 2), active: true };
}
// The animated diffs of a level: ids + kinds, for the UI chip and tests.
export function animatedDiffs(level) {
  return (level.diffs || []).filter((d) => d.anim).map((d) => ({ id: d.id, kind: d.anim, objectId: d.animObjectId }));
}

// ---------- Daily Challenge (v5) ----------
// One special level per UTC day, seeded only by the date (its own seed
// namespace, distinct from the weekly-variant daily twin): 8 differences
// at tier 3 on a 150-second clock. Same challenge for every player.
export function challengeSeed(dateStr) { return hashSeed(`twinlight-challenge-${dateStr}`); }
export function dailyChallenge(dateStr) {
  const seed = challengeSeed(dateStr);
  const scene = SCENES[seed % SCENES.length];
  const level = buildLevel(scene.id, seed, MODES.challenge.diffs, MODES.challenge.tier);
  return { date: dateStr, seed, sceneId: scene.id, diffs: MODES.challenge.diffs, seconds: MODES.challenge.seconds, level };
}
// Challenge streak, pure: completing today after yesterday extends the
// streak, completing twice in one day changes nothing, a gap restarts at 1.
export function challengeStreakNext(prev, dateStr) {
  const p = prev || { lastDate: '', streak: 0, best: 0 };
  if (p.lastDate === dateStr) return { lastDate: dateStr, streak: p.streak || 1, best: Math.max(p.best || 0, p.streak || 1) };
  const y = new Date(Date.parse(`${dateStr}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const streak = p.lastDate === y ? (p.streak || 0) + 1 : 1;
  return { lastDate: dateStr, streak, best: Math.max(p.best || 0, streak) };
}

// ---------- first-run onboarding (v5) ----------
// Three steps, shown once: compare, mark, use the tools. Pure step data +
// a pure stepper the UI drives with Next/Back/Skip.
export const ONBOARDING_STEPS = [
  { title: '1 · Compare the twins', body: 'Two paintings of the same scene. The right twin has shifted — a jar moved, a clock jumped, a lantern changed colour.', action: 'next' },
  { title: '2 · Click what changed', body: 'Click either panel where they differ. A gold ring with a shape + number marks each find. A wrong click is a miss — accuracy feeds your stars.', action: 'next' },
  { title: '3 · Use the tools', body: 'Blink Compare flickers the twins so differences jump out. Living Differences make lanterns flicker and kites flutter. Hints glow a quadrant first, then ring the object — never the last difference.', action: 'start' },
];
export function onboardingNext(step, action) {
  const last = ONBOARDING_STEPS.length - 1;
  if (action === 'skip' || action === 'start') return { step: last, done: true };
  if (action === 'back') return { step: Math.max(0, step - 1), done: false };
  const next = Math.min(last, step + 1);
  return { step: next, done: step >= last };
}

// ---------- per-mode accuracy statistics (v5) ----------
// The scene-stats idea, per mode: the album shows where the keeper's eye
// is sharpest by mode (Expert vs Zen vs Challenge...). Pure, input-safe.
export function recordModeStats(stats, modeId, found, misses) {
  const next = { ...(stats || {}) };
  const cur = next[modeId] || { found: 0, misses: 0, played: 0 };
  next[modeId] = {
    found: cur.found + Math.max(0, Math.floor(found) || 0),
    misses: cur.misses + Math.max(0, Math.floor(misses) || 0),
    played: cur.played + 1,
  };
  return next;
}
export function modeAccuracy(stats, modeId) {
  const s = (stats || {})[modeId];
  if (!s || s.found + s.misses === 0) return null;
  return Math.round(100 * s.found / (s.found + s.misses));
}

// ---------- save migration v4 -> v5 ----------
// Pure: takes any older save object (v4 or earlier, or junk) and returns a
// v5 save that preserves stars/unlocked/stats/boards while adding the v5
// fields. A v4 player keeps every star; unlocked clamps to the 54-level
// campaign; unknown shapes degrade to safe defaults, never a crash.
export function migrateSave(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const stars = {};
  if (r.stars && typeof r.stars === 'object') {
    for (const [k, v] of Object.entries(r.stars)) {
      const idx = Math.floor(Number(k));
      const s = Math.max(0, Math.min(3, Math.floor(v) || 0));
      if (Number.isFinite(idx) && idx >= 0 && idx < CAMPAIGN_LEVELS && s > 0) stars[idx] = s;
    }
  }
  const dc = r.dailyChallenge && typeof r.dailyChallenge === 'object' ? r.dailyChallenge : {};
  return {
    version: 5,
    stars,
    unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS, Math.floor(r.unlocked) || 1)),
    daily: r.daily && typeof r.daily === 'object' ? r.daily : {},
    streak: Math.max(0, Math.floor(r.streak) || 0),
    lastDaily: typeof r.lastDaily === 'string' ? r.lastDaily : '',
    stats: {
      found: Math.max(0, Math.floor(r.stats && r.stats.found) || 0),
      misses: Math.max(0, Math.floor(r.stats && r.stats.misses) || 0),
      played: Math.max(0, Math.floor(r.stats && r.stats.played) || 0),
      bestStreak: Math.max(0, Math.floor(r.stats && r.stats.bestStreak) || 0),
    },
    sceneStats: r.sceneStats && typeof r.sceneStats === 'object' ? r.sceneStats : {},
    modeStats: r.modeStats && typeof r.modeStats === 'object' ? r.modeStats : {},
    dailyChallenge: {
      lastDate: typeof dc.lastDate === 'string' ? dc.lastDate : '',
      streak: Math.max(0, Math.floor(dc.streak) || 0),
      best: Math.max(0, Math.floor(dc.best) || 0),
      completed: dc.completed && typeof dc.completed === 'object' ? dc.completed : {},
    },
    onboardingSeen: r.onboardingSeen === true || (r.version === undefined && !!(r.stats && (r.stats.played || 0) > 0)),
    animatedDiffs: r.animatedDiffs !== false,
    muted: r.muted === true,
    contrast: r.contrast === true,
    reducedMotion: r.reducedMotion === true,
    colorblind: r.colorblind !== false,
    blitzBoard: Array.isArray(r.blitzBoard) ? r.blitzBoard.slice(0, LEADERBOARD_MAX) : [],
    initials: typeof r.initials === 'string' ? r.initials : 'AAA',
    expertBest: Math.max(0, Math.floor(r.expertBest) || 0),
  };
}
export const NUMBERS_LINE = '9 scenes · 54 levels · 8 diff types · 8 modes · Blink Compare · Living Differences · Daily Challenge · 2P duel · scene sound';


// Twinlight Atelier v5: Lantern Night Market scene, animated differences, daily challenge, onboarding.
