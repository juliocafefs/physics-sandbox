// The Sandbox Forge world: every body and joint, the ground and walls, the part spawners
// the toolbar calls, the one-click preset scenes, TNT explosions with chain reactions, and
// the three scored challenges (Demolition, Distance Run, Tower Height). Stepping the world
// applies rocket thrust and balloon lift, runs the physics substeps, snaps overloaded
// joints, and keeps the challenge score honest.
import {
  MATERIALS, GRAVITIES, GROUND_Y, PIXELS_PER_METER, VIEW, BALLOON_COLORS,
  STEP, SUBSTEPS, VELOCITY_ITERATIONS, SLOP, BAUMGARTE, RESTITUTION_VELOCITY,
  SLEEP_SPEED, SLEEP_ANGULAR, SLEEP_TIME, MAX_BODIES,
} from './config.js';
import {
  makeBody, boxShape, circleShape, polygonShape, createSolver, stepPhysics, wake, applyImpulse,
} from './physics.js';
import { makePin, makeDistance, makeWeld } from './constraints.js';
import {
  createParticles, burstDust, burstSplinters, burstExplosion, burstConfetti, burstPop,
  trailFlame, updateParticles,
} from './particles.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SOLVER_CONFIG = {
  iterations: VELOCITY_ITERATIONS,
  slop: SLOP,
  baumgarte: BAUMGARTE,
  restitutionVelocity: RESTITUTION_VELOCITY,
  sleepSpeed: SLEEP_SPEED,
  sleepAngular: SLEEP_ANGULAR,
  sleepTime: SLEEP_TIME,
};

export function createWorld(seed = 1) {
  const world = {
    bodies: [],
    joints: [],
    particles: createParticles(),
    solver: createSolver(SOLVER_CONFIG),
    rand: mulberry32(seed),
    seed,
    gravityIndex: 1,
    gravitySign: 1,
    paused: false,
    slowmo: false,
    enginesOn: false,
    time: 0,
    shake: 0,
    sounds: [],
    booms: [],
    challenge: null,
    banner: null,
    ground: null,
  };
  resetWorld(world);
  return world;
}

export function gravityOf(world) {
  return GRAVITIES[world.gravityIndex].value * world.gravitySign;
}

export function resetWorld(world) {
  world.bodies.length = 0;
  world.joints.length = 0;
  world.particles.list.length = 0;
  world.booms.length = 0;
  world.challenge = null;
  world.banner = null;
  world.shake = 0;
  const ground = makeBody({
    shape: boxShape(2400, 80), x: VIEW.width / 2, y: GROUND_Y + 40,
    density: 1, friction: 0.9, restitution: 0, isStatic: true, kind: 'ground',
  });
  const left = makeBody({
    shape: boxShape(60, 1600), x: -34, y: 300, density: 1, friction: 0.2, restitution: 0.2, isStatic: true, kind: 'wall',
  });
  const right = makeBody({
    shape: boxShape(60, 1600), x: VIEW.width + 34, y: 300, density: 1, friction: 0.2, restitution: 0.2, isStatic: true, kind: 'wall',
  });
  world.ground = ground;
  world.bodies.push(ground, left, right);
}

function addBody(world, body) {
  if (world.bodies.length >= MAX_BODIES) return null;
  body.bornAt = world.time;
  world.bodies.push(body);
  return body;
}

function partOptions(world, material, extra = {}) {
  const m = MATERIALS[material];
  return {
    density: m.density, friction: m.friction, restitution: m.restitution,
    color: m.hue, seed: Math.floor(world.rand() * 1e9), ...extra,
  };
}

export function spawnCrate(world, x, y, size = 46, material = 'crate') {
  return addBody(world, makeBody({
    shape: boxShape(size, size), x, y, kind: 'crate', ...partOptions(world, material),
  }));
}

export function spawnPlank(world, x, y, length, angle = 0, material = 'wood') {
  return addBody(world, makeBody({
    shape: boxShape(length, 18), x, y, angle, kind: 'plank', ...partOptions(world, material),
  }));
}

