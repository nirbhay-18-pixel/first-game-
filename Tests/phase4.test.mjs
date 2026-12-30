// Phase C tests: advanced player rules (crouch capsule, movement, jump, FOV, first-person aim).
// Run: node --test Tests/phase4.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  PLAYER, approach, capsuleCenterHeight, capsuleHalfHeight, eyeHeight, moveSpeed,
  accelerateSpeed, sprintFov, canJump, jumpCutVelocity, landingDip, aimDirection, pickAimTarget,
} from "../Prototype/js/player.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("crouch capsule: half-height, centre and eye height blend smoothly between stand and crouch", () => {
  assert.ok(Math.abs(capsuleHalfHeight(0) - PLAYER.capsuleHalfHeight) < 1e-9);
  assert.ok(Math.abs(capsuleHalfHeight(1) - PLAYER.crouchHalfHeight) < 1e-9);
  assert.ok(capsuleHalfHeight(0.5) < capsuleHalfHeight(0) && capsuleHalfHeight(0.5) > capsuleHalfHeight(1));
  // total height stand = 2*(0.55+0.36) = 1.82, crouch = 2*(0.22+0.36) = 1.16
  assert.ok(Math.abs((PLAYER.capsuleHalfHeight + PLAYER.capsuleRadius) * 2 - 1.82) < 1e-9);
  assert.ok(Math.abs((PLAYER.crouchHalfHeight + PLAYER.capsuleRadius) * 2 - 1.16) < 1e-9);
  assert.ok(Math.abs(capsuleCenterHeight(0) - 0.91) < 1e-9);
  assert.ok(Math.abs(capsuleCenterHeight(1) - 0.58) < 1e-9);
  assert.ok(capsuleCenterHeight(0.5) < capsuleCenterHeight(0));
  assert.equal(eyeHeight(0), PLAYER.eyeStand);
  assert.equal(eyeHeight(1), PLAYER.eyeCrouch);
  // clamped outside 0..1
  assert.ok(Math.abs(capsuleHalfHeight(-1) - PLAYER.capsuleHalfHeight) < 1e-9);
  assert.ok(Math.abs(capsuleHalfHeight(5) - PLAYER.crouchHalfHeight) < 1e-9);
});

test("movement speeds: sprint > walk > crouch; backpedal and strafe are slower", () => {
  assert.ok(moveSpeed({ sprint: true }) > moveSpeed({}) && moveSpeed({}) > moveSpeed({ crouch: true }));
  assert.equal(moveSpeed({}), PLAYER.walkSpeed);
  assert.equal(moveSpeed({ sprint: true }), PLAYER.sprintSpeed);
  assert.equal(moveSpeed({ crouch: true }), PLAYER.crouchSpeed);
  assert.equal(moveSpeed({ swim: true }), PLAYER.swimSpeed);
  assert.ok(moveSpeed({ backpedal: true }) < PLAYER.walkSpeed);
  assert.ok(moveSpeed({ strafe: true }) < PLAYER.walkSpeed);
  // crouch overrides sprint
  assert.equal(moveSpeed({ crouch: true, sprint: true }), PLAYER.crouchSpeed);
});

test("acceleration: reaches target quickly on ground, stays limited in air, decelerates to rest", () => {
  let v = 0;
  for (let i = 0; i < 60; i++) v = accelerateSpeed(v, PLAYER.walkSpeed, 1 / 60, { grounded: true });
  assert.equal(v, PLAYER.walkSpeed, "reaches walk speed within 1 s");
  let air = 0;
  air = accelerateSpeed(air, PLAYER.sprintSpeed, 1 / 60, { grounded: false });
  assert.ok(air > 0 && air < 0.2, "air acceleration is slow");
  let dec = PLAYER.sprintSpeed;
  dec = accelerateSpeed(dec, 0, 1 / 60, { grounded: true });
  assert.ok(dec < PLAYER.sprintSpeed && dec > PLAYER.sprintSpeed - 0.51, "ground deceleration is strong");
  const airDec = accelerateSpeed(PLAYER.sprintSpeed, 0, 1 / 60, { grounded: false });
  assert.ok(airDec > dec, "air deceleration is gentler");
  // sprint accel is faster than walk accel
  assert.ok(accelerateSpeed(0, 8, 0.01, { sprint: true }) > accelerateSpeed(0, 8, 0.01, {}));
});

test("jump: coyote time, jump buffer, swim block, early release cut", () => {
  assert.equal(canJump({ grounded: true, coyote: 0, jumpBuffer: 0.1 }), true);
  assert.equal(canJump({ grounded: false, coyote: 0.05, jumpBuffer: 0.1 }), true, "coyote window allows late jump");
  assert.equal(canJump({ grounded: false, coyote: 0, jumpBuffer: 0.1 }), false);
  assert.equal(canJump({ grounded: true, coyote: 0, jumpBuffer: 0 }), false, "no buffered press, no jump");
  assert.equal(canJump({ grounded: true, coyote: 0, jumpBuffer: 0.1, swim: true }), false, "cannot jump while swimming");
  assert.equal(jumpCutVelocity(6.6, true, true), 6.6, "holding jump keeps full height");
  assert.ok(jumpCutVelocity(6.6, true, false) < 6.6, "releasing early cuts the jump");
  assert.equal(jumpCutVelocity(1.5, true, false), 1.5, "no cut at low upward speed");
  assert.equal(jumpCutVelocity(-5, true, false), -5, "falling is never cut");
});

