// BLOODWORLD — Phase D weapon rules (pure module: no THREE/DOM imports, Node-testable).
// Handles weapon definitions, ammo, fire rate cooldowns, reloading, deterministic spread,
// hitscan ray tests (spheres for targets/props), and 2D wall occlusion against buildings.

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Service Pistol', slot: 1,
    damage: 34, fireRate: 3.5, magazine: 12, reserve: 36, reloadTime: 1.35,
    range: 80, spread: 0.008, recoilPitch: 0.035, recoilYaw: 0.012, auto: false,
  },
  rifle: {
    id: 'rifle', name: 'Field Rifle', slot: 2,
    damage: 24, fireRate: 9, magazine: 30, reserve: 90, reloadTime: 2.0,
    range: 140, spread: 0.014, recoilPitch: 0.013, recoilYaw: 0.02, auto: true,
  },
};

export const WEAPON_ORDER = ['pistol', 'rifle'];
export const HEADSHOT_MULT = 2.0;
export const BODY_MULT = 1.0;

export function makeWeaponState(id) {
  const def = WEAPONS[id];
  return { id, mag: def.magazine, reserve: def.reserve, cooldown: 0, reloading: false, reloadLeft: 0, shots: 0 };
}

export function createLoadout() {
  return { slots: WEAPON_ORDER.map(makeWeaponState), active: 0, kills: 0 };
}

export function activeWeapon(loadout) {
  return loadout.slots[loadout.active];
}

// Switch to a slot index (0-based). Switching cancels an in-progress reload.
export function switchWeapon(loadout, index) {
  if (!Number.isInteger(index) || index < 0 || index >= loadout.slots.length || index === loadout.active) return false;
  const cur = loadout.slots[loadout.active];
  if (cur.reloading) { cur.reloading = false; cur.reloadLeft = 0; }
  loadout.active = index;
  return true;
}

// Advance cooldowns and reload timers. Returns true if any reload finished this tick.
export function tickWeapons(loadout, dt) {
  let finished = false;
  for (const w of loadout.slots) {
    if (w.cooldown > 0) w.cooldown = Math.max(0, w.cooldown - dt);
    if (w.reloading) {
      w.reloadLeft -= dt;
      if (w.reloadLeft <= 0) {
        const def = WEAPONS[w.id];
        const need = def.magazine - w.mag;
        const take = Math.min(need, w.reserve);
        w.mag += take; w.reserve -= take;
        w.reloading = false; w.reloadLeft = 0; finished = true;
      }
    }
  }
  return finished;
}

export function startReload(w) {
  const def = WEAPONS[w.id];
  if (w.reloading || w.mag >= def.magazine || w.reserve <= 0) return false;
  w.reloading = true;
  w.reloadLeft = def.reloadTime;
  return true;
}

// Try to fire. Returns { fired, reason?, damage, range, spread, recoilPitch, recoilYaw, shotIndex }.
export function fireWeapon(w) {
  const def = WEAPONS[w.id];
  if (w.reloading) return { fired: false, reason: 'reloading' };
  if (w.cooldown > 0) return { fired: false, reason: 'cooldown' };
  if (w.mag <= 0) return { fired: false, reason: 'empty' };
  w.mag--;
  w.cooldown = 1 / def.fireRate;
  w.shots++;
  return {
    fired: true, damage: def.damage, range: def.range, spread: def.spread,
    recoilPitch: def.recoilPitch, recoilYaw: def.recoilYaw, shotIndex: w.shots,
  };
}

// Refill reserves (ammo resupply). `fraction` is how much of each weapon's full reserve to restore.
export function resupplyAmmo(loadout, fraction = 1.0) {
  let added = 0;
  for (const w of loadout.slots) {
    const def = WEAPONS[w.id];
    const target = Math.floor(def.reserve * fraction);
    const before = w.reserve;
    w.reserve = Math.max(w.reserve, target);
    added += w.reserve - before;
  }
  return added;
}

// Build an orthonormal basis around dir and apply a random spread cone. r1, r2 are uniform [0,1).
export function spreadDirection(dir, spread, r1 = 0.5, r2 = 0.5) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const dx = dir.x / len, dy = dir.y / len, dz = dir.z / len;
  // right = normalize(cross(dir, worldUp)); worldUp = (0,1,0). Fall back to (1,0,0) when looking straight up/down.
  let rx = -dz, ry = 0, rz = dx;
  let rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-5) { rx = 1; ry = 0; rz = 0; rl = 1; }
  rx /= rl; rz /= rl;
  // up2 = cross(right, dir)
  const ux = ry * dz - rz * dy;
  const uy = rz * dx - rx * dz;
  const uz = rx * dy - ry * dx;
  if (spread <= 0) return { x: dx, y: dy, z: dz };
  const ox = (r1 * 2 - 1) * spread, oy = (r2 * 2 - 1) * spread;
  const x = dx + rx * ox + ux * oy, y = dy + ry * ox + uy * oy, z = dz + rz * ox + uz * oy;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

// Nearest ray-sphere hit along dir within maxDist.
// spheres: [{ x, y, z, radius, ...anything }]. Returns { sphere, dist, point } or null.
export function hitscan(origin, dir, spheres, maxDist = 200) {
  let best = null;
  for (const s of spheres) {
    const ox = origin.x - s.x, oy = origin.y - s.y, oz = origin.z - s.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - s.radius * s.radius;
    const disc = b * b - c;
    if (disc < 0) continue;
    const t = -b - Math.sqrt(disc);
    if (t < 0 || t > maxDist) continue;
    if (!best || t < best.dist) {
      best = { sphere: s, dist: t, point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t } };
    }
  }
  return best;
}

// Damage for a hit: base damage * hit multiplier (head/body).
export function hitDamage(baseDamage, multiplier = BODY_MULT) {
  return Math.max(1, Math.round(baseDamage * multiplier));
}

// 2D ray vs axis-aligned boxes (buildings, colliders {x, z, hx, hz}). Returns nearest distance or Infinity.
// Used to stop bullets at walls. Vertical extent is ignored, so only works when the target is at street level.
export function rayBoxes2D(ox, oz, dx, dz, boxes, maxDist = 200) {
  let best = Infinity;
  const dl = Math.hypot(dx, dz) || 1e-9;
  const ux = dx / dl, uz = dz / dl;
  for (const b of boxes) {
    const minX = b.x - b.hx, maxX = b.x + b.hx, minZ = b.z - b.hz, maxZ = b.z + b.hz;
    let tmin = 0, tmax = maxDist;
    // X slab
    if (Math.abs(ux) < 1e-9) { if (ox < minX || ox > maxX) continue; }
    else {
      let t1 = (minX - ox) / ux, t2 = (maxX - ox) / ux;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    // Z slab
    if (Math.abs(uz) < 1e-9) { if (oz < minZ || oz > maxZ) continue; }
    else {
      let t1 = (minZ - oz) / uz, t2 = (maxZ - oz) / uz;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin >= 0 && tmin < best) best = tmin;
  }
  return best;
}

// Damage the player takes from a hit source (used for future enemies; keeps health 0..100).
export function applyDamage(health, amount) {
  return Math.max(0, Math.min(100, health - Math.max(0, amount)));
}

// Is the weapon dry (no magazine, no reserve)?
export function isDry(w) {
  return w.mag <= 0 && w.reserve <= 0 && !w.reloading;
}
