// Input for Sandbox Forge: pointer and keyboard. The pointer drives the seventeen build
// tools (place, drag-size, two-click joints, grab-and-fling), the canvas UI buttons, and
// the title screen; the keyboard picks tools by their shortcut letters and works the
// play controls. Everything here mutates the world through world.js spawners only.
import { TOOLS, GROUND_Y } from './config.js';
import { pointInBody, wake } from './physics.js';
import { makeMouseJoint } from './constraints.js';
import {
  spawnCrate, spawnPlank, spawnBall, spawnWheel, spawnWedge, spawnBeam, spawnTnt,
  spawnBalloon, spawnThruster, pinAt, ropeBetween, springBetween, weldAt,
  removeBody, lightFuse, loadPreset, loadChallenge, resetWorld,
} from './world.js';
import { allButtons, hitButton } from './render.js';

export function createState() {
  return {
    screen: 'title',
    tool: 'drag',
    mouse: { x: 0, y: 0, down: false },
    dragStart: null,
    ghost: null,
    jointFirst: null,
    grab: null,
    hover: null,
    flipWedge: false,
    ghostAngle: -Math.PI / 2,
    enginesOn: false,
    slowmo: false,
    muted: false,
  };
}

/** The topmost body at a point, dynamic parts preferred over the ground and walls. */
export function pickBody(world, x, y, includeStatic = false) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (body.dead) continue;
    if (!includeStatic && body.isStatic) continue;
    if (pointInBody(body, x, y)) return body;
  }
  return null;
}

function pickAny(world, x, y) {
  return pickBody(world, x, y, true);
}

export function pressButton(id, world, state, audio) {
  if (id === 'ui:play') {
    state.screen = 'play';
    audio.click();
    return;
  }
  if (id.startsWith('tool:')) {
    state.tool = id.slice(5);
    state.jointFirst = null;
    audio.click();
    return;
  }
  if (id.startsWith('scene:')) {
    loadPreset(world, id.slice(6));
    state.screen = 'play';
    audio.click();
    return;
  }
  if (id.startsWith('challenge:')) {
    loadChallenge(world, id.slice(10));
    state.screen = 'play';
    audio.click();
    return;
  }
  switch (id) {
    case 'ui:pause': world.paused = !world.paused; break;
    case 'ui:slow': state.slowmo = !state.slowmo; world.slowmo = state.slowmo; break;
    case 'ui:gravity': world.gravityIndex = (world.gravityIndex + 1) % 3; break;
    case 'ui:flip': world.gravitySign *= -1; break;
    case 'ui:engines': state.enginesOn = !state.enginesOn; world.enginesOn = state.enginesOn; break;
    case 'ui:sound': state.muted = audio.toggleMute(); break;
    case 'ui:clear':
      resetWorld(world);
      state.jointFirst = null;
      break;
    default: break;
  }
  audio.click();
}

function freezeToggle(world, body) {
  if (body.isStatic) return;
  if (body.frozen) {
    body.invMass = body.savedInvMass;
    body.invI = body.savedInvI;
    body.frozen = false;
    wake(body);
  } else {
    body.savedInvMass = body.invMass;
    body.savedInvI = body.invI;
    body.invMass = 0;
    body.invI = 0;
    body.frozen = true;
    body.vx = 0;
    body.vy = 0;
    body.va = 0;
  }
}

function jointTool(world, state, audio, x, y, make) {
  const body = pickAny(world, x, y);
  if (!body) {
    state.jointFirst = null;
    return;
  }
  if (!state.jointFirst) {
    state.jointFirst = { body, x, y };
    audio.click();
    return;
  }
  const first = state.jointFirst;
  state.jointFirst = null;
  if (first.body === body && Math.hypot(first.x - x, first.y - y) < 6) return;
  make(first, { body, x, y });
  audio.place();
}

