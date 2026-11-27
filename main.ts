// Ember Isles — Seaplane Mail Run: the hand-in program.
//
// This program assembles the submission in the grader's output
// directory: it copies game/ and screenshots/ out of this repository
// and writes dossier.json for them using buildDossier from the kit
// library kept at vendor/makefun-game.ts (that library is unchanged).
// It uses only the Node 22 standard library, takes no arguments, and
// a second run over the same repository writes byte-identical output.
import { buildDossier } from "./vendor/makefun-game.ts";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const repoRoot = dirname(fileURLToPath(new URL("main.ts", import.meta.url)));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Empty the output directory without removing the directory itself.
// The grader mounts the output directory as its own filesystem, so
// removing the directory itself fails with EBUSY ("Device or resource
// busy"). Deleting only its entries leaves a clean directory, so a
// second run still writes exactly the same bytes as the first.
function clearOutputDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function handIn(): void {
  clearOutputDir(outputDir);

  const gameDir = join(repoRoot, "game");
  const shotsDir = join(repoRoot, "screenshots");
  if (!existsSync(gameDir)) throw new Error("game/ is missing from the repository");
  if (!existsSync(shotsDir)) throw new Error("screenshots/ is missing from the repository");

  cpSync(gameDir, join(outputDir, "game"), { recursive: true });
  cpSync(shotsDir, join(outputDir, "screenshots"), { recursive: true });

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, "dossier.json"), dossier);
}

handIn();
