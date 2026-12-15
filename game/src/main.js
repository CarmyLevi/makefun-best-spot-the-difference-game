// Twinlight Atelier — spot the difference. UI, modes, input, sound, persistence.
// 9 scenes · 54 levels · 8 diff types · 8 modes · Blink Compare · Living Differences · Daily Challenge · 2P duel · scene sound
// V5: the Festival of Floating Lights (9th scene, 54-level campaign map),
// Living Differences (animated diffs with a toggle honouring reduced
// motion), the deterministic Daily Challenge with its own streak, a
// 3-step first-run onboarding, per-mode accuracy stats in the album, and
// a v5 save migrated from v4 without losing a star.
// V2: painter-clockmaker props, level transitions, gold-ring find bursts,
// score breakdowns, a local Blitz leaderboard, and pass-and-play 2P duel.
// V3: the Clockmaker's Observatory (7th scene, 42-level campaign), per-scene
// WebAudio ambience + chimes (offline synth, starts after the first user
// gesture, ambience rests under reduced motion), weekly daily variants
// (Photo of the Day / Detail Day / Rush Twin), and per-scene accuracy stats.
// V4: the Twin Harbor (8th scene, 48-level campaign map with a winding
// path, scene columns and per-scene progress), Blink Compare (the right
// panel alternates original/shifted; hold B to peek at the original;
// reduced motion disables the auto-flicker), Expert mode (no hints, 75s
// clock, −8s misses, +25/find), colorblind-safe shape+number markers, and
// full keyboard play through the pure finderStep model function.
import {
  SCENES, SCENE_W, SCENE_H, buildLevel, campaignLevel, dailyLevel, dailySeed, dailyVariant,
  hitTest, scoreFor, starsFor, scoreBreakdown, pickHint, workshopState, MODES, NUMBERS_LINE,
  PITY_MISSES, PITY_STUCK_MS, hashSeed, CAMPAIGN_LEVELS,
  newDuel, duelApplyClick, duelWinner, addBlitzScore, blitzQualifies, sanitizeInitials,
  sceneSound, findChime, ambienceNote, recordSceneStats, sceneAccuracy,
  hintsAllowed, expertBonusFor, blinkSideAt, finderStep, markerFor, campaignMapState,
  animPhaseAt, animatedDiffs, dailyChallenge, challengeStreakNext,
  ONBOARDING_STEPS, onboardingNext, recordModeStats, modeAccuracy, migrateSave,
} from './model.js';
import { drawScene, drawRing, drawRingBurst } from './render.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SHOT_SEED = Number(params.get('seed') || 7);

// ---------- persistence ----------
const SAVE_KEY = 'twinlight-atelier-v5';
function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY))
      || JSON.parse(localStorage.getItem('twinlight-atelier-v4'))
      || JSON.parse(localStorage.getItem('twinlight-atelier-v3'))
      || JSON.parse(localStorage.getItem('twinlight-atelier-v2'))
      || JSON.parse(localStorage.getItem('twinlight-atelier-v1')) || {};
  } catch { return {}; }
}
// v5: every load passes through the pure migration, so a v4 save keeps
// its stars/stats/boards and gains the v5 fields (mode stats, challenge
// streak, onboarding flag, Living toggle) with safe defaults.
const save = migrateSave(loadSave());
let onboardingStep = (!save.onboardingSeen && !SHOT) ? 0 : null;
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } }
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);

// ---------- sound (WebAudio synth, no assets; per-scene profiles in model.js) ----------
// Autoplay policy: the AudioContext is created only after the first user
// gesture (pointer or key), never on page load. Each scene has its own
// ambience scale/waveform/tempo and find/miss/hint notes; the ambience
// loop rests under reduced motion (event chimes still play), and the Mute
// toggle silences everything.
let audioCtx = null;
let audioUnlocked = false;
let ambStep = 0, lastAmbAt = 0;
function unlockAudio() {
  audioUnlocked = true;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* audio unavailable */ }
}
function tone(freq, t0, dur, type = 'sine', gain = 0.12) {
  if (save.muted || !audioUnlocked) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t0 + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(audioCtx.currentTime + t0); o.stop(audioCtx.currentTime + t0 + dur);
  } catch { /* audio unavailable */ }
}
const sfx = {
  found: (streak = 1) => { const [a, b] = findChime(G.sceneId, streak); const w = sceneSound(G.sceneId).wave; tone(a, 0, 0.12, w); tone(b, 0.07, 0.18, w); },
  miss: () => tone(sceneSound(G.sceneId).miss, 0, 0.14, 'triangle', 0.1),
  hint: () => tone(sceneSound(G.sceneId).hint, 0, 0.12, sceneSound(G.sceneId).wave),
  win: () => { const s = sceneSound(G.sceneId); [...s.scale, s.scale[0] * 2].forEach((f, i) => tone(f, i * 0.09, 0.24, s.wave)); },
  click: () => tone(440, 0, 0.05, 'square', 0.04),
};
// One soft ambience note per tempo tick while a level is live. Called from
// the frame loop; a no-op until audio is unlocked, while muted, under
// reduced motion, or outside the play screen.
function ambienceTick() {
  if (screen !== 'play' || G.over || !G.level) return;
  if (save.muted || save.reducedMotion || !audioUnlocked) return;
  const s = sceneSound(G.sceneId);
  const t = performance.now();
  if (t - lastAmbAt < s.tempoMs) return;
  lastAmbAt = t;
  tone(ambienceNote(G.sceneId, ambStep), 0, 1.5, s.wave, 0.028);
  if (ambStep % 4 === 0) tone(s.scale[0] / 2, 0, 1.8, s.wave, 0.018);
  ambStep++;
}

// ---------- game state ----------
const PANEL = { y: 150, w: 560, h: 582, lx: 36, rx: 684 };
const SCALE = PANEL.w / SCENE_W;
let screen = 'menu'; // menu | play | atelier | daily
let buttons = [];
const G = {
  mode: 'campaign', levelIndex: 0, level: null, sceneId: 'atelier',
  found: new Set(), misses: 0, streak: 0, bestStreakRun: 0, hintsUsed: 0,
  hintSlots: 2, hintStage: 0, hintInfo: null, hintUntil: 0, hintCooldownUntil: 0,
  startedAt: 0, lastFindAt: 0, timeLeft: 0, over: false, won: false,
  zoom: 1, panX: 0, panY: 0, magnifier: false, mouse: { x: -99, y: -99 },
  finder: { panel: 0, x: SCENE_W / 2, y: SCENE_H / 2 }, keyboardMode: false,
  missFlash: null, findPulse: 0, endlessRound: 0, dailyDate: '', shareSeq: [],
  duel: null, findTimes: {}, transAt: -10000, transTitle: '', variant: null,
  breakdown: null, pendingBlitz: null, enteringInitials: false, initialsDraft: '',
  findOrder: [], blinkAuto: false, blinkHeld: false, blinkStartedAt: 0,
};
function now() { return SHOT ? 100000 : performance.now(); }

function startLevel(mode, opts = {}) {
  G.mode = mode;
  G.found = new Set(); G.misses = 0; G.streak = 0; G.bestStreakRun = 0;
  G.hintsUsed = 0; G.hintStage = 0; G.hintInfo = null; G.over = false; G.won = false;
  G.zoom = 1; G.panX = 0; G.panY = 0; G.shareSeq = [];
  G.duel = mode === 'duel' ? newDuel() : null;
  G.variant = null;
  G.findOrder = []; G.blinkAuto = false; G.blinkHeld = false; G.blinkStartedAt = now();
  ambStep = 0; lastAmbAt = 0;
  G.findTimes = {}; G.breakdown = null; G.pendingBlitz = null; G.enteringInitials = false;
  const tools = workshopState(totalStars()).filter((w) => w.done && w.tool);
  G.hintSlots = 2 + (tools.some((t) => t.tool === '+1 hint slot') ? 1 : 0);
  if (mode === 'campaign') {
    G.levelIndex = opts.index ?? 0;
    const c = campaignLevel(G.levelIndex);
    G.sceneId = c.sceneId;
    G.level = buildLevel(c.sceneId, c.seed, c.diffs, c.tier);
  } else if (mode === 'daily') {
    G.dailyDate = opts.date || new Date().toISOString().slice(0, 10);
    G.level = dailyLevel(G.dailyDate);
    G.sceneId = G.level.scene.id;
    G.variant = G.level.variant;
  } else if (mode === 'challenge') {
    // Daily Challenge: one special level per UTC day (own seed namespace),
    // 8 differences on a 150-second clock, its own streak.
    G.dailyDate = opts.date || new Date().toISOString().slice(0, 10);
    const ch = dailyChallenge(G.dailyDate);
    G.level = ch.level;
    G.sceneId = ch.sceneId;
  } else if (mode === 'endless') {
    G.endlessRound = opts.round || 0;
    const seed = hashSeed(`endless-${G.endlessRound}-${opts.salt || 0}`);
    const scene = SCENES[seed % SCENES.length];
    G.sceneId = scene.id;
    G.level = buildLevel(scene.id, seed, Math.min(10, 4 + G.endlessRound), Math.min(5, G.endlessRound));
  } else if (mode === 'mastery') {
    G.sceneId = opts.sceneId || 'atelier';
    const seed = hashSeed(`mastery-${G.sceneId}-${opts.salt || 1}`);
    G.level = buildLevel(G.sceneId, seed, 8, 4);
  } else if (mode === 'duel') {
    G.sceneId = opts.sceneId || 'atelier';
    const seed = hashSeed(`duel-${G.sceneId}-${opts.salt || 5}`);
    G.level = buildLevel(G.sceneId, seed, 7, 2);
  } else if (mode === 'expert') {
    // Expert: 9 differences at tier 4, 75-second clock, no hints at all.
    G.sceneId = opts.sceneId || 'harbor';
    const seed = hashSeed(`expert-${G.sceneId}-${opts.salt || 11}`);
    G.level = buildLevel(G.sceneId, seed, MODES.expert.diffs, MODES.expert.tier);
  } else { // blitz / zen
    G.sceneId = opts.sceneId || 'atelier';
    const seed = hashSeed(`${mode}-${G.sceneId}-${opts.salt || 3}`);
    G.level = buildLevel(G.sceneId, seed, mode === 'blitz' ? 6 : 5, 2);
  }
  G.startedAt = now(); G.lastFindAt = now();
  G.timeLeft = MODES[mode].timed ? MODES[mode].seconds
    : (mode === 'daily' && G.variant && G.variant.timed ? G.variant.seconds : 0);
  screen = 'play';
  // level transition: a short fade + title card (instant under reduced motion,
  // and pre-finished in screenshot staging so shots show pure gameplay)
  G.transAt = (save.reducedMotion || SHOT) ? now() - 10000 : now();
  G.transTitle = mode === 'campaign'
    ? `LEVEL ${G.levelIndex + 1} — ${G.level.scene.name.toUpperCase()}`
    : mode === 'challenge'
      ? `DAILY CHALLENGE ${G.dailyDate} — ${G.level.scene.name.toUpperCase()}`
      : mode === 'daily' && G.variant
        ? `DAILY · ${G.variant.name.toUpperCase()} — ${G.level.scene.name.toUpperCase()}`
        : `${MODES[mode].name.toUpperCase()} — ${G.level.scene.name.toUpperCase()}`;
  announce(mode === 'challenge'
    ? `${G.level.scene.name}. Daily Challenge ${G.dailyDate}: ${G.level.diffCount} differences in ${MODES.challenge.seconds} seconds. Challenge streak ${save.dailyChallenge.streak}. Living Differences are ${save.animatedDiffs && !save.reducedMotion ? 'on — lanterns flicker, kites flutter' : 'still'}.`
    : mode === 'expert'
    ? `${G.level.scene.name}. Expert hunt: ${G.level.diffCount} differences in ${MODES.expert.seconds} seconds, no hints, misses cost ${MODES.expert.missSeconds} seconds. Blink Compare is on the Blink button or hold B.`
    : mode === 'duel'
    ? `${G.level.scene.name}. Two-player duel: Player 1 starts. A find keeps the turn; a miss passes it.`
    : mode === 'daily' && G.variant
      ? `${G.level.scene.name}. Daily variant: ${G.variant.name}. ${G.variant.blurb} Find ${G.level.diffCount} differences.`
      : `${G.level.scene.name}. Find ${G.level.diffCount} differences.`);
}
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function elapsed() { return (now() - G.startedAt) / 1000; }
// Timed play: the mode's own clock, or the Rush Twin daily variant's.
function isTimed() { return MODES[G.mode].timed || (G.mode === 'daily' && G.variant && G.variant.timed); }

