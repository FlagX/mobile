import type { BluetoothAction, InterfaceDisplayProps, PairingHelperDisplayProps, PairingStatusDisplayProps } from 'incyclist-services'
import type { ButtonProps } from '../../components/ButtonBar/types'

// on these states the link points at the Bluetooth settings; every other link asks for help
const SETTINGS_LINK_STATUS = new Set<PairingStatusDisplayProps['id']>(['S1', 'S1b'])

/**
 * What the status line's link does: a link that solves a Bluetooth issue does just that, a settings link opens the Bluetooth interface settings (the same
 * dialog the Bluetooth icon opens), any other link opens the helper.
 *
 * @returns the handler, or `undefined` if the line has no link or there's nothing it could open
 */
export const getStatusLinkHandler = (
    status: PairingStatusDisplayProps | undefined,
    helper: PairingHelperDisplayProps | undefined,
    interfaces: ReadonlyArray<InterfaceDisplayProps> | undefined,
    onBluetoothAction?: (action: BluetoothAction) => void,
): (() => void) | undefined => {
    if (!status?.link && !status?.shortLink)
        return undefined

    const { action } = status
    if (action && onBluetoothAction)
        return () => onBluetoothAction(action)

    if (SETTINGS_LINK_STATUS.has(status.id))
        return interfaces?.find(i => i.name === 'ble')?.onClick

    return helper?.onOpen
}

/**
 * The page's buttons for a TV: the first one, the main action, starts with the focus. The search changes
 * the buttons while the page is shown ("Stop searching" becomes "OK"). With an id of its own, the main
 * button keeps the focus when it changes, which would otherwise jump to the top of the page. The others
 * are told apart by their label: a focused "Cancel" must not become "Simulate" while OK is pressed.
 */
export const getTvButtons = (buttons: ReadonlyArray<ButtonProps> | undefined): ButtonProps[] | undefined =>
    buttons?.map((button, index) => (index === 0 ? { ...button, id: 'pairing-main', preferredFocus: true } : button))
