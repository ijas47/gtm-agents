#!/usr/bin/env node
// Scans tracked files (or the paths given) for things that look like credentials.
// Run before every push: npm run scan:secrets
import { execSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";

const PATTERNS = [
  ["AWS access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ["Slack webhook", /hooks\.slack\.com\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9]+/],
  ["OpenAI-style key", /\bsk-(proj-|live-)?[A-Za-z0-9_-]{24,}\b/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{20,}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Stripe key", /\b(sk|rk)_(live|test)_[A-Za-z0-9]{20,}\b/],
  ["Private key block", /-----BEGIN ([A-Z]+ )?PRIVATE KEY-----/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ["Clay webhook URL", /api\.clay\.com\/v\d\/sources\/webhook\/[A-Za-z0-9-]{8,}/],
  ["Hard-coded secret", /\b(api[_-]?key|secret|token|password|passwd)\b["']?\s*[:=]\s*["'][A-Za-z0-9_\-./+=]{16,}["']/i],
];

// .env.example may only contain empty values or plain numbers.
function checkEnvExample(path, text, hits) {
  text.split("\n").forEach((line, i) => {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[2].trim() !== "" && !/^\d+(\.\d+)?$/.test(m[2].trim())) hits.push(`${path}:${i + 1} .env.example has a non-empty value for ${m[1]}`);
  });
}

const files = process.argv.length > 2 ? process.argv.slice(2) : execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
const hits = [];
for (const f of files) {
  let text;
  try {
    if (statSync(f).size > 2_000_000) continue;
    text = readFileSync(f, "utf8");
  } catch {
    continue;
  }
  if (f.endsWith(".env.example")) checkEnvExample(f, text, hits);
  if (/(^|\/)\.env$/.test(f)) hits.push(`${f} is a real .env file and must not be committed`);
  text.split("\n").forEach((line, i) => {
    for (const [name, re] of PATTERNS) if (re.test(line)) hits.push(`${f}:${i + 1} ${name}`);
  });
}

if (hits.length) {
  console.error(`Possible secrets found (${hits.length}):\n` + hits.join("\n"));
  process.exit(1);
}
console.log(`No secrets found in ${files.length} files.`);
