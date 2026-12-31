import React from 'react';
import { RideViewNotice } from '../../../components/RideViewNotice';
import { useScreenLayout } from '../../../hooks';

const MESSAGE = 'Slow connection: the video is behind you and may skip ahead. Your ride data is correct.';
const MESSAGE_COMPACT = 'Slow connection: video is behind you. Your ride data is correct.';
const DISMISS_AFTER = 12000;

interface SlowConnectionNoticeProps {
    /** the display props of the ride page: `slowConnectionNotice` is set once per ride, when the video can not keep up with the rider */
    displayProps: object;
}

/**
 * Tells the rider why the video does not match the current position. The ride itself is not affected.
 */
export const SlowConnectionNotice = ({ displayProps }: SlowConnectionNoticeProps) => {
    const isCompact = useScreenLayout() === 'compact';

    // not part of the type of the installed incyclist-services version yet
    const { slowConnectionNotice } = displayProps as { slowConnectionNotice?: { ts: number } };

    return (
        <RideViewNotice
            notice={slowConnectionNotice}
            message={isCompact ? MESSAGE_COMPACT : MESSAGE}
            dismissAfter={DISMISS_AFTER}
            prominent
        />
    );
};