export function pointerDown(world, state, audio, x, y) {
  state.mouse.down = true;
  state.mouse.x = x;
  state.mouse.y = y;
  audio.unlock();
  if (state.screen === 'title') {
    // The title's Play button is drawn by the title screen, not the button lists.
    if (x >= 640 - 130 && x <= 640 + 130 && y >= 350 && y <= 424) pressButton('ui:play', world, state, audio);
    return;
  }
  const button = hitButton(allButtons(world, state), x, y);
  if (button) {
    pressButton(button.id, world, state, audio);
    return;
  }
  if (y < 50) return;
  const tool = state.tool;
  state.dragStart = { x, y };
  switch (tool) {
    case 'drag': {
      const body = pickBody(world, x, y);
      if (body) {
        const joint = makeMouseJoint(body, x, y, Math.max(3000, body.mass * 2600));
        world.joints.push(joint);
        state.grab = { body, joint };
      }
      break;
    }
    case 'ball': spawnBall(world, x, y); audio.place(); break;
    case 'tnt': spawnTnt(world, x, y); audio.place(); break;
    case 'tri': spawnWedge(world, x, y, state.flipWedge); audio.place(); break;
    case 'wheel': {
      const under = pickBody(world, x, y);
      const wheel = spawnWheel(world, x, y);
      if (under && wheel) pinAt(world, under, wheel, x, y, Infinity);
      audio.place();
      break;
    }
    case 'balloon': {
      const under = pickBody(world, x, y);
      const balloon = spawnBalloon(world, x, Math.max(60, y - 10));
      if (under && balloon) {
        ropeBetween(world, balloon, under, { x: balloon.x, y: balloon.y + 26 }, { x, y });
      }
      audio.place();
      break;
    }
    case 'thruster': {
      const under = pickBody(world, x, y);
      const rocket = spawnThruster(world, x, y, state.ghostAngle);
      if (under && rocket) weldAt(world, under, rocket, x, y, Infinity);
      audio.place();
      break;
    }
    case 'pin':
      jointTool(world, state, audio, x, y, (f, s) => pinAt(world, f.body, s.body, s.x, s.y));
      break;
    case 'rope':
      jointTool(world, state, audio, x, y, (f, s) => ropeBetween(world, f.body, s.body, { x: f.x, y: f.y }, { x: s.x, y: s.y }));
      break;
    case 'spring':
      jointTool(world, state, audio, x, y, (f, s) => springBetween(world, f.body, s.body, { x: f.x, y: f.y }, { x: s.x, y: s.y }));
      break;
    case 'glue':
      jointTool(world, state, audio, x, y, (f, s) => weldAt(world, f.body, s.body, s.x, s.y));
      break;
    case 'fuse': {
      const body = pickBody(world, x, y);
      if (body && body.isTnt) lightFuse(world, body);
      else if (body) {
        body.vx += body.x >= x ? 70 : -70;
        body.vy -= 130;
        wake(body);
        audio.click();
      }
      break;
    }
    case 'freeze': {
      const body = pickBody(world, x, y);
      if (body) freezeToggle(world, body);
      audio.click();
      break;
    }
    case 'erase': eraseAt(world, x, y); break;
    default: break;
  }
  updateGhost(world, state, x, y);
}

function eraseAt(world, x, y) {
  const body = pickBody(world, x, y);
  if (body) {
    removeBody(world, body);
    return;
  }
  for (const joint of world.joints) {
    if (!joint.pa || !joint.pb || joint.kind === 'mouse') continue;
    const mx = (joint.pa.x + joint.pb.x) / 2;
    const my = (joint.pa.y + joint.pb.y) / 2;
    if (Math.hypot(mx - x, my - y) < 16) {
      joint.dead = true;
      return;
    }
  }
}

export function pointerMove(world, state, x, y) {
  state.mouse.x = x;
  state.mouse.y = y;
  const button = hitButton(allButtons(world, state), x, y);
  state.hover = button ? button.id : null;
  if (state.screen === 'title') {
    state.hover = (x >= 640 - 130 && x <= 640 + 130 && y >= 350 && y <= 424) ? 'ui:play' : null;
  }
  if (state.grab) {
    state.grab.joint.target.x = x;
    state.grab.joint.target.y = y;
  }
  if (state.mouse.down && state.tool === 'erase') eraseAt(world, x, y);
  updateGhost(world, state, x, y);
}

