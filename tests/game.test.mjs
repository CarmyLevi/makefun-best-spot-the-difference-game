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
  OBSERVATORY_TYPES, SCENE_SOUND, sceneSound, findChime, ambienceNote,
  DAILY_VARIANTS, dailyVariant, recordSceneStats, sceneAccuracy,
  HARBOR_TYPES, hintsAllowed, expertBonusFor, blinkSideAt, BLINK_INTERVAL_MS,
  finderStep, markerFor, MARKER_SHAPES, campaignMapState,
  FESTIVAL_TYPES, ANIM_KINDS, animKindFor, animPhaseAt, animatedDiffs,
  challengeSeed, dailyChallenge, challengeStreakNext,
  ONBOARDING_STEPS, onboardingNext, recordModeStats, modeAccuracy, migrateSave,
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

test('nine scenes, each with 60-100 labelled objects', () => {
  assert.equal(SCENES.length, 9);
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
test('campaign has 54 levels across 9 scenes and 6 tiers, difficulty rising', () => {
  assert.equal(CAMPAIGN_LEVELS, 54);
  const scenes = new Set(), tiers = new Set();
  const perScene = {};
  let prevDiffs = 0;
  for (let i = 0; i < 54; i++) {
    const c = campaignLevel(i);
    scenes.add(c.sceneId); tiers.add(c.tier);
    perScene[c.sceneId] = (perScene[c.sceneId] || 0) + 1;
    assert.ok(c.diffs >= 3 && c.diffs <= 10);
    if (i >= 45) assert.ok(c.diffs >= prevDiffs - 2);
    prevDiffs = c.diffs;
  }
  assert.equal(scenes.size, 9);
  assert.equal(tiers.size, 6);
  for (const s of SCENES) assert.equal(perScene[s.id], 6, `${s.id} appears once per tier`);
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

test('v5 numbers line and mode roster agree with the game', () => {
  assert.equal(NUMBERS_LINE, '9 scenes · 54 levels · 8 diff types · 8 modes · Blink Compare · Living Differences · Daily Challenge · 2P duel · scene sound');
  assert.deepEqual(Object.keys(MODES).sort(), ['blitz', 'campaign', 'challenge', 'daily', 'duel', 'endless', 'expert', 'mastery', 'zen']);
  assert.equal(MODES.duel.players, 2);
  assert.equal(MODES.duel.missPenalty, 'turn');
});

// ---------- v3: observatory, scene sound, daily variants, scene stats ----------

test('v3 observatory: four new instruments, valid, in bounds, fairness intact', () => {
  assert.deepEqual([...OBSERVATORY_TYPES].sort(), ['hourglass', 'moonphase', 'orrery', 'telescope']);
  const scene = SCENES.find((s) => s.id === 'observatory');
  assert.ok(scene && scene.layout === 'dome');
  for (const t of OBSERVATORY_TYPES) assert.ok(scene.types.includes(t), `observatory uses ${t}`);
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { objects } = buildScene('observatory', seed * 89, seed % 6);
    assert.ok(objects.length >= 60 && objects.length <= 100, `observatory density ${objects.length}`);
    for (const o of objects) {
      seen.add(o.type);
      assert.ok(OBJECT_TYPES.includes(o.type), `known type ${o.type}`);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= SCENE_W && o.y + o.h <= SCENE_H, `${o.type} in bounds`);
      assert.ok(Math.min(o.w, o.h) >= 24, `${o.type} above size floor`);
    }
  }
  for (const t of OBSERVATORY_TYPES) assert.ok(seen.has(t), `observatory renders ${t}`);
  const { objects } = buildScene('observatory', 42, 0);
  const fresh = objects.filter((o) => OBSERVATORY_TYPES.includes(o.type)).length;
  assert.ok(fresh >= 10, `observatory seed 42 has ${fresh} v3 instruments`);
  // the hero Atelier also carries two of the instruments (clockmaker theme)
  const atelier = buildScene('atelier', 42, 0).objects;
  assert.ok(atelier.some((o) => o.type === 'hourglass' || o.type === 'telescope'), 'atelier mixes in instruments');
});

test('v3 observatory: detail mutations on instruments are real and solver-found', () => {
  let detailOnNew = 0;
  for (let seed = 1; seed <= 80 && detailOnNew < 3; seed++) {
    const L = buildLevel('observatory', seed * 149, 8, 3);
    assert.ok(levelIsFair(L));
    const leftById = new Map(L.left.map((o) => [o.id, o]));
    for (const d of L.diffs) {
      const target = leftById.get(d.targetId);
      if (d.type === 'detail' && target && OBSERVATORY_TYPES.includes(target.type)) {
        detailOnNew++;
        const right = L.right.find((o) => o.id === d.targetId);
        assert.notEqual(JSON.stringify(right), JSON.stringify(target), `${target.type} detail changed`);
        assert.ok(solveLevel(L).includes(d.id));
      }
    }
  }
  assert.ok(detailOnNew >= 3, `found ${detailOnNew} detail diffs on v3 instruments`);
});

test('v3 scene sound: every scene has a distinct, sane profile', () => {
  assert.deepEqual(Object.keys(SCENE_SOUND).sort(), SCENES.map((s) => s.id).sort());
  const scales = new Set();
  for (const s of SCENES) {
    const p = sceneSound(s.id);
    assert.ok(p.name && p.wave && p.tempoMs >= 1500 && p.tempoMs <= 5000, `${s.id} tempo`);
    assert.equal(p.scale.length, 5, `${s.id} scale length`);
    for (let i = 1; i < p.scale.length; i++) assert.ok(p.scale[i] > p.scale[i - 1], `${s.id} scale ascends`);
    for (const f of [...p.scale, p.miss, p.hint]) assert.ok(f >= 80 && f <= 1400, `${s.id} freq ${f} in synth range`);
    scales.add(p.scale.join(','));
  }
  assert.equal(scales.size, SCENES.length, 'no two scenes share a scale');
  assert.equal(sceneSound('nope'), SCENE_SOUND.atelier, 'unknown scene falls back');
});

test('v3 scene sound: find chime climbs with streak, ambience walk is deterministic', () => {
  for (const s of SCENES) {
    const p = sceneSound(s.id);
    assert.deepEqual(findChime(s.id, 1), [p.scale[0], p.scale[1]]);
    assert.deepEqual(findChime(s.id, 3), [p.scale[2], p.scale[3]]);
    assert.deepEqual(findChime(s.id, 99), [p.scale[3], p.scale[4]], 'chime caps at the top rung');
    assert.ok(findChime(s.id, 2)[0] > findChime(s.id, 1)[0], 'hotter streak, higher chime');
    for (let step = 0; step < 24; step++) {
      assert.ok(p.scale.includes(ambienceNote(s.id, step)), `${s.id} ambience stays in scale`);
      assert.equal(ambienceNote(s.id, step), ambienceNote(s.id, step + 8), 'ambience walk repeats every 8');
    }
  }
  assert.notDeepEqual(findChime('atelier', 1), findChime('observatory', 1), 'scenes chime differently');
});

test('v3 daily variants: weekly rotation, same for everyone, all fair', () => {
  assert.deepEqual(DAILY_VARIANTS.map((v) => v.id), ['classic', 'photo', 'detail', 'rush']);
  // a full 28-day sweep hits every variant and each lasts a whole week
  const byId = {};
  for (let d = 0; d < 28; d++) {
    const date = new Date(Date.parse('2026-12-01T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
    const v = dailyVariant(date);
    byId[v.id] = (byId[v.id] || 0) + 1;
    assert.equal(dailyVariant(date).id, v.id, 'variant is a pure function of the date');
  }
  for (const v of DAILY_VARIANTS) assert.ok(byId[v.id] >= 5, `${v.id} owns a week-ish stretch (${byId[v.id]} days)`);
  // known anchors from the December 2026 calendar
  assert.equal(dailyVariant('2026-12-25').id, 'photo');
  assert.equal(dailyVariant('2026-12-15').id, 'rush');
  assert.equal(dailyVariant('2026-12-05').id, 'detail');
  assert.equal(dailyVariant('2026-12-20').id, 'classic');
  // every variant builds a fair, solvable daily with its promised shape
  for (const [date, id] of [['2026-12-20', 'classic'], ['2026-12-25', 'photo'], ['2026-12-05', 'detail'], ['2026-12-15', 'rush']]) {
    const L = dailyLevel(date);
    assert.equal(L.variant.id, id, `${date} variant`);
    assert.ok(levelIsFair(L), `${date} fair`);
    assert.equal(L.diffCount, L.variant.diffs, `${date} diff count`);
    assert.equal(solveLevel(L).length, L.diffCount, `${date} solvable`);
    assert.equal(JSON.stringify(dailyLevel(date)), JSON.stringify(L), `${date} deterministic`);
  }
  const rush = dailyLevel('2026-12-15');
  assert.ok(rush.variant.timed && rush.variant.seconds === 90, 'rush twin is timed');
  assert.ok(dailyLevel('2026-12-25').variant.photo, 'photo day carries the photo grade');
});

test('v3 detail day: only subtle mutation kinds, still exactly N and fair', () => {
  const pool = new Set(['detail', 'recolor', 'flip', 'resize']);
  for (const date of ['2026-12-03', '2026-12-05', '2026-12-08']) {
    const L = dailyLevel(date);
    assert.equal(L.variant.id, 'detail');
    for (const d of L.diffs) assert.ok(pool.has(d.type), `${date} diff kind ${d.type} is subtle`);
    assert.ok(levelIsFair(L));
  }
  // the restricted pool works directly through buildLevel too
  const L = buildLevel('observatory', 555, 7, 3, ['detail', 'recolor', 'flip', 'resize']);
  assert.ok(levelIsFair(L));
  for (const d of L.diffs) assert.ok(pool.has(d.type));
});

test('v3 per-scene stats: aggregation is pure, accuracy is exact', () => {
  let stats = {};
  stats = recordSceneStats(stats, 'atelier', 7, 3);
  assert.deepEqual(stats.atelier, { found: 7, misses: 3, played: 1 });
  const before = JSON.stringify(stats);
  const next = recordSceneStats(stats, 'atelier', 5, 5);
  assert.equal(JSON.stringify(stats), before, 'input stats not mutated');
  assert.deepEqual(next.atelier, { found: 12, misses: 8, played: 2 });
  assert.equal(sceneAccuracy(next, 'atelier'), 60);
  assert.equal(sceneAccuracy(next, 'library'), null, 'unplayed scene has no accuracy');
  assert.equal(sceneAccuracy({}, 'atelier'), null);
  assert.equal(sceneAccuracy(recordSceneStats({}, 'market', 0, 0), 'market'), null, 'no clicks, no accuracy');
  assert.equal(sceneAccuracy(recordSceneStats({}, 'market', 9, 1), 'market'), 90);
  assert.deepEqual(recordSceneStats(null, 'station', 4, 2).station, { found: 4, misses: 2, played: 1 });
});

// ---------- v4: harbor, Blink Compare, Expert, campaign map, markers, keyboard ----------

test('v4 harbor: four new objects, valid, in bounds, fairness intact', () => {
  assert.deepEqual([...HARBOR_TYPES].sort(), ['anchor', 'buoy', 'lighthouse', 'sailboat']);
  const scene = SCENES.find((s) => s.id === 'harbor');
  assert.ok(scene && scene.layout === 'harbor');
  for (const t of HARBOR_TYPES) assert.ok(scene.types.includes(t), `harbor uses ${t}`);
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { objects } = buildScene('harbor', seed * 83, seed % 6);
    assert.ok(objects.length >= 60 && objects.length <= 100, `harbor density ${objects.length}`);
    for (const o of objects) {
      seen.add(o.type);
      assert.ok(OBJECT_TYPES.includes(o.type), `known type ${o.type}`);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= SCENE_W && o.y + o.h <= SCENE_H, `${o.type} in bounds`);
      assert.ok(Math.min(o.w, o.h) >= 24, `${o.type} above size floor`);
    }
  }
  for (const t of HARBOR_TYPES) assert.ok(seen.has(t), `harbor renders ${t}`);
  const { objects } = buildScene('harbor', 42, 0);
  const fresh = objects.filter((o) => HARBOR_TYPES.includes(o.type)).length;
  assert.ok(fresh >= 10, `harbor seed 42 has ${fresh} v4 objects`);
});

test('v4 harbor: detail mutations on harbor objects are real and solver-found', () => {
  let detailOnNew = 0;
  for (let seed = 1; seed <= 80 && detailOnNew < 3; seed++) {
    const L = buildLevel('harbor', seed * 151, 8, 3);
    assert.ok(levelIsFair(L));
    const leftById = new Map(L.left.map((o) => [o.id, o]));
    for (const d of L.diffs) {
      const target = leftById.get(d.targetId);
      if (d.type === 'detail' && target && HARBOR_TYPES.includes(target.type)) {
        detailOnNew++;
        const right = L.right.find((o) => o.id === d.targetId);
        assert.notEqual(JSON.stringify(right), JSON.stringify(target), `${target.type} detail changed`);
        assert.ok(solveLevel(L).includes(d.id));
      }
    }
  }
  assert.ok(detailOnNew >= 3, `found ${detailOnNew} detail diffs on v4 harbor objects`);
});

test('v4 Blink Compare: alternates on schedule, hold pins original, reduced motion never flickers', () => {
  assert.equal(BLINK_INTERVAL_MS, 500);
  assert.equal(blinkSideAt(0, { auto: true }), 'shifted');
  assert.equal(blinkSideAt(499, { auto: true }), 'shifted');
  assert.equal(blinkSideAt(500, { auto: true }), 'original');
  assert.equal(blinkSideAt(999, { auto: true }), 'original');
  assert.equal(blinkSideAt(1000, { auto: true }), 'shifted');
  assert.equal(blinkSideAt(1500, { auto: true }), 'original');
  // hold wins over the clock, at any phase
  assert.equal(blinkSideAt(0, { auto: true, held: true }), 'original');
  assert.equal(blinkSideAt(123456, { auto: true, held: true }), 'original');
  // reduced motion: no auto-flicker ever, but the manual hold still peeks
  for (const t of [0, 500, 1000, 5000, 99999]) {
    assert.equal(blinkSideAt(t, { auto: true, reducedMotion: true }), 'shifted');
  }
  assert.equal(blinkSideAt(500, { auto: true, reducedMotion: true, held: true }), 'original');
  // blink off entirely: always the normal shifted view
  assert.equal(blinkSideAt(500, {}), 'shifted');
  assert.equal(blinkSideAt(500, { auto: false }), 'shifted');
});

test('v4 Expert: no hints, tight clock, steep miss cost, bonus pays and sums', () => {
  const ex = MODES.expert;
  assert.equal(ex.timed, true);
  assert.equal(ex.seconds, 75);
  assert.ok(ex.seconds < MODES.blitz.seconds, 'expert clock is tighter than blitz');
  assert.equal(ex.missSeconds, 8);
  assert.equal(ex.diffs, 9);
  assert.equal(ex.tier, 4);
  assert.equal(hintsAllowed('expert'), false);
  for (const m of ['campaign', 'blitz', 'zen', 'daily', 'endless', 'mastery', 'duel']) {
    assert.equal(hintsAllowed(m), true, `${m} keeps hints`);
  }
  assert.equal(expertBonusFor(9, 'expert'), 225);
  assert.equal(expertBonusFor(0, 'expert'), 0);
  assert.equal(expertBonusFor(9, 'campaign'), 0);
  const b = scoreBreakdown(9, 2, 0, 4, 61, true);
  assert.equal(b.expertBonus, 225);
  assert.equal(b.total, scoreFor(9, 2, 0, 4) + 225);
  assert.equal(Math.max(0, b.foundPts + b.streakPts - b.missPenalty - b.hintPenalty) + b.expertBonus, b.total);
  assert.equal(scoreBreakdown(9, 2, 0, 4, 61).expertBonus, 0, 'non-expert breakdown unchanged');
  // an Expert-shaped level (9 diffs, tier 4) is fair and solvable on every scene
  for (const s of SCENES) {
    const L = buildLevel(s.id, 2026, ex.diffs, ex.tier);
    assert.ok(levelIsFair(L), `${s.id} expert level fair`);
    assert.equal(solveLevel(L).length, 9);
  }
});

test('v5 campaign map: nodes, locks, next level and per-scene progress are exact', () => {
  const fresh = campaignMapState({}, 1);
  assert.equal(fresh.nodes.length, 54);
  assert.equal(fresh.maxStars, 162);
  assert.equal(fresh.totalStars, 0);
  assert.equal(fresh.completed, 0);
  assert.equal(fresh.nextIndex, 0);
  assert.equal(fresh.nodes[0].current, true);
  assert.equal(fresh.nodes[0].locked, false);
  assert.equal(fresh.nodes[1].locked, true);
  assert.equal(fresh.perScene.length, 9);
  for (const ps of fresh.perScene) {
    assert.equal(ps.levels, 6);
    assert.equal(ps.max, 18);
    assert.equal(ps.stars, 0);
    assert.equal(ps.cleared, 0);
  }
  const stars = { 0: 3, 1: 2, 2: 3, 9: 1, 16: 3 };
  const mid = campaignMapState(stars, 4);
  assert.equal(mid.totalStars, 12);
  assert.equal(mid.completed, 5);
  assert.equal(mid.nextIndex, 3, 'next is the first unlocked uncleared node');
  assert.equal(mid.nodes[3].current, true);
  assert.equal(mid.nodes[4].locked, true);
  const atelier = mid.perScene.find((p) => p.sceneId === 'atelier');
  assert.equal(atelier.stars, 4, 'atelier: levels 0 (3★) + 9 (1★)');
  assert.equal(atelier.cleared, 2);
  const harbor = mid.perScene.find((p) => p.sceneId === 'harbor');
  assert.equal(harbor.stars, 3, 'harbor: level 16 (3★)');
  const festival = mid.perScene.find((p) => p.sceneId === 'festival');
  assert.equal(festival.stars, 0, 'festival column present, uncleared');
  assert.equal(festival.levels, 6);
  // node scene/tier agree with campaignLevel everywhere
  for (const n of mid.nodes) {
    const c = campaignLevel(n.index);
    assert.equal(n.sceneId, c.sceneId);
    assert.equal(n.tier, c.tier);
  }
  const done = campaignMapState(Object.fromEntries(Array.from({ length: 54 }, (_, i) => [i, 3])), 54);
  assert.equal(done.totalStars, 162);
  assert.equal(done.completed, 54);
  assert.ok(done.nodes.every((n) => !n.locked));
});

test('v4 markers: every find gets a distinct shape+number, never colour alone', () => {
  assert.equal(MARKER_SHAPES.length, 8);
  const shapes = new Set();
  for (let i = 0; i < 10; i++) {
    const m = markerFor(i);
    assert.equal(m.label, i + 1, 'label is the find number');
    assert.ok(MARKER_SHAPES.includes(m.shape));
    if (i < 8) shapes.add(m.shape);
  }
  assert.equal(shapes.size, 8, 'first eight finds all carry different shapes');
  assert.equal(markerFor(8).shape, markerFor(0).shape, 'shapes cycle after eight');
  assert.notEqual(markerFor(8).label, markerFor(0).label, 'but numbers still differ');
  assert.deepEqual(markerFor(0), { shape: 'diamond', label: 1 });
  assert.deepEqual(markerFor(-5), { shape: 'diamond', label: 1 }, 'negative order clamps');
});

test('v4 keyboard finder: arrows clamp, Tab switches, Enter/Space mark, input untouched', () => {
  const start = { panel: 0, x: 100, y: 100 };
  assert.deepEqual(finderStep(start, 'ArrowRight'), { finder: { panel: 0, x: 108, y: 100 }, action: null });
  assert.deepEqual(finderStep(start, 'ArrowDown', true).finder, { panel: 0, x: 100, y: 124 }, 'shift = fast step');
  assert.equal(finderStep({ panel: 0, x: 2, y: 2 }, 'ArrowLeft').finder.x, 0, 'clamped left');
  assert.equal(finderStep({ panel: 0, x: 2, y: 2 }, 'ArrowUp').finder.y, 0, 'clamped top');
  assert.equal(finderStep({ panel: 1, x: SCENE_W - 2, y: SCENE_H - 2 }, 'ArrowRight').finder.x, SCENE_W, 'clamped right');
  assert.equal(finderStep({ panel: 1, x: SCENE_W - 2, y: SCENE_H - 2 }, 'ArrowDown').finder.y, SCENE_H, 'clamped bottom');
  const sw = finderStep(start, 'Tab');
  assert.equal(sw.action, 'switch');
  assert.equal(sw.finder.panel, 1);
  assert.equal(finderStep(sw.finder, 'Tab').finder.panel, 0);
  assert.equal(finderStep(start, 'Enter').action, 'mark');
  assert.equal(finderStep(start, ' ').action, 'mark');
  assert.equal(finderStep(start, 'x').action, null);
  assert.deepEqual(start, { panel: 0, x: 100, y: 100 }, 'input finder not mutated');
  // keyboard play can reach a real difference and mark it through hitTest
  const L = buildLevel('harbor', 777, 9, 4);
  const z = L.diffs[0].zones[0];
  let f = { panel: 0, x: 0, y: 0 };
  for (let i = 0; i < 200 && Math.abs(f.x - z.x) > 8; i++) f = finderStep(f, f.x < z.x ? 'ArrowRight' : 'ArrowLeft').finder;
  for (let i = 0; i < 200 && Math.abs(f.y - z.y) > 8; i++) f = finderStep(f, f.y < z.y ? 'ArrowDown' : 'ArrowUp').finder;
  assert.equal(finderStep(f, 'Enter').action, 'mark');
  assert.equal(hitTest(L, f.x, f.y), L.diffs[0].id, 'finder lands on the diff');
});


// ---------- v5: festival scene, Living Differences, Daily Challenge,
// onboarding, per-mode stats, save migration ----------

test('v5 festival: four new objects, valid, in bounds, fairness intact', () => {
  assert.deepEqual([...FESTIVAL_TYPES].sort(), ['banner', 'festdrum', 'kite', 'skylantern']);
  const scene = SCENES.find((s) => s.id === 'festival');
  assert.ok(scene && scene.layout === 'festival');
  assert.equal(scene.name, 'Festival of Floating Lights');
  for (const t of FESTIVAL_TYPES) assert.ok(scene.types.includes(t), `festival uses ${t}`);
  for (const t of FESTIVAL_TYPES) assert.ok(OBJECT_TYPES.includes(t), `${t} is a known object type`);
  const seen = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const { objects } = buildScene('festival', seed * 97, seed % 6);
    assert.ok(objects.length >= 60 && objects.length <= 100, `festival density ${objects.length}`);
    for (const o of objects) {
      seen.add(o.type);
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= SCENE_W && o.y + o.h <= SCENE_H, 'festival object in bounds');
    }
  }
  for (const t of FESTIVAL_TYPES) assert.ok(seen.has(t), `festival renders ${t}`);
  const { objects } = buildScene('festival', 42, 0);
  const fresh = objects.filter((o) => FESTIVAL_TYPES.includes(o.type)).length;
  assert.ok(fresh >= 10, `festival seed 42 has ${fresh} v5 objects`);
  // festival levels are fair and solver-complete at every tier
  for (let tier = 0; tier < 6; tier++) {
    const L = buildLevel('festival', 500 + tier * 37, 3 + tier, tier);
    assert.ok(levelIsFair(L), `festival tier ${tier} fair`);
    assert.equal(solveLevel(L).length, L.diffCount);
  }
});

