import { NativeModules } from 'react-native';
import { EventLogger } from 'gd-eventlog';

/** The native app can do the link control connection and discovery. */
export const NATIVE_FEATURE_LOCAL_LINK = 'local-link';
/** The native Android loopback pipe module is present in the binary. */
export const NATIVE_FEATURE_LOCAL_LINK_MEDIA = 'local-link-media';

/** What a device can lack (TVs only, see NativeCapabilitiesModule). */
export type DeviceFeature = 'file-picker' | 'folder-picker' | 'web-browser';

let cached: string[] | undefined;
let cachedUnavailable: string[] | undefined;

const logError = (err: any, fn: string): void => {
    try {
        new EventLogger('NativeCapabilities').logEvent({ message: 'error', fn, error: err?.message ?? String(err), stack: err?.stack });
    } catch {
        // nothing left to report to
    }
};

const readList = (key: 'capabilities' | 'unavailable'): string[] => {
    try {
        const list = NativeModules?.NativeCapabilities?.[key];
        if (!Array.isArray(list))
            return [];
        return list.filter((c): c is string => typeof c === 'string');
    }
    catch (err: any) {
        logError(err, 'readCapabilities');
        return [];
    }
};

/**
 * The capabilities the installed native binary signals. A binary without the NativeCapabilities
 * module (an old binary reached by a hot update, or jest) reports none. Read once, never throws.
 */
export const getNativeCapabilities = (): string[] => {
    try {
        cached ??= readList('capabilities');
        return cached;
    }
    catch (err: any) {
        logError(err, 'getNativeCapabilities');
        return [];
    }
};

export const hasNativeFeature = (name: string): boolean => {
    try {
        return getNativeCapabilities().includes(name);
    }
    catch (err: any) {
        logError(err, 'hasNativeFeature');
        return false;
    }
};

/**
 * Whether the device has an app for this. Only a TV reports that something is missing; an old
 * binary, a phone, a tablet and iOS report nothing, so the feature stays available there.
 */
export const isDeviceFeatureAvailable = (name: DeviceFeature): boolean => {
    try {
        cachedUnavailable ??= readList('unavailable');
        return !cachedUnavailable.includes(name);
    }
    catch (err: any) {
        logError(err, 'isDeviceFeatureAvailable');
        return true;
    }
};

/** test helper */
export const resetNativeCapabilitiesCache = (): void => {
    cached = undefined;
    cachedUnavailable = undefined;
};
