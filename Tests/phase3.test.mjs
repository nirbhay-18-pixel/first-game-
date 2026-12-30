// Phase B tests: quality presets, post-processing gates, static mesh merger, vegetation chunking.
// Run: node --test Tests/phase3.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as THREE from "../Prototype/vendor/three.module.js";
import { QUALITY_PRESETS, normalizeQuality, qualityPreset, effectivePostFx, shadowSettings } from "../Prototype/js/quality.js";
import { mergeStaticMeshes } from "../Prototype/js/merge.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");

test("quality presets: four ordered presets Low / Medium / High / Ultra", () => {
  assert.deepEqual(QUALITY_PRESETS.map(p => p.label), ["Low", "Medium", "High", "Ultra"]);
  assert.equal(normalizeQuality(0), 0);
  assert.equal(normalizeQuality(3), 3);
  assert.equal(normalizeQuality(4), 3, "legacy index 4 clamps to Ultra");
  assert.equal(normalizeQuality(-2), 0);
  assert.equal(normalizeQuality("1"), 1);
  assert.equal(normalizeQuality(undefined), 0);
  assert.equal(qualityPreset(99).key, "ultra");
});

test("presets scale cost monotonically: pixel ratio, shadows, grass, LOD distances", () => {
  for (let i = 1; i < QUALITY_PRESETS.length; i++) {
    const a = QUALITY_PRESETS[i - 1], b = QUALITY_PRESETS[i];
    assert.ok(b.pixelRatio >= a.pixelRatio, `pixelRatio ${a.label}->${b.label}`);
    assert.ok(b.grassCount >= a.grassCount, `grassCount ${a.label}->${b.label}`);
    assert.ok(b.grassFadeDist >= a.grassFadeDist, `grassFadeDist ${a.label}->${b.label}`);
    assert.ok(b.treeLeafLod >= a.treeLeafLod, `treeLeafLod ${a.label}->${b.label}`);
    assert.ok(b.shadowMapSize >= a.shadowMapSize, `shadowMapSize ${a.label}->${b.label}`);
  }
  assert.equal(QUALITY_PRESETS[0].shadows, false, "Low has no shadows");
  assert.equal(QUALITY_PRESETS[1].shadows, true, "Medium enables shadows");
  assert.deepEqual(shadowSettings(qualityPreset(2)), { enabled: true, mapSize: 2048 });
  assert.deepEqual(shadowSettings(qualityPreset(0)), { enabled: false, mapSize: 1024 });
});

test("post effects are gated by preset and user settings", () => {
  const low = effectivePostFx(qualityPreset(0), { bloom: true, ao: true });
  assert.equal(low.bloom, false); assert.equal(low.ao, false); assert.equal(low.bloomStrength, 0);

  const med = effectivePostFx(qualityPreset(1), { bloom: true, ao: true });
  assert.equal(med.bloom, true); assert.equal(med.ao, false, "AO starts at High");
  assert.ok(med.bloomStrength > 0);

  const high = effectivePostFx(qualityPreset(2), { bloom: true, ao: true });
  assert.equal(high.bloom, true); assert.equal(high.ao, true);
  assert.ok(high.aoStrength > 0 && high.aoStrength < 1, "AO is subtle");

  const off = effectivePostFx(qualityPreset(3), { bloom: false, ao: false });
  assert.equal(off.bloom, false); assert.equal(off.ao, false);
});

test("static mesh merger combines opaque static meshes per material and keeps dynamic objects", () => {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ color: 0x888888 });
  const mat2 = new THREE.MeshStandardMaterial({ color: 0xaa4444, transparent: true });
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(box, mat);
    m.position.set(i * 3, 1, 0);
    m.castShadow = true;
    scene.add(m);
  }
  // Transparent material must stay separate
  const glass = new THREE.Mesh(box, mat2); scene.add(glass);
  // Alpha-tested foliage stays separate
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x338833, alphaTest: 0.42 });
  const leaf = new THREE.Mesh(box, leafMat); scene.add(leaf);
  // Dynamic root must stay separate
  const dynMat = new THREE.MeshStandardMaterial({ color: 0x3333aa });
  const dynRoot = new THREE.Group();
  const dynMesh = new THREE.Mesh(box, dynMat); dynMesh.position.set(20, 0, 0);
  dynRoot.add(dynMesh); scene.add(dynRoot);
  // Instanced meshes are never merged
  const inst = new THREE.InstancedMesh(box, mat, 2); scene.add(inst);

  const stats = mergeStaticMeshes(THREE, scene, new Set([dynRoot]));
  assert.equal(stats.removedMeshes, 3, "three static opaque meshes removed");
  assert.equal(stats.mergedMeshes, 1, "one merged mesh created");
  assert.equal(stats.drawCallsSaved, 2);
  assert.ok(stats.diag.dynamic >= 1, "dynamic mesh was seen and skipped");

  const merged = scene.children.find(c => c.name === "merged_static");
  assert.ok(merged, "merged mesh added to scene");
  assert.equal(merged.material, mat);
  assert.equal(merged.castShadow, true);
  assert.equal(merged.geometry.attributes.position.count, 3 * 24, "all box vertices kept");
  assert.equal(merged.geometry.index.count, 3 * 36, "all box indices kept");
  // merged bounding box spans all three boxes (x from -0.5 to 6.5)
  merged.geometry.computeBoundingBox();
  assert.ok(Math.abs(merged.geometry.boundingBox.min.x - -0.5) < 1e-4);
  assert.ok(Math.abs(merged.geometry.boundingBox.max.x - 6.5) < 1e-4);

  assert.ok(scene.children.includes(glass), "glass kept");
  assert.ok(scene.children.includes(leaf), "alpha-tested foliage kept");
  assert.ok(scene.children.includes(dynRoot), "dynamic root kept");
  assert.ok(scene.children.includes(inst), "instanced mesh kept");
});

