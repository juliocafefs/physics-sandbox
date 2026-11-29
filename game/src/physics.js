// The Sandbox Forge physics engine, written from scratch for this game: rigid bodies with
// position and angle, convex polygon and circle shapes, a sequential-impulse contact solver
// with warm starting, friction and restitution, and per-body sleeping so tall stacks settle
// instead of jittering forever. No library code: every line is the game's own.

let nextBodyId = 1;

/** A convex polygon shape from counter-clockwise local vertices, centred on the body origin. */
export function polygonShape(vertices) {
  const normals = [];
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey) || 1;
    normals.push({ x: ey / len, y: -ex / len });
  }
  let radius = 0;
  for (const v of vertices) radius = Math.max(radius, Math.hypot(v.x, v.y));
  return { type: 'poly', vertices, normals, radius };
}

export function boxShape(width, height) {
  const hw = width / 2;
  const hh = height / 2;
  return polygonShape([
    { x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh },
  ]);
}

export function circleShape(radius) {
  return { type: 'circle', radius };
}

/** Signed area and centroid of a polygon, for mass properties. */
function polygonAreaCentroid(vertices) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-9) return { area: 0, cx: 0, cy: 0 };
  return { area, cx: cx / (6 * area), cy: cy / (6 * area) };
}

function polygonInertia(vertices, mass) {
  // I = mass * sum(cross * (a.a + a.b + b.b)) / (6 * sum(cross)), the standard result for a
  // uniform polygon about its centroid.
  let num = 0;
  let den = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const cross = a.x * b.y - b.x * a.y;
    num += cross * (a.x * a.x + a.x * b.x + b.x * b.x + a.y * a.y + a.y * b.y + b.y * b.y);
    den += cross;
  }
  if (Math.abs(den) < 1e-9) return mass;
  return Math.abs((mass * num) / (6 * den));
}

/**
 * Create a rigid body. Options: shape, x, y, angle, density, friction, restitution, isStatic,
 * kind (the part name the game uses), plus any part-specific flags (isStar, isTnt, ...).
 */
export function makeBody(options) {
  const shape = options.shape;
  let mass = 0;
  let inertia = 0;
  if (shape.type === 'circle') {
    mass = Math.PI * shape.radius * shape.radius * options.density;
    inertia = 0.5 * mass * shape.radius * shape.radius;
  } else {
    const { area, cx, cy } = polygonAreaCentroid(shape.vertices);
    // Recentring the vertices on the centroid keeps rotation honest for wedges.
    if (Math.abs(cx) > 0.01 || Math.abs(cy) > 0.01) {
      for (const v of shape.vertices) { v.x -= cx; v.y -= cy; }
      shape.normals = polygonShape(shape.vertices).normals;
      options.x += cx;
      options.y += cy;
    }
    mass = Math.abs(area) * options.density;
    inertia = polygonInertia(shape.vertices, mass);
  }
  const isStatic = Boolean(options.isStatic);
  const body = {
    id: nextBodyId,
    shape,
    kind: options.kind ?? 'part',
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    vx: 0,
    vy: 0,
    va: 0,
    mass: isStatic ? Infinity : mass,
    invMass: isStatic ? 0 : 1 / Math.max(mass, 0.001),
    invI: isStatic ? 0 : 1 / Math.max(inertia, 0.001),
    friction: options.friction ?? 0.5,
    restitution: options.restitution ?? 0.1,
    gravityScale: options.gravityScale ?? 1,
    isStatic,
    frozen: false,
    asleep: false,
    sleepTimer: 0,
    seed: options.seed ?? 1,
    color: options.color ?? '#c99a58',
    isStar: Boolean(options.isStar),
    isTnt: Boolean(options.isTnt),
    isBalloon: Boolean(options.isBalloon),
    isThruster: Boolean(options.isThruster),
    thrustPower: options.thrustPower ?? 0,
    lift: options.lift ?? 0,
    dead: false,
    bornAt: options.bornAt ?? 0,
  };
  nextBodyId += 1;
  return body;
}