export function spawnBall(world, x, y, radius = 21) {
  return addBody(world, makeBody({
    shape: circleShape(radius), x, y, kind: 'ball', ...partOptions(world, 'rubber'),
  }));
}

export function spawnWheel(world, x, y, radius = 24) {
  const body = makeBody({
    shape: circleShape(radius), x, y, kind: 'wheel',
    ...partOptions(world, 'wood', { friction: 1.0, restitution: 0.1 }),
  });
  return addBody(world, body);
}

export function spawnWedge(world, x, y, flip = false) {
  const s = flip ? -1 : 1;
  const verts = [
    { x: -34 * s, y: 22 }, { x: 34 * s, y: 22 }, { x: 34 * s, y: -22 },
  ];
  return addBody(world, makeBody({
    shape: polygonShape(verts), x, y, kind: 'wedge', ...partOptions(world, 'stone'),
  }));
}

export function spawnBeam(world, x, y, length, angle = 0) {
  return addBody(world, makeBody({
    shape: boxShape(length, 20), x, y, angle, kind: 'beam', isStatic: true,
    density: 1, friction: 0.6, restitution: 0.05, color: '#5d6d7e', seed: 7,
  }));
}

export function spawnStar(world, x, y) {
  return addBody(world, makeBody({
    shape: boxShape(42, 42), x, y, kind: 'star', isStar: true, ...partOptions(world, 'gold'),
  }));
}

export function spawnTnt(world, x, y) {
  return addBody(world, makeBody({
    shape: boxShape(44, 44), x, y, kind: 'tnt', isTnt: true,
    ...partOptions(world, 'crate', { color: '#c93a2e', density: 1.1 }),
  }));
}

export function spawnBalloon(world, x, y) {
  const color = BALLOON_COLORS[Math.floor(world.rand() * BALLOON_COLORS.length)];
  const body = makeBody({
    shape: circleShape(24), x, y, kind: 'balloon', isBalloon: true,
    density: 0.4, friction: 0.3, restitution: 0.4, gravityScale: -3.1, color,
    seed: Math.floor(world.rand() * 1e9),
  });
  return addBody(world, body);
}

export function spawnThruster(world, x, y, angle = -Math.PI / 2) {
  const body = makeBody({
    shape: boxShape(30, 40), x, y, angle, kind: 'thruster', isThruster: true,
    thrustPower: 7600, ...partOptions(world, 'metal', { color: '#d95f33' }),
  });
  return addBody(world, body);
}

// ---- joints between parts ---------------------------------------------------

export function pinAt(world, a, b, x, y, breakForce = 150000) {
  const joint = makePin(a, b, x, y, breakForce);
  joint.bornAt = world.time;
  world.joints.push(joint);
  return joint;
}

export function ropeBetween(world, a, b, pa, pb, breakForce = 110000) {
  const joint = makeDistance(a, b, 'rope', { pointA: pa, pointB: pb, breakForce });
  joint.bornAt = world.time;
  world.joints.push(joint);
  return joint;
}

export function rodBetween(world, a, b, pa, pb, breakForce = 130000) {
  const joint = makeDistance(a, b, 'rod', { pointA: pa, pointB: pb, breakForce });
  joint.bornAt = world.time;
  world.joints.push(joint);
  return joint;
}

export function springBetween(world, a, b, pa, pb, stiffness = 520, breakForce = 170000) {
  const joint = makeDistance(a, b, 'spring', { pointA: pa, pointB: pb, stiffness, damping: 20, breakForce });
  joint.bornAt = world.time;
  world.joints.push(joint);
  return joint;
}

export function weldAt(world, a, b, x, y, breakForce = 200000) {
  const joint = makeWeld(a, b, x, y, breakForce);
  joint.bornAt = world.time;
  joint.breakAngleForce = 900000;
  world.joints.push(joint);
  return joint;
}

export function jointsOf(world, body) {
  return world.joints.filter((j) => !j.dead && (j.a === body || j.b === body));
}

export function removeBody(world, body) {
  body.dead = true;
  for (const j of world.joints) {
    if (j.a === body || j.b === body) j.dead = true;
  }
}

// ---- explosions ---------------------------------------------------------------

