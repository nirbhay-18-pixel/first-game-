// Phase F tests: AI steering avoidance, think intervals, enemy states, hit chance, collider grid.
// Run: node --test Tests/phase7.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  aiThinkInterval, rotateDir, chooseHeading, enemyStateFor, raiderHitChance, raiderShotDamage,
  createColliderGrid, RAIDER,
} from "../Prototype/js/ai.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("think interval grows with distance (AI LOD)", () => {
  assert.equal(aiThinkInterval(5), 0.2);
  assert.equal(aiThinkInterval(29), 0.2);
  assert.equal(aiThinkInterval(30), 0.6);
  assert.equal(aiThinkInterval(79), 0.6);
  assert.equal(aiThinkInterval(80), 1.5);
  assert.equal(aiThinkInterval(139), 1.5);
  assert.equal(aiThinkInterval(140), 4.0);
  assert.equal(aiThinkInterval(400), 4.0);
  let prev = 0;
  for (const d of [0, 25, 50, 100, 200, 500]) { const v = aiThinkInterval(d); assert.ok(v >= prev); prev = v; }
});

test("rotateDir keeps length and rotates by the given angle", () => {
  const r = rotateDir(1, 0, Math.PI / 2);
  assert.ok(Math.abs(r.x) < 1e-9 && Math.abs(r.z - 1) < 1e-9);
  const r2 = rotateDir(3, 4, 0.7);
  assert.ok(Math.abs(Math.hypot(r2.x, r2.z) - 5) < 1e-9);
});

test("chooseHeading: free path goes straight, wall steers around, fully blocked turns back", () => {
  const straight = chooseHeading(0, 0, 10, 0, { lookahead: 2, isBlocked: () => false });
  assert.ok(Math.abs(straight.x - 1) < 1e-9 && Math.abs(straight.z) < 1e-9);
  // Wall directly ahead beyond x = 1.5 (only blocks the straight corridor band |z| < 1.2)
  const isBlocked = (x, z) => x > 1.5 && Math.abs(z) < 1.2;
  const h = chooseHeading(0, 0, 10, 0, { lookahead: 2.4, isBlocked });
  assert.ok(Math.abs(h.z) > 0.15, "steers sideways around the wall");
  assert.ok(Math.hypot(h.x, h.z) > 0.999, "unit heading");
  const p1 = { x: h.x * 2.4 * 0.55, z: h.z * 2.4 * 0.55 }, p2 = { x: h.x * 2.4, z: h.z * 2.4 };
  assert.equal(isBlocked(p1.x, p1.z), false);
  assert.equal(isBlocked(p2.x, p2.z), false);
  // Everything blocked -> heading points backwards
  const back = chooseHeading(0, 0, 1, 0, { lookahead: 2, isBlocked: () => true });
  assert.ok(back.x < -0.99);
  // Zero-length desired direction is safe
  const z = chooseHeading(0, 0, 0, 0, { isBlocked: () => false });
  assert.equal(z.x, 0); assert.equal(z.z, 0);
});

test("enemy state machine: aggro, attack, chase, lose, alert, idle", () => {
  assert.equal(enemyStateFor({ dist: 30, hasLos: true, state: "idle" }), "idle");
  assert.equal(enemyStateFor({ dist: 12, hasLos: true, state: "idle" }), "attack");
  assert.equal(enemyStateFor({ dist: 22, hasLos: true, state: "idle" }), "attack", "inside aggro and attack range");
  assert.equal(enemyStateFor({ dist: 12, hasLos: false, state: "idle" }), "idle", "no line of sight, no aggro");
  assert.equal(enemyStateFor({ dist: 30, hasLos: true, state: "chase" }), "chase", "keeps chasing to lose range");
  assert.equal(enemyStateFor({ dist: 40, hasLos: true, state: "chase" }), "idle", "gives up beyond lose range");
  assert.equal(enemyStateFor({ dist: 45, hasLos: true, state: "idle", alert: true }), "idle", "alert outside lose range still idle");
  assert.equal(enemyStateFor({ dist: 28, hasLos: true, state: "chase" }), "chase", "still outside aggro range");
  assert.equal(enemyStateFor({ dist: 22, hasLos: true, state: "chase" }), "attack", "attacks inside attack range");
  assert.equal(enemyStateFor({ dist: 22, hasLos: true, state: "attack" }), "attack");
  assert.ok(RAIDER.attackRange > RAIDER.aggroRange, "attack range covers the detection range");
  assert.ok(RAIDER.stopDistance < RAIDER.attackRange);
});

test("raider hit chance and damage are bounded and sane", () => {
  const near = raiderHitChance(5, 0), far = raiderHitChance(30, 0);
  assert.ok(near > far && far >= 0.18 && near <= 0.72);
  assert.ok(raiderHitChance(5, 8) < near, "moving target is harder to hit");
  assert.ok(raiderHitChance(5, 0, true) < near, "crouching is harder to hit");
  for (let i = 0; i < 50; i++) { const d = raiderShotDamage(() => i / 50); assert.ok(d >= 5 && d <= 9, `damage ${d}`); }
  assert.equal(raiderShotDamage(() => 1), 9);
});

