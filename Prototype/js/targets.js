// BLOODWORLD — Phase D training targets (shootable, respawning) and the ammo supply crate.
// Simple procedural robots: steel post, torso plate, head. Hit parts are exposed in world
// coordinates so the weapon hitscan can test them. Original geometry, no external assets.
import * as THREE from 'three';

export function buildTrainingTargets(scene, { toThree, groundYAt, originM, dirM, sideM }) {
  const targets = [];
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.45, metalness: 0.35 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xe25343, roughness: 0.6, metalness: 0.1 });

  // Four bots in front of the player spawn at the city plaza edge
  const layout = [
    { d: 9, s: -3.5 }, { d: 12, s: 0.5 }, { d: 10, s: 4.0 }, { d: 16, s: 2.0 },
  ];
  layout.forEach((L, i) => {
    const mx = originM[0] + dirM[0] * L.d + sideM[0] * L.s;
    const mz = originM[1] + dirM[1] * L.d + sideM[1] * L.s;
    const gy = groundYAt(mx, mz);
    const tp = toThree(mx, mz);
    const plateMat = ringMat.clone();
    const g = new THREE.Group();
    g.position.set(tp.x, gy, tp.z);
    g.rotation.y = Math.atan2(toThree(originM[0], originM[1]).x - tp.x, toThree(originM[0], originM[1]).z - tp.z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 12), postMat);
    base.position.y = 0.08; base.castShadow = base.receiveShadow = true; g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.75, 8), postMat);
    post.position.y = 0.52; post.castShadow = true; g.add(post);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 0.26), plateMat);
    torso.position.y = 1.32; torso.castShadow = torso.receiveShadow = true; g.add(torso);
    const chestTarget = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: 0xfff1d0 }));
    chestTarget.position.set(0, 1.42, 0.135); g.add(chestTarget);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 8), postMat);
    neck.position.y = 1.82; g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), headMat);
    head.position.y = 2.04; head.castShadow = true; g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.06), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    visor.position.set(0, 2.06, 0.2); g.add(visor);
    scene.add(g);

    targets.push({
      id: i, kind: 'target', mesh: g, baseY: gy,
      x: tp.x, y: gy, z: tp.z,          // three coordinates (ground point)
      health: 100, maxHealth: 100, alive: true, respawn: 0, hitFlash: 0, wobble: 0, hits: 0, kills: 0,
      plateMat,
      parts: [
        { name: 'head', yOff: 2.04, radius: 0.29, mult: 2.0 },
        { name: 'body', yOff: 1.32, radius: 0.48, mult: 1.0 },
      ],
    });
  });

  let group = null;
  function update(dt) {
    for (const t of targets) {
      if (!t.alive) {
        t.respawn -= dt;
        if (t.respawn <= 0) {
          t.alive = true; t.health = t.maxHealth; t.mesh.visible = true;
          t.mesh.rotation.x = 0; t.mesh.position.y = t.baseY;
        }
        continue;
      }
      if (t.hitFlash > 0) {
        t.hitFlash = Math.max(0, t.hitFlash - dt);
        t.plateMat.emissive.setHex(0xff3020);
        t.plateMat.emissiveIntensity = t.hitFlash * 6;
      } else {
        t.plateMat.emissiveIntensity = 0;
      }
      if (t.wobble > 0) {
        t.wobble = Math.max(0, t.wobble - dt * 4.5);
        t.mesh.rotation.x = -Math.sin(t.wobble * 14) * 0.09 * t.wobble;
      }
    }
  }
  return { targets, update };
}

// Ammo resupply crate: a small olive box with a yellow stripe placed near the city props.
export function buildAmmoCrate(scene, { toThree, groundYAt, anchorM, interactables }) {
  const mx = anchorM[0] + 2.5, mz = anchorM[1] - 6.5;
  const gy = groundYAt(mx, mz);
  const tp = toThree(mx, mz);
  const g = new THREE.Group();
  g.position.set(tp.x, gy, tp.z);
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x4d5a3a, roughness: 0.78, metalness: 0.12 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.72), boxMat);
  box.position.y = 0.31; box.castShadow = box.receiveShadow = true; g.add(box);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.77), new THREE.MeshStandardMaterial({ color: 0x2f3824, roughness: 0.8 }));
  lid.position.y = 0.64; g.add(lid);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.735), new THREE.MeshStandardMaterial({ color: 0xe0b23e, roughness: 0.6 }));
  stripe.position.y = 0.36; g.add(stripe);
  scene.add(g);
  const item = { kind: 'ammo', x: mx, z: mz, r: 3.2, label: 'E — Resupply ammo (free)', cooldown: 0, mesh: g };
  interactables.push(item);
  return item;
}
