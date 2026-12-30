import { useCallback, useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import type { BluetoothAction, MobilePairingPageService } from 'incyclist-services';
import { getBleBinding } from '../../bindings/ble';
import { PermissionService } from '../../services/PermissionsService';
import { useLogging } from '../../hooks';

/**
 * Keeps the page service up to date about the Bluetooth access while the page is open, and carries
 * out what the page service offers to solve a Bluetooth issue.
 *
 * The access is checked when the page opens and when the quick settings above it are closed: they
 * only take the focus, the app stays 'active' below them (Android). When the app comes back to the
 * front, App has it checked.
 *
 * @param service the page service
 * @param requestPermission asks for the Bluetooth permission
 * @returns the handler for the page service's Bluetooth actions
 */
export const useBluetoothAccess = (service: MobilePairingPageService, requestPermission: () => void) => {
    const { logEvent, logError } = useLogging('PairingPage');

    useEffect(() => {
        const ble = getBleBinding();
        const check = () => {
            ble.refreshAccess().catch(err => logError(err, 'useBluetoothAccess'));
        };
        const onAccessChecked = () => service.refreshInterface('ble');

        ble.on('access-checked', onAccessChecked);
        check();
        const sub = Platform.OS === 'android' ? AppState.addEventListener('focus', check) : undefined;
        return () => {
            ble.off('access-checked', onAccessChecked);
            sub?.remove();
        };
    }, [service, logError]);

    return useCallback(async (action: BluetoothAction): Promise<void> => {
        const permissions = new PermissionService();
        logEvent({ message: 'bluetooth issue action', action, eventSource: 'user' });
        try {
            switch (action) {
                case 'enable': return service.enableInterface('ble');
                case 'request-permission': return requestPermission();
                case 'open-app-settings': return await permissions.openAppSettings();
                case 'open-location-settings': return await permissions.openLocationSettings();
                case 'turn-on':
                    if (!await getBleBinding().turnOn())
                        await permissions.openBluetoothSettings();
            }
        }
        catch (err: any) {
            logError(err, 'onBluetoothAction');
        }
    }, [service, requestPermission, logEvent, logError]);
};
