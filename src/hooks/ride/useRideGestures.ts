import { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { getRidePageService, useUserSettings, type PowerAdjustmentResult } from 'incyclist-services';
import { useLogging } from '../logging';
import { vibrateSafely } from './haptics';

// Conditional import to prevent Storybook/web from crashing (same pattern as RouteItemView/WorkoutItemView)
let Gesture: any;
try {
    if (Platform.OS !== 'web') {
        ({ Gesture } = require('react-native-gesture-handler'));
    }
} catch {
    Gesture = undefined;
}

// Key a future settings screen should write to - not yet exposed in any UI.
export const WORKOUT_LOAD_INCREMENT_SETTING_KEY = 'preferences.workouts.loadIncrement';
export const DEFAULT_WORKOUT_LOAD_INCREMENT = 1;

// Left/right's "big adjustment" on a plain (no-workout) ride - matches web-ui's inc5/dec5 button
// magnitude exactly (component.jsx: onClick={()=>onInc(5)}), a flat constant independent of the
// user's own (small, up/down) loadIncrement setting. Any magnitude !== 1 already resolves to the
// "large" step in RidePageService.adjustLoad() (ERG: nominal 50W) and WorkoutRideService.gearChange()
// (gear: the raw magnitude itself, so 5 -> +-5 gears) - no services-layer change needed for this.
export const LARGE_LOAD_INCREMENT = 5;

// Tunable starting values (INC-134) - adjust from the `gesture ignored` logs, which carry the
// measured distance/velocity of every rejected gesture.
//
// A swipe is deliberate when it is long enough on its own, or long enough and fast. A short fast
// flick (a towel wipe) no longer counts.
export const SWIPE_MIN_DISTANCE_DP = 100;
export const SWIPE_VELOCITY_THRESHOLD = 300;
export const SWIPE_LONG_DISTANCE_DP = 160;
// the dominant axis must be at least this many times the other one, diagonal smears are ignored
export const SWIPE_AXIS_RATIO = 2;
// pans that start this close to a screen edge belong to the system (bar reveal, back gesture)
export const EDGE_DEAD_ZONE_DP = 32;

const FEEDBACK_DURATION_MS = 1200;
const LOCKED_FEEDBACK_DURATION_MS = 1500;
const LOCKED_FEEDBACK_MESSAGE = 'Swipes locked - hold two fingers to unlock';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';
export type SwipeRejectReason = 'too-short' | 'diagonal';

export interface SwipeClassification {
    direction: SwipeDirection | null;
    /** set when direction is null */
    reason?: SwipeRejectReason;
    /** distance (dp) along the dominant axis */
    distance: number;
    /** velocity (px/s) along the dominant axis */
    velocity: number;
}

const isDeliberate = (distance: number, velocity: number): boolean =>
    distance >= SWIPE_LONG_DISTANCE_DP || (distance >= SWIPE_MIN_DISTANCE_DP && velocity >= SWIPE_VELOCITY_THRESHOLD);

export const classifySwipe = (
    translationX: number,
    translationY: number,
    velocityX: number,
    velocityY: number
): SwipeClassification => {
    const absX = Math.abs(translationX);
    const absY = Math.abs(translationY);
    const isHorizontal = absX > absY;

    const distance = isHorizontal ? absX : absY;
    const velocity = isHorizontal ? Math.abs(velocityX) : Math.abs(velocityY);
    const other = isHorizontal ? absY : absX;

    if (!isDeliberate(distance, velocity)) {
        return { direction: null, reason: 'too-short', distance, velocity };
    }
    if (distance < other * SWIPE_AXIS_RATIO) {
        return { direction: null, reason: 'diagonal', distance, velocity };
    }

    if (isHorizontal) {
        return { direction: translationX > 0 ? 'right' : 'left', distance, velocity };
    }
    return { direction: translationY > 0 ? 'down' : 'up', distance, velocity };
};

export interface PanStart { x: number; y: number }
export interface WindowSize { width: number; height: number }

export const isInEdgeZone = (start: PanStart | null | undefined, size: WindowSize): boolean => {
    if (!start) {
        return false;
    }
    return start.x < EDGE_DEAD_ZONE_DP
        || start.y < EDGE_DEAD_ZONE_DP
        || start.x > size.width - EDGE_DEAD_ZONE_DP
        || start.y > size.height - EDGE_DEAD_ZONE_DP;
};

// Appends the adjusted quantity to the swipe feedback. adjustLoad() reports two distinct cases
// (WorkoutRideService.powerUp()/powerDown()): a step that allows a power range (e.g. 120-170W)
// has its targetPower nudged directly - "+5% (155W)"; otherwise the Workout FTP itself was scaled -
// "+5% (FTP: 220W)", labelled so it isn't mistaken for the current step's target. Omitted entirely
// when unavailable (e.g. no FTP configured and the current step isn't a power range).
export const formatPowerAdjustment = (result: PowerAdjustmentResult | undefined): string => {
    if (!result || Number.isNaN(result.value)) {
        return '';
    }
    const watts = Math.round(result.value);
    return result.type === 'ftp' ? ` (FTP: ${watts}W)` : ` (${watts}W)`;
};

// The nominal Watt step a plain (no-workout) ERG-mode swipe actually applies
// (RidePageService.adjustLoad() -> RideDisplayService.adjustDevicePower()) - mirrors
// WorkoutRideService.getPowerRangeDeltaVal()'s convention, kept in sync manually since it isn't
// exported. Also used by gestureHintContent.ts (src/pages/RidePage/) for the hint overlay's legend.
const nominalErgWatts = (increment: number) => (increment === 1 ? 5 : 50);

// FIXES_BACKLOG #37: in SIM/Resistance mode with virtual shifting enabled, adjustLoad() performs a
// gear shift instead of a power/FTP nudge (WorkoutRideService.powerUp()/powerDown(), gear mode) -
// the swipe feedback must say so, not claim a "%" power adjustment that didn't happen. `increment`
// is always the raw magnitude actually applied (== the gearDelta WorkoutRideService.gearChange()
// was called with), so it doubles as the gear-step count here.
//
// A plain (no-workout) ERG-mode adjustment also reports `{type:'targetPower'}` - same as a
// workout's in-range nudge - but with `value: NaN` (RideDisplayService.adjustDevicePower() can't
// know the resulting absolute Watts, only the delta it sent). That NaN is the signal to label it
// with the nominal Watt step actually applied instead of `increment` as "%", which is meaningless
// outside a workout (there is no FTP/range for it to be a percentage of).
export const formatSwipeFeedback = (sign: '+' | '-', increment: number, result: PowerAdjustmentResult | undefined): string => {
    if (result?.type === 'gear') {
        return `${sign}${increment} gear`;
    }
    if (result?.type === 'targetPower' && Number.isNaN(result.value)) {
        return `${sign}${nominalErgWatts(increment)}W`;
    }
    return `${sign}${increment}%${formatPowerAdjustment(result)}`;
};

export interface RideGestureFeedback {
    visible: boolean;
    message: string;
}

export interface UseRideGesturesOptions {
    /** Swipe lock state, owned by the page service (display prop `swipeLock.locked`). While true,
     * one-finger swipes only show a hint. Read live on every swipe. */
    swipesLocked?: boolean;
}

export interface UseRideGesturesResult {
    /** Pass to <GestureDetector gesture={gesture}>; undefined on web/Storybook, where GestureDetector must not be rendered. */
    gesture: any;
    feedback: RideGestureFeedback;
    /** Shows a toast on the same feedback surface (e.g. for the lock gesture). */
    showFeedback: (message: string, durationMs?: number) => void;
    /** Current `preferences.workouts.loadIncrement` setting (%) — read live, never hardcoded.
     * Exposed so callers (e.g. the StartRideDisplay gesture legend) can show the real value
     * without duplicating the useUserSettings() lookup this hook already does for swipe-up/down. */
    loadIncrement: number;
    /** Does what a swipe in that direction does - for the direction keys of a TV remote
     * (useRemoteKeys). A key press is deliberate, so the swipe lock doesn't apply. */
    onRemoteDirection: (direction: SwipeDirection) => void;
}

interface SwipeMetrics { distance: number; velocity: number }

interface PanEndEvent { translationX: number; translationY: number; velocityX: number; velocityY: number }
interface PanBeginEvent { absoluteX: number; absoluteY: number }

// Single factory (FIXES_BACKLOG #24) - getRidePageService() is a single ride-type-agnostic
// RidePageService for Workout/GPX/Video rides alike (no per-ride-type subclass), so this hook
// works unchanged wherever it's wired: the dedicated Workout ride, or a plain/combo GPX or Video
// ride - adjustLoad()/onStepBack()/onStepForward() already branch internally on workout/cycling-mode
// state (see RidePageService.adjustLoad(), §4.4.5) rather than relying on which screen called them.
export const useRideGestures = (options: UseRideGesturesOptions = {}): UseRideGesturesResult => {
    const { swipesLocked = false } = options;
    const { logEvent, logError } = useLogging('RideGestures');
    const userSettings = useUserSettings();
    const service = getRidePageService();
    const windowSize = useWindowDimensions();

    const [feedback, setFeedback] = useState<RideGestureFeedback>({ visible: false, message: '' });
    const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const refPanStart = useRef<PanStart | null>(null);

    const showFeedback = useCallback((message: string, durationMs: number = FEEDBACK_DURATION_MS) => {
        if (feedbackTimeoutRef.current) {
            clearTimeout(feedbackTimeoutRef.current);
        }
        setFeedback({ visible: true, message });
        feedbackTimeoutRef.current = setTimeout(() => {
            setFeedback({ visible: false, message: '' });
            feedbackTimeoutRef.current = null;
        }, durationMs);
    }, []);

    const getLoadIncrement = useCallback((): number => {
        return Number(userSettings.getValue(WORKOUT_LOAD_INCREMENT_SETTING_KEY, DEFAULT_WORKOUT_LOAD_INCREMENT));
    }, [userSettings]);

    const vibrateIfPossible = useCallback(() => {
        vibrateSafely(err => logError(err, 'handleSwipe - vibrate'));
    }, [logError]);

    // Every ignored gesture is logged with what was measured, so the thresholds can be tuned
    // from the logs. `reason` is always a string.
    const logIgnored = useCallback((gesture: string, reason: string, metrics: SwipeMetrics) => {
        logEvent({
            message: 'gesture ignored', gesture, reason,
            distance: Math.round(metrics.distance), velocity: Math.round(metrics.velocity), eventSource: 'user'
        });
    }, [logEvent]);

    // Workout attached: left/right steps back/forward through it, unchanged since this hook was
    // Workout-only.
    const performStepSwipe = useCallback((direction: 'left' | 'right') => {
        if (direction === 'left') {
            logEvent({ message: 'gesture triggered', gesture: 'swipe-left', action: 'step-back', eventSource: 'user' });
            service.onStepBack();
            showFeedback('◀ Step Back');
        }
        else {
            logEvent({ message: 'gesture triggered', gesture: 'swipe-right', action: 'step-forward', eventSource: 'user' });
            service.onStepForward();
            showFeedback('Step Forward ▶');
        }
    }, [logEvent, service, showFeedback]);

    // No workout attached: left/right is the "big" load adjustment instead - up/down stays the
    // fine one (the user's own loadIncrement setting), left/right is always the flat
    // LARGE_LOAD_INCREMENT (matches web-ui's inc5/dec5 buttons), giving a bigger-jump option
    // without adding a whole separate large-swipe gesture.
    const performBigLoadSwipe = useCallback((direction: 'left' | 'right') => {
        const increase = direction === 'right';
        const sign = increase ? '+' : '-';
        logEvent({
            message: 'gesture triggered', gesture: `swipe-${direction}`,
            action: increase ? 'increase-load-large' : 'decrease-load-large',
            increment: LARGE_LOAD_INCREMENT, eventSource: 'user'
        });
        const result = service.adjustLoad(increase ? LARGE_LOAD_INCREMENT : -LARGE_LOAD_INCREMENT);
        showFeedback(formatSwipeFeedback(sign, LARGE_LOAD_INCREMENT, result));
    }, [logEvent, service, showFeedback]);

    const performLoadSwipe = useCallback((direction: 'up' | 'down') => {
        const increase = direction === 'up';
        const sign = increase ? '+' : '-';
        const increment = getLoadIncrement();
        logEvent({ message: 'gesture triggered', gesture: `swipe-${direction}`, action: increase ? 'increase-load' : 'decrease-load', increment, eventSource: 'user' });
        const result = service.adjustLoad(increase ? increment : -increment);
        showFeedback(formatSwipeFeedback(sign, increment, result));
    }, [logEvent, service, getLoadIncrement, showFeedback]);

    // Returns the reason the swipe has no effect in the current ride state, undefined if it has one.
    const getBlockReason = useCallback((direction: SwipeDirection): string | undefined => {
        // The Ride Menu overlay sits on top of this gesture surface but doesn't block it -
        // scrolling the menu's own ScrollView can still register as a swipe underneath,
        // unintentionally shifting gear/load while the rider is just trying to scroll the menu.
        // menuProps is only non-null while the menu is open (RidePageService.onMenuOpen()/
        // onMenuClose()), read directly off the service rather than threaded in as a prop so this
        // stays self-contained and always current.
        if (service.getPageDisplayProps()?.menuProps) {
            return 'menu open';
        }

        // FIXES_BACKLOG #37: in SIM/Resistance mode with virtual shifting disabled there is no
        // gear concept and no power target to nudge, so a load-adjust swipe would be a silent
        // no-op. Disable the gesture outright in that case (rather than a "no effect" toast, which
        // has no existing precedent here). Re-check fresh on every swipe, since the rider can
        // toggle ERG/SIM mid-ride.
        const isVertical = direction === 'up' || direction === 'down';
        if (isVertical && service.getLoadButtonMode() === 'hidden') {
            return 'loadButtonMode=hidden';
        }

        // Without a workout attached, left/right instead performs a "big" load adjustment - same as
        // up/down, that has nothing to do in loadButtonMode==='hidden'.
        if (!isVertical && !service.isWorkoutAttached() && service.getLoadButtonMode() === 'hidden') {
            return 'no workout attached, loadButtonMode=hidden';
        }
        return undefined;
    }, [service]);

    const handleSwipe = useCallback((direction: SwipeDirection, metrics: SwipeMetrics) => {
        const blockReason = getBlockReason(direction);
        if (blockReason) {
            logIgnored(`swipe-${direction}`, blockReason, metrics);
            return;
        }

        vibrateIfPossible();

        switch (direction) {
            case 'left':
            case 'right':
                if (service.isWorkoutAttached()) {
                    performStepSwipe(direction);
                }
                else {
                    performBigLoadSwipe(direction);
                }
                break;
            case 'up':
            case 'down':
                performLoadSwipe(direction);
                break;
        }
    }, [service, getBlockReason, logIgnored, vibrateIfPossible, performStepSwipe, performBigLoadSwipe, performLoadSwipe]);

    const handlePanBegin = useCallback((e: PanBeginEvent) => {
        refPanStart.current = { x: e.absoluteX, y: e.absoluteY };
    }, []);

    const handlePanEnd = useCallback((e: PanEndEvent) => {
        const result = classifySwipe(e.translationX, e.translationY, e.velocityX, e.velocityY);
        const metrics = { distance: result.distance, velocity: result.velocity };

        if (isInEdgeZone(refPanStart.current, windowSize)) {
            logIgnored('swipe', 'edge', metrics);
            return;
        }
        if (!result.direction) {
            logIgnored('swipe', result.reason ?? 'too-short', metrics);
            return;
        }
        if (swipesLocked) {
            logIgnored(`swipe-${result.direction}`, 'locked', metrics);
            showFeedback(LOCKED_FEEDBACK_MESSAGE, LOCKED_FEEDBACK_DURATION_MS);
            return;
        }
        handleSwipe(result.direction, metrics);
    }, [windowSize, swipesLocked, logIgnored, showFeedback, handleSwipe]);

    const gesture = useMemo(() => {
        if (!Gesture) {
            return undefined;
        }

        // single pointer only: a second finger fails the pan (two fingers are reserved for the lock gesture)
        return Gesture.Pan()
            .minDistance(10)
            .maxPointers(1)
            .onBegin(handlePanBegin)
            .onEnd(handlePanEnd);
    }, [handlePanBegin, handlePanEnd]);

    const onRemoteDirection = useCallback((direction: SwipeDirection) => {
        logEvent({ message: 'remote key pressed', key: direction, eventSource: 'user' });
        handleSwipe(direction, { distance: 0, velocity: 0 });
    }, [logEvent, handleSwipe]);

    return { gesture, feedback, showFeedback, loadIncrement: getLoadIncrement(), onRemoteDirection };
};
