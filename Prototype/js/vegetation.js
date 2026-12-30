// BLOODWORLD — Realistic vegetation: branched broadleaf oak/maple trees & pine conifers with
// alpha-cutout leaf/needle branch cards (ZERO green spheres!), wind-swaying dense instanced grass,
// shrubs, fallen branches & boulders.
import * as THREE from 'three';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = (seed ^ Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Helper to inject wind-sway animation into MeshStandardMaterial while preserving PBR shadows/fog
function applyWindSway(mat, uniforms, amplitude = 0.24, heightMask = 1.0, fadeDist = 0) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 wInst = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wInst = instanceMatrix * wInst;
        #endif
        vec4 wPos = modelMatrix * wInst;
        float swayH = clamp((transformed.y) / ${heightMask.toFixed(2)}, 0.0, 1.0);
        float wave = sin(uWindTime * 1.9 + wPos.x * 0.22 + wPos.z * 0.17) + 0.45 * cos(uWindTime * 3.1 + wPos.z * 0.35);
        float gust = wave * ${amplitude.toFixed(3)} * swayH * swayH * uWindStrength;
        transformed.x += gust;
        transformed.z += gust * 0.55;
        ${fadeDist > 0 ? `
          float dCam = length(cameraPosition.xz - wPos.xz);
          float shrink = 1.0 - smoothstep(${(fadeDist * 0.65).toFixed(1)}, ${fadeDist.toFixed(1)}, dCam);
          transformed *= shrink;
        ` : ''}
      `);
  };
}

// Create a crossed 3-card foliage cluster geometry (never a sphere!)
function makeLeafClusterGeo(size = 2.8) {
  const planes = [];
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  for (let i = 0; i < angles.length; i++) {
    const p = new THREE.PlaneGeometry(size, size * 0.92, 1, 1);
    p.rotateY(angles[i]);
    if (i === 1) p.rotateX(0.28);
    if (i === 2) p.rotateZ(-0.26);
    planes.push(p);
  }
  return mergeSimpleGeos(planes);
}

// Simple BufferGeometry merger (no external examples addon required)
function mergeSimpleGeos(geos) {
  let vertTotal = 0, idxTotal = 0;
  for (const g of geos) { vertTotal += g.attributes.position.count; idxTotal += g.index.count; }
  const pos = new Float32Array(vertTotal * 3);
  const norm = new Float32Array(vertTotal * 3);
  const uv = new Float32Array(vertTotal * 2);
  const idx = new Uint32Array(idxTotal);
  let vOff = 0, iOff = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, vOff * 3);
    norm.set(g.attributes.normal.array, vOff * 3);
    uv.set(g.attributes.uv.array, vOff * 2);
    const gi = g.index.array;
    for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
    vOff += g.attributes.position.count;
    iOff += gi.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// Helper to spawn a hero broadleaf tree group (used in the City Plaza & near spawn for close-up inspection!)
export function makeHeroBroadleafTree(TEX, windUniforms, scale = 1.0, seed = 11) {
  const rand = mulberry(seed);
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: TEX.bark.map, normalMap: TEX.bark.normalMap, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: TEX.broadleafSpray, alphaTest: 0.42, side: THREE.DoubleSide,
    roughness: 0.85, metalness: 0, color: 0xdeebd0,
  });
  applyWindSway(leafMat, windUniforms, 0.22, 1.4, 0);

  // Flared root buttresses + curved tapered main trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.44, 4.4, 9), barkMat);
  trunk.position.y = 2.1; trunk.castShadow = trunk.receiveShadow = true; g.add(trunk);
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + rand() * 0.4;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 1.4, 6), barkMat);
    root.position.set(Math.cos(a) * 0.36, 0.25, Math.sin(a) * 0.36);
    root.rotation.z = -Math.cos(a) * 0.72; root.rotation.x = Math.sin(a) * 0.72;
    root.castShadow = true; g.add(root);
  }

  // Primary & secondary diverging branches + crossed alpha leaf sprays at every branch tip!
  const sprayGeo = makeLeafClusterGeo(3.2);
  const bCount = 5;
  for (let bi = 0; bi < bCount; bi++) {
    const ba = (bi / bCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const tilt = 0.52 + rand() * 0.32;
    const bLen = 2.6 + rand() * 1.1;
    const brPivot = new THREE.Group();
    brPivot.position.set(0, 3.2 + rand() * 0.8, 0);
    brPivot.rotation.set(Math.sin(ba) * tilt, ba, -Math.cos(ba) * tilt);
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, bLen, 6), barkMat);
    br.position.y = bLen * 0.5; br.castShadow = true; brPivot.add(br);

    // Leaf spray cluster at branch tip
    const leaf = new THREE.Mesh(sprayGeo, leafMat);
    leaf.position.y = bLen * 0.92;
    leaf.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
    leaf.scale.setScalar(0.85 + rand() * 0.35);
    leaf.castShadow = leaf.receiveShadow = true;
    brPivot.add(leaf);
    g.add(brPivot);
  }
  // Crown apex leaf spray
  const topLeaf = new THREE.Mesh(sprayGeo, leafMat);
  topLeaf.position.set(0, 6.2, 0); topLeaf.scale.setScalar(1.15);
  topLeaf.castShadow = topLeaf.receiveShadow = true; g.add(topLeaf);

  g.scale.setScalar(scale);
  return g;
}

export function buildVegetationAndGrass(scene, W, TEX, { groundYAt, biomeAt, distToPolyline, toThree, quality = 2 }) {
  const rand = mulberry(W.seed ^ 0x7EE5);
  const windUniforms = { uWindTime: { value: 0 }, uWindStrength: { value: 1.0 } };
  const treeColliders = []; // {x, z, r} for Rapier static cylinders!

  const barkMat = new THREE.MeshStandardMaterial({ map: TEX.bark.map, normalMap: TEX.bark.normalMap, roughness: 0.96 });
  const broadleafMat = new THREE.MeshStandardMaterial({
    map: TEX.broadleafSpray, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.86, metalness: 0,
  });
  applyWindSway(broadleafMat, windUniforms, 0.25, 2.0, 0);

  const pineBoughMat = new THREE.MeshStandardMaterial({
    map: TEX.pineBough, alphaTest: 0.40, side: THREE.DoubleSide, roughness: 0.88, metalness: 0,
  });
  applyWindSway(pineBoughMat, windUniforms, 0.18, 2.0, 0);

  const conifers = [], broadleafs = [], bushes = [];
  for (const v of W.vegetation) {
    if (v.kind === 'bush') bushes.push(v);
    else if (v.kind === 'garden_tree' || rand() < 0.44) broadleafs.push(v);
    else conifers.push(v);
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();

  // ---- 1) Conifers / Pines: bark trunk + radial alpha-cutout drooping pine bough cards (ZERO smooth cones!) ----
  if (conifers.length) {
    const cTrunkGeo = new THREE.CylinderGeometry(0.11, 0.36, 9.2, 8);
    cTrunkGeo.translate(0, 4.6, 0);
    const cTrunkIM = new THREE.InstancedMesh(cTrunkGeo, barkMat, conifers.length);

    // Build 1 radial bough-tier card ring (4 drooping cards crossing outward)
    const boughCards = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const g = new THREE.PlaneGeometry(3.8, 3.6, 1, 1);
      g.translate(0, 1.4, 0);
      g.rotateX(1.08); // droop outward gracefully
      g.rotateY(a);
      boughCards.push(g);
    }
    const boughTierGeo = mergeSimpleGeos(boughCards);
    const tierHeights = [3.6, 5.4, 7.0, 8.4, 9.5];
    const tierScales = [1.28, 1.08, 0.88, 0.68, 0.46];
    const tierIM = new THREE.InstancedMesh(boughTierGeo, pineBoughMat, conifers.length * tierHeights.length);
    const pineColors = [0xdbe8d5, 0xc3d8bc, 0xe8eed4, 0xb8ccb2];

    let ti = 0;
    conifers.forEach((t, i) => {
      const gy = groundYAt(t.posM[0], t.posM[1]);
      const sc = t.scale * (0.92 + rand() * 0.46);
      const tp = toThree(t.posM[0], t.posM[1]);
      const rotY = rand() * Math.PI * 2;
      e.set((rand() - 0.5) * 0.04, rotY, (rand() - 0.5) * 0.04); q.setFromEuler(e);
      p3.set(tp.x, gy - 0.25, tp.z); s.set(sc, sc, sc); m4.compose(p3, q, s);
      cTrunkIM.setMatrixAt(i, m4);
      treeColliders.push({ x: tp.x, z: tp.z, r: 0.36 * sc, y: gy, h: 9.0 * sc });

      const baseHex = pineColors[Math.floor(rand() * pineColors.length)];
      tierHeights.forEach((hy, li) => {
        p3.set(tp.x, gy - 0.25 + hy * sc, tp.z);
        e.set(0, rotY + li * 0.78, 0); q.setFromEuler(e);
        const ts = tierScales[li] * sc;
        s.set(ts, ts, ts); m4.compose(p3, q, s);
        tierIM.setMatrixAt(ti, m4);
        col.setHex(baseHex).offsetHSL(0, 0, li * 0.025 + (rand() - 0.5) * 0.04);
        tierIM.setColorAt(ti, col);
        ti++;
      });
    });
    cTrunkIM.castShadow = cTrunkIM.receiveShadow = true; scene.add(cTrunkIM);
    tierIM.castShadow = tierIM.receiveShadow = true; tierIM.instanceColor.needsUpdate = true; scene.add(tierIM);
  }

  // ---- 2) Broadleaf Oak / Maple Trees: trunk + 4 primary branches + 6 crossed leaf spray cards! ----
  if (broadleafs.length) {
    const bTrunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 4.9, 8);
    bTrunkGeo.translate(0, 2.45, 0);
    const bTrunkIM = new THREE.InstancedMesh(bTrunkGeo, barkMat, broadleafs.length);

    const brGeo = new THREE.CylinderGeometry(0.06, 0.15, 2.9, 6);
    brGeo.translate(0, 1.45, 0);
    const brIM = new THREE.InstancedMesh(brGeo, barkMat, broadleafs.length * 4);

    const leafClusterGeo = makeLeafClusterGeo(3.6);
    const leafIM = new THREE.InstancedMesh(leafClusterGeo, broadleafMat, broadleafs.length * 6);
    const leafTints = [0xdbe8c8, 0xc8e0b2, 0xe8e2b2, 0xc2d8aa, 0xf0d6a4];

    let bri = 0, li = 0;
    broadleafs.forEach((t, i) => {
      const gy = groundYAt(t.posM[0], t.posM[1]);
      const sc = t.scale * (0.9 + rand() * 0.48);
      const tp = toThree(t.posM[0], t.posM[1]);
      const rotY = rand() * Math.PI * 2;
      e.set((rand() - 0.5) * 0.05, rotY, (rand() - 0.5) * 0.05); q.setFromEuler(e);
      p3.set(tp.x, gy - 0.25, tp.z); s.set(sc, sc, sc); m4.compose(p3, q, s);
      bTrunkIM.setMatrixAt(i, m4);
      treeColliders.push({ x: tp.x, z: tp.z, r: 0.42 * sc, y: gy, h: 5.0 * sc });

      const baseHex = leafTints[Math.floor(rand() * leafTints.length)];
      for (let k = 0; k < 4; k++) {
        const ba = rotY + (k / 4) * Math.PI * 2 + rand() * 0.45;
        const tilt = 0.56 + rand() * 0.3;
        e.set(Math.sin(ba) * tilt, ba, -Math.cos(ba) * tilt); q.setFromEuler(e);
        p3.set(tp.x, gy + 3.2 * sc, tp.z); s.set(sc, sc, sc); m4.compose(p3, q, s);
        brIM.setMatrixAt(bri++, m4);
      }
      const offsets = [
        [0, 6.4, 0, 1.25], [1.9, 5.2, 0.8, 0.95], [-1.8, 5.3, 0.9, 0.92],
        [0.4, 5.1, -1.9, 0.98], [-1.1, 5.8, -1.2, 0.85], [0.8, 7.2, 0.2, 0.82],
      ];
      for (const [ox, oy, oz, os] of offsets) {
        const c = Math.cos(rotY), sn = Math.sin(rotY);
        e.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4); q.setFromEuler(e);
        p3.set(tp.x + (ox * c - oz * sn) * sc, gy + oy * sc, tp.z + (ox * sn + oz * c) * sc);
        s.set(sc * os, sc * os, sc * os); m4.compose(p3, q, s);
        leafIM.setMatrixAt(li, m4);
        col.setHex(baseHex).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.09);
        leafIM.setColorAt(li, col);
        li++;
      }
    });
    bTrunkIM.castShadow = bTrunkIM.receiveShadow = true; scene.add(bTrunkIM);
    brIM.castShadow = true; scene.add(brIM);
    leafIM.castShadow = leafIM.receiveShadow = true; leafIM.instanceColor.needsUpdate = true; scene.add(leafIM);
  }

  // ---- 3) Shrubs / Bushes using crossed alpha leaf cards (no spheres!) ----
  if (bushes.length) {
    const shrubGeo = makeLeafClusterGeo(1.7);
    const bushIM = new THREE.InstancedMesh(shrubGeo, broadleafMat, bushes.length);
    bushes.forEach((b, i) => {
      const gy = groundYAt(b.posM[0], b.posM[1]), tp = toThree(b.posM[0], b.posM[1]);
      e.set(0, rand() * Math.PI * 2, 0); q.setFromEuler(e);
      p3.set(tp.x, gy + 0.55 * b.scale, tp.z); s.set(b.scale * 1.15, b.scale * 0.78, b.scale * 1.15);
      m4.compose(p3, q, s); bushIM.setMatrixAt(i, m4);
      col.setHex(0xc2d8a8).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.1);
      bushIM.setColorAt(i, col);
    });
    bushIM.castShadow = bushIM.receiveShadow = true; bushIM.instanceColor.needsUpdate = true; scene.add(bushIM);
  }

  // ---- 4) Fallen forest branches & natural boulders (with rock colliders!) ----
  const rockColliders = [];
  const rockPts = [];
  for (let i = 0; i < 1800 && rockPts.length < 190; i++) {
    const x = 40 + rand() * (W.world.sizeM - 80), z = 40 + rand() * (W.world.sizeM - 80);
    const y = groundYAt(x, z);
    const dr = distToPolyline(x, z, W.river.pointsM);
    const nearRiver = dr > W.river.widthM * 0.55 && dr < W.river.widthM * 1.25;
    if (y < 14 && !nearRiver && rand() < 0.87) continue;
    if (W.roads.some(r => distToPolyline(x, z, r.pointsM) < 12)) continue;
    rockPts.push({ x, z, y, sc: nearRiver ? 0.6 + rand() * 0.9 : 0.95 + rand() * 2.2 });
  }
  if (rockPts.length) {
    const rGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const rp = rGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const f = 0.8 + hash2(i, 3, 29) * 0.36;
      rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f * 0.66, rp.getZ(i) * f);
    }
    rGeo.computeVertexNormals();
    const rMat = new THREE.MeshStandardMaterial({ map: TEX.rock.map, normalMap: TEX.rock.normalMap, roughness: 0.92, metalness: 0.04 });
    const rockIM = new THREE.InstancedMesh(rGeo, rMat, rockPts.length);
    rockPts.forEach((r, i) => {
      const tp = toThree(r.x, r.z);
      e.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4); q.setFromEuler(e);
      p3.set(tp.x, r.y + r.sc * 0.14, tp.z); s.set(r.sc * 1.22, r.sc, r.sc * 0.95);
      m4.compose(p3, q, s); rockIM.setMatrixAt(i, m4);
      col.setHex(0xffffff).offsetHSL(0, 0, (rand() - 0.5) * 0.18);
      rockIM.setColorAt(i, col);
      if (r.sc > 1.0) rockColliders.push({ x: tp.x, y: r.y + r.sc * 0.25, z: tp.z, r: r.sc * 0.85 });
    });
    rockIM.castShadow = rockIM.receiveShadow = true; rockIM.instanceColor.needsUpdate = true; scene.add(rockIM);
  }

  // Fallen logs in forest
  const forest = W.zones.find(z => z.kind === 'forest');
  if (forest) {
    const logGeo = new THREE.CylinderGeometry(0.18, 0.24, 4.2, 7); logGeo.rotateZ(Math.PI / 2);
    const logIM = new THREE.InstancedMesh(logGeo, barkMat, 28);
    for (let i = 0; i < 28; i++) {
      const a = rand() * Math.PI * 2, r = 20 + rand() * forest.radiusM * 0.78;
      const lx = forest.centerM[0] + Math.cos(a) * r, lz = forest.centerM[1] + Math.sin(a) * r;
      const tp = toThree(lx, lz);
      e.set(0, rand() * Math.PI, (rand() - 0.5) * 0.15); q.setFromEuler(e);
      p3.set(tp.x, groundYAt(lx, lz) + 0.16, tp.z); s.set(0.8 + rand() * 0.6, 1, 1);
      m4.compose(p3, q, s); logIM.setMatrixAt(i, m4);
    }
    logIM.castShadow = logIM.receiveShadow = true; scene.add(logIM);
  }

  // ---- 5) Dense Wind-Swaying Grass System (quality-scaled up to 24,000 tufts!) ----
  const grassTarget = quality <= 0 ? 6000 : (quality === 1 ? 10000 : (quality === 2 ? 16000 : 24000));
  const city = W.zones.find(z => z.kind === 'city');
  const lushPts = [], dryPts = [];

  // Prioritize lush grass clusters right around city lots, roadsides, village & dense forest!
  let guard = 0;
  while (lushPts.length + dryPts.length < grassTarget && guard++ < grassTarget * 5) {
    let x, z;
    if (city && rand() < 0.45) {
      const a = rand() * Math.PI * 2, r = 46 + Math.pow(rand(), 0.72) * 320;
      x = city.centerM[0] + Math.cos(a) * r; z = city.centerM[1] + Math.sin(a) * r;
    } else if (forest && rand() < 0.36) {
      const a = rand() * Math.PI * 2, r = Math.pow(rand(), 0.7) * forest.radiusM * 1.05;
      x = forest.centerM[0] + Math.cos(a) * r; z = forest.centerM[1] + Math.sin(a) * r;
    } else {
      x = 30 + rand() * (W.world.sizeM - 60); z = 30 + rand() * (W.world.sizeM - 60);
    }
    if (x < 25 || x > W.world.sizeM - 25 || z < 25 || z > W.world.sizeM - 25) continue;
    const b = biomeAt(x, z);
    if (b === 'water' || b === 'rock') continue;
    // Skip paved roads & central city asphalt avenues
    if (W.roads.some(r => distToPolyline(x, z, r.pointsM) < 7.8)) continue;
    if (city && (Math.abs(x - city.centerM[0]) < 10.5 && Math.abs(z - city.centerM[1]) < 310)) continue;
    if (city && (Math.abs(z - city.centerM[1]) < 10.5 && Math.abs(x - city.centerM[0]) < 310)) continue;
    if (distToPolyline(x, z, W.river.pointsM) < W.river.widthM * 0.65) continue;
    const gy = groundYAt(x, z);
    if (gy > 26 || gy < -0.2) continue;
    // Cluster grass naturally using coarse noise
    if (b === 'urban' && hash2(Math.floor(x / 18), Math.floor(z / 18), 73) < 0.45) continue;
    const pt = { x, z, y: gy, sc: (b === 'urban' ? 0.55 : 0.75) + rand() * 0.95 };
    if (b === 'farmland' || rand() < 0.34) dryPts.push(pt);
    else lushPts.push(pt);
  }

  // 2-card crossed tuft geometry (low vertex count -> super fast on RTX 4050!)
  const pA = new THREE.PlaneGeometry(1.15, 0.95); pA.translate(0, 0.44, 0);
  const pB = new THREE.PlaneGeometry(1.15, 0.95); pB.translate(0, 0.44, 0); pB.rotateY(Math.PI / 2);
  const tuftGeo = mergeSimpleGeos([pA, pB]);

  function addGrassBatch(pts, map, baseTint) {
    if (!pts.length) return;
    const mat = new THREE.MeshStandardMaterial({
      map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.92, metalness: 0,
    });
    applyWindSway(mat, windUniforms, 0.28, 0.85, 290); // wind wave + smooth distance shrink/cull!
    const im = new THREE.InstancedMesh(tuftGeo, mat, pts.length);
    pts.forEach((pt, i) => {
      const tp = toThree(pt.x, pt.z);
      e.set(0, rand() * Math.PI * 2, 0); q.setFromEuler(e);
      p3.set(tp.x, pt.y - 0.05, tp.z); s.set(pt.sc, pt.sc, pt.sc);
      m4.compose(p3, q, s); im.setMatrixAt(i, m4);
      col.setHex(baseTint).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.14);
      im.setColorAt(i, col);
    });
    im.receiveShadow = true; im.instanceColor.needsUpdate = true; im.frustumCulled = false;
    scene.add(im);
  }
  addGrassBatch(lushPts, TEX.grassLush, 0xe8f0d8);
  addGrassBatch(dryPts, TEX.grassDry, 0xf2e8cc);

  return {
    windUniforms,
    treeColliders,
    rockColliders,
    grassCount: lushPts.length + dryPts.length,
    update(time, weather) {
      windUniforms.uWindTime.value = time;
      const target = weather === 'Storm' ? 2.4 : (weather === 'Rain' ? 1.55 : (weather === 'Cloudy' ? 1.15 : 0.85));
      windUniforms.uWindStrength.value += (target - windUniforms.uWindStrength.value) * 0.05;
    },
  };
}
