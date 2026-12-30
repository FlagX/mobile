import BleManager, { BleManagerDidUpdateStateEvent } from 'react-native-ble-manager'
import { BleBindingRN } from './binding'

jest.mock('react-native', () => ({
    Platform: { OS: 'ios', Version: 14 },
}))

jest.mock('react-native-ble-manager', () => ({
    __esModule: true,
    default: {
        onDidUpdateState: jest.fn(),
        onDiscoverPeripheral: jest.fn(),
        onStopScan: jest.fn(),
        checkState: jest.fn(),
        start: jest.fn(),
        scan: jest.fn(),
        stopScan: jest.fn(),
        enableBluetooth: jest.fn(),
    },
}))

// Avoid pulling in the full `services` barrel (incyclist-services, Navigation, IncyclistApi, ...)
// which is unrelated to the BLE state-change callback under test.
jest.mock('../../services', () => ({
    PermissionService: jest.fn().mockImplementation(() => ({
        hasBlePermission: jest.fn().mockResolvedValue(true),
        hasLocationServicesEnabled: () => mockLocation(),
        getBleAccessInfo: async () => ({ locationOff: !(await mockLocation()) }),
    })),
}))

const mockLocation = jest.fn().mockResolvedValue(true)

const bleManager = BleManager as jest.Mocked<typeof BleManager>

describe('BleBindingRN.onManagerStateChanged', () => {

    let binding: BleBindingRN

    beforeEach(() => {
        jest.clearAllMocks()
        binding = new BleBindingRN()
    })

    const stateEvent = { state: 'on' } as BleManagerDidUpdateStateEvent

    test('updates state and emits "stateChange" for a well-formed event', () => {
        const onStateChange = jest.fn()
        binding.on('stateChange', onStateChange)

        binding.onManagerStateChanged(stateEvent)

        expect((binding as any)._state).toBe('poweredOn')
        expect(onStateChange).toHaveBeenCalledWith('poweredOn')
    })

    test('does not throw when the downstream "stateChange" handler throws', () => {
        binding.on('stateChange', () => { throw new Error('downstream boom') })

        expect(() => binding.onManagerStateChanged(stateEvent)).not.toThrow()
    })

    test('does not throw when the native module hands back a malformed event', () => {
        expect(() => binding.onManagerStateChanged(null as any)).not.toThrow()
        expect(() => binding.onManagerStateChanged(undefined as any)).not.toThrow()
    })

    test('registers the native onDidUpdateState listener exactly once at construction', () => {
        expect(bleManager.onDidUpdateState).toHaveBeenCalledTimes(1)
    })
})

describe('BleBindingRN.startScanning', () => {

    let binding: BleBindingRN

    beforeEach(() => {
        jest.clearAllMocks()
        binding = new BleBindingRN()
    })

    const flush = () => new Promise(resolve => setImmediate(resolve))

    // Reproduces the same crash shape as uuid 36076c16-ab75-4adc-b4f8-68bad6381faa
    // ("crash in main window" / "Unhandled error. (undefined)"): this binding is a
    // long-lived singleton, and BleBindingRN extends Node's EventEmitter, so
    // emit('error', ...) throws when nothing is listening - which callers like
    // interface.ts's disconnect() can briefly leave true while native teardown work
    // is in flight (removeAllListeners('error') ... await native work ... on('error', ...)).
    //
    // The throw happens inside the scan promise's .catch() handler, so it never reaches
    // the caller synchronously - it surfaces as an unhandled promise rejection instead,
    // which is what RN's own rejection tracker converts into a fatal crash. That's what
    // this test has to observe, not a synchronous throw from startScanning() itself.
    test('does not throw when the native scan rejects and nobody is listening for "error"', async () => {
        bleManager.scan.mockRejectedValue(new Error('scan failed'))
        const onUnhandledRejection = jest.fn()
        process.once('unhandledRejection', onUnhandledRejection)

        binding.startScanning()
        await flush()

        process.removeListener('unhandledRejection', onUnhandledRejection)
        expect(onUnhandledRejection).not.toHaveBeenCalled()
    })

    test('still forwards the error to listeners attached when it fires', async () => {
        bleManager.scan.mockRejectedValue(new Error('scan failed'))
        const onError = jest.fn()
        binding.on('error', onError)

        binding.startScanning()
        await flush()

        expect(onError).toHaveBeenCalledWith(new Error('scan failed'))
    })
})

