import type { BluetoothAction, DeviceSelectionProps } from 'incyclist-services';

export interface DeviceSelectorProps extends DeviceSelectionProps {
    /** carries out what solves a Bluetooth issue */
    onBluetoothAction?: (action: BluetoothAction) => void;
}