export function bodyAabb(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  if (body.shape.type === 'circle') {
    const r = body.shape.radius;
    return { minX: body.x - r, minY: body.y - r, maxX: body.x + r, maxY: body.y + r };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of body.shape.vertices) {
    const wx = body.x + v.x * c - v.y * s;
    const wy = body.y + v.x * s + v.y * c;
    if (wx < minX) minX = wx;
    if (wy < minY) minY = wy;
    if (wx > maxX) maxX = wx;
    if (wy > maxY) maxY = wy;
  }
  return { minX, minY, maxX, maxY };
}

export function localToWorld(body, px, py) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + px * c - py * s, y: body.y + px * s + py * c };
}

export function worldToLocal(body, wx, wy) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

export function pointVelocity(body, px, py) {
  return { x: body.vx - body.va * (py - body.y), y: body.vy + body.va * (px - body.x) };
}

export function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  body.va += body.invI * ((px - body.x) * iy - (py - body.y) * ix);
  if (body.asleep && (Math.abs(ix) + Math.abs(iy)) > 0) wake(body);
}

export function wake(body) {
  body.asleep = false;
  body.sleepTimer = 0;
}

export function pointInBody(body, wx, wy) {
  const p = worldToLocal(body, wx, wy);
  if (body.shape.type === 'circle') return Math.hypot(p.x, p.y) <= body.shape.radius;
  const verts = body.shape.vertices;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cross < 0) return false;
  }
  return true;
}

// ---- collision detection -------------------------------------------------

/** Push a contact unless an almost identical point is already listed. */
function addContact(list, nx, ny, pen, px, py) {
  if (pen <= 0) return;
  for (const c of list) {
    const dx = c.px - px;
    const dy = c.py - py;
    if (dx * dx + dy * dy < 9) return;
  }
  if (list.length < 4) list.push({ nx, ny, pen, px, py });
}

function collideCircles(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rSum = a.shape.radius + b.shape.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rSum * rSum) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d;
  const ny = dy / d;
  const pen = rSum - d;
  addContact(out, nx, ny, pen, a.x + nx * (a.shape.radius - pen / 2), a.y + ny * (a.shape.radius - pen / 2));
}

function closestPointOnPolygon(body, wx, wy) {
  const verts = body.shape.vertices;
  let best = null;
  let bestD2 = Infinity;
  for (let i = 0; i < verts.length; i += 1) {
    const a = localToWorld(body, verts[i].x, verts[i].y);
    const b = localToWorld(body, verts[(i + 1) % verts.length].x, verts[(i + 1) % verts.length].y);
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wy - a.y) * aby) / (abx * abx + aby * aby || 1)));
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const d2 = (wx - px) * (wx - px) + (wy - py) * (wy - py);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = { x: px, y: py };
    }
  }
  return best;
}

function collideCirclePolygon(circle, poly, polyIsA, out) {
  // Work out nOut, the unit direction from the polygon toward the circle, then flip it if
  // the pair's a-body is the circle (contact normals always point from a to b).
  const sign = polyIsA ? 1 : -1;
  if (pointInBody(poly, circle.x, circle.y)) {
    // Centre inside: push out through the nearest face, along its outward normal.
    const centreLocal = worldToLocal(poly, circle.x, circle.y);
    let bestDepth = Infinity;
    let bestN = null;
    const verts = poly.shape.vertices;
    for (let i = 0; i < verts.length; i += 1) {
      const n = poly.shape.normals[i];
      const v = verts[i];
      const dist = (centreLocal.x - v.x) * n.x + (centreLocal.y - v.y) * n.y;
      if (-dist < bestDepth) {
        bestDepth = -dist;
        bestN = n;
      }
    }
    const c = Math.cos(poly.angle);
    const s = Math.sin(poly.angle);
    const nx = bestN.x * c - bestN.y * s;
    const ny = bestN.x * s + bestN.y * c;
    addContact(out, nx * sign, ny * sign, bestDepth + circle.shape.radius, circle.x, circle.y);
    return;
  }
  const closest = closestPointOnPolygon(poly, circle.x, circle.y);
  const dx = circle.x - closest.x;
  const dy = circle.y - closest.y;
  const d = Math.hypot(dx, dy);
  if (d >= circle.shape.radius || d === 0) return;
  addContact(out, (dx / d) * sign, (dy / d) * sign, circle.shape.radius - d, closest.x, closest.y);
}

