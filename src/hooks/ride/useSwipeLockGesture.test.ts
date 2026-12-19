import { renderHook, act } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useSwipeLockGesture, LOCK_HOLD_MS, LOCK_MAX_MOVE_DP, LOCK_POINTERS } from './useSwipeLockGesture';

const mockLogEvent = jest.fn();

jest.mock('react-native-device-info', () => ({ getVersion: () => '1.0.19' }));
jest.mock('../logging', () => ({
    useLogging: () => ({ logEvent: mockLogEvent, logError: jest.fn() }),
}));

let capturedOnStart: (() => void) | undefined;
const mockLongPress: any = {
    numberOfPointers: jest.fn(() => mockLongPress),
    minDuration: jest.fn(() => mockLongPress),
    maxDistance: jest.fn(() => mockLongPress),
    onStart: jest.fn((cb: any) => {
        capturedOnStart = cb;
        return mockLongPress;
    }),
};
jest.mock('react-native-gesture-handler', () => ({
    Gesture: { LongPress: jest.fn(() => mockLongPress) },
}));

describe('useSwipeLockGesture', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Platform.OS = 'ios';
        capturedOnStart = undefined;
    });

    it('builds a two-finger, 1.5 s, 10 dp long press', () => {
        const { result } = renderHook(() => useSwipeLockGesture({ locked: false, onToggle: jest.fn() }));
        expect(result.current.gesture).toBe(mockLongPress);
        expect(mockLongPress.numberOfPointers).toHaveBeenCalledWith(LOCK_POINTERS);
        expect(mockLongPress.minDuration).toHaveBeenCalledWith(LOCK_HOLD_MS);
        expect(mockLongPress.maxDistance).toHaveBeenCalledWith(LOCK_MAX_MOVE_DP);
        expect(LOCK_POINTERS).toBe(2);
        expect(LOCK_HOLD_MS).toBe(1500);
        expect(LOCK_MAX_MOVE_DP).toBe(10);
    });

    it('locks when currently unlocked', () => {
        const onToggle = jest.fn();
        const onFeedback = jest.fn();
        renderHook(() => useSwipeLockGesture({ locked: false, onToggle, onFeedback }));
        act(() => capturedOnStart!());
        expect(onToggle).toHaveBeenCalledWith('gesture');
        expect(onFeedback).toHaveBeenCalledWith('Swipes locked');
        expect(mockLogEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'gesture triggered', action: 'lock-swipes' }));
    });

    it('unlocks when currently locked', () => {
        const onFeedback = jest.fn();
        renderHook(() => useSwipeLockGesture({ locked: true, onToggle: jest.fn(), onFeedback }));
        act(() => capturedOnStart!());
        expect(onFeedback).toHaveBeenCalledWith('Swipes unlocked');
    });
});

describe('composeSwipeGestures', () => {
    const { composeSwipeGestures } = require('./useSwipeLockGesture');

    it('composes both gestures, applying enabled to each', () => {
        const rnGesture = require('react-native-gesture-handler').Gesture;
        rnGesture.Simultaneous = jest.fn((...g: any[]) => ({ composed: g }));
        const pan: any = { enabled: jest.fn(() => 'pan-enabled') };
        const lock: any = { enabled: jest.fn(() => 'lock-enabled') };
        Platform.OS = 'ios';

        const result = composeSwipeGestures(pan, lock, false);

        expect(pan.enabled).toHaveBeenCalledWith(false);
        expect(lock.enabled).toHaveBeenCalledWith(false);
        expect(result).toEqual({ composed: ['pan-enabled', 'lock-enabled'] });
    });

    it('returns undefined when a gesture is missing', () => {
        expect(composeSwipeGestures(undefined, {}, true)).toBeUndefined();
    });
});
