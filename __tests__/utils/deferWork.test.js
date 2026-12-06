import {runNextFrame, runWhenIdle} from '../../utils/deferWork';

describe('runNextFrame', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('does not run synchronously, then runs once on the next frame', () => {
        const fn = jest.fn();
        runNextFrame(fn);
        expect(fn).not.toHaveBeenCalled();
        jest.advanceTimersByTime(50);
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('does not run after cancel', () => {
        const fn = jest.fn();
        runNextFrame(fn).cancel();
        jest.advanceTimersByTime(50);
        expect(fn).not.toHaveBeenCalled();
    });
});

describe('runWhenIdle', () => {
    const realRic = global.requestIdleCallback;
    const realCic = global.cancelIdleCallback;

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        jest.useRealTimers();
        global.requestIdleCallback = realRic;
        global.cancelIdleCallback = realCic;
    });

    it('uses requestIdleCallback with a timeout so work is never starved', () => {
        const ric = jest.fn(() => 7);
        global.requestIdleCallback = ric;
        global.cancelIdleCallback = jest.fn();
        const fn = jest.fn();

        runWhenIdle(fn);

        expect(fn).not.toHaveBeenCalled();
        expect(ric).toHaveBeenCalledTimes(1);
        expect(ric.mock.calls[0][1]).toEqual({timeout: expect.any(Number)});
        ric.mock.calls[0][0]();
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('cancels the idle callback', () => {
        global.requestIdleCallback = jest.fn(() => 7);
        global.cancelIdleCallback = jest.fn();

        runWhenIdle(jest.fn()).cancel();

        expect(global.cancelIdleCallback).toHaveBeenCalledWith(7);
    });

    it('falls back to a timer when requestIdleCallback is unavailable', () => {
        global.requestIdleCallback = undefined;
        const fn = jest.fn();

        runWhenIdle(fn);

        expect(fn).not.toHaveBeenCalled();
        jest.runAllTimers();
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('does not run the fallback after cancel', () => {
        global.requestIdleCallback = undefined;
        const fn = jest.fn();

        runWhenIdle(fn).cancel();
        jest.runAllTimers();

        expect(fn).not.toHaveBeenCalled();
    });
});
