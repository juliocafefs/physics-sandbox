// Constraints for Sandbox Forge: the joints that turn loose parts into machines. Pins
// (revolute joints), distance joints in rod, rope and spring flavours, rigid welds for glue,
// and the mouse spring the Grab tool drags parts with. Every joint tracks the impulse it
// carried this step, so the world can snap it when the load passes its break force.
import { localToWorld, pointVelocity, wake } from './physics.js';

function baseJoint(a, b, breakForce) {
  return {
    a,
    b,
    breakForce: breakForce ?? Infinity,
    stepImpulse: 0,
    dead: false,
    kind: 'joint',
    prepare() {},
    solveVelocity() {},
  };
}

function effectiveInv(body, sleeping) {
  return body.invMass === 0 || sleeping ? 0 : body.invMass;
}

/** A pin: two anchor points, one on each body, must stay on top of each other. */
export function makePin(a, b, worldX, worldY, breakForce) {
  const joint = baseJoint(a, b, breakForce);
  joint.kind = 'pin';
  const la = { x: worldX - a.x, y: worldY - a.y };
  // Anchors are stored unrotated at birth (both bodies are axis-aligned when pinned by the
  // tools), then tracked through each body's own rotation from there.
  joint.localA = rotate(la, -a.angle);
  const lb = { x: worldX - b.x, y: worldY - b.y };
  joint.localB = rotate(lb, -b.angle);
  joint.lambdaX = 0;
  joint.lambdaY = 0;
  joint.prepare = (dt) => {
    joint.stepImpulse = 0;
    joint.lambdaX = 0;
    joint.lambdaY = 0;
    const pa = localToWorld(a, joint.localA.x, joint.localA.y);
    const pb = localToWorld(b, joint.localB.x, joint.localB.y);
    joint.pa = pa;
    joint.pb = pb;
    joint.rax = pa.x - a.x;
    joint.ray = pa.y - a.y;
    joint.rbx = pb.x - b.x;
    joint.rby = pb.y - b.y;
    const aM = effectiveInv(a, a.asleep);
    const bM = effectiveInv(b, b.asleep);
    const aI = a.asleep ? 0 : a.invI;
    const bI = b.asleep ? 0 : b.invI;
    joint.aM = aM; joint.bM = bM; joint.aI = aI; joint.bI = bI;
    const kxx = aM + bM + aI * joint.ray * joint.ray + bI * joint.rby * joint.rby;
    const kxy = -aI * joint.rax * joint.ray - bI * joint.rbx * joint.rby;
    const kyy = aM + bM + aI * joint.rax * joint.rax + bI * joint.rbx * joint.rbx;
    const det = kxx * kyy - kxy * kxy;
    joint.invK = det > 1e-12 ? { xx: kyy / det, xy: -kxy / det, yy: kxx / det } : { xx: 0, xy: 0, yy: 0 };
    const biasScale = 0.25 / dt;
    joint.biasX = -(pb.x - pa.x) * biasScale;
    joint.biasY = -(pb.y - pa.y) * biasScale;
  };
  joint.solveVelocity = () => {
    if (joint.aM === 0 && joint.bM === 0) return;
    const pvA = pointVelocity(a, joint.pa.x, joint.pa.y);
    const pvB = pointVelocity(b, joint.pb.x, joint.pb.y);
    const rvx = pvB.x - pvA.x - joint.biasX;
    const rvy = pvB.y - pvA.y - joint.biasY;
    let lx = -(joint.invK.xx * rvx + joint.invK.xy * rvy);
    let ly = -(joint.invK.xy * rvx + joint.invK.yy * rvy);
    joint.lambdaX += lx;
    joint.lambdaY += ly;
    joint.stepImpulse = Math.max(joint.stepImpulse, Math.hypot(joint.lambdaX, joint.lambdaY));
    applyToPair(joint, lx, ly);
  };
  return joint;
}

function applyToPair(joint, ix, iy) {
  const { a, b } = joint;
  if (joint.aM > 0) {
    a.vx -= ix * a.invMass;
    a.vy -= iy * a.invMass;
    a.va -= a.invI * (joint.rax * iy - joint.ray * ix);
    wake(a);
  }
  if (joint.bM > 0) {
    b.vx += ix * b.invMass;
    b.vy += iy * b.invMass;
    b.va += b.invI * (joint.rbx * iy - joint.rby * ix);
    wake(b);
  }
}

