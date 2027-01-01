import React from 'react';
import { render, act, fireEvent, within } from '@testing-library/react-native';
import { RideMenu } from './RideMenu';

// Full end-to-end path (RidePageService -> RideMenu -> RideMenuView), unlike RideMenu.test.tsx
// which targets RideMenuView directly - this is the seam that actually needs to react to a
// service-driven update while the menu stays mounted (e.g. Gear Settings changing cycling mode).
let capturedHandlers: Record<string, (...args: any[]) => void> = {};
const mockOn = jest.fn((event: string, handler: (...args: any[]) => void) => { capturedHandlers[event] = handler; });
const mockOff = jest.fn();
const mockGetPageObserver = jest.fn(() => ({ on: mockOn, off: mockOff }));

let mockMenuProps: any;
const mockGetPageDisplayProps = jest.fn(() => ({ menuProps: mockMenuProps }));

const mockService = {
    getPageDisplayProps: mockGetPageDisplayProps,
    getPageObserver: mockGetPageObserver,
    onPause: jest.fn(),
    onResume: jest.fn(),
    onStepBack: jest.fn(),
    onStepForward: jest.fn(),
    onIncreaseLoad: jest.fn(),
    onDecreaseLoad: jest.fn(),
    adjustLoad: jest.fn(),
    onVideoKeepInstead: jest.fn(),
    onToggleSwipeLock: jest.fn(),
    onMenuAction: jest.fn(),
};

jest.mock('incyclist-services', () => ({
    getRidePageService: () => mockService,
    useRideSettingsDisplay: () => ({
        open: jest.fn(() => ({ on: jest.fn(), off: jest.fn() })),
        close: jest.fn(),
        getDisplayProps: jest.fn(() => ({ rideView: 'sv', rideViewOptions: new Map([['sv', 'Street View']]) })),
        setRideView: jest.fn(),
    }),
}));

jest.mock('../../hooks', () => ({
    useScreenLayout: jest.fn(() => 'normal'),
    useIsTablet: jest.fn(() => false),
    useLogging: jest.fn(() => ({ logEvent: jest.fn(), logError: jest.fn() })),
}));