describe('BleBindingRN scan diagnostics', () => {

    let binding: BleBindingRN
    let logEvent: jest.SpyInstance

    const START = 1_000_000

    beforeEach(() => {
        jest.clearAllMocks()
        jest.useFakeTimers({ now: START, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] })
        bleManager.scan.mockResolvedValue(undefined)
        bleManager.stopScan.mockResolvedValue(undefined)
        binding = new BleBindingRN()
        logEvent = jest.spyOn((binding as any).logger, 'logEvent')
    })

    afterEach(() => {
        jest.useRealTimers()
    })

    const flush = () => new Promise(resolve => setImmediate(resolve))
    const result = () => binding.onDiscoverPeripheral({ id: 'x', advertising: {} } as any)
    const logged = (message: string) => logEvent.mock.calls.map(c => c[0]).filter(e => e.message === message)

    const scanAndStop = async () => {
        binding.startScanning()
        binding.stopScanning()
        await flush()
    }

    test('logs that the scan was stopped', async () => {
        await scanAndStop()

        expect(logged('BLE peripheral scan stopped')).toHaveLength(1)
    })

    test('logs a failed stop and still completes it', async () => {
        bleManager.stopScan.mockRejectedValue(new Error('no adapter'))
        const callback = jest.fn()

        binding.startScanning()
        binding.stopScanning(callback)
        await flush()

        expect(logged('stopping BLE peripheral scan failed')).toEqual([expect.objectContaining({ error: 'no adapter' })])
        expect(callback).toHaveBeenCalled()
        expect((binding as any).scanning).toBe(false)
    })

    test('does not report results during a scan or right after it was stopped', async () => {
        binding.startScanning()
        result()
        binding.stopScanning()
        await flush()
        jest.advanceTimersByTime(4000)
        result()

        expect(logged('BLE scan result without active scan')).toHaveLength(0)
    })

    test('reports late results at most once a minute, with their number', async () => {
        await scanAndStop()

        jest.advanceTimersByTime(10_000)
        result()
        result()
        result()
        jest.advanceTimersByTime(60_000)
        result()

        expect(logged('BLE scan result without active scan')).toEqual([
            expect.objectContaining({ count: 1, sinceStop: 10_000 }),
            expect.objectContaining({ count: 3, sinceStop: 70_000 }),
        ])
    })

    test('still forwards late results', async () => {
        await scanAndStop()
        const onDiscover = jest.fn()
        binding.on('discover', onDiscover)

        jest.advanceTimersByTime(10_000)
        result()

        expect(onDiscover).toHaveBeenCalledTimes(1)
    })
})