function projectOnto(vertices, body, nx, ny) {
  let min = Infinity;
  let max = -Infinity;
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  for (const v of vertices) {
    const wx = body.x + v.x * c - v.y * s;
    const wy = body.y + v.x * s + v.y * c;
    const p = wx * nx + wy * ny;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function collidePolygons(a, b, out) {
  let bestPen = Infinity;
  let bestNx = 0;
  let bestNy = 0;
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    for (const n of body.shape.normals) {
      const nx = n.x * c - n.y * s;
      const ny = n.x * s + n.y * c;
      const pa = projectOnto(a.shape.vertices, a, nx, ny);
      const pb = projectOnto(b.shape.vertices, b, nx, ny);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return;
      if (overlap < bestPen) {
        bestPen = overlap;
        // Orient the axis from a to b.
        const dot = (b.x - a.x) * nx + (b.y - a.y) * ny;
        bestNx = dot < 0 ? -nx : nx;
        bestNy = dot < 0 ? -ny : ny;
      }
    }
  }
  // Contact points: vertices of each polygon inside the other.
  for (const v of b.shape.vertices) {
    const w = localToWorld(b, v.x, v.y);
    if (pointInBody(a, w.x, w.y)) addContact(out, bestNx, bestNy, bestPen, w.x, w.y);
  }
  for (const v of a.shape.vertices) {
    const w = localToWorld(a, v.x, v.y);
    if (pointInBody(b, w.x, w.y)) addContact(out, bestNx, bestNy, bestPen, w.x, w.y);
  }
  if (out.length === 0) {
    // Deep overlap with no vertex inside (crossing bars): use the midpoint.
    addContact(out, bestNx, bestNy, bestPen, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
}

/** All contacts between two bodies, normals pointing from a to b. */
export function collide(a, b, out) {
  out.length = 0;
  const ta = a.shape.type;
  const tb = b.shape.type;
  if (ta === 'circle' && tb === 'circle') collideCircles(a, b, out);
  else if (ta === 'circle') collideCirclePolygon(a, b, false, out);
  else if (tb === 'circle') collideCirclePolygon(b, a, true, out);
  // (circle, poly, polyIsA): for a=circle the polygon is b; for a=polygon it is a.
  else collidePolygons(a, b, out);
  return out;
}

// ---- the solver ------------------------------------------------------------

export function createSolver(config) {
  return {
    config,
    cache: new Map(),
    contacts: [],
    scratch: [],
  };
}

function pairKey(a, b) {
  return a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
}

/**
 * Advance the world one step: integrate forces, solve joints and contacts, integrate
 * positions, update sleeping. `events` collects {type:'impact', x, y, strength} entries and
 * broken joints are flagged on the joint objects themselves by the constraints module.
 */
export function stepPhysics(solver, bodies, joints, dt, gravityY, events) {
  const cfg = solver.config;
  // Integrate forces.
  for (const body of bodies) {
    if (body.invMass === 0 || body.asleep) continue;
    body.vy += gravityY * body.gravityScale * dt;
    body.vx *= 1 - 0.012 * dt;
    body.vy *= 1 - 0.004 * dt;
    body.va *= 1 - 0.35 * dt;
    // Creep damping: bodies barely moving bleed their drift, so stacks settle into sleep
    // instead of slowly walking themselves apart. Free fall passes 40 px/s in ~0.03 s, so
    // anything genuinely falling or flying is untouched.
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < 40 && speed > 0) {
      const damp = 1 - 1.5 * dt;
      body.vx *= damp;
      body.vy *= damp;
    }
  }
  // Broad + narrow phase. Bodies joined by a joint never collide with each other: an
  // axle wheel overlaps its chassis by design, and a contact there would fight the pin
  // holding it — the classic unsatisfiable pair that pumps a solver full of energy.
  const jointPairs = new Set();
  for (const joint of joints) {
    if (joint.b) jointPairs.add(pairKey(joint.a, joint.b));
  }
  const contacts = solver.contacts;
  contacts.length = 0;
  const boxes = bodies.map((b) => bodyAabb(b));
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.asleep && b.asleep) continue;
      if (jointPairs.has(pairKey(a, b))) continue;
      const ba = boxes[i];
      const bb = boxes[j];
      if (ba.maxX < bb.minX || bb.maxX < ba.minX || ba.maxY < bb.minY || bb.maxY < ba.minY) continue;
      const found = collide(a, b, solver.scratch);
      for (const c of found) {
        contacts.push({
          a, b, nx: c.nx, ny: c.ny, pen: c.pen, px: c.px, py: c.py,
          pn: 0, pt: 0, bias: 0, massN: 0, massT: 0, restitution: 0, friction: 0,
          aSleeping: a.asleep, bSleeping: b.asleep,
        });
      }
    }
  }
  // Wake bodies hit hard by an awake partner, then prestep every contact. Closing speed
  // is vn < 0 on either side of the pair (the normal points from a to b, so an approach
  // always reads negative) — a sleeping body must wake whoever it is in the pair, or it
  // sits in the solver as an immovable wall and swallows the hit.
  for (const c of contacts) {
    const rvx = c.b.vx - c.a.vx;
    const rvy = c.b.vy - c.a.vy;
    const vn = rvx * c.nx + rvy * c.ny;
    if (vn < -70) {
      if (c.a.asleep && !c.b.asleep) wake(c.a);
      if (c.b.asleep && !c.a.asleep) wake(c.b);
    }
    c.aSleeping = c.a.asleep;
    c.bSleeping = c.b.asleep;
  }
  const seenPairs = new Set();
  for (const c of contacts) {
    seenPairs.add(pairKey(c.a, c.b));
    const aInvM = c.aSleeping ? 0 : c.a.invMass;
    const bInvM = c.bSleeping ? 0 : c.b.invMass;
    const aInvI = c.aSleeping ? 0 : c.a.invI;
    const bInvI = c.bSleeping ? 0 : c.b.invI;
    const rax = c.px - c.a.x;
    const ray = c.py - c.a.y;
    const rbx = c.px - c.b.x;
    const rby = c.py - c.b.y;
    c.rax = rax; c.ray = ray; c.rbx = rbx; c.rby = rby;
    const rnA = rax * c.ny - ray * c.nx;
    const rnB = rbx * c.ny - rby * c.nx;
    const kn = aInvM + bInvM + aInvI * rnA * rnA + bInvI * rnB * rnB;
    c.massN = kn > 0 ? 1 / kn : 0;
    const tx = -c.ny;
    const ty = c.nx;
    const rtA = rax * ty - ray * tx;
    const rtB = rbx * ty - rby * tx;
    const kt = aInvM + bInvM + aInvI * rtA * rtA + bInvI * rtB * rtB;
    c.massT = kt > 0 ? 1 / kt : 0;
    c.friction = Math.sqrt(c.a.friction * c.b.friction);
    const e = Math.max(c.a.restitution, c.b.restitution);
    const pvA = pointVelocity(c.a, c.px, c.py);
    const pvB = pointVelocity(c.b, c.px, c.py);
    const vn = (pvB.x - pvA.x) * c.nx + (pvB.y - pvA.y) * c.ny;
    c.restitution = vn < -cfg.restitutionVelocity ? e : 0;
    c.impactV = Math.max(0, -vn);
    // The positional correction is capped: a resting stack lives inside the slop band and
    // gets velocity-only contacts, so the bias can never pump a pile of parts into bouncing.
    const bgTerm = Math.min(80, (cfg.baumgarte * Math.max(0, c.pen - cfg.slop)) / dt);
    c.bias = Math.max(bgTerm, c.restitution > 0 ? -c.restitution * vn : 0);
    // Warm start from last step's impulses for a nearby contact of the same pair.
    const cached = solver.cache.get(pairKey(c.a, c.b));
    if (cached) {
      let bestD = 64;
      for (const old of cached) {
        const d = (old.px - c.px) ** 2 + (old.py - c.py) ** 2;
        if (d < bestD) {
          bestD = d;
          c.pn = old.pn;
          c.pt = old.pt;
        }
      }
    }
    if (c.pn !== 0 || c.pt !== 0) {
      applyContactImpulse(c, c.pn * c.nx + c.pt * -c.ny, c.pn * c.ny + c.pt * c.nx);
    }
  }
  // Forget pairs that no longer touch.
  for (const key of solver.cache.keys()) {
    if (!seenPairs.has(key)) solver.cache.delete(key);
  }
  // Solve joints first so structures hold together, then contacts.
  for (const joint of joints) {
    if (!joint.dead) joint.prepare(dt);
  }
  for (let iter = 0; iter < cfg.iterations; iter += 1) {
    for (const joint of joints) {
      if (!joint.dead) joint.solveVelocity(dt);
    }
    for (const c of contacts) solveContact(c);
  }
  // Remember impulses for warm starting.
  const byPair = new Map();
  for (const c of contacts) {
    const key = pairKey(c.a, c.b);
    if (!byPair.has(key)) byPair.set(key, []);
    byPair.get(key).push({ px: c.px, py: c.py, pn: c.pn, pt: c.pt });
  }
  for (const [key, list] of byPair) solver.cache.set(key, list);
  // Integrate positions and report the strongest impacts.
  for (const body of bodies) {
    if (body.invMass === 0 || body.asleep) continue;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.va * dt;
  }
  for (const c of contacts) {
    // Impact severity is approach speed times effective mass — a resting contact renews a
    // small pn every step without ever having approached fast, so it stays silent.
    const strength = c.impactV > 25 ? c.impactV * c.massN : 0;
    if (strength > 0) events.push({ type: 'impact', x: c.px, y: c.py, strength });
  }
  // Sleeping: calm bodies nod off; anything still moving stays awake.
  for (const body of bodies) {
    if (body.invMass === 0 || body.asleep) continue;
    const speed2 = body.vx * body.vx + body.vy * body.vy;
    if (speed2 < cfg.sleepSpeed * cfg.sleepSpeed && Math.abs(body.va) < cfg.sleepAngular) {
      body.sleepTimer += dt;
      if (body.sleepTimer > cfg.sleepTime) {
        body.asleep = true;
        body.vx = 0;
        body.vy = 0;
        body.va = 0;
      }
    } else {
      body.sleepTimer = 0;
    }
  }
}

