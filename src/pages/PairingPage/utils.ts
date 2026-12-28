import type { InterfaceDisplayProps, PairingHelperDisplayProps, PairingStatusDisplayProps } from 'incyclist-services'
import type { ButtonProps } from '../../components/ButtonBar/types'

// on these states the link points at the Bluetooth settings; every other link asks for help
const SETTINGS_LINK_STATUS = new Set<PairingStatusDisplayProps['id']>(['S1', 'S1b'])

// a search ran or is running without anything to ride with - what Location being off causes
const SEARCH_STATUS = new Set<PairingStatusDisplayProps['id']>(['S5', 'S6', 'S7', 'S7b', 'S9'])

/**
 * The status line while Android's Location is off (see useLocationOff): Bluetooth finds nothing then,
 * so waking the trainer or searching again, as the page service suggests, can't help. Someone who
 * turned Bluetooth off in the app searches without it, so Location doesn't matter to them.
 *
 * @returns the status to show instead, or `undefined` if the page service's status stands
 */
export const getLocationOffStatus = (
    status: PairingStatusDisplayProps | undefined,
    interfaces: ReadonlyArray<InterfaceDisplayProps> | undefined,
): PairingStatusDisplayProps | undefined => {
    if (!status || !SEARCH_STATUS.has(status.id))
        return undefined
    if (interfaces?.find(i => i.name === 'ble')?.state === 'disabled')
        return undefined

    const text = "Bluetooth can't search: Location is off on this device."
    const shortText = "Can't search: Location is off."
    return {
        ...status,
        text, stateOnlyText: text, link: 'Open settings',
        shortText, shortStateOnlyText: shortText, shortLink: 'Open settings',
    }
}

/**
 * What the status line's link does: a settings link opens the Bluetooth interface settings (the same
 * dialog the Bluetooth icon opens), any other link opens the helper.
 *
 * @returns the handler, or `undefined` if the line has no link or there's nothing it could open
 */
export const getStatusLinkHandler = (
    status: PairingStatusDisplayProps | undefined,
    helper: PairingHelperDisplayProps | undefined,
    interfaces: ReadonlyArray<InterfaceDisplayProps> | undefined,
): (() => void) | undefined => {
    if (!status?.link && !status?.shortLink)
        return undefined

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