export function pointerUp(world, state, audio, x, y) {
  state.mouse.down = false;
  if (state.grab) {
    state.grab.joint.dead = true;
    state.grab = null;
  }
  const start = state.dragStart;
  state.dragStart = null;
  if (!start || state.screen !== 'play') return;
  const dx = x - start.x;
  const dy = y - start.y;
  const dist = Math.hypot(dx, dy);
  if (state.tool === 'box') {
    const size = dist < 8 ? 46 : Math.max(26, Math.min(92, Math.round(Math.max(Math.abs(dx), Math.abs(dy)))));
    spawnCrate(world, start.x + dx / 2, start.y + dy / 2, size);
    audio.place();
  } else if (state.tool === 'plank') {
    if (dist < 10) {
      spawnPlank(world, x, y, 130, 0);
    } else {
      const length = Math.max(40, Math.min(340, dist));
      spawnPlank(world, start.x + dx / 2, start.y + dy / 2, length, Math.atan2(dy, dx));
    }
    audio.place();
  } else if (state.tool === 'beam') {
    if (dist < 10) {
      spawnBeam(world, x, y, 150, 0);
    } else {
      const length = Math.max(30, Math.min(460, dist));
      spawnBeam(world, start.x + dx / 2, start.y + dy / 2, length, Math.atan2(dy, dx));
    }
    audio.place();
  }
  state.ghost = null;
}

function updateGhost(world, state, x, y) {
  if (state.screen !== 'play') {
    state.ghost = null;
    return;
  }
  const start = state.dragStart;
  switch (state.tool) {
    case 'box': {
      const size = start && state.mouse.down
        ? Math.max(26, Math.min(92, Math.max(Math.abs(x - start.x), Math.abs(y - start.y))))
        : 46;
      state.ghost = {
        shape: 'rect', w: size, h: size,
        x: start && state.mouse.down ? start.x + (x - start.x) / 2 : x,
        y: start && state.mouse.down ? start.y + (y - start.y) / 2 : y,
        angle: 0,
      };
      break;
    }
    case 'plank':
    case 'beam': {
      if (start && state.mouse.down) {
        const dx = x - start.x;
        const dy = y - start.y;
        const len = Math.max(30, Math.hypot(dx, dy));
        state.ghost = { shape: 'rect', w: len, h: 18, x: start.x + dx / 2, y: start.y + dy / 2, angle: Math.atan2(dy, dx) };
      } else {
        state.ghost = { shape: 'rect', w: 130, h: 18, x, y, angle: 0 };
      }
      break;
    }
    case 'ball': state.ghost = { shape: 'circle', r: 21, x, y }; break;
    case 'wheel': state.ghost = { shape: 'circle', r: 24, x, y }; break;
    case 'tnt': state.ghost = { shape: 'rect', w: 44, h: 44, x, y, angle: 0 }; break;
    case 'balloon': state.ghost = { shape: 'circle', r: 24, x, y }; break;
    case 'thruster': state.ghost = { shape: 'rect', w: 30, h: 40, x, y, angle: state.ghostAngle }; break;
    case 'tri': state.ghost = { shape: 'rect', w: 68, h: 44, x, y, angle: 0 }; break;
    default: state.ghost = null;
  }
  void world;
}

export function keyDown(world, state, audio, key, code) {
  if (code === 'Space') {
    world.enginesOn = true;
    return true;
  }
  const k = key.toUpperCase();
  if (k === 'P') { world.paused = !world.paused; return true; }
  if (k === 'M') { state.muted = audio.toggleMute(); return true; }
  if (k === 'G') { pressButton('ui:gravity', world, state, audio); return true; }
  if (k === 'C') { pressButton('ui:clear', world, state, audio); return true; }
  if (k === 'T') {
    state.flipWedge = !state.flipWedge;
    state.ghostAngle += Math.PI / 4;
    return true;
  }
  if (k === 'ESCAPE') {
    state.jointFirst = null;
    return true;
  }
  const tool = TOOLS.find((t) => t.key === k);
  if (tool) {
    state.tool = tool.id;
    state.jointFirst = null;
    return true;
  }
  return false;
}

export function keyUp(world, state, code) {
  if (code === 'Space') {
    world.enginesOn = state.enginesOn;
  }
}

export { GROUND_Y };
