import type { BluetoothAction, InterfaceSettingsDisplayProps } from 'incyclist-services';

export interface BleInterfaceSettingsProps {
    /** carries out what solves a Bluetooth issue */
    onAction: (action: BluetoothAction) => void;
}

export interface BleInterfaceSettingsViewProps extends InterfaceSettingsDisplayProps, BleInterfaceSettingsProps {
    onClose: () => void;
    onDisable: () => void;
}