export function explode(world, x, y, radius = 200, power = 660) {
  burstExplosion(world.particles, x, y, world.rand);
  world.shake = Math.min(16, world.shake + 11);
  world.sounds.push({ name: 'boom' });
  for (const body of world.bodies) {
    if (body.isStatic || body.dead) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + 40) continue;
    const fall = Math.max(0, 1 - d / (radius + 40));
    const kick = power * fall * fall + power * 0.25 * fall;
    const nx = d > 1 ? dx / d : 0;
    const ny = d > 1 ? dy / d : -1;
    applyImpulse(body, nx * kick * body.mass, ny * kick * body.mass, body.x + (world.rand() - 0.5) * 24, body.y + (world.rand() - 0.5) * 24);
    wake(body);
    if (body.isTnt && !body.boomAt) body.boomAt = world.time + 0.08 + world.rand() * 0.1;
    if (body.isBalloon && d < radius) popBalloon(world, body);
  }
  for (const joint of world.joints) {
    if (joint.dead || !joint.pa) continue;
    const mx = (joint.pa.x + joint.pb.x) / 2;
    const my = (joint.pa.y + joint.pb.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.9) joint.dead = true;
  }
}

export function popBalloon(world, body) {
  if (body.dead) return;
  burstPop(world.particles, body.x, body.y, body.color, world.rand);
  world.sounds.push({ name: 'pop' });
  removeBody(world, body);
}

export function lightFuse(world, body) {
  if (!body.isTnt || body.boomAt) return;
  body.boomAt = world.time + 0.7;
  world.sounds.push({ name: 'fuse' });
}

// ---- stepping -----------------------------------------------------------------

export function stepWorld(world, dt) {
  world.time += dt;
  const subDt = dt / SUBSTEPS;
  const events = [];
  for (let s = 0; s < SUBSTEPS; s += 1) {
    // Rockets push along their nose; balloons drag against the air.
    if (world.enginesOn) {
      for (const body of world.bodies) {
        if (!body.isThruster || body.dead) continue;
        const nx = Math.cos(body.angle - Math.PI / 2);
        const ny = Math.sin(body.angle - Math.PI / 2);
        body.vx += nx * body.thrustPower * subDt;
        body.vy += ny * body.thrustPower * subDt;
        wake(body);
        if (world.rand() < 0.75) {
          trailFlame(world.particles, body.x - nx * 26, body.y - ny * 26, -nx * 120, -ny * 120, world.rand);
        }
      }
    }
    for (const body of world.bodies) {
      if (body.isBalloon && !body.dead) {
        // Strong air drag gives balloons a gentle terminal rise instead of a rocket escape,
        // and the lift itself fades with altitude — thin air up high — so a balloon and
        // whatever it carries find a hovering level instead of leaving the yard forever.
        const liftBand = Math.max(0, Math.min(1, (body.y - 40) / 520));
        body.gravityScale = -(1 + 2.1 * liftBand);
        body.vx *= 1 - 2.2 * subDt;
        body.vy *= 1 - 11 * subDt;
        body.va *= 1 - 2.2 * subDt;
      }
    }
    stepPhysics(world.solver, world.bodies.filter((b) => !b.dead), world.joints.filter((j) => !j.dead), subDt, gravityOf(world), events);
  }
  // Joint breakage under load. A newborn joint gets a short grace period so the spawn
  // transient (parts settling the first frames) cannot snap a fresh build.
  for (const joint of world.joints) {
    if (joint.dead) continue;
    if (world.time - (joint.bornAt ?? 0) < 0.35) continue;
    if (joint.stepImpulse > joint.breakForce) {
      joint.dead = true;
      if (joint.pa) {
        burstSplinters(world.particles, (joint.pa.x + joint.pb.x) / 2, (joint.pa.y + joint.pb.y) / 2, '#a9805a', world.rand);
      }
      world.sounds.push({ name: 'snap' });
    }
  }
  world.joints = world.joints.filter((j) => !j.dead);
  // Impacts make dust and noise; hard hits on TNT set it off, and the very hardest
  // ones kick the camera a little so a crash lands with weight.
  for (const ev of events) {
    if (ev.strength > 60000) burstDust(world.particles, ev.x, ev.y, ev.strength, world.rand);
    if (ev.strength > 45000) world.sounds.push({ name: 'thud', strength: ev.strength });
    if (ev.strength > 2500000) world.shake = Math.min(10, world.shake + 2.5);
    if (ev.strength > 650000) {
      for (const body of world.bodies) {
        if (body.isTnt && !body.dead && !body.boomAt && Math.abs(body.x - ev.x) < 34 && Math.abs(body.y - ev.y) < 34) {
          body.boomAt = world.time + 0.05;
        }
      }
    }
  }
  // Lit TNT goes off.
  for (const body of [...world.bodies]) {
    if (body.isTnt && body.boomAt && world.time >= body.boomAt && !body.dead) {
      removeBody(world, body);
      explode(world, body.x, body.y);
    }
  }
  world.bodies = world.bodies.filter((b) => !b.dead);
  world.shake *= Math.pow(0.0015, dt);
  if (world.shake < 0.05) world.shake = 0;
  updateParticles(world.particles, dt, gravityOf(world));
  updateChallenge(world, dt);
}

