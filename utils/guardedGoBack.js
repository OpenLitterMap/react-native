import {runNextFrame} from './deferWork';

/**
 * One-shot, deferred goBack for a screen with several exit paths.
 *
 * Deferred to the next frame so Fabric reconciliation settles before unmount —
 * a Redux dispatch followed by an immediate goBack crashes Fabric's view
 * recycler. One-shot so that several callers in the same exit (Back button,
 * Done button, the empty-queue effect) pop the screen once: a second pop would
 * skip the screen underneath, or hit "GO_BACK not handled".
 */
export const createGuardedGoBack = navigation => {
    let hasNavigatedBack = false;
    return () => {
        if (hasNavigatedBack) {
            return;
        }
        hasNavigatedBack = true;
        runNextFrame(() => {
            if (navigation.canGoBack()) {
                navigation.goBack();
            }
        });
    };
};
