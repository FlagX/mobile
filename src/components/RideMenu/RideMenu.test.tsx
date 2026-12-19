import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import * as SafeAreaContext from 'react-native-safe-area-context';
import { RideMenuView } from './RideMenuView'; // Target the View component
import { ActiveDialog } from './types'; // Import ActiveDialog type for clarity
import { useIsTablet, useScreenLayout } from '../../hooks';

// Mock dependencies that RideMenuView uses
jest.mock('incyclist-services', () => ({
    useRideSettingsDisplay: () => ({
        open: jest.fn(() => ({ on: jest.fn(), off: jest.fn() })),
        close: jest.fn(),
        getDisplayProps: jest.fn(() => ({
            rideView: 'sv',
            rideViewOptions: new Map([['sv', 'Street View']]),
        })),
        setRideView: jest.fn(),
    }),
}));

jest.mock('../../hooks', () => ({
    useScreenLayout: jest.fn(() => 'normal'),
    useIsTablet: jest.fn(() => false),
    useLogging: jest.fn(() => ({ logEvent: jest.fn(), logError: jest.fn() })),
}));

jest.mock('../Icon', () => ({
    Icon: () => null,
}));

jest.mock('../GearSettings', () => ({
    GearSettings: () => null,
}));

jest.mock('../RideSettings', () => ({
    RideSettings: () => null,
}));

jest.mock('../SettingsPlaceholder', () => ({
    SettingsPlaceholder: () => null,
}));

jest.mock('../ActivitySummaryDialog', () => ({
    // Captures videoRemoval/onVideoKeepInstead so the "pass-through only" contract (RideMenu ->
    // RideMenuView -> ActivitySummaryDialog) is testable without rendering the real dialog.
    ActivitySummaryDialog: ({ videoRemoval, onVideoKeepInstead }: any) => {
        const { Text, TouchableOpacity } = require('react-native');
        if (!videoRemoval) return null;
        return (
            <TouchableOpacity onPress={onVideoKeepInstead}>
                <Text>videoRemoval:{JSON.stringify(videoRemoval)}</Text>
            </TouchableOpacity>
        );
    },
}));

jest.mock('../WorkoutSettingsDialog', () => ({
    WorkoutSettingsDialog: () => null,
}));

const mockProps = {
    visible: false,
    showResume: false,
    activeDialog: null as ActiveDialog,
    onClose: jest.fn(),
    onPause: jest.fn(),
    onResume: jest.fn(),
    onEndRide: jest.fn(),
    onGearSettings: jest.fn(),
    onRideSettings: jest.fn(),
    onDialogClose: jest.fn(),
    onExitFromSummary: jest.fn(),
};

// The Load/Gear row is now 4 individual icon+label tiles (small step, then the swipe gesture's
// "big" step) instead of icon-only buttons sharing a row with a separate static caption - each
// button's own visible text is its tap target, so there is no inert text next to a small icon a
// tablet user could mistakenly tap.
const loadButtons = { inc1: '+5W', dec1: '-5W', inc5: '+50W', dec5: '-50W' };
const gearButtons = { inc1: '+1', dec1: '-1', inc5: '+5', dec5: '-5' };

const workoutProps = {
    ...mockProps,
    workout: true,
    canStepBack: true,
    canStepForward: true,
    onStepBack: jest.fn(),
    onStepForward: jest.fn(),
    loadControl: { visible: true, label: 'Load' as const, buttons: loadButtons },
    onIncreaseLoad: jest.fn(),
    onDecreaseLoad: jest.fn(),
    onIncreaseLoadBig: jest.fn(),
    onDecreaseLoadBig: jest.fn(),
    onWorkoutSettings: jest.fn(),
};

