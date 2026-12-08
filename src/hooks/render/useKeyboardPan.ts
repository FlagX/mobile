import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, LayoutAnimation, NativeEventEmitter, NativeModules, Platform, TextInput } from 'react-native';
import { editTextInPlace } from '../../utils/keyboard';

/** Space kept between the bottom of the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 12;
/** How often, while the keyboard is shown, it is checked whether another field got the focus. */
const FOCUS_CHECK_INTERVAL_MS = 250;
/** Sent by the native KeyboardInsets module (Android) whenever the keyboard's height changes. */
const KEYBOARD_HEIGHT_EVENT = 'keyboardHeightDidChange';

type FocusedInput = ReturnType<typeof TextInput.State.currentlyFocusedInput> | null | undefined;

interface KeyboardInsetsModule {
    startObserving: () => void;
    stopObserving: () => void;
}

/**
 * Listens to the native KeyboardInsets module, if the app binary has it (a JS-only update can run
 * on an older one, and iOS has none): React Native itself reports the keyboard's height on Android
 * only when it appears, not when it changes while shown - Gboard, for instance, adds a row of
 * digits for password fields. It also reports the full IME inset, while React Native subtracts the
 * navigation bar, which every Dialog draws under (navigationBarTranslucent).
 *
 * @returns a function that stops listening
 */
const observeKeyboardHeight = (onHeight: (height: number) => void): (() => void) => {
    const keyboardInsets = NativeModules.KeyboardInsets as KeyboardInsetsModule | undefined;
    if (!keyboardInsets?.startObserving) return () => {};

    const emitter = new NativeEventEmitter(NativeModules.KeyboardInsets);
    const subscription = emitter.addListener(KEYBOARD_HEIGHT_EVENT, (e: { height: number }) => onHeight(e.height));
    keyboardInsets.startObserving();
    return () => {
        subscription.remove();
        keyboardInsets.stopObserving();
    };
};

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
 * and buttons from squeezing the field out of the little height left above the keyboard.
 *
 * The focused field is measured when the keyboard is shown and when another field gets the focus.
 * It is measured where it is drawn, i.e. already moved by the distance rendered at that time, so
 * where it would be without the move (`fieldBottom`) is the measured position plus that distance -
 * measurements which arrive before the content has moved therefore don't add up. The distance
 * follows from `fieldBottom` and the top of the keyboard - again, without measuring anew, whenever
 * the native KeyboardInsets module reports another keyboard height (Android).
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
        let fieldBottom: number | undefined;
        // the last height reported by the native module, which can arrive before keyboardDidShow
        let nativeHeight = 0;
        let measuredInput: FocusedInput;
        let focusCheck: ReturnType<typeof setInterval> | undefined;
        let duration: number | undefined;

        const setKeyboardHeight = (height: number) => {
            keyboardTop = Dimensions.get('window').height - height;
        };
        const applyPan = () => {
            if (fieldBottom === undefined || keyboardTop === undefined) return;

            const next = Math.max(0, fieldBottom + KEYBOARD_GAP - keyboardTop);
            if (next === renderedPan.current) return;

            animateWithKeyboard(duration);
            setPan(next);
        };

        const measureFocusedInput = () => {
            const input = TextInput.State.currentlyFocusedInput();
            measuredInput = input;
            if (!input || keyboardTop === undefined) return;

            // keyboardTop is read when the measurement arrives (in applyPan), not when it was
            // started: a height change in between must not be overwritten with the old one
            input.measureInWindow((_x, y, _width, height) => {
                fieldBottom = y + height + renderedPan.current;
                applyPan();
            });
        };
        const checkFocusChange = () => {
            if (TextInput.State.currentlyFocusedInput() !== measuredInput)
                measureFocusedInput();
        };

        const onShow = (e: KeyboardEvent) => {
            duration = e.duration;
            setKeyboardHeight(nativeHeight > 0 ? nativeHeight : e.endCoordinates.height);
            measureFocusedInput();
            focusCheck ??= setInterval(checkFocusChange, FOCUS_CHECK_INTERVAL_MS);
        };
        const onHide = () => {
            keyboardTop = undefined;
            fieldBottom = undefined;
            measuredInput = undefined;
            clearInterval(focusCheck);
            focusCheck = undefined;
            if (renderedPan.current !== 0)
                animateWithKeyboard(duration);
            setPan(0);
        };
        const onHeightChange = (height: number) => {
            nativeHeight = height;
            if (height <= 0 || keyboardTop === undefined) return;

            setKeyboardHeight(height);
            applyPan();
        };

        const showSubscription = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', onShow);
        const hideSubscription = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', onHide);
        const stopObservingHeight = observeKeyboardHeight(onHeightChange);
        return () => {
            showSubscription.remove();
            hideSubscription.remove();
            stopObservingHeight();
            clearInterval(focusCheck);
        };
    }, []);

    return pan;
};