test('v5 festival: detail mutations on festival objects are real and solver-found', () => {
  let detailOnNew = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const L = buildLevel('festival', seed * 173, 8, 3);
    const byId = new Map(L.left.map((o) => [o.id, o]));
    for (const d of L.diffs) {
      const target = byId.get(d.targetId);
      if (d.type === 'detail' && target && FESTIVAL_TYPES.includes(target.type)) detailOnNew++;
    }
    assert.equal(solveLevel(L).length, 8);
  }
  assert.ok(detailOnNew >= 3, `found ${detailOnNew} detail diffs on v5 festival objects`);
});

test('v5 Living Differences: kinds derive from object type, remove never animates', () => {
  assert.deepEqual([...ANIM_KINDS].sort(), ['bob', 'flicker', 'flutter', 'pulse']);
  assert.equal(animKindFor('skylantern', 'detail'), 'flicker');
  assert.equal(animKindFor('lantern', 'recolor'), 'flicker');
  assert.equal(animKindFor('kite', 'flip'), 'flutter');
  assert.equal(animKindFor('banner', 'move'), 'flutter');
  assert.equal(animKindFor('buoy', 'resize'), 'bob');
  assert.equal(animKindFor('festdrum', 'detail'), 'pulse');
  assert.equal(animKindFor('book', 'detail'), 'pulse', 'detail on a still object pulses');
  assert.equal(animKindFor('book', 'recolor'), null, 'plain recolor on a still object stays still');
  assert.equal(animKindFor('skylantern', 'remove'), null, 'removed objects cannot animate');
});

