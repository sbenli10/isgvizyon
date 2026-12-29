#!/usr/bin/env node
/**
 * Faz 5.9 — Incremental Quality, Security & Performance Budget Guardrail.
 * Enforces non-regression of Faz 3 & Faz 4 engineering baselines in CI (< 2s):
 *  1. Zero circular dependencies in src/
 *  2. Zero `catch (err: any)` regressions in src/
 *  3. Zero hardcoded secret patterns in src/
 *  4. Initial JS bundle raw size <= 680 KB (Faz 4 baseline: 625.16 KB)
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const DIST_INDEX = path.join(ROOT, "dist", "index.html");
const INITIAL_JS_BUDGET_KB = 680;

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "dist", "test"].includes(entry.name)) continue;
      out.push(...walk(full));
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC_DIR);
const fileSet = new Set(files.map((f) => path.relative(ROOT, f).replace(/\\/g, "/")));
const failures = [];

function resolveImport(fromFile, spec) {
  let target = null;
  if (spec.startsWith("@/")) target = path.join(SRC_DIR, spec.slice(2));
  else if (spec.startsWith(".")) target = path.resolve(path.dirname(fromFile), spec);
  else return null;

  for (const candidate of [
    target,
    `${target}.ts`,
    `${target}.tsx`,
    path.join(target, "index.ts"),
    path.join(target, "index.tsx"),
  ]) {
    const rel = path.relative(ROOT, candidate).replace(/\\/g, "/");
    if (fileSet.has(rel)) return rel;
  }
  return null;
}

// 1. Circular dependencies + catch(any) + hardcoded secret scan
const graph = new Map();
const catchAnyHits = [];
const secretHits = [];
const SECRET_PATTERNS = [
  /sb_secret_[A-Za-z0-9_-]{16,}/,
  /sk_live_[A-Za-z0-9]{16,}/,
  /AIzaSy[A-Za-z0-9_-]{25,}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const content = fs.readFileSync(file, "utf8");

  if (/catch\s*\(\s*\w+\s*:\s*any\s*\)/.test(content)) {
    catchAnyHits.push(rel);
  }
  for (const pat of SECRET_PATTERNS) {
    if (pat.test(content)) {
      secretHits.push(`${rel} (${pat.source})`);
    }
  }

  const deps = new Set();
  const re = /(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const resolved = resolveImport(file, m[1]);
    if (resolved && resolved !== rel) deps.add(resolved);
  }
  graph.set(rel, [...deps]);
}

const visited = new Set();
const onStack = new Set();
const stack = [];
const cycles = [];

function dfs(node) {
  visited.add(node);
  onStack.add(node);
  stack.push(node);
  for (const next of graph.get(node) || []) {
    if (!visited.has(next)) dfs(next);
    else if (onStack.has(next)) cycles.push(stack.slice(stack.indexOf(next)).concat(next).join(" -> "));
  }
  stack.pop();
  onStack.delete(node);
}

for (const node of graph.keys()) {
  if (!visited.has(node)) dfs(node);
}

if (cycles.length > 0) failures.push(`Circular dependencies detected: ${cycles.join("; ")}`);
if (catchAnyHits.length > 0) failures.push(`catch(err: any) regressions in: ${catchAnyHits.join(", ")}`);
if (secretHits.length > 0) failures.push(`Potential hardcoded secrets in: ${secretHits.join(", ")}`);

// 2. Initial JS bundle budget check (when dist/ exists)
let initialJsKb = null;
if (fs.existsSync(DIST_INDEX)) {
  const html = fs.readFileSync(DIST_INDEX, "utf8");
  const matches = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const uniqueAssets = [...new Set(matches)];
  let totalBytes = 0;
  for (const asset of uniqueAssets) {
    const full = path.join(ROOT, "dist", asset.replace(/^\//, ""));
    if (fs.existsSync(full)) totalBytes += fs.statSync(full).size;
  }
  initialJsKb = Number((totalBytes / 1024).toFixed(2));
  if (initialJsKb > INITIAL_JS_BUDGET_KB) {
    failures.push(`Initial JS bundle ${initialJsKb} KB exceeds budget ${INITIAL_JS_BUDGET_KB} KB`);
  }
}

if (failures.length > 0) {
  console.error("[ci-quality-guard] FAILED:\n - " + failures.join("\n - "));
  process.exit(1);
}

console.log(
  `[ci-quality-guard] PASS (files=${files.length}, cycles=0, catchAny=0, secrets=0, initialJsKb=${initialJsKb ?? "skipped"})`,
);
