// Staged scenes behind ?shot=motion|collapse|build|result. Each builds a real scene with
// the game's own spawners and steps the real physics forward a fixed number of steps —
// sometimes with a scripted shove, swing or fuse — so the frame is a moment the game itself
// produced, the same on every run with the same seed.
import { STEP, GROUND_Y } from './config.js';
import { makeBody, circleShape } from './physics.js';
import {
  loadPreset, loadChallenge, spawnCrate, spawnPlank, spawnBall, spawnBeam, spawnBalloon,
  spawnStar, ropeBetween, rodBetween, pinAt, spawnWheel, spawnTnt, lightFuse, stepWorld, resetWorld,
} from './world.js';

function run(world, seconds, script) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (script) script(i);
    stepWorld(world, STEP);
  }
}

/** A yard full of moving builds: rocket car mid-flight, a swinging wrecking ball, balloons. */
function stageMotion(world, state) {
  loadPreset(world, 'car');
  // A pyramid with a ball on top, far right of the ramp.
  for (let row = 0; row < 3; row += 1) {
    const n = 3 - row;
    for (let i = 0; i < n; i += 1) {
      spawnCrate(world, 1100 + (i - (n - 1) / 2) * 48, GROUND_Y - 23 - row * 47, 46);
    }
  }
  spawnBall(world, 1100, GROUND_Y - 190, 20);
  // A pendulum wrecking ball over the middle of the yard.
  const pivot = spawnBeam(world, 620, 84, 30, 0);
  const wreck = makeBody({
    shape: circleShape(27), x: 500, y: 210, kind: 'wreckingball',
    density: 6.5, friction: 0.5, restitution: 0.1, color: '#4c565f', seed: 42,
  });
  world.bodies.push(wreck);
  rodBetween(world, pivot, wreck, { x: 620, y: 92 }, { x: wreck.x, y: wreck.y }, Infinity);
  // Balloons lifting a crate.
  const crate = spawnCrate(world, 800, GROUND_Y - 23, 40);
  const b1 = spawnBalloon(world, 782, GROUND_Y - 120);
  const b2 = spawnBalloon(world, 820, GROUND_Y - 128);
  ropeBetween(world, b1, crate, { x: b1.x, y: b1.y + 26 }, { x: 788, y: GROUND_Y - 40 }, Infinity);
  ropeBetween(world, b2, crate, { x: b2.x, y: b2.y + 26 }, { x: 812, y: GROUND_Y - 40 }, Infinity);
  state.tool = 'drag';
  // Caught at 1.15 s: the rocket is burning and the car has just launched off the ramp.
  run(world, 1.15, (i) => {
    world.enginesOn = i > 18;
  });
  world.enginesOn = false;
}

/** A wrecking ball just smashed the tower: crates tumbling, dust up, TNT catching. */
function stageCollapse(world, state) {
  loadPreset(world, 'tower');
  // Cut the hanging ball loose and hurl it at the tower's middle; a TNT at the foot
  // goes off a moment later, and the frame catches the tower mid-tumble.
  world.joints.length = 0;
  const ball = world.bodies.find((b) => b.kind === 'wreckingball');
  ball.x = 770;
  ball.y = 360;
  ball.vx = 430;
  ball.vy = -10;
  const tnt = spawnTnt(world, 952, GROUND_Y - 22);
  state.tool = 'drag';
  run(world, 1.45, (i) => {
    if (i === 2) lightFuse(world, tnt);
  });
}

/** A half-built house with a car inside, the player mid-placement of a roof plank. */
function stageBuild(world, state) {
  resetWorld(world);
  // Pillars whose tops meet the roof plank exactly, crates flanking the car, and a star
  // on the roof — every part spawned at exact-touch height so the house stands calmly.
  spawnBeam(world, 420, GROUND_Y - 70, 150, Math.PI / 2);
  spawnBeam(world, 700, GROUND_Y - 70, 150, Math.PI / 2);
  spawnPlank(world, 560, GROUND_Y - 154, 340, 0);
  spawnStar(world, 560, GROUND_Y - 184);
  spawnCrate(world, 460, GROUND_Y - 23, 46);
  spawnCrate(world, 660, GROUND_Y - 23, 46);
  // The car that lives in the house, wheels resting on the ground and the chassis
  // floating a hair above the wheel tops so no spawn overlap can pop it into a tilt.
  const chassis = spawnPlank(world, 560, GROUND_Y - 38, 120, 0);
  const w1 = spawnWheel(world, 522, GROUND_Y - 24);
  const w2 = spawnWheel(world, 598, GROUND_Y - 24);
  pinAt(world, chassis, w1, w1.x, w1.y, Infinity);
  pinAt(world, chassis, w2, w2.x, w2.y, Infinity);
  const balloon = spawnBalloon(world, 880, 300);
  const crate = spawnCrate(world, 880, GROUND_Y - 23, 40);
  ropeBetween(world, balloon, crate, { x: 880, y: 326 }, { x: 880, y: GROUND_Y - 40 }, Infinity);
  state.tool = 'plank';
  run(world, 0.7);
  // The player is stretching the next roof plank right now.
  state.dragStart = { x: 742, y: GROUND_Y - 190 };
  state.mouse = { x: 905, y: GROUND_Y - 235, down: true };
  state.ghost = {
    shape: 'rect', w: 172, h: 18,
    x: (742 + 905) / 2, y: (GROUND_Y - 190 + GROUND_Y - 235) / 2,
    angle: Math.atan2(-45, 163),
  };
}

/** Demolition, the moment after: every star is down and the banner is up. */
function stageResult(world, state) {
  loadChallenge(world, 'demolition');
  const stars = world.challenge.stars;
  const spots = [
    { x: 760, y: GROUND_Y - 21, a: 0.4 }, { x: 845, y: GROUND_Y - 21, a: -0.9 },
    { x: 930, y: GROUND_Y - 21, a: 1.8 }, { x: 1010, y: GROUND_Y - 21, a: 0.1 },
    { x: 660, y: GROUND_Y - 21, a: 2.6 },
  ];
  stars.forEach((star, i) => {
    star.x = spots[i].x;
    star.y = spots[i].y;
    star.angle = spots[i].a;
  });
  const ball = world.bodies.find((b) => b.kind === 'wreckingball');
  ball.x = 330;
  ball.y = 330;
  ball.vx = 140;
  state.tool = 'drag';
  run(world, 1.15);
}

const STAGERS = {
  motion: stageMotion,
  collapse: stageCollapse,
  build: stageBuild,
  result: stageResult,
};

/** Set the world and UI state to the named shot scene (unknown names stage motion). */
export function stageShot(name, world, state) {
  const stage = STAGERS[name] ?? stageMotion;
  stage(world, state);
  state.screen = 'play';
}
