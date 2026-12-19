import React, { useCallback } from 'react';
import { View } from 'react-native';
import { RideType, WorkoutRidePageDisplayProps } from 'incyclist-services';
import { useWorkoutStepAudioSignal } from '../../../hooks';
import { useRideSwipeProtection } from '../hooks/useRideSwipeProtection';
import { colors } from '../../../theme';
import { WorkoutRidePageView } from './View';
import { MainBackground, ErrorBoundary } from '../../../components';
import { useRidePageLifecycle } from '../hooks/useRidePageLifecycle';
import { useRidePageBackgroundPause } from '../hooks/useRidePageBackgroundPause';

interface WorkoutRidePageProps {
    simulate?: boolean;
    onRideTypeChange: (updated: RideType) => void;
    onCancelStart: () => void;
    onClose: () => void;
}

/**
 * Smart page for a workout-only ride (workout-mobile-hld.md §3.2/§5, session 5.6). Owns the
 * workout ride page service's lifecycle and app background/foreground handling — mirrors
 * `VideoRidePage`/`GPXTourPage` exactly, including the single `getRidePageService()` factory
 * (FIXES_BACKLOG #24): `RidePageService` is one ride-type-agnostic class handling Workout/GPX/Video
 * alike, not a per-ride-type subclass, so this page no longer needs a dedicated getter.
 *
 * No `navigate-back` subscription anymore (FIXES_BACKLOG #24, bug 2/2) - the ride-observer
 * 'Finished' path now converges onto `menuProps.finished`, same as every other completion path;
 * the RideMenu already renders the Activity Summary overlay off that, same as Video/GPX.
 */
export const WorkoutRidePage = ({ simulate = false, onRideTypeChange, onCancelStart, onClose }: WorkoutRidePageProps) => {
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
    } = useRidePageLifecycle<WorkoutRidePageDisplayProps>({ simulate, onRideTypeChange });

    const { gesture, feedback, loadIncrement, onUndoStepBurst, onUndoLoadBurst } = useRideSwipeProtection(displayProps, refService);

    // Must run AFTER useRidePageLifecycle: that hook's effect is what calls service.openPage(),
    // which is what creates the page observer this hook subscribes to. React fires effects in
    // hook-call order, so calling this hook any earlier finds getPageObserver() still undefined -
    // and since its subscribe effect only ever runs once, it would never retry (silent, permanent
    // no-op for the rest of this page's life). Confirmed via device logs (2026-08-27): "subscribing
    // { hasObserver: false }" was the only line ever logged from this hook.
    useWorkoutStepAudioSignal();

    useRidePageBackgroundPause(refService);

    const onGestureHintDismissed = useCallback(
        (dismissProps: { dontShowAgain: boolean }) => refService.current?.onGestureHintDismissed(dismissProps),
        [refService]
    );

    const styleEmpty = { flex: 1, backgroundColor: colors.background };
    if (!displayProps) {
        return (
            <View style={styleEmpty}>
                <MainBackground />
            </View>
        );
    }

    return (
        <ErrorBoundary>
            <WorkoutRidePageView
                displayProps={displayProps}
                rideObserver={refRideObserver.current}
                gesture={gesture}
                feedback={feedback}
                onUndoStepBurst={onUndoStepBurst}
                onUndoLoadBurst={onUndoLoadBurst}
                loadIncrementPct={loadIncrement}
                getGraphActuals={getGraphActuals}
                onMenuOpen={onMenuOpen}
                onMenuClose={onMenuClose}
                onCloseRidePage={onClose}
                onRetryStart={onRetryStart}
                onIgnoreStart={onIgnoreStart}
                onRetryStartDevice={onRetryStartDevice}
                onIgnoreStartDevice={onIgnoreStartDevice}
                onCancelStart={onCancelStart}
                onGestureHintDismissed={onGestureHintDismissed}
            />
        </ErrorBoundary>
    );
};
