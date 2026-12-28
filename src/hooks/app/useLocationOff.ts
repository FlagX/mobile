import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { PermissionService } from '../../services/PermissionsService';

/**
 * Whether Android's Location is switched off on a device that needs it to search for Bluetooth
 * devices (Android 11 and older). The app's permission is a separate thing: even with it, Android
 * holds the scan back while Location is off, and doesn't report an error.
 *
 * Checked when mounted, when the app comes back to the front (e.g. from the device's settings) or
 * the quick settings above it are closed, and whenever `recheck` changes.
 *
 * @returns `undefined` until the first check is done
 */
export const useLocationOff = (recheck?: unknown): boolean | undefined => {
    const [off, setOff] = useState<boolean | undefined>(undefined);

    useEffect(() => {
        let active = true;
        const check = async () => {
            let enabled = true;
            if (Platform.OS === 'android') {
                try {
                    enabled = await new PermissionService().hasLocationServicesEnabled();
                } catch {
                    // unknown: don't blame Location
                }
            }
            if (active) setOff(!enabled);
        };

        void check();
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') void check();
        });
        // Android only: the quick settings take the focus, but the app stays 'active' below them
        const focusSub = Platform.OS === 'android' ? AppState.addEventListener('focus', () => { void check(); }) : undefined;
        return () => {
            active = false;
            sub?.remove();
            focusSub?.remove();
        };
    }, [recheck]);

    return off;
};
