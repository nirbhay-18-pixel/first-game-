// BLOODWORLD — Phase G gameplay helpers (pure module: no THREE/DOM imports, Node-testable).
// XP / level progression, supply-drop world event, and save-file migration (v1 -> v2).

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- Progression ----
export const RANKS = ['Rookie', 'Runner', 'Enforcer', 'Veteran', 'Legend'];
export const XP_REWARDS = { target: 25, raider: 60, mission: 100, pickup: 30, drop: 40, zone: 20 };

// Total XP needed to reach `level` (level 1 = 0 XP). Each level costs 50 XP more than the last.
export function xpThreshold(level) {
  const n = Math.max(1, Math.floor(level));
  return 100 * (n - 1) + 25 * (n - 1) * (n - 2);
}

export function levelForXp(xp) {
  const p = Math.max(0, xp || 0);
  let l = 1;
  while (l < 99 && p >= xpThreshold(l + 1)) l++;
  return l;
}

export function rankForLevel(level) {
  return RANKS[clamp(Math.floor(level) - 1, 0, RANKS.length - 1)];
}

// { level, rank, into, need, pct } for HUD bars.
export function xpProgress(xp) {
  const p = Math.max(0, xp || 0);
  const level = levelForXp(p);
  const start = xpThreshold(level), end = xpThreshold(level + 1);
  const into = p - start, need = end - start;
  return { level, rank: rankForLevel(level), into, need, pct: clamp(into / need, 0, 1) };
}

// Add XP: returns new total, levels gained and the level-up reward (cash + snacks per new level).
export function applyXp(xp, amount) {
  const before = levelForXp(xp);
  const after = levelForXp(Math.max(0, xp + amount));
  let money = 0;
  for (let l = before + 1; l <= after; l++) money += 50 * (l - 1);
  return {
    xp: Math.max(0, xp + amount), before, after,
    levelsGained: after - before,
    reward: { money, snacks: after - before },
  };
}

// ---- World event: supply drop ----
export const DROP = {
  minDelay: 70, maxDelay: 120, firstDelay: 30, lifetime: 150,
  collectRadius: 4.0, minDist: 45, maxDist: 130,
};

export function dropDelay(rng = Math.random) {
  return DROP.minDelay + clamp(rng(), 0, 0.9999) * (DROP.maxDelay - DROP.minDelay);
}

export function dropReward(rng = Math.random) {
  const r = clamp(rng(), 0, 0.9999);
  return {
    money: 60 + Math.floor(r * 41), // 60..100
    snacks: 1 + Math.floor(clamp(rng(), 0, 0.9999) * 2), // 1..2
    ammo: 1,
    xp: XP_REWARDS.drop,
  };
}

// Pick a walkable spot 45..130 m from (px, pz). `isBlocked(x, z)` rejects water/buildings/trunks.
export function pickDropSpot(px, pz, worldSize, isBlocked, rng = Math.random, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const a = rng() * Math.PI * 2;
    const r = DROP.minDist + rng() * (DROP.maxDist - DROP.minDist);
    const x = clamp(px + Math.cos(a) * r, 24, worldSize - 24);
    const z = clamp(pz + Math.sin(a) * r, 24, worldSize - 24);
    const d = Math.hypot(x - px, z - pz);
    if (d < DROP.minDist * 0.6) continue; // world clamp pulled it too close
    if (isBlocked(x, z)) continue;
    return { x, z };
  }
  return null;
}

export function dropCollected(px, pz, drop) {
  return !!drop && Math.hypot(px - drop.x, pz - drop.z) <= DROP.collectRadius;
}

export function dropRemaining(t) { return clamp(t, 0, DROP.lifetime); }

// ---- Save migration ----
export const SAVE_VERSION = 2;

// Accepts v1 (partial fields) and v2 saves and returns a complete v2 snapshot.
// `legacy: true` means pickup state was not stored (caller should keep current pickups).
export function migrateSave(s) {
  if (!s || (s.version !== 1 && s.version !== 2)) throw new Error('Incompatible save version');
  if (typeof s.x !== 'number' || typeof s.z !== 'number' || !isFinite(s.x) || !isFinite(s.z)) throw new Error('Save has no valid position');
  return {
    version: SAVE_VERSION,
    savedAt: s.savedAt || '',
    x: s.x, z: s.z, yaw: typeof s.yaw === 'number' ? s.yaw : 0,
    health: clamp(s.health ?? 100, 1, 100),
    stamina: clamp(s.stamina ?? 100, 0, 100),
    snacks: Math.max(0, Math.floor(s.snacks ?? 1)),
    money: Math.max(0, Math.floor(s.money ?? 250)),
    missionIndex: Math.max(0, Math.floor(s.missionIndex ?? 0)),
    completed: Array.isArray(s.completed) ? s.completed.slice() : [],
    hour: ((s.hour ?? 10) % 24 + 24) % 24,
    weather: s.weather || 'Clear',
    discovered: Array.isArray(s.discovered) ? s.discovered.slice() : [],
    xp: Math.max(0, Math.floor(s.xp ?? 0)),
    kills: Math.max(0, Math.floor(s.kills ?? 0)),
    pickups: Array.isArray(s.pickups) ? s.pickups.map(Boolean) : null,
    ammo: Array.isArray(s.ammo) ? s.ammo.filter(a => a && typeof a.id === 'string').map(a => ({ id: a.id, mag: Math.max(0, Math.floor(a.mag ?? 0)), reserve: Math.max(0, Math.floor(a.reserve ?? 0)) })) : null,
    drop: s.drop && typeof s.drop.x === 'number' && typeof s.drop.z === 'number' ? { x: s.drop.x, z: s.drop.z, t: clamp(s.drop.t ?? 60, 1, DROP.lifetime) } : null,
    dropTimer: s.dropTimer == null ? DROP.firstDelay : Math.max(1, s.dropTimer),
    legacy: !Array.isArray(s.pickups),
  };
}
