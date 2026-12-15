// Twinlight Atelier — canvas rendering. Every scene is drawn from primitives
// (no external art), so a difference in the data model is a difference on screen.
// V4: the Twin Harbor backdrop (dusk water, pier, distant lighthouse) and
// its four objects, plus colorblind-safe found markers — a shape badge with
// the find number on a white disc, never colour alone.
// V5: the Festival of Floating Lights backdrop (string lights, rising sky
// lanterns, festival banners) and its four objects, plus Living
// Differences rendering — animated objects flicker/flutter/bob/pulse from
// a shared phase so both panels move identically.
import { SCENE_W, SCENE_H, zonesFor } from './model.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// ---------- scene backdrop ----------
export function drawBackdrop(ctx, scene, opts = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  g.addColorStop(0, scene.wall[0]);
  g.addColorStop(1, scene.wall[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  // warm lamp glow
  const glow = ctx.createRadialGradient(SCENE_W / 2, 70, 10, SCENE_W / 2, 70, 330);
  glow.addColorStop(0, scene.glow + '55');
  glow.addColorStop(1, scene.glow + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  // floor
  ctx.fillStyle = scene.floor;
  ctx.fillRect(0, SCENE_H - 46, SCENE_W, 46);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < SCENE_W; x += 52) ctx.fillRect(x, SCENE_H - 46, 2, 46);
  // shelf boards under each object row
  ctx.fillStyle = shade(scene.floor, 1.35);
  for (const z of zonesFor(scene.layout)) {
    if (z.y > SCENE_H - 60) continue;
    ctx.fillRect(14, z.y + 24, SCENE_W - 28, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(14, z.y + 30, SCENE_W - 28, 3);
    ctx.fillStyle = shade(scene.floor, 1.35);
  }
  drawDecor(ctx, scene);
  if (opts.contrast) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (const z of zonesFor(scene.layout)) { ctx.beginPath(); ctx.moveTo(14, z.y + 24); ctx.lineTo(SCENE_W - 14, z.y + 24); ctx.stroke(); }
  }
}

function drawDecor(ctx, scene) {
  ctx.save();
  if (scene.layout === 'atelier') {
    // the twin canvases on easels, top centre — the story of the game
    for (const cx of [SCENE_W / 2 - 52, SCENE_W / 2 + 52]) {
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx - 26, 96); ctx.lineTo(cx, 30); ctx.lineTo(cx + 26, 96); ctx.stroke();
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(cx - 30, 34, 60, 48);
      ctx.strokeStyle = scene.accent; ctx.lineWidth = 3; ctx.strokeRect(cx - 30, 34, 60, 48);
      ctx.fillStyle = scene.accent;
      ctx.beginPath(); ctx.arc(cx - 8, 52, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#4ba3d9'; ctx.fillRect(cx + 4, 60, 16, 12);
    }
    // gear wall
    ctx.strokeStyle = 'rgba(232,179,75,0.35)'; ctx.lineWidth = 3;
    for (const [gx, gy, gr] of [[60, 52, 20], [462, 52, 16], [96, 86, 11]]) {
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, gr * 0.4, 0, 7); ctx.stroke();
    }
    // pinned sketches + paint-splatter trail: the working wall of a painter
    for (const [sx, sy, rot] of [[128, 46, -0.06], [392, 44, 0.05], [160, 84, 0.03]]) {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(245,238,221,0.9)'; ctx.fillRect(-17, -13, 34, 26);
      ctx.strokeStyle = 'rgba(74,66,56,0.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-2, -6); ctx.lineTo(6, 2); ctx.lineTo(12, -4); ctx.stroke();
      ctx.fillStyle = '#d95f4b'; ctx.beginPath(); ctx.arc(0, -12, 2.5, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(217,95,75,0.5)';
    for (const [px, py, pr] of [[36, 100, 3], [48, 92, 2], [486, 104, 3], [474, 94, 2], [250, 18, 2]]) {
      ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill();
    }
    // big wall-clock silhouette behind the twins (backdrop, same on both)
    ctx.strokeStyle = 'rgba(232,179,75,0.28)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(SCENE_W / 2, 62, 44, 0, 7); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(SCENE_W / 2, 62); ctx.lineTo(SCENE_W / 2 + 16, 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(SCENE_W / 2, 62); ctx.lineTo(SCENE_W / 2 - 8, 34); ctx.stroke();
  } else if (scene.layout === 'shelves') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, 18, SCENE_H); ctx.fillRect(SCENE_W - 18, 0, 18, SCENE_H);
    ctx.strokeStyle = 'rgba(217,142,74,0.5)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(452, 60); ctx.lineTo(486, 470); ctx.moveTo(486, 60); ctx.lineTo(452, 470); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) { const y = 100 + i * 56; ctx.beginPath(); ctx.moveTo(458 + i * 2, y); ctx.lineTo(480 - i * 2, y); ctx.stroke(); }
  } else if (scene.layout === 'counter') {
    // tiled backsplash + window
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = 20; x < SCENE_W - 20; x += 34) for (let y = 18; y < 92; y += 24) ctx.fillRect(x, y, 30, 20);
    ctx.fillStyle = '#cfe8ff'; ctx.fillRect(SCENE_W / 2 - 46, 14, 92, 66);
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 5; ctx.strokeRect(SCENE_W / 2 - 46, 14, 92, 66);
    ctx.beginPath(); ctx.moveTo(SCENE_W / 2, 14); ctx.lineTo(SCENE_W / 2, 80); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(SCENE_W / 2 - 20, 34, 9, 0, 7); ctx.fill();
  } else if (scene.layout === 'glass') {
    ctx.strokeStyle = 'rgba(180,255,220,0.4)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(SCENE_W / 2, 210, 90 + i * 44, Math.PI, 2 * Math.PI); ctx.stroke(); }
    ctx.fillStyle = 'rgba(143,227,192,0.25)';
    for (const [lx, ly] of [[40, 60], [480, 70], [70, 120], [450, 130]]) {
      ctx.beginPath(); ctx.ellipse(lx, ly, 22, 10, 0.7, 0, 7); ctx.fill();
    }
  } else if (scene.layout === 'platform') {
    ctx.fillStyle = '#10182c'; ctx.fillRect(SCENE_W / 2 - 110, 16, 220, 44);
    ctx.strokeStyle = scene.accent; ctx.lineWidth = 3; ctx.strokeRect(SCENE_W / 2 - 110, 16, 220, 44);
    ctx.fillStyle = '#e8e3d5'; ctx.font = 'bold 24px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('PLATFORM 9 · 23:59', SCENE_W / 2, 46);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(30, SCENE_H - 92, SCENE_W - 60, 10);
  } else if (scene.layout === 'dome') {
    // observatory dome: slit opening with a star field, brass meridian ring,
    // and a moon-phase frieze along the top (backdrop, same on both panels)
    ctx.fillStyle = 'rgba(6,10,22,0.85)';
    ctx.beginPath(); ctx.moveTo(SCENE_W / 2 - 70, 108); ctx.lineTo(SCENE_W / 2 - 26, 10); ctx.lineTo(SCENE_W / 2 + 26, 10); ctx.lineTo(SCENE_W / 2 + 70, 108); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(159,208,255,0.5)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#eaf4ff';
    for (const [sx, sy, sr] of [[-30, 34, 2.2], [-8, 58, 1.6], [16, 40, 2], [34, 70, 1.5], [-42, 78, 1.4], [4, 88, 1.8], [24, 96, 1.3]]) {
      ctx.beginPath(); ctx.arc(SCENE_W / 2 + sx, sy, sr, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#f3ead8';
    ctx.beginPath(); ctx.arc(SCENE_W / 2 + 44, 30, 10, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(6,10,22,0.85)';
    ctx.beginPath(); ctx.arc(SCENE_W / 2 + 49, 27, 9, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(SCENE_W / 2, 250, 215, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 1.15 + i * Math.PI * 0.07;
      ctx.beginPath();
      ctx.moveTo(SCENE_W / 2 + Math.cos(a) * 207, 250 + Math.sin(a) * 207);
      ctx.lineTo(SCENE_W / 2 + Math.cos(a) * 223, 250 + Math.sin(a) * 223);
      ctx.stroke();
    }
    // moon-phase frieze: five phases across the top corners
    for (const [mx, ph] of [[52, 0], [96, 1], [424, 2], [468, 3]]) {
      ctx.strokeStyle = 'rgba(159,208,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, 46, 14, 0, 7); ctx.stroke();
      ctx.fillStyle = '#f3ead8';
      ctx.beginPath(); ctx.arc(mx, 46, 12, 0, 7); ctx.fill();
      ctx.fillStyle = scene.wall[0];
      ctx.beginPath(); ctx.arc(mx + (ph - 1.5) * 5, 46, 11, 0, 7); ctx.fill();
    }
    // brass floor rail
    ctx.fillStyle = 'rgba(232,179,75,0.35)'; ctx.fillRect(20, SCENE_H - 56, SCENE_W - 40, 3);
  } else if (scene.layout === 'harbor') {
    // twin harbor at dusk: a low moon over dark water, a distant lighthouse
    // silhouette with a still beam, pier posts and wave glints along the
    // bottom (backdrop, identical on both panels)
    ctx.fillStyle = '#f3ead8';
    ctx.beginPath(); ctx.arc(SCENE_W - 74, 52, 20, 0, 7); ctx.fill();
    ctx.fillStyle = scene.wall[0];
    ctx.beginPath(); ctx.arc(SCENE_W - 64, 46, 17, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(232,227,213,0.8)';
    for (const [sx, sy] of [[40, 30], [110, 54], [180, 26], [330, 40], [400, 22], [70, 80]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, 7); ctx.fill();
    }
    // distant lighthouse on the left point
    ctx.fillStyle = 'rgba(10,24,38,0.9)';
    ctx.beginPath(); ctx.moveTo(18, 120); ctx.lineTo(38, 120); ctx.lineTo(34, 58); ctx.lineTo(22, 58); ctx.fill();
    ctx.fillRect(20, 50, 16, 9);
    ctx.fillStyle = 'rgba(255,227,179,0.85)';
    ctx.beginPath(); ctx.arc(28, 54, 4, 0, 7); ctx.fill();
    const beam = ctx.createLinearGradient(28, 54, 210, 90);
    beam.addColorStop(0, 'rgba(255,227,179,0.30)');
    beam.addColorStop(1, 'rgba(255,227,179,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(28, 54); ctx.lineTo(212, 76); ctx.lineTo(212, 104); ctx.fill();
    // water band + wave glints behind the lower shelves
    ctx.fillStyle = 'rgba(16,52,74,0.55)';
    ctx.fillRect(0, SCENE_H - 128, SCENE_W, 82);
    ctx.strokeStyle = 'rgba(159,208,255,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const wy = SCENE_H - 116 + i * 9, wx = 24 + (i * 61) % 420;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 16, wy - 4, wx + 32, wy); ctx.stroke();
    }
    // pier posts
    ctx.fillStyle = 'rgba(30,20,12,0.8)';
    for (const px of [46, 150, 254, 358, 462]) ctx.fillRect(px, SCENE_H - 96, 10, 52);
    ctx.fillRect(20, SCENE_H - 100, SCENE_W - 40, 7);
    // gull silhouettes
    ctx.strokeStyle = 'rgba(232,227,213,0.7)'; ctx.lineWidth = 2.2;
    for (const [gx, gy] of [[150, 44], [196, 62], [360, 70]]) {
      ctx.beginPath(); ctx.moveTo(gx - 9, gy); ctx.quadraticCurveTo(gx - 3, gy - 5, gx, gy);
      ctx.quadraticCurveTo(gx + 3, gy - 5, gx + 9, gy); ctx.stroke();
    }
  } else if (scene.layout === 'festival') {
    // festival of floating lights: a bright magenta night, a full moon,
    // three catenary strings of coloured bulbs, rising sky-lantern
    // silhouettes and tall festival banners at the edges (backdrop,
    // identical on both panels)
    ctx.fillStyle = '#f7ead0';
    ctx.beginPath(); ctx.arc(84, 56, 24, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(92,36,80,0.35)';
    ctx.beginPath(); ctx.arc(76, 48, 5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(92, 64, 4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,168,0.85)';
    for (const [sx, sy] of [[180, 30], [250, 52], [330, 24], [410, 44], [470, 70], [140, 78]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 1.7, 0, 7); ctx.fill();
    }
    // rising sky lanterns (soft silhouettes with warm cores)
    for (const [lx, ly, ls] of [[150, 96, 10], [392, 84, 12], [300, 64, 8], [462, 120, 9]]) {
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, ls * 2.4);
      lg.addColorStop(0, 'rgba(255,210,110,0.5)'); lg.addColorStop(1, 'rgba(255,210,110,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, ls * 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,90,0.9)';
      ctx.beginPath(); ctx.ellipse(lx, ly, ls * 0.72, ls, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(120,50,20,0.9)'; ctx.fillRect(lx - ls * 0.4, ly + ls * 0.85, ls * 0.8, 2.5);
    }
    // string lights: sagging wires with coloured bulbs
    const bulbCols = ['#ffd24b', '#ff7f9d', '#4bd9c0', '#7fb2e8', '#ffb37f'];
    for (const [wy, sag] of [[26, 30], [58, 36]]) {
      ctx.strokeStyle = 'rgba(20,10,24,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6, wy); ctx.quadraticCurveTo(SCENE_W / 2, wy + sag * 2, SCENE_W - 6, wy); ctx.stroke();
      for (let i = 0; i < 11; i++) {
        const t = (i + 0.5) / 11;
        const bx = 6 + t * (SCENE_W - 12);
        const by = wy + 2 * sag * 2 * t * (1 - t) * 1.0 + 4;
        ctx.fillStyle = bulbCols[i % bulbCols.length];
        ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.arc(bx - 1.2, by - 1.2, 1.4, 0, 7); ctx.fill();
      }
    }
    // tall festival banners at the frame edges
    for (const [bx2, col] of [[16, '#d95f4b'], [SCENE_W - 34, '#4ba3d9']]) {
      ctx.strokeStyle = 'rgba(30,16,10,0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(bx2 + 9, 120); ctx.lineTo(bx2 + 9, 470); ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(bx2, 128, 18, 120);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(bx2 + 9, 158, 5, 0, 7); ctx.fill();
      ctx.fillRect(bx2 + 4, 186, 10, 4); ctx.fillRect(bx2 + 4, 202, 10, 4);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(bx2, 248); ctx.lineTo(bx2 + 18, 248); ctx.lineTo(bx2 + 9, 264); ctx.fill();
    }
    // warm festival ground glow
    const fg = ctx.createLinearGradient(0, SCENE_H - 90, 0, SCENE_H);
    fg.addColorStop(0, 'rgba(255,180,90,0)');
    fg.addColorStop(1, 'rgba(255,180,90,0.20)');
    ctx.fillStyle = fg; ctx.fillRect(0, SCENE_H - 90, SCENE_W, 90);
  } else if (scene.layout === 'stalls') {
    // bunting + awning stripes
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = ['#ff9d6b', '#e8b34b', '#e07fb0', '#4bd9c0'][i % 4];
      const x = 26 + i * 56;
      ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x + 40, 18); ctx.lineTo(x + 20, 48); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, 16); ctx.quadraticCurveTo(SCENE_W / 2, 44, SCENE_W - 10, 16); ctx.stroke();
    ctx.fillStyle = 'rgba(217,95,75,0.5)';
    for (let x = 0; x < SCENE_W; x += 44) ctx.fillRect(x, 66, 22, 12);
  }
  // hanging lamp
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SCENE_W / 2, 0); ctx.lineTo(SCENE_W / 2, 22); ctx.stroke();
  ctx.fillStyle = scene.glow;
  ctx.beginPath(); ctx.arc(SCENE_W / 2, 30, 9, 0, 7); ctx.fill();
  ctx.restore();
}
// ---------- objects (each asymmetric, so 'flip' is visible; 'detail'/'count'
// change hands, dots and patterns, so 'detail' diffs are visible too) ----------
export function drawObject(ctx, o, opts = {}) {
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  // Living Differences (v5): opts.animKind + opts.animPhase (0..1, shared
  // across panels) move the object subtly — flutter rotates, bob drifts,
  // pulse breathes, flicker only brightens the glow overlay below. The
  // still pose (phase 0.5) is the identity transform, so reduced motion
  // and the toggle-off state render exactly the v4 object.
  const phase = opts.animPhase === undefined ? 0.5 : opts.animPhase;
  const sway = phase - 0.5; // -0.5..0.5
  if (opts.animKind === 'flutter') ctx.rotate(sway * 0.16);
  else if (opts.animKind === 'bob') ctx.translate(0, sway * o.h * 0.14);
  else if (opts.animKind === 'pulse') { const s = 1 + sway * 0.07; ctx.scale(s, s); }
  if (o.flip) ctx.scale(-1, 1);
  const w = o.w, h = o.h, c = o.color, dark = shade(c, 0.62), lite = shade(c, 1.3);
  ctx.lineWidth = Math.max(1.5, w * 0.05);
  // soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, h / 2 - 2, w * 0.42, 4, 0, 0, 7); ctx.fill();
  switch (o.type) {
    case 'clock': {
      ctx.fillStyle = '#efe6d0'; ctx.beginPath(); ctx.arc(0, 0, w * 0.46, 0, 7); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = w * 0.1; ctx.stroke();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * w * 0.36, Math.sin(a) * w * 0.36); ctx.lineTo(Math.cos(a) * w * 0.42, Math.sin(a) * w * 0.42); ctx.stroke(); }
      const ha = (o.detail * 2 + 1) * Math.PI / 5, ma = (o.detail * 3 + 2) * Math.PI / 7;
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ha) * w * 0.24, Math.sin(ha) * w * 0.24); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ma) * w * 0.36, Math.sin(ma) * w * 0.36); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
      break;
    }
    case 'book': {
      ctx.fillStyle = c; rr(ctx, -w * 0.32, -h * 0.46, w * 0.64, h * 0.92, 3); ctx.fill();
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(w * 0.1, -h * 0.4, w * 0.18, h * 0.8);
      ctx.fillStyle = lite; ctx.fillRect(-w * 0.32, -h * 0.46, w * 0.14, h * 0.92);
      ctx.fillStyle = dark;
      for (let i = 0; i < o.count; i++) ctx.fillRect(-w * 0.24, -h * 0.3 + i * h * 0.2, w * 0.3, 3);
      break;
    }
    case 'bottle': {
      ctx.fillStyle = c; rr(ctx, -w * 0.3, -h * 0.1, w * 0.6, h * 0.56, 5); ctx.fill();
      ctx.fillRect(-w * 0.11, -h * 0.44, w * 0.22, h * 0.36);
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.13, -h * 0.5, w * 0.26, h * 0.1);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(-w * 0.22, -h * 0.02, w * 0.1, h * (0.12 + o.detail * 0.09));
      break;
    }
    case 'jar': {
      ctx.fillStyle = 'rgba(232,227,213,0.85)'; rr(ctx, -w * 0.36, -h * 0.34, w * 0.72, h * 0.8, 6); ctx.fill();
      ctx.fillStyle = c; rr(ctx, -w * 0.3, h * 0.02, w * 0.6, h * 0.4, 5); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.4, -h * 0.46, w * 0.8, h * 0.14);
      ctx.fillStyle = lite;
      for (let i = 0; i < o.count; i++) { ctx.beginPath(); ctx.arc(-w * 0.18 + (i % 3) * w * 0.18, h * 0.14 + Math.floor(i / 3) * h * 0.16, 3, 0, 7); ctx.fill(); }
      break;
    }
    case 'gear': {
      ctx.fillStyle = c;
      ctx.save(); ctx.rotate(o.detail * 0.5);
      for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); ctx.fillRect(-w * 0.09, -h * 0.5, w * 0.18, h * 0.2); ctx.restore(); }
      ctx.beginPath(); ctx.arc(0, 0, w * 0.38, 0, 7); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 0, w * 0.16, 0, 7); ctx.fill();
      ctx.restore();
      break;
    }
    case 'candle': {
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(-w * 0.16, -h * 0.1, w * 0.32, h * 0.56);
      ctx.fillStyle = c; ctx.fillRect(-w * 0.16, h * 0.3, w * 0.32, h * 0.16);
      const fh = h * (0.16 + o.detail * 0.05);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.ellipse(0, -h * 0.1 - fh / 2, w * 0.1, fh / 2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.ellipse(0, -h * 0.1 - fh / 3, w * 0.05, fh / 3, 0, 0, 7); ctx.fill();
      break;
    }
    case 'frame': {
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.46, -h * 0.4, w * 0.92, h * 0.8);
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(-w * 0.36, -h * 0.3, w * 0.72, h * 0.6);
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-w * 0.12, -h * 0.1, w * 0.14, 0, 7); ctx.fill();
      ctx.fillStyle = lite;
      if (o.detail % 2 === 0) ctx.fillRect(w * 0.02, h * 0.02, w * 0.26, h * 0.18);
      else { ctx.beginPath(); ctx.moveTo(0, h * 0.24); ctx.lineTo(w * 0.14, -h * 0.02); ctx.lineTo(w * 0.3, h * 0.24); ctx.fill(); }
      break;
    }
    case 'key': {
      ctx.strokeStyle = c; ctx.lineWidth = w * 0.13;
      ctx.beginPath(); ctx.arc(-w * 0.24, -h * 0.18, w * 0.2, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.1, -h * 0.04); ctx.lineTo(w * 0.34, h * 0.34); ctx.stroke();
      ctx.lineWidth = w * 0.09;
      ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.2); ctx.lineTo(w * 0.34, h * 0.12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.3); ctx.lineTo(w * 0.44, h * 0.22); ctx.stroke();
      break;
    }
    case 'plant': {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.08); ctx.lineTo(w * 0.3, h * 0.08); ctx.lineTo(w * 0.2, h * 0.46); ctx.lineTo(-w * 0.2, h * 0.46); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, h * 0.1); ctx.quadraticCurveTo(w * 0.1, -h * 0.2, w * 0.06, -h * 0.42); ctx.stroke();
      ctx.fillStyle = c;
      for (let i = 0; i < o.count + 2; i++) {
        const a = -0.9 + i * 0.45;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * w * 0.24, -h * 0.18 + Math.sin(a) * h * 0.2, w * 0.16, w * 0.07, a, 0, 7); ctx.fill();
      }
      break;
    }
    case 'globe': {
      ctx.fillStyle = '#4ba3d9'; ctx.beginPath(); ctx.arc(0, -h * 0.06, w * 0.38, 0, 7); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(-w * 0.14, -h * 0.16, w * 0.16, w * 0.1, 0.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.16, h * 0.06, w * 0.12, w * 0.08, -0.3, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -h * 0.06, w * 0.44, -0.4, 2.2); ctx.stroke();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.2, h * 0.36, w * 0.4, h * 0.1);
      break;
    }
    case 'star': {
      ctx.fillStyle = c;
      const star = (sx, sy, sr) => {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? sr * 0.45 : sr; const px = sx + Math.cos(a) * rad, py = sy + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      };
      star(-w * 0.12, -h * 0.08, w * 0.3);
      for (let i = 0; i < o.count - 1; i++) star(w * 0.24, -h * 0.26 + i * h * 0.24, w * 0.13);
      break;
    }
    case 'cup': {
      ctx.fillStyle = c; rr(ctx, -w * 0.3, -h * 0.2, w * 0.56, h * 0.5, 4); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = w * 0.09;
      ctx.beginPath(); ctx.arc(w * 0.34, h * 0.04, w * 0.14, -1.2, 1.2); ctx.stroke();
      ctx.fillStyle = lite; ctx.fillRect(-w * 0.3, -h * 0.2, w * 0.56, h * 0.12);
      ctx.fillStyle = dark;
      for (let i = 0; i < o.count; i++) { ctx.beginPath(); ctx.arc(-w * 0.16 + i * w * 0.16, h * 0.08, 2.6, 0, 7); ctx.fill(); }
      break;
    }
    case 'lantern': {
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.7);
      glow.addColorStop(0, 'rgba(255,217,138,0.55)'); glow.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, w * 0.7, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd98a'; rr(ctx, -w * 0.26, -h * 0.3, w * 0.52, h * 0.62, 8); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 3;
      ctx.strokeRect(-w * 0.26, -h * 0.3, w * 0.52, h * 0.62);
      ctx.beginPath(); ctx.moveTo(0, -h * 0.3); ctx.lineTo(0, h * 0.32); ctx.stroke();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.16, -h * 0.44, w * 0.32, h * 0.12);
      ctx.beginPath(); ctx.arc(0, -h * 0.5, w * 0.08, 0, 7); ctx.fill();
      break;
    }
    case 'hat': {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, h * 0.22, w * 0.48, h * 0.14, 0, 0, 7); ctx.fill();
      rr(ctx, -w * 0.26, -h * 0.36, w * 0.52, h * 0.56, 6); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.26, h * 0.06, w * 0.52, h * 0.14);
      ctx.fillStyle = lite; ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.24, w * 0.08, 0, 7); ctx.fill();
      break;
    }
    case 'palette': {
      // painter's palette: wooden kidney board, thumb hole, paint blobs whose
      // colours rotate with 'detail' and whose number follows 'count'
      ctx.fillStyle = '#c98d54';
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.48, h * 0.38, -0.25, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(-w * 0.3, h * 0.12, w * 0.09, h * 0.09, 0, 0, 7); ctx.fill();
      const paints = [c, '#d95f4b', '#4ba3d9', '#7bc96f', '#b07fe0', '#e8b34b'];
      const blobs = Math.min(6, o.count + 2);
      for (let i = 0; i < blobs; i++) {
        const a = -2.4 + i * 0.62;
        ctx.fillStyle = paints[(i + o.detail) % paints.length];
        ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.3, Math.sin(a) * h * 0.22, w * 0.1, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#efe6d0';
      ctx.beginPath(); ctx.arc(w * 0.18, h * 0.14, w * 0.07, 0, 7); ctx.fill();
      break;
    }
    case 'brush': {
      // brush jar: 'count' brushes lean out of the pot, tip colours rotate
      ctx.fillStyle = c; rr(ctx, -w * 0.3, h * 0.02, w * 0.6, h * 0.44, 4); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.34, -h * 0.04, w * 0.68, h * 0.1);
      const tips = ['#d95f4b', '#4ba3d9', '#e8b34b', '#7bc96f', '#b07fe0'];
      const brushes = Math.min(5, o.count + 1);
      for (let i = 0; i < brushes; i++) {
        const lean = -0.35 + i * 0.22;
        const bx = -w * 0.18 + i * w * 0.11;
        ctx.strokeStyle = '#a8763e'; ctx.lineWidth = Math.max(2, w * 0.06);
        ctx.beginPath(); ctx.moveTo(bx, h * 0.06); ctx.lineTo(bx + Math.sin(lean) * w * 0.3, -h * 0.4); ctx.stroke();
        ctx.fillStyle = tips[(i + o.detail) % tips.length];
        ctx.beginPath(); ctx.ellipse(bx + Math.sin(lean) * w * 0.32, -h * 0.44, w * 0.06, h * 0.09, lean, 0, 7); ctx.fill();
      }
      ctx.fillStyle = lite;
      for (let i = 0; i < o.count; i++) ctx.fillRect(-w * 0.2 + i * w * 0.14, h * 0.22, w * 0.07, 3);
      break;
    }
    case 'wallclock': {
      // the atelier wall clock: pendulum case, hands jump with 'detail'
      ctx.fillStyle = dark; rr(ctx, -w * 0.34, -h * 0.48, w * 0.68, h * 0.96, 6); ctx.fill();
      ctx.fillStyle = '#efe6d0'; ctx.beginPath(); ctx.arc(0, -h * 0.2, w * 0.3, 0, 7); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = w * 0.07; ctx.stroke();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * w * 0.23, -h * 0.2 + Math.sin(a) * w * 0.23); ctx.lineTo(Math.cos(a) * w * 0.27, -h * 0.2 + Math.sin(a) * w * 0.27); ctx.stroke();
      }
      const ha = -Math.PI / 2 + (o.detail * 3 + 2) * Math.PI / 6;
      const ma = -Math.PI / 2 + (o.detail * 5 + 1) * Math.PI / 9;
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -h * 0.2); ctx.lineTo(Math.cos(ha) * w * 0.16, -h * 0.2 + Math.sin(ha) * w * 0.16); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -h * 0.2); ctx.lineTo(Math.cos(ma) * w * 0.24, -h * 0.2 + Math.sin(ma) * w * 0.24); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -h * 0.2, 3, 0, 7); ctx.fill();
      const pa = (o.detail - 1.5) * 0.22;
      ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, h * 0.02); ctx.lineTo(Math.sin(pa) * w * 0.2, h * 0.3); ctx.stroke();
      ctx.fillStyle = '#ffd24b'; ctx.beginPath(); ctx.arc(Math.sin(pa) * w * 0.2, h * 0.32, w * 0.09, 0, 7); ctx.fill();
      break;
    }
    case 'easel': {
      // mini easel: the painting on it swaps subject with 'detail'
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = Math.max(2.5, w * 0.08);
      ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.48); ctx.lineTo(0, -h * 0.44); ctx.lineTo(w * 0.3, h * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.22, h * 0.3); ctx.lineTo(w * 0.22, h * 0.3); ctx.stroke();
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(-w * 0.34, -h * 0.36, w * 0.68, h * 0.52);
      ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.strokeRect(-w * 0.34, -h * 0.36, w * 0.68, h * 0.52);
      const sub = o.detail % 4;
      if (sub === 0) { // sun over hills
        ctx.fillStyle = '#e8b34b'; ctx.beginPath(); ctx.arc(-w * 0.14, -h * 0.2, w * 0.11, 0, 7); ctx.fill();
        ctx.fillStyle = '#7bc96f'; ctx.beginPath(); ctx.moveTo(-w * 0.34, h * 0.16); ctx.lineTo(-w * 0.05, -h * 0.02); ctx.lineTo(w * 0.16, h * 0.16); ctx.fill();
      } else if (sub === 1) { // house
        ctx.fillStyle = '#d95f4b'; ctx.fillRect(-w * 0.12, -h * 0.06, w * 0.26, h * 0.2);
        ctx.beginPath(); ctx.moveTo(-w * 0.16, -h * 0.06); ctx.lineTo(w * 0.01, -h * 0.22); ctx.lineTo(w * 0.18, -h * 0.06); ctx.fill();
        ctx.fillStyle = '#4ba3d9'; ctx.fillRect(-w * 0.05, h * 0.02, w * 0.09, h * 0.12);
      } else if (sub === 2) { // mountain
        ctx.fillStyle = '#4ba3d9';
        ctx.beginPath(); ctx.moveTo(-w * 0.28, h * 0.16); ctx.lineTo(-w * 0.04, -h * 0.26); ctx.lineTo(w * 0.2, h * 0.16); ctx.fill();
        ctx.fillStyle = '#efe6d0'; ctx.beginPath(); ctx.moveTo(-w * 0.12, -h * 0.14); ctx.lineTo(-w * 0.04, -h * 0.26); ctx.lineTo(w * 0.04, -h * 0.14); ctx.fill();
      } else { // boat
        ctx.strokeStyle = '#4ba3d9'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.08); ctx.lineTo(w * 0.3, h * 0.08); ctx.stroke();
        ctx.fillStyle = '#d95f4b';
        ctx.beginPath(); ctx.moveTo(-w * 0.16, h * 0.06); ctx.lineTo(w * 0.16, h * 0.06); ctx.lineTo(w * 0.08, h * 0.16); ctx.lineTo(-w * 0.08, h * 0.16); ctx.fill();
        ctx.fillStyle = '#efe6d0';
        ctx.beginPath(); ctx.moveTo(0, -h * 0.28); ctx.lineTo(0, h * 0.04); ctx.lineTo(w * 0.16, h * 0.04); ctx.fill();
      }
      break;
    }
    case 'painttube': {
      // paint tube: body colour is the paint, label stripes follow 'count'
      ctx.fillStyle = c; rr(ctx, -w * 0.2, -h * 0.28, w * 0.4, h * 0.62, 4); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.13, -h * 0.44, w * 0.26, h * 0.16);
      ctx.fillStyle = lite; ctx.fillRect(-w * 0.2, h * 0.26, w * 0.4, h * 0.08);
      ctx.fillStyle = '#efe6d0'; ctx.fillRect(-w * 0.2, -h * 0.12, w * 0.4, h * 0.3);
      ctx.fillStyle = dark;
      for (let i = 0; i < o.count; i++) ctx.fillRect(-w * 0.13, -h * 0.05 + i * h * 0.08, w * 0.26, 2.5);
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(w * 0.08, -h * 0.2 + o.detail * 2, w * 0.07, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-w * 0.15, -h * 0.24, w * 0.07, h * 0.5);
      break;
    }
    case 'sketch': {
      // pinned sketch paper: pencil subject swaps with 'detail', hatching
      // lines follow 'count'
      ctx.fillStyle = '#f5eedd'; ctx.fillRect(-w * 0.4, -h * 0.44, w * 0.8, h * 0.88);
      ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.strokeRect(-w * 0.4, -h * 0.44, w * 0.8, h * 0.88);
      ctx.fillStyle = '#d95f4b'; ctx.beginPath(); ctx.arc(0, -h * 0.4, w * 0.06, 0, 7); ctx.fill();
      ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 2;
      const sub = o.detail % 4;
      if (sub === 0) { // house outline
        ctx.strokeRect(-w * 0.18, -h * 0.05, w * 0.36, h * 0.28);
        ctx.beginPath(); ctx.moveTo(-w * 0.22, -h * 0.05); ctx.lineTo(0, -h * 0.24); ctx.lineTo(w * 0.22, -h * 0.05); ctx.stroke();
      } else if (sub === 1) { // star outline
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? w * 0.1 : w * 0.22; const px = Math.cos(a) * rad, py = -h * 0.02 + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.stroke();
      } else if (sub === 2) { // flower
        for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.13, -h * 0.1 + Math.sin(a) * w * 0.13, w * 0.09, 0, 7); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(0, h * 0.02); ctx.lineTo(0, h * 0.3); ctx.stroke();
      } else { // boat
        ctx.beginPath(); ctx.moveTo(-w * 0.2, h * 0.12); ctx.lineTo(w * 0.2, h * 0.12); ctx.lineTo(w * 0.12, h * 0.24); ctx.lineTo(-w * 0.12, h * 0.24); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -h * 0.26); ctx.lineTo(0, h * 0.1); ctx.lineTo(w * 0.16, h * 0.1); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(74,66,56,0.55)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < o.count; i++) { ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.3 + i * 4); ctx.lineTo(-w * 0.08, h * 0.3 + i * 4); ctx.stroke(); }
      break;
    }
    case 'telescope': {
      // brass telescope on a tripod, angled up-right; the star sparkles at
      // the eyepiece follow 'count', the lens tint rotates with 'detail'
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = Math.max(2.5, w * 0.07);
      ctx.beginPath(); ctx.moveTo(0, h * 0.08); ctx.lineTo(-w * 0.26, h * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, h * 0.08); ctx.lineTo(w * 0.2, h * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, h * 0.08); ctx.lineTo(w * 0.02, h * 0.48); ctx.stroke();
      ctx.save(); ctx.rotate(-0.62);
      ctx.fillStyle = c; rr(ctx, -w * 0.14, -h * 0.5, w * 0.28, h * 0.62, 4); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.17, -h * 0.52, w * 0.34, h * 0.12);
      ctx.fillStyle = lite; ctx.fillRect(-w * 0.14, -h * 0.18, w * 0.28, h * 0.09);
      ctx.fillRect(-w * 0.14, h * 0.02, w * 0.28, h * 0.07);
      ctx.fillStyle = ['#9fd0ff', '#ffd98a', '#8fe3c0', '#e07fb0'][o.detail % 4];
      ctx.beginPath(); ctx.arc(0, -h * 0.52, w * 0.1, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#f3ead8';
      for (let i = 0; i < o.count; i++) {
        const sx = w * 0.3 + (i % 2) * w * 0.12, sy = -h * 0.44 + i * h * 0.13;
        ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, 7); ctx.fill();
      }
      break;
    }
    case 'orrery': {
      // clockwork orrery: sun at centre, planet arms whose angles jump with
      // 'detail'; the number of orbiting planets follows 'count'
      ctx.strokeStyle = dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -h * 0.06, w * 0.34, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -h * 0.06, w * 0.2, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffd24b';
      ctx.beginPath(); ctx.arc(0, -h * 0.06, w * 0.1, 0, 7); ctx.fill();
      const planets = ['#d95f4b', '#4ba3d9', '#7bc96f', '#b07fe0'];
      const n = Math.min(4, o.count + 1);
      for (let i = 0; i < n; i++) {
        const ringR = i % 2 ? w * 0.2 : w * 0.34;
        const a = o.detail * 1.7 + i * 2.2;
        const px = Math.cos(a) * ringR, py = -h * 0.06 + Math.sin(a) * ringR * 0.92;
        ctx.strokeStyle = 'rgba(232,179,75,0.7)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(0, -h * 0.06); ctx.lineTo(px, py); ctx.stroke();
        ctx.fillStyle = planets[(i + o.detail) % planets.length];
        ctx.beginPath(); ctx.arc(px, py, w * (i % 2 ? 0.07 : 0.09), 0, 7); ctx.fill();
      }
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-w * 0.22, h * 0.46); ctx.lineTo(w * 0.22, h * 0.46); ctx.lineTo(w * 0.1, h * 0.3); ctx.lineTo(-w * 0.1, h * 0.3); ctx.fill();
      ctx.fillRect(-w * 0.04, h * 0.14, w * 0.08, h * 0.18);
      break;
    }
    case 'hourglass': {
      // hourglass: the sand level in the lower bulb falls as 'detail' rises;
      // grain dots in the stream follow 'count'
      ctx.fillStyle = dark;
      ctx.fillRect(-w * 0.3, -h * 0.48, w * 0.6, h * 0.1);
      ctx.fillRect(-w * 0.3, h * 0.38, w * 0.6, h * 0.1);
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-w * 0.24, -h * 0.38); ctx.lineTo(-w * 0.24, h * 0.38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.24, -h * 0.38); ctx.lineTo(w * 0.24, h * 0.38); ctx.stroke();
      ctx.fillStyle = 'rgba(232,227,213,0.9)';
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, -h * 0.36); ctx.lineTo(w * 0.2, -h * 0.36); ctx.lineTo(w * 0.05, 0); ctx.lineTo(w * 0.2, h * 0.36); ctx.lineTo(-w * 0.2, h * 0.36); ctx.lineTo(-w * 0.05, 0);
      ctx.closePath(); ctx.fill();
      const fallen = 0.25 + o.detail * 0.2; // 0.25 .. 0.85 of the sand has fallen
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, h * 0.36); ctx.lineTo(w * 0.2, h * 0.36);
      ctx.lineTo(w * 0.05 + (1 - fallen) * w * 0.1, h * 0.36 - fallen * h * 0.3);
      ctx.lineTo(-w * 0.05 - (1 - fallen) * w * 0.1, h * 0.36 - fallen * h * 0.3);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-w * 0.2 + fallen * w * 0.13, -h * 0.36 + fallen * h * 0.2);
      ctx.lineTo(w * 0.2 - fallen * w * 0.13, -h * 0.36 + fallen * h * 0.2);
      ctx.lineTo(w * 0.05, 0); ctx.lineTo(-w * 0.05, 0);
      ctx.fill();
      ctx.fillStyle = dark;
      for (let i = 0; i < o.count; i++) { ctx.beginPath(); ctx.arc((i % 2 ? 1.6 : -1.6), h * 0.06 + i * h * 0.07, 1.6, 0, 7); ctx.fill(); }
      break;
    }
    case 'moonphase': {
      // moon-phase dial: the lit phase advances with 'detail' (crescent to
      // full), tick marks around the rim follow 'count'
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, -h * 0.04, w * 0.46, 0, 7); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = w * 0.07; ctx.stroke();
      ctx.fillStyle = '#16203a'; ctx.beginPath(); ctx.arc(0, -h * 0.04, w * 0.37, 0, 7); ctx.fill();
      ctx.fillStyle = '#f3ead8'; ctx.beginPath(); ctx.arc(0, -h * 0.04, w * 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#16203a';
      ctx.beginPath(); ctx.arc((1.5 - o.detail) * w * 0.16, -h * 0.04, w * 0.28, 0, 7); ctx.fill();
      ctx.fillStyle = '#eaf4ff';
      for (let i = 0; i < o.count; i++) {
        const a = -2.4 + i * 0.9;
        ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.4, -h * 0.04 + Math.sin(a) * w * 0.4, 2, 0, 7); ctx.fill();
      }
      ctx.fillStyle = c; ctx.fillRect(-w * 0.18, h * 0.36, w * 0.36, h * 0.1);
      break;
    }
    case 'lighthouse': {
      // striped lighthouse: the beam angle swings with 'detail', the red
      // stripe bands follow 'count'
      ctx.fillStyle = '#efe6d0';
      ctx.beginPath(); ctx.moveTo(-w * 0.26, h * 0.46); ctx.lineTo(w * 0.26, h * 0.46); ctx.lineTo(w * 0.16, -h * 0.3); ctx.lineTo(-w * 0.16, -h * 0.3); ctx.fill();
      ctx.fillStyle = c;
      const bands = Math.min(4, o.count + 1);
      for (let i = 0; i < bands; i++) {
        const by = -h * 0.24 + i * h * 0.18, bw = w * (0.17 + i * 0.02);
        ctx.fillRect(-bw, by, bw * 2, h * 0.1);
      }
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.2, -h * 0.42, w * 0.4, h * 0.12);
      ctx.fillStyle = '#ffe3b3'; ctx.fillRect(-w * 0.12, -h * 0.4, w * 0.24, h * 0.08);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-w * 0.24, -h * 0.42); ctx.lineTo(0, -h * 0.54); ctx.lineTo(w * 0.24, -h * 0.42); ctx.fill();
      const beamA = -0.5 + o.detail * 0.32;
      ctx.save(); ctx.translate(0, -h * 0.36); ctx.rotate(beamA);
      const bg2 = ctx.createLinearGradient(0, 0, w * 0.62, 0);
      bg2.addColorStop(0, 'rgba(255,227,179,0.65)'); bg2.addColorStop(1, 'rgba(255,227,179,0)');
      ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.62, -h * 0.09); ctx.lineTo(w * 0.62, h * 0.09); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#333'; ctx.fillRect(-w * 0.06, h * 0.28, w * 0.12, h * 0.18);
      break;
    }
    case 'sailboat': {
      // little sailboat: sail stripe rotates with 'detail', pennant flags
      // on the mast follow 'count'
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = Math.max(2, w * 0.06);
      ctx.beginPath(); ctx.moveTo(-w * 0.05, h * 0.3); ctx.lineTo(-w * 0.05, -h * 0.48); ctx.stroke();
      ctx.fillStyle = '#f5eedd';
      ctx.beginPath(); ctx.moveTo(-w * 0.02, -h * 0.44); ctx.lineTo(-w * 0.02, h * 0.24); ctx.lineTo(w * 0.36, h * 0.24); ctx.fill();
      ctx.fillStyle = ['#d95f4b', '#4ba3d9', '#e8b34b', '#7bc96f'][o.detail % 4];
      ctx.beginPath(); ctx.moveTo(-w * 0.02, -h * 0.2); ctx.lineTo(-w * 0.02, h * 0.02); ctx.lineTo(w * 0.2, h * 0.02); ctx.fill();
      ctx.fillStyle = lite;
      ctx.beginPath(); ctx.moveTo(-w * 0.1, -h * 0.36); ctx.lineTo(-w * 0.1, h * 0.24); ctx.lineTo(-w * 0.34, h * 0.24); ctx.fill();
      const flags = Math.min(4, o.count + 1);
      for (let i = 0; i < flags; i++) {
        ctx.fillStyle = ['#e07fb0', '#4bd9c0', '#e8b34b', '#d95f4b'][i % 4];
        const fy = -h * 0.48 + i * h * 0.1;
        ctx.beginPath(); ctx.moveTo(-w * 0.05, fy); ctx.lineTo(w * 0.12, fy + h * 0.035); ctx.lineTo(-w * 0.05, fy + h * 0.07); ctx.fill();
      }
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-w * 0.42, h * 0.28); ctx.lineTo(w * 0.42, h * 0.28); ctx.lineTo(w * 0.28, h * 0.46); ctx.lineTo(-w * 0.28, h * 0.46); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.42, h * 0.28, w * 0.84, h * 0.06);
      ctx.fillStyle = '#efe6d0';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-w * 0.18 + i * w * 0.18, h * 0.38, 2.4, 0, 7); ctx.fill(); }
      break;
    }
    case 'anchor': {
      // anchor with rope: rope coils follow 'count', the tilt of the whole
      // anchor shifts with 'detail'
      ctx.save(); ctx.rotate((o.detail - 1.5) * 0.09);
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(3, w * 0.11);
      ctx.beginPath(); ctx.arc(0, -h * 0.4, w * 0.11, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -h * 0.3); ctx.lineTo(0, h * 0.34); ctx.stroke();
      ctx.lineWidth = Math.max(2.5, w * 0.09);
      ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.18); ctx.lineTo(w * 0.3, -h * 0.18); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, h * 0.02, w * 0.34, 0.35, Math.PI - 0.35); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-w * 0.42, h * 0.12); ctx.lineTo(-w * 0.24, h * 0.26); ctx.lineTo(-w * 0.44, h * 0.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.12); ctx.lineTo(w * 0.24, h * 0.26); ctx.lineTo(w * 0.44, h * 0.3); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#c98d54'; ctx.lineWidth = 2.2;
      const coils = Math.min(4, o.count + 1);
      for (let i = 0; i < coils; i++) {
        ctx.beginPath(); ctx.ellipse(-w * 0.3 + i * 3, h * 0.42 - i * 3, w * 0.14, h * 0.05, 0, 0, 7); ctx.stroke();
      }
      break;
    }
    case 'buoy': {
      // harbor buoy bobbing on a wave line: stripe bands follow 'count',
      // the bell tilt and wave height shift with 'detail'
      ctx.strokeStyle = 'rgba(159,208,255,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-w * 0.48, h * 0.4);
      ctx.quadraticCurveTo(-w * 0.2, h * (0.3 + o.detail * 0.03), 0, h * 0.4);
      ctx.quadraticCurveTo(w * 0.2, h * (0.5 - o.detail * 0.02), w * 0.48, h * 0.4); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.34); ctx.lineTo(w * 0.3, h * 0.34); ctx.lineTo(w * 0.16, -h * 0.1); ctx.lineTo(-w * 0.16, -h * 0.1); ctx.fill();
      ctx.fillStyle = '#efe6d0';
      const stripes = Math.min(3, o.count);
      for (let i = 0; i < stripes; i++) ctx.fillRect(-w * (0.26 - i * 0.03), h * 0.2 - i * h * 0.11, w * (0.52 - i * 0.06), h * 0.055);
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -h * 0.1); ctx.lineTo(0, -h * 0.34); ctx.stroke();
      ctx.save(); ctx.translate(0, -h * 0.36); ctx.rotate((o.detail - 1.5) * 0.14);
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath(); ctx.moveTo(-w * 0.13, h * 0.1); ctx.lineTo(w * 0.13, h * 0.1); ctx.lineTo(w * 0.07, -h * 0.08); ctx.lineTo(-w * 0.07, -h * 0.08); ctx.fill();
      ctx.beginPath(); ctx.arc(0, h * 0.13, w * 0.05, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(w * 0.18, -h * 0.42, 3, 0, 7); ctx.fill();
      break;
    }
    case 'skylantern': {
      // paper sky lantern: warm glowing body, rib lines follow 'count',
      // the flame height and a side glyph change with 'detail'
      const lg = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.85);
      lg.addColorStop(0, 'rgba(255,210,110,0.55)'); lg.addColorStop(1, 'rgba(255,210,110,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(0, 0, w * 0.85, 0, 7); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, -h * 0.04, w * 0.34, h * 0.42, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,233,168,0.85)';
      ctx.beginPath(); ctx.ellipse(0, -h * 0.04, w * 0.22, h * 0.3, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.8;
      const ribs = Math.min(5, o.count + 2);
      for (let i = 0; i < ribs; i++) {
        const rx = -w * 0.24 + i * (w * 0.48 / Math.max(1, ribs - 1));
        ctx.beginPath(); ctx.moveTo(rx, -h * 0.42); ctx.quadraticCurveTo(rx * 1.25, -h * 0.04, rx, h * 0.34); ctx.stroke();
      }
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.2, h * 0.34, w * 0.4, h * 0.09);
      const fh = h * (0.1 + o.detail * 0.045);
      ctx.fillStyle = '#ff9d3c';
      ctx.beginPath(); ctx.ellipse(0, h * 0.3 - fh / 2, w * 0.07, fh / 2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.ellipse(0, h * 0.3 - fh / 3, w * 0.035, fh / 3, 0, 0, 7); ctx.fill();
      // side glyph rotates with detail: dot / bar / ring / star
      ctx.fillStyle = dark;
      if (o.detail % 4 === 0) { ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.2, 3, 0, 7); ctx.fill(); }
      else if (o.detail % 4 === 1) ctx.fillRect(w * 0.14, -h * 0.24, w * 0.13, 3.4);
      else if (o.detail % 4 === 2) { ctx.strokeStyle = dark; ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.2, 4.4, 0, 7); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(w * 0.2, -h * 0.28); ctx.lineTo(w * 0.25, -h * 0.15); ctx.lineTo(w * 0.15, -h * 0.15); ctx.fill(); }
      break;
    }
    case 'festdrum': {
      // festival drum on a stand: shell colour is the paint, the face
      // emblem rotates with 'detail', brass studs follow 'count'
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = Math.max(2.5, w * 0.07);
      ctx.beginPath(); ctx.moveTo(-w * 0.3, h * 0.46); ctx.lineTo(-w * 0.12, h * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.46); ctx.lineTo(w * 0.12, h * 0.2); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.42, h * 0.34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f5eedd';
      ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.34, h * 0.27, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.34, h * 0.27, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = c;
      const emb = o.detail % 4;
      if (emb === 0) { ctx.beginPath(); ctx.arc(0, -h * 0.05, w * 0.13, 0, 7); ctx.fill(); }
      else if (emb === 1) { ctx.beginPath(); ctx.moveTo(0, -h * 0.2); ctx.lineTo(w * 0.14, h * 0.08); ctx.lineTo(-w * 0.14, h * 0.08); ctx.fill(); }
      else if (emb === 2) { ctx.fillRect(-w * 0.12, -h * 0.16, w * 0.24, h * 0.22); }
      else {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? w * 0.07 : w * 0.15; const px = Math.cos(a) * rad, py = -h * 0.05 + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#e8b34b';
      const studs = Math.min(8, o.count + 3);
      for (let i = 0; i < studs; i++) {
        const a = i * Math.PI * 2 / studs;
        ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.39, -h * 0.05 + Math.sin(a) * h * 0.31, 2.4, 0, 7); ctx.fill();
      }
      // drumsticks resting on the rim, angled by detail
      ctx.strokeStyle = '#a8763e'; ctx.lineWidth = Math.max(2, w * 0.05);
      const sa = 0.5 + o.detail * 0.12;
      ctx.beginPath(); ctx.moveTo(w * 0.18, -h * 0.34); ctx.lineTo(w * 0.18 + Math.cos(sa) * w * 0.3, -h * 0.34 + Math.sin(sa) * h * 0.3); ctx.stroke();
      ctx.fillStyle = '#d95f4b'; ctx.beginPath(); ctx.arc(w * 0.18, -h * 0.34, w * 0.06, 0, 7); ctx.fill();
      break;
    }
    case 'kite': {
      // diamond kite: panel pattern rotates with 'detail', tail bows
      // follow 'count'; the tail curls to one side so flip shows
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(0, -h * 0.48); ctx.lineTo(w * 0.34, -h * 0.08); ctx.lineTo(0, h * 0.26); ctx.lineTo(-w * 0.34, -h * 0.08); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lite;
      ctx.beginPath(); ctx.moveTo(0, -h * 0.48); ctx.lineTo(w * 0.34, -h * 0.08); ctx.lineTo(0, -h * 0.08); ctx.fill();
      ctx.fillStyle = ['#d95f4b', '#4ba3d9', '#e8b34b', '#7bc96f'][o.detail % 4];
      ctx.beginPath(); ctx.moveTo(0, -h * 0.08); ctx.lineTo(w * 0.34, -h * 0.08); ctx.lineTo(0, h * 0.26); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -h * 0.48); ctx.lineTo(0, h * 0.26); ctx.moveTo(-w * 0.34, -h * 0.08); ctx.lineTo(w * 0.34, -h * 0.08); ctx.stroke();
      ctx.fillStyle = '#f5eedd'; ctx.beginPath(); ctx.arc(0, -h * 0.08, w * 0.06, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, h * 0.26); ctx.quadraticCurveTo(w * 0.2, h * 0.38, w * 0.08, h * 0.5); ctx.stroke();
      const bows = Math.min(4, o.count + 1);
      for (let i = 0; i < bows; i++) {
        const bx = w * 0.06 + i * w * 0.045, by = h * 0.32 + i * h * 0.055;
        ctx.fillStyle = ['#e07fb0', '#4bd9c0', '#e8b34b', '#d95f4b'][i % 4];
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - w * 0.09, by - h * 0.04); ctx.lineTo(bx - w * 0.09, by + h * 0.04); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + w * 0.09, by - h * 0.04); ctx.lineTo(bx + w * 0.09, by + h * 0.04); ctx.fill();
      }
      break;
    }
    case 'banner': {
      // vertical festival banner on a pole: the painted glyph rotates
      // with 'detail', fringe tassels follow 'count'
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = Math.max(2.5, w * 0.08);
      ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.5); ctx.lineTo(-w * 0.3, h * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.44); ctx.lineTo(w * 0.34, -h * 0.44); ctx.stroke();
      ctx.fillStyle = c; ctx.fillRect(-w * 0.24, -h * 0.44, w * 0.54, h * 0.68);
      ctx.fillStyle = lite; ctx.fillRect(-w * 0.24, -h * 0.44, w * 0.54, h * 0.1);
      ctx.fillStyle = '#f5eedd';
      const gl = o.detail % 4;
      if (gl === 0) { ctx.beginPath(); ctx.arc(w * 0.03, -h * 0.14, w * 0.13, 0, 7); ctx.fill(); }
      else if (gl === 1) { ctx.fillRect(-w * 0.1, -h * 0.26, w * 0.26, h * 0.07); ctx.fillRect(-w * 0.1, -h * 0.12, w * 0.26, h * 0.07); ctx.fillRect(-w * 0.1, h * 0.02, w * 0.18, h * 0.07); }
      else if (gl === 2) { ctx.beginPath(); ctx.moveTo(w * 0.03, -h * 0.28); ctx.lineTo(w * 0.17, h * 0.04); ctx.lineTo(-w * 0.11, h * 0.04); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(w * 0.03, -h * 0.12, w * 0.14, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(w * 0.09, -h * 0.16, w * 0.11, 0, 7); ctx.fill(); }
      ctx.fillStyle = dark;
      const fringe = Math.min(5, o.count + 2);
      for (let i = 0; i < fringe; i++) {
        const fx = -w * 0.2 + i * (w * 0.44 / Math.max(1, fringe - 1));
        ctx.fillRect(fx, h * 0.24, 2.6, h * 0.1);
      }
      ctx.fillStyle = '#ffd24b'; ctx.beginPath(); ctx.arc(-w * 0.3, -h * 0.5, w * 0.07, 0, 7); ctx.fill();
      break;
    }
    default: {
      ctx.fillStyle = c; rr(ctx, -w / 2, -h / 2, w, h, 5); ctx.fill();
    }
  }
  if (opts.animKind === 'flicker') {
    // lantern/candle glow breathing: alpha follows the shared phase
    const fg = ctx.createRadialGradient(0, -h * 0.05, 2, 0, -h * 0.05, w * 0.95);
    fg.addColorStop(0, `rgba(255,214,120,${0.1 + phase * 0.3})`);
    fg.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(0, -h * 0.05, w * 0.95, 0, 7); ctx.fill();
  }
  if (opts.contrast) { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(-w / 2, -h / 2, w, h); }
  ctx.restore();
}

