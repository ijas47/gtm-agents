import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Finds the repo root (where config/ and skills/ live) from src/ or dist/.
export function repoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    const pkg = join(dir, "package.json");
    if (existsSync(pkg) && JSON.parse(readFileSync(pkg, "utf8")).name === "gtm-agents") return dir;
    dir = resolve(dir, "..");
  }
  return process.cwd();
}

export const defaultModelsDir = () => join(repoRoot(), "config", "scoring");
