import { useEffect } from 'react';
import { Platform } from 'react-native';
import { PermissionService } from '../../services/PermissionsService';
import { useLogging } from '../../hooks';

// once per app session: someone who said no isn't asked again on every visit of the page
let askedThisSession = false;

/** Test-only: a new app session. */
export const resetBlePermissionRequest = (): void => {
    askedThisSession = false;
};

/**
 * Android only: asks for the Bluetooth permission (location up to Android 11, nearby devices
 * from Android 12) when the Devices page opens without it, as the Bluetooth settings' "Grant
 * Permissions" does - at most once per app session, and not when the page is opened to start a
 * ride (`forRide`), where a system dialog over the start flow tends to be denied by reflex.
 *
 * Without the permission the page only said that the trainer can't be reached ("Pedal to wake
 * it"), or that Bluetooth is off; the permission could only be granted from the Bluetooth
 * settings behind the Bluetooth icon.
 *
 * Nothing needs to happen after a grant: the system dialog puts the app in the background for a
 * moment, and when it comes back, App checks the BLE authorization again
 * (`initializeAuthorization()` on the AppState change), which starts the scan.
 */
export const useBlePermissionRequest = (forRide?: boolean) => {
    const { logEvent, logError } = useLogging('PairingPage');

    useEffect(() => {
        if (Platform.OS !== 'android' || forRide || askedThisSession) {
            return;
        }

        const permissions = new PermissionService();
        const ask = async () => {
            if (await permissions.hasBlePermission()) {
                return;
            }
            askedThisSession = true;
            const granted = await permissions.requestBlePermission();
            logEvent({ message: 'ble permission requested', granted });
        };
        ask().catch(err => logError(err, 'useBlePermissionRequest'));
        // only when the page opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
};
