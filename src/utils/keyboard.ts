import { Platform } from 'react-native';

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
