import { useCallback, useMemo } from 'react';
import type { RefObject } from 'react';
import type { AnyRidePageDisplayProps, IRidePageService, SwipeLockSource } from 'incyclist-services';
import { useRideBackHandler } from './useRideBackHandler';
import { getGestureHintContent } from '../gestureHintContent';
import { composeSwipeGestures, useRemoteKeys, useRideGestures, useSwipeLockGesture } from '../../../hooks';
import type { RemoteKey, RemoteKeyEvent } from '../../../hooks';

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
    // OK opens the Ride Menu, and the menu key toggles it like Back (useRideBackHandler). While the menu, the
    // start overlay or the gesture hint is shown, the keys move the focus as usual.
    const riding = !!displayProps && enabled;
    const menuOpen = !!displayProps?.menuProps;
    // the service offers the hint in every ride, but the pages may have nothing to show in it
    const hintShown = !!displayProps?.gestureHint?.visible && getGestureHintContent({
        workoutAttached: displayProps.workoutAttached || displayProps.rideType === 'Workout',
        loadButtonMode: displayProps.loadButtonMode,
        loadIncrementPct: loadIncrement,
        remoteControls: displayProps.gestureHint.remoteControls,
    }) !== null;
    // the keys move the focus (in the menu, to the hint's "Got it") instead of adjusting the ride
    const keysMoveFocus = menuOpen || hintShown;
    // paused, or the menu offers Resume - the ride may still be 'Started' (not pedalled yet), which
    // pausing leaves as it is, but shows the menu with Resume
    const paused = displayProps?.rideState === 'Paused' || displayProps?.menuProps?.showResume === true;

    // The remote's media keys: Play/Pause pauses and resumes the ride (also with the menu open).
    // Fast Forward / Rewind step through an attached workout like right/left; without a workout
    // right/left change the load in big steps, which these keys don't suggest, so they do nothing.
    const onMediaKey = useCallback((key: RemoteKey) => {
        const service = refService.current;
        if (!riding || !service) return;
        const pause = key === 'pause' || (key === 'playPause' && !paused);
        const resume = key === 'play' || (key === 'playPause' && paused);
        if (pause && !paused) service.onPause();
        else if (resume && paused) service.onResume();
        else if ((key === 'fastForward' || key === 'rewind') && !keysMoveFocus && service.isWorkoutAttached()) {
            onRemoteDirection(key === 'fastForward' ? 'right' : 'left');
        }
    }, [riding, paused, keysMoveFocus, onRemoteDirection, refService]);

    const onRemoteKey = useCallback((event: RemoteKeyEvent) => {
        switch (event.key) {
            case 'up':
            case 'down':
            case 'left':
            case 'right':
                // a held key repeats - one adjustment per press, like one per swipe
                if (riding && !keysMoveFocus && event.repeatCount === 0) onRemoteDirection(event.key);
                break;
            case 'select':
                if (riding && !keysMoveFocus && event.repeatCount === 0) refService.current?.onMenuOpen();
                break;
            case 'menu':
                // a held key repeats - the menu must not open and close all the time
                if (!riding || event.repeatCount !== 0) break;
                if (menuOpen) refService.current?.onMenuClose();
                else refService.current?.onMenuOpen();
                break;
            case 'playPause':
            case 'play':
            case 'pause':
            case 'fastForward':
            case 'rewind':
                if (event.repeatCount === 0) onMediaKey(event.key);
                break;
            default:
                break;
        }
    }, [riding, menuOpen, keysMoveFocus, onRemoteDirection, onMediaKey, refService]);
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
