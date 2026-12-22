'use strict';

/**
 * Webpack pre-loader: backports two upstream fixes into the React DOM that
 * Next.js 15.5 vendors (`next/dist/compiled/react-dom`,
 * 19.2.0-canary-0bdb9206-20250818).
 *
 * 1. facebook/react#35494, "Correctly handle replaying when hydrating".
 *    When a host element (a <div>, <main>, ...) suspends while React
 *    reconciles its children during hydration — one child is a lazy chunk of
 *    the RSC payload or a client component whose chunk has not finished
 *    loading — React later replays that element. The replay runs beginWork
 *    again, but the hydration cursor still points inside the element (at its
 *    first child), so React tries to claim the child as the element itself
 *    and throws minified error #418. React then throws away the server HTML
 *    and renders the whole page again on the client, on a fraction of loads.
 *    The fix puts the cursor back on the element's own DOM node first.
 *
 * 2. facebook/react#36134, the wake-up lost during a render. A navigation
 *    whose data arrives exactly while React is drawing it resolves inside
 *    `wakeable.then(ping, ping)`: the ping runs in the render phase, where
 *    React may not restart — and it also forgot to write the ping down. The
 *    transition then stays suspended for ever: the address does not change,
 *    the list does not follow, until something else navigates. Measured on
 *    the panel (2026-12-22): most taps in the first two seconds after a page
 *    opened were lost. The fix records the ping, so the finished render is
 *    retried instead of parked.
 *
 * The loader rewrites every vendored react-dom client build at build time, so
 * node_modules is never edited and the webpack cache cannot serve an
 * unpatched copy (the loader is part of the module's identifier).
 *
 * Remove this file and the rule in next.config.ts when Next.js ships a React
 * that contains both (React 19.3 / Next.js 16.x). The unit test
 * (tests/react-dom-fixes.test.ts) fails as soon as the vendored React version
 * changes, so the upgrade cannot skip that check.
 */

/** The vendored build these backports were written and verified against. */
const PATCHED_FOR = '0bdb9206-20250818';

const REPLAY_FUNCTION = 'popHydrationStateOnInterruptedWork';
const PING_MARKER = '/* ping kept: facebook/react#36134 */';

// Same body as upstream (ReactFiberHydrationContext.js), in the style of the
// compiled builds: only a HostComponent (tag 5) moves the cursor back.
const REPLAY_FUNCTION_SOURCE = [
  `function ${REPLAY_FUNCTION}(fiber) {`,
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
// pingSuspendedRoot: `? notRendering && prepareFreshStack(root, 0) : (pinged |= lanes)`
const PING_SOURCE = String.raw`\?\s*(0 === \(executionContext & 2\)|\(executionContext & RenderContext\) === NoContext)\s*&&\s*prepareFreshStack\(root, 0\)\s*:\s*\(workInProgressRootPingedLanes \|= pingedLanes\)`;

function countOccurrences(haystack, needle) {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

const matches = (source, pattern) => (source.match(new RegExp(pattern, 'g')) || []).length;

function withReplayFix(source) {
  if (countOccurrences(source, RESET_ANCHOR) !== 1 || matches(source, REPLAY_SOURCE) !== 1) return null;
  return source
    .replace(RESET_ANCHOR, `${REPLAY_FUNCTION_SOURCE}${RESET_ANCHOR}`)
    .replace(
      new RegExp(REPLAY_SOURCE),
      (_match, head, fiberVar, tail) => `${head} ${REPLAY_FUNCTION}(${fiberVar});${tail}`,
    );
}

function withPingFix(source) {
  if (matches(source, PING_SOURCE) !== 1) return null;
  return source.replace(
    new RegExp(PING_SOURCE),
    (_match, notRendering) =>
      `? ${notRendering}\n        ? prepareFreshStack(root, 0)\n        : ${PING_MARKER} (workInProgressRootPingedLanes |= pingedLanes)\n      : (workInProgressRootPingedLanes |= pingedLanes)`,
  );
}

/**
 * @param {string} source a vendored react-dom client build
 * @returns {{ source: string, status: 'patched' | 'already' | 'other-version' | 'no-match' }}
 */
function applyReactDomFixes(source) {
  if (source.includes(REPLAY_FUNCTION) && source.includes(PING_MARKER)) return { source, status: 'already' };
  if (!source.includes(PATCHED_FOR)) return { source, status: 'other-version' };
  const replayed = withReplayFix(source);
  const out = replayed === null ? null : withPingFix(replayed);
  return out === null ? { source, status: 'no-match' } : { source: out, status: 'patched' };
}

/** @this {{ resourcePath: string, emitError: (e: Error) => void, emitWarning: (e: Error) => void }} */
function reactDomFixesLoader(source) {
  const result = applyReactDomFixes(source);
  if (result.status === 'no-match') {
    // The exact React build the backports target, but the code moved: stop the
    // build rather than ship pages that re-render or ignore taps.
    this.emitError(
      new Error(
        `react-dom-fixes: could not apply the backports to ${this.resourcePath}. ` +
          'Re-check scripts/react-dom-fixes.cjs against this React build.',
      ),
    );
  } else if (result.status === 'other-version') {
    this.emitWarning(
      new Error(
        `react-dom-fixes: ${this.resourcePath} is not React ${PATCHED_FOR}; skipped. ` +
          'If this React already contains facebook/react#35494 and #36134, remove the loader (next.config.ts).',
      ),
    );
  }
  return result.source;
}

module.exports = reactDomFixesLoader;
module.exports.applyReactDomFixes = applyReactDomFixes;
module.exports.PATCHED_FOR = PATCHED_FOR;
module.exports.REPLAY_FUNCTION = REPLAY_FUNCTION;
module.exports.PING_MARKER = PING_MARKER;
/** Files the loader runs on (also used by the test). */
module.exports.TARGET_PATTERN =
  /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom(?:-experimental)?[\\/]cjs[\\/]react-dom-(?:client|profiling|unstable_testing)\.(?:production|development|profiling)\.js$/;
