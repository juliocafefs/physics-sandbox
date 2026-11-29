// Particles for Sandbox Forge: dust where parts slam, splinters where joints snap, fire and
// smoke where TNT goes off, confetti when a challenge is beaten. One pooled list, updated
// and drawn by the renderer, spawned through the small helpers here.

export function createParticles() {
  return { list: [] };
}

function spawn(particles, p) {
  if (particles.list.length < 900) particles.list.push(p);
}

export function burstDust(particles, x, y, strength, rand) {
  const n = Math.min(10, 2 + Math.floor(strength / 120000));
  for (let i = 0; i < n; i += 1) {
    const a = rand() * Math.PI * 2;
    const sp = 20 + rand() * 70;
    spawn(particles, {
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 26,
      life: 0, ttl: 0.45 + rand() * 0.5, size: 3 + rand() * 6,
      color: 'rgba(196,178,150,', kind: 'smoke', grow: 14,
    });
  }
}

export function burstSplinters(particles, x, y, color, rand) {
  for (let i = 0; i < 7; i += 1) {
    const a = rand() * Math.PI * 2;
    const sp = 60 + rand() * 190;
    spawn(particles, {
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0, ttl: 0.5 + rand() * 0.4, size: 2 + rand() * 3.5,
      color, kind: 'chip', grow: 0, spin: (rand() - 0.5) * 14, angle: a,
    });
  }
}

export function burstExplosion(particles, x, y, rand) {
  for (let i = 0; i < 42; i += 1) {
    const a = rand() * Math.PI * 2;
    const sp = 60 + rand() * 430;
    spawn(particles, {
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0, ttl: 0.3 + rand() * 0.45, size: 4 + rand() * 9,
      color: ['rgba(255,120,40,', 'rgba(255,190,60,', 'rgba(255,80,30,'][i % 3],
      kind: 'smoke', grow: -6,
    });
  }
  for (let i = 0; i < 20; i += 1) {
    const a = rand() * Math.PI * 2;
    const sp = 200 + rand() * 520;
    spawn(particles, {
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0, ttl: 0.25 + rand() * 0.5, size: 1.5 + rand() * 2,
      color: 'rgba(255,220,130,', kind: 'spark', grow: 0,
    });
  }
  for (let i = 0; i < 12; i += 1) {
    spawn(particles, {
      x: x + (rand() - 0.5) * 50, y: y + (rand() - 0.5) * 30,
      vx: (rand() - 0.5) * 40, vy: -40 - rand() * 70,
      life: 0, ttl: 1 + rand() * 0.9, size: 9 + rand() * 13,
      color: 'rgba(70,64,60,', kind: 'smoke', grow: 18,
    });
  }
}

export function burstConfetti(particles, x, y, rand) {
  const colors = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#ff8c42'];
  for (let i = 0; i < 70; i += 1) {
    spawn(particles, {
      x: x + (rand() - 0.5) * 420, y,
      vx: (rand() - 0.5) * 130, vy: -120 - rand() * 260,
      life: 0, ttl: 1.1 + rand() * 0.9, size: 3 + rand() * 4,
      color: colors[i % colors.length], kind: 'confetti', grow: 0,
      spin: (rand() - 0.5) * 16, angle: rand() * 6,
    });
  }
}

export function burstPop(particles, x, y, color, rand) {
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + rand() * 0.4;
    spawn(particles, {
      x, y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130,
      life: 0, ttl: 0.28, size: 2.5, color, kind: 'chip', grow: 0, spin: 0, angle: a,
    });
  }
}

export function trailFlame(particles, x, y, vx, vy, rand) {
  spawn(particles, {
    x, y, vx: vx + (rand() - 0.5) * 30, vy: vy + (rand() - 0.5) * 30,
    life: 0, ttl: 0.22 + rand() * 0.15, size: 5 + rand() * 6,
    color: ['rgba(255,140,40,', 'rgba(255,200,70,'][Math.floor(rand() * 2)],
    kind: 'smoke', grow: -10,
  });
}

export function updateParticles(particles, dt, gravityY) {
  const list = particles.list;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.ttl) {
      list.splice(i, 1);
      continue;
    }
    if (p.kind === 'smoke') {
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      p.vy -= 12 * dt;
    } else if (p.kind === 'confetti') {
      p.vy += gravityY * 0.35 * dt;
      p.vx *= 1 - 1.1 * dt;
      p.vy *= 1 - 0.7 * dt;
    } else if (p.kind === 'chip') {
      p.vy += gravityY * 0.8 * dt;
    } else if (p.kind === 'spark') {
      p.vy += gravityY * 0.25 * dt;
      p.vx *= 1 - 0.7 * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.angle !== undefined) p.angle += (p.spin ?? 0) * dt;
    p.size = Math.max(0.4, p.size + (p.grow ?? 0) * dt);
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles.list) {
    const t = 1 - p.life / p.ttl;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `${p.color}${(0.34 * t).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `${p.color}${(0.9 * t).toFixed(3)})`;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle ?? 0);
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}
