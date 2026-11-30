import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import replayFix from '../scripts/react-hydration-replay-fix.cjs';

// scripts/react-hydration-replay-fix.cjs backports facebook/react#35494 into
// the React DOM that Next.js vendors (CLAUDE.md §65). These tests run the
// transform against the files actually installed in node_modules.

const { applyReplayFix, PATCHED_FOR, FUNCTION_NAME, TARGET_PATTERN } = replayFix;

const NEXT_COMPILED = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'compiled');

function vendoredClientBuilds(): string[] {
  const files: string[] = [];
  for (const dir of ['react-dom', 'react-dom-experimental']) {
    const cjs = path.join(NEXT_COMPILED, dir, 'cjs');
    if (!fs.existsSync(cjs)) continue;
    for (const name of fs.readdirSync(cjs)) {
      const full = path.join(cjs, name);
      if (TARGET_PATTERN.test(full)) files.push(full);
    }
  }
  return files;
}

test('the vendored React is the build the backport was written for', () => {
  // Fails on purpose after a Next.js upgrade. Check whether the new React
  // contains facebook/react#35494 ("Correctly handle replaying when
  // hydrating", React 19.3). If it does: delete the loader, its rule in
  // next.config.ts, this test and CLAUDE.md §65. If it does not: re-verify the
  // backport against the new build, then update PATCHED_FOR.
  const prod = fs.readFileSync(path.join(NEXT_COMPILED, 'react-dom', 'cjs', 'react-dom-client.production.js'), 'utf8');
  assert.ok(prod.includes(PATCHED_FOR), `Next.js vendors a different React than ${PATCHED_FOR}`);
});

test('the loader targets the client builds only', () => {
  const files = vendoredClientBuilds();
  assert.ok(
    files.some((f) => f.endsWith(path.join('react-dom', 'cjs', 'react-dom-client.production.js'))),
    'the production client build is a target',
  );
  assert.ok(files.length >= 4);
  for (const f of files) assert.doesNotMatch(path.basename(f), /server/, `${f} is a server build`);
});

test('every vendored client build gets the function and the replay call exactly once', () => {
  for (const file of vendoredClientBuilds()) {
    const { source, status } = applyReplayFix(fs.readFileSync(file, 'utf8'));
    assert.equal(status, 'patched', file);
    assert.equal(source.split(`function ${FUNCTION_NAME}(fiber)`).length - 1, 1, file);
    assert.match(
      source,
      /case 5:\s*resetHooksOnUnwind\((\w+)\); popHydrationStateOnInterruptedWork\(\1\);\s*default:\s*unwindInterruptedWork\(/,
      file,
    );
    // Still valid JavaScript (compiled, not run).
    assert.doesNotThrow(() => new vm.Script(source, { filename: file }), file);
    // Running the loader twice changes nothing.
    assert.equal(applyReplayFix(source).status, 'already', file);
  }
});

test('other React builds are left alone', () => {
  assert.equal(applyReplayFix('var version = "19.3.0";').status, 'other-version');
  // The targeted build, but the code the backport hooks into is missing.
  assert.equal(applyReplayFix(`/* ${PATCHED_FOR} */ function resetHydrationState() {}`).status, 'no-match');
});
