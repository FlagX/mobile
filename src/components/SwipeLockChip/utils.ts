export const SWIPES_LOCKED_LABEL = 'Swipes locked';

/** Shown instead of the swipe legend while the swipes are locked */
export const SWIPES_LOCKED_REMINDER = '🔒 Swipes are locked - hold two fingers or use the menu to unlock';

export const getChipLabel = (detail?: string): string =>
    detail ? `${SWIPES_LOCKED_LABEL} (${detail})` : SWIPES_LOCKED_LABEL;
