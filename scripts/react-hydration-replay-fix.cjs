'use strict';

/**
 * Webpack pre-loader: backports facebook/react#35494 ("[Fiber] Correctly
 * handle replaying when hydrating") into the React DOM that Next.js 15.5
 * vendors (`next/dist/compiled/react-dom`, 19.2.0-canary-0bdb9206-20250818).
 *
 * The bug: when a host element (a <div>, <main>, ...) suspends while React
 * reconciles its children during hydration — one child is a lazy chunk of the
 * RSC payload or a client component whose chunk has not finished loading —
 * React later replays that element (replaySuspendedUnitOfWork). The replay
 * runs beginWork again, but the hydration cursor still points inside the
 * element (at its first child), so React tries to claim the child as the
 * element itself and throws minified error #418. React then throws away the
 * server HTML and renders the whole page again on the client. It happens on a
 * fraction of page loads only (whenever a chunk resolves within one scheduler
 * tick), which is why dev mode and most manual checks never see it.
 *
 * The fix (upstream, merged January 2026): before replaying a host
 * component, put the hydration cursor back on the element's own DOM node.
 * This loader adds the same function and call to every vendored react-dom
 * client build, at build time, so node_modules is never edited and the
 * webpack cache cannot serve an unpatched copy (the loader is part of the
 * module's identifier).
 *
 * Remove this file and the rule in next.config.ts when Next.js ships a React
 * that contains #35494 (React 19.3 / Next.js 16.x). The unit test
 * (tests/react-hydration-replay-fix.test.ts) fails as soon as the vendored
 * React version changes, so the upgrade cannot skip that check.
 */

/** The vendored build this backport was written and verified against. */
const PATCHED_FOR = '0bdb9206-20250818';

const FUNCTION_NAME = 'popHydrationStateOnInterruptedWork';

// Same body as upstream (ReactFiberHydrationContext.js), in the style of the
// compiled builds: only a HostComponent (tag 5) moves the cursor back.
const FUNCTION_SOURCE = [
  `function ${FUNCTION_NAME}(fiber) {`,
  '  if (fiber !== hydrationParentFiber) return;',
  '  if (!isHydrating) {',
  '    popToNextHostParent(fiber);',
  '    isHydrating = !0;',
  '    return;',
  '  }',
  '  popToNextHostParent(fiber);',
  '  5 === fiber.tag &&',
  '    null != fiber.stateNode &&',
  '    (nextHydratableInstance = fiber.stateNode);',
  '}',
  '',
].join('\n');

const RESET_ANCHOR = 'function resetHydrationState() {';
// replaySuspendedUnitOfWork: `case 5: resetHooksOnUnwind(x); default: unwindInterruptedWork(`
const REPLAY_SOURCE = String.raw`(case 5:\s*resetHooksOnUnwind\((\w+)\);)(\s*default:\s*unwindInterruptedWork\()`;

function countOccurrences(haystack, needle) {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/**
 * @param {string} source a vendored react-dom client build
 * @returns {{ source: string, status: 'patched' | 'already' | 'other-version' | 'no-match' }}
 */
function applyReplayFix(source) {
  if (source.includes(FUNCTION_NAME)) return { source, status: 'already' };
  if (!source.includes(PATCHED_FOR)) return { source, status: 'other-version' };

  const replayMatches = source.match(new RegExp(REPLAY_SOURCE, 'g')) || [];
  if (countOccurrences(source, RESET_ANCHOR) !== 1 || replayMatches.length !== 1) {
    return { source, status: 'no-match' };
  }

  let out = source.replace(RESET_ANCHOR, `${FUNCTION_SOURCE}${RESET_ANCHOR}`);
  out = out.replace(
    new RegExp(REPLAY_SOURCE),
    (_match, head, fiberVar, tail) => `${head} ${FUNCTION_NAME}(${fiberVar});${tail}`,
  );
  return { source: out, status: 'patched' };
}

/** @this {{ resourcePath: string, emitError: (e: Error) => void, emitWarning: (e: Error) => void }} */
function reactHydrationReplayFixLoader(source) {
  const result = applyReplayFix(source);
  if (result.status === 'no-match') {
    // The exact React build the backport targets, but the code moved: stop the
    // build rather than ship a page that silently re-renders on the client.
    this.emitError(
      new Error(
        `react-hydration-replay-fix: could not apply the backport to ${this.resourcePath}. ` +
          'Re-check scripts/react-hydration-replay-fix.cjs against this React build.',
      ),
    );
  } else if (result.status === 'other-version') {
    this.emitWarning(
      new Error(
        `react-hydration-replay-fix: ${this.resourcePath} is not React ${PATCHED_FOR}; skipped. ` +
          'If this React already contains facebook/react#35494, remove the loader (next.config.ts).',
      ),
    );
  }
  return result.source;
}

module.exports = reactHydrationReplayFixLoader;
module.exports.applyReplayFix = applyReplayFix;
module.exports.PATCHED_FOR = PATCHED_FOR;
module.exports.FUNCTION_NAME = FUNCTION_NAME;
/** Files the loader runs on (also used by the test). */
module.exports.TARGET_PATTERN =
  /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom(?:-experimental)?[\\/]cjs[\\/]react-dom-(?:client|profiling|unstable_testing)\.(?:production|development|profiling)\.js$/;
