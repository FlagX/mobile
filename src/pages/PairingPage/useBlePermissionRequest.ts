import { useEffect } from 'react';
import { Platform } from 'react-native';
import { PermissionService } from '../../services/PermissionsService';
import { useLogging } from '../../hooks';

/**
 * Android only: asks for the Bluetooth permission (location up to Android 11, nearby devices
 * from Android 12) when the page opens without it, as the Bluetooth settings' "Grant Permissions"
 * does - and on a grant, makes the interface pick it up.
 *
 * Without the permission the page only said that the trainer can't be reached ("Pedal to wake
 * it"), or that Bluetooth is off; the permission could only be granted from the Bluetooth
 * settings behind the Bluetooth icon. Android itself stops showing the request once it was
 * denied twice, so this doesn't ask forever.
 */
export const useBlePermissionRequest = (onGranted: () => void) => {
    const { logEvent, logError } = useLogging('PairingPage');

    useEffect(() => {
        if (Platform.OS !== 'android') {
            return;
        }

        const permissions = new PermissionService();
        const ask = async () => {
            if (await permissions.hasBlePermission()) {
                return;
            }
            const granted = await permissions.requestBlePermission();
            logEvent({ message: 'ble permission requested', granted });
            if (granted) {
                onGranted();
            }
        };
        ask().catch(err => logError(err, 'useBlePermissionRequest'));
        // only when the page opens: a changed callback must not ask again
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
};
