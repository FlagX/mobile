import { useCallback, useMemo } from 'react';
import type { RefObject } from 'react';
import type { AnyRidePageDisplayProps, IRidePageService, SwipeLockSource } from 'incyclist-services';
import { useRideBackHandler } from './useRideBackHandler';
import { composeSwipeGestures, useRideGestures, useSwipeLockGesture } from '../../../hooks';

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

    const { gesture: pan, feedback, showFeedback, loadIncrement } = useRideGestures({ swipesLocked: locked });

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
