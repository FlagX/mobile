import { EventEmitter } from 'events'
import { Platform } from 'react-native'
import BleManager, { BleManagerDidUpdateStateEvent, BleState, Peripheral, ScanOptions } from 'react-native-ble-manager'
import {
    BleBinding,
    BleInterfaceState,
    StatScanningCallback,
} from './types'

import { BlePeripheralRN } from './peripheral'
import { EventLogger } from 'gd-eventlog'
import { PermissionService } from '../../services'
import type { BluetoothAccessInfo } from 'incyclist-services'

// results already queued natively may still arrive shortly after a scan was stopped
const LATE_RESULT_GRACE = 5000
const LATE_RESULT_LOG_INTERVAL = 60000
// status of the native onStopScan event after a stopScan() call; a scan that ended on its own
// reports 10 (timeout) or an error code
const STOPPED_BY_CALL = 0
// the library's answer if the user doesn't want to turn Bluetooth on
const TURN_ON_REFUSED = 'User refused to enable'

export class BleBindingRN extends EventEmitter implements BleBinding {

    private static instance: BleBindingRN 

    private _state: BleInterfaceState | undefined
    private authState: 'unknown' | 'known' = 'unknown'
    private scanning = false
    private scanOptions: ScanOptions | undefined
    // stopScanning() was called, the native stop is still pending
    private stopping = false
    // a scan was started while Location was off, also if it has been stopped since
    private scanBlocked = false
    private scanStoppedAt = 0
    private lateResults = 0
    private lateResultsLoggedAt = 0
    private started = false
    private _accessInfo: BluetoothAccessInfo | undefined

    private logger = new EventLogger('BLE')
    private permissionsService: PermissionService

    public static getInstance(): BleBindingRN {
        if (!this.instance) {
            this.instance = new BleBindingRN()
            this.instance.initializeAuthorization()
        }
        return this.instance
    }

    async initializeAuthorization(): Promise<void> {
        // only before the first check: later, it would look as if the permission had been withdrawn
        if (Platform.OS==='android' && this.authState==='unknown') {
            this._state ='unauthorized'
        }
        const authorized = await this.permissionsService.hasBlePermission()
        this._accessInfo = await this.permissionsService.getBleAccessInfo()
        this.authState='known'
        this.setAuthorized(authorized)
        this.emit('access-checked')
        await this.restartBlockedScan()
    }    

    /** What the pairing page tells the user if Bluetooth finds nothing, besides the state (read by incyclist-services). */
    get accessInfo(): BluetoothAccessInfo | undefined {
        return this._accessInfo
    }

    /** Checks the access info again, emits 'access-checked', and restarts a scan that Location being off had blocked. */
    async refreshAccess(): Promise<void> {
        this._accessInfo = await this.permissionsService.getBleAccessInfo()
        this.emit('access-checked')
        await this.restartBlockedScan()
    }

    /**
     * Asks the user to turn Bluetooth on (Android only).
     *
     * @returns `false` if the system couldn't ask; `true` whatever the user answered
     */
    async turnOn(): Promise<boolean> {
        try {
            await BleManager.enableBluetooth()
            return true
        }
        catch(err:any) {
            const error = err?.message ?? String(err)
            this.logger.logEvent({message:'turning on Bluetooth failed', error})
            return error === TURN_ON_REFUSED
        }
    }

    constructor() {
        super()

        BleManager.onDidUpdateState( this.onManagerStateChanged.bind(this))
        BleManager.onDiscoverPeripheral(this.onDiscoverPeripheral.bind(this))
        BleManager.onStopScan( this.onScanStopped.bind(this))
        this.permissionsService = new PermissionService()

        if (Platform.OS==='android') {
            this.setAuthorized(false)
        }
    }

    start() {
        if (this.started)
            return;

        this._state = this._state ?? 'unknown'

        this.logger.logEvent({message:'starting BLE manager ..'})
        BleManager.start({ showAlert: false })
        .then( ()=> { 
            this._state = this._state ?? 'unknown'

            // read the initial state
            BleManager.checkState().then( bleState => {
                this.updateState(bleState)
            })
         })
        this.started = true
    }

    get state():BleInterfaceState {

        // first call, should trigger connection attempt
        if (!this.started) {
            this.start()
        }
        
        return this._state??'unknown'

    }

    setAuthorized(authorized: boolean): void {
        if (!authorized) {
            this._state = 'unauthorized';
            this.emit('stateChange', 'unauthorized');
        } else {

            this._state = 'unknown'
            this.emit('stateChange', this._state)

            // Don't assume poweredOn. Ask the hardware.
            BleManager.checkState().then( state => {
                    const next = this.mapState(state)               
                    if (this.state !== next) {
                        this._state = next
                        this.emit('stateChange', next)
                    }

            })
        }


        
    }

    protected updateState( bleState:BleState) {

        if (Platform.OS==='android' && this.authState==='unknown')
            return;
        if (Platform.OS==='android' && this.authState==='known' && this.state === 'unauthorized')
            return
        

        const prev = this._state
        this._state = this.mapState(bleState)
        
        if (prev!==this._state || this._state==='poweredOn') {
            this.emit('stateChange', this._state)
            if (prev!==this._state) {        
                this.logger.logEvent({message:'BLE state changed', transition:{ from:prev, to: this._state}})
            }

        }

    }



