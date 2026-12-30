// BLOODWORLD BloodCore reference generator (Node.js, stdlib only).
// Implements contract/world.schema.json deterministically: same seed -> byte-identical JSON.
// This is the executable reference for the Blood implementation in ../blood/.
// NOT Blood language code; see ../BLOOD_IMPLEMENTATION_NOTES.md.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = (seed >>> 0) ^ Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

// Value-noise fBm in [0,1). Pure function of (x, z, seed) — portable across implementations.
export function noise2(x, z, seed) {
  let amp = 1, sum = 0, norm = 0, fx = x, fz = z;
  for (let o = 0; o < 4; o++) {
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = smooth(fx - ix), tz = smooth(fz - iz);
    const a = hash2(ix, iz, seed + o * 1013904223);
    const b = hash2(ix + 1, iz, seed + o * 1013904223);
    const c = hash2(ix, iz + 1, seed + o * 1013904223);
    const d = hash2(ix + 1, iz + 1, seed + o * 1013904223);
    sum += amp * (a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz);
    norm += amp; amp *= 0.5; fx *= 2.03; fz *= 2.03;
  }
  return sum / norm;
}

export function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function distToPolylineM(px, pz, pts) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1e-9;
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
    best = Math.min(best, dist(px, pz, ax + dx * t, az + dz * t));
  }
  return best;
}