function applyContactImpulse(c, ix, iy) {
  // Sleeping bodies act as immovable in their own contacts (they were woken in prestep
  // when the hit was hard enough to matter).
  if (!c.aSleeping && c.a.invMass > 0) {
    c.a.vx -= ix * c.a.invMass;
    c.a.vy -= iy * c.a.invMass;
    c.a.va -= c.a.invI * (c.rax * iy - c.ray * ix);
  }
  if (!c.bSleeping && c.b.invMass > 0) {
    c.b.vx += ix * c.b.invMass;
    c.b.vy += iy * c.b.invMass;
    c.b.va += c.b.invI * (c.rbx * iy - c.rby * ix);
  }
}

function solveContact(c) {
  // Friction first (tangent), then the normal impulse, Box2D-lite style.
  const pvA = pointVelocity(c.a, c.px, c.py);
  const pvB = pointVelocity(c.b, c.px, c.py);
  const tx = -c.ny;
  const ty = c.nx;
  const vt = (pvB.x - pvA.x) * tx + (pvB.y - pvA.y) * ty;
  let lambdaT = -vt * c.massT;
  const maxFriction = c.friction * c.pn;
  const newPt = Math.max(-maxFriction, Math.min(maxFriction, c.pt + lambdaT));
  lambdaT = newPt - c.pt;
  c.pt = newPt;
  applyContactImpulse(c, lambdaT * tx, lambdaT * ty);
  const pvA2 = pointVelocity(c.a, c.px, c.py);
  const pvB2 = pointVelocity(c.b, c.px, c.py);
  const vn = (pvB2.x - pvA2.x) * c.nx + (pvB2.y - pvA2.y) * c.ny;
  let lambda = (c.bias - vn) * c.massN;
  const newPn = Math.max(0, c.pn + lambda);
  lambda = newPn - c.pn;
  c.pn = newPn;
  applyContactImpulse(c, lambda * c.nx, lambda * c.ny);
}
