import type { WorkoutListContentProps } from 'incyclist-services';

export interface WorkoutsTableProps {
    data: WorkoutListContentProps;
    /** Phone (via `useScreenLayout()`) vs tablet — drives the slim, graph-less Upcoming rows on phone only. */
    compact: boolean;
    onSelectGroup: (group: string | null) => void;
    // With a D-pad or TV remote: where right from the group filter's last chip leads (a view's
    // tag) - the page's "Import Workouts", which is out of reach otherwise
    groupsNextFocusRight?: number;
}
