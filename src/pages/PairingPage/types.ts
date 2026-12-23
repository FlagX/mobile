import type { PairingDisplayProps } from 'incyclist-services'

export interface PairingPageProps  {
    forRide?: boolean
}

export type PairingPageViewProps = PairingDisplayProps & {
    /** Android's Location is off on a device that needs it to search for Bluetooth devices */
    locationOff?: boolean
    onOpenLocationSettings?: () => void
}