export function drawScene(ctx, scene, objects, opts = {}) {
  drawBackdrop(ctx, scene, opts);
  const sorted = objects.slice().sort((a, b) => a.y - b.y);
  for (const o of sorted) {
    // Living Differences: opts.animById maps object id -> {kind, phase}
    const a = opts.animById ? opts.animById[o.id] : null;
    drawObject(ctx, o, a ? { ...opts, animKind: a.kind, animPhase: a.phase } : opts);
  }
  if (opts.photo) drawPhotoGrade(ctx, opts.photoLabel || '');
}

// Photo of the Day grade (v3 daily variant): a warm sepia wash, a soft
// vignette and a white print border with the date stamped in the corner —
// drawn identically over both panels, so it can never hide or fake a diff.
export function drawPhotoGrade(ctx, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(214,164,96,0.16)';
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  const v = ctx.createRadialGradient(SCENE_W / 2, SCENE_H / 2, SCENE_W * 0.32, SCENE_W / 2, SCENE_H / 2, SCENE_W * 0.78);
  v.addColorStop(0, 'rgba(40,24,8,0)');
  v.addColorStop(1, 'rgba(40,24,8,0.34)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  ctx.strokeStyle = 'rgba(245,238,221,0.95)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, SCENE_W - 10, SCENE_H - 10);
  ctx.strokeStyle = 'rgba(120,90,50,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, SCENE_W - 24, SCENE_H - 24);
  if (label) {
    ctx.fillStyle = 'rgba(245,238,221,0.92)';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(label, SCENE_W - 22, SCENE_H - 20);
  }
  ctx.restore();
}

