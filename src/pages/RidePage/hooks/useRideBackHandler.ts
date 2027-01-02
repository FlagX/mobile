import { useEffect } from 'react';
import type { RefObject } from 'react';
import { BackHandler, Platform } from 'react-native';
import type { AnyRidePageDisplayProps, IRidePageService } from 'incyclist-services';
import { hasRemoteKeys } from '../../../bindings/remoteKeys';
import { useLogging } from '../../../hooks/logging';

/** Which burst the swipe toast offers to undo - a step burst wins, like in getSwipeToast() */
const getOpenUndo = (displayProps: AnyRidePageDisplayProps | null): 'step' | 'load' | undefined => {
    const { stepBurst, loadBurst } = displayProps ?? {};
    if (stepBurst) {
        return stepBurst.canUndo ? 'step' : undefined;
    }
    return loadBurst?.canUndo ? 'load' : undefined;
};

/**
 * Android Back (button, or the system back gesture from the screen edge) must never quit the app
 * in the middle of a ride - a swipe from the edge to reveal the system bars can be read as Back.
 * While riding, Back toggles the Ride Menu (where the ride can be left deliberately).
 *
 * On a TV, where the UNDO button of the swipe toast can't be reached while riding, Back is UNDO for
 * as long as the toast offers it.
 *
 * Registered after the app-level handler, so it is asked first; the app-level quit only
 * remains for the start overlay.
 */
export const useRideBackHandler = (
    displayProps: AnyRidePageDisplayProps | null,
    refService: RefObject<IRidePageService | null>,
) => {
    const { logEvent } = useLogging('RideBackHandler');
    const riding = !!displayProps && !displayProps.startOverlayProps;
    const menuOpen = !!displayProps?.menuProps;
    const undo = hasRemoteKeys() && !menuOpen ? getOpenUndo(displayProps) : undefined;

    useEffect(() => {
        if (Platform.OS !== 'android' || !riding) {
            return undefined;
        }
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            logEvent({ message: 'back during ride', menuOpen, undo, eventSource: 'user' });
            if (undo === 'step') {
                refService.current?.onUndoStepBurst();
            } else if (undo === 'load') {
                refService.current?.onUndoLoadBurst();
            } else if (menuOpen) {
                refService.current?.onMenuClose();
            } else {
                refService.current?.onMenuOpen();
            }
            return true;
        });
        return () => sub.remove();
    }, [riding, menuOpen, undo, refService, logEvent]);
};
