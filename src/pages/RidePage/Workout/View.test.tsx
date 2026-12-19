import React from 'react';
import { render } from '@testing-library/react-native';
import { WorkoutRidePageView, WorkoutRidePageViewProps } from './View';

const mockIsTablet = jest.fn(() => false);

jest.mock('react-native-device-info', () => ({
    isTablet: () => mockIsTablet(),
}));

const mockWorkoutGraph = jest.fn();
const mockStartRideDisplay = jest.fn();
const mockSwipeFeedback = jest.fn();
const mockSwipeLockChip = jest.fn();
jest.mock('../../../components', () => ({
    Button: () => null,
    Dynamic: ({ children }: any) => children,
    MainBackground: () => null,
    RideDashboard: () => null,
    RideMenu: () => null,
    StartRideDisplay: (props: any) => {
        mockStartRideDisplay(props);
        return null;
    },
    RideGestureHintOverlay: () => null,
    WorkoutGraph: (props: any) => {
        mockWorkoutGraph(props);
        return null;
    },
    WorkoutStepsList: () => null,
    RideSwipeFeedback: (props: any) => {
        mockSwipeFeedback(props);
        return null;
    },
    SwipeLockChip: (props: any) => {
        mockSwipeLockChip(props);
        return null;
    },
}));

jest.mock('../../../hooks', () => ({
    useScreenLayout: () => 'normal',
}));

const baseDisplayProps = {
    rideState: 'Active',
    rideType: 'Workout',
    startOverlayProps: null,
    startGateProps: null,
    menuProps: null,
    graph: { bars: [], ftp: 200, ftpLine: 200, domain: { x: [0, 0], y: [0, 0] } },
    steps: { previous: null, current: null, upcoming: [], hasMore: false },
    dashboard: { text: '', mode: null },
    title: '',
    gestureHint: null,
} as any;

const baseProps: WorkoutRidePageViewProps = {
    displayProps: baseDisplayProps,
    rideObserver: null,
    gesture: undefined,
    feedback: { visible: false, message: '' },
    loadIncrementPct: 1,
    getGraphActuals: () => ({ power: [], heartrate: [], position: 0 }) as any,
    onMenuOpen: () => {},
    onMenuClose: () => {},
    onCloseRidePage: () => {},
    onRetryStart: () => {},
    onIgnoreStart: () => {},
    onCancelStart: () => {},
    onGestureHintDismissed: () => {},
};

describe('WorkoutRidePageView — tablet graph font size', () => {
    beforeEach(() => {
        mockWorkoutGraph.mockClear();
        mockIsTablet.mockReturnValue(false);
    });

    it('does not pass axisFontSize on phones — WorkoutGraph/WorkoutGraphView keep their default', () => {
        mockIsTablet.mockReturnValue(false);
        render(<WorkoutRidePageView {...baseProps} />);

        expect(mockWorkoutGraph).toHaveBeenCalled();
        const props = mockWorkoutGraph.mock.calls.at(-1)?.[0];
        expect(props.axisFontSize).toBeUndefined();
    });

    it('passes a larger axisFontSize on tablets', () => {
        mockIsTablet.mockReturnValue(true);
        render(<WorkoutRidePageView {...baseProps} />);

        expect(mockWorkoutGraph).toHaveBeenCalled();
        const props = mockWorkoutGraph.mock.calls.at(-1)?.[0];
        expect(props.axisFontSize).toBeGreaterThan(10);
    });
});

describe('WorkoutRidePageView — start overlay "Start" button wiring', () => {
    beforeEach(() => {
        mockStartRideDisplay.mockClear();
    });

    it('wires the Start button to a handler that actually starts the ride (ignoring failed sensors), not a no-op', () => {
        const onIgnoreStart = jest.fn();
        const props = {
            ...baseProps,
            displayProps: {
                ...baseDisplayProps,
                startOverlayProps: {
                    devices: [
                        { udid: 'trainer-1', name: 'Smart Trainer', isControl: true, status: 'Started' },
                        { udid: 'hrm-1', name: 'HRM', isControl: false, status: 'Error' },
                    ],
                    rideState: 'Starting',
                    readyToStart: true,
                },
            },
            onIgnoreStart,
        };

        render(<WorkoutRidePageView {...props} />);

        expect(mockStartRideDisplay).toHaveBeenCalled();
        const startRideDisplayProps = mockStartRideDisplay.mock.calls.at(-1)?.[0];

        startRideDisplayProps.onStart();
        expect(onIgnoreStart).toHaveBeenCalled();
    });
});

describe('WorkoutRidePageView — swipe protection', () => {
    beforeEach(() => {
        mockSwipeFeedback.mockClear();
        mockSwipeLockChip.mockClear();
    });

    it('shows the step burst with UNDO wired to onUndoStepBurst', () => {
        const onUndoStepBurst = jest.fn();
        const displayProps = { ...baseDisplayProps, stepBurst: { label: 'Skipped 2 steps', netSteps: 2, canUndo: true } };
        render(<WorkoutRidePageView {...baseProps} displayProps={displayProps} onUndoStepBurst={onUndoStepBurst} />);

        const props = mockSwipeFeedback.mock.calls.at(-1)?.[0];
        expect(props).toEqual(expect.objectContaining({ visible: true, message: 'Skipped 2 steps' }));
        props.onUndo();
        expect(onUndoStepBurst).toHaveBeenCalledTimes(1);
    });

    it('shows no UNDO when the burst can not be undone', () => {
        const displayProps = { ...baseDisplayProps, stepBurst: { label: 'Last step - tap Stop to finish', netSteps: 0, canUndo: false } };
        render(<WorkoutRidePageView {...baseProps} displayProps={displayProps} onUndoStepBurst={jest.fn()} />);

        expect(mockSwipeFeedback.mock.calls.at(-1)?.[0].onUndo).toBeUndefined();
    });

    it('shows no lock chip while the swipes are unlocked', () => {
        render(<WorkoutRidePageView {...baseProps} displayProps={{ ...baseDisplayProps, swipeLock: { locked: false } }} />);

        expect(mockSwipeLockChip).not.toHaveBeenCalled();
    });

    it('shows the lock chip with its detail while locked, opening the menu when tapped', () => {
        const onMenuOpen = jest.fn();
        const displayProps = { ...baseDisplayProps, swipeLock: { locked: true, chipDetail: '180 W' } };
        render(<WorkoutRidePageView {...baseProps} displayProps={displayProps} onMenuOpen={onMenuOpen} />);

        const props = mockSwipeLockChip.mock.calls.at(-1)?.[0];
        expect(props.detail).toBe('180 W');
        props.onPress();
        expect(onMenuOpen).toHaveBeenCalledTimes(1);
    });
});
