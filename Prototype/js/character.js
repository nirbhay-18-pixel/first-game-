// BLOODWORLD — Sculpted articulated humanoid rig (procedural placeholder until licensed Mixamo/glTF mesh is supplied).
// Uses rounded capsule/tapered limbs, knees/elbows, utility jacket, collar, belt, canvas backpack, head/neck/hair & boots.
import * as THREE from 'three';

export function makeCharacter(TEX, { shirt = 0x315c8c, skin = 0xd69f74, pants = 0x2c323a, hair = 0x2a1f17, backpack = false, scale = 1 } = {}) {
  const g = new THREE.Group();
  const mat = (c, r = 0.8, m = 0.04) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

  // Soft contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: TEX.shadowBlob, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; g.add(shadow);

  // Pelvis / Hips pivot
  const hips = new THREE.Group(); hips.position.y = 0.92; g.add(hips);
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.14, 6, 10), mat(pants, 0.88));
  pelvis.rotation.z = Math.PI / 2; pelvis.castShadow = true; hips.add(pelvis);
  // Tactical utility belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.25), mat(0x2a221c, 0.72, 0.15));
  belt.position.y = 0.08; hips.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), mat(0x8e8674, 0.35, 0.8));
  buckle.position.set(0, 0.08, 0.13); hips.add(buckle);

  // Torso / Jacket with shoulders & collar
  const torso = new THREE.Group(); torso.position.y = 0.1; hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.32, 8, 12), mat(shirt, 0.78));
  chest.scale.set(1.16, 1.0, 0.72); chest.position.y = 0.28; chest.castShadow = chest.receiveShadow = true; torso.add(chest);
  // Utility vest panel
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.25), mat(0x3f4338, 0.9));
  vest.position.y = 0.26; vest.castShadow = true; torso.add(vest);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.1, 10), mat(0xd8dde4, 0.85));
  collar.position.y = 0.56; torso.add(collar);

  // Canvas backpack with top flap, side pocket & chest straps
  if (backpack) {
    const packMat = mat(0x6e5a3e, 0.92);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.18), packMat);
    pack.position.set(0, 0.3, -0.2); pack.castShadow = true; torso.add(pack);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.2), mat(0x52422d, 0.94));
    flap.position.set(0, 0.47, -0.21); torso.add(flap);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 8), mat(0x4b5c42, 0.92));
    bedroll.rotation.z = Math.PI / 2; bedroll.position.set(0, 0.54, -0.2); torso.add(bedroll);
    for (const sx of [-0.12, 0.12]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.04), mat(0x352a1e, 0.92));
      strap.position.set(sx, 0.3, 0.125); torso.add(strap);
    }
  }

  // Neck + contoured head + hair / cap
  const headGroup = new THREE.Group(); headGroup.position.y = 0.62; torso.add(headGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 8), mat(skin, 0.72));
  neck.position.y = 0.02; headGroup.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), mat(skin, 0.7));
  head.scale.set(0.92, 1.06, 0.98); head.position.y = 0.18; head.castShadow = true; headGroup.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(hair, 0.92));
  hairCap.scale.set(0.94, 1.04, 1.02); hairCap.position.set(0, 0.2, -0.012); headGroup.add(hairCap);
  if (backpack) {
    // Player field cap with brim for recognizable silhouette from behind & front
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 10, 1, false, -Math.PI * 0.4, Math.PI * 0.8), mat(0x383e32, 0.88));
    brim.position.set(0, 0.25, 0.08); headGroup.add(brim);
  }

  // Articulated arm builder (shoulder -> upper arm -> elbow -> forearm -> hand)
  function mkArm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.265, 0.49, 0); torso.add(sh);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 6, 8), mat(shirt, 0.82));
    upper.position.y = -0.14; upper.castShadow = true; sh.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.28; sh.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.20, 6, 8), mat(skin, 0.74));
    fore.position.y = -0.13; fore.castShadow = true; elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), mat(skin, 0.72));
    hand.position.y = -0.26; elbow.add(hand);
    return { sh, elbow };
  }

  // Articulated leg builder (hip -> thigh -> knee -> shin -> boot)
  function mkLeg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.11, -0.04, 0); hips.add(hip);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 6, 10), mat(pants, 0.88));
    thigh.position.y = -0.21; thigh.castShadow = true; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 6, 10), mat(pants, 0.88));
    shin.position.y = -0.19; shin.castShadow = true; knee.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.11, 0.24), mat(0x23201c, 0.85));
    boot.position.set(0, -0.39, 0.045); boot.castShadow = true; knee.add(boot);
    return { hip, knee };
  }

  const armL = mkArm(-1), armR = mkArm(1);
  const legL = mkLeg(-1), legR = mkLeg(1);

  g.scale.setScalar(scale);
  g.userData = { hips, torso, headGroup, armL, armR, legL, legR, shadow };
  return g;
}

