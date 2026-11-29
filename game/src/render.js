// Rendering for Sandbox Forge: the yard and sky, every part drawn with procedural wood,
// steel, rubber and gold (no image files), the ropes, pins and springs between parts, the
// build toolbar and scene/challenge panels, the HUD and result banners, and the title
// screen. All UI is drawn on the canvas so screenshots show the whole game at once.
import { VIEW, GROUND_Y, TOOLS, GRAVITIES } from './config.js';
import { drawParticles } from './particles.js';
import { challengeHud } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

const FONT = 'system-ui, "Segoe UI", sans-serif';

// ---- layout -----------------------------------------------------------------

export function toolbarRects() {
  const rects = [];
  const x0 = 10;
  const y0 = 62;
  for (let i = 0; i < TOOLS.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    rects.push({ id: `tool:${TOOLS[i].id}`, x: x0 + col * 68, y: y0 + row * 54, w: 64, h: 50 });
  }
  return rects;
}

export function topBarRects(world, state) {
  const rects = [];
  const labels = [
    { id: 'ui:pause', label: world.paused ? '▶ Play' : '❚❚ Pause' },
    { id: 'ui:slow', label: state.slowmo ? '🐢 Slow ✓' : '🐢 Slow' },
    { id: 'ui:gravity', label: `Gravity: ${GRAVITIES[world.gravityIndex].name}${world.gravitySign < 0 ? ' ↑' : ''}` },
    { id: 'ui:flip', label: '⇅ Flip' },
    { id: 'ui:engines', label: state.enginesOn ? '🚀 Engines ✓' : '🚀 Engines' },
    { id: 'ui:sound', label: state.muted ? '🔇 Muted' : '🔊 Sound' },
    { id: 'ui:clear', label: '🧹 Clear' },
  ];
  let x = 372;
  for (const item of labels) {
    const w = item.label.length * 7.4 + 22;
    rects.push({ ...item, x, y: 8, w, h: 32 });
    x += w + 8;
  }
  return rects;
}

export function panelRects() {
  const rects = [];
  const scenes = [
    { id: 'scene:tower', label: '🏰 Tower + Ball' },
    { id: 'scene:car', label: '🚗 Ramp Car' },
    { id: 'scene:catapult', label: '🎯 Catapult' },
    { id: 'scene:bridge', label: '🌉 Bridge' },
    { id: 'scene:pyramid', label: '🔺 Pyramid' },
  ];
  const challenges = [
    { id: 'challenge:demolition', label: '💥 Demolition' },
    { id: 'challenge:distance', label: '🏁 Distance Run' },
    { id: 'challenge:height', label: '📏 Tower Height' },
  ];
  let y = 62;
  for (const s of scenes) { rects.push({ ...s, x: 1112, y, w: 158, h: 30 }); y += 36; }
  y += 50;
  for (const c of challenges) { rects.push({ ...c, x: 1112, y, w: 158, h: 30 }); y += 36; }
  return rects;
}

export function allButtons(world, state) {
  return [...toolbarRects(), ...topBarRects(world, state), ...panelRects()];
}

