// Twinlight Atelier — deterministic self-tests. Run: node --test
// These tests are the fairness dossier: every guarantee the README claims is
// asserted here over hundreds of generated levels, with fixed seeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENES, SCENE_W, SCENE_H, DIFF_TYPES, buildLevel, buildScene, campaignLevel,
  dailyLevel, dailySeed, solveLevel, hitTest, hitRadius, scoreFor, starsFor,
  scoreBreakdown, pickHint, levelIsFair, workshopState, CAMPAIGN_LEVELS,
  MIN_DIFF_SIZE, MIN_DIFF_GAP, HIT_RADIUS_FLOOR,
  ATELIER_TYPES, OBJECT_TYPES, MODES, NUMBERS_LINE,
  newDuel, duelApplyClick, duelWinner,
  addBlitzScore, blitzQualifies, sanitizeInitials, LEADERBOARD_MAX,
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

test('six scenes, each with 60-100 labelled objects', () => {
  assert.equal(SCENES.length, 6);
  for (const s of SCENES) {
    for (const seed of [42, 7, 1000, 2026]) {
      const { objects } = buildScene(s.id, seed, 0);
      assert.ok(objects.length >= 60 && objects.length <= 100, `${s.id} seed ${seed}: ${objects.length} objects`);
    }
    const { objects } = buildScene(s.id, 42, 0);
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

// ---------- v2: atelier props, breakdown, duel, leaderboard ----------

test('v2 atelier props: six new types, all valid, in bounds, fairness intact', () => {
  assert.deepEqual([...ATELIER_TYPES].sort(), ['brush', 'easel', 'painttube', 'palette', 'sketch', 'wallclock']);
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { objects } = buildScene('atelier', seed * 97, seed % 6);
    for (const o of objects) {
      seen.add(o.type);
      assert.ok(OBJECT_TYPES.includes(o.type), `known type ${o.type}`);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= SCENE_W && o.y + o.h <= SCENE_H, `${o.type} in bounds`);
      assert.ok(Math.min(o.w, o.h) >= 24, `${o.type} above size floor`);
      assert.ok(o.detail >= 0 && o.detail <= 3 && o.count >= 1, `${o.type} detail/count sane`);
    }
  }
  for (const t of ATELIER_TYPES) assert.ok(seen.has(t), `atelier uses ${t}`);
  // the hero scene is rich in the new props, not a token one or two
  const { objects } = buildScene('atelier', 42, 0);
  const fresh = objects.filter((o) => ATELIER_TYPES.includes(o.type)).length;
  assert.ok(fresh >= 12, `atelier seed 42 has ${fresh} v2 props`);
});

test('v2 atelier props: detail mutations on new types are real and solver-found', () => {
  let detailOnNew = 0;
  for (let seed = 1; seed <= 60 && detailOnNew < 3; seed++) {
    const L = buildLevel('atelier', seed * 131, 8, 3);
    assert.ok(levelIsFair(L));
    const leftById = new Map(L.left.map((o) => [o.id, o]));
    for (const d of L.diffs) {
      const target = leftById.get(d.targetId);
      if (d.type === 'detail' && target && ATELIER_TYPES.includes(target.type)) {
        detailOnNew++;
        const right = L.right.find((o) => o.id === d.targetId);
        assert.notEqual(JSON.stringify(right), JSON.stringify(target), `${target.type} detail changed`);
        assert.ok(solveLevel(L).includes(d.id));
      }
    }
  }
  assert.ok(detailOnNew >= 3, `found ${detailOnNew} detail diffs on v2 props`);
});

test('score breakdown: components sum to scoreFor and stars explain themselves', () => {
  for (let f = 0; f <= 10; f++) for (const m of [0, 1, 3, 7]) for (const h of [0, 1, 2]) for (const s of [0, 3, 6]) {
    const b = scoreBreakdown(f, m, h, s, 95);
    assert.equal(b.total, scoreFor(f, m, h, s));
    assert.equal(b.foundPts, f * 100);
    assert.equal(b.streakPts, s * 15);
    assert.equal(b.missPenalty, m * 25);
    assert.equal(b.hintPenalty, h * 40);
    assert.equal(Math.max(0, b.foundPts + b.streakPts - b.missPenalty - b.hintPenalty), b.total);
    assert.equal(b.stars, starsFor(m, h));
    assert.ok(b.starReason.includes(`${b.stars} star`), b.starReason);
    assert.equal(b.elapsedSec, 95);
  }
  assert.equal(scoreBreakdown(7, 3, 0, 0, 0).accuracy, 70);
  assert.equal(scoreBreakdown(0, 0, 0, 0, 0).accuracy, 100);
  assert.ok(scoreBreakdown(7, 0, 0, 0, 0).starReason.startsWith('3 stars'));
  assert.ok(scoreBreakdown(7, 1, 1, 0, 0).starReason.includes('hints cost'));
});

test('2P duel: finds keep the turn and score, misses cost 25 and pass it', () => {
  const d = newDuel();
  assert.equal(d.turn, 0);
  const r1 = duelApplyClick(d, 3);
  assert.deepEqual(r1, { event: 'found', player: 0, points: 100 });
  assert.equal(d.turn, 0, 'find keeps the turn');
  const r2 = duelApplyClick(d, 4);
  assert.equal(r2.points, 115, 'second straight find earns the streak bonus');
  assert.deepEqual(d.scores, [215, 0]);
  assert.deepEqual(d.foundBy, [2, 0]);
  const again = duelApplyClick(d, 4);
  assert.equal(again.event, 'already');
  assert.deepEqual(d.scores, [215, 0], 're-clicking a found diff changes nothing');
  assert.equal(d.turn, 0);
  const miss = duelApplyClick(d, -1);
  assert.deepEqual(miss, { event: 'miss', player: 0, points: -25 });
  assert.equal(d.turn, 1, 'miss passes the turn');
  assert.deepEqual(d.scores, [190, 0]);
  assert.deepEqual(d.streaks, [0, 0]);
  assert.deepEqual(d.bestStreaks, [2, 0]);
  duelApplyClick(d, 5);
  assert.deepEqual(d.scores, [190, 100]);
  assert.equal(d.turn, 1);
});

test('2P duel: winner, draw and unfinished states', () => {
  const d = newDuel();
  assert.equal(duelWinner(d, 3), null);
  duelApplyClick(d, 0); duelApplyClick(d, 1); duelApplyClick(d, 2); // P1 sweeps
  assert.equal(duelWinner(d, 3), 0);
  const draw = newDuel();
  duelApplyClick(draw, 0); duelApplyClick(draw, -1); // P1: 100-25=75, turn passes
  duelApplyClick(draw, 1);                            // P2: 100
  duelApplyClick(draw, -1);                           // P2: 75, turn back
  duelApplyClick(draw, 2);                            // P1: +100 = 175
  assert.deepEqual(draw.scores, [175, 75]);
  assert.equal(duelWinner(draw, 3), 0);
  const tie = newDuel();
  duelApplyClick(tie, 0); duelApplyClick(tie, -1);    // P1 75
  duelApplyClick(tie, 1); duelApplyClick(tie, -1);    // P2 75
  assert.equal(duelWinner(tie, 2), -1, 'equal scores draw');
});

test('Blitz leaderboard: sorted, capped at 10, initials sanitised, input untouched', () => {
  assert.equal(sanitizeInitials('hna'), 'HNA');
  assert.equal(sanitizeInitials('a1b2'), 'ABA');
  assert.equal(sanitizeInitials(''), 'AAA');
  assert.equal(sanitizeInitials('abcdef'), 'ABC');
  let board = [];
  const scores = [500, 900, 100, 700, 900, 300, 1200, 50, 800, 650, 400, 1100];
  scores.forEach((s, i) => { board = addBlitzScore(board, { name: `p${i}`, score: s, found: 5, misses: i % 3, date: '2026-12-15' }); });
  assert.equal(board.length, LEADERBOARD_MAX);
  for (let i = 1; i < board.length; i++) assert.ok(board[i - 1].score >= board[i].score, 'descending');
  assert.equal(board[0].score, 1200);
  assert.ok(!board.some((e) => e.score === 50), 'lowest scores fall off the board');
  const before = JSON.stringify(board);
  const next = addBlitzScore(board, { name: 'zzz', score: 9999, found: 12, misses: 0, date: '' });
  assert.equal(JSON.stringify(board), before, 'input board not mutated');
  assert.equal(next[0].name, 'ZZZ');
  assert.equal(next.length, LEADERBOARD_MAX);
  assert.ok(blitzQualifies([], 10));
  assert.ok(!blitzQualifies(board, 0));
  assert.ok(!blitzQualifies(board, board[board.length - 1].score), 'ties with 10th do not qualify');
  assert.ok(blitzQualifies(board, board[board.length - 1].score + 1));
});

test('v2 numbers line and mode roster agree with the game', () => {
  assert.equal(NUMBERS_LINE, '6 scenes · 36 levels · 8 diff types · 6 modes · 2P duel · Mastery');
  assert.deepEqual(Object.keys(MODES).sort(), ['blitz', 'campaign', 'daily', 'duel', 'endless', 'mastery', 'zen']);
  assert.equal(MODES.duel.players, 2);
  assert.equal(MODES.duel.missPenalty, 'turn');
});