test("collider grid: box and tree push-out, blocked queries, only nearby items touch a point", () => {
  const boxes = [
    { x: 0, z: 0, hx: 3, hz: 3 },
    { x: 500, z: 500, hx: 3, hz: 3 },
  ];
  const circles = [
    { x: 20, z: 0, r: 0.6 },
    { x: -500, z: -500, r: 0.6 },
  ];
  const grid = createColliderGrid(boxes, circles, 16);
  assert.equal(grid.stats.boxes, 2);
  assert.equal(grid.stats.circles, 2);
  // walk into the +X face of the box at 0,0
  const p = { x: 2.2, z: 0.5 };
  grid.collide(p, 0.5);
  assert.ok(Math.abs(p.x - 3.5) < 1e-9, `pushed to x=3.5, got ${p.x}`);
  // walk into the -Z face
  const q = { x: 0.2, z: -2.8 };
  grid.collide(q, 0.5);
  assert.ok(Math.abs(q.z + 3.5) < 1e-9, `pushed to z=-3.5, got ${q.z}`);
  // tree push-out
  const t = { x: 20.1, z: 0 };
  grid.collide(t, 0.45);
  assert.ok(Math.abs(t.x - 21.05) < 1e-9, `pushed out of tree to 21.05, got ${t.x}`);
  // free point stays untouched
  const free = { x: 10, z: 10 };
  grid.collide(free, 0.45);
  assert.deepEqual(free, { x: 10, z: 10 });
  // blocked checks
  assert.equal(grid.blocked(2.9, 2.9, 0.1), true);
  assert.equal(grid.blocked(3.2, 0, 0.1), false);
  assert.equal(grid.blocked(20.3, 0, 0.1), true, "inside tree radius + margin");
  assert.equal(grid.blocked(25, 0, 0.1), false);
  // far collider is found near itself too (multi-cell insertion)
  const far = { x: 497, z: 500 };
  grid.collide(far, 0.5);
  assert.ok(Math.abs(far.x - 496.5) < 1e-9);
  // an empty grid is a no-op
  const empty = createColliderGrid([], [], 8);
  const e = { x: 1, z: 2 };
  empty.collide(e, 1);
  assert.deepEqual(e, { x: 1, z: 2 });
  assert.equal(empty.blocked(0, 0), false);
});

test("prototype wires Phase F AI: grid collision, avoidance, throttling, raiders, shooting and HUD", () => {
  const html = read("Prototype/index.html");
  assert.match(html, /from '\.\/js\/ai\.js'/);
  assert.match(html, /staticGrid = createColliderGrid\(citySys\.buildingColliders2D, vegSys\.treeColliders, 64\)/);
  assert.match(html, /if \(staticGrid\) \{\s*staticGrid\.collide\(pos, radius\)/, "collideStatic2D uses the grid");
  assert.match(html, /function aiBlocked\(/, "AI blocked check");
  assert.match(html, /chooseHeading\(n\.x, n\.z, dx, dz/, "NPC avoidance steering");
  assert.match(html, /n\.aiAccum = \(n\.aiAccum \|\| 0\) \+ dt/, "NPC AI throttling");
  assert.match(html, /if \(n\.aiAccum < stepDt\) continue;/, "far NPCs skip frames");
  assert.match(html, /const stepDt = dpc > 170 \? 0\.4 : \(dpc > 100 \? 0\.25 : \(dpc > 45 \? 0\.1 : dt\)\)/, "AI LOD step tiers");
  assert.match(html, /if \(staticGrid\) \{\s*const p0 = \{ x: npc\.x, z: npc\.z \}; staticGrid\.collide\(p0, 0\.5\);/, "NPC spawn points pushed out of colliders");
  assert.match(html, /function spawnEnemies\(\)/, "raider spawner");
  assert.match(html, /spawnNPCs\(\); spawnEnemies\(\); spawnVehiclesAndPickups\(\);/, "raiders spawned at boot");
  assert.match(html, /for \(const e of enemies\) dynamicRoots\.add\(e\.mesh\)/, "raider meshes kept out of static merge");
  assert.match(html, /kind: 'enemy', enemy: e, part: 'head'/, "head hitbox");
  assert.match(html, /kind: 'enemy', enemy: e, part: 'body'/, "body hitbox");
  assert.match(html, /s\.kind === 'enemy'/, "weapon handles raider hits");
  assert.match(html, /raiderHitChance\(dpe, s\.speed, s\.crouch\)/, "raider accuracy uses player motion/crouch");
  assert.match(html, /hurtPlayer\(dmg, `Raider hit you/, "raider damage uses hurtPlayer");
  assert.match(html, /e\.respawn = RAIDER\.respawnTime/, "raiders respawn");
  assert.match(html, /for \(const e of enemies\) if \(e\.alive && .*\) e\.alert = true;/, "gunfire alerts raiders");
  assert.match(html, /enemies: enemies\.map\(e =>/, "state probe exposes enemies");
  assert.match(html, /raider: 'Raider'/, "role label");
});