test('v5 Living Differences: toggle and reduced motion freeze the pose, phase is deterministic', () => {
  assert.deepEqual(animPhaseAt(800, 3, { enabled: false }), { phase: 0.5, active: false });
  assert.deepEqual(animPhaseAt(800, 3, { reducedMotion: true }), { phase: 0.5, active: false });
  assert.deepEqual(animPhaseAt(800, 3, { enabled: false, reducedMotion: false }).active, false);
  const a = animPhaseAt(800, 3, {});
  assert.equal(a.active, true);
  assert.ok(a.phase >= 0 && a.phase <= 1);
  assert.deepEqual(animPhaseAt(800, 3, {}), a, 'same inputs, same phase');
  assert.notEqual(animPhaseAt(800, 4, {}).phase, a.phase, 'object ids offset the phase (no lockstep)');
  assert.deepEqual(animPhaseAt(800 + 1600, 3, {}), a, 'phase is periodic');
  // levels carry anim tags, and animated diffs are a real subset
  let totalAnimated = 0;
  for (const s of SCENES) {
    const L = buildLevel(s.id, 4242, 8, 3);
    const anim = animatedDiffs(L);
    totalAnimated += anim.length;
    for (const a2 of anim) {
      assert.ok(ANIM_KINDS.includes(a2.kind));
      assert.equal(L.diffs[a2.id].anim, a2.kind);
      assert.equal(L.diffs[a2.id].animObjectId, a2.objectId);
    }
    for (const d of L.diffs) if (d.type === 'remove') assert.equal(d.anim, null);
    assert.ok(levelIsFair(L), `${s.id} stays fair with anim tags`);
  }
  assert.ok(totalAnimated >= 9, `animated diffs appear across scenes (${totalAnimated})`);
  const fest = buildLevel('festival', 99, 9, 4);
  assert.ok(animatedDiffs(fest).length >= 2, 'festival hunts live');
});

