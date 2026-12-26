import type { InterfaceDisplayProps, PairingHelperDisplayProps, PairingStatusDisplayProps } from 'incyclist-services'
import { getLocationOffStatus, getStatusLinkHandler, getTvButtons } from './utils'

const status = (id: PairingStatusDisplayProps['id'], link?: string): PairingStatusDisplayProps => ({
    id, text: 'text', shortText: 'short', stateOnlyText: 'text', shortStateOnlyText: 'short', link, shortLink: link, dot: 'amber',
})

const helper = (onOpen = jest.fn()): PairingHelperDisplayProps => ({
    phase: 'hidden', title: 'Can\'t find your trainer?', reasons: [], footer: 'footer', onOpen, onDismiss: jest.fn(),
})

const ble = (onClick = jest.fn()): InterfaceDisplayProps => ({ name: 'ble', state: 'error', onClick })

describe('getStatusLinkHandler', () => {
    it('a help link opens the helper', () => {
        const onOpen = jest.fn()
        const handler = getStatusLinkHandler(status('S6', 'Need help?'), helper(onOpen), [ble()])
        handler?.()
        expect(onOpen).toHaveBeenCalledTimes(1)
    })

    it('the trainer link opens the helper', () => {
        const onOpen = jest.fn()
        const handler = getStatusLinkHandler(status('S7', 'Not available?'), helper(onOpen), [ble()])
        handler?.()
        expect(onOpen).toHaveBeenCalledTimes(1)
    })

    it('a settings link opens the Bluetooth interface settings, not the helper', () => {
        const onOpen = jest.fn()
        const onClick = jest.fn()
        const handler = getStatusLinkHandler(status('S1b', 'Settings'), helper(onOpen), [{ name: 'wifi', state: 'idle', onClick: jest.fn() }, ble(onClick)])
        handler?.()
        expect(onClick).toHaveBeenCalledTimes(1)
        expect(onOpen).not.toHaveBeenCalled()
    })

    it('no link, no handler', () => {
        expect(getStatusLinkHandler(status('S5'), helper(), [ble()])).toBeUndefined()
    })

    it('a help link without a helper has no handler', () => {
        expect(getStatusLinkHandler(status('S6', 'Need help?'), undefined, [ble()])).toBeUndefined()
    })

    it('a settings link without a Bluetooth interface has no handler', () => {
        expect(getStatusLinkHandler(status('S1', 'Settings'), helper(), [])).toBeUndefined()
    })
})

describe('getLocationOffStatus', () => {
    it.each(['S5', 'S6', 'S7', 'S7b', 'S9'] as const)('%s: names Location and links to its settings', (id) => {
        const result = getLocationOffStatus(status(id, 'Need help?'), [])
        expect(result).toEqual(expect.objectContaining({ id, dot: 'amber', link: 'Open settings', shortLink: 'Open settings' }))
        expect(result?.text).toContain('Location is off')
        expect(result?.shortStateOnlyText).toContain('Location is off')
    })

    it.each(['S1', 'S1b', 'S2', 'S3', 'S8'] as const)('%s: the page service\'s status stands', (id) => {
        expect(getLocationOffStatus(status(id), [])).toBeUndefined()
    })

    it('no status, no change', () => {
        expect(getLocationOffStatus(undefined, [])).toBeUndefined()
    })

    it('Bluetooth turned off in the app: Location does not matter', () => {
        const ble = (state: InterfaceDisplayProps['state']) => [{ name: 'ble', state } as InterfaceDisplayProps]
        expect(getLocationOffStatus(status('S5'), ble('disabled'))).toBeUndefined()
        expect(getLocationOffStatus(status('S5'), ble('scanning'))?.text).toContain('Location is off')
    })
})

describe('getTvButtons', () => {
    const button = (label: string) => ({ label, onClick: jest.fn() })

    it('gives the first button the focus, and an id that stays when the button changes', () => {
        const searching = getTvButtons([button('Stop searching'), button('Skip')])
        const found = getTvButtons([button('OK')])

        expect(searching?.[0].preferredFocus).toBe(true)
        expect(searching?.[1].preferredFocus).toBeFalsy()
        expect(searching?.[0].id).toBeDefined()
        expect(found?.[0].id).toBe(searching?.[0].id)
    })

    it('does not let another button take over the place of a focused Cancel', () => {
        // ButtonBar uses the id, or else the label, as the key
        const key = (b: { id?: string, label: string }) => b.id ?? b.label
        const searching = getTvButtons([button('Stop searching'), button('Cancel')])
        const nothingFound = getTvButtons([button('Search again'), button('Simulate'), button('Cancel')])

        expect(key(nothingFound![1])).not.toBe(key(searching![1]))
        expect(key(nothingFound![2])).toBe(key(searching![1]))
    })
})
