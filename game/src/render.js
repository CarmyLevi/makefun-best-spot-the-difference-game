// Twinlight Atelier — canvas rendering. Every scene is drawn from primitives
// (no external art), so a difference in the data model is a difference on screen.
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
    default: {
      ctx.fillStyle = c; rr(ctx, -w / 2, -h / 2, w, h, 5); ctx.fill();
    }
  }
  if (opts.contrast) { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(-w / 2, -h / 2, w, h); }
  ctx.restore();
}

export function drawScene(ctx, scene, objects, opts = {}) {
  drawBackdrop(ctx, scene, opts);
  const sorted = objects.slice().sort((a, b) => a.y - b.y);
  for (const o of sorted) drawObject(ctx, o, opts);
}

// gold ring marking a found difference (drawn on BOTH panels)
export function drawRing(ctx, x, y, r, pulse = 0) {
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
}

