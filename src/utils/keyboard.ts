import { Platform } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';
import { isTV } from '../bindings/appInfo/channel';

/**
 * Android 11. Below it, React Native detects the keyboard on the activity's window only, while
 * every Dialog is a Modal, i.e. a separate window - so it is not known whether a Dialog would be
 * told about the keyboard at all (see useKeyboardPan). This has only been verified on Android 17.
 */
const ANDROID_KEYBOARD_EVENTS_IN_DIALOGS_API_LEVEL = 30;

/**
 * Whether text inputs are edited in place rather than in Android's full-screen keyboard mode.
 *
 * In landscape on a phone, Android otherwise switches text inputs to the keyboard's full-screen
 * editing mode, which draws the text in the top-left corner of the screen, where rounded display
 * corners cut off its first characters. Editing in place relies on Dialog moving its content above
 * the keyboard (useKeyboardPan), so it is only turned on where that is known to work.
 *
 * @returns the value for a TextInput's `disableFullscreenUI` (only used on Android)
 */
export const editTextInPlace = (): boolean => {
    if (Platform.OS !== 'android') return true;

    return Number(Platform.Version) >= ANDROID_KEYBOARD_EVENTS_IN_DIALOGS_API_LEVEL;
};

/**
 * The keyboard for a number input.
 *
 * On a TV, the number pad of the on-screen keyboard has digits only: Fire TV's ignores the
 * decimal flag that `numeric` sets on Android, so a value with decimals (e.g. the start km of a
 * route) could not be typed. There, such an input gets the full keyboard, which has the decimal
 * point; whatever else is typed is refused by the input itself (normalizeNumberInput).
 *
 * @param decimals - whether the value may have decimals
 */
export const numberKeyboardType = (decimals: boolean): KeyboardTypeOptions => {
    return isTV() && decimals ? 'default' : 'numeric';
};