// ---- preset scenes --------------------------------------------------------------

export function loadPreset(world, name) {
  resetWorld(world);
  if (name === 'tower') buildTowerScene(world);
  else if (name === 'car') buildCarScene(world);
  else if (name === 'catapult') buildCatapultScene(world);
  else if (name === 'bridge') buildBridgeScene(world);
  else if (name === 'pyramid') buildPyramidScene(world);
}

function buildTowerScene(world) {
  // A crate tower on the right, a crane with a wrecking ball on the left.
  spawnBeam(world, 250, 128, 430, 0);
  const ball = addBody(world, makeBody({
    shape: circleShape(30), x: 120, y: 300, kind: 'wreckingball',
    density: 6.5, friction: 0.5, restitution: 0.1, color: '#4c565f', seed: 42,
  }));
  const craneTop = spawnBeam(world, 250, 120, 30, 0);
  rodBetween(world, craneTop, ball, { x: 250, y: 128 }, { x: ball.x, y: ball.y }, Infinity);
  let y = GROUND_Y - 23;
  const xs = [1000, 1062];
  for (let level = 0; level < 5; level += 1) {
    for (const x of xs) spawnCrate(world, x, y, 46);
    if (level < 4) spawnPlank(world, 1031, y - 32, 150, 0);
    y -= 64;
  }
  spawnBall(world, 880, GROUND_Y - 21, 21);
}

function buildCarScene(world) {
  // A launch ramp rising to the right, and a little rocket car at its foot: fire the
  // engines and it races up the ramp and launches off the top.
  spawnBeam(world, 210, 560, 460, -0.42);
  spawnBeam(world, 420, 606, 260, Math.PI / 2);
  const chassis = spawnPlank(world, 190, 505, 130, -0.42, 'wood');
  const w1 = spawnWheel(world, 168, 545);
  const w2 = spawnWheel(world, 240, 512);
  pinAt(world, chassis, w1, w1.x, w1.y, Infinity);
  pinAt(world, chassis, w2, w2.x, w2.y, Infinity);
  spawnCrate(world, 178, 472, 38);
  // The rocket's nose (its thrust direction) points up-ramp, so thrust drives the car
  // forwards and up: thrust vector (cos(-0.42), sin(-0.42)). It sits low at the rear so
  // its thrust line passes through the car's centre of mass — a high mount would pitch
  // the car nose-down in flight.
  const rocket = spawnThruster(world, 122, 549, Math.PI / 2 - 0.42);
  weldAt(world, chassis, rocket, rocket.x, rocket.y, Infinity);
}

