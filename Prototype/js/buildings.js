// BLOODWORLD — Detailed PBR buildings, balconies/ledges/awnings, enterable Safehouse with swinging door,
// street furniture, utility poles, and lush City Central Plaza with real branched broadleaf trees!
import * as THREE from 'three';
import { makeHeroBroadleafTree } from './vegetation.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBuildingsAndCity(scene, W, TEX, windUniforms, { groundYAt, distToPolyline, toThree, interactables }) {
  const rand = mulberry(W.seed ^ 0xB1D1);
  const staticBoxes = [];   // {cx, cy, cz, hx, hy, hz, yaw} in Three.js world space for Rapier!
  const buildingColliders2D = []; // fallback 2D list for NPC/camera raycast
  const buildingEmissiveMats = [];
  const streetLampMats = [];
  const petrolGlowMats = [];
  const doors = []; // {pivot, isOpen, angle, targetAngle, x, z, r, bodyRef}

  const mkFacadeMat = (set, { rough = 0.85, metal = 0.06, env = 1.0 } = {}) => {
    const m = new THREE.MeshStandardMaterial({
      map: set.map, normalMap: set.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: set.roughnessMap, roughness: rough, metalness: metal,
      emissiveMap: set.emissiveMap, emissive: new THREE.Color(0xffdfa8), emissiveIntensity: 0.04,
      envMapIntensity: env,
    });
    buildingEmissiveMats.push(m);
    return m;
  };

  const commMat = mkFacadeMat(TEX.commercial, { rough: 0.55, metal: 0.42, env: 1.25 });
  const resMat = mkFacadeMat(TEX.residential, { rough: 0.86, metal: 0.05 });
  const aptMat = mkFacadeMat(TEX.apartment, { rough: 0.82, metal: 0.08 });
  const houseMat = mkFacadeMat(TEX.house, { rough: 0.88, metal: 0.02 });
  const barnMat = mkFacadeMat(TEX.barn, { rough: 0.9, metal: 0.02 });

  const concreteMat = new THREE.MeshStandardMaterial({ map: TEX.concrete.map, normalMap: TEX.concrete.normalMap, color: 0xb4b4ae, roughness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4149, roughness: 0.55, metalness: 0.35 });
  const roofFlatMat = new THREE.MeshStandardMaterial({ color: 0x4b4f56, roughness: 0.92 });
  const roofShingleMat = new THREE.MeshStandardMaterial({ map: TEX.roofShingle.map, normalMap: TEX.roofShingle.normalMap, roughness: 0.86 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b482c, roughness: 0.85 });
  const grimeMat = new THREE.MeshStandardMaterial({ color: 0x52524c, roughness: 0.96 });

  const addBoxCollider = (tx, ty, tz, hx, hy, hz, yaw = 0) => {
    staticBoxes.push({ cx: tx, cy: ty, cz: tz, hx, hy, hz, yaw });
  };

  for (const b of W.buildings) {
    const cx = b.posM[0], cz = b.posM[1];
    const w = b.sizeM[0], d = b.sizeM[1], h = b.heightM;
    const gy = groundYAt(cx, cz);
    const p = toThree(cx, cz);
    const yaw = -THREE.MathUtils.degToRad(b.rotDeg);
    const group = new THREE.Group();
    group.position.set(p.x, gy, p.z); group.rotation.y = yaw;

    // Weathered foundation concrete plinth so buildings never float on slopes
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 2.4, d + 0.7), grimeMat);
    skirt.position.y = -0.9; skirt.receiveShadow = true; group.add(skirt);

    if (b.kind === 'commercial') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), commMat);
      m.position.y = h / 2; m.castShadow = m.receiveShadow = true; group.add(m);
      // Horizontal floor cornices every ~8m for architectural depth
      for (let ly = 4; ly < h; ly += 8) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.38, d + 0.55), trimMat);
        ledge.position.y = ly; group.add(ledge);
      }
      // Roof parapet, HVAC chiller, elevator penthouse & antenna spire
      const para = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.0, d + 0.8), trimMat);
      para.position.y = h + 0.45; para.castShadow = true; group.add(para);
      const pent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 3.0, d * 0.32), concreteMat);
      pent.position.set(-w * 0.14, h + 1.5, -d * 0.12); pent.castShadow = true; group.add(pent);
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, 1.9, d * 0.22), trimMat);
      hvac.position.set(w * 0.2, h + 0.95, d * 0.14); hvac.castShadow = true; group.add(hvac);
      if (h > 25) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 7.5, 6), trimMat);
        spire.position.set(-w * 0.14, h + 6.4, -d * 0.12); group.add(spire);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
        beacon.position.set(-w * 0.14, h + 10.2, -d * 0.12); group.add(beacon);
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.38, 2.8), trimMat);
      canopy.position.set(0, 3.8, d / 2 + 1.3); canopy.castShadow = true; group.add(canopy);
    } else if (b.kind === 'residential') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rand() > 0.45 ? resMat : aptMat);
      m.position.y = h / 2; m.castShadow = m.receiveShadow = true; group.add(m);
      const para = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.72, d + 0.6), concreteMat);
      para.position.y = h + 0.34; para.castShadow = true; group.add(para);
      // Exterior balconies with metal railings on front face
      for (let by = 4.2; by < h - 2; by += 3.6) {
        for (const bx of [-w * 0.26, w * 0.26]) {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 1.35), concreteMat);
          slab.position.set(bx, by, d / 2 + 0.62); slab.castShadow = true; group.add(slab);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.1), trimMat);
          rail.position.set(bx, by + 0.52, d / 2 + 1.24); group.add(rail);
        }
      }
      const ac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.8), trimMat);
      ac.position.set((rand() - 0.5) * w * 0.4, h + 0.65, (rand() - 0.5) * d * 0.4); group.add(ac);
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.7, 0.35), woodMat);
      door.position.set(0, 1.35, d / 2 + 0.1); group.add(door);
    } else if (b.kind === 'shop') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), aptMat);
      m.position.y = h / 2; m.castShadow = m.receiveShadow = true; group.add(m);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.3, 3.0), new THREE.MeshStandardMaterial({ color: 0xbf4034, roughness: 0.72 }));
      awning.position.set(0, 3.4, d / 2 + 1.4); awning.rotation.x = 0.24; awning.castShadow = true; group.add(awning);
      const signMat = new THREE.MeshStandardMaterial({ color: 0xffd272, emissive: 0xffab33, emissiveIntensity: 0.55, roughness: 0.3 });
      petrolGlowMats.push(signMat);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 1.1, 0.3), signMat);
      sign.position.set(0, h + 0.75, d / 2 - 0.2); group.add(sign);
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.7, 0.3), new THREE.MeshStandardMaterial({ color: 0xffe4b3, emissive: 0xffc66e, emissiveIntensity: 0.35 }));
      door.position.set(0, 1.35, d / 2 + 0.1); group.add(door);
      interactables.push({ kind: 'shop', x: cx, z: cz - (d / 2 + 3.2), r: 4.8, label: 'E — Buy snack ($15)' });
    } else if (b.kind === 'petrol') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 10, 0.28, d + 16), concreteMat);
      pad.position.set(0, 0.14, 2); pad.receiveShadow = true; group.add(pad);
      const store = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h, d * 0.5), aptMat);
      store.position.set(0, h / 2, -d * 0.28); store.castShadow = store.receiveShadow = true; group.add(store);
      const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, emissive: 0xd93829, emissiveIntensity: 0.22, roughness: 0.3 });
      const underMat = new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffe2a8, emissiveIntensity: 0.65 });
      petrolGlowMats.push(underMat);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 1.15, d * 0.68), fasciaMat);
      canopy.position.set(0, 6.2, d * 0.28); canopy.castShadow = true; group.add(canopy);
      const under = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.14, d * 0.62), underMat);
      under.position.set(0, 5.6, d * 0.28); group.add(under);
      for (const px of [-w * 0.35, w * 0.35]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 5.9, 8), trimMat);
        col.position.set(px, 2.95, d * 0.28); col.castShadow = true; group.add(col);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.9), new THREE.MeshStandardMaterial({ color: 0xc9362c, roughness: 0.4 }));
        pump.position.set(px * 0.55, 1.1, d * 0.28); pump.castShadow = true; group.add(pump);
      }
      interactables.push({ kind: 'petrol', x: cx, z: cz - (d / 2 + 4.5), r: 7.5, label: 'E — Repair vehicle ($100)' });
    } else if (b.kind === 'house') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseMat);
      m.position.y = h / 2; m.castShadow = m.receiveShadow = true; group.add(m);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, 3.4, 4), roofShingleMat);
      roof.position.y = h + 1.65; roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d) * 1.08, 1, d / Math.max(w, d) * 1.08);
      roof.castShadow = roof.receiveShadow = true; group.add(roof);
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.3, 0.85), new THREE.MeshStandardMaterial({ color: 0x7b6557, roughness: 0.95 }));
      chim.position.set(w * 0.24, h + 2.05, -d * 0.16); chim.castShadow = true; group.add(chim);
      const porch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 1.8), concreteMat);
      porch.position.set(0, 0.15, d / 2 + 0.85); porch.receiveShadow = true; group.add(porch);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.25, 0.25), woodMat);
      door.position.set(0, 1.25, d / 2 + 0.08); group.add(door);
    } else if (b.kind === 'barn') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), barnMat);
      m.position.y = h / 2; m.castShadow = m.receiveShadow = true; group.add(m);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, 3.8, 4), roofFlatMat);
      roof.position.y = h + 1.85; roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d) * 1.08, 1, d / Math.max(w, d) * 1.08);
      roof.castShadow = true; group.add(roof);
    } else if (b.kind === 'market') {
      const cols = [0xc94a36, 0x356ea8, 0x3c8a52, 0xc89232];
      const counter = new THREE.Mesh(new THREE.BoxGeometry(w, 1.08, d * 0.65), woodMat);
      counter.position.y = 0.55; counter.castShadow = counter.receiveShadow = true; group.add(counter);
      for (const sx of [-w * 0.44, w * 0.44]) for (const sz of [-d * 0.4, d * 0.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 6), woodMat);
        post.position.set(sx, h / 2, sz); post.castShadow = true; group.add(post);
      }
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.22, d + 0.9), new THREE.MeshStandardMaterial({ color: cols[Math.floor(rand() * cols.length)], roughness: 0.78 }));
      awning.position.y = h + 0.1; awning.rotation.x = 0.12; awning.castShadow = true; group.add(awning);
    }

    scene.add(group);
    addBoxCollider(p.x, gy + h / 2, p.z, w / 2, h / 2, d / 2, yaw);
    buildingColliders2D.push({ x: cx, z: cz, hx: w / 2 + 0.4, hz: d / 2 + 0.4, h: h + 2 });
  }

  // ---- Hero City Central Plaza + ENTERABLE Supply Safehouse with interactive hinged door! ----
  const city = W.zones.find(z => z.kind === 'city');
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x333940, roughness: 0.48, metalness: 0.65 });
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffe6b2 });
  streetLampMats.push(lampHeadMat);
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.17, 7.2, 8); poleGeo.translate(0, 3.6, 0);
  const headGeo = new THREE.BoxGeometry(0.95, 0.24, 0.45);

  if (city) {
    const [cx, cz] = city.centerM;
    const cy = groundYAt(cx, cz);
    const cp = toThree(cx, cz);

    // City avenues with properly tiled normal-mapped asphalt (no stretching!) & crisp dashed lane dividers
    const aveTex = TEX.roadAsphalt.clone(); aveTex.needsUpdate = true; aveTex.repeat.set(1, 36);
    const aveNTex = TEX.roadNormal.clone(); aveNTex.needsUpdate = true; aveNTex.repeat.set(1, 36);
    const aveMat = new THREE.MeshStandardMaterial({
      map: aveTex, normalMap: aveNTex, normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.82, metalness: 0.06, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const aveNS = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.18, 620), aveMat);
    aveNS.position.set(cp.x, cy + 0.09, cp.z); aveNS.receiveShadow = true; scene.add(aveNS);
    const aveEW = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.18, 620), aveMat);
    aveEW.rotation.y = Math.PI / 2;
    aveEW.position.set(cp.x, cy + 0.09, cp.z); aveEW.receiveShadow = true; scene.add(aveEW);

    const grassLawnMat = new THREE.MeshStandardMaterial({ map: TEX.grass.map, normalMap: TEX.grass.normalMap, color: 0x9ec082, roughness: 0.94 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: TEX.concrete.map, normalMap: TEX.concrete.normalMap, color: 0xc2c2bc, roughness: 0.84 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x3582be, roughness: 0.12, metalness: 0.45, envMapIntensity: 1.4 });
    const benchWood = new THREE.MeshStandardMaterial({ color: 0x764f30, roughness: 0.84 });

    // Crosswalk stripes framing the central plaza intersection
    const cwMat = new THREE.MeshBasicMaterial({ color: 0xe2e0d4 });
    for (let s = -6; s <= 6; s += 2) {
      for (const side of [-12, 12]) {
        const st1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 3.2), cwMat);
        st1.position.set(cp.x + s, cy + 0.2, cp.z + side); scene.add(st1);
        const st2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 0.95), cwMat);
        st2.position.set(cp.x + side, cy + 0.2, cp.z + s); scene.add(st2);
      }
    }

    // 4 Corner Plaza Sidewalks, Planter Beds, REAL BRANCHED Broadleaf Trees (NO SPHERES!) & Benches
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(36, 0.24, 36), concreteMat);
      sw.position.set(cp.x + sx * 27, cy + 0.12, cp.z + sz * 27); sw.receiveShadow = true; scene.add(sw);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(20, 0.34, 20), grassLawnMat);
      bed.position.set(cp.x + sx * 27, cy + 0.17, cp.z + sz * 27); bed.receiveShadow = true; scene.add(bed);
      // Real branched trees with alpha-cutout leaf branch sprays!
      [[sx * 27, sz * 27, 1.05], [sx * 20, sz * 34, 0.88], [sx * 34, sz * 20, 0.92]].forEach(([ox, oz, sc], ti) => {
        const tree = makeHeroBroadleafTree(TEX, windUniforms, sc, 100 + ti * 17 + (sx > 0 ? 7 : 0) + (sz > 0 ? 3 : 0));
        tree.position.set(cp.x + ox, cy + 0.32, cp.z + oz);
        scene.add(tree);
        addBoxCollider(cp.x + ox, cy + 2.5, cp.z + oz, 0.38 * sc, 2.5, 0.38 * sc);
      });
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.52, 0.72), benchWood);
      bench.position.set(cp.x + sx * 13.5, cy + 0.48, cp.z + sz * 22);
      bench.rotation.y = Math.PI / 2; bench.castShadow = bench.receiveShadow = true; scene.add(bench);
      addBoxCollider(cp.x + sx * 13.5, cy + 0.48, cp.z + sz * 22, 0.4, 0.5, 1.45);
    }

    // Central plaza stone roundabout & reflecting fountain
    const island = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.38, 24), stoneMat);
    island.position.set(cp.x, cy + 0.19, cp.z); island.receiveShadow = true; scene.add(island);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.7, 0.92, 24), stoneMat);
    basin.position.set(cp.x, cy + 0.62, cp.z); basin.castShadow = basin.receiveShadow = true; scene.add(basin);
    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.2, 24), waterMat);
    fWater.position.set(cp.x, cy + 1.02, cp.z); scene.add(fWater);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.85, 3.3, 12), stoneMat);
    spire.position.set(cp.x, cy + 2.2, cp.z); spire.castShadow = true; scene.add(spire);
    addBoxCollider(cp.x, cy + 1.1, cp.z, 4.5, 1.2, 4.5);

    // Streetlamp boulevards + avenue broadleaf trees along sidewalks
    for (let d = 28; d <= 210; d += 34) {
      for (const s of [-1, 1]) {
        for (const [lx, lz] of [[cp.x + s * 9.8, cp.z + d], [cp.x + s * 9.8, cp.z - d], [cp.x + d, cp.z + s * 9.8], [cp.x - d, cp.z + s * 9.8]]) {
          const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(lx, cy, lz); scene.add(p);
          const h = new THREE.Mesh(headGeo, lampHeadMat); h.position.set(lx, cy + 7.2, lz); scene.add(h);
        }
        if (d > 52 && d < 175) {
          for (const [tx, tz] of [[cp.x + s * 13.8, cp.z + d], [cp.x + d, cp.z + s * 13.8]]) {
            const tree = makeHeroBroadleafTree(TEX, windUniforms, 0.86 + rand() * 0.2, d + s * 5 + Math.round(tx));
            tree.position.set(tx, cy, tz); scene.add(tree);
            addBoxCollider(tx, cy + 2.4, tz, 0.35, 2.4, 0.35);
          }
        }
      }
    }

    // ---- ENTERABLE City Supply Safehouse right beside player spawn! ----
    // Positioned at (cp.x - 42, cy, cp.z + 20), doorway facing east toward the plaza!
    const shX = cp.x - 42, shZ = cp.z + 22, shW = 9.0, shD = 7.4, shH = 3.8, wallT = 0.32;
    const shGrp = new THREE.Group(); shGrp.position.set(shX, cy, shZ);
    const shWallMat = new THREE.MeshStandardMaterial({ map: TEX.apartment.map, normalMap: TEX.apartment.normalMap, roughness: 0.86, color: 0xe6dcc8 });
    const shIntMat = new THREE.MeshStandardMaterial({ color: 0xd8d1c2, roughness: 0.92 });
    const floorMat = new THREE.MeshStandardMaterial({ map: TEX.concrete.map, color: 0xa29a8c, roughness: 0.78 });

    // Interior floor slab + overhang roof + warm ceiling light
    const floor = new THREE.Mesh(new THREE.BoxGeometry(shW, 0.26, shD), floorMat);
    floor.position.y = 0.13; floor.receiveShadow = true; shGrp.add(floor);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(shW + 1.0, 0.35, shD + 1.0), roofShingleMat);
    roof.position.y = shH + 0.18; roof.castShadow = roof.receiveShadow = true; shGrp.add(roof);
    const intLamp = new THREE.PointLight(0xffdf9e, 14, 14, 1.5);
    intLamp.position.set(0, shH - 0.5, 0); shGrp.add(intLamp);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
    bulb.position.set(0, shH - 0.35, 0); shGrp.add(bulb);

    // Real hollow walls with doorway opening on the +X (east) side facing the plaza!
    const addWall = (lx, ly, lz, w, h, d, mat = shWallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(lx, ly, lz); m.castShadow = m.receiveShadow = true; shGrp.add(m);
      addBoxCollider(shX + lx, cy + ly, shZ + lz, w / 2, h / 2, d / 2);
    };
    addWall(-shW / 2 + wallT / 2, shH / 2, 0, wallT, shH, shD); // back west wall
    addWall(0, shH / 2, -shD / 2 + wallT / 2, shW, shH, wallT); // north wall
    addWall(0, shH / 2, shD / 2 - wallT / 2, shW, shH, wallT);  // south wall
    // Front east wall split around a 1.9m wide x 2.6m tall doorway!
    addWall(shW / 2 - wallT / 2, shH / 2, -2.35, wallT, shH, 2.7);
    addWall(shW / 2 - wallT / 2, shH / 2, 2.35, wallT, shH, 2.7);
    addWall(shW / 2 - wallT / 2, 3.2, 0, wallT, 1.2, 2.0); // doorway lintel

    // Interior counter, shelf & table
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 3.2), woodMat);
    counter.position.set(-2.4, 0.72, -1.2); counter.castShadow = counter.receiveShadow = true; shGrp.add(counter);
    addBoxCollider(shX - 2.4, cy + 0.72, shZ - 1.2, 0.55, 0.5, 1.6);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.55), woodMat);
    shelf.position.set(0.4, 1.32, -shD / 2 + 0.65); shelf.castShadow = true; shGrp.add(shelf);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 1.2), woodMat);
    table.position.set(-0.6, 0.62, 1.9); table.castShadow = true; shGrp.add(table);
    // Warm welcome sign above door
    const sSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 2.6), new THREE.MeshStandardMaterial({ color: 0xffe4aa, emissive: 0xffb84c, emissiveIntensity: 0.45 }));
    sSign.position.set(shW / 2 + 0.14, 3.25, 0); shGrp.add(sSign);

    // Interactive hinged swinging door!
    const doorPivot = new THREE.Group();
    doorPivot.position.set(shW / 2 - wallT / 2, 0.26, -0.92);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 1.84), new THREE.MeshStandardMaterial({ color: 0x704529, roughness: 0.75 }));
    doorMesh.position.set(0, 1.225, 0.92); doorMesh.castShadow = doorMesh.receiveShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd9b355, metalness: 0.85, roughness: 0.25 }));
    knob.position.set(0.1, 1.1, 1.62); doorMesh.add(knob);
    doorPivot.add(doorMesh);
    shGrp.add(doorPivot);
    scene.add(shGrp);

    const doorContract = { x: shX + shW / 2 + 1.0 + W.world.sizeM / 2, z: W.world.sizeM / 2 - shZ };
    const doorObj = { pivot: doorPivot, isOpen: false, angle: 0, targetAngle: 0, threeX: shX + shW / 2, threeY: cy + 1.48, threeZ: shZ, body: null };
    doors.push(doorObj);
    interactables.push({ kind: 'door', door: doorObj, x: doorContract.x, z: doorContract.z, r: 3.4, label: 'E — Open / close door' });
  }

  // Highway & rural roadside streetlamps
  const lampSpots = [];
  for (const road of W.roads) {
    const step = road.kind === 'highway' ? 3 : 2;
    for (let i = 1; i + 1 < road.pointsM.length; i += step) {
      const [ax, az] = road.pointsM[i], [bx, bz] = road.pointsM[i + 1];
      const nearCity = city && Math.hypot(ax - city.centerM[0], az - city.centerM[1]) < city.radiusM * 1.4;
      if (!nearCity && road.kind !== 'highway') continue;
      if (distToPolyline(ax, az, W.river.pointsM) < W.river.widthM * 1.1) continue;
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
      const side = (road.kind === 'highway' ? 8.2 : 5.0) * (i % 2 === 0 ? 1 : -1);
      lampSpots.push([ax + (dz / L) * side, az - (dx / L) * side]);
    }
  }
  const poleIM = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);
  const headIM = new THREE.InstancedMesh(headGeo, lampHeadMat, lampSpots.length);
  const m4 = new THREE.Matrix4(), qId = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), vTmp = new THREE.Vector3();
  lampSpots.forEach(([x, z], i) => {
    const p = toThree(x, z), gy = groundYAt(x, z);
    vTmp.set(p.x, gy, p.z); m4.compose(vTmp, qId, s1); poleIM.setMatrixAt(i, m4);
    vTmp.set(p.x, gy + 7.2, p.z); m4.compose(vTmp, qId, s1); headIM.setMatrixAt(i, m4);
  });
  poleIM.castShadow = true; scene.add(poleIM); scene.add(headIM);

  return {
    staticBoxes,
    buildingColliders2D,
    buildingEmissiveMats,
    streetLampMats,
    petrolGlowMats,
    doors,
  };
}