export function hitButton(buttons, x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

// ---- the yard -----------------------------------------------------------------

function drawBackground(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  if (world.gravitySign > 0) {
    sky.addColorStop(0, '#79b5e0');
    sky.addColorStop(0.7, '#bfe0f2');
    sky.addColorStop(1, '#e8f3e9');
  } else {
    sky.addColorStop(0, '#2c3e70');
    sky.addColorStop(1, '#7a86b8');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun and a few lazy clouds.
  ctx.fillStyle = 'rgba(255,236,170,0.95)';
  ctx.beginPath();
  ctx.arc(1180, 92, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[220, 84, 1], [520, 130, 0.7], [860, 70, 0.85], [1080, 170, 0.6]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2);
    ctx.arc(cx + 24 * s, cy + 3 * s, 17 * s, 0, Math.PI * 2);
    ctx.arc(cx - 25 * s, cy + 4 * s, 15 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills and a skyline silhouette.
  ctx.fillStyle = 'rgba(110,160,120,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(240, GROUND_Y - 120, 480, GROUND_Y - 40);
  ctx.quadraticCurveTo(700, GROUND_Y - 130, 940, GROUND_Y - 50);
  ctx.quadraticCurveTo(1120, GROUND_Y - 100, 1280, GROUND_Y - 30);
  ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  // Ground: grass strip over dirt, with a yard line every 50 px (one metre).
  ctx.fillStyle = '#8a6844';
  ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
  ctx.fillStyle = '#69a84f';
  ctx.fillRect(0, GROUND_Y, VIEW.width, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let x = 0; x < VIEW.width; x += 50) ctx.fillRect(x, GROUND_Y + 16, 2, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `10px ${FONT}`;
  ctx.textAlign = 'center';
  for (let m = 0; m <= 25; m += 5) ctx.fillText(`${m} m`, m * 50 + 25, GROUND_Y + 40);
}

// ---- parts ----------------------------------------------------------------------

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function drawWoodBox(ctx, w, h, base, seed, cross) {
  ctx.fillStyle = base;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const rand = seededRand(seed);
  ctx.strokeStyle = 'rgba(90,55,20,0.35)';
  ctx.lineWidth = 1;
  const lines = Math.max(2, Math.floor(h / 9));
  for (let i = 1; i < lines; i += 1) {
    const y = -h / 2 + (h / lines) * i + (rand() - 0.5) * 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 2, y);
    ctx.bezierCurveTo(-w / 4, y + (rand() - 0.5) * 3, w / 4, y - (rand() - 0.5) * 3, w / 2 - 2, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(70,42,14,0.8)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
  if (cross) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
    ctx.lineTo(w / 2 - 3, h / 2 - 3);
    ctx.moveTo(w / 2 - 3, -h / 2 + 3);
    ctx.lineTo(-w / 2 + 3, h / 2 - 3);
    ctx.stroke();
  }
}

function drawStarShape(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.48;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawFace(ctx, x, y, happy = true) {
  ctx.fillStyle = '#3a2a18';
  ctx.beginPath();
  ctx.arc(x - 5, y - 2, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (happy) ctx.arc(x, y + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  else ctx.arc(x, y + 7, 5, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();
}

function drawBody(ctx, body) {
  if (body.kind === 'ground' || body.kind === 'wall') return;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const shape = body.shape;
  if (body.asleep) ctx.globalAlpha = 0.92;
  switch (body.kind) {
    case 'crate':
      drawWoodBox(ctx, shape.vertices[1].x * 2, shape.vertices[2].y * 2, body.color, body.seed, true);
      break;
    case 'plank':
      drawWoodBox(ctx, shape.vertices[1].x * 2, shape.vertices[2].y * 2, body.color, body.seed, false);
      break;
    case 'beam': {
      const w = shape.vertices[1].x * 2;
      const h = shape.vertices[2].y * 2;
      ctx.fillStyle = '#66798c';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#54687c';
      ctx.fillRect(-w / 2, -h / 2, w, 4);
      ctx.fillRect(-w / 2, h / 2 - 4, w, 4);
      ctx.fillStyle = '#39485a';
      const n = Math.max(2, Math.floor(w / 34));
      for (let i = 0; i < n; i += 1) {
        ctx.beginPath();
        ctx.arc(-w / 2 + (w / n) * (i + 0.5), 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'ball': {
      const r = shape.radius;
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.2, 0, 0, r);
      grad.addColorStop(0, '#ff9a86');
      grad.addColorStop(1, body.color);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0.3, 1.5);
      ctx.stroke();
      drawFace(ctx, 0, 0, true);
      break;
    }
    case 'wheel': {
      const r = shape.radius;
      ctx.fillStyle = '#3c3f45';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a15f';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6a38';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6);
        ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
        ctx.stroke();
      }
      ctx.fillStyle = '#5d6d7e';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wedge': {
      ctx.fillStyle = body.color;
      ctx.beginPath();
      const v = shape.vertices;
      ctx.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < v.length; i += 1) ctx.lineTo(v[i].x, v[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,55,48,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'star': {
      drawStarShape(ctx, 26);
      const grad = ctx.createRadialGradient(-6, -8, 4, 0, 0, 28);
      grad.addColorStop(0, '#ffe08a');
      grad.addColorStop(1, '#e79b1e');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#a86e0c';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawFace(ctx, 0, 1, true);
      break;
    }
    case 'tnt': {
      const w = shape.vertices[1].x * 2;
      const h = shape.vertices[2].y * 2;
      ctx.fillStyle = '#c93a2e';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#f4ead8';
      ctx.fillRect(-w / 2, -8, w, 16);
      ctx.fillStyle = '#a02318';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);
      ctx.strokeStyle = '#7e1f14';
      ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
      if (body.boomAt) {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(0, -h / 2 - 4, 4 + Math.sin(performance.now() / 40) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'balloon': {
      const r = shape.radius;
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.15);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, body.color);
      grad.addColorStop(1, body.color);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.88, r * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = body.color;
      ctx.beginPath();
      ctx.moveTo(-4, r * 1.02);
      ctx.lineTo(4, r * 1.02);
      ctx.lineTo(0, r * 1.2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'thruster': {
      ctx.fillStyle = '#d95f33';
      ctx.fillRect(-13, -18, 26, 30);
      ctx.fillStyle = '#8fa3b8';
      ctx.beginPath();
      ctx.moveTo(-11, 12);
      ctx.lineTo(11, 12);
      ctx.lineTo(6, 24);
      ctx.lineTo(-6, 24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(0, -8, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#93350f';
      ctx.lineWidth = 2;
      ctx.strokeRect(-13, -18, 26, 30);
      break;
    }
    case 'wreckingball': {
      const r = shape.radius;
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r);
      grad.addColorStop(0, '#8b98a5');
      grad.addColorStop(1, '#39424c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b3238';
      ctx.beginPath();
      ctx.arc(0, -r - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      ctx.fillStyle = body.color;
      if (shape.type === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, shape.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const v = shape.vertices;
        ctx.beginPath();
        ctx.moveTo(v[0].x, v[0].y);
        for (let i = 1; i < v.length; i += 1) ctx.lineTo(v[i].x, v[i].y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  if (body.frozen) {
    ctx.strokeStyle = 'rgba(140,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-30, -30, 60, 60);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawJoints(ctx, world) {
  for (const joint of world.joints) {
    if (!joint.pa || !joint.pb) continue;
    const { pa, pb } = joint;
    if (joint.kind === 'rope' || joint.kind === 'rod') {
      ctx.strokeStyle = joint.kind === 'rod' ? '#6b5636' : '#8a6f45';
      ctx.lineWidth = joint.kind === 'rod' ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      if (joint.kind === 'rope') {
        const mx = (pa.x + pb.x) / 2;
        const my = (pa.y + pb.y) / 2 + Math.min(26, Math.hypot(pb.x - pa.x, pb.y - pa.y) * 0.12);
        ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      } else {
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();
    } else if (joint.kind === 'spring') {
      ctx.strokeStyle = '#7a4fd0';
      ctx.lineWidth = 2.5;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const coils = 7;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      for (let i = 1; i < coils; i += 1) {
        const t = i / coils;
        const off = (i % 2 === 0 ? -1 : 1) * 7;
        ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
      }
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    } else if (joint.kind === 'pin') {
      ctx.fillStyle = '#39424c';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfd8e0';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (joint.kind === 'weld') {
      ctx.fillStyle = 'rgba(255,180,60,0.9)';
      ctx.fillRect(pa.x - 5, pa.y - 5, 10, 10);
    }
  }
}

// ---- tool icons -------------------------------------------------------------------

function drawToolIcon(ctx, id, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#2e3d4d';
  ctx.fillStyle = '#2e3d4d';
  ctx.lineWidth = 2;
  switch (id) {
    case 'drag':
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
      ctx.moveTo(0, -9); ctx.lineTo(-3.5, -4); ctx.moveTo(0, -9); ctx.lineTo(3.5, -4);
      ctx.moveTo(0, 9); ctx.lineTo(-3.5, 4); ctx.moveTo(0, 9); ctx.lineTo(3.5, 4);
      ctx.stroke();
      break;
    case 'box': ctx.strokeRect(-8, -8, 16, 16); ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke(); break;
    case 'plank': ctx.strokeRect(-11, -4, 22, 8); break;
    case 'ball': ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.stroke(); break;
    case 'wheel':
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 3; i += 1) { const a = (i * Math.PI) / 3; ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 8, -Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.stroke(); }
      break;
    case 'tri': ctx.beginPath(); ctx.moveTo(-9, 7); ctx.lineTo(9, 7); ctx.lineTo(9, -7); ctx.closePath(); ctx.stroke(); break;
    case 'beam': ctx.strokeRect(-11, -5, 22, 10); ctx.beginPath(); ctx.arc(-6, 0, 1.8, 0, 7); ctx.arc(6, 0, 1.8, 0, 7); ctx.fill(); break;
    case 'tnt': ctx.fillStyle = '#c93a2e'; ctx.fillRect(-8, -8, 16, 16); ctx.fillStyle = '#fff'; ctx.font = 'bold 8px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('TNT', 0, 3); break;
    case 'balloon': ctx.beginPath(); ctx.ellipse(0, -3, 7, 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 11); ctx.stroke(); break;
    case 'thruster': ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-3, 7); ctx.lineTo(0, 12); ctx.lineTo(3, 7); ctx.stroke(); break;
    case 'pin': ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill(); break;
    case 'rope': ctx.beginPath(); ctx.moveTo(-10, -6); ctx.quadraticCurveTo(0, 8, 10, -6); ctx.stroke(); break;
    case 'spring': ctx.beginPath(); ctx.moveTo(-11, 0); for (let i = 1; i < 6; i += 1) ctx.lineTo(-11 + i * 4.4, i % 2 ? -5 : 5); ctx.lineTo(11, 0); ctx.stroke(); break;
    case 'glue': ctx.fillRect(-10, -6, 9, 12); ctx.fillRect(1, -6, 9, 12); break;
    case 'fuse': ctx.beginPath(); ctx.moveTo(-7, 8); ctx.lineTo(4, -3); ctx.stroke(); ctx.fillStyle = '#f2a007'; ctx.beginPath(); ctx.arc(7, -6, 3.4, 0, Math.PI * 2); ctx.fill(); break;
    case 'freeze': ctx.beginPath(); for (let i = 0; i < 3; i += 1) { const a = (i * Math.PI) / 3; ctx.moveTo(-Math.cos(a) * 9, -Math.sin(a) * 9); ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); } ctx.stroke(); break;
    case 'erase': ctx.save(); ctx.rotate(-0.5); ctx.strokeRect(-9, -5, 15, 10); ctx.restore(); break;
    default: ctx.strokeRect(-7, -7, 14, 14);
  }
  ctx.restore();
}

// ---- screens ------------------------------------------------------------------------

export function drawGame(ctx, world, state) {
  ctx.save();
  if (world.shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx, world);
  drawJoints(ctx, world);
  for (const body of world.bodies) drawBody(ctx, body);
  drawParticles(ctx, world.particles);
  ctx.restore();
  drawGhost(ctx, state);
  drawUi(ctx, world, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
}

function drawGhost(ctx, state) {
  const g = state.ghost;
  if (!g || state.screen !== SCREEN_PLAY) return;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle ?? 0);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2e6da4';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (g.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, g.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
    ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
  }
  ctx.restore();
  if (state.jointFirst) {
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#8a5a00';
    ctx.beginPath();
    ctx.arc(state.jointFirst.x, state.jointFirst.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (state.mouse) {
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(state.jointFirst.x, state.jointFirst.y);
      ctx.lineTo(state.mouse.x, state.mouse.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
}

function drawUi(ctx, world, state) {
  // Top bar.
  ctx.fillStyle = 'rgba(24,36,50,0.88)';
  ctx.fillRect(0, 0, VIEW.width, 46);
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🔨 SANDBOX FORGE', 14, 24);
  const hud = challengeHud(world);
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(hud ?? `${world.bodies.length - 3} parts in the yard`, 1266, 24);
  for (const b of topBarRects(world, state)) {
    pill(ctx, b.x, b.y, b.w, b.h, state.hover === b.id ? '#3d5a76' : '#2b4258');
    ctx.fillStyle = '#eaf2f8';
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  // Toolbar.
  ctx.fillStyle = 'rgba(24,36,50,0.82)';
  ctx.beginPath();
  ctx.roundRect(4, 54, 142, 502, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('BUILD', 75, 66);
  for (const r of toolbarRects()) {
    const tool = TOOLS.find((t) => `tool:${t.id}` === r.id);
    const selected = state.tool === tool.id;
    pill(ctx, r.x, r.y + 8, r.w, r.h, selected ? '#ffd166' : state.hover === r.id ? '#3d5a76' : '#2b4258');
    drawToolIcon(ctx, tool.id, r.x + r.w / 2, r.y + 26);
    ctx.fillStyle = selected ? '#24313d' : '#dbe7f0';
    ctx.font = `10px ${FONT}`;
    ctx.fillText(tool.label, r.x + r.w / 2, r.y + 50);
  }
  // Right panels: scenes and challenges.
  ctx.fillStyle = 'rgba(24,36,50,0.82)';
  ctx.beginPath();
  ctx.roundRect(1104, 54, 172, 208, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(1104, 278, 172, 140, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('SCENES', 1190, 66);
  ctx.fillText('CHALLENGES', 1190, 292);
  for (const b of panelRects()) {
    const isChallenge = b.id.startsWith('challenge:');
    const active = world.challenge && b.id === `challenge:${world.challenge.type}`;
    pill(ctx, b.x, b.y + 8, b.w, b.h, active ? '#7a4fd0' : state.hover === b.id ? '#3d5a76' : '#2b4258');
    ctx.fillStyle = '#eaf2f8';
    ctx.font = `12.5px ${FONT}`;
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 24);
    void isChallenge;
  }
  // Tool hint at the bottom.
  const tool = TOOLS.find((t) => t.id === state.tool);
  ctx.fillStyle = 'rgba(24,36,50,0.85)';
  ctx.beginPath();
  ctx.roundRect(340, 758, 600, 34, 9);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `13.5px ${FONT}`;
  ctx.fillText(`${tool.label} — ${tool.hint}`, 640, 776);
  // Result banner.
  if (world.banner && world.time < world.banner.until) {
    const text = world.banner.text;
    ctx.font = `bold 30px ${FONT}`;
    const w = ctx.measureText(text).width + 64;
    ctx.fillStyle = 'rgba(20,90,40,0.92)';
    ctx.beginPath();
    ctx.roundRect((VIEW.width - w) / 2, 64, w, 58, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(text, VIEW.width / 2, 94);
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(10,16,24,0.45)';
    ctx.fillRect(0, 46, VIEW.width, VIEW.height - 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, 400);
  }
}

function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, 'rgba(16,26,40,0.55)');
  grad.addColorStop(0.55, 'rgba(16,26,40,0.25)');
  grad.addColorStop(1, 'rgba(16,26,40,0.65)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 84px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18;
  ctx.fillText('SANDBOX FORGE', VIEW.width / 2, 240);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = `22px ${FONT}`;
  ctx.fillText('Build it. Wreck it. Launch it. A physics toybox of crates, rockets and TNT.', VIEW.width / 2, 292);
  // Play button.
  const bx = VIEW.width / 2 - 130;
  const by = 350;
  ctx.fillStyle = state.hover === 'ui:play' ? '#2fbf71' : '#27ae60';
  ctx.beginPath();
  ctx.roundRect(bx, by, 260, 74, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText('▶  PLAY', VIEW.width / 2, by + 40);
  ctx.font = `16.5px ${FONT}`;
  ctx.fillStyle = '#eaf2f8';
  ctx.fillText('17 build tools · pins, ropes, springs & glue · gravity from Moon to Jupiter', VIEW.width / 2, 486);
  ctx.fillText('Try the challenges: knock down all 5 stars, drive the farthest, build 4 m high.', VIEW.width / 2, 516);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Mouse to build and drag · keys 1-9, Q W E R F X Z pick tools · SPACE fires rockets · G changes gravity · C clears · P pauses', VIEW.width / 2, 566);
}
