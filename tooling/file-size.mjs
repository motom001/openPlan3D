#!/usr/bin/env node
// Keeps source files small enough to read and review (see issue #39).
//
// Budget: a source file has at most BUDGET lines. Files that were larger when
// the check started are listed in tooling/file-size-baseline.json with their
// size at that time; they may shrink but not grow.
//
//   node tooling/file-size.mjs            report, exit 0 (warning mode)
//   node tooling/file-size.mjs --strict   exit 1 on any finding
//   node tooling/file-size.mjs --update   write the baseline (only lowers or
//                                         removes entries, never raises one)
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUDGET = 600;
const ROOTS = ['src', 'tooling'];
const EXTENSIONS = ['.ts', '.svelte', '.js', '.mjs'];

const root = fileURLToPath(new URL('..', import.meta.url));
const baselinePath = join(root, 'tooling', 'file-size-baseline.json');
const args = new Set(process.argv.slice(2));
const github = Boolean(process.env.GITHUB_ACTIONS);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (EXTENSIONS.some((ext) => entry.name.endsWith(ext))) yield path;
  }
}

function countLines(path) {
  const text = readFileSync(path, 'utf8');
  if (text.length === 0) return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

const sizes = new Map();
for (const dir of ROOTS) {
  for (const path of walk(join(root, dir))) {
    sizes.set(relative(root, path).split(sep).join('/'), countLines(path));
  }
}

const baseline = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, 'utf8')).files
  : {};

if (args.has('--update')) {
  const next = {};
  for (const [file, lines] of [...sizes].sort(([a], [b]) => a.localeCompare(b))) {
    if (lines <= BUDGET) continue;
    // The baseline never grows: a file keeps its old allowance or less.
    next[file] = file in baseline ? Math.min(baseline[file], lines) : lines;
  }
  const doc = {
    budget: BUDGET,
    note: 'Files over the budget, with the most lines they may have. Entries may only go down. Update with: node tooling/file-size.mjs --update',
    files: next
  };
  writeFileSync(baselinePath, JSON.stringify(doc, null, 2) + '\n');
  console.log(`Baseline written: ${Object.keys(next).length} files over ${BUDGET} lines.`);
  process.exit(0);
}

const findings = [];
const shrunk = [];
for (const [file, lines] of sizes) {
  const allowed = baseline[file];
  if (allowed === undefined) {
    if (lines > BUDGET) findings.push({ file, lines, message: `${lines} lines, budget is ${BUDGET}. Move new behaviour into a new module.` });
  } else if (lines > allowed) {
    findings.push({ file, lines, message: `grew to ${lines} lines (baseline ${allowed}). Move new behaviour into a new module instead of growing this file.` });
  } else if (lines < allowed) {
    shrunk.push(`${file}: ${allowed} → ${lines}`);
  }
}

const strict = args.has('--strict');
for (const { file, message } of findings) {
  if (github) console.log(`::${strict ? 'error' : 'warning'} file=${file},title=File size::${message}`);
  else console.log(`${file}: ${message}`);
}
if (shrunk.length > 0) {
  console.log(`Smaller than the baseline (run with --update to lock it in):\n  ${shrunk.join('\n  ')}`);
}
const over = Object.keys(baseline).length;
console.log(`${sizes.size} files checked, ${over} in the baseline, ${findings.length} finding(s).`);
if (strict && findings.length > 0) process.exit(1);
