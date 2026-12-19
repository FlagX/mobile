import { useCallback, useEffect, useState } from 'react';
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
}

// Replaces swipe-to-delete in the lists: a deliberate long press offers Delete, a separate tap
// performs it. A moving finger (scrolling, edge swipe) cancels the press, so it can not trigger by accident.
export const useLongPressDelete = (list: DeletableList, enabled: boolean = true): UseLongPressDeleteResult => {
    const { logEvent, logError } = useLogging('ListDelete');
    const [open, setOpen] = useState(false);

    const close = useCallback(() => setOpen(false), []);

    const onLongPress = useCallback(() => {
        if (!enabled) {
            return;
        }
        vibrateSafely(err => logError(err, 'longPress - vibrate'));
        logEvent({ message: 'list delete offered', list, trigger: 'long-press', eventSource: 'user' });
        setOpen(true);
    }, [enabled, list, logEvent, logError]);

    const onDeletePressed = useCallback(() => {
        logEvent({ message: 'list delete', list, trigger: 'long-press', eventSource: 'user' });
        setOpen(false);
    }, [list, logEvent]);

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        const timer = setTimeout(() => setOpen(false), DELETE_ACTION_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [open]);

    return { open, onLongPress, close, onDeletePressed };
};