test('v5 Daily Challenge: deterministic UTC seed, fair 8-diff level, own namespace', () => {
  assert.equal(challengeSeed('2026-12-16'), challengeSeed('2026-12-16'));
  assert.notEqual(challengeSeed('2026-12-16'), challengeSeed('2026-12-17'));
  assert.notEqual(challengeSeed('2026-12-16'), dailySeed('2026-12-16'), 'challenge seed differs from the daily twin seed');
  const a = dailyChallenge('2026-12-16');
  const b = dailyChallenge('2026-12-16');
  assert.equal(JSON.stringify(a.level), JSON.stringify(b.level), 'same day, byte-identical challenge');
  assert.equal(a.diffs, 8);
  assert.equal(a.seconds, 150);
  assert.equal(a.level.diffCount, 8);
  assert.ok(levelIsFair(a.level));
  assert.equal(solveLevel(a.level).length, 8);
  assert.equal(a.sceneId, a.level.scene.id);
  assert.equal(MODES.challenge.diffs, 8);
  assert.equal(MODES.challenge.timed, true);
  // a week of challenges: every day fair, scenes vary
  const scenes = new Set();
  for (let d = 10; d < 17; d++) {
    const ch = dailyChallenge(`2026-12-${d}`);
    scenes.add(ch.sceneId);
    assert.ok(levelIsFair(ch.level), `2026-12-${d} challenge fair`);
  }
  assert.ok(scenes.size >= 3, `challenge scenes rotate (${[...scenes].join(', ')})`);
});

