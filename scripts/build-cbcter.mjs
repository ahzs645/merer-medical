#!/usr/bin/env node

/**
 * Builds the CBCT viewer (the `packages/cbcter` submodule) for this app to
 * serve at `<base>cbcter/`.
 *
 *   node scripts/build-cbcter.mjs [--base-href=/mere/]
 *
 * CBCTer is its own app with its own React and dependencies, so it is
 * installed and built on its own rather than through Nx. The result goes to
 * dist/cbcter (which the dev server serves) and, when the web app has been
 * built, into dist/apps/web/cbcter. Run it after `nx build web`, which empties
 * that folder. Without it Mere opens CBCTer's public site instead.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'packages/cbcter');
const output = join(root, 'dist/cbcter');
const webOutput = join(root, 'dist/apps/web');

const baseArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith('--base-href='));
const base =
  `/${(baseArg?.split('=')[1] ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace(
    '//',
    '/',
  );

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: source,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(join(source, 'package.json'))) {
  console.error(
    "packages/cbcter is missing: run 'git submodule update --init --recursive' first.",
  );
  process.exit(1);
}

// Install only when the lockfile changed since the last install here.
const lockHash = createHash('sha256')
  .update(readFileSync(join(source, 'package-lock.json')))
  .digest('hex');
const stamp = join(source, 'node_modules/.mere-lock-hash');
if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== lockHash) {
  run('npm', ['ci', '--no-audit', '--no-fund'], { NODE_ENV: 'development' });
  writeFileSync(stamp, lockHash);
}

run('npm', ['run', 'build', '--', '--outDir', output, '--emptyOutDir'], {
  VITE_BASE_PATH: `${base}cbcter/`,
});

if (existsSync(join(webOutput, 'index.html'))) {
  const target = join(webOutput, 'cbcter');
  rmSync(target, { recursive: true, force: true });
  cpSync(output, target, { recursive: true });
  console.log(`CBCT viewer added to the web app at ${base}cbcter/`);
} else {
  console.log(`CBCT viewer built for ${base}cbcter/ in dist/cbcter`);
}
