import { useEffect } from 'react';
import type { RefObject } from 'react';
import { BackHandler, Platform } from 'react-native';
import type { AnyRidePageDisplayProps, IRidePageService } from 'incyclist-services';
import { useLogging } from '../../../hooks/logging';

/**
 * Android Back (button, or the system back gesture from the screen edge) must never quit the app
 * in the middle of a ride - a swipe from the edge to reveal the system bars can be read as Back.
 * While riding, Back toggles the Ride Menu (where the ride can be left deliberately).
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

    useEffect(() => {
        if (Platform.OS !== 'android' || !riding) {
            return undefined;
        }
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            logEvent({ message: 'back during ride', menuOpen, eventSource: 'user' });
            if (menuOpen) {
                refService.current?.onMenuClose();
            } else {
                refService.current?.onMenuOpen();
            }
            return true;
        });
        return () => sub.remove();
    }, [riding, menuOpen, refService, logEvent]);
};
