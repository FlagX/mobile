import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, LayoutAnimation, Platform, TextInput } from 'react-native';
import { editTextInPlace } from '../../utils/keyboard';

/** Space kept between the bottom of the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 12;
/** How often, while the keyboard is shown, it is checked whether another field got the focus. */
const FOCUS_CHECK_INTERVAL_MS = 250;

type FocusedInput = ReturnType<typeof TextInput.State.currentlyFocusedInput> | null | undefined;

// Lets the next layout change move along with the iOS keyboard
const animateWithKeyboard = (duration: number | undefined) => {
    if (Platform.OS !== 'ios' || !duration) return;

    LayoutAnimation.configureNext({ duration, update: { duration, type: 'keyboard' } });
};

/**
 * How far content has to move up so the focused text field stays visible above the on-screen
 * keyboard - 0 while the keyboard is hidden or the field is already above it, and always 0 on
 * platforms other than Android and iOS and where text is not edited in place (see editTextInPlace).
 *
 * The app runs edge-to-edge with the system bars hidden, and every Dialog is a Modal with
 * statusBarTranslucent/navigationBarTranslucent - so Android neither resizes nor pans anything for
 * the keyboard (`adjustResize` has no effect there): it is simply drawn over the bottom of the
 * screen. With the keyboard's full-screen editing mode turned off, a field in the lower part of a
 * dialog would be hidden behind it while typing. iOS draws its keyboard over the app as well.
 *
 * Moving the content (like Android's `adjustPan`) rather than shrinking it keeps a dialog's header
 * and buttons from squeezing the field out of the little height left above the keyboard. The
 * distance is worked out when the keyboard is shown (again whenever its height changes) and when
 * another field gets the focus while it is shown. The field is measured where it is, i.e. already
 * moved by the current distance, so each measurement corrects the current distance - up, or back
 * down for a field higher up. The distance used for this is the one already rendered, so events
 * which arrive before the content has moved don't add up.
 *
 * On iOS the keyboard is announced before it moves, and the content is moved with the same duration.
 * This needs the distance to be applied as a layout property, not as a transform.
 */
export const useKeyboardPan = (): number => {
    const [pan, setPan] = useState(0);
    const renderedPan = useRef(0);

    useLayoutEffect(() => {
        renderedPan.current = pan;
    }, [pan]);

    useEffect(() => {
        const isIOS = Platform.OS === 'ios';
        if ((!isIOS && Platform.OS !== 'android') || !editTextInPlace()) return;

        let keyboardTop: number | undefined;
        let measuredInput: FocusedInput;
        let focusCheck: ReturnType<typeof setInterval> | undefined;
        let duration: number | undefined;

        const measureFocusedInput = () => {
            const input = TextInput.State.currentlyFocusedInput();
            measuredInput = input;
            const top = keyboardTop;
            if (!input || top === undefined) return;

            input.measureInWindow((_x, y, _width, height) => {
                const next = Math.max(0, renderedPan.current + y + height + KEYBOARD_GAP - top);
                if (next === renderedPan.current) return;

                animateWithKeyboard(duration);
                setPan(next);
            });
        };
        const checkFocusChange = () => {
            if (TextInput.State.currentlyFocusedInput() !== measuredInput)
                measureFocusedInput();
        };

        const onShow = (e: KeyboardEvent) => {
            duration = e.duration;
            keyboardTop = Dimensions.get('window').height - e.endCoordinates.height;
            measureFocusedInput();
            focusCheck ??= setInterval(checkFocusChange, FOCUS_CHECK_INTERVAL_MS);
        };
        const onHide = () => {
            keyboardTop = undefined;
            measuredInput = undefined;
            clearInterval(focusCheck);
            focusCheck = undefined;
            if (renderedPan.current !== 0)
                animateWithKeyboard(duration);
            setPan(0);
        };

        const showSubscription = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', onShow);
        const hideSubscription = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', onHide);
        return () => {
            showSubscription.remove();
            hideSubscription.remove();
            clearInterval(focusCheck);
        };
    }, []);

    return pan;
};
