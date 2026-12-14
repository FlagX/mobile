import { EventEmitter } from 'events'
import BleManager, { AdvertisingData, Peripheral } from 'react-native-ble-manager'
import { BleRawPeripheral, BleService, BleServiceData, DiscoverResult } from './types'
import { BleServiceRN } from './service'
import { BleRawCharacteristicRN } from './characteristics'
import {  EventSubscription, Platform } from 'react-native'
import { errorText, matches } from './utils'
import { EventLogger } from 'gd-eventlog'


const DISCONNECT_VERIFY_TIMEOUT = 800
const DISCONNECT_VERIFY_INTERVAL = 100

// After the last GATT client of a device is closed, Android keeps the LE link up for a short idle timeout.
// A connect() within that window attaches to the old link (connected within ~30ms, no new link, the peripheral
// never sees a disconnect). A reconnect must therefore not start before this time has passed.
const LINK_IDLE_SETTLE_TIME = 2000
const lastDisconnect: Record<string,number> = {}

// Android keeps the default ATT MTU of 23 bytes (20 bytes per notification) unless a larger one is requested, longer
// notifications are cut off. iOS negotiates the MTU on its own
const ANDROID_MTU = 247

export class BlePeripheralRN
    extends EventEmitter
    implements BleRawPeripheral {

    public id?: string
    public address?: string
    public name?: string
    public services: any[] = []
    public advertisement: any
    public state: string = 'disconnected'
    private subDisconnect: EventSubscription|undefined
    private logger = new EventLogger('BLE')
    private disconnecting: Promise<void> | undefined

    constructor(private peripheral: Peripheral) {
        super()

        try{
            this.id = peripheral.id
            this.name = peripheral.name
            this.advertisement = this.mapAdvertisement(peripheral.advertising)
        }
        catch(err:any) {
            console.log('[BlePeripheral] error in constructor',err.message)
        }
    }

    async connectAsync(): Promise<void> {

        await this.waitForLinkIdle()
        await BleManager.connect(this.id!)
        this.state = 'connected'

        // must be registered before the MTU request: the link can be lost while it is pending
        this.subDisconnect = BleManager.onDisconnectPeripheral((event) => {
            try {
                if (event.peripheral === this.id) {
                    this.state = 'disconnected'
                    this.emit('disconnect')

                    if (this.subDisconnect) {
                        this.subDisconnect.remove()
                        delete this.subDisconnect
                    }

                }
            }
            catch(err:any) {
                this.logger.logEvent({message:'error', fn:'onDisconnectPeripheral', error:err.message, stack:err.stack})
            }
        })

        await this.requestLargerMtu()

        // a link that was lost during the MTU request must fail the connect, otherwise the caller
        // continues (subscribe, discover) on a dead link
        if (this.state!=='connected' || !(await this.isNativeConnected(this.id!))) {
            this.state = 'disconnected'
            if (this.subDisconnect) {
                this.subDisconnect.remove()
                delete this.subDisconnect
            }
            throw new Error('Peripheral disconnected during connect')
        }
    }

    private async requestLargerMtu(): Promise<void> {
        if (Platform.OS!=='android')
            return

        try {
            const mtu = await BleManager.requestMTU(this.id!, ANDROID_MTU)
            this.logger.logEvent({message:'MTU negotiated', address:this.id, mtu})
        }
        catch(err:any) {
            // not fatal: the connection still works with the default MTU
            this.logger.logEvent({message:'MTU request failed', address:this.id, reason:errorText(err)})
        }
    }

    /**
     * Tears down the native GATT connection and waits until the OS reports the peripheral as disconnected.
     *
     * The disconnect has to be forced: without `force`, Android only calls gatt.disconnect() and resolves
     * immediately, keeping the BluetoothGatt object open. A reconnect right afterwards then attaches to the
     * still-open (possibly stalled) link, `connect` returns instantly and the peripheral is never really
     * restarted.
     */
    async disconnectAsync(): Promise<void> {
        // several callers can disconnect the same peripheral at once (e.g. when Bluetooth is switched off): share one disconnect
        this.disconnecting ??= this.disconnectNative().finally( ()=>{ this.disconnecting = undefined })
        return this.disconnecting
    }

    private async disconnectNative(): Promise<void> {
        const id = this.id!
        try {
            await BleManager.disconnect(id, true)
            let stillConnected = await this.waitForNativeDisconnect(id)

            if (stillConnected) {
                this.logger.logEvent({message:'peripheral still connected after disconnect, retrying', address:id})
                await BleManager.disconnect(id, true)
                stillConnected = await this.waitForNativeDisconnect(id)
                if (stillConnected) {
                    this.logger.logEvent({message:'peripheral still connected after forced disconnect', address:id})
                }
            }
        }
        catch(err:any) {
            await this.logDisconnectFailure(id, err)
        }

        lastDisconnect[id] = Date.now()
        this.state = 'disconnected'
        if (this.subDisconnect) {
            this.subDisconnect.remove()
            delete this.subDisconnect
        }
    }

    private async waitForLinkIdle(): Promise<void> {
        const last = lastDisconnect[this.id!]
        if (last===undefined)
            return

        const wait = LINK_IDLE_SETTLE_TIME - (Date.now()-last)
        if (wait>0) {
            this.logger.logEvent({message:'waiting for the old link to be released before reconnect', address:this.id, waitMs:wait})
            await new Promise( done => setTimeout(done, wait) )
        }
    }

    /** with Bluetooth switched off the links are gone already, so a failing disconnect is expected and no error */
    private async logDisconnectFailure(id:string, err:any): Promise<void> {
        const reason = errorText(err)
        // a peripheral the native layer does not know (e.g. after an app restart) has no link to disconnect
        if (/not found/i.test(reason)) {
            this.logger.logEvent({message:'disconnect failed', address:id, reason, peripheral:'unknown'})
        }
        else if (await this.isBluetoothOn())
            this.logger.logEvent({message:'error', fn:'disconnectAsync', address:id, error:reason})
        else
            this.logger.logEvent({message:'disconnect failed', address:id, reason, bluetooth:'off'})
    }

    private async isBluetoothOn(): Promise<boolean> {
        try {
            return (await BleManager.checkState())==='on'
        }
        catch {
            return true
        }
    }

    private async waitForNativeDisconnect(id:string, start:number=Date.now()): Promise<boolean> {
        const connected = await this.isNativeConnected(id)
        if (!connected || Date.now()-start >= DISCONNECT_VERIFY_TIMEOUT)
            return connected

        await new Promise( done => setTimeout(done, DISCONNECT_VERIFY_INTERVAL) )
        return this.waitForNativeDisconnect(id, start)
    }

    private async isNativeConnected(id:string): Promise<boolean> {
        try {
            return await BleManager.isPeripheralConnected(id)
        }
        catch(err:any) {
            this.logger.logEvent({message:'error', fn:'isPeripheralConnected', address:id, error:errorText(err)})
            return false
        }
    }

    async disconnect(cb: (err?: Error) => void): Promise<void> {
        try {
            await this.disconnectAsync()
            cb()
        } catch (err: any) {
            cb(err)
        }
    }

    // a lost link is already handled by the disconnect/reconnect flow - not a new failure
    private logDiscoveryFailure(fn:string, err:any):void {
        const error = errorText(err)
        const linkLost = this.state==='disconnected' || /not connected|did disconnect/i.test(error)
        this.logger.logEvent({message:linkLost ? 'warning' : 'error', fn, address:this.id, error})
    }

    async discoverServicesAsync(serviceUUIDs: string[]):Promise<BleService[]> {
        try {
            const filter = serviceUUIDs?.length>0 ? serviceUUIDs : undefined
            const info = await BleManager.retrieveServices(this.id!, filter)
            const available = info.services??[]

            const res =  available.map( s=> new BleServiceRN( s.uuid)  )

            return res

        }
        catch(err:any) {
            this.logDiscoveryFailure('discoverServicesAsync', err)
            return []
        }
    }


    async discoverSomeServicesAndCharacteristicsAsync(
        serviceUUIDs: string[],
        characteristicUUIDs: string[]
    ): Promise<DiscoverResult> {
        try {
            const filterServices = serviceUUIDs?.length>0 ? serviceUUIDs : undefined
            const filterCharacteristics = characteristicUUIDs?.length>0 ? characteristicUUIDs : undefined

            const info = await BleManager.retrieveServices(this.id!,filterServices)

            const services: BleService[] = []
            const characteristics: BleRawCharacteristicRN[] = []

            const available = info.services??[]
            for (const service of available) {


                const newService = new BleServiceRN( service.uuid) 
                services.push(newService)


                const availableChars = info.characteristics??[]
                const serviceChars = availableChars.filter(
                    c => matches(c.service,service.uuid)
                )

                for (const char of serviceChars) {

                    if (
                        filterCharacteristics &&
                        !filterCharacteristics.includes(char.characteristic)
                    ) {
                        continue
                    }

                    const newCharacteristic = new BleRawCharacteristicRN(
                        this.id!,
                        service.uuid,
                        char
                    )

                    characteristics.push(newCharacteristic)
                    newService.characteristics.push(newCharacteristic)
                }


            }

            const res =  {
                services,
                characteristics
            }

            return res;
        }
        catch(err:any) {
            this.logDiscoveryFailure('discoverSomeServicesAndCharacteristicsAsync', err)
            return {services:[], characteristics:[]}
        }

    }

    private mapAdvertisement(advertising:  AdvertisingData) {
        const adv = advertising ?? {}
        //console.log('# map advertiesement', adv)
        return {
            localName: adv.localName ?? this.name,
            txPowerLevel: adv.txPowerLevel,
            manufacturerData: this.mapManufacturerData(adv.manufacturerData),
            serviceData: this.mapServiceData(adv.serviceData),
            serviceUuids: this.mapServiceUuids(adv.serviceUUIDs)
        }
    }

    private mapManufacturerData(manufacturerData: any ): Buffer | undefined {
        const fallbackCompanyIdHex = "0000"
        if (!manufacturerData) return undefined;

        const keys = Object.keys(manufacturerData);
        let companyIdHex = fallbackCompanyIdHex;
        let payloadBytes = [];

        // Case 1: Format B (Keyed by Company ID string, e.g., { "0059": { bytes: [...], data: "..." } })
        if (!keys.includes('bytes') && !keys.includes('data') && keys.length > 0) {
            companyIdHex = keys[0]; // e.g., "0059"
            payloadBytes = manufacturerData[companyIdHex].bytes || [];
        } 
        // Case 2: Format A (Direct payload object, e.g., { bytes: [...], data: "..." })
        else if (manufacturerData.bytes) {
            payloadBytes = manufacturerData.bytes;
            
            // Core Android Caveat Check: 
            // On some older Android devices/versions, the first 2 bytes of the 'bytes' array 
            // MIGHT already be the Company ID. If the array is longer than your expected 
            // custom payload, check if it already contains the ID.
        }

        // 1. Convert the Hex Company ID (Big Endian String "0059") into an Integer
        const companyIdInt = Number.parseInt(companyIdHex, 16);

        // 2. Extract the Little Endian bytes for the Company ID
        const companyIdByte1 = companyIdInt & 0xFF;        // Low byte (0x59)
        const companyIdByte2 = (companyIdInt >> 8) & 0xFF; // High byte (0x00)

        // 3. Assemble the continuous array matching noble: [ID_Low, ID_High, ...Payload]
        const nobleArray = [companyIdByte1, companyIdByte2, ...payloadBytes];

        // 4. Return as a Buffer so you can use standard noble `.readUInt16LE()` methods
        return Buffer.from(nobleArray);        

    }

    private mapServiceData( serviceData: any): BleServiceData[] | undefined {

        if (!serviceData) {
            return undefined
        }

        const result: BleServiceData[] = []

        for (const uuid of Object.keys(serviceData)) {
            const entry = serviceData[uuid]
            if (entry?.data) {
                result.push({
                    uuid: this.normalizeUuid(uuid),
                    data: Buffer.from(entry.bytes,'binary')
                })
            }
        }

        return result.length ? result : undefined
    }

    private mapServiceUuids( uuids?: string[] ): string[] | undefined {

        if (!uuids || !uuids.length) {
            return undefined
        }

        return uuids.map( uuid=> this.normalizeUuid(uuid))
    }    

    private normalizeUuid(uuid: string): string {
        return uuid
            .toLowerCase()
            .replaceAll('-', '')
    }

}