function buildCatapultScene(world) {
  const post = spawnBeam(world, 640, GROUND_Y - 55, 110, Math.PI / 2);
  spawnCrate(world, 560, GROUND_Y - 23, 46);
  spawnCrate(world, 720, GROUND_Y - 23, 46);
  const arm = spawnPlank(world, 640, GROUND_Y - 118, 300, -0.32);
  pinAt(world, arm, post, 640, GROUND_Y - 110, Infinity);
  const stone = spawnBall(world, 512, GROUND_Y - 168, 19);
  stone.color = '#8d8578';
  const anchor = spawnBeam(world, 806, GROUND_Y - 8, 30, 0);
  springBetween(world, arm, anchor, { x: 776, y: GROUND_Y - 152 }, { x: 806, y: GROUND_Y - 8 }, 900, Infinity);
  spawnStar(world, 1050, GROUND_Y - 21);
  spawnCrate(world, 1110, GROUND_Y - 23, 46);
  spawnCrate(world, 1110, GROUND_Y - 69, 46);
}

function buildBridgeScene(world) {
  const capL = spawnBeam(world, 240, GROUND_Y - 90, 26, 0);
  const capR = spawnBeam(world, 1040, GROUND_Y - 90, 26, 0);
  spawnBeam(world, 240, GROUND_Y - 45, 120, Math.PI / 2);
  spawnBeam(world, 1040, GROUND_Y - 45, 120, Math.PI / 2);
  // The deck rests exactly on the bank caps (cap top is GROUND_Y - 100). Its segments are
  // WELDED, not pinned: a pin chain cut to exactly the span's length is an unsatisfiable
  // constraint (zero slack), while a rigid deck is a happy equilibrium — and the welds
  // still snap under a crash or an explosion, so the bridge can be demolished.
  const deckY = GROUND_Y - 109;
  let prev = null;
  for (let i = 0; i < 6; i += 1) {
    const x = 320 + i * 128;
    const seg = spawnPlank(world, x, deckY, 126, 0);
    if (prev) weldAt(world, prev, seg, x - 64, deckY, 260000);
    if (i === 0) weldAt(world, capL, seg, 253, deckY, 260000);
    if (i === 5) weldAt(world, capR, seg, 1027, deckY, 260000);
    prev = seg;
  }
  spawnCrate(world, 640, deckY - 31, 44);
  spawnCrate(world, 700, deckY - 31, 44);
}

function buildPyramidScene(world) {
  const base = 5;
  for (let row = 0; row < base; row += 1) {
    const n = base - row;
    const y = GROUND_Y - 23 - row * 47;
    for (let i = 0; i < n; i += 1) {
      spawnCrate(world, 640 + (i - (n - 1) / 2) * 48, y, 46);
    }
  }
  spawnBall(world, 640, GROUND_Y - 23 - base * 47 - 30, 20);
  const balloon = spawnBalloon(world, 300, 300);
  ropeBetween(world, balloon, spawnCrate(world, 300, GROUND_Y - 23, 40), { x: 300, y: 324 }, { x: 300, y: GROUND_Y - 40 }, Infinity);
}

// ---- challenges -----------------------------------------------------------------

