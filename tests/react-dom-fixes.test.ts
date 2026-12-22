import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import reactDomFixes from '../scripts/react-dom-fixes.cjs';

// scripts/react-dom-fixes.cjs backports facebook/react#35494 and #36134 into
// the React DOM that Next.js vendors (CLAUDE.md §65). These tests run the
// transform against the files actually installed in node_modules.

const { applyReactDomFixes, PATCHED_FOR, REPLAY_FUNCTION, PING_MARKER, TARGET_PATTERN } = reactDomFixes;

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

const countOf = (source: string, needle: string) => source.split(needle).length - 1;

test('the vendored React is the build the backports were written for', () => {
  // Fails on purpose after a Next.js upgrade. Check whether the new React
  // contains facebook/react#35494 ("Correctly handle replaying when
  // hydrating") and #36134 (a ping during the render phase is kept). If it
  // does: delete the loader, its rule in next.config.ts, this test and
  // CLAUDE.md §65. If it does not: re-verify the backports against the new
  // build, then update PATCHED_FOR.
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

test('every vendored client build gets both fixes exactly once', () => {
  for (const file of vendoredClientBuilds()) {
    const { source, status } = applyReactDomFixes(fs.readFileSync(file, 'utf8'));
    assert.equal(status, 'patched', file);
    // Hydration: the function and its call in the replay.
    assert.equal(countOf(source, `function ${REPLAY_FUNCTION}(fiber)`), 1, file);
    assert.match(
      source,
      /case 5:\s*resetHooksOnUnwind\((\w+)\); popHydrationStateOnInterruptedWork\(\1\);\s*default:\s*unwindInterruptedWork\(/,
      file,
    );
    // Wake-up: while rendering the ping is written down, otherwise the stack
    // is restarted; no path of the ternary forgets it any more.
    assert.equal(countOf(source, PING_MARKER), 1, file);
    const ping = source.slice(source.indexOf('function pingSuspendedRoot('), source.indexOf('function retryTimedOutBoundary('));
    assert.equal(countOf(ping, 'workInProgressRootPingedLanes |= pingedLanes'), 2, file);
    assert.match(ping, /\? prepareFreshStack\(root, 0\)/, file);
    assert.doesNotMatch(ping, /&&\s*prepareFreshStack\(root, 0\)/, file);
    // Still valid JavaScript (compiled, not run).
    assert.doesNotThrow(() => new vm.Script(source, { filename: file }), file);
    // Running the loader twice changes nothing.
    assert.equal(applyReactDomFixes(source).status, 'already', file);
  }
});

test('other React builds are left alone', () => {
  assert.equal(applyReactDomFixes('var version = "19.3.0";').status, 'other-version');
  // The targeted build, but the code the backports hook into is missing.
  assert.equal(applyReactDomFixes(`/* ${PATCHED_FOR} */ function resetHydrationState() {}`).status, 'no-match');
});
