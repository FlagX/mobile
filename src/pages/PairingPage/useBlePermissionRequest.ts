import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { PermissionService } from '../../services/PermissionsService';
import { getBleBinding } from '../../bindings/ble';
import { useLogging } from '../../hooks';

// once per app session: someone who said no isn't asked again on every visit of the page
let askedThisSession = false;

/** Test-only: a new app session. */
export const resetBlePermissionRequest = (): void => {
    askedThisSession = false;
};

export interface BlePermissionRequest {
    /** asks for the permission, after the explanation where one is needed */
    request: () => void;
    /** the explanation has to be shown now */
    explaining: boolean;
    onContinue: () => void;
    onNotNow: () => void;
}

/**
 * Asks for the Bluetooth permission (location up to Android 11, nearby devices from Android 12) when
 * the rider wants to (`request`), and, on Android only, by itself when the Devices page opens without
 * it - at most once per app session, and not when the page is opened to start a ride (`forRide`),
 * where a system dialog over the start flow tends to be denied by reflex.
 *
 * Up to Android 11, the system dialog asks for the location without saying why, so an explanation
 * comes first.
 *
 * Nothing needs to happen after a grant: the system dialog puts the app in the background for a
 * moment, and when it comes back, App checks the BLE authorization again
 * (`initializeAuthorization()` on the AppState change), which starts the scan.
 */
export const useBlePermissionRequest = (forRide?: boolean): BlePermissionRequest => {
    const { logEvent, logError } = useLogging('PairingPage');
    const [explaining, setExplaining] = useState(false);

    const ask = useCallback(async () => {
        try {
            const granted = await new PermissionService().requestBlePermission();
            logEvent({ message: 'ble permission requested', granted });
            // the answer may have been that the rider can't be asked again
            await getBleBinding().refreshAccess();
        }
        catch (err: any) {
            logError(err, 'useBlePermissionRequest');
        }
    }, [logError, logEvent]);

    const request = useCallback(() => {
        if (new PermissionService().isLocationPermissionNeeded())
            setExplaining(true);
        else
            void ask();
    }, [ask]);

    const onContinue = useCallback(() => {
        setExplaining(false);
        void ask();
    }, [ask]);

    const onNotNow = useCallback(() => {
        setExplaining(false);
        logEvent({ message: 'ble permission explanation dismissed' });
    }, [logEvent]);

    useEffect(() => {
        if (Platform.OS !== 'android' || forRide || askedThisSession) {
            return;
        }

        let active = true;
        const askIfMissing = async () => {
            if (await new PermissionService().hasBlePermission() || !active) {
                return;
            }
            askedThisSession = true;
            request();
        };
        askIfMissing().catch(err => logError(err, 'useBlePermissionRequest'));
        return () => { active = false; };
        // only when the page opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { request, explaining, onContinue, onNotNow };
};