test('v5 Daily Challenge streak: consecutive days extend, same day is idempotent, gaps restart', () => {
  let s = challengeStreakNext(null, '2026-12-16');
  assert.deepEqual(s, { lastDate: '2026-12-16', streak: 1, best: 1 });
  s = challengeStreakNext(s, '2026-12-16');
  assert.deepEqual(s, { lastDate: '2026-12-16', streak: 1, best: 1 }, 'same day does not double-count');
  s = challengeStreakNext(s, '2026-12-17');
  assert.deepEqual(s, { lastDate: '2026-12-17', streak: 2, best: 2 });
  s = challengeStreakNext(s, '2026-12-19');
  assert.deepEqual(s, { lastDate: '2026-12-19', streak: 1, best: 2 }, 'a skipped day restarts at 1, best kept');
  s = challengeStreakNext(s, '2026-12-20');
  assert.deepEqual(s, { lastDate: '2026-12-20', streak: 2, best: 2 });
  // month boundary counts as consecutive
  const m = challengeStreakNext({ lastDate: '2026-12-31', streak: 4, best: 4 }, '2027-01-01');
  assert.deepEqual(m, { lastDate: '2027-01-01', streak: 5, best: 5 });
});

test('v5 onboarding: three steps, stepper walks, backs, skips and finishes', () => {
  assert.equal(ONBOARDING_STEPS.length, 3);
  for (const s of ONBOARDING_STEPS) assert.ok(s.title && s.body && s.action);
  assert.equal(ONBOARDING_STEPS[2].action, 'start');
  assert.deepEqual(onboardingNext(0, 'next'), { step: 1, done: false });
  assert.deepEqual(onboardingNext(1, 'next'), { step: 2, done: false });
  assert.deepEqual(onboardingNext(2, 'next'), { step: 2, done: true });
  assert.deepEqual(onboardingNext(2, 'start'), { step: 2, done: true });
  assert.deepEqual(onboardingNext(1, 'back'), { step: 0, done: false });
  assert.deepEqual(onboardingNext(0, 'back'), { step: 0, done: false }, 'back clamps at step 1');
  assert.deepEqual(onboardingNext(0, 'skip'), { step: 2, done: true });
});

