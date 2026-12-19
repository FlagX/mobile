import { renderHook, act } from '@testing-library/react-native';
import { Platform, Vibration } from 'react-native';
import {
    useRideGestures,
    classifySwipe,
    isInEdgeZone,
    formatPowerAdjustment,
    formatSwipeFeedback,
    DEFAULT_WORKOUT_LOAD_INCREMENT,
    WORKOUT_LOAD_INCREMENT_SETTING_KEY,
    LARGE_LOAD_INCREMENT,
} from './useRideGestures';

const mockOnStepBack = jest.fn();
const mockOnStepForward = jest.fn();
const mockAdjustLoad = jest.fn();
const mockGetLoadButtonMode = jest.fn(() => 'power');
// Defaults true - this hook was originally only wired to the Workout ride screen (always
// workout-attached); tests below that exercise a plain GPX/Video ride override it to false.
const mockIsWorkoutAttached = jest.fn(() => true);
// Defaults to "menu closed" (menuProps null) - the Ride Menu open/closed tests below override
// this to a non-null object.
const mockGetPageDisplayProps = jest.fn(() => ({ menuProps: null as any }));
const mockGetValue = jest.fn((_key: string, def: any) => def);
const mockGetVersion = jest.fn(() => '1.0.19');

jest.mock('react-native-device-info', () => ({
    getVersion: () => mockGetVersion(),
}));

// Single factory (FIXES_BACKLOG #24) - useRideGestures now calls getRidePageService(),
// same as every other ride page consumer; it always resolves to the workout-shaped service here.
jest.mock('incyclist-services', () => ({
    getRidePageService: () => ({
        onStepBack: mockOnStepBack,
        onStepForward: mockOnStepForward,
        adjustLoad: mockAdjustLoad,
        getLoadButtonMode: mockGetLoadButtonMode,
        isWorkoutAttached: mockIsWorkoutAttached,
        getPageDisplayProps: mockGetPageDisplayProps,
    }),
    useUserSettings: () => ({ getValue: mockGetValue }),
}));

const mockLogEvent = jest.fn();
jest.mock('../logging', () => ({
    useLogging: () => ({ logEvent: mockLogEvent, logError: jest.fn() }),
}));

let capturedOnEnd: ((e: { translationX: number; translationY: number; velocityX: number; velocityY: number }) => void) | undefined;
let capturedOnBegin: ((e: { absoluteX: number; absoluteY: number }) => void) | undefined;
const mockPanBuilder: any = {
    minDistance: jest.fn(() => mockPanBuilder),
    maxPointers: jest.fn(() => mockPanBuilder),
    onBegin: jest.fn((cb: any) => {
        capturedOnBegin = cb;
        return mockPanBuilder;
    }),
    onEnd: jest.fn((cb: any) => {
        capturedOnEnd = cb;
        return mockPanBuilder;
    }),
};
jest.mock('react-native-gesture-handler', () => ({
    Gesture: { Pan: jest.fn(() => mockPanBuilder) },
}));

describe('formatPowerAdjustment', () => {
    it('labels an FTP adjustment with "FTP:"', () => {
        expect(formatPowerAdjustment({ type: 'ftp', value: 220 })).toBe(' (FTP: 220W)');
    });

    it('shows a target-power adjustment as a bare watt value, no label', () => {
        expect(formatPowerAdjustment({ type: 'targetPower', value: 155 })).toBe(' (155W)');
    });

    it('rounds a fractional watt value to the nearest whole number', () => {
        expect(formatPowerAdjustment({ type: 'ftp', value: 254.6 })).toBe(' (FTP: 255W)');
    });

    it('returns an empty string when the result is undefined', () => {
        expect(formatPowerAdjustment(undefined)).toBe('');
    });

    it('returns an empty string when the value is NaN', () => {
        expect(formatPowerAdjustment({ type: 'ftp', value: NaN })).toBe('');
    });
});