export function generateWorld(seed = 1337) {
  const rand = mulberry32(seed);
  const SIZE = 2400, CELLS = 48, CELL = SIZE / CELLS; // 50 m cells

  // --- Zones (seeded layout inside fixed quadrants so all regions always exist) ---
  const zones = [
    { id: "city", kind: "city", centerM: [520 + rand() * 200, 560 + rand() * 200], radiusM: 430 },
    { id: "village", kind: "village", centerM: [1650 + rand() * 220, 700 + rand() * 220], radiusM: 320 },
    { id: "forest", kind: "forest", centerM: [1250 + rand() * 300, 1750 + rand() * 250], radiusM: 620 },
    { id: "highway", kind: "highway", centerM: [1200, 300], radiusM: 300 },
  ];
  const zoneById = Object.fromEntries(zones.map((z) => [z.id, z]));

  // --- River: north -> south, wandering; never crosses zone centers directly ---
  const riverPts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const z = SIZE - t * SIZE;
    const x = clamp(1150 + Math.sin(t * 9.0 + seed % 7) * 180 + (noise2(3.1, t * 14, seed) - 0.5) * 320, 350, SIZE - 350);
    riverPts.push([round2(x), round2(z)]);
  }
  const RIVER_W = 26;

  // --- Elevation + biomes ---
  const elevationM = new Array(CELLS * CELLS);
  const biomes = new Array(CELLS * CELLS);
  const cellCenter = (i) => (i + 0.5) * CELL;
  for (let cz = 0; cz < CELLS; cz++) for (let cx = 0; cx < CELLS; cx++) {
    const x = cellCenter(cx), z = cellCenter(cz), idx = cz * CELLS + cx;
    let e = (noise2(x / 700, z / 700, seed) - 0.42) * 46 + (noise2(x / 160, z / 160, seed + 77) - 0.5) * 7;
    e = clamp(e, -3, 60);
    // carve river channel down to just below water line
    const dr = distToPolylineM(x, z, riverPts);
    if (dr < RIVER_W * 1.6) e = lerp(-2.4, e, clamp((dr - RIVER_W * 0.5) / (RIVER_W * 1.1), 0, 1));
    // flatten city + village plateaus, raise forest hills
    for (const zn of [zones[0], zones[1]]) {
      const d = dist(x, z, zn.centerM[0], zn.centerM[1]);
      if (d < zn.radiusM) { const t = clamp(d / zn.radiusM, 0, 1); e = lerp(2.2, e, smooth(t)); }
    }
    const df = dist(x, z, zones[2].centerM[0], zones[2].centerM[1]);
    if (df < zones[2].radiusM) e += (1 - df / zones[2].radiusM) * 14 * noise2(x / 300, z / 300, seed + 9);
    elevationM[idx] = round2(e);

    let biome;
    if (dr < RIVER_W * 0.55 || e < -1.2) biome = "water";
    else if (dist(x, z, zones[0].centerM[0], zones[0].centerM[1]) < zones[0].radiusM) biome = "urban";
    else if (e > 34) biome = "rock";
    else if (df < zones[2].radiusM && noise2(x / 260, z / 260, seed + 31) > 0.38) biome = "forest_floor";
    else if (dist(x, z, zones[1].centerM[0], zones[1].centerM[1]) < zones[1].radiusM * 0.8 && noise2(x / 200, z / 200, seed + 55) > 0.5) biome = "farmland";
    else biome = "grass";
    biomes[idx] = biome;
  }

  const groundAt = (x, z) => {
    const cx = clamp(Math.floor(x / CELL), 0, CELLS - 1), cz = clamp(Math.floor(z / CELL), 0, CELLS - 1);
    return elevationM[cz * CELLS + cx];
  };

  // --- Roads ---
  function roadBetween(id, kind, ax, az, bx, bz, bend) {
    const pts = []; const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = (i === 0 || i === n) ? 0 : (noise2(i * 0.7 + ax * 0.001, az * 0.001 + i * 0.3, seed + 5) - 0.5) * bend;
      const px = lerp(ax, bx, t), pz = lerp(az, bz, t);
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
      pts.push([round2(clamp(px + (-dz / L) * off, 20, SIZE - 20)), round2(clamp(pz + (dx / L) * off, 20, SIZE - 20))]);
    }
    const bridges = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
      if (distToPolylineM(mx, mz, riverPts) < RIVER_W * 0.9) bridges.push(i);
    }
    return { id, kind, pointsM: pts, bridges };
  }
  const city = zoneById.city, village = zoneById.village;
  const roads = [
    roadBetween("rural_city_village", "rural", city.centerM[0] + 200, city.centerM[1], village.centerM[0] - 150, village.centerM[1], 160),
    roadBetween("highway_main", "highway", 60, 300, SIZE - 60, 300, 26),
    roadBetween("city_highway_link", "rural", city.centerM[0], city.centerM[1] - 200, city.centerM[0] + 120, 300, 90),
    roadBetween("forest_track", "rural", village.centerM[0], village.centerM[1] + 120, zones[2].centerM[0], zones[2].centerM[1] - 260, 220),
  ];
  const clearOfRoadsAndWater = (x, z, roadClear = 14) =>
    distToPolylineM(x, z, riverPts) > RIVER_W * 0.75 + 4 && roads.every((r) => distToPolylineM(x, z, r.pointsM) > roadClear);

  // --- Buildings ---
  const buildings = [];
  let bid = 0;
  const addBuilding = (kind, x, z, w, d, h, zoneId) => {
    buildings.push({ id: `b${bid++}`, kind, posM: [round2(x), round2(z)], sizeM: [round2(w), round2(d)], heightM: round2(h), rotDeg: round2(rand() * 10 - 5), zoneId });
  };
  // City blocks on a jittered grid, clear of the inner cross streets used by the testbed
  for (let gx = -3; gx <= 3; gx++) for (let gz = -3; gz <= 3; gz++) {
    if (Math.abs(gx) === 0 || Math.abs(gz) === 0) continue; // keep central roads clear
    const x = city.centerM[0] + gx * 95 + (rand() - 0.5) * 26;
    const z = city.centerM[1] + gz * 95 + (rand() - 0.5) * 26;
    if (!clearOfRoadsAndWater(x, z, 26)) continue;
    const commercial = rand() < 0.3;
    addBuilding(commercial ? "commercial" : "residential", x, z, 22 + rand() * 20, 22 + rand() * 20, commercial ? 18 + rand() * 26 : 8 + rand() * 14, "city");
  }
  // Petrol station + shop on the highway, and a shop in the city center
  const petrolAt = nearestOnRoad(roads[1], city.centerM[0] + 420, 300);
  addBuilding("petrol", petrolAt[0], petrolAt[1] + 42, 26, 18, 7, "highway");
  addBuilding("shop", city.centerM[0] + 120, city.centerM[1] + 60, 20, 16, 6, "city");
  addBuilding("shop", city.centerM[0] - 130, city.centerM[1] - 55, 18, 15, 6, "city");
  // Village: houses around a market square, barns on the edge
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.24;
    const r = 95 + rand() * 130;
    const x = village.centerM[0] + Math.cos(a) * r, z = village.centerM[1] + Math.sin(a) * r;
    if (!clearOfRoadsAndWater(x, z, 16)) continue;
    addBuilding(i % 5 === 4 ? "barn" : "house", x, z, 9 + rand() * 6, 8 + rand() * 5, 4.5 + rand() * 3, "village");
  }
  for (let i = 0; i < 6; i++) addBuilding("market", village.centerM[0] - 40 + i * 16, village.centerM[1] - 30 + (i % 2) * 58, 7, 5, 3.2, "village");

  function nearestOnRoad(road, x, z) { let best = road.pointsM[0], bd = Infinity; for (const p of road.pointsM) { const d = dist(x, z, p[0], p[1]); if (d < bd) { bd = d; best = p; } } return best; }

  // --- Vegetation (seeded rejection sampling) ---
  const vegetation = [];
  let guard = 0;
  while (vegetation.length < 650 && guard++ < 20000) {
    const x = 30 + rand() * (SIZE - 60), z = 30 + rand() * (SIZE - 60);
    if (!clearOfRoadsAndWater(x, z, 12)) continue;
    const inForest = dist(x, z, zones[2].centerM[0], zones[2].centerM[1]) < zones[2].radiusM;
    const inVillage = dist(x, z, village.centerM[0], village.centerM[1]) < village.radiusM;
    const inCity = dist(x, z, city.centerM[0], city.centerM[1]) < city.radiusM;
    if (inCity) continue;
    if (!inForest && !inVillage && rand() < 0.82) continue; // sparse elsewhere
    vegetation.push({ posM: [round2(x), round2(z)], kind: inVillage && !inForest ? "garden_tree" : (rand() < 0.25 ? "bush" : "tree"), scale: round2(0.7 + rand() * 0.8) });
  }

  // --- Spawns + mission chain ---
  const player = [round2(city.centerM[0] - 60), round2(city.centerM[1] - 40)];
  const carAt = nearestOnRoad(roads[0], city.centerM[0] + 205, city.centerM[1]);
  const motoAt = nearestOnRoad(roads[0], village.centerM[0] - 150, village.centerM[1]);
  const npcs = [];
  for (let i = 0; i < 14; i++) { const a = rand() * Math.PI * 2, r = 60 + rand() * 320; npcs.push({ role: i % 3 === 0 ? "shopkeeper" : "pedestrian", posM: [round2(clamp(city.centerM[0] + Math.cos(a) * r, 30, SIZE - 30)), round2(clamp(city.centerM[1] + Math.sin(a) * r, 30, SIZE - 30))] }); }
  for (let i = 0; i < 8; i++) { const a = rand() * Math.PI * 2, r = 30 + rand() * 180; npcs.push({ role: i === 0 ? "market_guide" : "villager", posM: [round2(clamp(village.centerM[0] + Math.cos(a) * r, 30, SIZE - 30)), round2(clamp(village.centerM[1] + Math.sin(a) * r, 30, SIZE - 30))] }); }
  const wildlife = [];
  for (let i = 0; i < 22; i++) { const a = rand() * Math.PI * 2, r = rand() * zones[2].radiusM * 0.85; const x = clamp(zones[2].centerM[0] + Math.cos(a) * r, 40, SIZE - 40), z = clamp(zones[2].centerM[1] + Math.sin(a) * r, 40, SIZE - 40); if (clearOfRoadsAndWater(x, z, 10)) wildlife.push([round2(x), round2(z)]); }
  const pickups = [];
  for (let i = 0; i < 26; i++) { const x = 60 + rand() * (SIZE - 120), z = 60 + rand() * (SIZE - 120); if (clearOfRoadsAndWater(x, z, 6)) pickups.push({ kind: i % 4 === 0 ? "health" : "money", posM: [round2(x), round2(z)] }); }

  const guide = npcs.find((n) => n.role === "market_guide") ?? npcs[npcs.length - 1];
  const missions = [
    { id: "m1_meet_guide", title: "Meet the village guide", objectiveM: guide.posM, rewardMoney: 150 },
    { id: "m2_petrol_run", title: `Take the car to the petrol station`, objectiveM: [petrolAt[0], round2(petrolAt[1] + 30)], requiresVehicle: true, rewardMoney: 300 },
    { id: "m3_forest_falls", title: "Reach the forest river bend", objectiveM: riverPtsInForest(riverPts, zones[2]), rewardMoney: 450 },
  ];

  return {
    schemaVersion: 1, seed, world: { sizeM: SIZE, cells: CELLS, cellM: CELL },
    elevationM, biomes, zones, river: { pointsM: riverPts, widthM: RIVER_W },
    roads, buildings, vegetation,
    spawns: {
      player,
      vehicles: [
        { kind: "car", posM: [round2(carAt[0]), round2(carAt[1])], rotDeg: 90 },
        { kind: "motorcycle", posM: [round2(motoAt[0]), round2(motoAt[1])], rotDeg: 90 },
      ],
      npcs, wildlife, pickups,
    },
    missions,
  };
}

function riverPtsInForest(riverPts, forest) {
  let best = riverPts[Math.floor(riverPts.length / 2)], bd = Infinity;
  for (const p of riverPts) { const d = dist(p[0], p[1], forest.centerM[0], forest.centerM[1]); if (d < bd) { bd = d; best = p; } }
  return best;
}
function round2(v) { return Math.round(v * 100) / 100; }
