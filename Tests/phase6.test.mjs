// Phase E tests: vehicle tuning rules, braking/steering/grip, fallback integration, exit safety.
// Run: node --test Tests/phase6.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  VEHICLE_SPECS, vehicleSpec, engineForce, brakeForceFor, steerLimit, wheelFriction,
  canExitVehicle, EXIT_MAX_SPEED, kmh, gearLabel, fallbackSpeedStep,
} from "../Prototype/js/vehiclePhysics.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("vehicle specs: car and motorcycle have complete, distinct tuning", () => {
  for (const kind of ["car", "motorcycle"]) {
    const s = VEHICLE_SPECS[kind];
    assert.equal(s.kind, kind);
    for (const key of ["engineForce", "brakeForce", "steerMax", "maxSpeed", "maxReverse", "grip", "suspensionStiffness", "suspensionCompression", "suspensionRelaxation", "suspensionTravel", "wheelRadius", "restLength"]) {
      assert.ok(s[key] > 0, `${kind}.${key}`);
    }
  }
  assert.ok(VEHICLE_SPECS.car.engineForce > VEHICLE_SPECS.motorcycle.engineForce);
  assert.ok(VEHICLE_SPECS.motorcycle.maxSpeed > VEHICLE_SPECS.car.maxSpeed);
  assert.equal(vehicleSpec("unknown").kind, "car", "unknown kinds fall back to car");
});

test("engine force: forward torque fades near top speed, reverse only when not rolling forward, zero when wrecked", () => {
  const spec = VEHICLE_SPECS.car;
  const low = engineForce(spec, { gas: 1, speed: 0, power: 1 });
  const mid = engineForce(spec, { gas: 1, speed: spec.maxSpeed * 0.5, power: 1 });
  const top = engineForce(spec, { gas: 1, speed: spec.maxSpeed, power: 1 });
  assert.equal(low, spec.engineForce);
  assert.ok(mid < low && mid > 0, "force drops with speed");
  assert.ok(top > 0 && top < low * 0.35, "still some force but much weaker at top speed");
  assert.equal(engineForce(spec, { gas: 1, rev: 1, speed: 0, power: 1 }), 0, "both pedals cancel out");

  const rev = engineForce(spec, { rev: 1, speed: 0, power: 1 });
  assert.ok(rev < 0 && Math.abs(rev) < low, "reverse is weaker than forward");
  assert.equal(engineForce(spec, { rev: 1, speed: 5, power: 1 }), 0, "no reverse thrust while rolling forward");
  assert.ok(engineForce(spec, { rev: 1, speed: -spec.maxReverse, power: 1 }) < 0 && Math.abs(engineForce(spec, { rev: 1, speed: -spec.maxReverse, power: 1 })) < Math.abs(rev), "reverse fades at reverse top speed");

  assert.equal(engineForce(spec, { gas: 1, speed: 0, power: 0 }), 0, "wrecked vehicle has no power");
  assert.equal(engineForce(spec, { gas: 0, rev: 0, speed: 10, power: 1 }), 0);
});

test("brake logic: handbrake, brake-before-reverse, parked brake, engine braking while coasting", () => {
  const spec = VEHICLE_SPECS.car;
  assert.equal(brakeForceFor(spec, { brake: true, driver: true, gas: 1, speed: 20 }), spec.brakeForce);
  assert.equal(brakeForceFor(spec, { rev: 1, speed: 10, driver: true }), spec.brakeForce * 0.75, "pressing reverse while moving forward brakes");
  assert.equal(brakeForceFor(spec, { gas: 1, speed: -4, driver: true }), spec.brakeForce * 0.75, "pressing forward while reversing brakes");
  assert.equal(brakeForceFor(spec, { driver: false, speed: 5 }), spec.coastBrake, "empty vehicle rolls to a stop");
  assert.equal(brakeForceFor(spec, { driver: true, speed: 0 }), spec.idleBrake, "idle hold");
  assert.equal(brakeForceFor(spec, { driver: true, gas: 1, speed: 5 }), 0, "no braking under throttle");
});

test("steering limit shrinks with speed; wet roads reduce grip", () => {
  const spec = VEHICLE_SPECS.car;
  const s0 = steerLimit(spec, 0);
  const sHigh = steerLimit(spec, spec.maxSpeed);
  const sOver = steerLimit(spec, spec.maxSpeed * 5);
  assert.equal(s0, spec.steerMax);
  assert.ok(sHigh < s0 && sHigh > 0);
  assert.ok(Math.abs(sHigh - spec.steerMax * spec.steerHighSpeed) < 1e-9);
  assert.ok(Math.abs(sOver - sHigh) < 1e-9, "clamped beyond top speed");
  assert.equal(steerLimit(spec, -spec.maxSpeed), sHigh, "uses speed magnitude");

  assert.equal(wheelFriction(spec, 0), spec.grip);
  assert.ok(wheelFriction(spec, 1) < spec.grip && wheelFriction(spec, 1) > 0);
  assert.ok(Math.abs(wheelFriction(spec, 1) - spec.grip * spec.wetGrip) < 1e-9);
  assert.equal(wheelFriction(spec, 5), wheelFriction(spec, 1), "clamped");
});

