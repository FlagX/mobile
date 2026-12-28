import React, { useEffect, useState, useCallback, memo } from 'react';
import { getDevicesPageService, InterfaceSettingsDisplayProps, MobilePairingPageService } from 'incyclist-services';
import { BleInterfaceSettingsView } from './BleInterfaceSettingsView';
import { BleInterfaceSettingsProps } from './types';

export const BleInterfaceSettings = memo(({ onAction }: BleInterfaceSettingsProps) => {
    // getDevicesPageService() dispatches by platform and so is typed as the union of both
    // platforms' page services; this file only ever runs on the mobile channel, so it's always
    // actually a MobilePairingPageService - narrowed here rather than exposing BLE-only members
    // on DesktopPairingPageService, which doesn't have (or need) them.
    const pairingService = getDevicesPageService() as MobilePairingPageService;

    const [displayProps, setDisplayProps] = useState<InterfaceSettingsDisplayProps | undefined>(
        () => pairingService.getInterfaceSettingsDisplayProps()
    );

    useEffect(() => {
        const update = () => setDisplayProps(pairingService.getInterfaceSettingsDisplayProps());
        // the service stops the observer, with its listeners, when the dialog is closed
        pairingService.getInterfaceSettingsObserver().on('update', update);
    }, [pairingService]);

    const onClose = useCallback(() => pairingService.closeInterfaceSettings(), [pairingService]);
    const onDisable = useCallback(() => pairingService.disableInterface('ble'), [pairingService]);

    if (!displayProps)
        return null;

    return <BleInterfaceSettingsView {...displayProps} onClose={onClose} onDisable={onDisable} onAction={onAction} />;
});
