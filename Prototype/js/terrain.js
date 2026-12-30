// BLOODWORLD — Multi-material PBR terrain shader (slope/height/biome splat blending, ZERO flat grey slab!)
// Plus terrain-draped asphalt roads with normal maps, dynamic wetness, and concrete river bridges.
import * as THREE from 'three';
import { WATER_Y } from './water.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function hash2(ix, iz, seed) {
  let h = (seed ^ Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function buildTerrainAndRoads(scene, W, TEX, { groundYAt, biomeAt, distToPolyline, toThree }) {
  const SIZE = W.world.sizeM, SEG = 176;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  // Pack custom splat weights into vertex attributes so the GPU blends all 4 PBR maps per pixel!
  // aSplat = (dryGrassWeight, dirtMudSandWeight, rockWeight, urbanConcreteWeight)
  // grass weight = max(0, 1 - sum) — plus micro height variation on hills/ridges
  const splat = new Float32Array(pos.count * 4);
  const tint = new Float32Array(pos.count * 3);
  const city = W.zones.find(z => z.kind === 'city');

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), lz = pos.getZ(i);
    const wx = lx + SIZE / 2, wz = SIZE / 2 - lz;
    let y = groundYAt(wx, wz);

    // Subtle sculpted natural micro-relief outside flat city/village pads so terrain looks alive
    const b = biomeAt(wx, wz);
    const nearCity = city ? Math.hypot(wx - city.centerM[0], wz - city.centerM[1]) : 9999;
    const onRoad = W.roads.some(r => distToPolyline(wx, wz, r.pointsM) < 12);
    if (!onRoad && nearCity > 150 && b !== 'water') {
      const micro = (Math.sin(wx * 0.045) * Math.cos(wz * 0.052) * 0.35 + (hash2(Math.floor(wx / 14), Math.floor(wz / 14), 17) - 0.5) * 0.45);
      y += micro * smoothstep(150, 260, nearCity) * (b === 'rock' ? 1.8 : 0.75);
    }
    pos.setY(i, y);

    const nMacro = hash2(Math.floor(wx / 42), Math.floor(wz / 42), W.seed ^ 33);
    const nMid = (Math.sin(wx * 0.025 + wz * 0.019) * 0.5 + 0.5) * 0.65 + nMacro * 0.35;

    let wDry = 0, wDirt = 0, wRock = 0, wUrban = 0;
    if (b === 'farmland') { wDry = 0.62; wDirt = 0.25 * nMid; }
    else if (b === 'forest_floor') { wDirt = 0.42 * nMid; wDry = 0.22; }
    else if (b === 'grass') { wDry = clamp((nMid - 0.3) * 0.75, 0, 0.55); wDirt = nMid > 0.74 ? 0.28 : 0.05; }
    else if (b === 'rock') { wRock = 0.78; wDirt = 0.18; }
    else if (b === 'urban') {
      // Rich meadow/park grass & warm dirt paths breaking up the city — concrete lives on actual sidewalks!
      const plazaDist = city ? Math.hypot(wx - city.centerM[0], wz - city.centerM[1]) : 999;
      if (plazaDist < 55) { wUrban = 0.25; wDirt = 0.15; }
      else {
        const lotPatch = Math.sin(wx * 0.055) * Math.cos(wz * 0.048);
        wUrban = 0.0;
        wDirt = lotPatch > 0.22 ? 0.42 : 0.14;
        wDry = clamp(0.25 + nMid * 0.45, 0, 0.62);
      }
    }

    // Riverbank sand/mud shoreline blend
    const dr = distToPolyline(wx, wz, W.river.pointsM);
    if (dr < W.river.widthM * 1.3) {
      const bank = 1 - smoothstep(W.river.widthM * 0.48, W.river.widthM * 1.25, dr);
      wDirt = Math.max(wDirt, bank * 0.92);
      wUrban *= (1 - bank);
    }

    // Road dirt/gravel shoulders
    for (const road of W.roads) {
      const half = road.kind === 'highway' ? 11.5 : 7.5;
      const rd = distToPolyline(wx, wz, road.pointsM);
      if (rd < half) {
        const sh = 1 - smoothstep(half * 0.52, half, rd);
        wDirt = Math.max(wDirt, sh * 0.85);
        wDry = Math.max(wDry, sh * 0.3);
        break;
      }
    }

    // Elevation rock transition
    if (y > 22) wRock = Math.max(wRock, smoothstep(22, 36, y) * 0.85);

    splat[i * 4] = wDry;
    splat[i * 4 + 1] = wDirt;
    splat[i * 4 + 2] = wRock;
    splat[i * 4 + 3] = wUrban;

    // Subtle macro color tint so large hills read richly without artificial saturation
    const tVal = 0.9 + (nMacro - 0.5) * 0.18;
    const isForest = b === 'forest_floor' ? 0.86 : 1.0;
    const snowMix = y > 44 ? smoothstep(44, 54, y) * 0.6 : 0;
    tint[i * 3] = lerp(tVal * isForest, 0.95, snowMix);
    tint[i * 3 + 1] = lerp(tVal * (b === 'forest_floor' ? 0.92 : 1.0), 0.96, snowMix);
    tint[i * 3 + 2] = lerp(tVal * isForest, 1.0, snowMix);
  }

  geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 4));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  geo.computeVertexNormals();

  // Compute exact height grid matching Rapier's heightfield (column-major, nrow=SEG, ncol=SEG)
  const terrainUniforms = {
    uGrass: { value: TEX.grass.map },
    uDryGrass: { value: TEX.dryGrass.map },
    uDirt: { value: TEX.dirt.map },
    uRock: { value: TEX.rock.map },
    uConcrete: { value: TEX.concrete.map },
    uGrassN: { value: TEX.grass.normalMap },
    uDirtN: { value: TEX.dirt.normalMap },
    uRockN: { value: TEX.rock.normalMap },
    uWetness: { value: 0.0 },
  };

  // MeshStandardMaterial + onBeforeCompile = FULL PBR shadows, fill light, fog, tone mapping & ACES!
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
  });
  terrainMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        attribute vec4 aSplat;
        attribute vec3 aTint;
        varying vec4 vSplat;
        varying vec3 vTint;
        varying vec3 vWorldP;
        varying vec3 vWorldN;
      `)
      .replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vSplat = aSplat;
        vTint = aTint;
        vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldN = normalize(mat3(modelMatrix) * objectNormal);
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform sampler2D uGrass, uDryGrass, uDirt, uRock, uConcrete;
        uniform sampler2D uGrassN, uDirtN, uRockN;
        uniform float uWetness;
        varying vec4 vSplat;
        varying vec3 vTint;
        varying vec3 vWorldP;
        varying vec3 vWorldN;
      `)
      .replace('#include <map_fragment>', `
        // Dual-scale anti-tiling world-space UV sampling (no visible grid repetition!)
        vec2 uvA = vWorldP.xz * 0.075;
        vec2 uvB = mat2(0.8, -0.6, 0.6, 0.8) * (vWorldP.xz * 0.019);
        vec3 colGrass = mix(texture2D(uGrass, uvA).rgb, texture2D(uGrass, uvB).rgb, 0.42);
        vec3 colDry = mix(texture2D(uDryGrass, uvA * 0.9).rgb, texture2D(uDryGrass, uvB).rgb, 0.40);
        vec3 colDirt = mix(texture2D(uDirt, uvA * 0.85).rgb, texture2D(uDirt, uvB * 1.1).rgb, 0.36);
        // Phase B: high-frequency micro-detail breaks up visible texture tiling at close range
        vec3 microG = texture2D(uGrass, vWorldP.xz * 0.29 + vec2(0.37, 0.11)).rgb;
        colGrass = mix(colGrass, colGrass * (microG * 1.55 + 0.22), 0.34);
        vec3 microD = texture2D(uDirt, vWorldP.xz * 0.34 + vec2(0.19, 0.43)).rgb;
        colDirt = mix(colDirt, colDirt * (microD * 1.5 + 0.25), 0.30);
        vec3 colRock = mix(texture2D(uRock, uvA * 0.55).rgb, texture2D(uRock, uvB * 0.8).rgb, 0.44);
        vec3 colUrban = texture2D(uConcrete, vWorldP.xz * 0.08).rgb * vec3(0.88, 0.86, 0.82);

        // Steep natural slope automatically blends into rock regardless of biome!
        float slopeRock = smoothstep(0.68, 0.92, 1.0 - clamp(vWorldN.y, 0.0, 1.0));
        float wDry = vSplat.x;
        float wDirt = vSplat.y;
        float wRock = clamp(vSplat.z + slopeRock * 1.15, 0.0, 1.0);
        float wUrban = vSplat.w * (1.0 - slopeRock);
        float wGrass = max(0.0, 1.0 - clamp(wDry + wDirt + wRock + wUrban, 0.0, 1.0));

        float wSum = max(0.0001, wGrass + wDry + wDirt + wRock + wUrban);
        // Deepen linear-space albedo so sunlit meadows, dry grass & soil look rich and grounded (PUBG-style natural palette!)
        vec3 splatCol = (colGrass * wGrass + colDry * wDry + colDirt * wDirt + colRock * wRock + colUrban * wUrban) / wSum;
        splatCol = pow(max(splatCol, vec3(0.001)), vec3(1.22)) * vec3(0.92, 0.90, 0.84);
        // Large-scale organic color variation so wide meadows and hills never look uniformly flat
        float macroA = 0.5 + 0.5 * sin(vWorldP.x * 0.0043 + sin(vWorldP.z * 0.0031) * 2.4) * cos(vWorldP.z * 0.0047 + 1.3);
        float macroB = 0.5 + 0.5 * sin((vWorldP.x + vWorldP.z) * 0.0117 + 0.7);
        splatCol *= mix(0.88, 1.09, macroA);
        splatCol.g *= mix(0.95, 1.04, macroB);
        splatCol.b *= mix(0.93, 1.03, macroB);

        // Wet shoreline / rain darkening
        float riverWet = 1.0 - smoothstep(${(WATER_Y - 0.1).toFixed(2)}, ${(WATER_Y + 0.9).toFixed(2)}, vWorldP.y);
        float wet = clamp(uWetness * 0.65 + riverWet * 0.7, 0.0, 0.82);
        splatCol *= mix(1.0, 0.64, wet) * vTint;

        diffuseColor.rgb *= splatCol;
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        float riverWetR = 1.0 - smoothstep(${(WATER_Y - 0.1).toFixed(2)}, ${(WATER_Y + 0.9).toFixed(2)}, vWorldP.y);
        roughnessFactor = mix(0.93, 0.28, clamp(uWetness * 0.6 + riverWetR * 0.6, 0.0, 0.85));
      `)
      .replace('#include <normal_fragment_maps>', `
        vec2 nUv = vWorldP.xz * 0.085;
        vec3 gn = texture2D(uGrassN, nUv).xyz * 2.0 - 1.0;
        vec3 dn = texture2D(uDirtN, nUv * 0.85).xyz * 2.0 - 1.0;
        vec3 rn = texture2D(uRockN, nUv * 0.5).xyz * 2.0 - 1.0;
        float sRock = clamp(vSplat.z + smoothstep(0.68, 0.92, 1.0 - clamp(vWorldN.y, 0.0, 1.0)), 0.0, 1.0);
        vec3 blendN = mix(mix(gn, dn, vSplat.y), rn, sRock);
        normal = normalize(normal + vec3(blendN.x * 0.22, 0.0, blendN.y * 0.22));
      `);
  };

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Sample exact post-sculpt terrain surface height helper for Rapier heightfield & objects
  // Also preserve fast bilinear elevation function using the actual mesh vertices!
  const stride = SEG + 1;
  const gridY = new Float32Array(stride * stride);
  for (let row = 0; row < stride; row++) {
    for (let col = 0; col < stride; col++) {
      // PlaneGeometry vertex order after rotateX(-PI/2): row=z from -SIZE/2 to +SIZE/2, col=x from -SIZE/2 to +SIZE/2
      gridY[row * stride + col] = pos.getY(row * stride + col);
    }
  }
  function meshGroundYAt(wx, wz) {
    const u = clamp(wx / SIZE, 0, 0.9999);
    const v = clamp(1 - wz / SIZE, 0, 0.9999); // wz=SIZE -> z=-SIZE/2 (row 0)
    const fx = u * SEG, fz = v * SEG;
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const y00 = gridY[z0 * stride + x0], y10 = gridY[z0 * stride + x0 + 1];
    const y01 = gridY[(z0 + 1) * stride + x0], y11 = gridY[(z0 + 1) * stride + x0 + 1];
    return lerp(lerp(y00, y10, tx), lerp(y01, y11, tx), tz);
  }

  // ---- Roads & Concrete River Bridges ----
  const bridgeZones = [];
  const roadMaterials = [];
  const bridgeDeckMat = new THREE.MeshStandardMaterial({ map: TEX.concrete.map, normalMap: TEX.concrete.normalMap, color: 0x9aa0a8, roughness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xadb4be, roughness: 0.5, metalness: 0.4 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x5c6068, roughness: 0.92 });

  for (const road of W.roads) {
    const width = road.kind === 'highway' ? 13.5 : (road.kind === 'city_grid' ? 9.2 : 7.4);
    const half = width * 0.5;
    const mat = new THREE.MeshStandardMaterial({
      map: TEX.roadAsphalt, normalMap: TEX.roadNormal, normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.84, metalness: 0.08,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    roadMaterials.push(mat);

    const ptsM = road.pointsM;
    const bridgeSet = new Set(road.bridges || []);
    for (let i = 0; i + 1 < ptsM.length; i++) {
      const [ax, az] = ptsM[i], [bx, bz] = ptsM[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const isBridge = bridgeSet.has(i) || distToPolyline((ax + bx) * 0.5, (az + bz) * 0.5, W.river.pointsM) < W.river.widthM * 0.92;

      if (isBridge) {
        const a3 = toThree(ax, az), b3 = toThree(bx, bz);
        const deckY = Math.max(2.9, meshGroundYAt(ax, az) + 0.38, meshGroundYAt(bx, bz) + 0.38);
        const mid = a3.clone().add(b3).multiplyScalar(0.5);
        const yaw = -Math.atan2(b3.z - a3.z, b3.x - a3.x);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(segLen + 3.2, 0.9, width + 1.4), bridgeDeckMat);
        deck.position.set(mid.x, deckY - 0.44, mid.z); deck.rotation.y = yaw;
        deck.castShadow = deck.receiveShadow = true; scene.add(deck);

        const surf = new THREE.Mesh(new THREE.BoxGeometry(segLen + 3.2, 0.08, width), mat);
        surf.position.set(mid.x, deckY + 0.04, mid.z); surf.rotation.y = yaw;
        surf.receiveShadow = true; scene.add(surf);

        const sideDir = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 3.0, 1.1, 0.38), railMat);
          rail.position.set(mid.x + sideDir.x * side * (half + 0.46), deckY + 0.56, mid.z + sideDir.z * side * (half + 0.46));
          rail.rotation.y = yaw; rail.castShadow = rail.receiveShadow = true; scene.add(rail);
        }
        for (const f of [0.22, 0.78]) {
          const px = lerp(a3.x, b3.x, f), pz = lerp(a3.z, b3.z, f);
          for (const side of [-0.65, 0.65]) {
            const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, deckY + 4.4, 10), pierMat);
            pier.position.set(px + sideDir.x * side * half, (deckY - 4.4) * 0.5, pz + sideDir.z * side * half);
            pier.castShadow = pier.receiveShadow = true; scene.add(pier);
          }
        }
        bridgeZones.push({ ax, az, bx, bz, halfW: half + 0.85, deckY: deckY + 0.08, midX: mid.x, midZ: mid.z, len: segLen + 3.2, width: width + 1.4, yaw });
      } else {
        const steps = Math.max(3, Math.ceil(segLen / 6));
        const dx = bx - ax, dz = bz - az, L = segLen || 1;
        const rx = dz / L, rz = -dx / L;
        const rVerts = [], rUvs = [], rIdx = [];
        for (let s = 0; s <= steps; s++) {
          const f = s / steps;
          const cx = lerp(ax, bx, f), cz = lerp(az, bz, f);
          const lx = cx - rx * half, lz = cz - rz * half;
          const rrx = cx + rx * half, rrz = cz + rz * half;
          let lift = 0.14;
          if (i > 0 && bridgeSet.has(i - 1) && f < 0.45) {
            const bY = Math.max(2.9, meshGroundYAt(ax, az) + 0.38);
            lift = lerp(bY - meshGroundYAt(cx, cz) + 0.08, 0.14, f / 0.45);
          }
          if (i + 1 < ptsM.length - 1 && bridgeSet.has(i + 1) && f > 0.55) {
            const bY = Math.max(2.9, meshGroundYAt(bx, bz) + 0.38);
            lift = lerp(0.14, bY - meshGroundYAt(cx, cz) + 0.08, (f - 0.55) / 0.45);
          }
          const lp = toThree(lx, lz), rp = toThree(rrx, rrz);
          rVerts.push(lp.x, meshGroundYAt(lx, lz) + lift, lp.z, rp.x, meshGroundYAt(rrx, rrz) + lift, rp.z);
          const v = (s * segLen / steps) / 14;
          rUvs.push(0, v, 1, v);
          if (s < steps) { const a = s * 2; rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
        rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
        rGeo.setIndex(rIdx);
        rGeo.computeVertexNormals();
        const rMesh = new THREE.Mesh(rGeo, mat);
        rMesh.receiveShadow = true;
        scene.add(rMesh);
      }
    }
  }

  return {
    mesh: terrainMesh,
    SEG,
    gridY,
    meshGroundYAt,
    bridgeZones,
    roadMaterials,
    setWetness(wet) {
      terrainUniforms.uWetness.value = wet;
      for (const rm of roadMaterials) {
        rm.roughness = lerp(0.84, 0.16, wet);
        rm.metalness = lerp(0.06, 0.42, wet);
        const shade = lerp(1.0, 0.58, wet);
        rm.color.setRGB(shade, shade, shade);
      }
    },
  };
}