test("exit safety, km/h and gear labels", () => {
  assert.equal(canExitVehicle(0), true);
  assert.equal(canExitVehicle(EXIT_MAX_SPEED), true);
  assert.equal(canExitVehicle(EXIT_MAX_SPEED + 0.01), false);
  assert.equal(canExitVehicle(-EXIT_MAX_SPEED - 0.01), false);
  assert.equal(kmh(10), 36);
  assert.equal(kmh(-10), 36);
  assert.equal(gearLabel(-1), "R");
  assert.equal(gearLabel(0), "P");
  assert.equal(gearLabel(5), "D1");
  assert.equal(gearLabel(15), "D3");
  assert.equal(gearLabel(30), "D5");
});

test("fallback integration: accelerates to top speed, brakes, coasts, respects wrecked power", () => {
  const spec = VEHICLE_SPECS.car;
  const dt = 1 / 60;
  let v = 0;
  for (let i = 0; i < 60 * 20; i++) v = fallbackSpeedStep(spec, v, { gas: 1, driver: true, power: 1 }, dt);
  assert.ok(v > spec.maxSpeed * 0.95 && v <= spec.maxSpeed, `reaches near top speed, got ${v}`);
  // braking
  let vb = v;
  for (let i = 0; i < 60; i++) vb = fallbackSpeedStep(spec, vb, { brake: true, driver: true }, dt);
  assert.ok(vb < v * 0.2, "brakes strongly within 1 s");
  // empty vehicle coasts down
  let vc = 10;
  for (let i = 0; i < 60; i++) vc = fallbackSpeedStep(spec, vc, { driver: false }, dt);
  assert.ok(vc < 10 && vc > 0, "coasts down without a driver");
  // reverse
  let vr = 0;
  for (let i = 0; i < 60 * 5; i++) vr = fallbackSpeedStep(spec, vr, { rev: 1, driver: true, power: 1 }, dt);
  assert.ok(vr < 0 && vr >= -spec.maxReverse, `reverses to its limit, got ${vr}`);
  // wrecked: no acceleration
  let vw = 0;
  for (let i = 0; i < 120; i++) vw = fallbackSpeedStep(spec, vw, { gas: 1, driver: true, power: 0 }, dt);
  assert.ok(vw < 0.1, "wrecked car does not accelerate");
});

test("prototype wires spec-driven vehicles, close camera, safe exit and prop materials", () => {
  const html = read("Prototype/index.html");
  const physics = read("Prototype/js/physics.js");
  assert.match(html, /from '\.\/js\/vehiclePhysics\.js'/);
  assert.match(html, /calcEngineForce\(spec, \{ gas, rev, speed: v\.speed, power \}\)/);
  assert.match(html, /brakeForceFor\(spec,/);
  assert.match(html, /steerLimit\(spec, v\.speed\)/);
  assert.match(html, /wheelFriction\(spec, G\.wetness\)/);
  assert.match(html, /fallbackSpeedStep\(spec, v\.speed/, "fallback uses shared spec");
  assert.match(html, /canExitVehicle\(v\.speed\)/, "exit speed check");
  assert.match(html, /vehicleCamClose/, "close vehicle camera");
  assert.match(html, /Safety net: if physics ever pushes a vehicle under the terrain/);
  assert.match(html, /v\.health <= 0 && !v\._wrecked/, "wrecked state");
  assert.match(html, /w\.steerPivot\.rotation\.y = \(i < \(isCar \? 2 : 1\)\)/, "fallback front wheel steering");
  assert.match(html, /__BLOODWORLD_ENTER_VEHICLE__/, "test hook for entering a vehicle");
  assert.match(physics, /import \{ VEHICLE_SPECS \} from '\.\/vehiclePhysics\.js'/, "rig uses shared specs");
  assert.match(physics, /spec\.suspensionStiffness/, "suspension from spec");
  assert.match(physics, /spec\.grip/, "grip from spec");
  assert.match(physics, /setWheelSideFrictionStiffness\(i, 1\.5\)/, "side friction tuned");
  assert.match(physics, /setLinearDamping\(0\.08\)\.setAngularDamping\(0\.22\)/, "prop damping");
});
