import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useAppState } from 'incyclist-services';
import type { PairingDisplayProps } from 'incyclist-services';
import { useLogging } from '../../hooks';
import { navigate } from '../../services';

type Buttons = PairingDisplayProps['buttons'];
type Helper = PairingDisplayProps['helper'];

/**
 * Android Back on the Devices page that is shown before a ride does what its Cancel button does.
 * Otherwise the app-level handler (useExitOnBack) would close the app. When Start is the only
 * button, this opens the page that Cancel would open. While the "Can't find your trainer?" panel is
 * open, Back only closes the panel.
 *
 * Registered after the app-level handler, so it is asked first.
 */
export const useCancelRideOnBack = (forRide: boolean | undefined, buttons: Buttons, helper?: Helper): void => {
    const { logEvent, logError } = useLogging('PairingPage');
    const refButtons = useRef(buttons);
    refButtons.current = buttons;
    const refHelper = useRef(helper);
    refHelper.current = helper;

    useEffect(() => {
        if (Platform.OS !== 'android' || !forRide) {
            return undefined;
        }
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            const openHelper = refHelper.current?.phase === 'hidden' ? undefined : refHelper.current;
            if (openHelper) {
                logEvent({ message: 'back closes helper', eventSource: 'user' });
                openHelper.onDismiss();
                return true;
            }

            logEvent({ message: 'back before ride', eventSource: 'user' });
            const cancel = refButtons.current?.find(button => button.label === 'Cancel');
            if (cancel) {
                // typed as a promise, but Cancel returns nothing
                Promise.resolve(cancel.onClick()).catch((err: Error) => logError(err, 'cancelOnBack'));
            } else {
                navigate(useAppState().getPersistedState('page') ?? 'routes');
            }
            return true;
        });
        return () => sub.remove();
    }, [forRide, logEvent, logError]);
};
