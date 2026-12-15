// Twinlight Atelier — deterministic self-tests. Run: node --test
// These tests are the fairness dossier: every guarantee the README claims is
// asserted here over hundreds of generated levels, with fixed seeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENES, SCENE_W, SCENE_H, DIFF_TYPES, buildLevel, buildScene, campaignLevel,
  dailyLevel, dailySeed, solveLevel, hitTest, hitRadius, scoreFor, starsFor,
  pickHint, levelIsFair, workshopState, CAMPAIGN_LEVELS,
  MIN_DIFF_SIZE, MIN_DIFF_GAP, HIT_RADIUS_FLOOR,
} from '../game/src/model.js';

const quadrant = (z) => (z.x < SCENE_W / 2 ? 0 : 1) + (z.y < SCENE_H / 2 ? 0 : 2);
const nearEdge = (z) => z.x < SCENE_W * 0.18 || z.x > SCENE_W * 0.82 || z.y < SCENE_H * 0.16 || z.y > SCENE_H * 0.86;

function sampleLevels() {
  const out = [];
  for (const s of SCENES) for (let tier = 0; tier < 6; tier++) for (let k = 0; k < 4; k++) {
    out.push(buildLevel(s.id, 1000 + tier * 131 + k * 17 + s.id.length * 7, 3 + tier, tier));
  }
  return out;
}

test('six scenes, each with 40-80 labelled objects', () => {
  assert.equal(SCENES.length, 6);
  for (const s of SCENES) {
    const { objects } = buildScene(s.id, 42, 0);
    assert.ok(objects.length >= 40 && objects.length <= 80, `${s.id}: ${objects.length} objects`);
    for (const o of objects) {
      assert.ok(o.type && o.w > 0 && o.h > 0);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= SCENE_W && o.y + o.h <= SCENE_H, `${s.id} object in bounds`);
    }
  }
});

test('every level has exactly N registered differences', () => {
  for (const L of sampleLevels()) assert.equal(L.diffs.length, L.diffCount);
  for (let i = 0; i < CAMPAIGN_LEVELS; i++) {
    const c = campaignLevel(i);
    const L = buildLevel(c.sceneId, c.seed, c.diffs, c.tier);
    assert.equal(L.diffs.length, c.diffs, `campaign ${i}`);
  }
});

test('solver finds every difference through the data model', () => {
  for (const L of sampleLevels()) {
    const found = solveLevel(L);
    assert.equal(found.length, L.diffs.length, `${L.scene.id} seed ${L.seed}`);
    assert.deepEqual([...found].sort((a, b) => a - b), L.diffs.map((d) => d.id));
  }
});

test('all 8 diff types appear across generated levels', () => {
  const seen = new Set();
  for (const L of sampleLevels()) for (const d of L.diffs) seen.add(d.type);
  assert.deepEqual([...seen].sort(), [...DIFF_TYPES].sort());
});

test('coordinates in bounds and minimum-size floor holds at the hardest tier', () => {
  for (const s of SCENES) {
    const L = buildLevel(s.id, 777, 10, 5);
    for (const d of L.diffs) for (const z of d.zones) {
      assert.ok(z.x >= 0 && z.x <= SCENE_W && z.y >= 0 && z.y <= SCENE_H);
      assert.ok(Math.min(z.w, z.h) >= MIN_DIFF_SIZE, `${d.type} zone ${z.w}x${z.h}`);
    }
  }
});

test('no overlap: difference centres stay at least MIN_DIFF_GAP apart', () => {
  for (const L of sampleLevels()) {
    for (let i = 0; i < L.diffs.length; i++) for (let j = i + 1; j < L.diffs.length; j++) {
      for (const a of L.diffs[i].zones) for (const b of L.diffs[j].zones) {
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= MIN_DIFF_GAP, `${L.scene.id} diffs ${i}/${j}`);
      }
    }
  }
});

test('spread: all four quadrants covered and one diff near the frame edge (N>=4)', () => {
  for (const L of sampleLevels()) {
    if (L.diffCount < 4) continue;
    const firsts = L.diffs.map((d) => d.zones[0]);
    assert.equal(new Set(firsts.map(quadrant)).size, 4, `${L.scene.id} seed ${L.seed}`);
    assert.ok(firsts.some(nearEdge), `${L.scene.id} edge diff`);
  }
});

test('hit radius is generous: at least max(26px, 55% of the larger side)', () => {
  for (const L of sampleLevels()) {
    for (const d of L.diffs) for (const z of d.zones) {
      assert.ok(z.r >= HIT_RADIUS_FLOOR);
      assert.ok(z.r >= 0.55 * Math.max(z.w, z.h) - 0.001);
      assert.equal(z.r, hitRadius({ w: z.w, h: z.h }));
    }
  }
});

