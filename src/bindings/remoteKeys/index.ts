import { NativeModules } from 'react-native';
import { isTV } from '../appInfo/channel';

interface RemoteKeysModule {
    setCaptureDirectionKeys: (enabled: boolean) => void;
}

/**
 * The native module that reports the keys of a remote. Undefined on iOS, and on an Android binary
 * built before it existed (a JS-only update can run on an older one).
 */
export const getRemoteKeysModule = (): RemoteKeysModule | undefined => {
    const module = NativeModules.RemoteKeys as RemoteKeysModule | undefined;
    return module?.setCaptureDirectionKeys ? module : undefined;
};

/**
 * Whether the ride is controlled with the keys of a TV remote. Only then may the ride page leave out
 * or lock buttons on the screen: on a TV with an older binary, the keys do nothing but move the
 * focus, so the buttons have to stay.
 */
export const hasRemoteKeys = (): boolean => isTV() && !!getRemoteKeysModule();