function tryClick(sx, sy) {
  if (screen !== 'play' || G.over) return;
  const id = hitTest(G.level, sx, sy);
  if (G.mode === 'duel') { tryDuelClick(id, sx, sy); return; }
  if (id >= 0 && !G.found.has(id)) {
    G.found.add(id);
    G.findOrder.push(id);
    G.findTimes[id] = now();
    G.streak++; G.bestStreakRun = Math.max(G.bestStreakRun, G.streak);
    G.lastFindAt = now(); G.findPulse = now();
    G.shareSeq.push('G');
    sfx.found(G.streak);
    announce(`Found ${G.found.size} of ${G.level.diffCount}.`);
    if (G.found.size === G.level.diffCount) finishLevel(true);
  } else if (id < 0) {
    G.misses++; G.streak = 0;
    G.shareSeq.push('X');
    G.missFlash = { x: sx, y: sy, at: now() };
    sfx.miss();
    const cfg = MODES[G.mode];
    if (cfg.missPenalty === 'time') G.timeLeft = Math.max(0, G.timeLeft - cfg.missSeconds);
    else if (isTimed()) G.timeLeft = Math.max(0, G.timeLeft - 5); // Rush Twin miss: −5s
    announce(`Not a difference. ${G.level.diffCount - G.found.size} remain.`);
    if (hintsAllowed(G.mode) && G.misses > 0 && G.misses % PITY_MISSES === 0) grantPityHint();
  }
}
// 2P pass-and-play: the pure duel rules live in model.js; here we only
// mirror them into the shared HUD state, sounds and announcements.
function tryDuelClick(id, sx, sy) {
  const res = duelApplyClick(G.duel, id);
  if (res.event === 'already') return;
  if (res.event === 'found') {
    G.found.add(id);
    G.findOrder.push(id);
    G.findTimes[id] = now();
    G.lastFindAt = now(); G.findPulse = now();
    sfx.found(G.duel.streaks[res.player]);
    announce(`Player ${res.player + 1} found one (+${res.points}) and keeps the turn. ${G.level.diffCount - G.found.size} remain.`);
    if (G.found.size === G.level.diffCount) finishLevel(true);
  } else {
    G.missFlash = { x: sx, y: sy, at: now() };
    sfx.miss();
    announce(`Player ${res.player + 1} missed. Turn passes to Player ${G.duel.turn + 1}.`);
  }
}
function grantPityHint() {
  if (!hintsAllowed(G.mode)) return; // Expert never receives pity hints
  const h = pickHint(G.level, G.found, 1);
  if (!h) return;
  G.hintInfo = h; G.hintStage = 1; G.hintUntil = now() + 4000;
  announce('A free pity hint glows in one quadrant.');
}
function useHint() {
  if (screen !== 'play' || G.over) return;
  if (!hintsAllowed(G.mode)) { announce('Expert hunts without hints — Blink Compare (Blink button, or hold B) is your tool.'); return; }
  if (G.mode === 'duel') {
    // duel hint: stage-1 quadrant glow for the current player, turn passes
    const h = pickHint(G.level, G.found, 1);
    if (!h) { announce('The last difference is yours to find — hints never point at it.'); return; }
    G.hintInfo = h; G.hintStage = 1; G.hintUntil = now() + 3500; G.hintsUsed++;
    const p = G.duel.turn;
    G.duel.turn = 1 - p;
    sfx.hint();
    announce(`Player ${p + 1} took a hint. Turn passes to Player ${G.duel.turn + 1}.`);
    return;
  }
  if (G.hintsUsed >= G.hintSlots && now() < G.hintCooldownUntil) return;
  const stage = G.hintStage === 1 ? 2 : 1;
  const h = pickHint(G.level, G.found, stage);
  if (!h) { announce('The last difference is yours to find — hints never point at it.'); return; }
  G.hintInfo = h; G.hintStage = stage; G.hintUntil = now() + 3500;
  if (stage === 1) G.hintsUsed++;
  G.hintCooldownUntil = now() + 20000;
  sfx.hint();
}
function finishLevel(won) {
  G.over = true; G.won = won;
  G.breakdown = scoreBreakdown(G.found.size, G.misses, G.hintsUsed, G.bestStreakRun, elapsed(), G.mode === 'expert');
  if (G.mode === 'expert') save.expertBest = Math.max(save.expertBest || 0, G.breakdown.total);
  if (G.mode === 'blitz') {
    const score = G.breakdown.total;
    if (blitzQualifies(save.blitzBoard, score)) {
      G.pendingBlitz = { score, found: G.found.size, misses: G.misses, date: new Date().toISOString().slice(0, 10) };
      G.enteringInitials = !SHOT;
      G.initialsDraft = save.initials || '';
    }
  }
  save.stats.played++;
  save.stats.found += G.found.size;
  save.stats.misses += G.misses;
  save.sceneStats = recordSceneStats(save.sceneStats, G.sceneId, G.found.size, G.misses + (G.mode === 'duel' && G.duel ? G.duel.misses[0] + G.duel.misses[1] : 0));
  save.modeStats = recordModeStats(save.modeStats, G.mode, G.found.size, G.misses + (G.mode === 'duel' && G.duel ? G.duel.misses[0] + G.duel.misses[1] : 0));
  save.stats.bestStreak = Math.max(save.stats.bestStreak, G.bestStreakRun);
  if (won) {
    sfx.win();
    if (G.mode === 'campaign') {
      const s = starsFor(G.misses, G.hintsUsed);
      save.stars[G.levelIndex] = Math.max(save.stars[G.levelIndex] || 0, s);
      save.unlocked = Math.max(save.unlocked, Math.min(CAMPAIGN_LEVELS, G.levelIndex + 2));
    }
    if (G.mode === 'daily') {
      save.daily[G.dailyDate] = { found: G.found.size, total: G.level.diffCount, misses: G.misses, seq: G.shareSeq.join(''), variant: G.variant ? G.variant.id : 'classic' };
      const y = new Date(Date.parse(G.dailyDate) - 86400000).toISOString().slice(0, 10);
      save.streak = save.lastDaily === y ? save.streak + 1 : 1;
      save.lastDaily = G.dailyDate;
    }
    if (G.mode === 'challenge') {
      const next = challengeStreakNext(save.dailyChallenge, G.dailyDate);
      save.dailyChallenge = {
        ...next,
        completed: { ...save.dailyChallenge.completed, [G.dailyDate]: { found: G.found.size, total: G.level.diffCount, misses: G.misses, score: G.breakdown.total } },
      };
    }
  }
  persist();
}
function commitInitials() {
  if (!G.pendingBlitz) return;
  const name = sanitizeInitials(G.initialsDraft);
  save.blitzBoard = addBlitzScore(save.blitzBoard, { ...G.pendingBlitz, name });
  save.initials = name;
  G.pendingBlitz = null; G.enteringInitials = false;
  persist();
  sfx.win();
  announce(`Blitz score saved for ${name}.`);
}
// ---------- drawing helpers ----------
const FONT = 'Georgia, "Times New Roman", serif';
function text(str, x, y, size, color = '#f3ead8', align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
function panel(x, y, w, h, fill = 'rgba(20,16,34,0.92)', stroke = '#e8b34b') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
}
function button(x, y, w, h, label, fn, opts = {}) {
  const hot = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = opts.primary ? (hot ? '#f5c65c' : '#e8b34b') : (hot ? 'rgba(232,179,75,0.3)' : 'rgba(255,255,255,0.08)');
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + (opts.size || 17) * 0.36, opts.size || 17, opts.primary ? '#241a08' : '#f3ead8', 'center', true);
  buttons.push({ x, y, w, h, fn });
}
function bg() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#241c3d'); g.addColorStop(1, '#120e22');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,217,138,0.5)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 173) % W, y = (i * 97) % 140;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fill();
  }
}
function header(title, sub) {
  text('TWINLIGHT ATELIER', 40, 52, 34, '#ffd98a', 'left', true);
  text(NUMBERS_LINE, 40, 80, 17, '#cbbf9f');
  if (title) text(title, W - 40, 52, 26, '#f3ead8', 'right', true);
  if (sub) text(sub, W - 40, 80, 16, '#cbbf9f', 'right');
}

