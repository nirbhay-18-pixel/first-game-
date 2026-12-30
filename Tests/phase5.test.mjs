// Phase D tests: modular weapon rules, hit detection, reloading, recoil spread, wall occlusion.
// Run: node --test Tests/phase5.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  WEAPONS, WEAPON_ORDER, HEADSHOT_MULT, BODY_MULT, makeWeaponState, createLoadout, activeWeapon,
  switchWeapon, tickWeapons, startReload, fireWeapon, resupplyAmmo, spreadDirection, hitscan,
  hitDamage, rayBoxes2D, applyDamage, isDry,
} from "../Prototype/js/weapons.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("weapon definitions are complete and original", () => {
  for (const id of WEAPON_ORDER) {
    const d = WEAPONS[id];
    assert.ok(d.name && d.damage > 0 && d.fireRate > 0 && d.magazine > 0 && d.reserve > 0 && d.reloadTime > 0 && d.range > 0);
  }
  assert.ok(WEAPONS.rifle.fireRate > WEAPONS.pistol.fireRate, "rifle fires faster");
  assert.ok(WEAPONS.pistol.damage > WEAPONS.rifle.damage, "pistol hits harder per shot");
  assert.ok(WEAPONS.rifle.spread > WEAPONS.pistol.spread);
});

test("loadout: starts with pistol, switches weapons, cancels reload on switch", () => {
  const lo = createLoadout();
  assert.equal(lo.slots.length, 2);
  assert.equal(activeWeapon(lo).id, "pistol");
  assert.equal(activeWeapon(lo).mag, WEAPONS.pistol.magazine);
  assert.equal(activeWeapon(lo).reserve, WEAPONS.pistol.reserve);
  assert.equal(switchWeapon(lo, 1), true);
  assert.equal(activeWeapon(lo).id, "rifle");
  assert.equal(switchWeapon(lo, 1), false, "already active");
  assert.equal(switchWeapon(lo, 5), false, "invalid slot");
  assert.equal(startReload(activeWeapon(lo)), false, "full magazine cannot reload");
  activeWeapon(lo).mag = 5;
  assert.equal(startReload(activeWeapon(lo)), true);
  assert.equal(switchWeapon(lo, 0), true);
  assert.equal(lo.slots[1].reloading, false, "reload cancelled on switch");
});

test("fire, cooldown, empty magazine and reload flow", () => {
  const lo = createLoadout();
  const w = activeWeapon(lo);
  const first = fireWeapon(w);
  assert.equal(first.fired, true);
  assert.equal(first.damage, WEAPONS.pistol.damage);
  assert.equal(w.mag, WEAPONS.pistol.magazine - 1);
  assert.equal(w.shots, 1);
  assert.equal(fireWeapon(w).fired, false, "cooldown blocks next shot");
  assert.equal(fireWeapon(w).reason, "cooldown");
  tickWeapons(lo, 1 / WEAPONS.pistol.fireRate);
  assert.equal(fireWeapon(w).fired, true, "can fire after cooldown");

  // empty the magazine
  w.mag = 0;
  w.cooldown = 0;
  const empty = fireWeapon(w);
  assert.equal(empty.fired, false);
  assert.equal(empty.reason, "empty");
  assert.equal(isDry(w), false, "still has reserve");

  // reload takes reloadTime, then refills from reserve
  const reserveBefore = w.reserve;
  assert.equal(startReload(w), true);
  assert.equal(fireWeapon(w).reason, "reloading", "cannot fire while reloading");
  tickWeapons(lo, WEAPONS.pistol.reloadTime - 0.05);
  assert.equal(w.reloading, true);
  assert.equal(w.mag, 0);
  const finished = tickWeapons(lo, 0.1);
  assert.equal(finished, true);
  assert.equal(w.reloading, false);
  assert.equal(w.mag, WEAPONS.pistol.magazine - 0);
  assert.equal(w.reserve, reserveBefore - WEAPONS.pistol.magazine);

  // partial reload when reserve is small
  w.mag = 2; w.reserve = 3;
  startReload(w);
  tickWeapons(lo, 10);
  assert.equal(w.mag, 5);
  assert.equal(w.reserve, 0);
  // dry when both empty
  w.mag = 0;
  assert.equal(isDry(w), true);
  assert.equal(startReload(w), false, "no reserve to reload from");
});

