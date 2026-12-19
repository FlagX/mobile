import { Platform, Vibration } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { isVersionAtLeast } from '../../utils/version';

export const VIBRATION_DURATION_MS = 40;

// The VIBRATE permission was only added to AndroidManifest.xml starting with app version 1.0.19.
// This bundle is a hot update served to every installed app regardless of native version, so an
// older Android install can still load it and crash calling Vibration.vibrate() without the
// permission. Gate on the actual installed native version (DeviceInfo.getVersion()), not
// getAppInfo()/app.json - that value is baked into this JS bundle and is identical for every
// device that loads it, so it can't tell old installs apart from new ones.
const MIN_ANDROID_VIBRATION_VERSION = '1.0.19';

export const canVibrate = (): boolean => {
    if (Platform.OS !== 'android') {
        return true;
    }
    return isVersionAtLeast(DeviceInfo.getVersion(), MIN_ANDROID_VIBRATION_VERSION);
};

// Vibration.vibrate() can throw natively (missing permission, no vibrator motor on this
// device) - that must never take down an in-progress ride or a list over haptic feedback.
export const vibrateSafely = (onError: (err: Error) => void): void => {
    if (!canVibrate()) {
        return;
    }
    try {
        Vibration.vibrate(VIBRATION_DURATION_MS);
    }
    catch (err) {
        onError(err as Error);
    }
};