// ---------- play screen ----------
// Blink Compare: while active the RIGHT panel alternates between the
// original and the shifted twin in the same frame position, so every
// difference flickers. Holding B pins it to the original (manual blink);
// reduced motion disables the auto-flicker but the hold still works.
function blinkSide() {
  return blinkSideAt(now() - G.blinkStartedAt, {
    held: G.blinkHeld, auto: G.blinkAuto, reducedMotion: save.reducedMotion,
  });
}
function blinkActive() { return G.blinkAuto || G.blinkHeld; }
// Living Differences (v5): build the per-object animation map for this
// frame. The phase is shared by both panels (same elapsed time, same
// object ids), so a lantern flickers identically left and right and the
// only difference between panels stays the registered mutation. The
// toggle and reduced motion both freeze the pose via animPhaseAt.
function livingAnimById() {
  const map = {};
  if (!G.level) return map;
  const t = now() - G.startedAt;
  for (const a of animatedDiffs(G.level)) {
    const p = animPhaseAt(t, a.objectId, { enabled: save.animatedDiffs, reducedMotion: save.reducedMotion });
    map[a.objectId] = { kind: a.kind, phase: p.phase };
    // a swap/move partner object lives too, so both homes breathe alike
    const d = G.level.diffs[a.id];
    if (d && d.partnerId !== undefined) map[d.partnerId] = { kind: a.kind, phase: p.phase };
  }
  return map;
}
function livingActive() { return save.animatedDiffs && !save.reducedMotion; }
function drawPanel(px, objects, isRight) {
  const side = isRight && blinkActive() ? blinkSide() : 'shifted';
  const shown = isRight && side === 'original' ? G.level.left : objects;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.clip();
  ctx.translate(px, PANEL.y);
  ctx.scale(SCALE, SCALE);
  // synced zoom/pan around the pan centre
  ctx.translate(SCENE_W / 2 + G.panX, SCENE_H / 2 + G.panY);
  ctx.scale(G.zoom, G.zoom);
  ctx.translate(-SCENE_W / 2 - G.panX, -SCENE_H / 2 - G.panY);
  drawScene(ctx, G.level.scene, shown, {
    contrast: save.contrast,
    photo: G.mode === 'daily' && G.variant && G.variant.photo,
    photoLabel: `PHOTO OF THE DAY · ${G.dailyDate}`,
    animById: livingAnimById(),
  });
  // hint stage 1: quadrant glow
  if (G.hintInfo && now() < G.hintUntil && G.hintInfo.stage === 1) {
    const q = G.hintInfo.quadrant;
    ctx.fillStyle = 'rgba(255,210,75,0.22)';
    ctx.fillRect((q % 2) * SCENE_W / 2, Math.floor(q / 2) * SCENE_H / 2, SCENE_W / 2, SCENE_H / 2);
    ctx.strokeStyle = '#ffd24b'; ctx.lineWidth = 3;
    ctx.strokeRect((q % 2) * SCENE_W / 2 + 4, Math.floor(q / 2) * SCENE_H / 2 + 4, SCENE_W / 2 - 8, SCENE_H / 2 - 8);
  }
  // found rings on both panels: each ring springs in with an expanding
  // gold burst for ~700ms after the find, then settles to a gentle pulse
  const pulse = save.reducedMotion ? 0 : Math.sin(now() / 300) * 1.5;
  for (const d of G.level.diffs) {
    if (!G.found.has(d.id)) continue;
    const age = now() - (G.findTimes[d.id] ?? -10000);
    const spring = save.reducedMotion || age >= 350 ? 1 : 0.55 + 0.45 * (1 - Math.pow(1 - age / 350, 3));
    const marker = save.colorblind ? markerFor(Math.max(0, G.findOrder.indexOf(d.id))) : null;
    for (const z of d.zones) {
      drawRing(ctx, z.x, z.y, z.r * 0.82 * spring, pulse, marker);
      if (!save.reducedMotion && age >= 0 && age < 700) drawRingBurst(ctx, z.x, z.y, z.r * 0.82, age / 700);
    }
  }
  // hint stage 2: ring on the object
  if (G.hintInfo && now() < G.hintUntil && G.hintInfo.stage === 2) {
    drawRing(ctx, G.hintInfo.x, G.hintInfo.y, G.hintInfo.r, 4 + pulse * 2);
  }
  // miss flash
  if (G.missFlash && now() - G.missFlash.at < 500) {
    ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 4;
    const { x, y } = G.missFlash, s = 12;
    ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke();
  }
  // keyboard finder
  if (G.keyboardMode && (G.finder.panel === 1) === isRight) {
    ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(G.finder.x, G.finder.y, 18, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.finder.x - 26, G.finder.y); ctx.lineTo(G.finder.x + 26, G.finder.y); ctx.moveTo(G.finder.x, G.finder.y - 26); ctx.lineTo(G.finder.x, G.finder.y + 26); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.stroke();
  text(isRight ? 'THE SHIFTED TWIN' : 'THE ORIGINAL', px + PANEL.w / 2, PANEL.y - 12, 15, '#cbbf9f', 'center', true);
  if (isRight && blinkActive()) {
    // Blink state chip: shape + words, readable without colour cues
    const label = side === 'original' ? 'BLINK COMPARE · SHOWING ORIGINAL' : 'BLINK COMPARE · SHOWING SHIFTED';
    ctx.fillStyle = 'rgba(10,8,20,0.88)';
    ctx.beginPath(); ctx.roundRect(px + PANEL.w / 2 - 170, PANEL.y + 12, 340, 34, 9); ctx.fill();
    ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#7fe3ff';
    const bx = px + PANEL.w / 2 - 148, by = PANEL.y + 29;
    ctx.beginPath(); ctx.moveTo(bx, by - 7); ctx.lineTo(bx + 7, by); ctx.lineTo(bx, by + 7); ctx.lineTo(bx - 7, by); ctx.fill();
    text(label, px + PANEL.w / 2 + 10, PANEL.y + 35, 15, '#f3ead8', 'center', true);
  }
  if (isRight && G.level) {
    // Living Differences chip: star glyph + words, under the Blink chip
    const living = animatedDiffs(G.level).length;
    const label = livingActive()
      ? `LIVING DIFFERENCES · ${living} ANIMATED`
      : (save.reducedMotion ? 'LIVING DIFFERENCES · STILL (REDUCED MOTION)' : 'LIVING DIFFERENCES · OFF');
    const cy = PANEL.y + (blinkActive() ? 54 : 12);
    ctx.fillStyle = 'rgba(10,8,20,0.88)';
    ctx.beginPath(); ctx.roundRect(px + PANEL.w / 2 - 170, cy, 340, 30, 9); ctx.fill();
    ctx.strokeStyle = livingActive() ? '#ffd24b' : '#6b6285'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = livingActive() ? '#ffd24b' : '#9a8d6d';
    const sx = px + PANEL.w / 2 - 148, sy = cy + 15;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? 3.2 : 7; const qx = sx + Math.cos(a) * rad, qy = sy + Math.sin(a) * rad; i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); }
    ctx.closePath(); ctx.fill();
    text(label, px + PANEL.w / 2 + 10, cy + 20, 13.5, '#f3ead8', 'center', true);
  }
}
function drawMagnifier() {
  if (!G.magnifier || screen !== 'play') return;
  const inLeft = G.mouse.x >= PANEL.lx && G.mouse.x <= PANEL.lx + PANEL.w;
  const inRight = G.mouse.x >= PANEL.rx && G.mouse.x <= PANEL.rx + PANEL.w;
  if (!inLeft && !inRight) return;
  const wide = workshopState(totalStars()).some((w) => w.done && w.tool === 'Wider magnifier');
  const R = wide ? 110 : 84;
  const s = toScene(G.mouse.x, G.mouse.y);
  if (!s) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(G.mouse.x, G.mouse.y, R, 0, 7); ctx.clip();
  ctx.fillStyle = '#120e22'; ctx.fillRect(G.mouse.x - R, G.mouse.y - R, R * 2, R * 2);
  // centre the scene point under the cursor, magnified 2.2x over the panel view
  ctx.translate(G.mouse.x, G.mouse.y);
  ctx.scale(2.2 * SCALE * G.zoom, 2.2 * SCALE * G.zoom);
  ctx.translate(-s.x, -s.y);
  const magObjects = inLeft || (blinkActive() && blinkSide() === 'original') ? G.level.left : G.level.right;
  drawScene(ctx, G.level.scene, magObjects, {
    contrast: save.contrast,
    photo: G.mode === 'daily' && G.variant && G.variant.photo,
    photoLabel: `PHOTO OF THE DAY · ${G.dailyDate}`,
    animById: livingAnimById(),
  });
  ctx.restore();
  ctx.strokeStyle = '#ffd24b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(G.mouse.x, G.mouse.y, R, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(G.mouse.x + R * 0.7, G.mouse.y + R * 0.7); ctx.lineTo(G.mouse.x + R * 1.15, G.mouse.y + R * 1.15); ctx.stroke();
}
function drawPlay() {
  bg();
  const left = G.level.diffCount - G.found.size;
  text('TWINLIGHT ATELIER', 36, 46, 30, '#ffd98a', 'left', true);
  text(`${MODES[G.mode].name} · ${G.level.scene.name}`, 36, 74, 18, '#cbbf9f');
  const variantShort = G.variant && (G.variant.photo ? 'sepia print, dated frame' : G.variant.timed ? `${G.variant.seconds}-second clock` : G.variant.typePool ? 'subtle shifts only' : 'the plain twin');
  text(G.mode === 'daily' && G.variant ? `${G.variant.name} — ${variantShort}` : G.level.scene.tag, 36, 97, 15, '#9a8d6d');
  text(NUMBERS_LINE, 36, 120, 9.9, '#e8b34b');
  const snd = sceneSound(G.sceneId);
  text(`Sound · ${snd.name}${save.muted ? ' (muted)' : ''}`, 36, 140, 13.5, '#8fe3c0');
  // the big remaining counter — readable at thumbnail size
  panel(W / 2 - 130, 18, 260, 104, 'rgba(20,16,34,0.95)');
  text(`${left} LEFT`, W / 2, 78, 52, left === 0 ? '#8fe3c0' : '#ffd24b', 'center', true);
  text(`found ${G.found.size} of ${G.level.diffCount}`, W / 2, 106, 17, '#f3ead8', 'center');
  // pips
  for (let i = 0; i < G.level.diffCount; i++) {
    ctx.fillStyle = i < G.found.size ? '#ffd24b' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W / 2 - (G.level.diffCount - 1) * 11 + i * 22, 132, 7, 0, 7); ctx.fill();
  }
  const cfg = MODES[G.mode];
  const timeStr = isTimed() ? `${Math.max(0, Math.ceil(G.timeLeft))}s` : `${Math.floor(elapsed() / 60)}:${String(Math.floor(elapsed() % 60)).padStart(2, '0')}`;
  if (G.mode === 'duel' && G.duel) {
    // pass-and-play scoreboard: both players, current turn lit gold
    for (let p = 0; p < 2; p++) {
      const bx = W - 36 - (1 - p) * 196;
      const active = G.duel.turn === p && !G.over;
      panel(bx - 180, 16, 180, 84, active ? 'rgba(232,179,75,0.28)' : 'rgba(20,16,34,0.92)', active ? '#ffd24b' : '#6b6285');
      text(`PLAYER ${p + 1}${active ? ' · TURN' : ''}`, bx - 90, 42, 15, active ? '#ffd24b' : '#cbbf9f', 'center', true);
      text(`${G.duel.scores[p]}`, bx - 90, 74, 30, '#f3ead8', 'center', true);
      text(`found ${G.duel.foundBy[p]} · miss ${G.duel.misses[p]} · streak ×${G.duel.streaks[p]}`, bx - 90, 94, 12.5, '#cbbf9f', 'center');
    }
    text(`Elapsed ${timeStr} · find keeps the turn, miss passes it`, W - 36, 122, 14, '#9a8d6d', 'right');
  } else {
    const liveScore = scoreFor(G.found.size, G.misses, G.hintsUsed, G.bestStreakRun) + expertBonusFor(G.found.size, G.mode);
    text(`Score ${liveScore}`, W - 36, 46, 22, '#f3ead8', 'right', true);
    text(`Streak ×${G.streak} · Misses ${G.misses} · ${isTimed() ? 'Time' : 'Elapsed'} ${timeStr}`, W - 36, 76, 17, '#cbbf9f', 'right');
    if (G.mode === 'expert') {
      ctx.fillStyle = 'rgba(255,107,94,0.2)';
      ctx.beginPath(); ctx.roundRect(W - 376, 88, 340, 30, 8); ctx.fill();
      ctx.strokeStyle = '#ff9d6b'; ctx.lineWidth = 1.5; ctx.stroke();
      text(`EXPERT · NO HINTS · MISS −${MODES.expert.missSeconds}s · +${MODES.expert.bonusPerFind}/FIND`, W - 206, 109, 13.5, '#ffb37f', 'center', true);
    }
  }
  drawPanel(PANEL.lx, G.level.left, false);
  drawPanel(PANEL.rx, G.level.right, true);
  drawMagnifier();
  // controls row
  const by = PANEL.y + PANEL.h + 14;
  const hintsLeft = Math.max(0, G.hintSlots - G.hintsUsed);
  const expert = G.mode === 'expert';
  button(36, by, 132, 44, expert ? 'No hints (Expert)' : G.mode === 'duel' ? 'Hint (passes turn)' : `Hint (${hintsLeft})`, useHint, { primary: !expert && (G.mode === 'duel' || hintsLeft > 0), size: expert ? 12 : 15 });
  button(176, by, 150, 44, G.blinkAuto ? 'Blink: ON' : 'Blink Compare', () => {
    G.blinkAuto = !G.blinkAuto;
    G.blinkStartedAt = now();
    announce(G.blinkAuto
      ? (save.reducedMotion ? 'Blink Compare on. Reduced motion is on, so hold B to peek at the original instead of auto-flicker.' : 'Blink Compare on: the right panel alternates original and shifted. Hold B to pin the original.')
      : 'Blink Compare off.');
  }, { primary: G.blinkAuto, size: 14 });
  button(334, by, 138, 44, livingActive() ? 'Living: ON' : 'Living diffs', () => {
    save.animatedDiffs = !save.animatedDiffs;
    persist();
    announce(save.animatedDiffs
      ? (save.reducedMotion ? 'Living Differences on, but reduced motion keeps them still. Turn Motion to full in the menu to animate.' : 'Living Differences on: lanterns flicker, kites flutter, buoys bob — identically on both panels.')
      : 'Living Differences off: every object holds still.');
  }, { primary: livingActive(), size: 13.5 });
  button(480, by, 86, 44, G.magnifier ? 'Lens: on' : 'Lens', () => { G.magnifier = !G.magnifier; }, { size: 14 });
  button(574, by, 100, 44, `Zoom ${G.zoom.toFixed(1)}×`, () => { G.zoom = G.zoom >= 2 ? 1 : G.zoom + 0.5; if (G.zoom === 1) { G.panX = 0; G.panY = 0; } }, { size: 14 });
  button(682, by, 84, 44, save.muted ? 'Unmute' : 'Mute', () => { save.muted = !save.muted; persist(); }, { size: 14 });
  button(774, by, 112, 44, save.contrast ? 'Contrast: on' : 'Contrast', () => { save.contrast = !save.contrast; persist(); }, { size: 13 });
  button(894, by, 142, 44, save.colorblind ? 'Markers: shape+no.' : 'Markers: gold only', () => { save.colorblind = !save.colorblind; persist(); announce(save.colorblind ? 'Found markers now show a shape badge and number, readable without colour cues.' : 'Found markers are plain gold rings.'); }, { size: 12 });
  button(1044, by, 96, 44, 'Restart', () => startLevel(G.mode, { index: G.levelIndex, sceneId: G.sceneId, round: G.endlessRound, date: G.dailyDate }), { size: 14 });
  button(1148, by, 96, 44, 'Menu', () => { screen = 'menu'; }, { size: 14 });
  text('Click either panel · Arrows+Enter/Space · Tab switches · hold B = Blink peek · drag pans', W - 36, by - 2, 11.5, '#9a8d6d', 'right');
  drawTransition();
  if (G.over) drawWinOverlay();
}
// Level transition: the twin panels fade in under a title card naming the
// level and scene. ~650ms, skipped entirely under reduced motion.
function drawTransition() {
  const age = now() - G.transAt;
  if (save.reducedMotion || age < 0 || age > 650) return;
  const t = age / 650;
  ctx.fillStyle = `rgba(10,8,20,${(1 - t) * 0.85})`;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 3) * (1 - Math.max(0, t - 0.6) / 0.4);
  text(G.transTitle, W / 2, H / 2 - 10, 34, '#ffd98a', 'center', true);
  text(G.level.scene.tag, W / 2, H / 2 + 26, 19, '#cbbf9f', 'center');
  text(`Find ${G.level.diffCount} differences`, W / 2, H / 2 + 56, 17, '#e8b34b', 'center', true);
  ctx.restore();
}
function fmtTime(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
// The local Blitz top-10, drawn wherever a board fits (menu, results, daily).
function drawLeaderboard(x, y, w, opts = {}) {
  const board = save.blitzBoard || [];
  const rows = opts.rows || 10;
  text('BLITZ LEADERBOARD — TOP 10', x, y, opts.titleSize || 17, '#ffd98a', 'left', true);
  if (!board.length) {
    text('No Blitz scores yet — finish a Blitz to claim the board.', x, y + 28, 14.5, '#9a8d6d');
    return;
  }
  board.slice(0, rows).forEach((e, i) => {
    const ry = y + 30 + i * (opts.rowH || 21);
    const mine = opts.highlight === i;
    text(`${i + 1}.`, x, ry, 15, mine ? '#ffd24b' : '#9a8d6d', 'left', true);
    text(e.name, x + 34, ry, 15, mine ? '#ffd24b' : '#f3ead8', 'left', true);
    text(`${e.score}`, x + w - 110, ry, 15, mine ? '#ffd24b' : '#f3ead8', 'right', true);
    text(`${e.found} found · ${e.misses} miss`, x + w, ry, 13, '#9a8d6d', 'right');
  });
}
// 3-letter initials entry: type A-Z, or click a slot to cycle its letter.
function drawInitialsEntry(x, y) {
  text('NEW BOARD SCORE — YOUR INITIALS', x, y, 15, '#ffd24b', 'left', true);
  for (let i = 0; i < 3; i++) {
    const ch = (G.initialsDraft[i] || 'A').toUpperCase();
    button(x + i * 52, y + 12, 44, 44, ch, () => {
      const arr = (G.initialsDraft + 'AAA').slice(0, 3).split('');
      arr[i] = String.fromCharCode(65 + ((arr[i].charCodeAt(0) - 64) % 26));
      G.initialsDraft = arr.join('');
    }, { size: 22 });
  }
  button(x + 170, y + 12, 120, 44, 'Save', commitInitials, { primary: true });
  text('Type A–Z, ⌫ deletes, Enter saves. Click a letter to cycle it.', x, y + 82, 13, '#9a8d6d');
}
function drawWinOverlay() {
  ctx.fillStyle = 'rgba(10,8,20,0.72)'; ctx.fillRect(0, 0, W, H);
  const px = W / 2 - 390, py = 168, pw = 780, ph = 452;
  panel(px, py, pw, ph);
  const b = G.breakdown || scoreBreakdown(G.found.size, G.misses, G.hintsUsed, G.bestStreakRun, elapsed(), G.mode === 'expert');
  if (G.mode === 'duel' && G.duel) {
    const winner = duelWinner(G.duel, G.level.diffCount);
    text(winner === -1 ? 'A PERFECT DRAW' : `PLAYER ${winner + 1} WINS THE DUEL`, W / 2, py + 58, 34, '#ffd98a', 'center', true);
    text('The twins agree again — one keeper saw more.', W / 2, py + 90, 17, '#cbbf9f', 'center');
    for (let p = 0; p < 2; p++) {
      const cx = W / 2 - 190 + p * 380;
      panel(cx - 170, py + 120, 340, 170, winner === p ? 'rgba(232,179,75,0.25)' : 'rgba(255,255,255,0.05)', winner === p ? '#ffd24b' : '#6b6285');
      text(`PLAYER ${p + 1}${winner === p ? ' ★' : ''}`, cx, py + 158, 20, winner === p ? '#ffd24b' : '#f3ead8', 'center', true);
      text(`${G.duel.scores[p]}`, cx, py + 206, 42, '#f3ead8', 'center', true);
      text(`Found ${G.duel.foundBy[p]} · Misses ${G.duel.misses[p]}`, cx, py + 240, 16, '#cbbf9f', 'center');
      text(`Best streak ×${G.duel.bestStreaks[p]}`, cx, py + 264, 16, '#cbbf9f', 'center');
    }
    text(`All ${G.level.diffCount} differences found in ${fmtTime(b.elapsedSec)} · finds keep the turn, misses pass it (−25).`, W / 2, py + 330, 16, '#cbbf9f', 'center');
    button(W / 2 - 230, py + 360, 210, 50, 'Rematch', () => startLevel('duel', { sceneId: G.sceneId, salt: Date.now() % 997 }), { primary: true });
  } else if (G.won) {
    text('THE TWINS AGREE AGAIN', W / 2, py + 56, 32, '#ffd98a', 'center', true);
    text('★'.repeat(b.stars) + '☆'.repeat(3 - b.stars), W / 2, py + 104, 42, '#ffd24b', 'center');
    // left: the score breakdown, component by component
    const lx = px + 44, lw = 350;
    text('SCORE BREAKDOWN', lx, py + 148, 17, '#ffd98a', 'left', true);
    const rows = [
      [b.expertBonus ? `Found ${b.found} × 100 + Expert +25/find` : `Found ${b.found} × 100`, `+${b.foundPts + (b.expertBonus || 0)}`],
      [`Best streak ×${b.streak} bonus`, `+${b.streakPts}`],
      [`Misses ${b.misses} × −25`, `−${b.missPenalty}`],
      [b.expertBonus ? 'Hints — none in Expert' : `Hints ${b.hintsUsed} × −40`, `−${b.hintPenalty}`],
      [`Time ${fmtTime(b.elapsedSec)} · Accuracy ${b.accuracy}%`, ''],
    ];
    rows.forEach(([label, val], i) => {
      text(label, lx, py + 180 + i * 30, 16.5, '#e8dfc8');
      if (val) text(val, lx + lw, py + 180 + i * 30, 16.5, val.startsWith('−') ? '#ff9d6b' : '#8fe3c0', 'right', true);
    });
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(lx, py + 322); ctx.lineTo(lx + lw, py + 322); ctx.stroke();
    text('TOTAL', lx, py + 354, 20, '#f3ead8', 'left', true);
    text(`${b.total}`, lx + lw, py + 356, 30, '#ffd24b', 'right', true);
    text(b.starReason, lx, py + 376, 14.5, '#cbbf9f');
    // right: Blitz board (with initials entry when qualified) or workshop
    const rx = px + 440;
    if (G.mode === 'blitz') {
      drawLeaderboard(rx, py + 148, 300, { rows: G.enteringInitials ? 6 : 10, rowH: 20 });
      if (G.enteringInitials) drawInitialsEntry(rx, py + 300);
    } else {
      text('THE WORKSHOP', rx, py + 148, 17, '#ffd98a', 'left', true);
      workshopState(totalStars()).forEach((w, i) => {
        text(`${w.done ? '●' : '○'} ${w.name} (${w.stars}★)`, rx, py + 180 + i * 26, 15.5, w.done ? '#8fe3c0' : '#9a8d6d');
      });
      text(`${totalStars()} stars total · ${save.stats.found} differences found lifetime`, rx, py + 330, 15, '#cbbf9f');
      const sAcc = sceneAccuracy(save.sceneStats, G.sceneId);
      const sPlayed = (save.sceneStats[G.sceneId] || {}).played || 0;
      const shortScene = G.level.scene.name.replace('The ', '').replace('Twinlight ', '').replace("Clockmaker's ", '');
      text(sAcc === null ? `${shortScene}: first hunt here` : `${shortScene} accuracy ${sAcc}% · ${sPlayed} hunts`, rx, py + 356, 14.5, '#8fe3c0');
      text('Stars restore the atelier and unlock permanent tools.', rx, py + 380, 14.5, '#9a8d6d');
    }
    if (G.mode === 'campaign' && G.levelIndex < CAMPAIGN_LEVELS - 1) button(W / 2 - 230, py + ph - 66, 210, 50, 'Next level', () => startLevel('campaign', { index: G.levelIndex + 1 }), { primary: true });
    if (G.mode === 'endless') button(W / 2 - 230, py + ph - 66, 210, 50, `Round ${G.endlessRound + 2}`, () => startLevel('endless', { round: G.endlessRound + 1, salt: Date.now() % 997 }), { primary: true });
    if (G.mode === 'daily') button(W / 2 - 230, py + ph - 66, 210, 50, 'Daily result', () => { screen = 'daily'; }, { primary: true });
    if (G.mode === 'challenge') button(W / 2 - 230, py + ph - 66, 210, 50, 'Challenge result', () => { screen = 'daily'; }, { primary: true });
    if (G.mode === 'blitz') button(W / 2 - 230, py + ph - 66, 210, 50, 'Blitz again', () => startLevel('blitz', { sceneId: pickScene(), salt: Date.now() % 997 }), { primary: true });
    if (G.mode === 'expert') button(W / 2 - 230, py + ph - 66, 210, 50, 'Expert again', () => startLevel('expert', { sceneId: pickScene(), salt: Date.now() % 997 }), { primary: true });
  } else {
    text('TIME WINS THIS ROUND', W / 2, py + 70, 32, '#ff9d6b', 'center', true);
    text(`You found ${G.found.size} of ${G.level.diffCount} in ${fmtTime(b.elapsedSec)} · Accuracy ${b.accuracy}%.`, W / 2, py + 116, 19, '#f3ead8', 'center');
    text('The twins keep their secret — for now.', W / 2, py + 146, 17, '#cbbf9f', 'center');
    const lx = px + 44, lw = 350;
    text('SCORE BREAKDOWN', lx, py + 200, 17, '#ffd98a', 'left', true);
    [[`Found ${b.found} × 100`, `+${b.foundPts}`], [`Best streak ×${b.streak} bonus`, `+${b.streakPts}`],
     [`Misses ${b.misses} × −25`, `−${b.missPenalty}`], [`Hints ${b.hintsUsed} × −40`, `−${b.hintPenalty}`]
    ].forEach(([label, val], i) => {
      text(label, lx, py + 232 + i * 30, 16.5, '#e8dfc8');
      text(val, lx + lw, py + 232 + i * 30, 16.5, val.startsWith('−') ? '#ff9d6b' : '#8fe3c0', 'right', true);
    });
    text('TOTAL', lx, py + 372, 20, '#f3ead8', 'left', true);
    text(`${b.total}`, lx + lw, py + 374, 30, '#ffd24b', 'right', true);
    if (G.mode === 'blitz') {
      drawLeaderboard(px + 440, py + 200, 300, { rows: G.enteringInitials ? 5 : 8, rowH: 20 });
      if (G.enteringInitials) drawInitialsEntry(px + 440, py + 330);
    }
    button(W / 2 - 230, py + ph - 66, 210, 50, 'Try again', () => startLevel(G.mode, { index: G.levelIndex, sceneId: G.sceneId, round: G.endlessRound, date: G.dailyDate, salt: Date.now() % 997 }), { primary: true });
  }
  button(W / 2 + 20, py + ph - 66, 210, 50, 'Menu', () => { screen = 'menu'; });
}
// ---------- menu / atelier map / daily ----------
function drawMenu() {
  bg();
  header('Spot the difference', 'two twin canvases, one restless night');
  text('Every night the twin paintings in the atelier shift. Find what changed —', 40, 130, 19, '#f3ead8');
  text('a missing pigment jar, a clock that jumped, a plant that leaned the other way.', 40, 156, 19, '#f3ead8');
  // mini twin preview (real render of the atelier scene)
  const prev = buildLevel('atelier', hashSeed('menu-preview'), 5, 1);
  for (const [px, objs] of [[40, prev.left], [330, prev.right]]) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(px, 190, 270, 281, 10); ctx.clip();
    ctx.translate(px, 190); ctx.scale(270 / SCENE_W, 270 / SCENE_W);
    drawScene(ctx, prev.scene, objs, {});
    ctx.restore();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(px, 190, 270, 281, 10); ctx.stroke();
  }
  ctx.save(); ctx.translate(330, 190); ctx.scale(270 / SCENE_W, 270 / SCENE_W);
  prev.diffs.slice(0, 2).forEach((d, i) => drawRing(ctx, d.zones[0].x, d.zones[0].y, d.zones[0].r * 0.82, 0, markerFor(i)));
  ctx.restore();
  text('5 to find', 475, 500, 18, '#ffd24b', 'center', true);
  // mode buttons
  const bx = 660;
  button(bx, 190, 560, 54, `Campaign — level ${Math.min(CAMPAIGN_LEVELS, save.unlocked)} of ${CAMPAIGN_LEVELS} · ${totalStars()}★`, () => { screen = 'atelier'; }, { primary: true, size: 20 });
  button(bx, 252, 270, 48, 'Timed Blitz', () => startLevel('blitz', { sceneId: pickScene(), salt: Date.now() % 997 }));
  button(bx + 290, 252, 270, 48, 'Zen (no timer)', () => startLevel('zen', { sceneId: pickScene() }));
  const todayVariant = dailyVariant(new Date().toISOString().slice(0, 10));
  const todayStr = new Date().toISOString().slice(0, 10);
  const chDone = !!(save.dailyChallenge.completed || {})[todayStr];
  button(bx, 308, 270, 48, `Daily · ${todayVariant.name}`, () => startLevel('daily'), { size: 15 });
  button(bx + 290, 308, 270, 48, chDone ? `Challenge ✓ · streak ${save.dailyChallenge.streak}` : `Daily Challenge · streak ${save.dailyChallenge.streak}`, () => startLevel('challenge'), { primary: !chDone, size: 14 });
  button(bx, 364, 270, 48, 'Endless', () => startLevel('endless', { salt: Date.now() % 997 }));
  button(bx + 290, 364, 270, 48, 'Mastery replay', () => startLevel('mastery', { sceneId: pickScene(), salt: Date.now() % 997 }));
  button(bx, 420, 270, 44, '2P Duel (pass & play)', () => startLevel('duel', { sceneId: pickScene(), salt: Date.now() % 997 }), { size: 15 });
  button(bx + 290, 420, 270, 44, `Expert hunt${save.expertBest ? ` · best ${save.expertBest}` : ''}`, () => startLevel('expert', { sceneId: pickScene(), salt: Date.now() % 997 }), { size: 14 });
  button(bx, 470, 270, 36, 'Daily, album & board', () => { screen = 'daily'; }, { size: 14 });
  button(bx + 290, 470, 270, 36, 'How to play (3 steps)', () => { onboardingStep = 0; }, { size: 14 });
  // workshop strip
  panel(bx, 514, 560, 92);
  text('THE WORKSHOP', bx + 20, 538, 17, '#ffd98a', 'left', true);
  const ws = workshopState(totalStars());
  ws.forEach((w, i) => {
    text(`${w.done ? '●' : '○'} ${w.name}${w.tool ? ` — ${w.tool}` : ''} (${w.stars}★)`, bx + 20, 558 + i * 11, 12, w.done ? '#8fe3c0' : '#9a8d6d');
  });
  // Blitz leaderboard (top 2 on the menu, full top 10 in results & daily)
  panel(bx, 612, 560, 68);
  drawLeaderboard(bx + 20, 634, 520, { rows: 2, rowH: 16, titleSize: 14 });
  // scene chips + fairness card
  text('Scenes — tap one for a Zen hunt (each has its own sound):', 40, 560, 16, '#ffd98a', 'left', true);
  SCENES.forEach((s, i) => {
    const short = s.name.replace('The ', '').replace('Twinlight ', '').replace("Clockmaker's ", '').replace('Festival of Floating Lights', 'Festival Lights');
    button(40 + (i % 4) * 155, 574 + Math.floor(i / 4) * 50, 148, 42, short, () => startLevel('zen', { sceneId: s.id }), { size: 13 });
  });
  panel(660, 688, 560, 96);
  text('FAIR BY CONSTRUCTION — TESTED', 680, 714, 16, '#ffd98a', 'left', true);
  const fair = [
    'Exactly N solver-verified differences; no overlap; 4 quadrants + frame edge.',
    'Blink Compare flickers the twins; Living Differences animate in sync.',
    'Daily Challenge: same 8-diff hunt for everyone, streak tracked. 3★ = ≤1 miss, no hints.',
  ];
  fair.forEach((f, i) => text(f, 680, 738 + i * 19, 13.5, '#e8dfc8'));
  text(`Accuracy ${save.stats.found + save.stats.misses ? Math.round(100 * save.stats.found / (save.stats.found + save.stats.misses)) : 100}% · Daily streak ${save.streak} · Best streak ×${save.stats.bestStreak}`, 40, 730, 16, '#cbbf9f');
  button(40, 740, 110, 40, save.muted ? 'Unmute' : 'Mute', () => { save.muted = !save.muted; persist(); }, { size: 14 });
  button(160, 740, 170, 40, save.reducedMotion ? 'Motion: reduced' : 'Motion: full', () => { save.reducedMotion = !save.reducedMotion; persist(); }, { size: 14 });
  button(340, 740, 190, 40, save.colorblind ? 'Markers: shape+no.' : 'Markers: gold only', () => { save.colorblind = !save.colorblind; persist(); }, { size: 13 });
  button(540, 740, 170, 40, livingActive() ? 'Living: ON' : 'Living diffs', () => { save.animatedDiffs = !save.animatedDiffs; persist(); }, { primary: livingActive(), size: 13 });
  if (onboardingStep !== null) drawOnboarding();
}
// First-run onboarding (v5): three steps over the menu — compare, mark,
// tools. Shown once (save.onboardingSeen), reopenable from How to play.
// Buttons are registered after the menu's, and pointerup takes the first
// hit, so the overlay clears the button list to own its clicks.
function drawOnboarding() {
  buttons = [];
  ctx.fillStyle = 'rgba(8,6,16,0.78)'; ctx.fillRect(0, 0, W, H);
  const px = W / 2 - 360, py = 210, pw = 720, ph = 360;
  panel(px, py, pw, ph);
  const step = ONBOARDING_STEPS[onboardingStep];
  text('WELCOME TO THE ATELIER', W / 2, py + 52, 20, '#9a8d6d', 'center', true);
  text(step.title, W / 2, py + 102, 32, '#ffd98a', 'center', true);
  // simple word wrap for the step body
  const words = step.body.split(' ');
  const lines = [];
  let line = '';
  for (const wd of words) {
    if ((line + ' ' + wd).trim().length > 62) { lines.push(line.trim()); line = wd; }
    else line += ' ' + wd;
  }
  if (line.trim()) lines.push(line.trim());
  lines.forEach((ln, i) => text(ln, W / 2, py + 148 + i * 26, 18, '#f3ead8', 'center'));
  // step dots: filled = reached (shape + number, not colour alone)
  ONBOARDING_STEPS.forEach((s, i) => {
    ctx.fillStyle = i <= onboardingStep ? '#ffd24b' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W / 2 - 44 + i * 44, py + 252, 11, 0, 7); ctx.fill();
    text(`${i + 1}`, W / 2 - 44 + i * 44, py + 257, 12, i <= onboardingStep ? '#241a08' : '#9a8d6d', 'center', true);
  });
  const go = (action) => {
    const r = onboardingNext(onboardingStep, action);
    onboardingStep = r.step;
    if (r.done) {
      onboardingStep = null;
      save.onboardingSeen = true;
      persist();
      announce('Onboarding complete. Pick Campaign to begin, or tap a scene for a Zen hunt.');
    }
  };
  if (onboardingStep > 0) button(px + 40, py + ph - 66, 130, 46, 'Back', () => go('back'));
  button(px + 180, py + ph - 66, 130, 46, 'Skip', () => go('skip'));
  button(px + pw - 250, py + ph - 66, 210, 46, step.action === 'start' ? 'Start hunting' : 'Next', () => go(step.action === 'start' ? 'start' : 'next'), { primary: true });
}
function pickScene() { return SCENES[Math.floor(Math.random() * SCENES.length)].id; }

