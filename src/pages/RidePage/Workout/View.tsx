import React, { useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import type { IObserver, WorkoutGraphActuals, WorkoutRidePageDisplayProps } from 'incyclist-services';
import {
    Dynamic,
    MainBackground,
    RideDashboard,
    RideMenu,
    StartRideDisplay,
    RideGestureHintOverlay,
    WorkoutGraph,
    WorkoutStepsList,
    RideSwipeFeedback,
    SwipeLockChip,
} from '../../../components';
import { colors } from '../../../theme';
import { useScreenLayout, RideGestureFeedback } from '../../../hooks';
import { getTvInsets } from '../../../utils/tvInsets';
import { getGestureHintContent } from '../gestureHintContent';
import { getSwipeToast } from '../swipeToast';
import { AutosaveNotice } from '../components/AutosaveNotice';
import { RideMenuButton } from '../components/RideMenuButton';

// WorkoutGraphView's default axisFontSize (10, phone-tuned) reads as illegibly small on a
// tablet's much larger physical screen — confirmed unreadable via real tablet ride testing
// on 2026-07-29 (phone was fine). 1.5x is a reasonable first pass to bring axis tick labels
// back to a comfortable size; it has not been eyeballed on physical tablet hardware and needs
// manual visual confirmation there. Phones are untouched — they never pass axisFontSize, so
// WorkoutGraphView's own default still applies exactly as before.
const TABLET_GRAPH_AXIS_FONT_SIZE = 15;

// Conditional import — same pattern as WorkoutItemView / useRideGestures (session 5.4):
// keeps Storybook (Vite/web) and any environment without the native module from crashing.
// `gesture` (from useRideGestures) is already undefined on web/Storybook, so
// GestureDetector is simply never rendered there even when this fallback resolves to `View`.
let GestureDetector: any = View;
try {
    if (Platform.OS !== 'web') {
        ({ GestureDetector } = require('react-native-gesture-handler'));
    }
} catch {
    GestureDetector = View;
}

export interface WorkoutRidePageViewProps {
    displayProps: WorkoutRidePageDisplayProps;
    rideObserver: IObserver | null;
    /** From useRideGestures() — undefined on web/Storybook, where GestureDetector must not be used. */
    gesture: any;
    feedback: RideGestureFeedback;
    /** Live `preferences.workouts.loadIncrement` setting (%) — shown in the gesture-hint overlay's legend. */
    loadIncrementPct: number;
    /** Pulls a fresh WorkoutGraphActuals snapshot — wired to the ride observer's `data-update`
     * tick via <Dynamic>, so only the graph subtree re-renders at 1 Hz, never the whole page. */
    getGraphActuals: () => WorkoutGraphActuals;
    onMenuOpen: () => void;
    onMenuClose: () => void;
    onCloseRidePage: () => void;
    onRetryStart: () => void;
    onIgnoreStart: () => void;
    onRetryStartDevice?: (udid: string) => void;
    onIgnoreStartDevice?: (udid: string) => void;
    onCancelStart: () => void;
    onGestureHintDismissed: (props: { dontShowAgain: boolean }) => void;
    /** UNDO of the open burst of workout step / load swipes (swipe toast) */
    onUndoStepBurst?: () => void;
    onUndoLoadBurst?: () => void;
}

/**
 * Pure view for the Workout ride screen (workout-mobile-hld.md §3.2/§5, session 5.6). Composes
 * `RideDashboard` (workout shoutout line), `WorkoutStepsList`, `WorkoutGraph` `live` mode, the
 * session-5.4 swipe gesture surface + feedback toast, and the workout-flavored `RideMenu` — the
 * same pieces the session-4.2 `WorkoutRidePrototype` story checked visually, now laid out with
 * this app's absolute-overlay ride-screen convention (`VideoRidePageView`/`GPXTourPageView`)
 * instead of that story's in-flow flex column.
 *
 * No map/video/elevation strip — the graph is the dominant element (HLD §5) and fills the whole
 * area below the dashboard + steps/menu band; the background is solid black, not the usual
 * MainBackground photo (session 4.2 review — see `colors.workoutRideBackground`).
 */
export const WorkoutRidePageView = (props: WorkoutRidePageViewProps) => {
    const {
        displayProps,
        rideObserver,
        gesture,
        feedback,
        loadIncrementPct,
        getGraphActuals,
        onMenuOpen,
        onMenuClose,
        onCloseRidePage,
        onRetryStart,
        onIgnoreStart,
        onRetryStartDevice,
        onIgnoreStartDevice,
        onCancelStart,
        onGestureHintDismissed,
        onUndoStepBurst,
        onUndoLoadBurst,
    } = props;

    const { startOverlayProps, menuProps, graph, steps, dashboard, gestureHint, stepBurst, loadBurst, swipeLock } = displayProps;

    const swipeToast = getSwipeToast({ feedback, stepBurst, loadBurst, menuOpen: !!menuProps, onUndoStepBurst, onUndoLoadBurst });

    const layout = useScreenLayout();
    const isCompact = layout === 'compact';

    // Undefined (not 0/false) on phones — WorkoutGraphView's own default axisFontSize must
    // apply exactly as it does today; only tablets get an explicit override.
    const graphAxisFontSize = DeviceInfo.isTablet() ? TABLET_GRAPH_AXIS_FONT_SIZE : undefined;

    // Shared with GPX/Video (getGestureHintContent()) so the three ride screens' gesture-hint
    // copy can't drift apart for what is, per mode, the exact same swipe behaviour. A Workout ride
    // always has a workout attached, so this always resolves to the "workoutAttached" content.
    const gestureHintContent = useMemo(
        () => getGestureHintContent({ workoutAttached: true, loadIncrementPct, swipesLocked: swipeLock?.locked, remoteControls: gestureHint?.remoteControls }),
        [loadIncrementPct, swipeLock?.locked, gestureHint?.remoteControls]
    );

    // Measured, not analytically budgeted — unlike the 4.2 Storybook prototype (whose fixed-dp
    // frames couldn't rely on onLayout resolving under the Vite renderer), this is the real app,
    // where onLayout is already how VideoRidePageView/GPXTourPageView size their own dashboard band.
    const [dashboardHeight, setDashboardHeight] = useState(0);
    const onDashboardLayout = useCallback((e: any) => {
        setDashboardHeight(e.nativeEvent.layout.height);
    }, []);

    const [midBandHeight, setMidBandHeight] = useState(0);
    const onMidBandLayout = useCallback((e: any) => {
        setMidBandHeight(e.nativeEvent.layout.height);
    }, []);

    const tvInsets = getTvInsets();
    const midBandTopStyle = { top: dashboardHeight, left: tvInsets.left, right: tvInsets.right };
    const graphTopStyle = {
        top: dashboardHeight + midBandHeight,
        left: tvInsets.left,
        right: tvInsets.right,
        bottom: tvInsets.bottom,
    };

    const content = (
        <View style={StyleSheet.absoluteFill}>
            <View style={styles.dashboardContainer} onLayout={onDashboardLayout}>
                <RideDashboard layout="icon-left" workoutShoutout={dashboard} />
            </View>

            {/* Menu button (top-left — the RideMenu panel is left-anchored, review round 4 of the
                4.2 prototype) + upcoming-steps panel (right), banded directly below the dashboard,
                on top of the graph rather than stealing a fixed share of it. */}
            <View style={[styles.middleBand, midBandTopStyle]} onLayout={onMidBandLayout}>
                <View style={isCompact ? styles.menuButtonCompact : styles.menuButtonTablet}>
                    <View style={styles.menuButtonRow}>
                        <RideMenuButton onPress={onMenuOpen} menuOpen={!!menuProps} />
                        {swipeLock?.locked && (
                            <SwipeLockChip compact={isCompact} detail={swipeLock.chipDetail} onPress={onMenuOpen} />
                        )}
                    </View>
                </View>
                <View style={styles.middleSpacer} />
                <WorkoutStepsList
                    steps={steps}
                    compact={isCompact}
                    style={isCompact ? styles.stepsCompact : styles.stepsTablet}
                />
            </View>

            <View style={[styles.graphContainer, graphTopStyle]}>
                <Dynamic
                    observer={rideObserver ?? undefined}
                    event="data-update"
                    prop="actuals"
                    transform={getGraphActuals}
                >
                    <WorkoutGraph
                        mode="live"
                        plan={graph}
                        showAxes={true}
                        showFtpLine={true}
                        axisFontSize={graphAxisFontSize}
                        style={styles.graph}
                    />
                </Dynamic>
            </View>

            <AutosaveNotice displayProps={displayProps} />

            {menuProps && (
                <RideMenu
                    visible={true}
                    finished={menuProps.finished}
                    onClose={onMenuClose}
                    onCloseRidePage={onCloseRidePage}
                    topInset={dashboardHeight}
                />
            )}
        </View>
    );

    return (
        <View style={styles.container}>
            {!startOverlayProps && (
                gesture ? (
                    <GestureDetector gesture={gesture}>
                        {content}
                    </GestureDetector>
                ) : content
            )}

            {/* Outside the GestureDetector: the UNDO button must not compete with the swipe recognizers */}
            {!startOverlayProps && <RideSwipeFeedback visible={swipeToast.visible} message={swipeToast.message} onUndo={swipeToast.onUndo} undoKey={swipeToast.undoKey} />}

            {/* Sequenced strictly after StartRideDisplay clears, never alongside it (session 5.9
                — replaces 5.6's StartRideDisplay-embedded legend). Visibility is entirely owned
                by RidePageService's gestureHint prop; this just renders what it's told. */}
            {!startOverlayProps && gestureHint?.visible && gestureHintContent && (
                <RideGestureHintOverlay
                    message={gestureHintContent.message}
                    legendIntro={gestureHintContent.legendIntro}
                    legend={gestureHintContent.legend}
                    compact={isCompact}
                    onDismiss={onGestureHintDismissed}
                />
            )}

            {startOverlayProps && <MainBackground />}

            {startOverlayProps && (
                <StartRideDisplay
                    {...startOverlayProps}
                    onStart={onIgnoreStart}
                    onRetry={onRetryStart}
                    onRetryDevice={onRetryStartDevice}
                    onIgnoreDevice={onIgnoreStartDevice}
                    onCancel={onCancelStart}
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.workoutRideBackground,
        overflow: 'hidden',
    },
    dashboardContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
    },
    middleBand: {
        position: 'absolute',
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'flex-start',
        zIndex: 10,
    },
    menuButtonRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    middleSpacer: {
        flex: 1,
    },
    menuButtonTablet: {
        marginLeft: 12,
        marginTop: 8,
    },
    menuButtonCompact: {
        marginLeft: 8,
        marginTop: 4,
    },
    stepsTablet: {
        width: 340,
        marginRight: 12,
        marginTop: 8,
    },
    stepsCompact: {
        width: 260,
        marginRight: 8,
        marginTop: 4,
    },
    graphContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
    },
    graph: {
        marginHorizontal: 8,
        marginBottom: 4,
    },
});
