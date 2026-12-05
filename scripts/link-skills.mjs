#!/usr/bin/env node
// Links every folder in skills/ into the places agents look for project skills.
//   node scripts/link-skills.mjs                -> .claude/skills and .cursor/skills
//   node scripts/link-skills.mjs --target DIR   -> DIR (for any other agent)
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, lstatSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const src = join(root, "skills");
const i = process.argv.indexOf("--target");
const targets = i > 0 ? [resolve(process.argv[i + 1])] : [join(root, ".claude", "skills"), join(root, ".cursor", "skills")];

for (const target of targets) {
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(target, name);
    if (existsSync(to) || isLink(to)) rmSync(to, { recursive: true, force: true });
    symlinkSync(relative(target, from), to, "dir");
  }
  console.log(`Linked ${readdirSync(src).length} skills into ${target}`);
}

function isLink(p) {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
}
