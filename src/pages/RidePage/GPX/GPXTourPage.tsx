import React, { useCallback } from 'react';
import { View } from 'react-native';
import { GPXRidePageDisplayProps, RideType, RideViewNoticeActionId } from 'incyclist-services';
import { colors } from '../../../theme';
import { GPXTourPageView } from './View';
import { MainBackground, ErrorBoundary } from '../../../components';
import { useRidePageLifecycle } from '../hooks/useRidePageLifecycle';
import { useRideSwipeProtection } from '../hooks/useRideSwipeProtection';

interface GPXTourPageProps {
    simulate?: boolean;
    onRideTypeChange: (updated: RideType) => void;
    onCancelStart: () => void;
    onClose: () => void;
}

export const GPXTourPage = ({ simulate = false, onRideTypeChange, onCancelStart, onClose }: GPXTourPageProps) => {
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
        onStartWithMap,
        getGraphActuals,
    } = useRidePageLifecycle<GPXRidePageDisplayProps>({ simulate, onRideTypeChange });

    const { gesture, feedback, loadIncrement, onUndoStepBurst, onUndoLoadBurst } = useRideSwipeProtection(displayProps, refService);

    const onToggleCornerWidget = useCallback(() => refService.current?.onToggleCornerWidget(), [refService]);
    // "Stop Workout, keep riding" — see VideoRidePage.tsx's identical comment for the full rationale.
    const onStopWorkout = useCallback(() => refService.current?.onStopWorkout(), [refService]);
    const onGestureHintDismissed = useCallback(
        (dismissProps: { dontShowAgain: boolean }) => refService.current?.onGestureHintDismissed(dismissProps),
        [refService]
    );
    const onRideViewNoticeAction = useCallback(
        (id: RideViewNoticeActionId) => refService.current?.onRideViewNoticeAction(id),
        [refService]
    );
    const onRideViewNoticeClosed = useCallback(() => refService.current?.onRideViewNoticeClosed(), [refService]);
    const onCloseRideViewRestrictionDialog = useCallback(
        () => refService.current?.onCloseRideViewRestrictionDialog(),
        [refService]
    );
    const onRideViewReminderChanged = useCallback(
        (enabled: boolean) => refService.current?.onRideViewReminderChanged(enabled),
        [refService]
    );
    const onDiscardSimulatedRide = useCallback(() => {
        refService.current?.onDiscardSimulatedRide();
    }, [refService]);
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
        );
    }

    return (
        <ErrorBoundary>
            <GPXTourPageView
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
                onStartWithMap={onStartWithMap}
                onCancelStart={onCancelStart}
                getGraphActuals={getGraphActuals}
                onToggleCornerWidget={onToggleCornerWidget}
                onStopWorkout={onStopWorkout}
                onGestureHintDismissed={onGestureHintDismissed}
                onRideViewNoticeAction={onRideViewNoticeAction}
                onRideViewNoticeClosed={onRideViewNoticeClosed}
                onCloseRideViewRestrictionDialog={onCloseRideViewRestrictionDialog}
                onRideViewReminderChanged={onRideViewReminderChanged}
                onDiscardSimulatedRide={onDiscardSimulatedRide}
                onExpandPrevRides={onExpandPrevRides}
                onCollapsePrevRides={onCollapsePrevRides}
                onSetPrevRidesVisibleRows={onSetPrevRidesVisibleRows}
                onSetPrevRidesMode={onSetPrevRidesMode}
                getPrevRidesRows={getPrevRidesRows}
            />
        </ErrorBoundary>
    );
};