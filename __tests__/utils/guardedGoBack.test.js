import {createGuardedGoBack} from '../../utils/guardedGoBack';

const makeNavigation = (canGoBack = true, isFocused = true) => ({
    canGoBack: jest.fn(() => canGoBack),
    isFocused: jest.fn(() => isFocused),
    goBack: jest.fn()
});

describe('createGuardedGoBack', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('defers the pop to the next frame', () => {
        const navigation = makeNavigation();
        createGuardedGoBack(navigation)();
        expect(navigation.goBack).not.toHaveBeenCalled();
        jest.advanceTimersByTime(50);
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('pops once when the Back button and the empty-queue effect both exit', () => {
        const navigation = makeNavigation();
        const exit = createGuardedGoBack(navigation);
        exit();
        exit();
        jest.advanceTimersByTime(50);
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('does not pop when there is nothing to go back to', () => {
        const navigation = makeNavigation(false);
        createGuardedGoBack(navigation)();
        jest.advanceTimersByTime(50);
        expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('does not pop when the user has already left the screen', () => {
        // e.g. system Back during a pending save: when the save resolves, the
        // screen underneath is focused and must not be popped.
        const navigation = makeNavigation(true, false);
        createGuardedGoBack(navigation)();
        jest.advanceTimersByTime(50);
        expect(navigation.goBack).not.toHaveBeenCalled();
    });
});
