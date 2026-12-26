import { clearPendingInput, commitPendingInput, setPendingInput } from './pendingInput';

describe('pendingInput', () => {
    it('commits the field being edited, until it is cleared', () => {
        const commit = jest.fn();
        setPendingInput(commit);
        expect(commitPendingInput()).toBe(true);
        expect(commit).toHaveBeenCalledTimes(1);

        clearPendingInput(commit);
        expect(commitPendingInput()).toBe(false);
        expect(commit).toHaveBeenCalledTimes(1);
    });

    it('a field that loses the focus late does not clear the next one', () => {
        const first = jest.fn();
        const second = jest.fn();
        setPendingInput(first);
        setPendingInput(second);
        clearPendingInput(first);
        expect(commitPendingInput()).toBe(true);
        expect(second).toHaveBeenCalledTimes(1);
        clearPendingInput(second);
    });
});
