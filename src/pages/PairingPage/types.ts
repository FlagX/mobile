import type { BluetoothAction, PairingDisplayProps } from 'incyclist-services'
import type { LocationPermissionDialogProps } from '../../components/LocationPermissionDialog/types'

export interface PairingPageProps  {
    forRide?: boolean
}

export type PairingPageViewProps = PairingDisplayProps & {
    /** carries out what solves a Bluetooth issue */
    onBluetoothAction?: (action: BluetoothAction) => void
    /** set while the reason for the location permission has to be explained, before the system asks for it */
    locationPermission?: LocationPermissionDialogProps
}