export function loadChallenge(world, type) {
  resetWorld(world);
  if (type === 'demolition') {
    // Five gold stars to knock down. Three perch on narrow caps right in the wrecking
    // ball's swing; two share a ledge with a TNT barrel between them — the crane cannot
    // reach those, so the player finishes the job with the toolbox (a lit fuse will do).
    const stars = [];
    for (const px of [490, 580, 670]) {
      // The perch puts the star right at the bottom of the ball's swing, where the ball
      // moves horizontally and hits it square. The cap is narrower than the star and the
      // gaps between caps are wider, so a shoved star topples off instead of surfing
      // along a near-continuous shelf of caps.
      spawnBeam(world, px, 602, 268, Math.PI / 2);
      spawnBeam(world, px, 458, 30, 0);
      const star = spawnStar(world, px, 427);
      star.homeY = 427;
      stars.push(star);
    }
    spawnBeam(world, 880, 470, 260, 0);
    spawnBeam(world, 790, 603, 266, Math.PI / 2);
    spawnBeam(world, 970, 603, 266, Math.PI / 2);
    for (const sx of [835, 925]) {
      const star = spawnStar(world, sx, 439);
      star.homeY = 439;
      stars.push(star);
    }
    spawnTnt(world, 880, 438);
    spawnBeam(world, 560, 102, 460, 0);
    const ball = addBody(world, makeBody({
      shape: circleShape(30), x: 330, y: 320, kind: 'wreckingball',
      density: 6.5, friction: 0.5, restitution: 0.1, color: '#4c565f', seed: 42,
    }));
    const craneTop = spawnBeam(world, 560, 94, 30, 0);
    rodBetween(world, craneTop, ball, { x: 560, y: 110 }, { x: ball.x, y: ball.y }, Infinity);
    world.challenge = { type, stars, down: new Set(), done: false, total: stars.length };
  } else if (type === 'distance') {
    buildCarScene(world);
    const chassis = world.bodies.find((b) => b.kind === 'plank');
    world.challenge = {
      type, carBody: chassis, startX: chassis.x, best: 0, current: 0,
      stillTime: 0, moved: false, done: false,
    };
  } else if (type === 'height') {
    for (let i = 0; i < 4; i += 1) spawnCrate(world, 300 + i * 52, GROUND_Y - 23, 46);
    for (let i = 0; i < 3; i += 1) spawnPlank(world, 340 + i * 130, GROUND_Y - 60, 120, 0);
    spawnBeam(world, 1080, GROUND_Y - 200, 24, 0);
    world.challenge = { type, best: 0, current: 0, done: false, target: 4 };
  }
}

function setBanner(world, text, seconds = 3.4) {
  world.banner = { text, until: world.time + seconds };
}

function completeChallenge(world, text) {
  if (world.challenge) world.challenge.done = true;
  setBanner(world, text, 6);
  burstConfetti(world.particles, VIEW.width / 2, 150, world.rand);
  world.sounds.push({ name: 'fanfare' });
}

function updateChallenge(world, dt) {
  const ch = world.challenge;
  if (!ch) return;
  if (ch.type === 'demolition') {
    for (const star of ch.stars) {
      if (star.dead) { ch.down.add(star.id); continue; }
      const fell = star.y > star.homeY + 110;
      const grounded = star.y > GROUND_Y - 30;
      if (fell || grounded) ch.down.add(star.id);
    }
    ch.count = ch.down.size;
    if (!ch.done && ch.count >= ch.total) {
      completeChallenge(world, `DEMOLITION COMPLETE! ${ch.total}/${ch.total} STARS DOWN`);
    }
  } else if (ch.type === 'distance') {
    const car = ch.carBody;
    if (car && !car.dead) {
      ch.current = Math.max(0, (car.x - ch.startX) / PIXELS_PER_METER);
      ch.best = Math.max(ch.best, ch.current);
      if (ch.current > 0.6) ch.moved = true;
      const speed = Math.hypot(car.vx, car.vy);
      if (ch.moved && speed < 9) ch.stillTime += dt;
      else ch.stillTime = 0;
      if (!ch.done && ch.moved && ch.stillTime > 1.1) {
        completeChallenge(world, `DISTANCE RESULT: ${ch.best.toFixed(1)} m`);
      }
    }
  } else if (ch.type === 'height') {
    let top = 0;
    for (const body of world.bodies) {
      if (body.isStatic || body.dead) continue;
      const height = (GROUND_Y - (body.y - 20)) / PIXELS_PER_METER;
      if (height > top) top = height;
    }
    ch.current = top;
    ch.best = Math.max(ch.best, top);
    if (!ch.done && ch.best >= ch.target) {
      completeChallenge(world, `TOWER MASTER! ${ch.best.toFixed(1)} m HIGH`);
    }
  }
}

export function challengeHud(world) {
  const ch = world.challenge;
  if (!ch) return null;
  if (ch.type === 'demolition') return `DEMOLITION — STARS DOWN: ${ch.count ?? 0}/${ch.total}`;
  if (ch.type === 'distance') return `DISTANCE RUN — ${ch.current.toFixed(1)} m (BEST ${ch.best.toFixed(1)} m)`;
  return `TOWER HEIGHT — ${ch.current.toFixed(1)} m (BEST ${ch.best.toFixed(1)} m, GOAL ${ch.target} m)`;
}

export { STEP };
