import React from 'react';
import { RideViewNotice } from '../../../components/RideViewNotice';

const MESSAGE = 'Disk full – autosave paused. Free up space before you finish your ride.';

interface AutosaveNoticeProps {
    /** the display props of the ride page: `autosaveNotice` is set once per ride, when the activity could not be saved because the storage is full */
    displayProps: object;
}

/**
 * Tells the rider that the ride could not be saved in between, because the storage is full. The ride itself goes on.
 */
export const AutosaveNotice = ({ displayProps }: AutosaveNoticeProps) => {
    // not part of the type of the installed incyclist-services version yet
    const { autosaveNotice } = displayProps as { autosaveNotice?: { ts: number } };

    return <RideViewNotice notice={autosaveNotice} message={MESSAGE} />;
};
