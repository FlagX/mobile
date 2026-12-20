import type { LoadBurstProps, StepBurstProps } from 'incyclist-services';
import type { RideGestureFeedback } from '../../hooks';

export interface SwipeToast {
    visible: boolean;
    message: string;
    /** set while the burst shown in the toast can still be undone */
    onUndo?: () => void;
}

export interface SwipeToastParams {
    /** transient message of useRideGestures */
    feedback: RideGestureFeedback;
    /** open burst of workout step swipes (display prop of the page service) */
    stepBurst?: StepBurstProps | null;
    /** open burst of load swipes of a ride without workout (display prop of the page service) */
    loadBurst?: LoadBurstProps | null;
    /** the Ride Menu is open (menuProps is set) */
    menuOpen: boolean;
    onUndoStepBurst?: () => void;
    onUndoLoadBurst?: () => void;
}

/**
 * Decides what the swipe toast shows. An open burst wins over the transient message, so that the
 * toast counts up ("Skipped 2 steps") instead of being replaced by each swipe's own message. A
 * load burst is ignored while the Ride Menu is open: the menu's own load buttons change the load
 * without opening one.
 */
export const getSwipeToast = ({ feedback, stepBurst, loadBurst, menuOpen, onUndoStepBurst, onUndoLoadBurst }: SwipeToastParams): SwipeToast => {
    if (stepBurst) {
        return { visible: true, message: stepBurst.label, onUndo: stepBurst.canUndo ? onUndoStepBurst : undefined };
    }
    if (loadBurst && !menuOpen) {
        return { visible: true, message: loadBurst.label, onUndo: loadBurst.canUndo ? onUndoLoadBurst : undefined };
    }
    return { visible: feedback.visible, message: feedback.message };
};
