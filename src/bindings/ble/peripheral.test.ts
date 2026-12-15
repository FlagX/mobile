import BleManager from 'react-native-ble-manager'
import { Platform } from 'react-native'
import { BlePeripheralRN } from './peripheral'

type NativeCallback = (event: any) => void

jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
}))

jest.mock('react-native-ble-manager', () => ({
    __esModule: true,
    default: {
        connect: jest.fn(),
        requestMTU: jest.fn(),
        disconnect: jest.fn(),
        isPeripheralConnected: jest.fn(),
        retrieveServices: jest.fn(),
        checkState: jest.fn(),
        onDisconnectPeripheral: jest.fn(),
    },
}))

const bleManager = BleManager as jest.Mocked<typeof BleManager>

describe('BlePeripheralRN', () => {

    const deviceId = 'AA:BB:CC:DD:EE:FF'

    let nativeCallback: NativeCallback
    let removeSpy: jest.Mock

    beforeEach(() => {
        jest.clearAllMocks()
        removeSpy = jest.fn()

        bleManager.connect.mockResolvedValue(undefined as any)
        bleManager.isPeripheralConnected.mockResolvedValue(true)
        bleManager.onDisconnectPeripheral.mockImplementation((cb: NativeCallback) => {
            nativeCallback = cb
            return { remove: removeSpy } as any
        })
    })

    const createPeripheral = () => new BlePeripheralRN({ id: deviceId, name: 'Test' } as any)

    describe('connectAsync / onDisconnectPeripheral', () => {

        test('sets state to disconnected and emits "disconnect" for a matching event', async () => {
            const peripheral = createPeripheral()
            const onDisconnect = jest.fn()
            peripheral.on('disconnect', onDisconnect)

            await peripheral.connectAsync()
            nativeCallback({ peripheral: deviceId })

            expect(peripheral.state).toBe('disconnected')
            expect(onDisconnect).toHaveBeenCalledTimes(1)
            expect(removeSpy).toHaveBeenCalledTimes(1)
        })

        test('does not throw when the downstream "disconnect" handler throws', async () => {
            const peripheral = createPeripheral()
            peripheral.on('disconnect', () => { throw new Error('downstream boom') })

            await peripheral.connectAsync()

            expect(() => nativeCallback({ peripheral: deviceId })).not.toThrow()
        })

        test('does not throw when the native module hands back a malformed event', async () => {
            const peripheral = createPeripheral()

            await peripheral.connectAsync()

            expect(() => nativeCallback(null)).not.toThrow()
            expect(() => nativeCallback(undefined)).not.toThrow()
        })
    })

    describe('connectAsync / MTU', () => {

        afterEach(() => {
            Platform.OS = 'ios'
        })

        test('requests a larger MTU on Android', async () => {
            Platform.OS = 'android'
            bleManager.requestMTU.mockResolvedValue(247)

            await createPeripheral().connectAsync()

            expect(bleManager.requestMTU).toHaveBeenCalledWith(deviceId, 247)
        })

        test('connects even if the MTU request is rejected', async () => {
            Platform.OS = 'android'
            bleManager.requestMTU.mockRejectedValue('rejected')
            const peripheral = createPeripheral()

            await peripheral.connectAsync()

            expect(peripheral.state).toBe('connected')
        })

        test('a failing MTU request is logged as info, with the reason, not as error', async () => {
            Platform.OS = 'android'
            bleManager.requestMTU.mockRejectedValue('Error requesting MTU status = 129')
            const peripheral = createPeripheral()
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            await peripheral.connectAsync()

            expect(logEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'MTU request failed', reason: 'Error requesting MTU status = 129' }))
            expect(logEvent).not.toHaveBeenCalledWith(expect.objectContaining({ message: 'error' }))
        })

        test('fails the connect if the link was lost during the MTU request (no disconnect event yet)', async () => {
            Platform.OS = 'android'
            bleManager.requestMTU.mockRejectedValue('Error requesting MTU status = 133')
            bleManager.isPeripheralConnected.mockResolvedValue(false)
            const peripheral = createPeripheral()

            await expect(peripheral.connectAsync()).rejects.toThrow('Peripheral disconnected during connect')
            expect(peripheral.state).toBe('disconnected')
            expect(removeSpy).toHaveBeenCalledTimes(1)
        })

        test('fails the connect if the disconnect event arrives during the MTU request', async () => {
            Platform.OS = 'android'
            bleManager.requestMTU.mockImplementation(async () => {
                nativeCallback({ peripheral: deviceId })
                throw 'Device disconnected'
            })
            const peripheral = createPeripheral()

            await expect(peripheral.connectAsync()).rejects.toThrow('Peripheral disconnected during connect')
            expect(peripheral.state).toBe('disconnected')
        })

        test('does not request an MTU on iOS', async () => {
            await createPeripheral().connectAsync()

            expect(bleManager.requestMTU).not.toHaveBeenCalled()
        })
    })

    describe('disconnectAsync', () => {

        beforeEach(() => {
            bleManager.disconnect.mockResolvedValue(undefined as any)
            bleManager.isPeripheralConnected.mockResolvedValue(false)
        })

        test('forces the native disconnect so that the GATT object is closed', async () => {
            const peripheral = createPeripheral()
            bleManager.isPeripheralConnected.mockResolvedValue(true)
            await peripheral.connectAsync()
            bleManager.isPeripheralConnected.mockResolvedValue(false)

            await peripheral.disconnectAsync()

            expect(bleManager.disconnect).toHaveBeenCalledWith(deviceId, true)
            expect(peripheral.state).toBe('disconnected')
            expect(removeSpy).toHaveBeenCalledTimes(1)
        })

        test('retries the forced disconnect if the peripheral is still reported as connected', async () => {
            jest.useFakeTimers()
            try {
                // stays connected for the whole first verification window, gone after the second forced disconnect
                let calls = 0
                bleManager.isPeripheralConnected.mockImplementation(async () => ++calls <= 10)
                const peripheral = createPeripheral()

                const p = peripheral.disconnectAsync()
                await jest.advanceTimersByTimeAsync(2000)
                await p

                expect(bleManager.disconnect).toHaveBeenCalledTimes(2)
            }
            finally {
                jest.useRealTimers()
            }
        })

        test('gives up after the second attempt and does not throw', async () => {
            jest.useFakeTimers()
            try {
                bleManager.isPeripheralConnected.mockResolvedValue(true)
                const peripheral = createPeripheral()

                const p = peripheral.disconnectAsync()
                await jest.advanceTimersByTimeAsync(5000)
                await expect(p).resolves.toBeUndefined()

                expect(bleManager.disconnect).toHaveBeenCalledTimes(2)
                expect(peripheral.state).toBe('disconnected')
            }
            finally {
                jest.useRealTimers()
            }
        })

        test('does not throw when the native disconnect fails', async () => {
            bleManager.disconnect.mockRejectedValue(new Error('boom'))
            const peripheral = createPeripheral()

            await expect(peripheral.disconnectAsync()).resolves.toBeUndefined()
            expect(peripheral.state).toBe('disconnected')
        })
    })

    describe('disconnectAsync - failures', () => {

        beforeEach(() => {
            bleManager.isPeripheralConnected.mockResolvedValue(false)
            bleManager.disconnect.mockRejectedValue('Peripheral not found')
        })

        test('Bluetooth switched off: not logged as error', async () => {
            bleManager.checkState.mockResolvedValue('off' as any)
            const peripheral = createPeripheral()
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            await peripheral.disconnectAsync()

            expect(logEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'disconnect failed', reason: 'Peripheral not found' }))
            expect(logEvent).not.toHaveBeenCalledWith(expect.objectContaining({ message: 'error' }))
        })

        test('unknown peripheral: not logged as error', async () => {
            bleManager.checkState.mockResolvedValue('on' as any)
            const peripheral = createPeripheral()
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            await peripheral.disconnectAsync()

            expect(logEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'disconnect failed', reason: 'Peripheral not found' }))
            expect(logEvent).not.toHaveBeenCalledWith(expect.objectContaining({ message: 'error' }))
        })

        test('Bluetooth on: logged as error, including the text of the rejection', async () => {
            bleManager.disconnect.mockRejectedValue('gatt stalled')
            bleManager.checkState.mockResolvedValue('on' as any)
            const peripheral = createPeripheral()
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            await peripheral.disconnectAsync()

            expect(logEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'error', fn: 'disconnectAsync', error: 'gatt stalled' }))
        })

        test('concurrent calls share one native disconnect', async () => {
            bleManager.disconnect.mockResolvedValue(undefined as any)
            const peripheral = createPeripheral()

            await Promise.all([peripheral.disconnectAsync(), peripheral.disconnectAsync()])

            expect(bleManager.disconnect).toHaveBeenCalledTimes(1)
        })
    })

    describe('reconnect after a disconnect', () => {

        test('does not connect before the old link has been released', async () => {
            jest.useFakeTimers()
            try {
                bleManager.disconnect.mockResolvedValue(undefined as any)
                bleManager.isPeripheralConnected.mockResolvedValue(false)
                const id = 'AA:BB:CC:00:00:01'
                const peripheral = new BlePeripheralRN({ id, name: 'Test' } as any)

                await peripheral.disconnectAsync()
                bleManager.isPeripheralConnected.mockResolvedValue(true)
                const p = peripheral.connectAsync()

                await jest.advanceTimersByTimeAsync(1000)
                expect(bleManager.connect).not.toHaveBeenCalled()

                await jest.advanceTimersByTimeAsync(1100)
                await p
                expect(bleManager.connect).toHaveBeenCalledWith(id)
            }
            finally {
                jest.useRealTimers()
            }
        })

        test('connects immediately if the peripheral was not disconnected recently', async () => {
            const peripheral = new BlePeripheralRN({ id: 'AA:BB:CC:00:00:02', name: 'Test' } as any)
            await peripheral.connectAsync()
            expect(bleManager.connect).toHaveBeenCalledTimes(1)
        })
    })

    describe('discoverServicesAsync', () => {
        test('returns no services (and does not throw) when the native call fails', async () => {
            bleManager.retrieveServices.mockRejectedValue(new Error('gatt stalled'))
            const peripheral = createPeripheral()

            await expect(peripheral.discoverServicesAsync([])).resolves.toEqual([])
        })

        test('a lost link is logged as warning, other failures as error', async () => {
            const peripheral = createPeripheral()
            peripheral.state = 'connected'
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            bleManager.retrieveServices.mockRejectedValue('Peripheral not connected')
            await peripheral.discoverSomeServicesAndCharacteristicsAsync([], [])
            expect(logEvent).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'warning', fn: 'discoverSomeServicesAndCharacteristicsAsync' }))

            bleManager.retrieveServices.mockRejectedValue('gatt stalled')
            await peripheral.discoverSomeServicesAndCharacteristicsAsync([], [])
            expect(logEvent).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'error', error: 'gatt stalled' }))
        })

        test.each([
            'Device disconnected',
            'Peripheral did disconnect: 3a44235f-2bd2-fb45-4d12-6fa4600ab1c3',
        ])('"%s" is a lost link and logged as warning', async (reason) => {
            const peripheral = createPeripheral()
            peripheral.state = 'connected'
            const logEvent = jest.spyOn((peripheral as any).logger, 'logEvent')

            bleManager.retrieveServices.mockRejectedValue(new Error(reason))
            await peripheral.discoverSomeServicesAndCharacteristicsAsync([], [])

            expect(logEvent).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'warning', error: reason }))
        })
    })
})
