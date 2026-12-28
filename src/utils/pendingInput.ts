/**
 * The number fields that are being edited, or were left with a value that is out of range. A value
 * is taken over when the field loses the focus - but a press on a dialog's button doesn't take the
 * focus away, and neither does closing the iPad's number pad. So the buttons ask for the values first.
 */
const pending = new Set<CommitInput>();

/** Takes over the value of a field. Returns false if it is invalid: the field shows the error then. */
export type CommitInput = () => boolean;

/** none: no field was being edited, committed: the values were taken over, invalid: at least one was refused */
export type PendingInputResult = 'none' | 'committed' | 'invalid';

/** To be called when a field gets the focus. */
export const setPendingInput = (commit: CommitInput): void => {
    pending.add(commit);
};

/** To be called with the same function when the field was left with a valid value, or is unmounted. */
export const clearPendingInput = (commit: CommitInput): void => {
    pending.delete(commit);
};

export const commitPendingInput = (): PendingInputResult => {
    if (pending.size === 0) return 'none';
    const results = [...pending].map(commit => commit());
    return results.every(Boolean) ? 'committed' : 'invalid';
};
