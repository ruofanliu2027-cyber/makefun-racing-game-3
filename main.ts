// Neon Rush GP — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file to /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with the vendored make.fun library, which is also how the scorer checks
// the entry. Run it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, closeSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Count every file and directory under a path, recursively. */
function walk(dir: string): { files: string[]; dirs: string[]; bytes: number } {
  const files: string[] = [];
  const dirs: string[] = [];
  let bytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const e of readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true })) {
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) { dirs.push(p); stack.push(p); }
      else if (e.isFile()) { files.push(p); bytes += lstatSync(join(dir, p)).size; }
      else files.push(p); // a link or special file: counted, and refused below
    }
  }
  return { files, dirs, bytes };
}

/** Every reason buildDossier would refuse this output, one line each. */
function refusals(): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(out, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    const tree = walk(gameDir);
    if (tree.files.length + tree.dirs.length > 993) found.push(`dossier cap: game/ has ${n(tree.files.length + tree.dirs.length)} files and directories (max 993)`);
    if (tree.bytes > 50331648) found.push(`dossier cap: game/'s files come to ${n(tree.bytes)} bytes (max 50,331,648)`);
    for (const p of [...tree.files, ...tree.dirs]) {
      if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) { found.push(`dossier cap: game/${p} is a path over ${n(GAME_PATH_MAX_BYTES)} bytes`); break; }
    }
    const index = tree.files.find((f) => f === 'index.html');
    if (index === undefined) found.push('dossier: game/index.html is missing');
    else if (lstatSync(join(gameDir, 'index.html')).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is over ${n(INDEX_HTML_MAX_BYTES)} bytes`);
  }
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(4, DOSSIER_MAX_IMAGES)) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: bad name`);
      if (lstatSync(path).size > Math.min(262144, DOSSIER_MAX_BYTES)) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  // Read the dossier back and parse it: a hand-in that cannot be read
  // back is no hand-in, and this is where to find out, not on the server.
  const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf-8')) as { schema?: string };
  if (dossier.schema !== 'makefun/dossier/v1') throw new Error(`dossier.json has schema ${dossier.schema ?? '(none)'}, expected makefun/dossier/v1`);
  const game = walk(join(out, 'game'));
  const shots = readdirSync(join(out, 'screenshots'), { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).length;
  const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
  console.log(`delivered ${game.files.length} game files and ${shots} screenshots with a ${(dossierBytes / 1024).toFixed(1)} KiB dossier.json`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = refusals();
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry${found.length ? ` (${found.length} reason${found.length === 1 ? '' : 's'}):` : ':'}`);
  for (const line of found) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}
