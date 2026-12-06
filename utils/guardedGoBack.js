import {runNextFrame} from './deferWork';

/**
 * One-shot, deferred goBack for a screen with several exit paths.
 *
 * Deferred to the next frame so Fabric reconciliation settles before unmount —
 * a Redux dispatch followed by an immediate goBack crashes Fabric's view
 * recycler. One-shot so that several callers in the same exit (Back button,
 * Done button, the empty-queue effect) pop the screen once: a second pop would
 * skip the screen underneath, or hit "GO_BACK not handled". It also does
 * nothing once the screen is no longer focused, so async work that finishes
 * after the user has left cannot pop whatever they navigated to.
 */
export const createGuardedGoBack = navigation => {
    let hasNavigatedBack = false;
    return () => {
        if (hasNavigatedBack) {
            return;
        }
        hasNavigatedBack = true;
        runNextFrame(() => {
            // isFocused: if the user already left (system Back or the iOS back
            // gesture during a pending save), the screen underneath is the
            // focused one and a pop here would remove it instead.
            if (navigation.isFocused() && navigation.canGoBack()) {
                navigation.goBack();
            }
        });
    };
};