test("resupply restores reserves, capped at full", () => {
  const lo = createLoadout();
  lo.slots[0].reserve = 0; lo.slots[1].reserve = 10;
  const added = resupplyAmmo(lo, 1.0);
  assert.equal(lo.slots[0].reserve, WEAPONS.pistol.reserve);
  assert.equal(lo.slots[1].reserve, WEAPONS.rifle.reserve);
  assert.equal(added, WEAPONS.pistol.reserve + (WEAPONS.rifle.reserve - 10));
  assert.equal(resupplyAmmo(lo, 1.0), 0, "full reserves add nothing");
  lo.slots[0].reserve = 0;
  resupplyAmmo(lo, 0.5);
  assert.equal(lo.slots[0].reserve, Math.floor(WEAPONS.pistol.reserve * 0.5));
});

test("spread direction stays a unit vector inside the spread cone", () => {
  const base = { x: 0, y: 0, z: -1 };
  const straight = spreadDirection(base, 0, 0.9, 0.1);
  assert.deepEqual(straight, base);
  let maxAngle = 0;
  for (let i = 0; i < 40; i++) {
    const d = spreadDirection(base, 0.05, i / 40, ((i * 7) % 40) / 40);
    const len = Math.hypot(d.x, d.y, d.z);
    assert.ok(Math.abs(len - 1) < 1e-9, "unit length");
    assert.ok(d.z < 0, "still points forward");
    const angle = Math.acos(Math.max(-1, Math.min(1, -d.z)));
    maxAngle = Math.max(maxAngle, angle);
  }
  assert.ok(maxAngle <= 0.05 * Math.SQRT2 + 1e-6, `spread stays in cone, max angle ${maxAngle}`);
  assert.ok(maxAngle > 0.01, "spread actually deviates");
  // straight up still works (fallback basis)
  const up = spreadDirection({ x: 0, y: 1, z: 0 }, 0.02, 0.9, 0.9);
  assert.ok(Math.abs(Math.hypot(up.x, up.y, up.z) - 1) < 1e-9);
});