export function animateCharacter(obj, { phase = 0, speedRatio = 0, crouch = false, crouchBlend = null, swim = false, airborne = false, landDip = 0, time = 0 } = {}) {
  const u = obj.userData; if (!u || !u.legL) return;
  const amp = swim ? 0.58 : (speedRatio > 0.02 ? (crouch ? 0.42 : 0.35 + speedRatio * 0.6) : 0);
  const s = Math.sin(phase) * amp;
  const c = Math.cos(phase) * amp;

  if (airborne && !swim) {
    u.legL.hip.rotation.x = -0.45; u.legL.knee.rotation.x = 0.65;
    u.legR.hip.rotation.x = 0.25; u.legR.knee.rotation.x = 0.4;
    u.armL.sh.rotation.x = -0.65; u.armR.sh.rotation.x = -0.65;
    u.armL.elbow.rotation.x = -0.4; u.armR.elbow.rotation.x = -0.4;
    u.hips.position.y = 0.92;
    u.torso.rotation.x = 0.12;
  } else if (swim) {
    u.torso.rotation.x = 1.05;
    u.hips.position.y = 0.86 + Math.sin(time * 3.0) * 0.04;
    u.legL.hip.rotation.x = s * 0.5; u.legR.hip.rotation.x = -s * 0.5;
    u.legL.knee.rotation.x = 0.2; u.legR.knee.rotation.x = 0.2;
    u.armL.sh.rotation.x = -1.6 + s * 0.9; u.armR.sh.rotation.x = -1.6 - s * 0.9;
    u.armL.elbow.rotation.x = -0.4; u.armR.elbow.rotation.x = -0.4;
  } else if (crouch) {
    u.hips.position.y = 0.64 + Math.abs(c) * 0.03;
    u.torso.rotation.x = 0.32;
    u.legL.hip.rotation.x = -0.78 + s * 0.7; u.legL.knee.rotation.x = 1.15 - s * 0.35;
    u.legR.hip.rotation.x = -0.78 - s * 0.7; u.legR.knee.rotation.x = 1.15 + s * 0.35;
    u.armL.sh.rotation.x = -s * 0.55; u.armR.sh.rotation.x = s * 0.55;
    u.armL.elbow.rotation.x = -0.5; u.armR.elbow.rotation.x = -0.5;
  } else {
    const breath = Math.sin(time * 2.1) * 0.015;
    u.hips.position.y = 0.92 + Math.abs(Math.sin(phase)) * 0.055 * speedRatio + breath * (1 - speedRatio);
    u.torso.rotation.x = speedRatio * 0.14;
    u.legL.hip.rotation.x = s; u.legR.hip.rotation.x = -s;
    u.legL.knee.rotation.x = Math.max(0, -s * 0.85);
    u.legR.knee.rotation.x = Math.max(0, s * 0.85);
    u.armL.sh.rotation.x = -s * 0.78; u.armR.sh.rotation.x = s * 0.78;
    u.armL.elbow.rotation.x = -0.18 - Math.max(0, s * 0.55);
    u.armR.elbow.rotation.x = -0.18 - Math.max(0, -s * 0.55);
  }
  // Smooth crouch transition: pull hips/torso toward the crouch pose as the blend rises
  const cb = typeof crouchBlend === 'number' ? Math.max(0, Math.min(1, crouchBlend)) : (crouch ? 1 : 0);
  if (cb > 0 && !swim) {
    const targetHip = 0.64 + Math.abs(c) * 0.03;
    u.hips.position.y = u.hips.position.y + (targetHip - u.hips.position.y) * cb;
    u.torso.rotation.x = u.torso.rotation.x + (0.32 - u.torso.rotation.x) * cb;
  }
  // Landing dip: brief knee bend when touching down
  if (landDip > 0.001 && !swim) {
    u.hips.position.y -= landDip * 0.2;
    u.torso.rotation.x += landDip * 0.16;
  }
}