test("landing dip scales with impact speed and sprint FOV kicks in", () => {
  assert.equal(landingDip(-3), 0);
  assert.equal(landingDip(-4), 0);
  assert.ok(landingDip(-8) > 0 && landingDip(-16) > landingDip(-8));
  assert.equal(landingDip(-60), 1, "capped at 1");
  assert.equal(landingDip(-12), landingDip(12), "uses speed magnitude");
  assert.equal(sprintFov(60, 0), 60);
  assert.equal(sprintFov(60, 1), 60 + PLAYER.sprintFovKick);
  assert.ok(sprintFov(60, 0.5) > 60 && sprintFov(60, 0.5) < 68);
});

test("approach moves toward the target without overshoot", () => {
  assert.equal(approach(0, 1, 0.3), 0.3);
  assert.equal(approach(0.9, 1, 0.3), 1);
  assert.equal(approach(1, 0, 0.3), 0.7);
  assert.equal(approach(0.1, 0, 0.3), 0);
});

test("first-person aim: direction is unit length and targets on the ray are picked", () => {
  const d = aimDirection(0, 0);
  assert.ok(Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9 && Math.abs(d.z + 1) < 1e-9, "yaw 0 looks along -Z");
  const d2 = aimDirection(-Math.PI / 2, 0);
  assert.ok(Math.abs(d2.x - 1) < 1e-9, "yaw -PI/2 looks along +X");
  for (const [yaw, pitch] of [[0.7, -0.4], [2.4, 0.9], [-1.1, 0.25]]) {
    const v = aimDirection(yaw, pitch);
    assert.ok(Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-9, "unit vector");
  }
  const up = aimDirection(0, -0.5);
  assert.ok(up.y > 0, "negative pitch looks up in first person");
  // pitch and yaw can't both be zero and still look down: check sign convention
  const down = aimDirection(0, 0.5);
  assert.ok(down.y < 0, "positive pitch looks down");

  const origin = { x: 0, y: 1.6, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  const targets = [
    { ref: "behind", x: 0, y: 1.3, z: 3, radius: 1.2 },
    { ref: "far", x: 0.2, y: 1.3, z: -12, radius: 1.2 },
    { ref: "side", x: 4, y: 1.3, z: -2, radius: 1.2 },
    { ref: "near", x: 0.1, y: 1.2, z: -2.5, radius: 1.2 },
    { ref: "mid", x: 0, y: 1.5, z: -4, radius: 1.2 },
  ];
  const hit = pickAimTarget(origin, dir, { maxDist: 6.5, targets });
  assert.ok(hit, "a target was found");
  assert.equal(hit.ref, "near", "nearest on-ray target wins");
  assert.ok(hit.along > 2 && hit.along < 3);
  assert.equal(pickAimTarget(origin, dir, { maxDist: 6.5, targets: targets.filter(t => t.ref !== "near" && t.ref !== "mid") }), null, "off-axis and far targets ignored");
  const sideHit = pickAimTarget(origin, dir, { maxDist: 6.5, targets: [{ ref: "vehicle", x: 1.4, y: 0.8, z: -2, radius: 2.1 }] });
  assert.equal(sideHit.ref, "vehicle", "wider vehicle radius is respected");
});

test("prototype wires crouch blend, capsule resize, FOV, camera blend, crosshair and FP aim", () => {
  const html = read("Prototype/index.html");
  const physics = read("Prototype/js/physics.js");
  const character = read("Prototype/js/character.js");
  assert.match(html, /from '\.\/js\/player\.js'/, "player module imported");
  assert.match(html, /s\.crouchBlend = approach\(/, "smooth crouch blend");
  assert.match(html, /playerPhys\.setCapsuleHalfHeight\(capsuleHalfHeight\(s\.crouchBlend\)\)/, "capsule resized each step");
  assert.match(html, /playerPhys\.hasHeadroom\(\)/, "headroom check before standing");
  assert.match(html, /sprintFov\(PLAYER\.baseFov/, "sprint FOV wired");
  assert.match(html, /camera\.updateProjectionMatrix\(\)/, "projection updated on FOV change");
  assert.match(html, /fpBlend = approach\(fpBlend/, "smooth first/third person blend");
  assert.match(html, /pickAimTarget\(/, "first-person aim in interaction");
  assert.match(html, /id="crosshair"/, "crosshair element");
  assert.match(html, /canJump\(/, "coyote/buffer jump");
  assert.match(html, /jumpCutVelocity\(/, "variable jump height");
  assert.match(html, /landingDip\(fallSpeed\)/, "landing dip wired");
  assert.match(physics, /setCapsuleHalfHeight/, "Rapier capsule resize helper");
  assert.match(physics, /col\.setHalfHeight\(h\)/, "Rapier collider half-height update");
  assert.match(physics, /world\.castRay\(ray, 1\.34/, "headroom raycast");
  assert.match(character, /crouchBlend/, "character rig accepts crouch blend");
  assert.match(character, /landDip/, "character rig accepts landing dip");
});
