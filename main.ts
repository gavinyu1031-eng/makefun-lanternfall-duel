// Lanternfall Duel — make.fun entry point (Node 22+, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in a
// desktop browser; it plays fully offline). This program hands the entry in:
// it copies game/ and screenshots/ next to this file into /output — or into
// MAKEFUN_OUTPUT_DIR when running outside the grader — and writes
// dossier.json there with buildDossier from the vendored make.fun library.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: at most 4 screenshots of 256 KiB each, a game tree that
// fits beside /output's own entry cap, and a dossier text budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).sort();
  console.log(`dossier.json written: ${dossier.byteLength} bytes`);
  for (const name of shots) {
    console.log(`  screenshots/${name}: ${statSync(join(out, 'screenshots', name)).size} bytes`);
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader hides run output, so a local run is where a refusal is read.
  console.error(`main.ts: no dossier.json written — buildDossier refused this entry: ${err.message}`);
  process.exitCode = 1;
}
