import { getSwipeToast } from './swipeToast';
import * as remoteKeys from '../../bindings/remoteKeys';

const feedback = { visible: true, message: '+1%' };
const noFeedback = { visible: false, message: '' };
const onUndoStepBurst = jest.fn();
const onUndoLoadBurst = jest.fn();
const handlers = { onUndoStepBurst, onUndoLoadBurst };

describe('getSwipeToast', () => {
    it('shows the transient feedback when no burst is open', () => {
        expect(getSwipeToast({ feedback, menuOpen: false, ...handlers })).toEqual({ visible: true, message: '+1%' });
        expect(getSwipeToast({ feedback: noFeedback, stepBurst: null, loadBurst: null, menuOpen: false, ...handlers }).visible).toBe(false);
    });

    it('shows the step burst with UNDO, in preference to the feedback', () => {
        const toast = getSwipeToast({
            feedback, stepBurst: { label: 'Skipped 2 steps', netSteps: 2, canUndo: true }, menuOpen: false, ...handlers,
        });
        expect(toast).toEqual({ visible: true, message: 'Skipped 2 steps', onUndo: onUndoStepBurst });
    });

    it('shows a step burst without UNDO when it can not be undone', () => {
        const toast = getSwipeToast({
            feedback: noFeedback, stepBurst: { label: 'Last step - tap Stop to finish', netSteps: 0, canUndo: false }, menuOpen: false, ...handlers,
        });
        expect(toast.visible).toBe(true);
        expect(toast.onUndo).toBeUndefined();
    });

    it('shows the load burst with UNDO', () => {
        const toast = getSwipeToast({ feedback, loadBurst: { label: '+10 W', canUndo: true }, menuOpen: false, ...handlers });
        expect(toast).toEqual({ visible: true, message: '+10 W', onUndo: onUndoLoadBurst });
    });

    it('ignores the load burst while the ride menu is open', () => {
        const toast = getSwipeToast({ feedback: noFeedback, loadBurst: { label: '+10 W', canUndo: true }, menuOpen: true, ...handlers });
        expect(toast.visible).toBe(false);
    });

    it('still shows the step burst while the ride menu is open', () => {
        const toast = getSwipeToast({
            feedback: noFeedback, stepBurst: { label: 'Step Forward ▶', netSteps: 1, canUndo: true }, menuOpen: true, ...handlers,
        });
        expect(toast.visible).toBe(true);
    });

    describe('on a TV', () => {
        const isTV = () => jest.spyOn(remoteKeys, 'hasRemoteKeys').mockReturnValue(true);
        afterEach(() => jest.restoreAllMocks());

        it('names Back as the key for UNDO while riding', () => {
            isTV();
            const loadBurst = { label: '+10 W', canUndo: true };
            expect(getSwipeToast({ feedback, loadBurst, menuOpen: false, ...handlers }).undoKey).toBe('Back');
        });

        it('names no key while the ride menu is open, where Back closes the menu', () => {
            isTV();
            const stepBurst = { label: 'Skipped 2 steps', netSteps: 2, canUndo: true };
            expect(getSwipeToast({ feedback, stepBurst, menuOpen: true, ...handlers }).undoKey).toBeUndefined();
        });
    });
});