// FIXES_BACKLOG #37: in SIM/Resistance mode with virtual shifting enabled, adjustLoad() performs a
// gear shift instead of a power/FTP nudge - the swipe feedback must say so.
describe('formatSwipeFeedback', () => {
    it('shows a gear-shift result as "+N gear", not a "%" power adjustment', () => {
        expect(formatSwipeFeedback('+', 1, { type: 'gear', value: 1 })).toBe('+1 gear');
    });

    it('shows a gear-shift-down result as "-N gear"', () => {
        expect(formatSwipeFeedback('-', 5, { type: 'gear', value: -5 })).toBe('-5 gear');
    });

    it('falls back to the existing "%"-based message for power-mode results', () => {
        expect(formatSwipeFeedback('+', 5, { type: 'ftp', value: 220 })).toBe('+5% (FTP: 220W)');
    });

    it('falls back to the existing "%"-based message when there is no result at all', () => {
        expect(formatSwipeFeedback('+', 5, undefined)).toBe('+5%');
    });

    // Regression: a plain (no-workout) ERG-mode ride's swipe reports {type:'targetPower', value:NaN}
    // (RideDisplayService.adjustDevicePower() can't know the resulting absolute Watts, only the
    // delta it sent) - the toast previously fell through to the "%" branch and showed e.g. "+1%"
    // even though the actual change was "+5W", since there is no FTP/range for "%" to mean anything.
    it('shows the nominal 5W step for a plain ERG-mode adjustment (magnitude 1), not "+1%"', () => {
        expect(formatSwipeFeedback('+', 1, { type: 'targetPower', value: NaN })).toBe('+5W');
    });

    it('shows the nominal 50W step for a plain ERG-mode adjustment at any other magnitude', () => {
        expect(formatSwipeFeedback('-', 5, { type: 'targetPower', value: NaN })).toBe('-50W');
    });

    it('still uses the "%"-based message for a workout in-range nudge (targetPower with a real value)', () => {
        expect(formatSwipeFeedback('+', 1, { type: 'targetPower', value: 155 })).toBe('+1% (155W)');
    });
});

describe('classifySwipe', () => {
    it('rejects movement below the distance threshold as too-short', () => {
        expect(classifySwipe(10, 5, 50, 50)).toMatchObject({ direction: null, reason: 'too-short' });
    });

    it('rejects a short fast flick (distance < 100) as too-short', () => {
        expect(classifySwipe(60, 0, 2000, 0)).toMatchObject({ direction: null, reason: 'too-short' });
    });

    it('rejects a medium-distance slow swipe (100 dp, < 300 px/s) as too-short', () => {
        expect(classifySwipe(120, 0, 100, 0)).toMatchObject({ direction: null, reason: 'too-short' });
    });

    it('accepts 100 dp together with 300 px/s', () => {
        expect(classifySwipe(100, 0, 300, 0)).toMatchObject({ direction: 'right' });
    });

    it('accepts a long (>= 160 dp) swipe at any velocity', () => {
        expect(classifySwipe(-160, 5, 0, 0)).toMatchObject({ direction: 'left' });
    });

    it('detects up and down', () => {
        expect(classifySwipe(0, -170, 0, 0)).toMatchObject({ direction: 'up' });
        expect(classifySwipe(0, 170, 0, 0)).toMatchObject({ direction: 'down' });
    });

    it('rejects a diagonal swipe (dominant axis < 2x the other)', () => {
        expect(classifySwipe(200, 120, 500, 500)).toMatchObject({ direction: null, reason: 'diagonal' });
    });

    it('reports the measured distance and velocity of the dominant axis', () => {
        expect(classifySwipe(30, -170, 10, -400)).toMatchObject({ distance: 170, velocity: 400 });
    });
});

describe('isInEdgeZone', () => {
    const size = { width: 800, height: 400 };

    it('is false without a recorded start', () => {
        expect(isInEdgeZone(null, size)).toBe(false);
    });

    it.each([
        [{ x: 10, y: 200 }],
        [{ x: 790, y: 200 }],
        [{ x: 400, y: 5 }],
        [{ x: 400, y: 395 }],
    ])('is true within the dead zone of an edge: %j', (start) => {
        expect(isInEdgeZone(start, size)).toBe(true);
    });

    it('is false in the middle of the screen', () => {
        expect(isInEdgeZone({ x: 400, y: 200 }, size)).toBe(false);
    });
});