test('v5 per-mode stats: aggregation is pure, accuracy is exact', () => {
  const empty = {};
  const one = recordModeStats(empty, 'challenge', 8, 2);
  assert.deepEqual(empty, {}, 'input untouched');
  assert.deepEqual(one.challenge, { found: 8, misses: 2, played: 1 });
  const two = recordModeStats(one, 'challenge', 6, 4);
  assert.deepEqual(two.challenge, { found: 14, misses: 6, played: 2 });
  assert.equal(modeAccuracy(two, 'challenge'), 70);
  assert.equal(modeAccuracy(two, 'expert'), null, 'unplayed mode has no accuracy');
  const mixed = recordModeStats(two, 'expert', 9, 1);
  assert.equal(modeAccuracy(mixed, 'expert'), 90);
  assert.equal(modeAccuracy(mixed, 'challenge'), 70, 'modes aggregate independently');
});

test('v5 save migration: v4 progress survives, v5 fields default, junk degrades safely', () => {
  const v4 = {
    stars: { 0: 3, 5: 2, 47: 1, 99: 3, bad: 2 },
    unlocked: 40,
    daily: { '2026-12-15': { found: 8, total: 8, misses: 3, seq: 'GGG', variant: 'photo' } },
    streak: 4, lastDaily: '2026-12-15',
    stats: { found: 200, misses: 60, played: 30, bestStreak: 8 },
    sceneStats: { harbor: { found: 26, misses: 6, played: 4 } },
    muted: true, contrast: false, reducedMotion: true, colorblind: true,
    blitzBoard: [{ name: 'HNA', score: 1240, found: 11, misses: 2, date: '2026-12-15' }],
    initials: 'CRM', expertBest: 900,
  };
  const v5 = migrateSave(v4);
  assert.equal(v5.version, 5);
  assert.deepEqual(v5.stars, { 0: 3, 5: 2, 47: 1 }, 'stars kept, out-of-range dropped');
  assert.equal(v5.unlocked, 40);
  assert.equal(v5.streak, 4);
  assert.deepEqual(v5.stats, v4.stats);
  assert.deepEqual(v5.sceneStats, v4.sceneStats);
  assert.deepEqual(v5.blitzBoard, v4.blitzBoard);
  assert.equal(v5.expertBest, 900);
  assert.equal(v5.muted, true);
  assert.equal(v5.reducedMotion, true);
  assert.deepEqual(v5.modeStats, {}, 'mode stats start empty');
  assert.deepEqual(v5.dailyChallenge, { lastDate: '', streak: 0, best: 0, completed: {} });
  assert.equal(v5.animatedDiffs, true, 'Living Differences default on');
  assert.equal(v5.onboardingSeen, true, 'a returning v4 player skips onboarding');
  // fresh player: onboarding pending, everything default
  const fresh = migrateSave({});
  assert.equal(fresh.onboardingSeen, false);
  assert.equal(fresh.unlocked, 1);
  assert.deepEqual(fresh.stars, {});
  // junk input never crashes
  for (const junk of [null, undefined, 42, 'save', []]) {
    const m = migrateSave(junk);
    assert.equal(m.version, 5);
    assert.equal(m.unlocked, 1);
  }
  // unlocked clamps to the 54-level campaign; v5 saves round-trip
  assert.equal(migrateSave({ unlocked: 999 }).unlocked, 54);
  const again = migrateSave(v5);
  assert.deepEqual(again.stars, v5.stars);
  assert.equal(again.onboardingSeen, true);
  assert.equal(migrateSave({ ...v5, onboardingSeen: false }).onboardingSeen, false, 'explicit false respected');
  assert.equal(migrateSave({ ...v5, animatedDiffs: false }).animatedDiffs, false, 'Living toggle off respected');
});
