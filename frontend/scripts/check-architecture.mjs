#!/usr/bin/env node
/**
 * Architecture & Theme Governance Checker
 * Enforces:
 * 1. Atomic catalog & barrel integrity (frontend/src/atomic/*)
 * 2. Zero hardcoded hex/rgb colors or legacy palettes (emerald/amber/stone/dark:)
 * 3. Zero hardcoded http://localhost URLs in app/components or app/pages
 *
 * Usage:
 *   node scripts/check-architecture.mjs                  # checks all files
 *   node scripts/check-architecture.mjs --files f1 f2    # checks only specified files
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const srcDir = path.join(frontendDir, 'src');
const atomicDir = path.join(srcDir, 'atomic');
const catalogPath = path.join(atomicDir, 'atomic.catalog.json');

const args = process.argv.slice(2);
const filesIdx = args.indexOf('--files');
const explicitFiles = filesIdx !== -1 ? args.slice(filesIdx + 1) : null;

const errors = [];

// 1. Atomic Catalog & Barrel Integrity
function checkAtomicCatalog() {
  if (!fs.existsSync(catalogPath)) {
    errors.push('Missing frontend/src/atomic/atomic.catalog.json');
    return;
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const catalogFolders = new Set(catalog.map((c) => c.folder));
  const diskFolders = fs
    .readdirSync(atomicDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const folder of diskFolders) {
    if (!catalogFolders.has(folder)) {
      errors.push(`Atomic folder "${folder}" is not registered in atomic.catalog.json`);
    }
    const hasIndex =
      fs.existsSync(path.join(atomicDir, folder, 'index.ts')) ||
      fs.existsSync(path.join(atomicDir, folder, 'index.js'));
    if (!hasIndex && folder !== 'obj.form') {
      errors.push(`Atomic folder "${folder}" is missing an index.ts barrel export`);
    }
  }
}

function walkFiles(dir, exts) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walkFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      results.push(full);
    }
  }
  return results;
}

const LEGACY_COLOR_REGEX = /\b(?:dark:|bg-|text-|border-|ring-|from-|to-|via-|fill-|stroke-)(?:emerald|amber|stone)-\d+\b/;
const HEX_COLOR_REGEX = /#[0-9a-fA-F]{3,8}\b/;
const LOCALHOST_REGEX = /https?:\/\/localhost[:/]/;

function checkFile(filePath) {
  const abs = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) return;

  const relFromSrc = path.relative(srcDir, abs).replace(/\\/g, '/');
  if (relFromSrc.startsWith('..')) return;

  // Exclude central theme file, tests, and customer-facing public menu
  if (
    relFromSrc === 'styles/theme.css' ||
    relFromSrc.startsWith('tests/') ||
    relFromSrc.startsWith('__tests__/') ||
    relFromSrc.includes('.test.')
  ) {
    return;
  }

  const content = fs.readFileSync(abs, 'utf8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    // Skip CSS comments or SVG path/URL fragments
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;

    if (LEGACY_COLOR_REGEX.test(line)) {
      errors.push(
        `${relFromSrc}:${lineNum} — Legacy hardcoded palette class detected. Use theme tokens (primary, surface, border-theme, ink, success-*, warning-*, danger-*, info-*).`
      );
    }

    // Check hex colors in JSX/TSX/CSS (ignore SVG viewBox/ids, url(#...), or placeholder text like #9812)
    if (
      (relFromSrc.endsWith('.tsx') || relFromSrc.endsWith('.jsx') || relFromSrc.endsWith('.css')) &&
      HEX_COLOR_REGEX.test(line) &&
      !line.includes('url(#') &&
      !line.includes('href="#') &&
      !line.includes('placeholder=')
    ) {
      errors.push(
        `${relFromSrc}:${lineNum} — Hardcoded hex color detected. Define colors in src/styles/theme.css instead.`
      );
    }

    if (
      (relFromSrc.startsWith('app/components/') || relFromSrc.startsWith('app/pages/')) &&
      LOCALHOST_REGEX.test(line)
    ) {
      errors.push(
        `${relFromSrc}:${lineNum} — Hardcoded localhost URL detected. Use environment config instead.`
      );
    }
  });
}

checkAtomicCatalog();

const targetFiles = explicitFiles
  ? explicitFiles
  : walkFiles(srcDir, ['.ts', '.tsx', '.js', '.jsx', '.css']);

targetFiles.forEach(checkFile);

if (errors.length > 0) {
  console.error('\n❌ Architecture & Theme Governance Check Failed:\n');
  for (const err of errors) {
    console.error(`  • ${err}`);
  }
  console.error(`\nFound ${errors.length} violation(s).\n`);
  process.exit(1);
} else {
  console.log('✅ Architecture & Theme Governance Check Passed.');
}
