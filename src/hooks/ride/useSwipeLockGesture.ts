import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import { useLogging } from '../logging';
import { vibrateSafely } from './haptics';

// Conditional import to prevent Storybook/web from crashing (same pattern as useRideGestures)
let Gesture: any;
try {
    if (Platform.OS !== 'web') {
        ({ Gesture } = require('react-native-gesture-handler'));
    }
} catch {
    Gesture = undefined;
}

// Tunable starting values (INC-134): two fingers kept still for 1.5 s toggle the swipe lock.
// A towel wipe moves, one finger can not trigger it, so it can not happen by accident.
export const LOCK_HOLD_MS = 1500;
export const LOCK_MAX_MOVE_DP = 10;
// RNGH 2.30 LongPress has no minPointers(); numberOfPointers() is its (exact-count) equivalent
export const LOCK_POINTERS = 2;

export type SwipeLockSource = 'menu' | 'gesture';

export interface UseSwipeLockGestureParams {
    /** current lock state (page service display prop `swipeLock.locked`) */
    locked: boolean;
    /** toggles the lock (page service `onToggleSwipeLock`) */
    onToggle: (source: SwipeLockSource) => void;
    /** shows a toast, e.g. `showFeedback` of useRideGestures */
    onFeedback?: (message: string) => void;
}

export interface UseSwipeLockGestureResult {
    /** Pass to <GestureDetector>, composed with the pan gesture of useRideGestures
     * (Gesture.Simultaneous); undefined on web/Storybook. */
    gesture: any;
}

export const useSwipeLockGesture = ({ locked, onToggle, onFeedback }: UseSwipeLockGestureParams): UseSwipeLockGestureResult => {
    const { logEvent, logError } = useLogging('SwipeLockGesture');

    // fires once the hold time has elapsed with both fingers still down; a shorter or moving hold never starts
    const handleHoldComplete = useCallback(() => {
        const willLock = !locked;
        logEvent({ message: 'gesture triggered', gesture: 'two-finger-hold', action: willLock ? 'lock-swipes' : 'unlock-swipes', eventSource: 'user' });
        vibrateSafely(err => logError(err, 'swipeLock - vibrate'));
        onToggle('gesture');
        onFeedback?.(willLock ? 'Swipes locked' : 'Swipes unlocked');
    }, [locked, onToggle, onFeedback, logEvent, logError]);

    const gesture = useMemo(() => {
        if (!Gesture) {
            return undefined;
        }
        return Gesture.LongPress()
            .numberOfPointers(LOCK_POINTERS)
            .minDuration(LOCK_HOLD_MS)
            .maxDistance(LOCK_MAX_MOVE_DP)
            .onStart(handleHoldComplete);
    }, [handleHoldComplete]);

    return { gesture };
};
