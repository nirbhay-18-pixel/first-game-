// CLI: node cli.mjs --seed 1337 --out <world.json>
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { generateWorld, fnv1aHex } from "./worldgen.mjs";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; };
const seed = Number.parseInt(get("--seed", "1337"), 10) >>> 0;
const out = get("--out", new URL("../../contract/world.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

const world = generateWorld(seed);
const json = JSON.stringify(world, null, 1) + "\n";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, json, "utf8");
console.log(`seed=${seed} zones=${world.zones.length} buildings=${world.buildings.length} vegetation=${world.vegetation.length} roads=${world.roads.length} hash=${fnv1aHex(json)} -> ${out}`);
