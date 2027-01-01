import { ActivityDetailsUI, ActivitySummaryDonation, DonationChannelId, WorkoutGraphActuals, WorkoutGraphPlan } from 'incyclist-services';

/** Whether this ride's video was downloaded just for this ride and is due to be removed again
 *  when the rider leaves - forwarded from RidePageService.menuProps.videoRemoval via RideMenu. */
export interface VideoRemovalNotice {
    pending: boolean;
    kept: boolean;
}

export interface ActivitySummaryDialogProps {
    onClose: () => void;   // dismiss -> back to RideMenu (caller's responsibility)
    onExit: () => void;    // navigate away (caller's responsibility)
    videoRemoval?: VideoRemovalNotice;
    onVideoKeepInstead?: () => void;
}

/** why the last attempt to save the ride failed */
export type ActivitySaveError = 'storage-full' | 'failed';

/** the state of saving the ride, as provided by ActivityRideService.getActivitySummaryDisplayProperties() */
export interface ActivitySaveProps {
    isSaving?: boolean;
    isSaved?: boolean;
    saveError?: ActivitySaveError;
}

/** a running save, as provided by ActivityRideService */
export interface ActivitySaveObserver {
    on: (event: string, callback: () => void) => unknown;
}

export interface ActivityWorkoutSummaryGraph {
    plan: WorkoutGraphPlan;
    actuals: WorkoutGraphActuals;
}

export interface ActivitySummaryDialogViewProps {
    activity: ActivityDetailsUI;
    showMap: boolean;
    showSave: boolean;
    showContinue: boolean,
    // true for a route-less workout (no GPS/route data at all) - render workoutGraph instead of
    // the map/preview. Mutually exclusive with showMap in practice, but kept as its own flag
    // (rather than inferred from showMap being false) since "no map, no preview either" is also a
    // valid state (e.g. workoutGraph itself unavailable).
    showWorkoutSummary?: boolean;
    workoutGraph?: ActivityWorkoutSummaryGraph;
    preview?: string;
    units?: Record<string, string>;
    isSaving: boolean;
    isSaved: boolean;
    // set if the last attempt to save failed: the ride is not stored yet and can be saved again
    saveError?: ActivitySaveError;
    showDeleteConfirm: boolean;
    onSave: () => void;
    onClose: () => void;
    onDelete: () => void;
    onDeleteConfirm: () => void;
    onDeleteCancel: () => void;
    onShareFile: (path: string) => void;
    compact?: boolean;
    videoRemoval?: VideoRemovalNotice;
    onVideoKeepInstead?: () => void;
    // present only when the service decides the donation line may be shown
    donation?: ActivitySummaryDonation;
    onDonateClicked?: (channelId: DonationChannelId) => void;
    onDonateHidden?: () => void;
}