    onManagerStateChanged( event:BleManagerDidUpdateStateEvent):void {
        try {
            if (Platform.OS==='android' && this._state==='unauthorized') {
                return
            }
            this.updateState(event.state)
        }
        catch(err:any) {
            this.logger.logEvent({message:'error', fn:'onManagerStateChanged', error:err.message, stack:err.stack})
        }
    }


    onScanStopped(event?: { status?: number }) {
        // stopScanning() marks the scan as stopped itself. restartBlockedScan() stops the native scan
        // as well, but the consumer's scan goes on: marked as stopped, it could never be stopped again
        if (event?.status === STOPPED_BY_CALL)
            return
        this.setScanStopped()
    }

    onDiscoverPeripheral(announced:Peripheral) {
        this.checkForLateResult()

        try {
            const peripheral = new BlePeripheralRN(announced)

            this.emit('discover', peripheral)
        }
        catch(err) {
            console.log('# onDiscoverPeripheral ERROR',err, announced.name??announced.advertising?.localName)
        }

    }

    startScanning(
        serviceUUIDs?: string[],
        allowDuplicates: boolean = false,
        callback?: StatScanningCallback
    ): void {
        if (this.scanning) {
            callback?.()
            return
        }

        this.scanning = true

        this.logger.logEvent({message:'starting BLE peripheral scan ...'})

        this.scanOptions = {
            serviceUUIDs:serviceUUIDs ?? [],
            seconds: 0,
            allowDuplicates
        }
        BleManager.scan(this.scanOptions)
            .then(() => {
                callback?.()
                void this.restartBlockedScan()
            })
            .catch((err) => {
                // This singleton persists for the app's lifetime, and consumers open windows
                // where they briefly hold no 'error' listener (e.g. interface.ts's disconnect()
                // clears it while native teardown work is in flight). Since this class extends
                // Node's EventEmitter, emit('error', ...) with nobody listening throws instead
                // of being dropped - guard it the same way react-native-zeroconf already does
                // for its own native-error forward.
                if (this.listenerCount('error') > 0)
                    this.emit('error', err)
                //callback?.(err)
            })
    }

    stopScanning(callback?: () => void): void {
        if (!this.scanning) {
            callback?.()
            return
        }
        this.stopping = true
        this.logger.logEvent({message:'stopping BLE peripheral scan'})

        BleManager.stopScan()
            // success only means the call was accepted: Android also reports it when there was
            // no scanner to stop, hence the adapter state
            .then(() => this.logger.logEvent({message:'BLE peripheral scan stopped', state:this._state}))
            .catch((err) => this.logger.logEvent({message:'stopping BLE peripheral scan failed', state:this._state, error:err?.message ?? String(err)}))
            .finally(() => {
                this.setScanStopped()
                callback?.()
            })
    }

    // Up to Android 11, a scan finds nothing while the device's Location is off
    private async isLocationOff(): Promise<boolean> {
        try {
            return !(await this.permissionsService.hasLocationServicesEnabled())
        }
        catch {
            return false
        }
    }

    /**
     * Android suspends a scan that is started with Location off, and resumes it once Location is
     * on. Android 11 (seen on a Philips TV) also resumes it if it was stopped in the meantime, as
     * it is while the app is in the background: the next scan is then refused natively ("Scan
     * already started") without an error, and never finds anything. Stopping that scan clears the
     * leftover one, so the scan after it works.
     *
     * The consumer's scan isn't affected by this, it is only restarted natively.
     */
    private async restartBlockedScan(): Promise<void> {
        const locationOff = await this.isLocationOff()
        if (!this.scanning)
            return
        if (locationOff) {
            this.scanBlocked = true
            return
        }
        if (!this.scanBlocked || this.stopping)
            return

        this.scanBlocked = false
        this.logger.logEvent({message:'restarting BLE peripheral scan', reason:'location is on again'})
        try {
            await BleManager.stopScan()
            // may have been stopped in the meantime
            if (this.scanning && !this.stopping && this.scanOptions)
                await BleManager.scan(this.scanOptions)
        }
        catch(err:any) {
            this.logger.logEvent({message:'restarting BLE peripheral scan failed', error:err?.message ?? String(err)})
        }
    }

    private setScanStopped() {
        this.scanning = false
        this.stopping = false
        this.scanStoppedAt = Date.now()
    }

    // Results while no scan should be running mean that the native scan is still active.
    // Logs at most once per interval, as there can be many results per second.
    private checkForLateResult() {
        const now = Date.now()
        if (this.scanning || now - this.scanStoppedAt < LATE_RESULT_GRACE)
            return

        this.lateResults++
        if (now - this.lateResultsLoggedAt < LATE_RESULT_LOG_INTERVAL)
            return

        this.logger.logEvent({
            message:'BLE scan result without active scan',
            count:this.lateResults,
            sinceStop:this.scanStoppedAt ? now - this.scanStoppedAt : undefined
        })
        this.lateResults = 0
        this.lateResultsLoggedAt = now
    }

    pauseLogging(): void {
        // no-op (binding-level logging only)
    }

    resumeLogging(): void {
        // no-op
    }

    setServerDebug(_enabled: boolean): void {
        // not applicable in React Native
    }
    
    private mapState(state: string|BleState): BleInterfaceState {
        switch (state) {
            case 'on':
                return 'poweredOn'
            case 'off':
                return 'poweredOff'
            case 'unauthorized':
                return 'unauthorized'
            case 'unsupported':
                return 'unsupported'
            case 'resetting':
                return 'resetting'
            case 'turning_on':
                return 'poweredOff'
            case 'turning_off':
                return 'poweredOn'
            default:
                return 'unknown'
        }
    }
}