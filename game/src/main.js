// Twinlight Atelier — spot the difference. UI, modes, input, sound, persistence.
// 6 scenes · 36 levels · 8 diff types · Campaign/Blitz/Zen/Daily/Endless · Mastery
import {
  SCENES, SCENE_W, SCENE_H, buildLevel, campaignLevel, dailyLevel, dailySeed,
  hitTest, scoreFor, starsFor, pickHint, workshopState, MODES, NUMBERS_LINE,
  PITY_MISSES, PITY_STUCK_MS, hashSeed,
} from './model.js';
import { drawScene, drawRing } from './render.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SHOT_SEED = Number(params.get('seed') || 7);

// ---------- persistence ----------
const SAVE_KEY = 'twinlight-atelier-v1';
function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
}
const save = Object.assign({
  stars: {}, unlocked: 1, daily: {}, streak: 0, lastDaily: '',
  stats: { found: 0, misses: 0, played: 0, bestStreak: 0 },
  muted: false, contrast: false, reducedMotion: false,
}, loadSave());
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } }
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);

// ---------- sound (WebAudio synth, no assets) ----------
let audioCtx = null;
function tone(freq, t0, dur, type = 'sine', gain = 0.12) {
  if (save.muted) return;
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
  found: () => { tone(880, 0, 0.12); tone(1320, 0.07, 0.16); },
  miss: () => tone(140, 0, 0.14, 'triangle', 0.1),
  hint: () => tone(660, 0, 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22)),
  click: () => tone(440, 0, 0.05, 'square', 0.04),
};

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
};
function now() { return SHOT ? 100000 : performance.now(); }

function startLevel(mode, opts = {}) {
  G.mode = mode;
  G.found = new Set(); G.misses = 0; G.streak = 0; G.bestStreakRun = 0;
  G.hintsUsed = 0; G.hintStage = 0; G.hintInfo = null; G.over = false; G.won = false;
  G.zoom = 1; G.panX = 0; G.panY = 0; G.shareSeq = [];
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
  } else { // blitz / zen
    G.sceneId = opts.sceneId || 'atelier';
    const seed = hashSeed(`${mode}-${G.sceneId}-${opts.salt || 3}`);
    G.level = buildLevel(G.sceneId, seed, mode === 'blitz' ? 6 : 5, 2);
  }
  G.startedAt = now(); G.lastFindAt = now();
  G.timeLeft = MODES[mode].timed ? MODES[mode].seconds : 0;
  screen = 'play';
  announce(`${G.level.scene.name}. Find ${G.level.diffCount} differences.`);
}
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function elapsed() { return (now() - G.startedAt) / 1000; }