function rotate(p, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/**
 * A distance joint between two anchor points. mode 'rod' holds the distance both ways,
 * 'rope' only stops the anchors drifting further apart, 'spring' pulls and pushes with a
 * stiffness force instead of a hard constraint.
 */
export function makeDistance(a, b, mode, options = {}) {
  const joint = baseJoint(a, b, options.breakForce);
  joint.kind = mode === 'spring' ? 'spring' : mode;
  const pa0 = options.pointA ?? { x: a.x, y: a.y };
  const pb0 = options.pointB ?? { x: b.x, y: b.y };
  joint.localA = rotate({ x: pa0.x - a.x, y: pa0.y - a.y }, -a.angle);
  joint.localB = rotate({ x: pb0.x - b.x, y: pb0.y - b.y }, -b.angle);
  joint.rest = options.rest ?? Math.hypot(pb0.x - pa0.x, pb0.y - pa0.y);
  joint.stiffness = options.stiffness ?? 900;
  joint.damping = options.damping ?? 24;
  joint.lambda = 0;
  joint.prepare = (dt) => {
    joint.stepImpulse = 0;
    joint.lambda = 0;
    joint.pa = localToWorld(a, joint.localA.x, joint.localA.y);
    joint.pb = localToWorld(b, joint.localB.x, joint.localB.y);
    joint.rax = joint.pa.x - a.x;
    joint.ray = joint.pa.y - a.y;
    joint.rbx = joint.pb.x - b.x;
    joint.rby = joint.pb.y - b.y;
    const dx = joint.pb.x - joint.pa.x;
    const dy = joint.pb.y - joint.pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    joint.nx = dx / dist;
    joint.ny = dy / dist;
    joint.dist = dist;
    joint.aM = effectiveInv(a, a.asleep);
    joint.bM = effectiveInv(b, b.asleep);
    joint.aI = a.asleep ? 0 : a.invI;
    joint.bI = b.asleep ? 0 : b.invI;
    const rnA = joint.rax * joint.ny - joint.ray * joint.nx;
    const rnB = joint.rbx * joint.ny - joint.rby * joint.nx;
    const kn = joint.aM + joint.bM + joint.aI * rnA * rnA + joint.bI * rnB * rnB;
    joint.massN = kn > 0 ? 1 / kn : 0;
    joint.bias = -(0.25 / dt) * (dist - joint.rest);
    if (mode === 'spring') {
      // A spring is a force, applied once per step before the velocity solve.
      const pvA = pointVelocity(a, joint.pa.x, joint.pa.y);
      const pvB = pointVelocity(b, joint.pb.x, joint.pb.y);
      const vn = (pvB.x - pvA.x) * joint.nx + (pvB.y - pvA.y) * joint.ny;
      const force = -joint.stiffness * (dist - joint.rest) - joint.damping * vn;
      const fx = joint.nx * force * dt;
      const fy = joint.ny * force * dt;
      if (joint.aM > 0) { a.vx -= fx * a.invMass; a.vy -= fy * a.invMass; a.va -= a.invI * (joint.rax * fy - joint.ray * fx); }
      if (joint.bM > 0) { b.vx += fx * b.invMass; b.vy += fy * b.invMass; b.va += b.invI * (joint.rbx * fy - joint.rby * fx); }
      joint.stepImpulse = Math.abs(force * dt);
    }
  };
  joint.solveVelocity = () => {
    if (mode === 'spring' || joint.massN === 0) return;
    if (mode === 'rope' && joint.dist <= joint.rest) return;
    const pvA = pointVelocity(a, joint.pa.x, joint.pa.y);
    const pvB = pointVelocity(b, joint.pb.x, joint.pb.y);
    const vn = (pvB.x - pvA.x) * joint.nx + (pvB.y - pvA.y) * joint.ny;
    let lambda = (joint.bias - vn) * joint.massN;
    if (mode === 'rope') {
      // With the impulse applied as +lambda*n to b, pulling the anchors together takes a
      // negative lambda — so a rope accumulates only negative impulse and goes slack free.
      const newLambda = Math.min(0, joint.lambda + lambda);
      lambda = newLambda - joint.lambda;
      joint.lambda = newLambda;
    } else {
      joint.lambda += lambda;
    }
    joint.stepImpulse = Math.max(joint.stepImpulse, Math.abs(joint.lambda));
    applyToPair(joint, lambda * joint.nx, lambda * joint.ny);
  };
  return joint;
}

/** A weld: a pin plus a lock on the angle between the two bodies. Glue and rocket mounts. */
export function makeWeld(a, b, worldX, worldY, breakForce) {
  const pin = makePin(a, b, worldX, worldY, breakForce);
  const joint = pin;
  joint.kind = 'weld';
  joint.targetAngle = b.angle - a.angle;
  const basePrepare = pin.prepare;
  joint.prepare = (dt) => {
    basePrepare(dt);
    const aI = a.asleep ? 0 : a.invI;
    const bI = b.asleep ? 0 : b.invI;
    joint.invAngularMass = aI + bI > 0 ? 1 / (aI + bI) : 0;
    let err = (b.angle - a.angle) - joint.targetAngle;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    joint.angleBias = -(0.25 / dt) * err;
    joint.lambdaAngle = 0;
    joint.stepAngular = 0;
  };
  const baseSolve = pin.solveVelocity;
  joint.solveVelocity = () => {
    baseSolve();
    if (joint.invAngularMass === 0) return;
    const lambda = (joint.angleBias - (b.va - a.va)) * joint.invAngularMass;
    if (a.invMass > 0 && !a.asleep) a.va -= lambda * a.invI;
    if (b.invMass > 0 && !b.asleep) b.va += lambda * b.invI;
    // Angular load is tracked separately: its units differ from linear impulse, so the
    // world compares it against the weld's own angular break force, not a fudge factor.
    joint.lambdaAngle = (joint.lambdaAngle ?? 0) + lambda;
    joint.stepAngular = Math.max(joint.stepAngular ?? 0, Math.abs(joint.lambdaAngle));
  };
  return joint;
}

/** The Grab tool's spring hand: a soft point constraint between a body and the pointer. */
export function makeMouseJoint(body, worldX, worldY, maxForce) {
  const joint = baseJoint(body, null, Infinity);
  joint.kind = 'mouse';
  joint.localA = rotate({ x: worldX - body.x, y: worldY - body.y }, -body.angle);
  joint.target = { x: worldX, y: worldY };
  joint.maxForce = maxForce;
  joint.lambdaX = 0;
  joint.lambdaY = 0;
  joint.prepare = (dt) => {
    joint.stepImpulse = 0;
    joint.lambdaX = 0;
    joint.lambdaY = 0;
    const pa = localToWorld(body, joint.localA.x, joint.localA.y);
    joint.pa = pa;
    joint.rax = pa.x - body.x;
    joint.ray = pa.y - body.y;
    const invM = body.invMass;
    const invI = body.invI;
    const kxx = invM + invI * joint.ray * joint.ray;
    const kxy = -invI * joint.rax * joint.ray;
    const kyy = invM + invI * joint.rax * joint.rax;
    const det = kxx * kyy - kxy * kxy;
    joint.invK = det > 1e-12 ? { xx: kyy / det, xy: -kxy / det, yy: kxx / det } : { xx: 0, xy: 0, yy: 0 };
    joint.biasX = (joint.target.x - pa.x) * (8 / dt) * 0.12;
    joint.biasY = (joint.target.y - pa.y) * (8 / dt) * 0.12;
    wake(body);
  };
  joint.solveVelocity = () => {
    if (body.invMass === 0) return;
    const pv = pointVelocity(body, joint.pa.x, joint.pa.y);
    // The hand wants the grabbed point to move at the bias velocity toward the pointer.
    const ex = joint.biasX - pv.x;
    const ey = joint.biasY - pv.y;
    let lx = joint.invK.xx * ex + joint.invK.xy * ey;
    let ly = joint.invK.xy * ex + joint.invK.yy * ey;
    // Clamp the accumulated pull so a fling comes from the hand, not a catapult bug.
    const newX = joint.lambdaX + lx;
    const newY = joint.lambdaY + ly;
    const mag = Math.hypot(newX, newY);
    const cap = joint.maxForce;
    if (mag > cap) {
      lx = (newX / mag) * cap - joint.lambdaX;
      ly = (newY / mag) * cap - joint.lambdaY;
    }
    joint.lambdaX += lx;
    joint.lambdaY += ly;
    body.vx += lx * body.invMass;
    body.vy += ly * body.invMass;
    body.va += body.invI * (joint.rax * ly - joint.ray * lx);
  };
  return joint;
}
