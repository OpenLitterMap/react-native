import {createGuardedGoBack} from '../../utils/guardedGoBack';

const makeNavigation = (canGoBack = true) => ({
    canGoBack: jest.fn(() => canGoBack),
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
});
