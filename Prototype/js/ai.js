// BLOODWORLD — Phase F AI helpers (pure module: no THREE/DOM imports, Node-testable).
// Steering avoidance, think intervals (AI LOD), enemy state decisions, hit chance,
// and a spatial grid for building/tree colliders so NPC movement checks stay local.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// How often an NPC should re-plan its decisions, by distance to the player (seconds).
export function aiThinkInterval(dist) {
  if (dist < 30) return 0.2;
  if (dist < 80) return 0.6;
  if (dist < 140) return 1.5;
  return 4.0;
}

// Rotate a direction by an angle (radians) around the Y axis (world XZ plane).
export function rotateDir(dx, dz, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

// Obstacle avoidance via candidate headings: try the desired direction first, then fan out
// left/right until a look-ahead point is free. `isBlocked(x, z)` returns true for walls/water.
export function chooseHeading(x, z, dx, dz, { lookahead = 2.4, isBlocked } = {}) {
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len, nz = dz / len;
  if (typeof isBlocked !== 'function') return { x: nx, z: nz };
  const angles = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0];
  for (const a of angles) {
    const d = a === 0 ? { x: nx, z: nz } : rotateDir(nx, nz, a);
    const p1x = x + d.x * lookahead * 0.55, p1z = z + d.z * lookahead * 0.55;
    const p2x = x + d.x * lookahead, p2z = z + d.z * lookahead;
    if (!isBlocked(p1x, p1z) && !isBlocked(p2x, p2z)) return d;
  }
  // Fully blocked: turn around (180 degrees) as a last resort
  return rotateDir(nx, nz, Math.PI);
}

// Enemy (raider) state machine. Returns 'chase', 'attack', 'idle' or 'alert'.
export function enemyStateFor({ dist, hasLos, alert = false, state = 'idle' }, { aggroRange = 24, loseRange = 36, attackRange = 26 } = {}) {
  if (dist <= aggroRange && hasLos) {
    if (dist <= attackRange) return 'attack';
    return 'chase';
  }
  if (state !== 'idle' && (alert || dist <= loseRange) && hasLos) return 'chase';
  return 'idle';
}

// Chance that a raider's shot hits the player: falls with distance, better when the player is slow.
export function raiderHitChance(dist, playerSpeed = 0, crouched = false) {
  let c = clamp(0.72 - dist * 0.022, 0.18, 0.72);
  if (playerSpeed > 5) c *= 0.55;
  if (crouched) c *= 0.8;
  return c;
}

export function raiderShotDamage(rng = Math.random) {
  return 5 + Math.floor(clamp(rng(), 0, 0.9999) * 5); // 5..9
}

export const RAIDER = {
  health: 80, aggroRange: 24, loseRange: 36, attackRange: 26, attackInterval: 1.4,
  moveSpeed: 3.4, stopDistance: 8.0, respawnTime: 25,
};

// ---- Spatial grid for building boxes and tree circles ----
// items in `boxes`: { x, z, hx, hz, ... }; items in `circles`: { x, z, r, ... } (world metres).
export function createColliderGrid(boxes = [], circles = [], cellSize = 64) {
  const boxCells = new Map(), circleCells = new Map();
  let stampCounter = 0;
  const key = (cx, cz) => cx + ',' + cz;

  const insert = (map, item, minX, maxX, minZ, maxZ) => {
    const x0 = Math.floor(minX / cellSize), x1 = Math.floor(maxX / cellSize);
    const z0 = Math.floor(minZ / cellSize), z1 = Math.floor(maxZ / cellSize);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = key(cx, cz);
      let arr = map.get(k);
      if (!arr) { arr = []; map.set(k, arr); }
      arr.push(item);
    }
  };
  for (const b of boxes) insert(boxCells, b, b.x - b.hx - 1, b.x + b.hx + 1, b.z - b.hz - 1, b.z + b.hz + 1);
  for (const c of circles) insert(circleCells, c, c.x - c.r - 1, c.x + c.r + 1, c.z - c.r - 1, c.z + c.r + 1);

  function gather(map, x, z, radius) {
    const stamp = ++stampCounter;
    const out = [];
    const x0 = Math.floor((x - radius) / cellSize), x1 = Math.floor((x + radius) / cellSize);
    const z0 = Math.floor((z - radius) / cellSize), z1 = Math.floor((z + radius) / cellSize);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const arr = map.get(key(cx, cz));
      if (!arr) continue;
      for (const item of arr) {
        if (item.__stamp === stamp) continue;
        item.__stamp = stamp;
        out.push(item);
      }
    }
    return out;
  }

  // Push a circle at pos {x,z} out of all nearby boxes and tree circles. Mutates pos.
  function collide(pos, radius) {
    for (const c of gather(boxCells, pos.x, pos.z, radius + 2)) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const ox = c.hx + radius - Math.abs(dx), oz = c.hz + radius - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) pos.x = c.x + Math.sign(dx || 1) * (c.hx + radius);
        else pos.z = c.z + Math.sign(dz || 1) * (c.hz + radius);
      }
    }
    for (const t of gather(circleCells, pos.x, pos.z, radius + 2)) {
      const dx = pos.x - t.x, dz = pos.z - t.z, min = t.r + radius, d = Math.hypot(dx, dz);
      if (d < min && d > 1e-4) { pos.x = t.x + (dx / d) * min; pos.z = t.z + (dz / d) * min; }
    }
    return pos;
  }

  // Is the point inside/near any building box or tree circle (with a small margin)?
  function blocked(x, z, margin = 0.5) {
    for (const c of gather(boxCells, x, z, margin + 2)) {
      if (Math.abs(x - c.x) < c.hx + margin && Math.abs(z - c.z) < c.hz + margin) return true;
    }
    for (const t of gather(circleCells, x, z, margin + 2)) {
      if (Math.hypot(x - t.x, z - t.z) < t.r + margin) return true;
    }
    return false;
  }

  return { collide, blocked, stats: { boxes: boxes.length, circles: circles.length, cellSize } };
}
