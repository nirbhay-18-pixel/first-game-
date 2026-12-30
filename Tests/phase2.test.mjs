// Phase 2 regression tests: damage rules + prototype offline dependencies.
// Run: node --test Tests/phase2.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fallDamage, vehicleImpactDamage, vehiclePowerFactor, clampHealth, FALL_SAFE_SPEED, IMPACT_THRESHOLD } from "../Prototype/js/stats.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("fall damage: safe below threshold, grows with speed, capped at 100", () => {
  assert.equal(fallDamage(0), 0);
  assert.equal(fallDamage(FALL_SAFE_SPEED), 0);
  assert.equal(fallDamage(-FALL_SAFE_SPEED), 0, "negative (downward) speed uses magnitude");
  const low = fallDamage(12);
  const high = fallDamage(20);
  assert.ok(low > 0 && high > low, `expected growth: ${low} < ${high}`);
  assert.equal(fallDamage(80), 100, "extreme falls cap at 100");
});

test("vehicle impact damage: ignores normal braking, penalises sudden speed loss, capped", () => {
  assert.equal(vehicleImpactDamage(20, 19), 0, "1 m/s change is normal braking");
  assert.equal(vehicleImpactDamage(20, 20 - IMPACT_THRESHOLD), 0, "exactly threshold = no damage");
  const hit = vehicleImpactDamage(20, 8);
  assert.ok(hit > 0 && hit <= 45, `impact damage in range, got ${hit}`);
  assert.equal(vehicleImpactDamage(60, 0), 45, "extreme crash caps at 45");
  assert.equal(vehicleImpactDamage(-5, 5), 25, "symmetric for reverse/sign change (10 m/s delta)");
});

test("vehicle power: full above 30 HP, half below 30, zero when wrecked", () => {
  assert.equal(vehiclePowerFactor(100), 1);
  assert.equal(vehiclePowerFactor(30), 1);
  assert.equal(vehiclePowerFactor(29), 0.5);
  assert.equal(vehiclePowerFactor(0), 0);
  assert.equal(vehiclePowerFactor(-10), 0);
});

test("health clamp stays within 0..100", () => {
  assert.equal(clampHealth(-5), 0);
  assert.equal(clampHealth(42), 42);
  assert.equal(clampHealth(160), 100);
});

test("prototype has no CDN runtime dependency", () => {
  const html = readFileSync(join(root, "Prototype", "index.html"), "utf8");
  const physics = readFileSync(join(root, "Prototype", "js", "physics.js"), "utf8");
  assert.ok(!/cdn\.jsdelivr\.net|unpkg\.com|https:\/\/cdn/.test(html), "index.html must not load from a CDN");
  assert.ok(!/cdn\.jsdelivr\.net|unpkg\.com|https:\/\/cdn/.test(physics), "physics.js must not load from a CDN");
  assert.match(html, /"three":\s*"\.\/vendor\/three\.module\.js"/, "three importmap must point to local vendor");
  assert.match(physics, /\.\.\/vendor\/rapier\.es\.js/, "Rapier must load from local vendor");
});

test("vendored browser dependencies exist and are non-trivial", () => {
  const three = join(root, "Prototype", "vendor", "three.module.js");
  const rapier = join(root, "Prototype", "vendor", "rapier.es.js");
  assert.ok(existsSync(three), "vendor/three.module.js missing");
  assert.ok(existsSync(rapier), "vendor/rapier.es.js missing");
  assert.ok(statSync(three).size > 500_000, "three.module.js looks truncated");
  assert.ok(statSync(rapier).size > 1_000_000, "rapier.es.js looks truncated");
});

test("first-person toggle and physics fallback hooks exist in the prototype", () => {
  const html = readFileSync(join(root, "Prototype", "index.html"), "utf8");
  assert.match(html, /e\.code === 'KeyV'/, "V key handler missing");
  assert.match(html, /fpBlend = approach\(fpBlend, \(firstPerson && !playerState\.inVehicle\)/, "first-person camera blend missing");
  assert.match(html, /No Rapier: move on the terrain surface/, "player physics fallback missing");
  assert.match(html, /Fallback vehicle without Rapier/, "vehicle physics fallback missing");
  assert.match(html, /vehicleImpactDamage\(/, "vehicle damage wiring missing");
  assert.match(html, /fallDamage\(/, "fall damage wiring missing");
});
