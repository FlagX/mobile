import { useEffect, useRef } from 'react';
import { NativeEventEmitter, NativeModules } from 'react-native';

/** Sent by the native RemoteKeys module (Android) for every key press of a TV remote or D-pad. */
export const REMOTE_KEY_EVENT = 'remoteKeyDown';

export type RemoteKey = 'up' | 'down' | 'left' | 'right' | 'select' | 'menu' | 'playPause' | 'play' | 'pause' | 'fastForward' | 'rewind';

export interface RemoteKeyEvent {
    key: RemoteKey;
    /** 0 for the first event of a press, counts up while the key is held */
    repeatCount: number;
}

interface RemoteKeysModule {
    setCaptureDirectionKeys: (enabled: boolean) => void;
}

export interface UseRemoteKeysOptions {
    /** default true - while false, no keys are reported and nothing is captured */
    enabled?: boolean;
    /** While true, the direction keys and OK only reach `onKey`: they no longer move the focus or
     *  press the focused view. */
    captureDirectionKeys?: boolean;
}

const getRemoteKeysModule = (): RemoteKeysModule | undefined => {
    const module = NativeModules.RemoteKeys as RemoteKeysModule | undefined;
    return module?.setCaptureDirectionKeys ? module : undefined;
};

/**
 * Reports the keys of a TV remote or D-pad (Android TV, Fire TV) to `onKey`.
 *
 * React Native has no key events for views other than text fields: the D-pad moves the focus
 * between touchables and OK presses the focused one, which covers lists, buttons and dialogs. A
 * screen that uses the keys itself (the ride page, where they replace the swipe gestures) uses
 * this hook, and sets `captureDirectionKeys` while the direction keys must not move the focus.
 *
 * Does nothing where the app binary has no RemoteKeys module: on iOS, and on an Android binary
 * built before it existed (a JS-only update can run on an older one).
 */
export const useRemoteKeys = (onKey: (event: RemoteKeyEvent) => void, options: UseRemoteKeysOptions = {}): void => {
    const { enabled = true, captureDirectionKeys = false } = options;
    const refOnKey = useRef(onKey);

    useEffect(() => {
        refOnKey.current = onKey;
    }, [onKey]);

    useEffect(() => {
        const remoteKeys = getRemoteKeysModule();
        if (!remoteKeys || !enabled) {
            return undefined;
        }

        const emitter = new NativeEventEmitter(NativeModules.RemoteKeys);
        const subscription = emitter.addListener(REMOTE_KEY_EVENT, (event: RemoteKeyEvent) => refOnKey.current(event));
        return () => subscription.remove();
    }, [enabled]);

    useEffect(() => {
        const remoteKeys = getRemoteKeysModule();
        if (!remoteKeys) {
            return undefined;
        }

        const capture = enabled && captureDirectionKeys;
        remoteKeys.setCaptureDirectionKeys(capture);
        return capture ? () => remoteKeys.setCaptureDirectionKeys(false) : undefined;
    }, [enabled, captureDirectionKeys]);
};