jest.mock('../Icon', () => ({ Icon: () => null }));
jest.mock('../GearSettings', () => ({ GearSettings: () => null }));
jest.mock('../RideSettings', () => ({ RideSettings: () => null }));
jest.mock('../SettingsPlaceholder', () => ({ SettingsPlaceholder: () => null }));
jest.mock('../ActivitySummaryDialog', () => ({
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
jest.mock('../WorkoutSettingsDialog', () => ({ WorkoutSettingsDialog: () => null }));

const loadButtons = { inc1: '+5W', dec1: '-5W', inc5: '+50W', dec5: '-50W' };
const gearButtons = { inc1: '+1', dec1: '-1', inc5: '+5', dec5: '-5' };

describe('RideMenu (smart component)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        capturedHandlers = {};
        mockMenuProps = { showResume: false, loadControl: { visible: true, label: 'Load', buttons: loadButtons }, showRideSettings: true };
    });

    it('subscribes to page-update on mount and unsubscribes on unmount', () => {
        const { unmount } = render(<RideMenu visible={true} onClose={jest.fn()} />);
        expect(mockOn).toHaveBeenCalledWith('page-update', expect.any(Function));

        unmount();
        expect(mockOff).toHaveBeenCalledWith('page-update', expect.any(Function));
    });

    // The exact reported scenario: cycling mode changes (RidePageService.onDeviceModeChanged()
    // recomputing menuProps.loadControl and emitting page-update) while the Ride Menu stays
    // mounted - with no local RideMenu state change (no dialog open/close) to force a re-render.
    // useIsTablet is mocked false (phone width) here, so this exercises the single-row layout.
    it('re-renders with fresh loadControl when the service emits page-update, with no local state change', () => {
        const { getByText, queryByText } = render(<RideMenu visible={true} onClose={jest.fn()} />);
        expect(getByText('Load')).toBeTruthy();

        mockMenuProps = { ...mockMenuProps, loadControl: { visible: true, label: 'Gear', buttons: gearButtons } };
        act(() => { capturedHandlers['page-update']?.(); });

        expect(getByText('Gear')).toBeTruthy();
        expect(queryByText('Load')).toBeNull();
    });

    it('does not render again on a page-update that leaves menuProps as they are', () => {
        const onRender = jest.fn();
        render(<React.Profiler id="menu" onRender={onRender}><RideMenu visible={true} onClose={jest.fn()} /></React.Profiler>);
        const renders = onRender.mock.calls.length;

        act(() => { capturedHandlers['page-update']?.(); });
        act(() => { capturedHandlers['page-update']?.(); });

        expect(onRender).toHaveBeenCalledTimes(renders);
    });

    it('hides the Load/Gear row when a page-update resolves loadControl to hidden', () => {
        const { getByText, queryByText } = render(<RideMenu visible={true} onClose={jest.fn()} />);
        expect(getByText('Load')).toBeTruthy();

        mockMenuProps = { ...mockMenuProps, loadControl: { visible: false } };
        act(() => { capturedHandlers['page-update']?.(); });

        expect(queryByText('Load')).toBeNull();
        expect(queryByText('Gear')).toBeNull();
    });

    it('toggles the swipe lock through the page service with source "menu"', () => {
        mockMenuProps = { ...mockMenuProps, swipeLock: { locked: false } };
        const { getByText } = render(<RideMenu visible={true} onClose={jest.fn()} />);

        fireEvent.press(getByText('On'));

        expect(mockService.onToggleSwipeLock).toHaveBeenCalledWith('menu');
    });

    // menuProps.videoRemoval reaches the ride summary through this component - it does no
    // rendering itself, only reads menuProps and forwards the action to the page service.
    describe('videoRemoval', () => {
        it('forwards menuProps.videoRemoval to the summary dialog once it is opened', () => {
            mockMenuProps = { ...mockMenuProps, finished: true, videoRemoval: { pending: true, kept: false } };
            const { getByText } = render(<RideMenu visible={true} finished onClose={jest.fn()} />);
            expect(getByText('videoRemoval:{"pending":true,"kept":false}')).toBeTruthy();
        });

        it('calls service.onVideoKeepInstead() when the forwarded action is pressed', () => {
            mockMenuProps = { ...mockMenuProps, finished: true, videoRemoval: { pending: true, kept: false } };
            const { getByText } = render(<RideMenu visible={true} finished onClose={jest.fn()} />);

            fireEvent.press(getByText('videoRemoval:{"pending":true,"kept":false}'));

            expect(mockService.onVideoKeepInstead).toHaveBeenCalledTimes(1);
        });
    });

    describe('additional entries (menuProps.actions)', () => {
        const actions = [
            { id: 'toggle-corner-widget', label: 'Show Elevation' },
            { id: 'stop-workout', label: 'Stop Workout', final: true },
        ];
        const renderMenu = (props: object) => {
            mockMenuProps = { ...mockMenuProps, canStepBack: true, canStepForward: true, ...props };
            const onClose = jest.fn();
            return { onClose, ...render(<RideMenu visible={true} onClose={onClose} />) };
        };

        it.each(actions)('reports $id to the service and closes the menu', ({ id, label }) => {
            const { getByText, onClose } = renderMenu({ actions });
            fireEvent.press(getByText(label));
            expect(mockService.onMenuAction).toHaveBeenCalledTimes(1);
            expect(mockService.onMenuAction).toHaveBeenCalledWith(id);
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('shows a final entry apart from the others', () => {
            const final = within(renderMenu({ actions }).getByTestId('ride-menu-final-action'));
            expect(final.getByText('Stop Workout')).toBeTruthy();
            expect(final.queryByText('Show Elevation')).toBeNull();
        });

        it('has none if the service provides none, as on a phone', () => {
            expect(renderMenu({}).queryByText('Stop Workout')).toBeNull();
        });
    });
});
