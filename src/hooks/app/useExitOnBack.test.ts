import { renderHook } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import { useExitOnBack, EXIT_TIMEOUT_MS } from './useExitOnBack';

const mockFlushLogs = jest.fn();
const mockQuit = jest.fn();

jest.mock('../../services', () => ({
    flushLogs: () => mockFlushLogs(),
}));
jest.mock('../../bindings/ui', () => ({
    getUIBinding: () => ({ quit: () => mockQuit() }),
}));

const setOS = (os: 'android' | 'ios') => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};

// lets pending promise callbacks run
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

describe('useExitOnBack', () => {
    const originalOS = Platform.OS;
    let pressBack: () => boolean | null | undefined;
    const logEvent = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers();
        setOS('android');
        mockFlushLogs.mockResolvedValue(undefined);
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
            pressBack = handler as () => boolean;
            return { remove: jest.fn() };
        });
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    afterAll(() => {
        setOS(originalOS as 'android' | 'ios');
    });

    it('keeps Back from Android, runs onAppExit and the log flush, then quits', async () => {
        const order: string[] = [];
        const onAppExit = jest.fn(async () => { order.push('exit'); });
        mockFlushLogs.mockImplementation(async () => { order.push('flush'); });
        mockQuit.mockImplementation(() => { order.push('quit'); });
        renderHook(() => useExitOnBack({ onAppExit, logEvent }));

        expect(pressBack()).toBe(true);
        await flush();

        expect(order).toEqual(['exit', 'flush', 'quit']);
    });

    it('ignores a second Back while the app is closing', async () => {
        let finishExit: () => void = () => undefined;
        const onAppExit = jest.fn(() => new Promise<void>(resolve => { finishExit = resolve; }));
        renderHook(() => useExitOnBack({ onAppExit, logEvent }));

        expect(pressBack()).toBe(true);
        expect(pressBack()).toBe(true);
        finishExit();
        await flush();

        expect(onAppExit).toHaveBeenCalledTimes(1);
        expect(mockQuit).toHaveBeenCalledTimes(1);
    });

    it('quits after the timeout when onAppExit never settles', async () => {
        const onAppExit = jest.fn(() => new Promise<void>(() => undefined));
        renderHook(() => useExitOnBack({ onAppExit, logEvent }));

        pressBack();
        await flush();
        expect(mockQuit).not.toHaveBeenCalled();

        jest.advanceTimersByTime(EXIT_TIMEOUT_MS);
        await flush();
        expect(mockQuit).toHaveBeenCalledTimes(1);
    });

    it('quits when onAppExit fails', async () => {
        const onAppExit = jest.fn(() => Promise.reject(new Error('failed')));
        renderHook(() => useExitOnBack({ onAppExit, logEvent }));

        pressBack();
        await flush();

        expect(mockQuit).toHaveBeenCalledTimes(1);
    });

    it('handles Back again after an exit that did not end the process', async () => {
        const onAppExit = jest.fn(async () => undefined);
        renderHook(() => useExitOnBack({ onAppExit, logEvent }));

        pressBack();
        await flush();
        pressBack();
        await flush();

        expect(onAppExit).toHaveBeenCalledTimes(2);
        expect(mockQuit).toHaveBeenCalledTimes(2);
    });

    it('does nothing on iOS', () => {
        setOS('ios');
        renderHook(() => useExitOnBack({ onAppExit: jest.fn(), logEvent }));

        expect(BackHandler.addEventListener).not.toHaveBeenCalled();
    });
});
