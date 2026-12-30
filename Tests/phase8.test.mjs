// Phase G tests: XP/levels/ranks, supply-drop event helpers, save migration v1 -> v2, wiring.
// Run: node --test Tests/phase8.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  RANKS, XP_REWARDS, xpThreshold, levelForXp, rankForLevel, xpProgress, applyXp,
  DROP, dropDelay, dropReward, pickDropSpot, dropCollected, dropRemaining,
  SAVE_VERSION, migrateSave,
} from "../Prototype/js/gameplay.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("XP thresholds and levels: monotonic, level 1 at 0, +50 per level step", () => {
  assert.equal(xpThreshold(1), 0);
  assert.equal(xpThreshold(2), 100);
  assert.equal(xpThreshold(3), 250);
  assert.equal(xpThreshold(4), 450);
  assert.equal(xpThreshold(5), 700);
  for (let l = 1; l < 30; l++) assert.ok(xpThreshold(l + 1) > xpThreshold(l));
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(99), 1);
  assert.equal(levelForXp(100), 2);
  assert.equal(levelForXp(249), 2);
  assert.equal(levelForXp(250), 3);
  assert.equal(levelForXp(700), 5);
  assert.equal(levelForXp(-50), 1, "negative XP clamps to level 1");
  assert.equal(rankForLevel(1), "Rookie");
  assert.equal(rankForLevel(2), "Runner");
  assert.equal(rankForLevel(3), "Enforcer");
  assert.equal(rankForLevel(4), "Veteran");
  assert.equal(rankForLevel(5), "Legend");
  assert.equal(rankForLevel(99), "Legend", "rank caps");
  assert.equal(RANKS.length, 5);
});

test("xpProgress gives level, rank, into/need and percentage", () => {
  const a = xpProgress(0);
  assert.deepEqual([a.level, a.rank, a.into, a.need, a.pct], [1, "Rookie", 0, 100, 0]);
  const b = xpProgress(150);
  assert.deepEqual([b.level, b.rank, b.into, b.need], [2, "Runner", 50, 150]);
  assert.ok(Math.abs(b.pct - 50 / 150) < 1e-9);
  const c = xpProgress(99999);
  assert.ok(c.level > 5 && c.rank === "Legend");
  assert.ok(c.pct > 0 && c.pct <= 1);
});

test("applyXp: no level-up, single level-up, multi-level jump and rewards", () => {
  const r0 = applyXp(10, 25);
  assert.equal(r0.xp, 35);
  assert.equal(r0.levelsGained, 0);
  assert.equal(r0.reward.money, 0);
  assert.equal(r0.reward.snacks, 0);

  const r1 = applyXp(90, 25);
  assert.equal(r1.xp, 115);
  assert.equal(r1.before, 1); assert.equal(r1.after, 2);
  assert.equal(r1.levelsGained, 1);
  assert.equal(r1.reward.money, 50, "level 2 pays $50");
  assert.equal(r1.reward.snacks, 1);

  const r2 = applyXp(0, 1000);
  assert.equal(r2.after, 6);
  assert.equal(r2.levelsGained, 5);
  assert.equal(r2.reward.money, 50 + 100 + 150 + 200 + 250);
  assert.equal(r2.reward.snacks, 5);

  assert.deepEqual(XP_REWARDS, { target: 25, raider: 60, mission: 100, pickup: 30, drop: 40, zone: 20 });
});

test("supply drop: delay, reward ranges and collection radius", () => {
  assert.equal(dropDelay(() => 0), DROP.minDelay);
  const hi = dropDelay(() => 1);
  assert.ok(hi > DROP.maxDelay - 0.01 && hi < DROP.maxDelay, "stays just under the maximum delay");
  const mid = dropDelay(() => 0.5);
  assert.ok(mid > DROP.minDelay && mid < DROP.maxDelay);
  const r0 = dropReward(() => 0);
  assert.deepEqual([r0.money, r0.snacks, r0.ammo, r0.xp], [60, 1, 1, XP_REWARDS.drop]);
  const r1 = dropReward(() => 0.999);
  assert.deepEqual([r1.money, r1.snacks], [100, 2]);
  for (let i = 0; i < 30; i++) {
    const r = dropReward(() => i / 30);
    assert.ok(r.money >= 60 && r.money <= 100);
    assert.ok(r.snacks >= 1 && r.snacks <= 2);
  }
  assert.equal(dropCollected(0, 0, { x: DROP.collectRadius, z: 0 }), true);
  assert.equal(dropCollected(0, 0, { x: DROP.collectRadius + 0.01, z: 0 }), false);
  assert.equal(dropCollected(0, 0, null), false);
  assert.equal(dropRemaining(-5), 0);
  assert.equal(dropRemaining(9999), DROP.lifetime);
  assert.equal(dropRemaining(12), 12);
});

test("pickDropSpot: distance band, world bounds, blocked rejection and failure", () => {
  // rng sequence: angle 0, radius offset 0 -> spot at +minDist on x axis
  const seq = [0, 0];
  let i = 0;
  const spot = pickDropSpot(500, 500, 2400, () => false, () => seq[i++ % 2]);
  assert.ok(spot);
  assert.ok(Math.abs(spot.x - (500 + DROP.minDist)) < 1e-6);
  assert.ok(Math.abs(spot.z - 500) < 1e-6);
  // blocked everywhere -> null after tries
  const none = pickDropSpot(500, 500, 2400, () => true, () => 0.5, 10);
  assert.equal(none, null);
  // clamped near world edge, never outside [24, size-24]
  const edge = pickDropSpot(30, 30, 2400, () => false, () => 0.75, 5);
  assert.ok(edge === null || (edge.x >= 24 && edge.x <= 2376 && edge.z >= 24 && edge.z <= 2376));
  // spots must be inside the world and at least the minimum distance
  for (let k = 0; k < 50; k++) {
    const s = pickDropSpot(1200, 1200, 2400, (x, z) => (x + z) % 7 < 2, () => k / 50);
    if (!s) continue;
    assert.ok(s.x >= 24 && s.x <= 2376 && s.z >= 24 && s.z <= 2376);
    const d = Math.hypot(s.x - 1200, s.z - 1200);
    assert.ok(d >= DROP.minDist * 0.6 - 1e-6 && d <= DROP.maxDist + 1e-6);
  }
});

