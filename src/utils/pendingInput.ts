/**
 * The number field that is being edited. Its value is taken over when the field loses the focus -
 * but a press on a dialog's button doesn't take the focus away, and neither does closing the iPad's
 * number pad. So the buttons ask for the value first.
 */
let commitPending: (() => void) | undefined;

/** To be called when a field gets the focus. */
export const setPendingInput = (commit: () => void): void => {
    commitPending = commit;
};

/** To be called with the same function when the field loses the focus or is unmounted. */
export const clearPendingInput = (commit: () => void): void => {
    if (commitPending === commit) commitPending = undefined;
};

/** @returns whether there was a field being edited, whose value has been taken over */
export const commitPendingInput = (): boolean => {
    if (!commitPending) return false;
    commitPending();
    return true;
};