// Expanding burst that plays once when a difference is found: `t` runs
// 0..1 over ~700ms; the ring grows past the found ring while fading out,
// with four spark ticks. Callers skip it under reduced motion.
export function drawRingBurst(ctx, x, y, r, t) {
  if (t < 0 || t > 1) return;
  ctx.save();
  const ease = 1 - (1 - t) * (1 - t);
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = '#ffd24b';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(255,210,75,0.9)';
  ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(x, y, r + ease * 26, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    const d0 = r + 6 + ease * 20, d1 = d0 + 8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0);
    ctx.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.restore();
}

// gold ring marking a found difference (drawn on BOTH panels). With
// `marker` ({shape, label} from model.markerFor) the ring also carries a
// colorblind-safe badge: a white disc with a dark shape + find number at
// the top of the ring, so a find reads by shape and number, not colour.
export function drawRing(ctx, x, y, r, pulse = 0, marker = null) {
  ctx.save();
  ctx.strokeStyle = '#ffd24b';
  ctx.lineWidth = 4;
  ctx.shadowColor = 'rgba(255,210,75,0.8)';
  ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(x, y, r + pulse, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, r + pulse + 3, 0, 7); ctx.stroke();
  ctx.restore();
  if (marker) drawMarkerBadge(ctx, x, y - r - pulse, marker);
}