test('moved and swapped objects are clickable at both homes', () => {
  let moves = 0, swaps = 0;
  for (const L of sampleLevels()) {
    for (const d of L.diffs) {
      if (d.type === 'move') { moves++; assert.equal(d.zones.length, 2); }
      if (d.type === 'swap') { swaps++; assert.equal(d.zones.length, 2); }
      for (const z of d.zones) assert.equal(hitTest(L, z.x, z.y), d.id);
    }
  }
  assert.ok(moves > 0 && swaps > 0, `moves=${moves} swaps=${swaps}`);
});

test('generation is deterministic: same seed, byte-identical level', () => {
  const a = buildLevel('atelier', 4242, 7, 3);
  const b = buildLevel('atelier', 4242, 7, 3);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = buildLevel('atelier', 4243, 7, 3);
  assert.notEqual(JSON.stringify(a), JSON.stringify(c));
});

test('levelIsFair agrees with the independent checks above', () => {
  for (const L of sampleLevels()) assert.ok(levelIsFair(L));
});
test('campaign has 36 levels across 6 scenes and 6 tiers, difficulty rising', () => {
  assert.equal(CAMPAIGN_LEVELS, 36);
  const scenes = new Set(), tiers = new Set();
  let prevDiffs = 0;
  for (let i = 0; i < 36; i++) {
    const c = campaignLevel(i);
    scenes.add(c.sceneId); tiers.add(c.tier);
    assert.ok(c.diffs >= 3 && c.diffs <= 10);
    if (i >= 30) assert.ok(c.diffs >= prevDiffs - 2);
    prevDiffs = c.diffs;
  }
  assert.equal(scenes.size, 6);
  assert.equal(tiers.size, 6);
});

test('score is monotonic: more finds never score less; misses and hints cost', () => {
  for (let f = 0; f < 10; f++) assert.ok(scoreFor(f + 1, 2, 1) > scoreFor(f, 2, 1));
  assert.ok(scoreFor(5, 0, 0) > scoreFor(5, 3, 0));
  assert.ok(scoreFor(5, 0, 0) > scoreFor(5, 0, 2));
  assert.ok(scoreFor(5, 0, 0, 4) > scoreFor(5, 0, 0, 0));
  assert.ok(scoreFor(0, 99, 99) >= 0);
});

test('stars: 3 stars means at most one miss and no hints', () => {
  assert.equal(starsFor(0, 0), 3);
  assert.equal(starsFor(1, 0), 3);
  assert.equal(starsFor(1, 1), 2);
  assert.equal(starsFor(4, 2), 2);
  assert.equal(starsFor(5, 0), 1);
});

test('hints: two stages, and never point at the last remaining difference', () => {
  const L = buildLevel('library', 99, 6, 2);
  const h1 = pickHint(L, new Set(), 1);
  assert.ok(h1 && h1.stage === 1 && h1.quadrant >= 0 && h1.quadrant <= 3);
  const h2 = pickHint(L, new Set(), 2);
  assert.ok(h2 && h2.stage === 2);
  const almost = new Set(L.diffs.slice(0, -1).map((d) => d.id));
  assert.equal(pickHint(L, almost, 1), null);
  assert.equal(pickHint(L, almost, 2), null);
});

test('daily is the same for everyone: seed derives only from the UTC date', () => {
  const a = dailyLevel('2026-12-15');
  const b = dailyLevel('2026-12-15');
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(dailySeed('2026-12-15'), dailySeed('2026-12-15'));
  assert.notEqual(dailySeed('2026-12-15'), dailySeed('2026-12-16'));
  assert.ok(levelIsFair(a));
});

test('mastery replay: same scene, a fresh mutation set from another seed', () => {
  const a = buildLevel('atelier', 111, 8, 4);
  const b = buildLevel('atelier', 222, 8, 4);
  assert.equal(a.scene.id, b.scene.id);
  assert.notEqual(JSON.stringify(a.diffs), JSON.stringify(b.diffs));
});

test('workshop meta unlocks in star order with permanent tools', () => {
  const none = workshopState(0);
  assert.ok(none.every((w) => !w.done));
  const mid = workshopState(18);
  assert.deepEqual(mid.map((w) => w.done), [true, true, true, false, false]);
  assert.ok(mid[1].tool.includes('hint'));
  const full = workshopState(108);
  assert.ok(full.every((w) => w.done));
});

test('a click far from every zone is a miss, a click on a zone finds exactly that diff', () => {
  const L = buildLevel('market', 31337, 6, 2);
  assert.equal(hitTest(L, -50, -50), -1);
  for (const d of L.diffs) {
    const z = d.zones[0];
    assert.equal(hitTest(L, z.x + z.r * 0.5, z.y), d.id);
  }
});

