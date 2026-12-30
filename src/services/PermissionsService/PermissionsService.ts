import { Linking, Platform } from 'react-native'
import {
    check,
    request,
    PERMISSIONS,
    RESULTS,
    Permission
} from 'react-native-permissions'
import DeviceInfo from 'react-native-device-info'
import type { BluetoothAccessInfo } from 'incyclist-services'


export class PermissionService {

    // Android only tells in its answer to a request that the user can't be asked (again)
    private static blePermissionBlocked = false

    async hasBlePermission(): Promise<boolean> {

        if (Platform.OS !== 'android') {
            return true
        }

        const permissions = this.getAndroidPermissions()

        for (const perm of permissions) {
            const status = await check(perm)
            if (status !== RESULTS.GRANTED) {
                return false
            }
        }

        return true
    }

    async requestBlePermission(): Promise<boolean> {
        if (Platform.OS !== 'android') {
            return true
        }

        const permissions = this.getAndroidPermissions()

        for (const perm of permissions) {
            const status = await request(perm)
            PermissionService.blePermissionBlocked = status === RESULTS.BLOCKED
            if (status !== RESULTS.GRANTED) {
                return false
            }
        }

        return true
    }

    /** Up to Android 11, it's the location permission that an app needs to search for Bluetooth devices. */
    isLocationPermissionNeeded(): boolean {
        return Platform.OS === 'android' && Number(Platform.Version) < 31
    }

    /** What the pairing page has to know about the device's Bluetooth access, besides the permission itself. */
    async getBleAccessInfo(): Promise<BluetoothAccessInfo> {
        // iOS asks by itself, and only once
        if (Platform.OS !== 'android')
            return { permission: 'bluetooth', permissionBlocked: true, turnOn: 'control-centre', locationOff: false }

        let locationOff = false
        try {
            locationOff = !(await this.hasLocationServicesEnabled())
        }
        catch {
            // unknown: don't blame Location
        }
        return {
            permission: this.isLocationPermissionNeeded() ? 'location' : 'bluetooth',
            permissionBlocked: PermissionService.blePermissionBlocked,
            turnOn: 'prompt',
            locationOff
        }
    }

    async hasLocationServicesEnabled(): Promise<boolean> {
        if (Platform.OS !== 'android') return true
        if (Number(Platform.Version) >= 31) return true
        return await DeviceInfo.isLocationEnabled()
    }    

    /** Opens the device's Location settings, or its general settings where there are none (Fire TV). */
    async openLocationSettings(): Promise<void> {
        if (Platform.OS !== 'android') return
        try {
            await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
        } catch {
            await Linking.sendIntent('android.settings.SETTINGS')
        }
    }

    async openAppSettings(): Promise<void> {
        await Linking.openSettings()
    }

    /** Opens the device's Bluetooth settings (Android only). */
    async openBluetoothSettings(): Promise<void> {
        if (Platform.OS !== 'android') return
        await Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS')
    }

    async requestStoragePermission() {
        if (Platform.OS === 'android') {
            const version = Number(Platform.Version);
            if (version >= 33) return true; // Permissions handled differently for media
            
            const granted = await request(PERMISSIONS.ANDROID.WRITE_EXTERNAL_STORAGE);
            return granted === RESULTS.GRANTED;
        }
        return true; // iOS handles this via Info.plist descriptions
    }    

    private getAndroidPermissions(): Permission[] {
        if (Number(Platform.Version) >= 31) {
            return [
                PERMISSIONS.ANDROID.BLUETOOTH_SCAN,
                PERMISSIONS.ANDROID.BLUETOOTH_CONNECT
            ]
        }

        return [
            PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION
        ]
    }
}