function tryClick(sx, sy) {
  if (screen !== 'play' || G.over) return;
  const id = hitTest(G.level, sx, sy);
  if (id >= 0 && !G.found.has(id)) {
    G.found.add(id);
    G.streak++; G.bestStreakRun = Math.max(G.bestStreakRun, G.streak);
    G.lastFindAt = now(); G.findPulse = now();
    G.shareSeq.push('G');
    sfx.found();
    announce(`Found ${G.found.size} of ${G.level.diffCount}.`);
    if (G.found.size === G.level.diffCount) finishLevel(true);
  } else if (id < 0) {
    G.misses++; G.streak = 0;
    G.shareSeq.push('X');
    G.missFlash = { x: sx, y: sy, at: now() };
    sfx.miss();
    const cfg = MODES[G.mode];
    if (cfg.missPenalty === 'time') G.timeLeft = Math.max(0, G.timeLeft - cfg.missSeconds);
    announce(`Not a difference. ${G.level.diffCount - G.found.size} remain.`);
    if (G.misses > 0 && G.misses % PITY_MISSES === 0) grantPityHint();
  }
}
function grantPityHint() {
  const h = pickHint(G.level, G.found, 1);
  if (!h) return;
  G.hintInfo = h; G.hintStage = 1; G.hintUntil = now() + 4000;
  announce('A free pity hint glows in one quadrant.');
}
function useHint() {
  if (screen !== 'play' || G.over) return;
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
  save.stats.played++;
  save.stats.found += G.found.size;
  save.stats.misses += G.misses;
  save.stats.bestStreak = Math.max(save.stats.bestStreak, G.bestStreakRun);
  if (won) {
    sfx.win();
    if (G.mode === 'campaign') {
      const s = starsFor(G.misses, G.hintsUsed);
      save.stars[G.levelIndex] = Math.max(save.stars[G.levelIndex] || 0, s);
      save.unlocked = Math.max(save.unlocked, Math.min(36, G.levelIndex + 2));
    }
    if (G.mode === 'daily') {
      save.daily[G.dailyDate] = { found: G.found.size, total: G.level.diffCount, misses: G.misses, seq: G.shareSeq.join('') };
      const y = new Date(Date.parse(G.dailyDate) - 86400000).toISOString().slice(0, 10);
      save.streak = save.lastDaily === y ? save.streak + 1 : 1;
      save.lastDaily = G.dailyDate;
    }
  }
  persist();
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
function drawPanel(px, objects, isRight) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.clip();
  ctx.translate(px, PANEL.y);
  ctx.scale(SCALE, SCALE);
  // synced zoom/pan around the pan centre
  ctx.translate(SCENE_W / 2 + G.panX, SCENE_H / 2 + G.panY);
  ctx.scale(G.zoom, G.zoom);
  ctx.translate(-SCENE_W / 2 - G.panX, -SCENE_H / 2 - G.panY);
  drawScene(ctx, G.level.scene, objects, { contrast: save.contrast });
  // hint stage 1: quadrant glow
  if (G.hintInfo && now() < G.hintUntil && G.hintInfo.stage === 1) {
    const q = G.hintInfo.quadrant;
    ctx.fillStyle = 'rgba(255,210,75,0.22)';
    ctx.fillRect((q % 2) * SCENE_W / 2, Math.floor(q / 2) * SCENE_H / 2, SCENE_W / 2, SCENE_H / 2);
    ctx.strokeStyle = '#ffd24b'; ctx.lineWidth = 3;
    ctx.strokeRect((q % 2) * SCENE_W / 2 + 4, Math.floor(q / 2) * SCENE_H / 2 + 4, SCENE_W / 2 - 8, SCENE_H / 2 - 8);
  }
  // found rings on both panels
  const pulse = save.reducedMotion ? 0 : Math.sin(now() / 300) * 1.5;
  for (const d of G.level.diffs) {
    if (!G.found.has(d.id)) continue;
    for (const z of d.zones) drawRing(ctx, z.x, z.y, z.r * 0.82, pulse);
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
  drawScene(ctx, G.level.scene, inLeft ? G.level.left : G.level.right, { contrast: save.contrast });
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
  text(G.level.scene.tag, 36, 97, 15, '#9a8d6d');
  text(NUMBERS_LINE, 36, 120, 14.5, '#e8b34b');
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
  const timeStr = cfg.timed ? `${Math.max(0, Math.ceil(G.timeLeft))}s` : `${Math.floor(elapsed() / 60)}:${String(Math.floor(elapsed() % 60)).padStart(2, '0')}`;
  text(`Score ${scoreFor(G.found.size, G.misses, G.hintsUsed, G.bestStreakRun)}`, W - 36, 46, 22, '#f3ead8', 'right', true);
  text(`Streak ×${G.streak} · Misses ${G.misses} · ${cfg.timed ? 'Time' : 'Elapsed'} ${timeStr}`, W - 36, 76, 17, '#cbbf9f', 'right');
  drawPanel(PANEL.lx, G.level.left, false);
  drawPanel(PANEL.rx, G.level.right, true);
  drawMagnifier();
  // controls row
  const by = PANEL.y + PANEL.h + 14;
  const hintsLeft = Math.max(0, G.hintSlots - G.hintsUsed);
  button(36, by, 170, 44, `Hint (${hintsLeft})`, useHint, { primary: hintsLeft > 0 });
  button(216, by, 120, 44, G.magnifier ? 'Lens: on' : 'Lens', () => { G.magnifier = !G.magnifier; });
  button(346, by, 120, 44, `Zoom ${G.zoom.toFixed(1)}×`, () => { G.zoom = G.zoom >= 2 ? 1 : G.zoom + 0.5; if (G.zoom === 1) { G.panX = 0; G.panY = 0; } });
  button(476, by, 110, 44, save.muted ? 'Unmute' : 'Mute', () => { save.muted = !save.muted; persist(); });
  button(596, by, 140, 44, save.contrast ? 'Contrast: on' : 'Contrast', () => { save.contrast = !save.contrast; persist(); });
  button(746, by, 150, 44, 'Restart', () => startLevel(G.mode, { index: G.levelIndex, sceneId: G.sceneId, round: G.endlessRound, date: G.dailyDate }));
  button(906, by, 120, 44, 'Menu', () => { screen = 'menu'; });
  text('Click either panel · Arrows+Enter · Tab · drag pans', W - 36, by - 2, 11.5, '#9a8d6d', 'right');
  if (G.over) drawWinOverlay();
}
function drawWinOverlay() {
  ctx.fillStyle = 'rgba(10,8,20,0.72)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 300, 220, 600, 330);
  if (G.won) {
    const s = starsFor(G.misses, G.hintsUsed);
    text('THE TWINS AGREE AGAIN', W / 2, 290, 34, '#ffd98a', 'center', true);
    text('★'.repeat(s) + '☆'.repeat(3 - s), W / 2, 345, 46, '#ffd24b', 'center');
    text(`Score ${scoreFor(G.found.size, G.misses, G.hintsUsed, G.bestStreakRun)} · Misses ${G.misses} · Hints ${G.hintsUsed} · Best streak ×${G.bestStreakRun}`, W / 2, 390, 19, '#f3ead8', 'center');
    text(s === 3 ? 'Three stars: at most one miss, no hints.' : 'Three stars need ≤1 miss and no hints.', W / 2, 422, 16, '#cbbf9f', 'center');
  } else {
    text('TIME WINS THIS ROUND', W / 2, 300, 32, '#ff9d6b', 'center', true);
    text(`You found ${G.found.size} of ${G.level.diffCount}. The twins keep their secret — for now.`, W / 2, 350, 19, '#f3ead8', 'center');
  }
  if (G.mode === 'campaign' && G.won && G.levelIndex < 35) button(W / 2 - 230, 460, 210, 50, 'Next level', () => startLevel('campaign', { index: G.levelIndex + 1 }), { primary: true });
  if (G.mode === 'endless' && G.won) button(W / 2 - 230, 460, 210, 50, `Round ${G.endlessRound + 2}`, () => startLevel('endless', { round: G.endlessRound + 1, salt: Date.now() % 997 }), { primary: true });
  if (G.mode === 'daily') button(W / 2 - 230, 460, 210, 50, 'Daily result', () => { screen = 'daily'; }, { primary: true });
  button(W / 2 + 20, 460, 210, 50, 'Menu', () => { screen = 'menu'; });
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
  for (const d of prev.diffs.slice(0, 2)) drawRing(ctx, d.zones[0].x, d.zones[0].y, d.zones[0].r * 0.82, 0);
  ctx.restore();
  text('5 to find', 475, 500, 18, '#ffd24b', 'center', true);
  // mode buttons
  const bx = 660;
  button(bx, 190, 560, 56, `Campaign — level ${Math.min(36, save.unlocked)} of 36 · ${totalStars()}★`, () => { screen = 'atelier'; }, { primary: true, size: 20 });
  button(bx, 258, 270, 52, 'Timed Blitz', () => startLevel('blitz', { sceneId: pickScene() }));
  button(bx + 290, 258, 270, 52, 'Zen (no timer)', () => startLevel('zen', { sceneId: pickScene() }));
  button(bx, 322, 270, 52, 'Daily twin', () => startLevel('daily'));
  button(bx + 290, 322, 270, 52, 'Endless', () => startLevel('endless', { salt: Date.now() % 997 }));
  button(bx, 386, 270, 52, 'Mastery replay', () => startLevel('mastery', { sceneId: pickScene(), salt: Date.now() % 997 }));
  button(bx + 290, 386, 270, 52, 'Daily & album', () => { screen = 'daily'; });
  // workshop strip
  panel(bx, 460, 560, 120);
  text('THE WORKSHOP', bx + 20, 492, 18, '#ffd98a', 'left', true);
  const ws = workshopState(totalStars());
  ws.forEach((w, i) => {
    text(`${w.done ? '●' : '○'} ${w.name}${w.tool ? ` — ${w.tool}` : ''} (${w.stars}★)`, bx + 20, 520 + i * 13, 13.5, w.done ? '#8fe3c0' : '#9a8d6d');
  });
  // scene chips + fairness card
  text('Scenes:', 40, 560, 17, '#ffd98a', 'left', true);
  SCENES.forEach((s, i) => {
    button(40 + (i % 3) * 200, 574 + Math.floor(i / 3) * 52, 188, 42, s.name.replace('The ', ''), () => startLevel('zen', { sceneId: s.id }), { size: 14 });
  });
  panel(660, 600, 560, 160);
  text('FAIR BY CONSTRUCTION — TESTED', 680, 632, 17, '#ffd98a', 'left', true);
  const fair = [
    'Every level: exactly N registered differences, solver-verified.',
    'No two differences overlap; spread across all 4 quadrants + frame edge.',
    'Min-size floor 24px even on the hardest level; hit radius ≥ max(26px, 55%).',
    'Moved objects click at both homes. Hints never point at the last one.',
    'Pity hint after 6 misses or 45s stuck. 3★ = ≤1 miss, no hints.',
  ];
  fair.forEach((f, i) => text(f, 680, 658 + i * 20, 14.5, '#e8dfc8'));
  text(`Accuracy ${save.stats.found + save.stats.misses ? Math.round(100 * save.stats.found / (save.stats.found + save.stats.misses)) : 100}% · Daily streak ${save.streak} · Best streak ×${save.stats.bestStreak}`, 40, 730, 16, '#cbbf9f');
  button(40, 740, 150, 40, save.muted ? 'Unmute' : 'Mute', () => { save.muted = !save.muted; persist(); }, { size: 14 });
  button(200, 740, 190, 40, save.reducedMotion ? 'Motion: reduced' : 'Motion: full', () => { save.reducedMotion = !save.reducedMotion; persist(); }, { size: 14 });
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
  // level path (right): 36 nodes, 6 per row, one row per scene cycle
  text('36 LEVELS — 6 SCENES × 6 TIERS', 540, 300, 18, '#ffd98a', 'left', true);
  for (let i = 0; i < 36; i++) {
    const col = i % 6, row = Math.floor(i / 6);
    const x = 560 + col * 118, y = 330 + row * 62;
    const locked = i + 1 > save.unlocked;
    const s = save.stars[i] || 0;
    ctx.fillStyle = locked ? 'rgba(255,255,255,0.05)' : (s ? 'rgba(232,179,75,0.85)' : 'rgba(255,255,255,0.14)');
    ctx.beginPath(); ctx.roundRect(x, y, 104, 50, 10); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.5; ctx.stroke();
    const nodeInk = locked ? '#8a84a0' : (s ? '#241a08' : '#f3ead8');
    text(locked ? '···' : `${i + 1}`, x + 52, y + 24, 18, nodeInk, 'center', true);
    text(locked ? 'locked' : ('★'.repeat(s) + '☆'.repeat(3 - s)), x + 52, y + 42, 13, nodeInk, 'center');
    if (!locked) buttons.push({ x, y, w: 104, h: 50, fn: () => startLevel('campaign', { index: i }) });
  }
  text('Row = tier (harder, more differences). Column cycles the 6 scenes.', 540, 730, 15, '#cbbf9f');
  button(36, 700, 160, 46, 'Menu', () => { screen = 'menu'; });
  button(1010, 700, 220, 46, 'Play next level', () => startLevel('campaign', { index: Math.min(35, save.unlocked - 1) }), { primary: true });
}

function drawDaily() {
  bg();
  const date = G.dailyDate || new Date().toISOString().slice(0, 10);
  header('Daily twin & album', `same twin for everyone · ${date} UTC`);
  const rec = save.daily[date];
  panel(36, 120, 600, 300);
  text(`DAILY — ${date}`, 60, 160, 24, '#ffd98a', 'left', true);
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
  // album + stats
  panel(36, 444, 1208, 240);
  text('ALBUM OF RESTORED SCENES', 60, 484, 20, '#ffd98a', 'left', true);
  SCENES.forEach((s, i) => {
    const x = 60 + i * 198;
    const lvl = buildLevel(s.id, hashSeed(`album-${s.id}`), 4, 1);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, 500, 180, 120, 8); ctx.clip();
    ctx.translate(x, 500); ctx.scale(180 / SCENE_W, 120 / SCENE_H);
    drawScene(ctx, lvl.scene, lvl.left, {});
    ctx.restore();
    const stars = [0, 1, 2, 3, 4, 5].reduce((a, t) => a + (save.stars[t * 6 + i] || 0), 0);
    text(s.name.replace('The ', ''), x + 90, 646, 15, '#f3ead8', 'center', true);
    text(`${stars}★ of 18`, x + 90, 666, 14, '#cbbf9f', 'center');
  });
  const acc = save.stats.found + save.stats.misses ? Math.round(100 * save.stats.found / (save.stats.found + save.stats.misses)) : 100;
  text(`Lifetime: ${save.stats.found} differences found · accuracy ${acc}% · best streak ×${save.stats.bestStreak} · ${totalStars()}★ total`, 60, 712, 17, '#cbbf9f');
  button(36, 740, 160, 44, 'Menu', () => { screen = 'menu'; });
  button(210, 740, 240, 44, 'Play daily', () => startLevel('daily'), { primary: true });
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
  if (screen !== 'play') return;
  G.keyboardMode = true;
  const step = e.shiftKey ? 24 : 8;
  if (e.key === 'ArrowLeft') G.finder.x = Math.max(0, G.finder.x - step);
  else if (e.key === 'ArrowRight') G.finder.x = Math.min(SCENE_W, G.finder.x + step);
  else if (e.key === 'ArrowUp') G.finder.y = Math.max(0, G.finder.y - step);
  else if (e.key === 'ArrowDown') G.finder.y = Math.min(SCENE_H, G.finder.y + step);
  else if (e.key === 'Tab') { e.preventDefault(); G.finder.panel = 1 - G.finder.panel; }
  else if (e.key === 'Enter') tryClick(G.finder.x, G.finder.y);
  else if (e.key === 'h' || e.key === 'H') useHint();
  else if (e.key === 'm' || e.key === 'M') G.magnifier = !G.magnifier;
  else if (e.key === 'Escape') screen = 'menu';
});

