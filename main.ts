// SANDBOX FORGE — the program that hands this entry in.
//
// The game itself lives in game/ as plain static files (open game/index.html in a
// desktop browser and it plays offline; there is nothing to install and nothing is
// fetched). This file's whole job is packaging: copy game/ and screenshots/ into the
// output directory, then ask the vendored make.fun library to summarise that output
// as dossier.json, the document the judge scores from.
//
// Run it the way the grader does — `node main.ts` — and the output lands in /output.
// Away from the grader, point MAKEFUN_OUTPUT_DIR at a folder of your choice first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To play the game while developing: `node serve.ts`, then http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// ---------------------------------------------------------------------------
// Where things are

/** This file's folder: game/ and screenshots/ sit beside it. */
const entryDir = fileURLToPath(new URL('.', import.meta.url));

/** Where the hand-in is assembled: the grader's /output, or the stand-in named by the environment. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------------------------------------------------------------------------
// The scorer's limits, mirrored here so a bad entry fails on my screen first
//
// Only text_max_bytes changes what buildDossier writes. The rest exist so this
// program refuses exactly what the scorer would refuse — an entry with a fifth
// screenshot, an oversized image, a game tree past the file or byte ceilings, or
// a path the platform cannot hold — instead of handing in something doomed.

const LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993, // the platform caps the whole output at 1000 entries; game/ shares that count
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// ---------------------------------------------------------------------------
// Stage the output, then summarise it

mkdirSync(outputDir, { recursive: true });
cpSync(join(entryDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(entryDir, 'screenshots'))) {
  cpSync(join(entryDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, LIMITS));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier gives up at the first problem it meets. Before this entry goes
  // anywhere near the grader, I want the full list, so the diagnostics below walk
  // the staged output themselves and report every refusal they can find.
  console.error(explainRefusal(outputDir, err));
  process.exitCode = 1;
}

// ---------------------------------------------------------------------------
// Refusal diagnostics: why buildDossier would not write a dossier for a folder
//
// Two walks, one over game/ and one over screenshots/, collecting a line per
// problem in the order a person would fix them. Each line names the path at fault
// and the limit it broke. Directory listings and the first bytes of each image
// are all that is ever read.

const commas = (value: number): string => value.toLocaleString('en-US');

function tryStat(path: string) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

function tryList(path: string, shownAs: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shownAs} cannot be read`);
    return [];
  }
}

/** Every way the game tree in `dir` breaks a limit: its shape, its size, its page. */
function gameProblems(dir: string): string[] {
  const problems: string[] = [];
  const root = join(dir, 'game');
  if (tryStat(root)?.isDirectory() !== true) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
    return problems;
  }

  const files: { rel: string; bytes: number }[] = [];
  const folders = new Set<string>();
  const overLong: string[] = [];
  const perTopLevel = new Map<string, number>();
  let entryCount = 0;

  // Depth-first over the tree, counting entries the way the platform counts them.
  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const entry of tryList(rel === '' ? root : join(root, rel), shown, problems)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entryCount += 1;
      if (rel !== '') perTopLevel.set(path.split('/')[0]!, (perTopLevel.get(path.split('/')[0]!) ?? 0) + 1);

      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > (LIMITS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        overLong.push(`dossier cap: game/${path} is a path of ${commas(pathBytes)} bytes (max ${commas(LIMITS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }

      const stat = lstatSync(join(root, path));
      if (stat.isDirectory()) {
        folders.add(path);
        pending.push(path);
      } else if (stat.isFile()) {
        files.push({ rel: path, bytes: stat.size });
      } else {
        problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  }

  problems.push(...overLong.slice(0, 5));
  if (overLong.length > 5) {
    problems.push(`dossier cap: ... and ${commas(overLong.length - 5)} more paths under game/ over ${commas(LIMITS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)} bytes`);
  }

  const maxEntries = LIMITS.game_max_files ?? Infinity;
  if (entryCount > maxEntries) {
    const busiest = [...perTopLevel.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${commas(count)})`);
    problems.push(`dossier cap: game/ has ${commas(entryCount)} files and directories (max ${commas(maxEntries)})${busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''}`);
  }

  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const maxTreeBytes = LIMITS.game_max_bytes ?? Infinity;
  if (totalBytes > maxTreeBytes) {
    const largest = [...files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.rel} (${commas(f.bytes)} bytes)`);
    problems.push(`dossier cap: game/'s files come to ${commas(totalBytes)} bytes (max ${commas(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
  }

  const page = files.find((f) => f.rel === 'index.html');
  if (folders.has('index.html')) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (page === undefined) {
    problems.push('dossier: game/index.html is missing (the page a browser opens, at game\'s root)');
  } else if (page.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${commas(page.bytes)} bytes (max ${commas(INDEX_HTML_MAX_BYTES)})`);
  }

  return problems;
}

/** Every way the screenshots in `dir` break a limit: their count, names, sizes and formats. */
function screenshotProblems(dir: string): string[] {
  const problems: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (tryStat(shotsDir)?.isDirectory() !== true) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return problems;
  }

  const maxCount = Math.min(LIMITS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxBytes = Math.min(LIMITS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const names = tryList(shotsDir, 'screenshots/', problems)
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

  if (names.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxCount) {
    problems.push(`dossier cap: screenshots/ has ${commas(names.length)} files (max ${commas(maxCount)}): ${names.join(', ')}`);
  }

  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > maxBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${commas(size)} bytes (max ${commas(maxBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const looksPng = head.equals(pngSignature);
    const looksJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!looksPng && !looksJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return problems;
}

/** The stderr text for a refused entry: every problem found, then the one buildDossier stopped at. */
function explainRefusal(dir: string, err: DossierError): string {
  let found: string[] = [];
  try {
    found = [...gameProblems(dir), ...screenshotProblems(dir)];
  } catch {
    // A file vanished mid-walk; buildDossier's own message below still names the refusal.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