test("vegetation uses merged hero trees, chunked instancing, LOD and frustum culling", () => {
  const veg = read("Prototype/js/vegetation.js");
  assert.match(veg, /mergeSimpleGeos\(barkGeos\)/, "hero bark merged into one geometry");
  assert.match(veg, /mergeSimpleGeos\(leafGeos\)/, "hero leaves merged into one geometry");
  assert.match(veg, /g\.add\(barkMesh, leafMesh\)/, "hero tree is 2 meshes");
  assert.match(veg, /const GRASS_CHUNK_M = 160/, "grass spatial chunking");
  assert.match(veg, /const TREE_CHUNK_M = 140/, "forest tree chunking");
  assert.match(veg, /im\.frustumCulled = true/, "grass chunks are frustum culled");
  assert.match(veg, /cTrunkIM\.frustumCulled = tierIM\.frustumCulled = true/, "tree chunks are frustum culled");
  assert.match(veg, /treeLeafLod/, "tree leaf LOD distance");
  assert.match(veg, /treeFarLod/, "tree far LOD distance");
  assert.match(veg, /c\.mesh\.visible = vis/, "distance culling toggles grass chunks");
  assert.match(veg, /keepByDensity/, "runtime preset thinning of grass chunks");
  assert.match(veg, /uGrassFade/, "smooth distance shrink uniform");
});

test("prototype wires presets, post effects and static merge", () => {
  const html = read("Prototype/index.html");
  assert.match(html, /import \{ qualityPreset, normalizeQuality, effectivePostFx \} from '\.\/js\/quality\.js'/, "quality import");
  assert.match(html, /import \{ createPostFX \} from '\.\/js\/postfx\.js'/, "postfx import");
  assert.match(html, /import \{ mergeStaticMeshes \} from '\.\/js\/merge\.js'/, "merge import");
  assert.match(html, /function renderFrame\(\)/, "render frame helper");
  assert.match(html, /postfx\.render\(scene, camera, fx\)/, "postfx render path");
  assert.match(html, /mergeStaticMeshes\(THREE, scene, dynamicRoots\)/, "static merge call");
  assert.match(html, /vegSys\.update\(simTime, G\.weather, camera\.position\)/, "camera position passed to veg LOD");
  assert.match(html, /<option value="0">Low<\/option><option value="1">Medium<\/option>/, "preset select options");
  assert.ok((html.match(/<option value="3">Ultra<\/option>/g) || []).length >= 2, "Ultra option in both settings menus");
  assert.match(html, /id="setBloom"/, "bloom toggle in settings");
  assert.match(html, /id="setAO"/, "AO toggle in settings");
  assert.match(html, /__BLOODWORLD_BENCH__/, "render benchmark hook");
  assert.ok(existsSync(join(root, "Prototype/js/postfx.js")), "postfx.js exists");
  assert.ok(existsSync(join(root, "Prototype/js/merge.js")), "merge.js exists");
});

test("postfx implements HDR target, SSAO depth pass, two-pass bloom and ACES + sRGB composite", () => {
  const fx = read("Prototype/js/postfx.js");
  assert.match(fx, /HalfFloatType/, "HDR scene target");
  assert.match(fx, /DepthTexture/, "depth texture for AO");
  assert.match(fx, /uRadius \* uProjScale\.x/, "depth-based SSAO");
  assert.match(fx, /for \(let i = 0; i < 2; i\+\+\)/, "two bloom blur iterations");
  assert.match(fx, /acesFilmic/, "ACES tone mapping in composite");
  assert.match(fx, /toSRGB/, "sRGB encode in composite");
  assert.match(fx, /ready = false/, "falls back when WebGL2 render targets are unavailable");
});

test("terrain shader adds micro-detail and macro variation to break up tiling", () => {
  const ter = read("Prototype/js/terrain.js");
  assert.match(ter, /microG/, "grass micro detail");
  assert.match(ter, /microD/, "dirt micro detail");
  assert.match(ter, /macroA/, "large-scale macro variation");
});
