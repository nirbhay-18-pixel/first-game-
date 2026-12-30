// BLOODWORLD — Phase D first-person weapon viewmodel (procedural, original geometry).
// A small parent group is attached to the camera. Models sit lower-right, kick back on fire,
// and the muzzle flash is a short-lived unlit mesh. Hidden in third person and in vehicles.
import * as THREE from 'three';

export function createWeaponViewModels() {
  const root = new THREE.Group();
  root.visible = false;

  const metal = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.38, metalness: 0.78 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.7, metalness: 0.35 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9, metalness: 0.05 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.95, depthWrite: false });

  function makePistol() {
    const g = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.3), metal);
    slide.position.set(0, 0, -0.06); g.add(slide);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), dark);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.01, -0.24); g.add(barrel);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.2), dark);
    frame.position.set(0, -0.06, -0.02); g.add(frame);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.075), grip);
    handle.position.set(0, -0.15, 0.06); handle.rotation.x = 0.22; g.add(handle);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.03), dark);
    sight.position.set(0, 0.047, -0.19); g.add(sight);
    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), flashMat);
    flash.rotation.x = -Math.PI / 2; flash.position.set(0, 0.01, -0.36); flash.visible = false; g.add(flash);
    g.position.set(0.26, -0.23, -0.5);
    g.rotation.set(0.02, 0.06, 0.02);
    return { g, flash };
  }

  function makeRifle() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.62), metal);
    body.position.set(0, 0, -0.12); g.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.5, 8), dark);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.015, -0.62); g.add(barrel);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.3), grip);
    handguard.position.set(0, -0.005, -0.46); g.add(handguard);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.3), grip);
    stock.position.set(0, -0.02, 0.3); g.add(stock);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.09), dark);
    mag.position.set(0, -0.14, -0.1); mag.rotation.x = -0.18; g.add(mag);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8), dark);
    scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.085, -0.12); g.add(scope);
    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 6), flashMat);
    flash.rotation.x = -Math.PI / 2; flash.position.set(0, 0.015, -0.94); flash.visible = false; g.add(flash);
    g.position.set(0.24, -0.25, -0.42);
    g.rotation.set(0.01, 0.05, 0.02);
    return { g, flash };
  }

  const pistol = makePistol();
  const rifle = makeRifle();
  root.add(pistol.g, rifle.g);
  rifle.g.visible = false;

  let kick = 0, flashT = 0, swayT = 0, bob = 0;
  const basePistol = pistol.g.position.clone(), baseRifle = rifle.g.position.clone();

  return {
    root,
    setWeapon(id) {
      pistol.g.visible = id === 'pistol';
      rifle.g.visible = id === 'rifle';
    },
    triggerKick() { kick = Math.min(1.2, kick + 1.0); flashT = 0.055; },
    update(dt, { speed = 0, grounded = true, reloading = false } = {}) {
      kick = Math.max(0, kick - dt * 9);
      flashT = Math.max(0, flashT - dt);
      swayT += dt;
      const swayX = Math.sin(swayT * 1.7) * 0.004;
      const swayY = Math.cos(swayT * 2.3) * 0.0035;
      bob += dt * (grounded ? speed * 1.6 : 0);
      const bobX = grounded ? Math.sin(bob) * 0.012 * Math.min(1, speed / 5) : 0;
      const bobY = grounded ? Math.abs(Math.cos(bob)) * 0.014 * Math.min(1, speed / 5) : 0;
      for (const [m, base] of [[pistol, basePistol], [rifle, baseRifle]]) {
        if (!m.g.visible) { m.flash.visible = false; continue; }
        m.g.position.set(
          base.x + swayX + bobX,
          base.y + swayY - bobY - (reloading ? 0.14 : 0) - kick * 0.018,
          base.z + kick * 0.07
        );
        m.g.rotation.x = 0.02 + kick * 0.16 + (reloading ? -0.55 : 0);
        m.flash.visible = flashT > 0;
      }
    },
  };
}