describe('RideMenuView', () => {
    it('renders when visible (menu open, no dialog)', () => {
        render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);
    });

    it('renders when hidden (menu closed, no dialog)', () => {
        render(<RideMenuView {...mockProps} visible={false} activeDialog={null} />);
    });

    it('renders with Gear Settings dialog active', () => {
        render(<RideMenuView {...mockProps} visible={true} activeDialog='gearSettings' />);
    });

    it('renders with Ride Settings dialog active', () => {
        render(<RideMenuView {...mockProps} visible={true} activeDialog='rideSettings' />);
    });

    it('renders with Activity Summary dialog active', () => {
        render(<RideMenuView {...mockProps} visible={true} activeDialog='activitySummary' />);
    });

    // menuProps.videoRemoval / onVideoKeepInstead (RidePageService) - this view only forwards
    // them into the default ActivitySummaryDialog it renders, no rendering or logic of its own.
    describe('videoRemoval pass-through to ActivitySummaryDialog', () => {
        it('forwards videoRemoval when set', () => {
            const { getByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog='activitySummary' videoRemoval={{ pending: true, kept: false }} />
            );
            expect(getByText('videoRemoval:{"pending":true,"kept":false}')).toBeTruthy();
        });

        it('forwards onVideoKeepInstead so pressing it in the summary calls straight through', () => {
            const onVideoKeepInstead = jest.fn();
            const { getByText } = render(
                <RideMenuView
                    {...mockProps}
                    visible={true}
                    activeDialog='activitySummary'
                    videoRemoval={{ pending: true, kept: false }}
                    onVideoKeepInstead={onVideoKeepInstead}
                />
            );
            fireEvent.press(getByText('videoRemoval:{"pending":true,"kept":false}'));
            expect(onVideoKeepInstead).toHaveBeenCalledTimes(1);
        });

        it('renders the summary dialog without a videoRemoval prop when absent (the normal case)', () => {
            const { queryByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog='activitySummary' />
            );
            expect(queryByText(/^videoRemoval:/)).toBeNull();
        });
    });

    it('renders with Resume button visible', () => {
        render(<RideMenuView {...mockProps} visible={true} showResume={true} activeDialog={null} />);
    });

    it('renders with Pause button visible', () => {
        render(<RideMenuView {...mockProps} visible={true} showResume={false} activeDialog={null} />);
    });

    it('renders the workout controls (Step Back/Forward, Load buttons)', () => {
        render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} />);
    });

    it('renders with Step Back disabled (first step)', () => {
        render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} canStepBack={false} />);
    });

    it('renders with Step Forward disabled (last step)', () => {
        render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} canStepForward={false} />);
    });

    // Not a Modal, so there's no OS-level window inset to lean on - this opaque, left-anchored
    // panel is the only thing keeping the header/close button and every row clear of the
    // notch/cutout. Applied once on the panel itself so header/content/footer inherit it via
    // normal nested-padding stacking. Left-anchored, so safeAreaRight is never read - the right
    // edge always sits mid-screen, never at a physical edge. The inset is added as extra width
    // (not carved out of the existing panel width), so the usable content area doesn't shrink.
    describe('safe-area insets', () => {
        const findPanel = (root: ReturnType<typeof render>['UNSAFE_root']) =>
            root.findAllByType(View).find((v: any) => {
                const flat = StyleSheet.flatten(v.props.style);
                return flat?.backgroundColor === 'rgba(0, 0, 0, 0.88)';
            });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('adds no padding or extra width when there is nothing to clear (safeAreaLeft=0)', () => {
            jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 0, left: 0, right: 40, bottom: 0 });

            const { UNSAFE_root } = render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);

            const flat = StyleSheet.flatten(findPanel(UNSAFE_root)!.props.style);
            expect(flat.paddingLeft).toBe(0);
        });

        it('pads the content and widens the panel by the left inset, ignoring the right inset entirely', () => {
            jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 0, left: 0, right: 0, bottom: 0 });
            const { UNSAFE_root: noInsetRoot } = render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);
            const noInsetWidth = StyleSheet.flatten(findPanel(noInsetRoot)!.props.style).width;

            jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 0, left: 32, right: 99, bottom: 0 });
            const { UNSAFE_root } = render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);

            const flat = StyleSheet.flatten(findPanel(UNSAFE_root)!.props.style);
            expect(flat.paddingLeft).toBe(32);
            expect(flat.paddingRight).toBeUndefined();
            expect(flat.width).toBe(noInsetWidth + 32);
        });
    });

    describe('swipe lock row', () => {
        it('is not rendered without menuProps.swipeLock', () => {
            const { queryByText } = render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);
            expect(queryByText('🔒 Lock swipes')).toBeNull();
        });

        it('flips the lock when the opposite chip is pressed', () => {
            const onToggleSwipeLock = jest.fn();
            const { getByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog={null} swipeLock={{ locked: false }} onToggleSwipeLock={onToggleSwipeLock} />
            );
            expect(getByText('🔒 Lock swipes')).toBeTruthy();
            fireEvent.press(getByText('On'));
            expect(onToggleSwipeLock).toHaveBeenCalledTimes(1);
        });

        it('does not flip the lock when the active chip is pressed again', () => {
            const onToggleSwipeLock = jest.fn();
            const { getByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog={null} swipeLock={{ locked: true }} onToggleSwipeLock={onToggleSwipeLock} />
            );
            fireEvent.press(getByText('On'));
            expect(onToggleSwipeLock).not.toHaveBeenCalled();
            fireEvent.press(getByText('Off'));
            expect(onToggleSwipeLock).toHaveBeenCalledTimes(1);
        });
    });

    it('calls onEndRide when End Ride is pressed', () => {
        const onEndRide = jest.fn();
        const { getByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} onEndRide={onEndRide} />
        );
        fireEvent.press(getByText('End Ride'));
        expect(onEndRide).toHaveBeenCalledTimes(1);
    });

    it('uses the same End Ride button/behavior in workout mode - no separate Stop control', () => {
        const onEndRide = jest.fn();
        const { getByText, queryByText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} onEndRide={onEndRide} />
        );
        expect(queryByText('Stop')).toBeNull();
        fireEvent.press(getByText('End Ride'));
        expect(onEndRide).toHaveBeenCalledTimes(1);
    });

    it('calls onStepBack when Step Back is pressed', () => {
        const onStepBack = jest.fn();
        const { getByLabelText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} onStepBack={onStepBack} />
        );
        fireEvent.press(getByLabelText('Step Back'));
        expect(onStepBack).toHaveBeenCalledTimes(1);
    });

    it('calls onStepForward when Step Forward is pressed', () => {
        const onStepForward = jest.fn();
        const { getByLabelText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} onStepForward={onStepForward} />
        );
        fireEvent.press(getByLabelText('Step Forward'));
        expect(onStepForward).toHaveBeenCalledTimes(1);
    });

    it('does not call onStepBack when Step Back is disabled', () => {
        const onStepBack = jest.fn();
        const { getByLabelText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} canStepBack={false} onStepBack={onStepBack} />
        );
        fireEvent.press(getByLabelText('Step Back'));
        expect(onStepBack).not.toHaveBeenCalled();
    });

    // Phone width (the default in this file - useIsTablet mocked false): a single icon-only row,
    // small step only - phones have no vertical room for the tablet's two-row/small+big layout.
    // See the "on a tablet-width screen" describe block below for that variant.
    describe('Load/Gear buttons (phone width)', () => {
        it('renders the row caption and icon-only Increase/Decrease buttons', () => {
            const { getByText, getByLabelText } = render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} />);
            expect(getByText('Load')).toBeTruthy();
            expect(getByLabelText('Increase Load')).toBeTruthy();
            expect(getByLabelText('Decrease Load')).toBeTruthy();
        });

        it('renders "Gear" in gear mode', () => {
            const { getByText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: true, label: 'Gear', buttons: gearButtons }} visible={true} activeDialog={null} />
            );
            expect(getByText('Gear')).toBeTruthy();
        });

        it('calls onIncreaseLoad/onDecreaseLoad (small step only) when the icon buttons are pressed', () => {
            const onIncreaseLoad = jest.fn();
            const onDecreaseLoad = jest.fn();
            const { getByLabelText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} onIncreaseLoad={onIncreaseLoad} onDecreaseLoad={onDecreaseLoad} />
            );
            fireEvent.press(getByLabelText('Increase Load'));
            fireEvent.press(getByLabelText('Decrease Load'));
            expect(onIncreaseLoad).toHaveBeenCalledTimes(1);
            expect(onDecreaseLoad).toHaveBeenCalledTimes(1);
        });

        it('does not render the tablet-only big-step buttons or numeric labels', () => {
            const { queryByText } = render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} />);
            expect(queryByText('+50W')).toBeNull();
            expect(queryByText('+5W')).toBeNull();
            expect(queryByText('Increase Load')).toBeNull();
            expect(queryByText('Decrease Load')).toBeNull();
        });

        it('renders even when loadControl.buttons is absent - phone width does not need the numeric labels', () => {
            const { getByText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: true, label: 'Load' }} visible={true} activeDialog={null} />
            );
            expect(getByText('Load')).toBeTruthy();
        });

        it('does not render the row when loadControl.visible is false (SIM mode, no virtual shifting)', () => {
            const { queryByText, queryByLabelText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: false }} visible={true} activeDialog={null} />
            );
            expect(queryByText('Load')).toBeNull();
            expect(queryByText('Gear')).toBeNull();
            expect(queryByLabelText('Increase Load')).toBeNull();
            expect(queryByLabelText('Decrease Load')).toBeNull();
        });

        it('does not render the row when loadControl is absent', () => {
            const { queryByText } = render(
                <RideMenuView {...workoutProps} loadControl={undefined} visible={true} activeDialog={null} />
            );
            expect(queryByText('Load')).toBeNull();
        });

        // A plain route ride (no workout attached) still needs Load/Gear buttons whenever cycling
        // mode calls for them - not gated on `workout`, only on loadControl.
        it('renders outside workout mode when loadControl.visible is true', () => {
            const { getByText, getByLabelText } = render(
                <RideMenuView {...mockProps} loadControl={{ visible: true, label: 'Load', buttons: loadButtons }} visible={true} activeDialog={null} />
            );
            expect(getByText('Load')).toBeTruthy();
            expect(getByLabelText('Increase Load')).toBeTruthy();
        });

        it('renders Gear-mode row outside workout mode too', () => {
            const { getByText } = render(
                <RideMenuView {...mockProps} loadControl={{ visible: true, label: 'Gear', buttons: gearButtons }} visible={true} activeDialog={null} />
            );
            expect(getByText('Gear')).toBeTruthy();
        });

        it('does not render outside workout mode when loadControl is absent', () => {
            const { queryByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog={null} />
            );
            expect(queryByText('Load')).toBeNull();
        });
    });

    it('does not render Step Back/Forward or Workout Settings outside workout mode', () => {
        const { queryByLabelText, queryByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} />
        );
        expect(queryByLabelText('Step Back')).toBeNull();
        expect(queryByText('Workout Settings')).toBeNull();
    });

    // Ride Settings (Ride View selector) is route-specific - hidden on a route-less Workout-only
    // ride, shown otherwise. Driven by menuProps.showRideSettings, not derived from `workout` in
    // this view.
    it('renders Ride Settings by default', () => {
        const { getByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} />
        );
        expect(getByText('Ride Settings')).toBeTruthy();
    });

    it('does not render Ride Settings when showRideSettings is false (route-less Workout-only ride)', () => {
        const { queryByText, getByText } = render(
            <RideMenuView {...workoutProps} showRideSettings={false} visible={true} activeDialog={null} />
        );
        expect(queryByText('Ride Settings')).toBeNull();
        expect(getByText('Gear Settings')).toBeTruthy();
    });

    it('renders the Workout Settings menu item on a workout ride', () => {
        const { getByText } = render(<RideMenuView {...workoutProps} visible={true} activeDialog={null} />);
        expect(getByText('Workout Settings')).toBeTruthy();
    });

    it('does not render the Workout Settings menu item outside workout mode', () => {
        const { queryByText } = render(<RideMenuView {...mockProps} visible={true} activeDialog={null} />);
        expect(queryByText('Workout Settings')).toBeNull();
    });

    it('calls onWorkoutSettings when Workout Settings is pressed', () => {
        const onWorkoutSettings = jest.fn();
        const { getByText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} onWorkoutSettings={onWorkoutSettings} />
        );
        fireEvent.press(getByText('Workout Settings'));
        expect(onWorkoutSettings).toHaveBeenCalledTimes(1);
    });

    it('renders with Workout Settings dialog active', () => {
        render(<RideMenuView {...workoutProps} visible={true} activeDialog='workoutSettings' />);
    });

    it('calls onGearSettings when the Gear Settings tile is pressed', () => {
        const onGearSettings = jest.fn();
        const { getByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} onGearSettings={onGearSettings} />
        );
        fireEvent.press(getByText('Gear Settings'));
        expect(onGearSettings).toHaveBeenCalledTimes(1);
    });

    it('calls onRideSettings when the Ride Settings tile is pressed', () => {
        const onRideSettings = jest.fn();
        const { getByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} onRideSettings={onRideSettings} />
        );
        fireEvent.press(getByText('Ride Settings'));
        expect(onRideSettings).toHaveBeenCalledTimes(1);
    });

    it('renders Gear Settings and Ride Settings as a paired 2-column row even outside workout mode', () => {
        const { getByText } = render(
            <RideMenuView {...mockProps} visible={true} activeDialog={null} />
        );
        expect(getByText('Gear Settings')).toBeTruthy();
        expect(getByText('Ride Settings')).toBeTruthy();
    });

    it('renders Gear Settings, Ride Settings and Workout Settings together on a workout ride', () => {
        const { getByText } = render(
            <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
        );
        expect(getByText('Gear Settings')).toBeTruthy();
        expect(getByText('Ride Settings')).toBeTruthy();
        expect(getByText('Workout Settings')).toBeTruthy();
    });

    describe('on a tablet-width screen', () => {
        beforeEach(() => {
            (useIsTablet as jest.Mock).mockReturnValue(true);
        });

        afterEach(() => {
            (useIsTablet as jest.Mock).mockReturnValue(false);
        });

        it('splits Step Back/Forward onto their own rows instead of sharing the "Step" row', () => {
            const { getByText, queryByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Step Back')).toBeTruthy();
            expect(getByText('Step Forward')).toBeTruthy();
            expect(queryByText('Step')).toBeNull();
        });

        // Tablet width only: two three-column rows (label, small step, big step) instead of the
        // phone's single icon-only row - there's vertical room here, so both magnitudes get their
        // own tappable value with its own visible text.
        it('renders Load as two magnitude rows (Increase/Decrease, small + big step)', () => {
            const { getByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Increase Load')).toBeTruthy();
            expect(getByText('Decrease Load')).toBeTruthy();
            expect(getByText('+5W')).toBeTruthy();
            expect(getByText('-5W')).toBeTruthy();
            expect(getByText('+50W')).toBeTruthy();
            expect(getByText('-50W')).toBeTruthy();
        });

        it('renders "Increase Gear"/"Decrease Gear" row captions and values in Gear mode', () => {
            const { getByText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: true, label: 'Gear', buttons: gearButtons }} visible={true} activeDialog={null} />
            );
            expect(getByText('Increase Gear')).toBeTruthy();
            expect(getByText('Decrease Gear')).toBeTruthy();
            expect(getByText('+1')).toBeTruthy();
            expect(getByText('-1')).toBeTruthy();
            expect(getByText('+5')).toBeTruthy();
            expect(getByText('-5')).toBeTruthy();
        });

        it('calls onIncreaseLoad/onDecreaseLoad (small step) when the small values are pressed', () => {
            const onIncreaseLoad = jest.fn();
            const onDecreaseLoad = jest.fn();
            const { getByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} onIncreaseLoad={onIncreaseLoad} onDecreaseLoad={onDecreaseLoad} />
            );
            fireEvent.press(getByText('+5W'));
            fireEvent.press(getByText('-5W'));
            expect(onIncreaseLoad).toHaveBeenCalledTimes(1);
            expect(onDecreaseLoad).toHaveBeenCalledTimes(1);
        });

        it('calls onIncreaseLoadBig/onDecreaseLoadBig when the big values are pressed', () => {
            const onIncreaseLoadBig = jest.fn();
            const onDecreaseLoadBig = jest.fn();
            const { getByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} onIncreaseLoadBig={onIncreaseLoadBig} onDecreaseLoadBig={onDecreaseLoadBig} />
            );
            fireEvent.press(getByText('+50W'));
            fireEvent.press(getByText('-50W'));
            expect(onIncreaseLoadBig).toHaveBeenCalledTimes(1);
            expect(onDecreaseLoadBig).toHaveBeenCalledTimes(1);
        });

        it('does not render any Load/Gear row when loadControl.visible is false', () => {
            const { queryByText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: false }} visible={true} activeDialog={null} />
            );
            expect(queryByText('Increase Load')).toBeNull();
            expect(queryByText('+5W')).toBeNull();
        });

        it('does not render any Load/Gear row when loadControl.buttons is absent', () => {
            const { queryByText } = render(
                <RideMenuView {...workoutProps} loadControl={{ visible: true, label: 'Load' }} visible={true} activeDialog={null} />
            );
            expect(queryByText('Increase Load')).toBeNull();
        });

        it('renders outside workout mode too (not gated on `workout`, only on loadControl)', () => {
            const { getByText } = render(
                <RideMenuView {...mockProps} loadControl={{ visible: true, label: 'Load', buttons: loadButtons }} visible={true} activeDialog={null} />
            );
            expect(getByText('Increase Load')).toBeTruthy();
            expect(getByText('+50W')).toBeTruthy();
        });

        it('still triggers Step Back/Forward and Load callbacks when split onto their own rows', () => {
            const onStepBack = jest.fn();
            const onIncreaseLoad = jest.fn();
            const { getByLabelText, getByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} onStepBack={onStepBack} onIncreaseLoad={onIncreaseLoad} />
            );
            fireEvent.press(getByLabelText('Step Back'));
            fireEvent.press(getByText('+5W'));
            expect(onStepBack).toHaveBeenCalledTimes(1);
            expect(onIncreaseLoad).toHaveBeenCalledTimes(1);
        });

        it('still renders Gear Settings, Ride Settings and Workout Settings, one per row', () => {
            const { getByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Gear Settings')).toBeTruthy();
            expect(getByText('Ride Settings')).toBeTruthy();
            expect(getByText('Workout Settings')).toBeTruthy();
        });

        it('does not render a second tile when a settings row has only one item', () => {
            const { getByText, queryByText } = render(
                <RideMenuView {...mockProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Gear Settings')).toBeTruthy();
            expect(getByText('Ride Settings')).toBeTruthy();
            expect(queryByText('Workout Settings')).toBeNull();
        });
    });

    describe('on a tablet-width screen that is also height-constrained (compact)', () => {
        beforeEach(() => {
            (useIsTablet as jest.Mock).mockReturnValue(true);
            (useScreenLayout as jest.Mock).mockReturnValue('compact');
        });

        afterEach(() => {
            (useIsTablet as jest.Mock).mockReturnValue(false);
            (useScreenLayout as jest.Mock).mockReturnValue('normal');
        });

        it('keeps the phone-style paired "Step" row instead of splitting - compact wins over tablet width', () => {
            const { getByText, queryByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Step')).toBeTruthy();
            expect(queryByText('Step Back')).toBeNull();
        });

        // Compact height (even at tablet width) has no more vertical room than a phone, so it
        // falls back to the same single icon-only row, not the two-row magnitude layout.
        it('keeps the phone-style single Load row instead of the tablet magnitude rows - compact wins over tablet width', () => {
            const { getByText, getByLabelText, queryByText } = render(
                <RideMenuView {...workoutProps} visible={true} activeDialog={null} />
            );
            expect(getByText('Load')).toBeTruthy();
            expect(getByLabelText('Increase Load')).toBeTruthy();
            expect(queryByText('Increase Load')).toBeNull();
            expect(queryByText('+50W')).toBeNull();
        });
    });
});
