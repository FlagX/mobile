import React, { useCallback } from 'react';
import { View } from 'react-native';
import { VideoRidePageDisplayProps, RideType } from 'incyclist-services';
import { colors } from '../../../theme';
import { VideoRidePageView } from './View';
import { MainBackground, ErrorBoundary } from '../../../components';
import { useRidePageLifecycle } from '../hooks/useRidePageLifecycle';
import { useRidePageBackgroundPause } from '../hooks/useRidePageBackgroundPause';
import { useRideSwipeProtection } from '../hooks/useRideSwipeProtection';

interface VideoRidePageProps {
    simulate?: boolean;
    onRideTypeChange: (updated: RideType) => void;
    onCancelStart: () => void;
    onClose: () => void;
}

export const VideoRidePage = ({ simulate = false, onRideTypeChange, onCancelStart, onClose }: VideoRidePageProps) => {
    const {
        displayProps,
        refService,
        refRideObserver,
        onMenuOpen,
        onMenuClose,
        onRetryStart,
        onIgnoreStart,
        onRetryStartDevice,
        onIgnoreStartDevice,
        getGraphActuals,
    } = useRidePageLifecycle<VideoRidePageDisplayProps>({ simulate, onRideTypeChange });

    const { gesture, feedback, loadIncrement, onUndoStepBurst, onUndoLoadBurst } = useRideSwipeProtection(displayProps, refService);

    useRidePageBackgroundPause(refService);

    const onToggleCornerWidget = useCallback(() => refService.current?.onToggleCornerWidget(), [refService]);
    // "Stop Workout, keep riding" (workout-mobile-hld-phase2.md §6.3/§8.3, session 5.3).
    // RidePageService.onStopWorkout() (incyclist-services #519) — depends on that PR being merged
    // and released; do not build/release this PR before then.
    const onStopWorkout = useCallback(() => refService.current?.onStopWorkout(), [refService]);
    const onGestureHintDismissed = useCallback(
        (dismissProps: { dontShowAgain: boolean }) => refService.current?.onGestureHintDismissed(dismissProps),
        [refService]
    );
    const onExpandPrevRides = useCallback(() => refService.current?.onExpandPrevRides?.(), [refService]);
    const onCollapsePrevRides = useCallback(() => refService.current?.onCollapsePrevRides?.(), [refService]);
    const onSetPrevRidesVisibleRows = useCallback(
        (n: number) => refService.current?.setPrevRidesVisibleRows(n),
        [refService]
    );
    const onSetPrevRidesMode = useCallback(
        (mode: 'condensed' | 'list') => refService.current?.setPrevRidesMode(mode),
        [refService]
    );
    const getPrevRidesRows = useCallback(() => refService.current?.getPrevRidesRows() ?? [], [refService]);

    const styleEmpty = { flex: 1, backgroundColor: colors.background };
    if (!displayProps) {
        return (
            <View style={styleEmpty}>
                <MainBackground />
            </View>
        )
    }

    return (
        <ErrorBoundary>
            <VideoRidePageView
                displayProps={displayProps}
                rideObserver={refRideObserver.current}
                gesture={gesture}
                feedback={feedback}
                onUndoStepBurst={onUndoStepBurst}
                onUndoLoadBurst={onUndoLoadBurst}
                loadIncrementPct={loadIncrement}
                onMenuOpen={onMenuOpen}
                onMenuClose={onMenuClose}
                onCloseRidePage={onClose}
                onRetryStart={onRetryStart}
                onIgnoreStart={onIgnoreStart}
                onRetryStartDevice={onRetryStartDevice}
                onIgnoreStartDevice={onIgnoreStartDevice}
                onCancelStart={onCancelStart}
                getGraphActuals={getGraphActuals}
                onToggleCornerWidget={onToggleCornerWidget}
                onStopWorkout={onStopWorkout}
                onGestureHintDismissed={onGestureHintDismissed}
                onExpandPrevRides={onExpandPrevRides}
                onCollapsePrevRides={onCollapsePrevRides}
                onSetPrevRidesVisibleRows={onSetPrevRidesVisibleRows}
                onSetPrevRidesMode={onSetPrevRidesMode}
                getPrevRidesRows={getPrevRidesRows}
            />
        </ErrorBoundary>
    );
};