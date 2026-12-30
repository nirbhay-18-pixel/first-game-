// BLOODWORLD — Static mesh merger (Phase B draw-call optimization).
// Merges all static opaque MeshStandardMaterial meshes in the scene into one mesh per
// (material, shadow flags) bucket. Buildings, street furniture, bridges and road ribbons
// drop from ~1,200 draw calls to a few dozen. Dynamic objects (player, NPCs, wildlife,
// vehicles, traffic, doors, pickups, markers, weather, physics props) and special
// materials (custom shaders, alpha-tested foliage, transparent glass) are never merged.
//
// THREE is passed in so this module can be unit tested in Node with the vendored build.

export function mergeStaticMeshes(THREE, scene, dynamicRoots = new Set()) {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  const seenRoots = new Set();
  const diag = { scanned: 0, notStandard: 0, transparent: 0, customShader: 0, alphaTest: 0, noIndex: 0, attrs: 0, negativeScale: 0, dynamic: 0, candidates: 0, single: 0 };

  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    diag.scanned++;
    const mat = o.material;
    if (!mat || Array.isArray(mat) || !mat.isMeshStandardMaterial || mat.isShaderMaterial) { diag.notStandard++; return; }
    if (mat.transparent) { diag.transparent++; return; }
    // Material.prototype.onBeforeCompile is a no-op by default, so compare against it
    if (typeof mat.onBeforeCompile === 'function' && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { diag.customShader++; return; } // custom ground shader etc.
    if (mat.alphaTest > 0) { diag.alphaTest++; return; }     // foliage cards stay as they are
    const g = o.geometry;
    if (!g || !g.index || !g.attributes) { diag.noIndex++; return; }
    const names = Object.keys(g.attributes);
    if (names.length !== 3 || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) { diag.attrs++; return; }
    if (o.matrixWorld.determinant() < 0) { diag.negativeScale++; return; } // mirrored transforms flip winding

    // Skip anything under a dynamic root (walk up to the scene root).
    let p = o, dyn = false;
    while (p && p !== scene) {
      if (dynamicRoots.has(p)) { dyn = true; break; }
      p = p.parent;
    }
    if (dyn) { diag.dynamic++; return; }
    diag.candidates++;

    const key = `${mat.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder || 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder || 0, geos: [], meshes: [] };
      buckets.set(key, b);
    }
    const cg = g.clone();
    cg.applyMatrix4(o.matrixWorld);
    b.geos.push(cg);
    b.meshes.push(o);
  });

  let mergedMeshes = 0, removedMeshes = 0, groups = 0;
  for (const b of buckets.values()) {
    if (b.meshes.length < 2) { diag.single++; continue; } // nothing to gain from a single mesh
    let vertTotal = 0, idxTotal = 0;
    for (const g of b.geos) { vertTotal += g.attributes.position.count; idxTotal += g.index.count; }
    if (idxTotal > 0xFFFFFFFF) continue;
    const pos = new Float32Array(vertTotal * 3);
    const norm = new Float32Array(vertTotal * 3);
    const uv = new Float32Array(vertTotal * 2);
    const idx = new Uint32Array(idxTotal);
    let vOff = 0, iOff = 0;
    for (const g of b.geos) {
      pos.set(g.attributes.position.array, vOff * 3);
      norm.set(g.attributes.normal.array, vOff * 3);
      uv.set(g.attributes.uv.array, vOff * 2);
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
      vOff += g.attributes.position.count;
      iOff += gi.length;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    out.computeBoundingBox();

    for (const m of b.meshes) {
      if (m.parent) m.parent.remove(m);
      removedMeshes++;
      seenRoots.add(m);
    }
    const merged = new THREE.Mesh(out, b.mat);
    merged.castShadow = b.castShadow;
    merged.receiveShadow = b.receiveShadow;
    merged.renderOrder = b.renderOrder;
    merged.frustumCulled = true;
    merged.name = 'merged_static';
    scene.add(merged);
    mergedMeshes++;
    groups++;
  }

  return {
    mergedMeshes, removedMeshes, groups,
    drawCallsSaved: removedMeshes - mergedMeshes,
    diag,
  };
}
