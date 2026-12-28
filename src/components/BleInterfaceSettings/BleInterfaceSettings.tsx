import React, { useEffect, useState, useCallback, useRef, memo, useMemo } from 'react';
import { getDevicesPageService, MobilePairingPageService, Observer } from 'incyclist-services';
import { BleInterfaceSettingsView } from './BleInterfaceSettingsView';
import { PermissionService } from '../../services/PermissionsService';
import { getBleBinding } from '../../bindings/ble';
import { useLocationOff } from '../../hooks/app/useLocationOff';
import { useLogging } from '../../hooks';

export const BleInterfaceSettings = memo(() => {
    // getDevicesPageService() dispatches by platform and so is typed as the union of both
    // platforms' page services; this file only ever runs on the mobile channel, so it's always
    // actually a MobilePairingPageService - narrowed here rather than exposing BLE-only members
    // on DesktopPairingPageService, which doesn't have (or need) them.
    const pairingService = getDevicesPageService() as MobilePairingPageService;
    const permissionService = useMemo(() => new PermissionService(), []);

    const [displayProps, setDisplayProps] = useState(pairingService.getInterfaceSettingsDisplayProps());
    const [hasPermissions, setHasPermissions] = useState<boolean | undefined>(undefined);
    const locationOff = useLocationOff();
    const { logError } = useLogging('BleInterfaceSettings');
    const refObserver = useRef<Observer | undefined | null>(null);

    const updateState = useCallback(() => {
        setDisplayProps(pairingService.getInterfaceSettingsDisplayProps());
    }, [pairingService]);

    const checkPermissions = useCallback(async () => {
        const bleGranted = await permissionService.hasBlePermission();
        setHasPermissions(bleGranted);
    }, [permissionService]);

    useEffect(() => {
        if (hasPermissions !== undefined) {
            return;
        }

        checkPermissions();

        if (refObserver.current) {
            return;
        }

        const observer = pairingService.getInterfaceSettingsObserver();
        if (observer) {
            observer.on('update', updateState);
            refObserver.current = observer;
        }
    }, [pairingService, updateState, checkPermissions, hasPermissions]);

    const handleRequestPermissions = async () => {
        const granted = await permissionService.requestBlePermission();

        setHasPermissions(granted);
        if (granted) {
            pairingService.refreshInterface();
            pairingService.closeInterfaceSettings();
        }
    };

    const handleOpenLocationSettings = useCallback(() => {
        permissionService.openLocationSettings().catch(err => logError(err, 'handleOpenLocationSettings'));
    }, [permissionService, logError]);

    let needsPermission = !hasPermissions;

    // if we are in error state, we need to find out if this is due to missing permissions or because Bluetooth is disabled
    if (displayProps.state === 'error') {
        needsPermission = getBleBinding().state === 'unauthorized';
    }

    const isLoading = hasPermissions === undefined || locationOff === undefined;

    return (
        <BleInterfaceSettingsView
            {...displayProps}
            onClose={() => pairingService.closeInterfaceSettings()}
            onEnable={() => pairingService.enableInterface('ble')}
            onDisable={() => pairingService.disableInterface('ble')}
            onReconnect={() => pairingService.reconnectInterface()}
            onRequestPermissions={handleRequestPermissions}
            onOpenLocationSettings={handleOpenLocationSettings}
            needsPermissions={needsPermission}
            locationServicesDisabled={locationOff}
            loading={isLoading}
        />
    );
});