function drawAtelier() {
  bg();
  header('Campaign map', 'stars restore the workshop');
  // workshop illustration (left): lamp, twin frames, pigment shelf, gear wall, easels
  panel(36, 120, 470, 560);
  text('THE WORKSHOP', 60, 158, 22, '#ffd98a', 'left', true);
  text(`${totalStars()} stars earned`, 60, 184, 16, '#cbbf9f');
  const ws = workshopState(totalStars());
  const on = (i) => ws[i].done;
  // lamp
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.moveTo(270, 200); ctx.lineTo(270, 236); ctx.stroke();
  if (on(0)) { const g = ctx.createRadialGradient(270, 252, 4, 270, 252, 120); g.addColorStop(0, 'rgba(255,217,138,0.5)'); g.addColorStop(1, 'rgba(255,217,138,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(270, 252, 120, 0, 7); ctx.fill(); }
  ctx.fillStyle = on(0) ? '#ffd98a' : '#555'; ctx.beginPath(); ctx.arc(270, 252, 15, 0, 7); ctx.fill();
  // twin frames
  for (const cx of [150, 390]) {
    ctx.fillStyle = on(1) ? '#efe6d0' : '#3a3450'; ctx.fillRect(cx - 55, 300, 110, 84);
    ctx.strokeStyle = on(1) ? '#e8b34b' : '#6b6285'; ctx.lineWidth = 5; ctx.strokeRect(cx - 55, 300, 110, 84);
    if (on(1)) { ctx.fillStyle = '#d95f4b'; ctx.beginPath(); ctx.arc(cx - 16, 330, 12, 0, 7); ctx.fill(); ctx.fillStyle = '#4ba3d9'; ctx.fillRect(cx + 4, 346, 30, 22); }
  }
  // pigment shelf
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(80, 452, 380, 8);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = on(2) ? ['#d95f4b', '#e8b34b', '#4ba3d9', '#7bc96f', '#b07fe0', '#e07fb0', '#4bd9c0', '#e8e3d5'][i] : '#4a4360';
    ctx.fillRect(92 + i * 46, 420, 30, 32);
  }
  // gear wall + easels
  ctx.strokeStyle = on(3) ? '#e8b34b' : '#5a5470'; ctx.lineWidth = 4;
  for (const [gx, gy, gr] of [[120, 530, 26], [180, 556, 17], [420, 540, 21]]) { ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(gx, gy, gr * 0.4, 0, 7); ctx.stroke(); }
  ctx.strokeStyle = on(4) ? '#ffd24b' : '#6b4a2a'; ctx.lineWidth = 5;
  for (const cx of [270, 340]) {
    ctx.beginPath(); ctx.moveTo(cx - 26, 600); ctx.lineTo(cx, 512); ctx.lineTo(cx + 26, 600); ctx.stroke();
    ctx.fillStyle = on(4) ? '#efe6d0' : '#3a3450'; ctx.fillRect(cx - 20, 522, 40, 34);
    ctx.strokeStyle = on(4) ? '#ffd24b' : '#6b4a2a'; ctx.lineWidth = 3; ctx.strokeRect(cx - 20, 522, 40, 34);
    ctx.lineWidth = 5;
  }
  ws.forEach((w, i) => text(`${w.done ? '●' : '○'} ${w.name} (${w.stars}★)${w.tool ? ` → ${w.tool}` : ''}`, 540, 150 + i * 24, 15, w.done ? '#8fe3c0' : '#9a8d6d'));
  // campaign map (right): 54 nodes on a winding path — one column per
  // scene (9), one row per tier; scene headers carry star progress bars,
  // the next node pulses, locked nodes show a padlock (shape, not colour)
  const map = campaignMapState(save.stars, save.unlocked);
  text(`CAMPAIGN MAP — 54 LEVELS · ${map.totalStars}/${map.maxStars}★ · ${map.completed} CLEARED`, 540, 288, 18, '#ffd98a', 'left', true);
  const colW = 78, nodeW = 70, rowH = 60, mapX = 542, mapY = 352;
  const nodeXY = (i) => ({ x: mapX + (i % 9) * colW, y: mapY + Math.floor(i / 9) * rowH });
  // scene column headers + per-scene progress bars
  SCENES.forEach((sc, ci) => {
    const hx = mapX + ci * colW;
    const ps = map.perScene[ci];
    const short = sc.name.replace('The ', '').replace('Twinlight ', '').replace("Clockmaker's ", '').replace('Festival of Floating Lights', 'Festival').replace('Candlelit Library', 'Library').replace('Midnight Kitchen', 'Kitchen').replace('Glass Garden', 'Garden').replace('Last Train Station', 'Station').replace('Lantern Market', 'Market').replace('Twin Harbor', 'Harbor');
    text(short, hx + nodeW / 2, 312, 11, sc.accent, 'center', true);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.roundRect(hx, 320, nodeW, 9, 4); ctx.fill();
    ctx.fillStyle = sc.accent;
    if (ps.stars) { ctx.beginPath(); ctx.roundRect(hx, 320, nodeW * ps.stars / ps.max, 9, 4); ctx.fill(); }
    text(`${ps.stars}/${ps.max}★`, hx + nodeW / 2, 344, 11, '#cbbf9f', 'center');
  });
  // winding path through node centres, in play order
  ctx.strokeStyle = 'rgba(232,179,75,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  map.nodes.forEach((n, i) => {
    const { x, y } = nodeXY(i);
    if (i === 0) ctx.moveTo(x + nodeW / 2, y + 22);
    else ctx.lineTo(x + nodeW / 2, y + 22);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  for (const n of map.nodes) {
    const { x, y } = nodeXY(n.index);
    const sc = SCENES.find((s) => s.id === n.sceneId);
    ctx.fillStyle = n.locked ? 'rgba(255,255,255,0.05)' : (n.stars ? 'rgba(232,179,75,0.9)' : 'rgba(255,255,255,0.15)');
    ctx.beginPath(); ctx.roundRect(x, y, nodeW, 46, 10); ctx.fill();
    ctx.strokeStyle = n.current ? '#7fe3ff' : sc.accent;
    ctx.lineWidth = n.current ? 3 : 1.5;
    ctx.stroke();
    const nodeInk = n.locked ? '#8a84a0' : (n.stars ? '#241a08' : '#f3ead8');
    if (n.locked) {
      // padlock glyph: body + shackle
      ctx.strokeStyle = nodeInk; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(x + nodeW / 2, y + 18, 6, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = nodeInk; ctx.fillRect(x + nodeW / 2 - 8, y + 18, 16, 13);
      ctx.fillStyle = 'rgba(20,16,34,0.9)'; ctx.beginPath(); ctx.arc(x + nodeW / 2, y + 24, 2.4, 0, 7); ctx.fill();
      text('locked', x + nodeW / 2, y + 43, 10.5, nodeInk, 'center');
    } else {
      text(`${n.index + 1}`, x + nodeW / 2, y + 21, 17, nodeInk, 'center', true);
      text('★'.repeat(n.stars) + '☆'.repeat(3 - n.stars), x + nodeW / 2, y + 39, 12.5, nodeInk, 'center');
      if (n.current) text('NEXT', x + nodeW / 2, y - 5, 10.5, '#7fe3ff', 'center', true);
      buttons.push({ x, y, w: nodeW, h: 46, fn: () => startLevel('campaign', { index: n.index }) });
    }
  }
  for (let t = 0; t < 6; t++) text(`T${t + 1}`, mapX - 12, mapY + t * rowH + 27, 11, '#9a8d6d', 'right', true);
  text('Column = scene · Row = tier · dashed = play order · cyan = next.', 540, 730, 14, '#cbbf9f');
  button(36, 700, 160, 46, 'Menu', () => { screen = 'menu'; });
  button(1010, 700, 220, 46, 'Play next level', () => startLevel('campaign', { index: Math.min(CAMPAIGN_LEVELS - 1, save.unlocked - 1) }), { primary: true });
}

function drawDaily() {
  bg();
  const date = G.dailyDate || new Date().toISOString().slice(0, 10);
  header('Daily twin & album', `same twin for everyone · ${date} UTC`);
  const rec = save.daily[date];
  panel(36, 120, 600, 300);
  const variant = dailyVariant(date);
  text(`DAILY — ${date}`, 60, 160, 24, '#ffd98a', 'left', true);
  text(`This week: ${variant.name}`, 612, 160, 18, '#8fe3c0', 'right', true);
  text(variant.blurb, 612, 184, 14, '#cbbf9f', 'right');
  if (rec) {
    text(`Found ${rec.found}/${rec.total} · Misses ${rec.misses}`, 60, 196, 19, '#f3ead8');
    // share grid: gold = clean find, red = miss, in click order
    const seq = (rec.seq || '').split('');
    seq.forEach((ch, i) => {
      ctx.fillStyle = ch === 'G' ? '#ffd24b' : '#ff6b5e';
      ctx.beginPath(); ctx.roundRect(60 + (i % 10) * 34, 220 + Math.floor(i / 10) * 34, 28, 28, 5); ctx.fill();
    });
    text('Share grid — gold: found · red: miss, in the order you clicked.', 60, 330, 15, '#cbbf9f');
    text(`Twinlight Atelier ${date}: ${rec.found}/${rec.total} ${seq.map((c) => (c === 'G' ? '🟨' : '🟥')).join('')}`, 60, 358, 14, '#9a8d6d');
  } else {
    text('Today\'s twin is unplayed. One seed, the same for every player.', 60, 200, 18, '#f3ead8');
    button(60, 230, 240, 52, 'Play today\'s daily', () => startLevel('daily'), { primary: true });
  }
  text(`Daily streak: ${save.streak} day${save.streak === 1 ? '' : 's'}`, 60, 396, 19, '#8fe3c0', 'left', true);
  const chRec = (save.dailyChallenge.completed || {})[date];
  text(chRec
    ? `Daily Challenge ${date}: done ${chRec.found}/${chRec.total} · streak ${save.dailyChallenge.streak} (best ${save.dailyChallenge.best})`
    : `Daily Challenge ${date}: 8 differences, 150s — streak ${save.dailyChallenge.streak} (best ${save.dailyChallenge.best})`, 612, 396, 14.5, '#ffd24b', 'right', true);
  // (the Play Challenge button sits in the bottom row, beside Play daily)
  // streak calendar: last 35 days
  panel(660, 120, 584, 300);
  text('STREAK CALENDAR — LAST 35 DAYS', 684, 160, 19, '#ffd98a', 'left', true);
  const today = Date.parse(date);
  for (let i = 34; i >= 0; i--) {
    const d = new Date(today - i * 86400000).toISOString().slice(0, 10);
    const idx = 34 - i, cx = 684 + (idx % 7) * 78, cy = 190 + Math.floor(idx / 7) * 42;
    const done = !!save.daily[d];
    ctx.fillStyle = done ? '#ffd24b' : 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.roundRect(cx, cy, 66, 34, 7); ctx.fill();
    text(d.slice(8), cx + 33, cy + 23, 15, done ? '#241a08' : '#9a8d6d', 'center', true);
  }
  // album + stats (left) and the Blitz board (right)
  panel(36, 444, 800, 240);
  text('ALBUM OF RESTORED SCENES', 60, 484, 20, '#ffd98a', 'left', true);
  const mapState = campaignMapState(save.stars, save.unlocked);
  SCENES.forEach((s, i) => {
    const x = 48 + i * 84;
    const lvl = buildLevel(s.id, hashSeed(`album-${s.id}`), 4, 1);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, 500, 78, 86, 8); ctx.clip();
    ctx.translate(x, 500); ctx.scale(78 / SCENE_W, 86 / SCENE_H);
    drawScene(ctx, lvl.scene, lvl.left, { animById: {} });
    ctx.restore();
    ctx.strokeStyle = s.accent; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, 500, 78, 86, 8); ctx.stroke();
    const ps = mapState.perScene[i];
    const acc = sceneAccuracy(save.sceneStats, s.id);
    const played = (save.sceneStats[s.id] || {}).played || 0;
    text(s.name.replace('The ', '').replace('Twinlight ', '').replace("Clockmaker's ", '').replace('Festival of Floating Lights', 'Festival'), x + 39, 604, 10, '#f3ead8', 'center', true);
    // per-scene campaign progress bar under each album thumbnail
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.roundRect(x, 612, 78, 8, 4); ctx.fill();
    ctx.fillStyle = s.accent;
    if (ps.stars) { ctx.beginPath(); ctx.roundRect(x, 612, 78 * ps.stars / ps.max, 8, 4); ctx.fill(); }
    text(`${ps.stars}★ of ${ps.max} · ${ps.cleared}/${ps.levels} lv`, x + 39, 636, 10, '#cbbf9f', 'center');
    text(acc === null ? 'no hunts yet' : `acc ${acc}% · ${played} hunts`, x + 39, 652, 9.5, '#8fe3c0', 'center');
  });
  // per-mode accuracy (v5): where the keeper's eye is sharpest, by mode
  const modeLine = ['campaign', 'blitz', 'zen', 'daily', 'challenge', 'expert', 'duel']
    .map((m) => { const a = modeAccuracy(save.modeStats, m); return `${MODES[m].name} ${a === null ? '—' : a + '%'}`; })
    .join(' · ');
  text(`Accuracy by mode: ${modeLine}`, 60, 676, 12.5, '#ffd98a');
  panel(852, 444, 392, 240);
  drawLeaderboard(876, 484, 344, { rows: 8, rowH: 21 });
  const acc = save.stats.found + save.stats.misses ? Math.round(100 * save.stats.found / (save.stats.found + save.stats.misses)) : 100;
  text(`Lifetime: ${save.stats.found} differences found · accuracy ${acc}% · best streak ×${save.stats.bestStreak} · ${totalStars()}★ total`, 60, 712, 17, '#cbbf9f');
  button(36, 740, 160, 44, 'Menu', () => { screen = 'menu'; });
  button(210, 740, 240, 44, 'Play daily', () => startLevel('daily'), { primary: true });
  button(464, 740, 260, 44, chRec ? 'Challenge done ✓' : 'Play Daily Challenge', () => startLevel('challenge', { date }), { primary: !chRec, size: 15 });
}
// ---------- input ----------
function toScene(mx, my) {
  const inLeft = mx >= PANEL.lx && mx <= PANEL.lx + PANEL.w && my >= PANEL.y && my <= PANEL.y + PANEL.h;
  const inRight = mx >= PANEL.rx && mx <= PANEL.rx + PANEL.w && my >= PANEL.y && my <= PANEL.y + PANEL.h;
  if (!inLeft && !inRight) return null;
  const px = inLeft ? PANEL.lx : PANEL.rx;
  let x = (mx - px) / SCALE, y = (my - PANEL.y) / SCALE;
  // invert synced zoom/pan
  x = SCENE_W / 2 + G.panX + (x - SCENE_W / 2 - G.panX) / G.zoom;
  y = SCENE_H / 2 + G.panY + (y - SCENE_H / 2 - G.panY) / G.zoom;
  return { x, y };
}
let drag = null;
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) * W / r.width;
  G.mouse.y = (e.clientY - r.top) * H / r.height;
  if (drag && G.zoom > 1) {
    G.panX = Math.max(-160, Math.min(160, drag.panX - (G.mouse.x - drag.x) / SCALE / G.zoom));
    G.panY = Math.max(-160, Math.min(160, drag.panY - (G.mouse.y - drag.y) / SCALE / G.zoom));
    drag.moved = true;
  }
});
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) * W / r.width;
  G.mouse.y = (e.clientY - r.top) * H / r.height;
  drag = { x: G.mouse.x, y: G.mouse.y, panX: G.panX, panY: G.panY, moved: false };
});
canvas.addEventListener('pointerup', () => {
  const wasDrag = drag && drag.moved && Math.hypot(G.mouse.x - drag.x, G.mouse.y - drag.y) > 8;
  drag = null;
  if (wasDrag) return;
  for (const b of buttons) {
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) { sfx.click(); b.fn(); return; }
  }
  const s = toScene(G.mouse.x, G.mouse.y);
  if (s) tryClick(s.x, s.y);
});
canvas.addEventListener('wheel', (e) => {
  if (screen !== 'play') return;
  e.preventDefault();
  G.zoom = Math.max(1, Math.min(2.5, G.zoom + (e.deltaY < 0 ? 0.25 : -0.25)));
  if (G.zoom === 1) { G.panX = 0; G.panY = 0; }
}, { passive: false });
window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (G.enteringInitials) {
    if (/^[a-zA-Z]$/.test(e.key) && G.initialsDraft.length < 3) G.initialsDraft += e.key.toUpperCase();
    else if (e.key === 'Backspace') G.initialsDraft = G.initialsDraft.slice(0, -1);
    else if (e.key === 'Enter') commitInitials();
    else if (e.key === 'Escape') { G.enteringInitials = false; G.pendingBlitz = null; }
    return;
  }
  if (screen !== 'play') return;
  G.keyboardMode = true;
  // movement/marking goes through the pure, unit-tested finderStep
  const stepped = finderStep(G.finder, e.key, e.shiftKey);
  G.finder = stepped.finder;
  if (stepped.action === 'switch') e.preventDefault();
  else if (stepped.action === 'mark') { e.preventDefault(); tryClick(G.finder.x, G.finder.y); }
  else if (e.key === 'h' || e.key === 'H') useHint();
  else if (e.key === 'm' || e.key === 'M') G.magnifier = !G.magnifier;
  else if (e.key === 'b' || e.key === 'B') {
    // hold B: pin Blink Compare to the original; release returns to shifted
    if (!G.blinkHeld) { G.blinkHeld = true; announce('Blink peek: showing the original. Release B to return to the shifted twin.'); }
  }
  else if (e.key === 'Escape') screen = 'menu';
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'b' || e.key === 'B') G.blinkHeld = false;
});