describe('BleBindingRN scan started with Location off', () => {

    let binding: BleBindingRN
    const flush = () => new Promise<void>(resolve => setImmediate(resolve))

    beforeEach(() => {
        jest.clearAllMocks()
        bleManager.scan.mockResolvedValue(undefined as any)
        bleManager.stopScan.mockResolvedValue(undefined as any)
        bleManager.start.mockResolvedValue(undefined as any)
        bleManager.checkState.mockResolvedValue('on' as any)
        binding = new BleBindingRN()
    })

    afterAll(() => { mockLocation.mockResolvedValue(true) })

    const startWithLocation = async (on: boolean) => {
        mockLocation.mockResolvedValue(on)
        binding.startScanning(['1826'], true)
        await flush()
        bleManager.scan.mockClear()
    }

    test('is restarted with the same options when the app returns with Location on', async () => {
        await startWithLocation(false)
        mockLocation.mockResolvedValue(true)

        await binding.initializeAuthorization()

        expect(bleManager.stopScan).toHaveBeenCalledTimes(1)
        expect(bleManager.scan).toHaveBeenCalledTimes(1)
        expect(bleManager.scan).toHaveBeenCalledWith({ serviceUUIDs: ['1826'], seconds: 0, allowDuplicates: true })

        // only once
        await binding.initializeAuthorization()
        expect(bleManager.scan).toHaveBeenCalledTimes(1)
    })

    test('keeps waiting while Location is still off', async () => {
        await startWithLocation(false)
        await binding.initializeAuthorization()
        expect(bleManager.stopScan).not.toHaveBeenCalled()
    })

    test('a scan that was started with Location on is left alone', async () => {
        await startWithLocation(true)
        await binding.initializeAuthorization()
        expect(bleManager.stopScan).not.toHaveBeenCalled()
    })

    test('stopped in the background: the next scan is restarted, and only that one', async () => {
        await startWithLocation(false)
        binding.stopScanning()
        await flush()
        mockLocation.mockResolvedValue(true)

        await binding.initializeAuthorization()
        expect(bleManager.scan).not.toHaveBeenCalled()

        bleManager.stopScan.mockClear()
        binding.startScanning(['1826'], true)
        await flush()
        expect(bleManager.stopScan).toHaveBeenCalledTimes(1)
        expect(bleManager.scan).toHaveBeenCalledTimes(2)

        binding.stopScanning()
        await flush()
        bleManager.scan.mockClear()
        binding.startScanning(['1826'], true)
        await flush()
        expect(bleManager.scan).toHaveBeenCalledTimes(1)
    })

    test('the stop event of the restart does not mark the scan as stopped', async () => {
        const onStop = bleManager.onStopScan.mock.calls.at(-1)![0] as (event: { status: number }) => void
        const events = { early: () => onStop({ status: 0 }), late: () => { setImmediate(() => onStop({ status: 0 })) } }

        // the event arrives before the new scan is started, or after it
        for (const fire of [events.early, events.late]) {
            bleManager.stopScan.mockImplementation(async () => { fire() })
            await startWithLocation(false)
            mockLocation.mockResolvedValue(true)

            await binding.initializeAuthorization()
            await flush()
            await flush()
            expect(bleManager.scan).toHaveBeenCalledTimes(1)

            // still known as running, so it can be stopped
            bleManager.stopScan.mockClear()
            binding.stopScanning()
            expect(bleManager.stopScan).toHaveBeenCalledTimes(1)
            await flush()
            await flush()
        }
    })

    test('a scan that ended on its own is marked as stopped', async () => {
        await startWithLocation(true)
        const onStop = bleManager.onStopScan.mock.calls.at(-1)![0] as (event: { status: number }) => void
        onStop({ status: 10 })

        binding.stopScanning()
        expect(bleManager.stopScan).not.toHaveBeenCalled()
        binding.startScanning(['1826'], true)
        expect(bleManager.scan).toHaveBeenCalledTimes(1)
    })

    test('stopped during the restart: no scan is started after the stop', async () => {
        await startWithLocation(false)
        mockLocation.mockResolvedValue(true)
        const pending: Array<() => void> = []
        bleManager.stopScan.mockImplementation(() => new Promise<void>(resolve => { pending.push(resolve) }))

        const restarted = binding.initializeAuthorization()
        await flush()
        expect(pending).toHaveLength(1)

        const onStopped = jest.fn()
        binding.stopScanning(onStopped)
        pending.forEach(resolve => resolve())
        await restarted
        await flush()

        expect(bleManager.scan).not.toHaveBeenCalled()
        expect(onStopped).toHaveBeenCalledTimes(1)

        // the next scan works as usual
        bleManager.stopScan.mockResolvedValue(undefined as any)
        binding.startScanning(['1826'], true)
        expect(bleManager.scan).toHaveBeenCalledTimes(1)
    })

    test('a failing restart is only logged', async () => {
        await startWithLocation(false)
        mockLocation.mockResolvedValue(true)
        bleManager.scan.mockRejectedValue(new Error('scan failed'))
        await expect(binding.initializeAuthorization()).resolves.toBeUndefined()
    })
})

describe('BleBindingRN access', () => {

    let binding: BleBindingRN

    beforeEach(() => {
        jest.clearAllMocks()
        bleManager.checkState.mockResolvedValue('on' as any)
        binding = new BleBindingRN()
    })

    afterEach(() => {
        mockLocation.mockResolvedValue(true)
    })

    test('is known before a listener is told that it was checked', async () => {
        const seen: unknown[] = []
        binding.on('access-checked', () => seen.push(binding.accessInfo?.locationOff))

        mockLocation.mockResolvedValue(false)
        await binding.initializeAuthorization()
        mockLocation.mockResolvedValue(true)
        await binding.refreshAccess()

        expect(seen).toEqual([true, false])
    })

    test('turnOn: only asks for another way if the system could not ask', async () => {
        bleManager.enableBluetooth.mockResolvedValueOnce(undefined as any)
        await expect(binding.turnOn()).resolves.toBe(true)

        bleManager.enableBluetooth.mockRejectedValueOnce('User refused to enable')
        await expect(binding.turnOn()).resolves.toBe(true)

        bleManager.enableBluetooth.mockRejectedValueOnce('Current activity not available')
        await expect(binding.turnOn()).resolves.toBe(false)
    })
})
