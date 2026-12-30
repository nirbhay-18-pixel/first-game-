// BLOODWORLD — Real Rapier 3D 0.14.0 WASM physics integration!
// Fixed 60 Hz timestep accumulator, exact terrain heightfield, static building/tree/rock/bridge/door colliders,
// KinematicCharacterController (autostep, slope climb, wall slide, pushing dynamic bodies),
// DynamicRayCastVehicleController (mass, suspension springs, wheel raycasts, engine/brake/steer/friction),
// and interactive dynamic rigid-body props (crates, barrels, ball) that can be pushed, picked up, dropped & thrown.
import * as THREE from 'three';
import { VEHICLE_SPECS } from './vehiclePhysics.js';

let RAPIER = null;

export async function initPhysicsWorld({ sizeM, SEG, gridY, bridgeZones, staticBoxes, treeColliders, rockColliders }) {
  // Load vendored @dimforge/rapier3d-compat@0.14.0 ES module (local file, works offline)
  try {
    RAPIER = await import('../vendor/rapier.es.js');
    await RAPIER.init();
  } catch (e) {
    console.warn('Rapier WASM load failed — physics unavailable:', e);
    return null;
  }

  const world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
  world.timestep = 1 / 60;

  // 1) Exact Terrain Heightfield Collider (column-major order: heights[col * (SEG+1) + row])
  const stride = SEG + 1;
  const heights = new Float32Array(stride * stride);
  for (let col = 0; col < stride; col++) {
    for (let row = 0; row < stride; row++) {
      heights[col * stride + row] = gridY[row * stride + col];
    }
  }
  const terrainBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const terrainCol = RAPIER.ColliderDesc.heightfield(SEG, SEG, heights, { x: sizeM, y: 1.0, z: sizeM })
    .setFriction(0.9)
    .setRestitution(0.05);
  world.createCollider(terrainCol, terrainBody);

  // 2) Bridge decks (static rotated boxes so vehicles drive smoothly over the river!)
  for (const b of bridgeZones) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(b.midX, b.deckY - 0.45, b.midZ)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(b.len / 2, 0.45, b.width / 2).setFriction(0.9), rb);
  }

  // 3) Static Buildings (hollow wall slabs for enterable Safehouse!), Fountain, Benches, Plaza Trees
  for (const sb of staticBoxes) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sb.yaw || 0);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(sb.cx, sb.cy, sb.cz).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(sb.hx, sb.hy, sb.hz).setFriction(0.75), rb);
  }

  // 4) Tree trunks & Boulders (cylinder/ball colliders)
  for (const t of treeColliders) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(t.x, t.y + t.h * 0.5, t.z));
    world.createCollider(RAPIER.ColliderDesc.cylinder(t.h * 0.5, Math.max(0.18, t.r)), rb);
  }
  for (const rk of rockColliders) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(rk.x, rk.y, rk.z));
    world.createCollider(RAPIER.ColliderDesc.ball(rk.r).setFriction(0.85), rb);
  }

  // 5) Kinematic Character Controller for player (capsule + wall slide + autostep + dynamic impulse pushing!)
  function createPlayerController(startPos) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(startPos.x, startPos.y + 0.91, startPos.z));
    const col = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.36).setFriction(0.4), rb);
    const cc = world.createCharacterController(0.06);
    cc.setUp({ x: 0, y: 1, z: 0 });
    cc.enableAutostep(0.48, 0.28, true);
    cc.enableSnapToGround(0.35);
    cc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    cc.setMinSlopeSlideAngle((58 * Math.PI) / 180);
    cc.setApplyImpulsesToDynamicBodies(true);
    cc.setCharacterMass(78);
    // Phase C: resize the capsule when crouching (half-height of the cylinder part only)
    function setCapsuleHalfHeight(halfHeight) {
      const h = Math.max(0.1, Math.min(0.6, halfHeight));
      if (Math.abs((col.halfHeight ? col.halfHeight() : h) - h) > 0.002) col.setHalfHeight(h);
    }
    // True when there is room to stand up (no ceiling right above the crouched capsule)
    function hasHeadroom() {
      const t = rb.translation();
      const ray = new RAPIER.Ray({ x: t.x, y: t.y, z: t.z }, { x: 0, y: 1, z: 0 });
      const hit = world.castRay(ray, 1.34, true, undefined, undefined, col, rb);
      return !hit;
    }
    return { rb, col, cc, setCapsuleHalfHeight, hasHeadroom };
  }

  // 6) Dynamic Raycast Vehicle Controller (real mass, spring-damper suspension, steering, brakes, tire friction!)
  function createVehicleRig(kind, pos, yawRad) {
    const isCar = kind === 'car';
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y + (isCar ? 1.15 : 1.05), pos.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setLinearDamping(0.18)
        .setAngularDamping(isCar ? 0.55 : 1.2)
    );
    const chassisCol = RAPIER.ColliderDesc.cuboid(isCar ? 0.95 : 0.26, isCar ? 0.42 : 0.36, isCar ? 2.15 : 1.0)
      .setDensity(isCar ? 380 : 190)
      .setFriction(0.55)
      .setRestitution(0.1);
    const collider = world.createCollider(chassisCol, rb);

    const vc = world.createVehicleController(rb);
    vc.indexUpAxis = 1;
    vc.setIndexForwardAxis = 2; // Rapier 0.14 setter name from official .d.ts!

    const spec = VEHICLE_SPECS[isCar ? 'car' : 'motorcycle'];
    const wRadius = spec.wheelRadius;
    const restLen = spec.restLength;
    const wheelDefs = isCar
      ? [
          { x: 0.95, y: -0.18, z: 1.42, front: true },
          { x: -0.95, y: -0.18, z: 1.42, front: true },
          { x: 0.95, y: -0.18, z: -1.42, front: false },
          { x: -0.95, y: -0.18, z: -1.42, front: false },
        ]
      : [
          { x: 0, y: -0.16, z: 0.94, front: true },
          { x: 0, y: -0.16, z: -0.94, front: false },
        ];

    wheelDefs.forEach((wd, i) => {
      vc.addWheel({ x: wd.x, y: wd.y, z: wd.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, restLen, wRadius);
      // Phase E: suspension and grip come from the shared vehicle spec
      vc.setWheelSuspensionStiffness(i, spec.suspensionStiffness);
      vc.setWheelSuspensionCompression(i, spec.suspensionCompression);
      vc.setWheelSuspensionRelaxation(i, spec.suspensionRelaxation);
      vc.setWheelMaxSuspensionTravel(i, spec.suspensionTravel);
      vc.setWheelFrictionSlip(i, spec.grip);
      vc.setWheelSideFrictionStiffness(i, 1.5);
    });
    return { rb, collider, vc, wheelDefs, isCar };
  }

  // 7) Interactive swinging door kinematic collider
  function registerDoorBody(door) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(door.threeX, door.threeY, door.threeZ + 0.0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.08, 1.22, 0.92).setFriction(0.6), rb);
    door.body = rb;
  }
  function updateDoorBody(door) {
    if (!door.body) return;
    const pivotZ = door.threeZ - 0.92;
    const c = Math.cos(door.angle), s = Math.sin(door.angle);
    // Rotate door center offset (0, 0, +0.92) around Y by door.angle
    const nx = door.threeX + s * 0.92;
    const nz = pivotZ + c * 0.92;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), door.angle);
    door.body.setNextKinematicTranslation({ x: nx, y: door.threeY, z: nz });
    door.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  // 8) Spawn dynamic physics props (wooden crates, oil barrels, soccer ball) with real mass/gravity/friction/restitution!
  function spawnDynamicProps(scene, anchorThreePos, groundYAtThree) {
    const props = [];
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xa67c4e, roughness: 0.86, metalness: 0.04 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3b607a, roughness: 0.42, metalness: 0.58 });
    const redBarrelMat = new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.42, metalness: 0.52 });
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.48, metalness: 0.05 });

    const defs = [
      // Crates stacked nicely outside the Enterable Safehouse!
      { kind: 'crate', dx: -10, dz: 6, s: 0.85, mass: 18 },
      { kind: 'crate', dx: -10, dz: 7.0, s: 0.85, mass: 18 },
      { kind: 'crate', dx: -10, dz: 6.5, s: 0.8, dy: 0.95, mass: 14 },
      { kind: 'barrel', dx: -6, dz: -4, s: 0.42, h: 1.15, mass: 26 },
      { kind: 'barrel_red', dx: -5.0, dz: -3.6, s: 0.42, h: 1.15, mass: 24 },
      { kind: 'crate', dx: 4, dz: 2, s: 0.75, mass: 12 },
      { kind: 'crate', dx: 5.1, dz: 2.3, s: 0.7, mass: 10 },
      { kind: 'ball', dx: 2.2, dz: -2.0, s: 0.34, mass: 1.2 },
      { kind: 'barrel', dx: 12, dz: 8, s: 0.42, h: 1.15, mass: 26 },
      { kind: 'crate', dx: 14, dz: 9, s: 0.8, mass: 15 },
    ];
    defs.forEach((d, i) => {
      const px = anchorThreePos.x + d.dx, pz = anchorThreePos.z + d.dz;
      const py = groundYAtThree(px, pz) + (d.dy || 0) + (d.kind.startsWith('barrel') ? d.h * 0.52 : d.s * 0.56);
      let mesh, colDesc;
      if (d.kind === 'crate') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(d.s, d.s, d.s), crateMat);
        colDesc = RAPIER.ColliderDesc.cuboid(d.s / 2, d.s / 2, d.s / 2).setMass(d.mass).setFriction(0.82).setRestitution(0.08);
      } else if (d.kind.startsWith('barrel')) {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(d.s, d.s, d.h, 14), d.kind === 'barrel_red' ? redBarrelMat : barrelMat);
        colDesc = RAPIER.ColliderDesc.cylinder(d.h / 2, d.s).setMass(d.mass).setFriction(0.46).setRestitution(0.2);
      } else {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(d.s, 14, 12), ballMat);
        colDesc = RAPIER.ColliderDesc.ball(d.s).setMass(d.mass).setFriction(0.42).setRestitution(0.72);
      }
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(px, py, pz);
      scene.add(mesh);

      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(px, py, pz).setCanSleep(true).setLinearDamping(0.08).setAngularDamping(0.22));
      const col = world.createCollider(colDesc, rb);
      props.push({ id: i, kind: d.kind, mesh, rb, col });
    });
    return props;
  }

  return {
    RAPIER,
    world,
    createPlayerController,
    createVehicleRig,
    registerDoorBody,
    updateDoorBody,
    spawnDynamicProps,
    step(dtFixed) {
      world.timestep = dtFixed;
      world.step();
    },
  };
}