// ---------- screenshot staging (?shot=cover|gameplay|atelier|daily) ----------
function stageShot(name) {
  save.muted = true;
  if (name === 'cover') {
    // v5 cover: the new Festival of Floating Lights in Expert mode
    // mid-hunt — bright festival scene (not dusk-generic), Expert badge,
    // Blink Compare + Living Differences chips, shape+number markers
    save.muted = false;
    save.colorblind = true;
    save.animatedDiffs = true;
    save.reducedMotion = false;
    startLevel('expert', { sceneId: 'festival', salt: SHOT_SEED });
    G.level = buildLevel('festival', hashSeed(`cover-${SHOT_SEED}`), 9, 4);
    G.sceneId = 'festival';
    for (const d of G.level.diffs.slice(0, 5)) { G.found.add(d.id); G.findOrder.push(d.id); G.findTimes[d.id] = now() - 260; }
    G.streak = 4; G.bestStreakRun = 4; G.misses = 1;
    G.timeLeft = 58;
    G.blinkAuto = true; G.blinkStartedAt = now() - 760; // mid-blink: right panel shows the original
    G.shareSeq = ['G', 'G', 'X', 'G', 'G', 'G'];
    G.keyboardMode = true;
    G.finder = { panel: 1, x: 300, y: 330 };
  } else if (name === 'gameplay') {
    // 2P duel mid-game on a hard Library level: P1 leads, P2 to move,
    // synced zoom + magnifier over the hinted quadrant
    save.muted = false;
    startLevel('duel', { sceneId: 'library', salt: SHOT_SEED });
    G.level = buildLevel('library', hashSeed(`gameplay-${SHOT_SEED}`), 8, 4);
    G.sceneId = 'library';
    G.duel = newDuel();
    const ids = G.level.diffs.map((d) => d.id);
    duelApplyClick(G.duel, ids[0]); duelApplyClick(G.duel, ids[1]); // P1 finds two, keeps turn
    duelApplyClick(G.duel, -1);                                    // P1 misses, turn passes
    duelApplyClick(G.duel, ids[2]);                                // P2 finds one
    duelApplyClick(G.duel, -1);                                    // P2 misses, back to P1
    for (const id of G.duel.foundIds) { G.found.add(id); G.findOrder.push(id); G.findTimes[id] = now() - 300; }
    G.hintsUsed = 1;
    // Blink Compare mid-flicker (original phase) + shape markers + Living
    // Differences, so the shot shows the v5 tools inside the duel too
    save.colorblind = true;
    save.animatedDiffs = true;
    save.reducedMotion = false;
    G.blinkAuto = true; G.blinkStartedAt = now() - 760;
    // hint a remaining diff whose zone stays inside the zoomed panel, so the
    // quadrant glow and the magnifier both read in the shot
    const hintDiff = G.level.diffs.find((d) => !G.found.has(d.id)
      && d.zones[0].x > 110 && d.zones[0].x < 430 && d.zones[0].y > 130 && d.zones[0].y < 430)
      || G.level.diffs.find((d) => !G.found.has(d.id));
    const hz = hintDiff.zones[0];
    G.hintInfo = { diffId: hintDiff.id, stage: 1, quadrant: (hz.x < SCENE_W / 2 ? 0 : 1) + (hz.y < SCENE_H / 2 ? 0 : 2), x: hz.x, y: hz.y, r: hz.r };
    G.hintStage = 1; G.hintUntil = now() + 60000;
    // zoom both panels toward the glowing quadrant so the hint reads clearly
    const q = G.hintInfo ? G.hintInfo.quadrant : 0;
    G.zoom = 1.45;
    G.panX = (q % 2 === 0 ? -80 : 80);
    G.panY = (q < 2 ? -70 : 70);
    G.magnifier = true;
    // park the lens exactly over the hinted difference on the right panel
    const z = G.hintInfo || { x: 200, y: 200 };
    G.mouse = {
      x: PANEL.rx + SCALE * (SCENE_W / 2 + G.panX + G.zoom * (z.x - SCENE_W / 2 - G.panX)),
      y: PANEL.y + SCALE * (SCENE_H / 2 + G.panY + G.zoom * (z.y - SCENE_H / 2 - G.panY)),
    };
    G.keyboardMode = true;
    G.finder = { panel: 0, x: 180, y: 300 };
  } else if (name === 'atelier') {
    // v5 campaign map: 54 levels, two full tiers cleared, third in
    // progress — the new Festival column (rightmost) already carries stars
    save.stars = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 7: 2, 8: 3, 9: 2, 10: 3, 11: 2, 12: 3, 13: 2, 14: 3, 15: 3, 16: 2, 17: 2, 18: 3, 19: 2, 20: 3, 21: 2, 22: 3, 23: 2, 24: 3, 25: 2, 26: 3 };
    save.unlocked = 28;
    screen = 'atelier';
  } else if (name === 'daily') {
    // 2026-12-25 falls in a Photo of the Day week
    G.dailyDate = '2026-12-25';
    const seq = 'GGGXXGGGGXGGG';
    save.daily = {};
    for (const d of ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']) {
      save.daily[d] = { found: 8, total: 8, misses: 3, seq, variant: 'photo' };
    }
    save.daily['2026-12-12'] = { found: 6, total: 6, misses: 5, seq: 'GGXGGXGG', variant: 'rush' };
    save.sceneStats = {
      atelier: { found: 86, misses: 21, played: 14 },
      library: { found: 54, misses: 19, played: 9 },
      kitchen: { found: 38, misses: 16, played: 7 },
      greenhouse: { found: 29, misses: 9, played: 5 },
      station: { found: 22, misses: 11, played: 4 },
      market: { found: 17, misses: 8, played: 3 },
      observatory: { found: 31, misses: 7, played: 5 },
      harbor: { found: 26, misses: 6, played: 4 },
      festival: { found: 34, misses: 5, played: 5 },
    };
    save.modeStats = {
      campaign: { found: 120, misses: 38, played: 27 },
      blitz: { found: 44, misses: 15, played: 8 },
      zen: { found: 30, misses: 6, played: 6 },
      daily: { found: 56, misses: 18, played: 8 },
      challenge: { found: 40, misses: 9, played: 5 },
      expert: { found: 18, misses: 7, played: 2 },
      duel: { found: 21, misses: 10, played: 3 },
    };
    save.dailyChallenge = {
      lastDate: '2026-12-25', streak: 5, best: 5,
      completed: { '2026-12-25': { found: 8, total: 8, misses: 2, score: 745 } },
    };
    save.streak = 7;
    save.blitzBoard = [
      { name: 'HNA', score: 1240, found: 11, misses: 2, date: '2026-12-15' },
      { name: 'CRM', score: 1085, found: 10, misses: 3, date: '2026-12-14' },
      { name: 'LYN', score: 940, found: 9, misses: 4, date: '2026-12-14' },
      { name: 'APH', score: 815, found: 8, misses: 5, date: '2026-12-13' },
      { name: 'MFT', score: 690, found: 7, misses: 6, date: '2026-12-13' },
      { name: 'JOO', score: 540, found: 6, misses: 7, date: '2026-12-12' },
    ];
    save.stats = { found: 311, misses: 96, played: 52, bestStreak: 9 };
    save.stars = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 7: 2, 8: 3, 9: 2, 10: 3, 11: 2, 12: 3, 13: 2, 14: 3, 15: 2, 16: 3, 17: 2, 18: 3, 19: 2, 20: 3, 26: 3 };
    screen = 'daily';
  }
}

// ---------- main loop ----------
let lastTick = performance.now();
function frame() {
  buttons = [];
  const t = performance.now();
  const dt = Math.min(0.1, (t - lastTick) / 1000);
  lastTick = t;
  if (screen === 'play' && !G.over && !SHOT) {
    ambienceTick();
    if (isTimed()) {
      G.timeLeft -= dt;
      if (G.timeLeft <= 0) { G.timeLeft = 0; finishLevel(false); }
    }
    if (now() - G.lastFindAt > PITY_STUCK_MS && G.level.diffCount - G.found.size > 1) {
      G.lastFindAt = now();
      grantPityHint();
    }
  }
  if (screen === 'menu') drawMenu();
  else if (screen === 'play') drawPlay();
  else if (screen === 'atelier') drawAtelier();
  else if (screen === 'daily') drawDaily();
  requestAnimationFrame(frame);
}
if (SHOT) stageShot(SHOT);
frame();




// v5 main: save v5 migration, daily streak, animated-diff toggle, 3-step onboarding, per-mode stats.