// ---------- screenshot staging (?shot=cover|gameplay|atelier|daily) ----------
function stageShot(name) {
  save.muted = true;
  if (name === 'cover') {
    startLevel('campaign', { index: 0 });
    G.level = buildLevel('atelier', hashSeed(`cover-${SHOT_SEED}`), 7, 1);
    G.sceneId = 'atelier';
    for (const d of G.level.diffs.slice(0, 3)) G.found.add(d.id);
    G.streak = 3; G.bestStreakRun = 3; G.misses = 1;
    G.shareSeq = ['G', 'G', 'X', 'G'];
  } else if (name === 'gameplay') {
    startLevel('campaign', { index: 25 });
    G.level = buildLevel('library', hashSeed(`gameplay-${SHOT_SEED}`), 8, 4);
    G.sceneId = 'library'; G.mode = 'campaign'; G.levelIndex = 25;
    for (const d of G.level.diffs.slice(0, 4)) G.found.add(d.id);
    G.streak = 4; G.bestStreakRun = 4; G.misses = 2;
    G.hintInfo = pickHint(G.level, G.found, 1);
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
    save.stars = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2, 5: 3, 6: 2, 7: 3, 8: 2, 9: 3, 10: 2, 11: 3, 12: 2 };
    save.unlocked = 14;
    screen = 'atelier';
  } else if (name === 'daily') {
    G.dailyDate = '2026-12-15';
    const seq = 'GGGXXGGGGXGGG';
    save.daily = {};
    for (const d of ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']) {
      save.daily[d] = { found: 7, total: 7, misses: 3, seq };
    }
    save.daily['2026-12-02'] = { found: 6, total: 7, misses: 5, seq: 'GGXGGXGG' };
    save.streak = 7;
    save.stats = { found: 214, misses: 61, played: 38, bestStreak: 9 };
    save.stars = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2, 5: 3, 6: 2, 7: 3, 8: 2, 9: 3, 10: 2, 11: 3, 12: 2, 13: 3, 14: 2, 15: 3, 16: 2, 17: 3, 18: 2 };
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
    const cfg = MODES[G.mode];
    if (cfg.timed) {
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



