import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler } from 'react-native';
import type { AccessibilityActionEvent, TouchableOpacityProps, ViewProps } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { useLogging } from '../logging';
import { vibrateSafely } from '../ride/haptics';

// Tunable starting values (INC-134)
export const DELETE_LONG_PRESS_MS = 500;
export const DELETE_ACTION_TIMEOUT_MS = 5000;

export type DeletableList = 'routes' | 'workouts' | 'activities' | 'devices';

export interface UseLongPressDeleteResult {
    /** true while the row's Delete action is offered */
    open: boolean;
    /** pass to the row's onLongPress (together with delayLongPress={DELETE_LONG_PRESS_MS}) */
    onLongPress: () => void;
    /** closes the action again (row tapped, timeout) */
    close: () => void;
    /** call when the Delete action is pressed, before deleting; logs and closes the action */
    onDeletePressed: () => void;
    /** On a TV, spread onto the row: holding OK on the remote is its long press. Empty elsewhere. */
    tvRowProps: TouchableOpacityProps;
    /** On a TV, the Delete action gets the focus when it is offered. */
    focusDelete: boolean;
    /** Spread onto a View around the Delete action: on a TV, it closes when the focus leaves it.
     *  (TouchableOpacity itself drops onBlur, but the event bubbles.) */
    tvDeleteAreaProps: ViewProps;
}

// DpadNavigation (Android) performs this action on the focused view while OK is held: React Native's
// onLongPress only knows touches
const LONG_PRESS_ACTIONS = [{ name: 'longpress', label: 'Delete' }];

// Replaces swipe-to-delete in the lists: a deliberate long press offers Delete, a separate tap
// performs it. A moving finger (scrolling, edge swipe) cancels the press, so it can not trigger by accident.
export const useLongPressDelete = (list: DeletableList, enabled: boolean = true): UseLongPressDeleteResult => {
    const { logEvent, logError } = useLogging('ListDelete');
    const [open, setOpen] = useState(false);
    // closed with Back on a TV: the row takes the focus back, which else jumps to the top of the page
    const [focusRow, setFocusRow] = useState(false);

    const close = useCallback(() => setOpen(false), []);

    const onLongPress = useCallback(() => {
        if (!enabled) {
            return;
        }
        vibrateSafely(err => logError(err, 'longPress - vibrate'));
        logEvent({ message: 'list delete offered', list, trigger: 'long-press', eventSource: 'user' });
        setFocusRow(false);
        setOpen(true);
    }, [enabled, list, logEvent, logError]);

    const onDeletePressed = useCallback(() => {
        logEvent({ message: 'list delete', list, trigger: 'long-press', eventSource: 'user' });
        setOpen(false);
    }, [list, logEvent]);

    useEffect(() => {
        // on a TV it holds the focus, which must not disappear below the rider's thumb
        if (!open || isTV()) {
            return undefined;
        }
        const timer = setTimeout(() => setOpen(false), DELETE_ACTION_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [open]);

    // On a TV, Back is the way out of it, as from a menu - without this, it leaves the page or the app
    useEffect(() => {
        if (!open || !isTV()) {
            return undefined;
        }
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            setFocusRow(true);
            close();
            return true;
        });
        return () => subscription.remove();
    }, [open, close]);

    const onAccessibilityAction = useCallback((event: AccessibilityActionEvent) => {
        if (event.nativeEvent.actionName === 'longpress') {
            onLongPress();
        }
    }, [onLongPress]);

    const tvRowProps = useMemo<TouchableOpacityProps>(
        () => isTV() && enabled ? { accessibilityRole: 'button', accessibilityActions: LONG_PRESS_ACTIONS, onAccessibilityAction, hasTVPreferredFocus: focusRow } : {},
        [enabled, onAccessibilityAction, focusRow]
    );
    const tvDeleteAreaProps = useMemo<ViewProps>(
        () => isTV() ? { onBlur: close } : {},
        [close]
    );

    return { open, onLongPress, close, onDeletePressed, tvRowProps, focusDelete: isTV(), tvDeleteAreaProps };
};
