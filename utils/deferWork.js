/**
 * Replacements for InteractionManager.runAfterInteractions, which React Native
 * 0.88 removed (it throws in dev and is undefined in release).
 *
 * Two helpers because the old call sites did two different jobs:
 *   runNextFrame — for things the user is waiting on (navigation after a tap).
 *                  Runs on the next frame, so a Redux update can commit first.
 *   runWhenIdle  — for background work (ranking, deferred panels) that may wait.
 *
 * Both return {cancel}.
 */

// Upper bound on how long idle work may be postponed while the UI stays busy.
const IDLE_TIMEOUT_MS = 500;

export const runNextFrame = fn => {
    const id = requestAnimationFrame(() => fn());
    return {cancel: () => cancelAnimationFrame(id)};
};

export const runWhenIdle = fn => {
    if (typeof global.requestIdleCallback === 'function') {
        const id = global.requestIdleCallback(() => fn(), {
            timeout: IDLE_TIMEOUT_MS
        });
        return {cancel: () => global.cancelIdleCallback?.(id)};
    }
    const id = setTimeout(fn, 0);
    return {cancel: () => clearTimeout(id)};
};
