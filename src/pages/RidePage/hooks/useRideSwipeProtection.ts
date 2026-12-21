import { useCallback, useMemo } from 'react';
import type { RefObject } from 'react';
import type { AnyRidePageDisplayProps, IRidePageService, SwipeLockSource } from 'incyclist-services';
import { useRideBackHandler } from './useRideBackHandler';
import { composeSwipeGestures, useRemoteKeys, useRideGestures, useSwipeLockGesture } from '../../../hooks';
import type { RemoteKeyEvent } from '../../../hooks';

/**
 * Wires the swipe protection of the page service (INC-134) into a ride page, identical for the
 * Workout, GPX and Video ride: the pan gesture honours the persisted lock, the two-finger lock
 * gesture is composed with it, and the UNDO handlers for the bursts are provided.
 *
 * `enabled` is applied to the composed gesture (the Video page keeps its detector mounted while
 * the start overlay is shown and merely disables it).
 */
export const useRideSwipeProtection = (
    displayProps: AnyRidePageDisplayProps | null,
    refService: RefObject<IRidePageService | null>,
) => {
    useRideBackHandler(displayProps, refService);

    const locked = displayProps?.swipeLock?.locked ?? false;
    const enabled = !displayProps?.startOverlayProps;

    const { gesture: pan, feedback, showFeedback, loadIncrement, onRemoteDirection } = useRideGestures({ swipesLocked: locked });

    // TV remote (Android TV / Fire TV): while riding, the direction keys do what the swipes do,
    // and the menu key toggles the Ride Menu like Back (useRideBackHandler). While the menu, the
    // start overlay or the gesture hint is shown, the keys move the focus as usual.
    const riding = !!displayProps && enabled;
    const menuOpen = !!displayProps?.menuProps;
    const hintShown = !!displayProps?.gestureHint?.visible;
    // the keys move the focus (in the menu, to the hint's "Got it") instead of adjusting the ride
    const keysMoveFocus = menuOpen || hintShown;
    const onRemoteKey = useCallback((event: RemoteKeyEvent) => {
        switch (event.key) {
            case 'up':
            case 'down':
            case 'left':
            case 'right':
                // a held key repeats - one adjustment per press, like one per swipe
                if (riding && !keysMoveFocus && event.repeatCount === 0) onRemoteDirection(event.key);
                break;
            case 'menu':
                if (!riding) break;
                if (menuOpen) refService.current?.onMenuClose();
                else refService.current?.onMenuOpen();
                break;
            default:
                break;
        }
    }, [riding, menuOpen, keysMoveFocus, onRemoteDirection, refService]);
    useRemoteKeys(onRemoteKey, { captureDirectionKeys: riding && !keysMoveFocus });

    const onToggleSwipeLock = useCallback(
        (source: SwipeLockSource) => refService.current?.onToggleSwipeLock(source),
        [refService]
    );
    const { gesture: lock } = useSwipeLockGesture({ locked, onToggle: onToggleSwipeLock, onFeedback: showFeedback });

    const gesture = useMemo(() => composeSwipeGestures(pan, lock, enabled), [pan, lock, enabled]);

    const onUndoStepBurst = useCallback(() => refService.current?.onUndoStepBurst(), [refService]);
    const onUndoLoadBurst = useCallback(() => refService.current?.onUndoLoadBurst(), [refService]);

    return { gesture, feedback, loadIncrement, onUndoStepBurst, onUndoLoadBurst };
};
