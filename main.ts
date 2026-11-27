// Ember Isles — Seaplane Mail Run: hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// kit's library (vendor/makefun-game.ts, unchanged). Node 22 standard
// library only; runs with no arguments and writes the same bytes twice.
import { buildDossier } from "./vendor/makefun-game.ts";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const repoRoot = dirname(fileURLToPath(new URL("main.ts", import.meta.url)));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function handIn(): void {
  // Start from a clean output directory so a second run writes exactly
  // the same bytes as the first (no stale files from an earlier run).
  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });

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
