// Sandbox Forge entry point: owns the canvas, the fixed-step game loop, the pointer and
// keyboard wiring, and the ?shot= staging the screenshots are taken with. The world steps
// at a fixed 60 Hz (half speed in slow motion, not at all while paused or on the title's
// frozen frame), and every sound the world asks for is drained to the synth each frame.
import { VIEW, STEP } from './config.js';
import { createWorld, stepWorld, loadPreset } from './world.js';
import { createAudio } from './audio.js';
import { createState, pointerDown, pointerMove, pointerUp, keyDown, keyUp } from './input.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shotName = params.get('shot');

const world = createWorld(seed);
const state = createState();
const audio = createAudio();
state.muted = audio.muted;

if (shotName) {
  stageShot(shotName, world, state);
} else {
  // The title screen plays over a calm pyramid scene.
  loadPreset(world, 'pyramid');
  state.screen = 'title';
}

let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  view = {
    scale,
    ox: (canvas.width - VIEW.width * scale) / 2,
    oy: (canvas.height - VIEW.height * scale) / 2,
  };
}
window.addEventListener('resize', resize);
resize();

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  const p = toLogical(event);
  pointerDown(world, state, audio, p.x, p.y);
});
canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  pointerMove(world, state, p.x, p.y);
});
canvas.addEventListener('pointerup', (event) => {
  const p = toLogical(event);
  pointerUp(world, state, audio, p.x, p.y);
});
canvas.addEventListener('pointercancel', (event) => {
  const p = toLogical(event);
  pointerUp(world, state, audio, p.x, p.y);
});
window.addEventListener('keydown', (event) => {
  if (keyDown(world, state, audio, event.key, event.code)) event.preventDefault();
});
window.addEventListener('keyup', (event) => {
  keyUp(world, state, event.code);
});

function drainSounds() {
  for (const s of world.sounds) {
    if (s.name === 'thud') audio.thud(s.strength ?? 4000);
    else if (audio[s.name]) audio[s.name]();
  }
  world.sounds.length = 0;
}

let last = performance.now();
let accumulator = 0;
let frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shotName) {
    // A staged frame: draw the scene the stager left, then announce readiness.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10151d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    drawGame(ctx, world, state);
    frames += 1;
    if (frames === 3) window.__shotReady = true;
    return;
  }
  if (!world.paused) {
    accumulator += dt * (state.slowmo ? 0.35 : 1);
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      stepWorld(world, STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
    drainSounds();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10151d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  drawGame(ctx, world, state);
  if (status) {
    status.textContent = state.screen === 'title'
      ? 'Sandbox Forge title screen. Activate Play to start building.'
      : `${world.bodies.length - 3} parts in the yard. Tool: ${state.tool}.`;
  }
}
requestAnimationFrame(frame);