export function drawMarkerBadge(ctx, x, y, marker) {
  const R = 13;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14101f';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#14101f';
  ctx.strokeStyle = '#14101f';
  const s = 5.5;
  ctx.beginPath();
  switch (marker.shape) {
    case 'diamond': ctx.moveTo(x, y - s - 2); ctx.lineTo(x + s, y - 2); ctx.lineTo(x, y + s - 2); ctx.lineTo(x - s, y - 2); ctx.closePath(); ctx.fill(); break;
    case 'triangle': ctx.moveTo(x, y - s - 2); ctx.lineTo(x + s, y + s - 3); ctx.lineTo(x - s, y + s - 3); ctx.closePath(); ctx.fill(); break;
    case 'square': ctx.fillRect(x - s + 1, y - s - 1, s * 2 - 2, s * 2 - 2); break;
    case 'cross': ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s, y - s - 1); ctx.lineTo(x + s, y + s - 3); ctx.moveTo(x + s, y - s - 1); ctx.lineTo(x - s, y + s - 3); ctx.stroke(); break;
    case 'bar': ctx.fillRect(x - s - 1, y - 3.5, s * 2 + 2, 3.5); break;
    default: {
      const sides = marker.shape === 'pentagon' ? 5 : marker.shape === 'hexagon' ? 6 : 5;
      if (marker.shape === 'star') {
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? s * 0.45 : s + 1; const px = x + Math.cos(a) * rad, py = y - 2 + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      } else {
        for (let i = 0; i < sides; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / sides; const px = x + Math.cos(a) * (s + 1), py = y - 2 + Math.sin(a) * (s + 1); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      }
    }
  }
  ctx.fillStyle = '#14101f';
  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(marker.label), x, y + R - 2);
  ctx.restore();
}


// v5 render: night-market decor, lantern glow animation, festival flags.
