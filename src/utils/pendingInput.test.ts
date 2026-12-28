import { clearPendingInput, commitPendingInput, setPendingInput } from './pendingInput';

describe('pendingInput', () => {
    it('commits the field being edited, until it is cleared', () => {
        const commit = jest.fn().mockReturnValue(true);
        setPendingInput(commit);
        expect(commitPendingInput()).toBe('committed');
        expect(commit).toHaveBeenCalledTimes(1);

        clearPendingInput(commit);
        expect(commitPendingInput()).toBe('none');
        expect(commit).toHaveBeenCalledTimes(1);
    });

    it('a field that loses the focus late does not clear the next one', () => {
        const first = jest.fn().mockReturnValue(true);
        const second = jest.fn().mockReturnValue(true);
        setPendingInput(first);
        setPendingInput(second);
        clearPendingInput(first);
        expect(commitPendingInput()).toBe('committed');
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
        clearPendingInput(second);
    });

    it('reports an invalid value, also if another field is valid', () => {
        const invalid = jest.fn().mockReturnValue(false);
        const valid = jest.fn().mockReturnValue(true);
        setPendingInput(invalid);
        setPendingInput(valid);
        expect(commitPendingInput()).toBe('invalid');
        expect(valid).toHaveBeenCalledTimes(1);
        clearPendingInput(invalid);
        clearPendingInput(valid);
    });
});
