import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, Platform, TextInput } from 'react-native';

/** Space kept between the bottom of the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 12;

/**
 * How far content has to move up so the focused text field stays visible above the on-screen
 * keyboard - 0 while the keyboard is hidden or the field is already above it, and always 0 on
 * platforms other than Android.
 *
 * The app runs edge-to-edge with the system bars hidden, and every Dialog is a Modal with
 * statusBarTranslucent/navigationBarTranslucent - so Android neither resizes nor pans anything for
 * the keyboard (`adjustResize` has no effect there): it is simply drawn over the bottom of the
 * screen. With the keyboard's full-screen editing mode turned off (`disableFullscreenUI` on the
 * text inputs), a field in the lower part of a dialog would be hidden behind it while typing.
 *
 * Moving the content (like Android's `adjustPan`) rather than shrinking it keeps a dialog's
 * header and buttons from squeezing the field out of the little height left above the keyboard.
 * The distance is worked out once, when the keyboard opens.
 */
export const useKeyboardPan = (): number => {
    const [pan, setPan] = useState(0);

    useEffect(() => {
        if (Platform.OS !== 'android') return;

        const onShow = (e: KeyboardEvent) => {
            const input = TextInput.State.currentlyFocusedInput();
            if (!input) return;

            const keyboardTop = Dimensions.get('window').height - e.endCoordinates.height;
            input.measureInWindow((_x, y, _width, height) => {
                setPan(Math.max(0, y + height + KEYBOARD_GAP - keyboardTop));
            });
        };
        const onHide = () => setPan(0);

        const showSubscription = Keyboard.addListener('keyboardDidShow', onShow);
        const hideSubscription = Keyboard.addListener('keyboardDidHide', onHide);
        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    return pan;
};