test("migrateSave: rejects bad data, upgrades v1 with defaults, round-trips v2", () => {
  assert.throws(() => migrateSave(null));
  assert.throws(() => migrateSave({ version: 3, x: 1, z: 2 }));
  assert.throws(() => migrateSave({ version: 1, z: 2 }));
  assert.throws(() => migrateSave({ version: 2, x: NaN, z: 2 }));

  const v1 = migrateSave({ version: 1, savedAt: "x", x: 10, z: 20, yaw: 0.5, health: 80, stamina: 90, snacks: 2, money: 300, missionIndex: 1, completed: ["m1"], hour: 22, weather: "Rain", discovered: ["city"] });
  assert.equal(v1.version, SAVE_VERSION);
  assert.equal(v1.x, 10); assert.equal(v1.health, 80);
  assert.equal(v1.xp, 0); assert.equal(v1.kills, 0);
  assert.equal(v1.pickups, null); assert.equal(v1.legacy, true, "v1 has no pickup state");
  assert.equal(v1.ammo, null); assert.equal(v1.drop, null);
  assert.equal(v1.dropTimer, DROP.firstDelay);

  const v2 = migrateSave({
    version: 2, savedAt: "now", x: 700, z: 800, yaw: -1, health: 150, stamina: -5, snacks: -3, money: 1234.7, missionIndex: 2, completed: ["a", "b"],
    hour: 25.5, weather: "Storm", discovered: ["city", "forest"], xp: 260, kills: 7,
    pickups: [true, false, 1, "x"], ammo: [{ id: "pistol", mag: 5, reserve: 20 }, { id: "rifle", mag: 30, reserve: 90 }, { bad: true }],
    drop: { x: 500, z: 600, t: 9999 }, dropTimer: -10,
  });
  assert.equal(v2.version, 2);
  assert.equal(v2.health, 100, "health clamped");
  assert.equal(v2.stamina, 0, "stamina clamped");
  assert.equal(v2.snacks, 0, "snacks clamped");
  assert.equal(v2.money, 1234, "money floored");
  assert.equal(v2.hour, 1.5, "hour wraps");
  assert.equal(v2.xp, 260); assert.equal(v2.kills, 7);
  assert.deepEqual(v2.pickups, [true, false, true, true]);
  assert.equal(v2.legacy, false);
  assert.deepEqual(v2.ammo, [{ id: "pistol", mag: 5, reserve: 20 }, { id: "rifle", mag: 30, reserve: 90 }]);
  assert.deepEqual(v2.drop, { x: 500, z: 600, t: DROP.lifetime }, "drop lifetime clamped");
  assert.equal(v2.dropTimer, 1, "drop timer minimum 1 s");
});

test("prototype wiring for Phase G: progression, drop event, HUD, inventory and saves", () => {
  const html = read("Prototype/index.html");
  assert.match(html, /from '\.\/js\/gameplay\.js'/);
  assert.match(html, /const prog = \{ xp: 0 \};/);
  assert.match(html, /function addXp\(amount, reason\)/);
  assert.match(html, /addXp\(XP_REWARDS\.mission, null\)/);
  assert.match(html, /addXp\(XP_REWARDS\.target, null\)/);
  assert.match(html, /addXp\(XP_REWARDS\.raider, null\)/);
  assert.match(html, /addXp\(XP_REWARDS\.pickup, null\)/);
  assert.match(html, /addXp\(XP_REWARDS\.zone, null\)/);
  assert.match(html, /addXp\(rw\.xp, null\)/);
  assert.match(html, /id="xpTag"/);
  assert.match(html, /id="xpBarFill"/);
  assert.match(html, /pickDropSpot\(focus\.x, focus\.z, SIZE_M\(\)/);
  assert.match(html, /dropCollected\(focus\.x, focus\.z, activeDrop\)/);
  assert.match(html, /dropBeacon = new THREE\.Mesh/);
  assert.match(html, /dropBeacon, dropRing, rainPts/, "drop beacon kept out of the static merge");
  assert.match(html, /plot\(activeDrop, '#59e6c2'\)/, "compass marker");
  assert.match(html, /if \(activeDrop\) \{ ctx\.fillStyle = '#59e6c2'/, "map marker");
  assert.match(html, /version: SAVE_VERSION/);
  assert.match(html, /pickups: pickups\.map\(p => p\.taken\)/);
  assert.match(html, /ammo: loadout \? loadout\.slots\.map/, "ammo saved");
  assert.match(html, /const m = migrateSave\(s\);/);
  assert.match(html, /if \(!m\.legacy\) pickups\.forEach/, "v1 saves keep pickups");
  assert.match(html, /Level \$\{xpr\.level\} · \$\{xpr\.rank\}/, "inventory progression item");
  assert.match(html, /Supply Drop<\/div>/, "inventory event item");
  assert.match(html, /__BLOODWORLD_SAVE_SLOT__/);
  assert.match(html, /__BLOODWORLD_LOAD_SLOT__/);
});