test("hitscan picks the nearest sphere in range and respects max distance", () => {
  const origin = { x: 0, y: 1.6, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  const spheres = [
    { name: "far", x: 0, y: 1.6, z: -20, radius: 0.5 },
    { name: "near", x: 0, y: 1.6, z: -8, radius: 0.5 },
    { name: "side", x: 3, y: 1.6, z: -5, radius: 0.5 },
    { name: "behind", x: 0, y: 1.6, z: 5, radius: 0.5 },
  ];
  const hit = hitscan(origin, dir, spheres, 100);
  assert.ok(hit);
  assert.equal(hit.sphere.name, "near");
  assert.ok(Math.abs(hit.dist - 7.5) < 1e-9, "first sphere surface at 7.5 m");
  assert.ok(Math.abs(hit.point.z - -7.5) < 1e-9);
  assert.equal(hitscan(origin, dir, spheres, 6), null, "out of range");
  assert.equal(hitscan(origin, dir, [], 100), null, "empty list");
  assert.equal(hitscan(origin, dir, [{ x: 0.6, y: 1.6, z: -5, radius: 0.5 }], 100), null, "grazes outside radius");
});

test("damage: headshot multiplier and player damage clamp", () => {
  assert.equal(HEADSHOT_MULT, 2);
  assert.equal(BODY_MULT, 1);
  assert.equal(hitDamage(34, BODY_MULT), 34);
  assert.equal(hitDamage(34, HEADSHOT_MULT), 68);
  assert.equal(hitDamage(24, HEADSHOT_MULT), 48);
  assert.ok(hitDamage(10, 0) >= 1, "minimum 1 damage");
  assert.equal(applyDamage(100, 30), 70);
  assert.equal(applyDamage(10, 50), 0, "clamped at 0");
  assert.equal(applyDamage(50, -20), 50, "negative damage ignored");
  assert.equal(applyDamage(200, 10), 100, "capped at 100");
});

test("2D wall occlusion stops bullets at building boxes", () => {
  const boxes = [{ x: 0, z: -10, hx: 2, hz: 2 }, { x: 10, z: 0, hx: 1, hz: 1 }];
  const d = rayBoxes2D(0, 0, 0, -1, boxes, 100);
  assert.ok(Math.abs(d - 8) < 1e-9, "hits near face at 8 m");
  assert.equal(rayBoxes2D(5, 0, 0, -1, boxes, 100), Infinity, "misses both boxes");
  assert.equal(rayBoxes2D(0, 0, 0, -1, boxes, 5), Infinity, "wall beyond max range ignored");
  assert.equal(rayBoxes2D(0, -20, 0, -1, boxes, 100), Infinity, "box behind the ray ignored");
  const dSide = rayBoxes2D(0, 0, 1, 0, boxes, 100);
  assert.ok(Math.abs(dSide - 9) < 1e-9, "second box at x=9");
  // diagonal ray toward a box placed on the diagonal path
  const diagBoxes = [{ x: 5, z: -5, hx: 1, hz: 1 }];
  const dDiag = rayBoxes2D(0, 0, 0.7071, -0.7071, diagBoxes, 100);
  assert.ok(dDiag > 5.5 && dDiag < 6.0, `diagonal enters the box face at ~5.66 m, got ${dDiag}`);
  assert.equal(rayBoxes2D(0, 0, 0.7071, -0.7071, boxes, 100), Infinity, "diagonal misses the two off-path boxes");
});

test("prototype wires modular weapons, targets, viewmodel and HUD", () => {
  const html = read("Prototype/index.html");
  const targets = read("Prototype/js/targets.js");
  const vm = read("Prototype/js/viewmodel.js");
  assert.match(html, /from '\.\/js\/weapons\.js'/);
  assert.match(html, /from '\.\/js\/targets\.js'/);
  assert.match(html, /from '\.\/js\/viewmodel\.js'/);
  assert.match(html, /function fireCurrentWeapon\(\)/);
  assert.match(html, /pointerup[\s\S]{0,900}fireCurrentWeapon\(\)/, "short click fires the weapon");
  assert.match(html, /e\.code === 'Digit1'\) selectWeaponSlot\(0\)/);
  assert.match(html, /e\.code === 'Digit2'\) selectWeaponSlot\(1\)/);
  assert.match(html, /e\.code === 'KeyR'\) reloadWeapon\(\)/);
  assert.match(html, /tickWeapons\(loadout, dtFixed\)/);
  assert.match(html, /rayBoxes2D\(/);
  assert.match(html, /applyImpulse/, "bullets push physics props");
  assert.match(html, /id="weaponHud"/);
  assert.match(html, /id="hitmarker"/);
  assert.match(html, /id="damageFlash"/);
  assert.match(html, /it\.kind === 'ammo'/, "ammo resupply interaction");
  assert.match(targets, /kind: 'ammo'/, "ammo crate interactable");
  assert.match(html, /npc\.startle|startle/, "NPC startle reaction");
  assert.match(html, /__BLOODWORLD_FIRE__/);
  assert.match(targets, /buildTrainingTargets/);
  assert.match(html, /s\.target\.respawn = 6/, "downed targets respawn");
  assert.match(targets, /t\.respawn -= dt/, "target respawn timer ticks");
  assert.match(targets, /name: 'head'/, "head hit part");
  assert.match(vm, /createWeaponViewModels/);
  assert.match(vm, /triggerKick/, "viewmodel recoil kick");
});
