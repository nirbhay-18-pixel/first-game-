import { test } from "node:test";
import assert from "node:assert/strict";
import { generateWorld, fnv1aHex, distToPolylineM } from "../src/worldgen.mjs";

const W = generateWorld(1337);

test("deterministic: same seed produces byte-identical JSON", () => {
  assert.equal(JSON.stringify(generateWorld(1337)), JSON.stringify(generateWorld(1337)));
});

test("seed sensitivity: different seeds produce different worlds", () => {
  assert.notEqual(fnv1aHex(JSON.stringify(generateWorld(1))), fnv1aHex(JSON.stringify(generateWorld(2))));
});

test("contract essentials: schema v1, all four zones present", () => {
  assert.equal(W.schemaVersion, 1);
  assert.deepEqual(W.zones.map((z) => z.kind).sort(), ["city", "forest", "highway", "village"]);
  assert.equal(W.elevationM.length, W.world.cells * W.world.cells);
  assert.equal(W.biomes.length, W.world.cells * W.world.cells);
});

test("all coordinates inside world bounds and finite", () => {
  const S = W.world.sizeM;
  const check = (p) => { assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1])); assert.ok(p[0] >= 0 && p[0] <= S && p[1] >= 0 && p[1] <= S, `out of bounds ${p}`); };
  W.river.pointsM.forEach(check);
  W.roads.forEach((r) => r.pointsM.forEach(check));
  W.buildings.forEach((b) => check(b.posM));
  W.vegetation.forEach((v) => check(v.posM));
  check(W.spawns.player);
});

test("river flows north to south monotonically", () => {
  const zs = W.river.pointsM.map((p) => p[1]);
  for (let i = 1; i < zs.length; i++) assert.ok(zs[i] < zs[i - 1], "river z must decrease");
});

test("rural road connects city edge to village edge", () => {
  const road = W.roads.find((r) => r.id === "rural_city_village");
  const city = W.zones.find((z) => z.kind === "city"), village = W.zones.find((z) => z.kind === "village");
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  assert.ok(d(road.pointsM[0], city.centerM) < city.radiusM + 60);
  assert.ok(d(road.pointsM.at(-1), village.centerM) < village.radiusM + 60);
});

test("buildings and vegetation never sit in the river", () => {
  for (const b of W.buildings) assert.ok(distToPolylineM(b.posM[0], b.posM[1], W.river.pointsM) > W.river.widthM * 0.75, b.id);
  for (const v of W.vegetation) assert.ok(distToPolylineM(v.posM[0], v.posM[1], W.river.pointsM) > W.river.widthM * 0.6);
});

test("content counts: city buildings, forest wildlife, both vehicles, mission chain", () => {
  assert.ok(W.buildings.filter((b) => b.zoneId === "city").length >= 18, "city needs a real block of buildings");
  assert.ok(W.vegetation.length >= 400, "forest density");
  assert.deepEqual(W.spawns.vehicles.map((v) => v.kind).sort(), ["car", "motorcycle"]);
  assert.ok(W.spawns.wildlife.length >= 8);
  assert.ok(W.spawns.npcs.some((n) => n.role === "market_guide"));
  assert.equal(W.missions.length, 3);
  assert.ok(W.missions[1].requiresVehicle === true);
});

test("every biome value is from the contract enum", () => {
  const ok = new Set(["water", "grass", "forest_floor", "rock", "urban", "farmland"]);
  for (const b of W.biomes) assert.ok(ok.has(b), b);
});
