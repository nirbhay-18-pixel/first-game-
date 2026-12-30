// Phase H final QA checks: static project integrity (imports, DOM ids, syntax, docs, hooks).
// Run: node --test Tests/phase9.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "Prototype/index.html"), "utf8");
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

test("every import in the prototype resolves to a local file", () => {
  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const seen = new Set();
  const missing = [];
  const walk = (src, baseDir) => {
    for (const m of src.matchAll(/(?:import|from)\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1];
      if (importMap[spec]) {
        const p = join(root, "Prototype", importMap[spec]);
        if (!existsSync(p)) missing.push(`${spec} -> ${importMap[spec]}`);
      } else if (spec.startsWith(".")) {
        const p = resolve(baseDir, spec);
        if (!existsSync(p)) missing.push(`${spec} from ${baseDir}`);
        else if (!seen.has(p)) { seen.add(p); walk(readFileSync(p, "utf8"), dirname(p)); }
      } else {
        missing.push(`bare specifier without import map: ${spec}`);
      }
    }
  };
  walk(script, join(root, "Prototype"));
  assert.deepEqual(missing, []);
  assert.ok(seen.size >= 15, `expected at least 15 imported modules, found ${seen.size}`);
  assert.equal(importMap.three, "./vendor/three.module.js");
  assert.ok(existsSync(join(root, "Prototype/vendor/three.module.js")));
  assert.ok(existsSync(join(root, "Prototype/vendor/rapier.es.js")));
});

test("inline module script parses with node --check", () => {
  const tmp = join(tmpdir(), `bw_phase9_${process.pid}.mjs`);
  writeFileSync(tmp, script);
  try {
    const r = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  } finally {
    rmSync(tmp, { force: true });
  }
});

test("every element id used by $() exists in the HTML (or is created by template)", () => {
  const ids = new Set([...html.matchAll(/\bid="([A-Za-z0-9_]+)"/g)].map(m => m[1]));
  const used = new Set([...script.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map(m => m[1]));
  const missing = [...used].filter(id => !ids.has(id));
  assert.deepEqual(missing, []);
  assert.ok(used.size > 60, `expected many DOM ids, got ${used.size}`);
});

test("QA hooks and state probe are exposed", () => {
  for (const hook of ["__BLOODWORLD_STATE__", "__BLOODWORLD_TICK__", "__BLOODWORLD_BENCH__", "__BLOODWORLD_KEY__", "__BLOODWORLD_LOOK__", "__BLOODWORLD_FIRE__", "__BLOODWORLD_ENTER_VEHICLE__", "__BLOODWORLD_AI_PROBE__", "__BLOODWORLD_SPAWN_DROP__", "__BLOODWORLD_ADD_XP__", "__BLOODWORLD_SAVE_SLOT__", "__BLOODWORLD_LOAD_SLOT__", "__BLOODWORLD_SET_QUALITY__", "__BLOODWORLD_TELEPORT__"]) {
    assert.ok(html.includes(`window.${hook}`), `missing hook ${hook}`);
  }
  for (const key of ["qualityLabel", "postFx", "drawCalls", "enemies", "npcs", "progression", "vehicles", "missionIndex", "dropTimer", "zones"]) {
    assert.ok(script.includes(`${key}:`), `state probe missing ${key}`);
  }
});

test("prototype has a no-Rapier fallback path and does not require a bundler", () => {
  assert.match(html, /Physics fallback/);
  assert.ok(existsSync(join(root, "scripts/serve.mjs")), "static server script exists");
  assert.ok(!html.includes("http://localhost") && !/src="https?:\/\//.test(html), "no hard-coded external script URLs");
  const external = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)];
  assert.equal(external.length, 0, "no external asset links in index.html");
});

test("documentation set exists and is non-empty", () => {
  const docs = ["README.md", "Docs/QA_REPORT.md", "Docs/PERFORMANCE.md", "Docs/PHASE_2_AUDIT.md", "Docs/ARCHITECTURE.md", "Docs/MILESTONES_AND_STATUS.md", "Docs/NEXT_SESSION_HANDOFF.md"];
  for (const d of docs) {
    const p = join(root, d);
    assert.ok(existsSync(p), `${d} exists`);
    assert.ok(statSync(p).size > 400, `${d} has content`);
  }
  const qa = readFileSync(join(root, "Docs/QA_REPORT.md"), "utf8");
  for (const phase of ["Phase B", "Phase C", "Phase D", "Phase E", "Phase F", "Phase G"]) assert.ok(qa.includes(`## ${phase}`), `QA report covers ${phase}`);
});