describe('useRideGestures', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetValue.mockImplementation((_key: string, def: any) => def);
        mockAdjustLoad.mockReturnValue(undefined);
        mockGetLoadButtonMode.mockReturnValue('power');
        mockIsWorkoutAttached.mockReturnValue(true);
        mockGetPageDisplayProps.mockReturnValue({ menuProps: null });
        mockGetVersion.mockReturnValue('1.0.19');
        Platform.OS = 'ios';
        jest.useFakeTimers();
        capturedOnEnd = undefined;
        capturedOnBegin = undefined;
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('wires a Pan gesture with onEnd registered', () => {
        const { result } = renderHook(() => useRideGestures());
        expect(result.current.gesture).toBe(mockPanBuilder);
        expect(capturedOnEnd).toBeInstanceOf(Function);
    });

    // The Ride Menu overlay doesn't block the underlying gesture surface - scrolling the menu's
    // own ScrollView can still register as a swipe underneath it, unintentionally shifting
    // gear/load while the rider is just trying to scroll the menu.
    describe('Ride Menu open (menuProps non-null)', () => {
        beforeEach(() => {
            mockGetPageDisplayProps.mockReturnValue({ menuProps: { showResume: false } });
        });

        it('ignores a left/right swipe (step or big-load) while the menu is open', () => {
            const { result } = renderHook(() => useRideGestures());
            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepBack).not.toHaveBeenCalled();
            expect(result.current.feedback).toEqual({ visible: false, message: '' });
        });

        it('ignores an up/down swipe (load adjust) while the menu is open', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
            });
            expect(mockAdjustLoad).not.toHaveBeenCalled();
        });

        it('resumes handling swipes once the menu closes (re-checked fresh on every swipe)', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepBack).not.toHaveBeenCalled();

            mockGetPageDisplayProps.mockReturnValue({ menuProps: null });
            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepBack).toHaveBeenCalledTimes(1);
        });
    });

    it('exposes the live loadIncrement setting, never a hardcoded value', () => {
        mockGetValue.mockImplementation(() => 7);
        const { result } = renderHook(() => useRideGestures());
        expect(result.current.loadIncrement).toBe(7);
        expect(mockGetValue).toHaveBeenCalledWith(WORKOUT_LOAD_INCREMENT_SETTING_KEY, DEFAULT_WORKOUT_LOAD_INCREMENT);
    });

    it('falls back to the default loadIncrement when no setting is stored', () => {
        const { result } = renderHook(() => useRideGestures());
        expect(result.current.loadIncrement).toBe(DEFAULT_WORKOUT_LOAD_INCREMENT);
    });

    it('steps back on a left swipe, vibrates, and shows feedback', () => {
        const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
        const { result } = renderHook(() => useRideGestures());

        act(() => {
            capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
        });

        expect(mockOnStepBack).toHaveBeenCalledTimes(1);
        expect(vibrateSpy).toHaveBeenCalled();
        expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });
    });

    // regression: real devices can throw SecurityException/other native errors out of
    // Vibration.vibrate() (e.g. a missing VIBRATE permission) - that must never take the
    // in-progress ride's gesture handling down with it.
    it('still performs the action and shows feedback when Vibration.vibrate() throws', () => {
        jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {
            throw new Error('vibrate: Neither user 10465 nor current process has android.permission.VIBRATE.');
        });
        const { result } = renderHook(() => useRideGestures());

        expect(() => {
            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
        }).not.toThrow();

        expect(mockOnStepBack).toHaveBeenCalledTimes(1);
        expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });
    });

    // regression: older Android installs on this hot-updated bundle predate the VIBRATE manifest
    // permission (added in 1.0.19) - calling Vibration.vibrate() there crashes the app, so it must
    // be skipped based on the real installed native version, not the JS-bundled app.json version.
    it('skips vibration on Android when the installed native version predates the VIBRATE permission', () => {
        Platform.OS = 'android';
        mockGetVersion.mockReturnValue('1.0.18');
        const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
        const { result } = renderHook(() => useRideGestures());

        act(() => {
            capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
        });

        expect(vibrateSpy).not.toHaveBeenCalled();
        expect(mockOnStepBack).toHaveBeenCalledTimes(1);
        expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });
    });

    it('still vibrates on Android once the installed native version has the VIBRATE permission', () => {
        Platform.OS = 'android';
        mockGetVersion.mockReturnValue('1.0.19');
        const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
        const { result } = renderHook(() => useRideGestures());

        act(() => {
            capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
        });

        expect(vibrateSpy).toHaveBeenCalled();
        expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });
    });

    it('always vibrates on iOS regardless of version, since only Android requires the manifest permission', () => {
        Platform.OS = 'ios';
        const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
        renderHook(() => useRideGestures());

        act(() => {
            capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
        });

        expect(vibrateSpy).toHaveBeenCalled();
    });

    it('steps forward on a right swipe', () => {
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 170, translationY: 0, velocityX: 0, velocityY: 0 });
        });
        expect(mockOnStepForward).toHaveBeenCalledTimes(1);
        expect(result.current.feedback.message).toBe('Step Forward ▶');
    });

    it('increases load by the configured increment on an upward swipe and shows the adjusted Workout FTP, labelled', () => {
        mockGetValue.mockImplementation(() => 5);
        mockAdjustLoad.mockReturnValue({ type: 'ftp', value: 220 });
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
        });
        expect(mockGetValue).toHaveBeenCalledWith(WORKOUT_LOAD_INCREMENT_SETTING_KEY, DEFAULT_WORKOUT_LOAD_INCREMENT);
        expect(mockAdjustLoad).toHaveBeenCalledWith(5);
        expect(result.current.feedback.message).toBe('+5% (FTP: 220W)');
    });

    it('decreases load by the configured increment on a downward swipe and shows the adjusted Workout FTP, labelled', () => {
        mockGetValue.mockImplementation(() => 1);
        mockAdjustLoad.mockReturnValue({ type: 'ftp', value: 91 });
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 0, translationY: 170, velocityX: 0, velocityY: 0 });
        });
        expect(mockAdjustLoad).toHaveBeenCalledWith(-1);
        expect(result.current.feedback.message).toBe('-1% (FTP: 91W)');
    });

    // Regression: a step that allows a power range (e.g. 120-170W) nudges targetPower directly,
    // without touching FTP - feedback must show the plain Watts value, with no "FTP:" label, since
    // it isn't the workout's FTP that moved.
    it('shows a range-step target power adjustment as a bare watt value, no FTP label', () => {
        mockGetValue.mockImplementation(() => 1);
        mockAdjustLoad.mockReturnValue({ type: 'targetPower', value: 155 });
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
        });
        expect(result.current.feedback.message).toBe('+1% (155W)');
    });

    // The hook must show whatever adjustLoad() returns verbatim - it must not re-derive Watts itself.
    it('shows a fractional adjusted value rounded to a whole number', () => {
        mockGetValue.mockImplementation(() => 1);
        mockAdjustLoad.mockReturnValue({ type: 'ftp', value: 154.6 });
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
        });
        expect(result.current.feedback.message).toBe('+1% (FTP: 155W)');
    });

    it('falls back to a bare percentage when adjustLoad cannot report an adjustment (e.g. no FTP configured)', () => {
        mockGetValue.mockImplementation(() => 5);
        mockAdjustLoad.mockReturnValue(undefined);
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
        });
        expect(result.current.feedback.message).toBe('+5%');
    });

    it('does not call any service method or show feedback below both thresholds', () => {
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: 5, translationY: 5, velocityX: 10, velocityY: 10 });
        });
        expect(mockOnStepBack).not.toHaveBeenCalled();
        expect(mockOnStepForward).not.toHaveBeenCalled();
        expect(mockAdjustLoad).not.toHaveBeenCalled();
        expect(result.current.feedback.visible).toBe(false);
    });

    it('auto-dismisses the feedback flash after its duration', () => {
        const { result } = renderHook(() => useRideGestures());
        act(() => {
            capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
        });
        expect(result.current.feedback.visible).toBe(true);

        act(() => {
            jest.advanceTimersByTime(1200);
        });
        expect(result.current.feedback).toEqual({ visible: false, message: '' });
    });

    // FIXES_BACKLOG #37: SIM/Resistance mode with virtual shifting enabled - swipe up/down performs
    // a gear shift (WorkoutRideService.gearChange(), reached via adjustLoad()) instead of a
    // power/FTP nudge, and the feedback must say "gear", not "%".
    describe('loadButtonMode="gear" (SIM/Resistance, virtual shifting enabled)', () => {
        beforeEach(() => {
            mockGetLoadButtonMode.mockReturnValue('gear');
        });

        it('still calls adjustLoad on an upward swipe (routing to gear shift happens in the service layer)', () => {
            mockGetValue.mockImplementation(() => 1);
            mockAdjustLoad.mockReturnValue({ type: 'gear', value: 1 });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).toHaveBeenCalledWith(1);
            expect(result.current.feedback.message).toBe('+1 gear');
        });

        it('shows "-N gear" feedback on a downward swipe', () => {
            mockGetValue.mockImplementation(() => 5);
            mockAdjustLoad.mockReturnValue({ type: 'gear', value: -5 });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: 170, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).toHaveBeenCalledWith(-5);
            expect(result.current.feedback.message).toBe('-5 gear');
        });

        it('still vibrates and steps back/forward normally - only the load-adjust feedback text changes', () => {
            const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });

            expect(vibrateSpy).toHaveBeenCalled();
            expect(mockOnStepBack).toHaveBeenCalledTimes(1);
            expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });
        });
    });

    // FIXES_BACKLOG #37: SIM/Resistance mode with virtual shifting disabled - there is no gear
    // concept and no power target to nudge, so the load-adjust gesture is disabled outright (no
    // service call, no vibration, no feedback) rather than showing a misleading "no effect" toast.
    describe('loadButtonMode="hidden" (SIM/Resistance, virtual shifting disabled)', () => {
        beforeEach(() => {
            mockGetLoadButtonMode.mockReturnValue('hidden');
        });

        it('ignores an upward swipe entirely: no adjustLoad call, no vibration, no feedback', () => {
            const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).not.toHaveBeenCalled();
            expect(vibrateSpy).not.toHaveBeenCalled();
            expect(result.current.feedback).toEqual({ visible: false, message: '' });
        });

        it('ignores a downward swipe entirely', () => {
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: 170, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).not.toHaveBeenCalled();
            expect(result.current.feedback.visible).toBe(false);
        });

        it('leaves step back/forward (left/right swipes) unaffected', () => {
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepBack).toHaveBeenCalledTimes(1);
            expect(result.current.feedback).toEqual({ visible: true, message: '◀ Step Back' });

            act(() => {
                capturedOnEnd!({ translationX: 170, translationY: 0, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepForward).toHaveBeenCalledTimes(1);
        });
    });

    // Regression: a plain GPX/Video ride with no workout attached has nothing for left/right to
    // step through - RidePageService.onStepBack()/onStepForward() already no-op safely, but the
    // hook used to show a "Step Back"/"Step Forward" toast regardless, which was misleading when
    // nothing actually happened.
    //
    // Superseded by the "big adjustment" feature below: left/right on a plain ride now performs a
    // LARGE_LOAD_INCREMENT (5) load adjustment instead - up/down stays the fine one (the user's own
    // loadIncrement setting). Only loadButtonMode==='hidden' (no gear concept, no power target)
    // still leaves left/right fully suppressed, mirroring up/down's existing hidden-mode handling.
    describe('no workout attached (plain GPX/Video ride)', () => {
        beforeEach(() => {
            mockIsWorkoutAttached.mockReturnValue(false);
        });

        it('performs a big (LARGE_LOAD_INCREMENT) ERG-mode adjustment on a right swipe, not step-forward', () => {
            const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
            mockGetLoadButtonMode.mockReturnValue('power');
            mockAdjustLoad.mockReturnValue({ type: 'targetPower', value: NaN });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 170, translationY: 0, velocityX: 0, velocityY: 0 });
            });

            expect(mockOnStepForward).not.toHaveBeenCalled();
            expect(mockAdjustLoad).toHaveBeenCalledWith(LARGE_LOAD_INCREMENT);
            expect(vibrateSpy).toHaveBeenCalled();
            expect(result.current.feedback.message).toBe('+50W');
        });

        it('performs a big (negative) ERG-mode adjustment on a left swipe, not step-back',()=>{
            mockGetLoadButtonMode.mockReturnValue('power');
            mockAdjustLoad.mockReturnValue({ type: 'targetPower', value: NaN });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });

            expect(mockOnStepBack).not.toHaveBeenCalled();
            expect(mockAdjustLoad).toHaveBeenCalledWith(-LARGE_LOAD_INCREMENT);
            expect(result.current.feedback.message).toBe('-50W');
        });

        it('performs a big (+/-5) gear adjustment on left/right when loadButtonMode is "gear"',()=>{
            mockGetLoadButtonMode.mockReturnValue('gear');
            mockAdjustLoad.mockReturnValue({ type: 'gear', value: 5 });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 170, translationY: 0, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).toHaveBeenCalledWith(LARGE_LOAD_INCREMENT);
            expect(result.current.feedback.message).toBe('+5 gear');
        });

        it('leaves left/right fully suppressed when loadButtonMode is "hidden" - no adjustLoad call, no vibration, no feedback', () => {
            mockGetLoadButtonMode.mockReturnValue('hidden');
            const vibrateSpy = jest.spyOn(Vibration, 'vibrate');
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: -170, translationY: 0, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).not.toHaveBeenCalled();
            expect(mockOnStepBack).not.toHaveBeenCalled();
            expect(vibrateSpy).not.toHaveBeenCalled();
            expect(result.current.feedback).toEqual({ visible: false, message: '' });
        });

        it('leaves up/down (the fine load-adjust swipe) unaffected', () => {
            mockGetValue.mockImplementation(() => 1);
            mockAdjustLoad.mockReturnValue({ type: 'targetPower', value: NaN });
            const { result } = renderHook(() => useRideGestures());

            act(() => {
                capturedOnEnd!({ translationX: 0, translationY: -170, velocityX: 0, velocityY: 0 });
            });

            expect(mockAdjustLoad).toHaveBeenCalledWith(1);
            expect(result.current.feedback.message).toBe('+5W');
        });
    });

    describe('gesture protection', () => {
        const SWIPE = { translationX: 170, translationY: 0, velocityX: 0, velocityY: 0 };

        it('registers a single-pointer pan', () => {
            renderHook(() => useRideGestures());
            expect(mockPanBuilder.maxPointers).toHaveBeenCalledWith(1);
        });

        it('ignores a swipe that started in the edge dead zone and logs reason=edge with the measurements', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnBegin!({ absoluteX: 5, absoluteY: 200 });
                capturedOnEnd!({ ...SWIPE, velocityX: 400 });
            });
            expect(mockOnStepForward).not.toHaveBeenCalled();
            expect(mockLogEvent).toHaveBeenCalledWith(expect.objectContaining({
                message: 'gesture ignored', reason: 'edge', distance: 170, velocity: 400,
            }));
        });

        it('handles a swipe that started away from the edges', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnBegin!({ absoluteX: 300, absoluteY: 200 });
                capturedOnEnd!(SWIPE);
            });
            expect(mockOnStepForward).toHaveBeenCalledTimes(1);
        });

        it('logs a too-short gesture as ignored with a string reason and no code key', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnEnd!({ translationX: 40, translationY: 0, velocityX: 900, velocityY: 0 });
            });
            const call = mockLogEvent.mock.calls.find(c => c[0].message === 'gesture ignored')![0];
            expect(call.reason).toBe('too-short');
            expect(call).not.toHaveProperty('code');
        });

        it('logs a diagonal gesture as ignored', () => {
            renderHook(() => useRideGestures());
            act(() => {
                capturedOnEnd!({ translationX: 200, translationY: 150, velocityX: 0, velocityY: 0 });
            });
            expect(mockOnStepForward).not.toHaveBeenCalled();
            expect(mockLogEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'gesture ignored', reason: 'diagonal' }));
        });

        it('ignores swipes while locked, logs reason=locked and shows the hint', () => {
            const { result } = renderHook(() => useRideGestures({ swipesLocked: true }));
            act(() => {
                capturedOnEnd!(SWIPE);
            });
            expect(mockOnStepForward).not.toHaveBeenCalled();
            expect(mockLogEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'gesture ignored', reason: 'locked' }));
            expect(result.current.feedback).toEqual({ visible: true, message: 'Swipes locked - hold two fingers to unlock' });
        });

        it('keeps the hint for 1.5 s', () => {
            const { result } = renderHook(() => useRideGestures({ swipesLocked: true }));
            act(() => {
                capturedOnEnd!(SWIPE);
            });
            act(() => {
                jest.advanceTimersByTime(1400);
            });
            expect(result.current.feedback.visible).toBe(true);
            act(() => {
                jest.advanceTimersByTime(100);
            });
            expect(result.current.feedback.visible).toBe(false);
        });
    });
});
