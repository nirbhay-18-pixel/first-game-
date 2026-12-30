// BLOODWORLD — Detailed metallic car & sport motorcycle meshes with real wheel suspension pivots & headlights
import * as THREE from 'three';

export function makeVehicleMesh(kind, colorHex = null) {
  const root = new THREE.Group();
  // Inner visual chassis offset so Rapier chassis local +Z forward maps cleanly to vehicle nose
  const g = new THREE.Group();
  root.add(g);

  const mainCol = colorHex ?? (kind === 'car' ? 0x993026 : 0x204d78);
  const bodyMat = new THREE.MeshStandardMaterial({ color: mainCol, roughness: 0.24, metalness: 0.68, envMapIntensity: 1.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.68, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c2e40, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.5 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd5dbe2, roughness: 0.22, metalness: 0.88 });
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff4d0 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xb81e1a });

  // Vehicle mesh faces local +Z forward (matches Rapier default wheel forward axis = 2!)
  const wheelPivots = [];
  const addWheel = (x, y, z, r, w = 0.28) => {
    const steerPivot = new THREE.Group(); steerPivot.position.set(x, y, z);
    const spinGroup = new THREE.Group(); steerPivot.add(spinGroup);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), trimMat);
    tire.rotation.z = Math.PI / 2; tire.castShadow = true; spinGroup.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.03, 10), rimMat);
    rim.rotation.z = Math.PI / 2; spinGroup.add(rim);
    // Lug spoke cross so wheel rotation is visibly readable
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, r * 0.9, 0.06), rimMat);
    spinGroup.add(spoke);
    root.add(steerPivot);
    wheelPivots.push({ steerPivot, spinGroup, basePos: new THREE.Vector3(x, y, z), radius: r });
  };

  if (kind === 'car') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.58, 4.45), bodyMat);
    lower.position.y = 0.12; lower.castShadow = lower.receiveShadow = true; g.add(lower);
    const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 1.35), bodyMat);
    hoodSlope.position.set(0, 0.44, 1.48); hoodSlope.rotation.x = 0.12; g.add(hoodSlope);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 2.2), bodyMat);
    cabin.position.set(0, 0.72, -0.25); cabin.castShadow = true; g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.44, 2.26), glassMat);
    glass.position.set(0, 0.72, -0.25); g.add(glass);
    // Bumpers & grille
    const bF = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.28, 0.22), trimMat); bF.position.set(0, -0.06, 2.26); g.add(bF);
    const bR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.28, 0.22), trimMat); bR.position.set(0, -0.06, -2.26); g.add(bR);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.08), trimMat); grille.position.set(0, 0.14, 2.24); g.add(grille);
    // Side mirrors
    for (const sx of [-1.04, 1.04]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.16), bodyMat);
      m.position.set(sx, 0.56, 0.66); g.add(m);
    }
    // Headlights (+Z front) & Taillights (-Z rear)
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.12), hlMat); hl.position.set(sx, 0.22, 2.22); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.12), tlMat); tl.position.set(sx, 0.22, -2.22); g.add(tl);
    }
    addWheel(0.95, -0.28, 1.42, 0.37, 0.28);
    addWheel(-0.95, -0.28, 1.42, 0.37, 0.28);
    addWheel(0.95, -0.28, -1.42, 0.37, 0.28);
    addWheel(-0.95, -0.28, -1.42, 0.37, 0.28);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 2.05), bodyMat);
    body.position.y = 0.08; body.castShadow = true; g.add(body);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.72), rimMat);
    tank.position.set(0, 0.38, 0.32); tank.castShadow = true; g.add(tank);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.78), trimMat);
    seat.position.set(0, 0.34, -0.35); g.add(seat);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.82, 8), rimMat);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.62, 0.68); g.add(bar);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), hlMat); hl.position.set(0, 0.42, 0.96); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), tlMat); tl.position.set(0, 0.32, -1.04); g.add(tl);
    addWheel(0, -0.28, 0.94, 0.35, 0.18);
    addWheel(0, -0.28, -0.94, 0.35, 0.22);
  }

  // Real SpotLight headlight beam aimed along +Z forward!
  const beam = new THREE.SpotLight(0xfff1cc, 0, 62, 0.52, 0.55, 1.4);
  beam.position.set(0, 0.35, kind === 'car' ? 2.35 : 1.05);
  const beamTarget = new THREE.Object3D(); beamTarget.position.set(0, -0.8, 22);
  root.add(beam); root.add(beamTarget); beam.target = beamTarget;

  root.userData = { wheelPivots, beam, hlMat, tlMat, chassisVisual: g };
  return root;
}
