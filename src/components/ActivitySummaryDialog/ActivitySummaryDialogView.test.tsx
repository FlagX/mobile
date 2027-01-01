import React from 'react';
import { Modal, Platform } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { ActivitySummaryDialogView } from './ActivitySummaryDialogView';
import { ActivitySummaryDialogViewProps } from './types';
import { ActivityDetailsUI } from 'incyclist-services';

jest.mock('@maplibre/maplibre-react-native', () => ({
    Map: 'Map',
    Camera: 'Camera',
    GeoJSONSource: 'GeoJSONSource',
    Layer: 'Layer',
    ViewAnnotation: 'ViewAnnotation',
    LogManager: { onLog: jest.fn() },
    NetworkManager: { setConnected: jest.fn() },
}));

jest.mock('incyclist-services', () => ({
    useActivityRide: jest.fn(),
    formatTime: (t: number, includeSeconds: boolean) => {
        const minutes = Math.floor(t / 60);
        const seconds = Math.round(t % 60);
        if (includeSeconds) {
            return `${minutes}:${String(seconds).padStart(2, '0')}`;
        }
        return `${minutes}min`;
    },
    useUnitConverter: () => ({
        convert: (v: number, dimension: string, options?: any) => {
            if (dimension === 'distance') {
                return options?.to === 'mi' ? v * 0.621371 : v / 1000; // Assuming input is meters, converting to km/mi for test
            }
            if (dimension === 'elevation') {
                return options?.to === 'ft' ? v * 3.28084 : v; // Assuming input is meters, converting to m/ft for test
            }
            if (dimension === 'speed') return v * 0.621371; // must not be used: the service has converted it
            return v; // Default: just return the value for testing
        },
        getUnit: (dimension: string) => {
            if (dimension === 'speed') return 'km/h';
            if (dimension === 'distance') return 'km';
            if (dimension === 'elevation') return 'm';
            if (dimension === 'power') return 'W';
            if (dimension === 'time') return '';
            return '';
        },
    }),
}));

jest.mock('react-native-share', () => ({ default: { open: jest.fn() } }));

jest.mock('../../hooks', () => ({
    useLogging: () => ({ logEvent: jest.fn(), logError: jest.fn() }),
    useUnmountEffect: jest.fn(),
    useScreenLayout: jest.fn(() => 'normal'),
}));

jest.mock('../FreeMap', () => ({
    FreeMap: 'FreeMap',
}));

jest.mock('../ActivityGraph', () => ({
    ActivityGraph: 'ActivityGraph',
}));

jest.mock('../WorkoutGraph', () => ({
    WorkoutGraph: 'WorkoutGraph',
}));

jest.mock('../SecureImage', () => ({
    SecureImage: ({ source, ...props }: any) => {
        const { Image } = require('react-native');
        return <Image source={source} {...props} />;
    },
}));

const MOCK_ACTIVITY = {
    id: '1',
    title: 'Test Ride',
    startTime: '2026-03-31T10:00:00Z',
    time: 3600,
    distance: 25300, // in meters
    totalElevation: 320, // in meters
    fileName: 'test.json',
    tcxFileName: 'test.tcx',
    fitFileName: null,
    stats: {
        speed: { avg: 18.5, min: 0, max: 35 }, // already in km/h
        power: { avg: 180, min: 0, max: 400, weighted: 210 },
        hrm: { avg: 145, min: 90, max: 175 },
        cadence: { avg: 88, min: 0, max: 110 },
    },
    logs: [
        { lat: 51.0, lng: 6.0, distance: 0, elevation: 100, speed: 0, time: 0, cadence: 0, heartrate: 0, power: 0 },
        { lat: 51.1, lng: 6.1, distance: 100, elevation: 105, speed: 10, time: 10, cadence: 80, heartrate: 120, power: 150 },
    ],
} as unknown as ActivityDetailsUI;

const MOCK_PROPS: ActivitySummaryDialogViewProps = {
    activity: MOCK_ACTIVITY,
    showMap: false,
    showSave: true,
    showContinue: true,
    isSaving: false,
    isSaved: false,
    showDeleteConfirm: false,
    onSave: jest.fn(),
    onClose: jest.fn(),
    onDelete: jest.fn(),
    onDeleteConfirm: jest.fn(),
    onDeleteCancel: jest.fn(),
    onShareFile: jest.fn(),
    units: { speed: 'km/h', distance: 'km' },
};

describe('ActivitySummaryDialogView', () => {
    it('renders in normal layout', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} />);
    });
    it('renders in compact layout', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} compact={true} />);
    });
    it('renders with showSave=false', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} showSave={false} />);
    });
    it('renders with isSaving=true', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} isSaving={true} />);
    });
    it('cannot be closed while the ride is being saved', () => {
        const onClose = jest.fn();
        const { getByText, rerender } = render(<ActivitySummaryDialogView {...MOCK_PROPS} onClose={onClose} isSaving={true} />);
        fireEvent.press(getByText('Close'));
        expect(onClose).not.toHaveBeenCalled();

        rerender(<ActivitySummaryDialogView {...MOCK_PROPS} onClose={onClose} isSaved={true} />);
        fireEvent.press(getByText('Close'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
    it('closes with Back on a TV, but not while the ride is being saved or would be lost', () => {
        const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        const onClose = jest.fn();
        const props = { ...MOCK_PROPS, onClose };
        const { UNSAFE_getAllByType, rerender } = render(<ActivitySummaryDialogView {...props} isSaving={true} />);
        const pressBack = () => UNSAFE_getAllByType(Modal)[0].props.onRequestClose?.();

        pressBack();
        rerender(<ActivitySummaryDialogView {...props} showContinue={false} />);
        pressBack();
        expect(onClose).not.toHaveBeenCalled();

        rerender(<ActivitySummaryDialogView {...props} />);
        pressBack();
        expect(onClose).toHaveBeenCalledTimes(1);

        rerender(<ActivitySummaryDialogView {...props} showContinue={false} isSaved={true} />);
        pressBack();
        expect(onClose).toHaveBeenCalledTimes(2);
        isTV.mockRestore();
    });
    it('renders with isSaved true', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} isSaved={true} compact={false} />);
    });
    it('renders with isSaved true compact', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} isSaved={true} compact={true} />);
    });
    it('renders with a ride that could not be saved because the storage is full', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} saveError="storage-full" />);
    });
    it('renders with a ride that could not be saved for another reason', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} saveError="failed" />);
    });
    it('renders delete confirmation', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} showDeleteConfirm={true} />);
    });
    it('shows the speed as it comes from the service', () => {
        const { getAllByText, queryAllByText } = render(<ActivitySummaryDialogView {...MOCK_PROPS} compact={false} />);
        expect(getAllByText(/18\.5/).length).toBeGreaterThan(0);
        expect(queryAllByText(/11\.5/)).toHaveLength(0);
    });
    it('renders with showMap=true', () => {
        render(<ActivitySummaryDialogView {...MOCK_PROPS} showMap={true} compact={false} />);
    });

    // FIXES_BACKLOG.md item #54: `createUIActivityDetails` used to hand out
    // { value: undefined, unit } for distance/totalElevation when the underlying telemetry was
    // missing/NaN - that shape passed `isFormattedNumber`'s old presence-only check and crashed
    // on `.value.toFixed(1)`. Defense-in-depth: this must not throw even if such a shape reaches
    // the view.
    it('does not crash when distance/totalElevation are { value: undefined, unit }', () => {
        const props: ActivitySummaryDialogViewProps = {
            ...MOCK_PROPS,
            activity: {
                ...MOCK_ACTIVITY,
                distance: { value: undefined, unit: 'km' },
                totalElevation: { value: undefined, unit: 'm' },
            } as unknown as ActivityDetailsUI,
        };
        expect(() => render(<ActivitySummaryDialogView {...props} />)).not.toThrow();
    });

    describe('video removal notice', () => {
        it('shows nothing when videoRemoval is absent (the normal case, no iCloud video involved)', () => {
            const { queryByText } = render(<ActivitySummaryDialogView {...MOCK_PROPS} />);
            expect(queryByText(/removed from this/)).toBeNull();
            expect(queryByText(/kept on this/)).toBeNull();
            expect(queryByText('Keep it instead')).toBeNull();
        });

        it('shows the removal line with a "Keep it instead" link while pending', () => {
            const onVideoKeepInstead = jest.fn();
            const { getByText } = render(
                <ActivitySummaryDialogView {...MOCK_PROPS} videoRemoval={{ pending: true, kept: false }} onVideoKeepInstead={onVideoKeepInstead} />
            );
            expect(getByText(/removed from this iPad when you leave the ride/)).toBeTruthy();
            fireEvent.press(getByText('Keep it instead'));
            expect(onVideoKeepInstead).toHaveBeenCalledTimes(1);
        });

        it('reads "iPhone" in compact layout', () => {
            const { getByText } = render(
                <ActivitySummaryDialogView {...MOCK_PROPS} compact videoRemoval={{ pending: true, kept: false }} onVideoKeepInstead={jest.fn()} />
            );
            expect(getByText(/removed from this iPhone when you leave the ride/)).toBeTruthy();
        });

        it('switches to the "kept" line, without the link, once the video was kept instead', () => {
            const { getByText, queryByText } = render(
                <ActivitySummaryDialogView {...MOCK_PROPS} videoRemoval={{ pending: false, kept: true }} onVideoKeepInstead={jest.fn()} />
            );
            expect(getByText(/kept on this iPad for your next rides/)).toBeTruthy();
            expect(queryByText('Keep it instead')).toBeNull();
        });
    });

    describe('donation line', () => {
        const DONATION = {
            text: 'Long donation text',
            shortText: 'Short donation text',
            links: [
                { id: 'paypal' as const, label: 'PayPal', url: 'https://paypal.example' },
                { id: 'github-sponsors' as const, label: 'GitHub Sponsors', url: 'https://github.example' },
            ],
            hideLabel: 'Hide',
        };

        it('shows nothing without donation', () => {
            const { queryByText } = render(<ActivitySummaryDialogView {...MOCK_PROPS} />);
            expect(queryByText('PayPal')).toBeNull();
            expect(queryByText('Hide')).toBeNull();
        });

        it('shows the long text on tablet and the short text on phone', () => {
            const tablet = render(<ActivitySummaryDialogView {...MOCK_PROPS} donation={DONATION} compact={false} />);
            expect(tablet.getByText('Long donation text')).toBeTruthy();
            tablet.unmount();
            const phone = render(<ActivitySummaryDialogView {...MOCK_PROPS} donation={DONATION} compact />);
            expect(phone.getByText('Short donation text')).toBeTruthy();
        });

        it('reports the clicked channel and Hide', () => {
            const onDonateClicked = jest.fn();
            const onDonateHidden = jest.fn();
            const { getByText } = render(
                <ActivitySummaryDialogView {...MOCK_PROPS} donation={DONATION} onDonateClicked={onDonateClicked} onDonateHidden={onDonateHidden} />
            );
            fireEvent.press(getByText('GitHub Sponsors'));
            expect(onDonateClicked).toHaveBeenCalledWith('github-sponsors');
            fireEvent.press(getByText('Hide'));
            expect(onDonateHidden).toHaveBeenCalledTimes(1);
        });
    });

    describe('route-less workout summary', () => {
        const MOCK_WORKOUT_GRAPH = {
            plan: { bars: [], ftp: 200, ftpLine: 200, domain: { x: [0, 60], y: [0, 220] } },
            actuals: { power: [], heartrate: [], position: -1 },
        } as any;

        it('renders WorkoutGraph instead of the map when showWorkoutSummary is set', () => {
            const { UNSAFE_root, UNSAFE_queryAllByType } = render(
                <ActivitySummaryDialogView
                    {...MOCK_PROPS}
                    showMap={false}
                    showWorkoutSummary={true}
                    workoutGraph={MOCK_WORKOUT_GRAPH}
                />
            );
            expect(UNSAFE_queryAllByType('WorkoutGraph' as any).length).toBe(1);
            expect(UNSAFE_queryAllByType('FreeMap' as any).length).toBe(0);
            expect(UNSAFE_root).toBeTruthy();
        });

        it('falls back to the map/preview when showWorkoutSummary is set but no graph data is available', () => {
            const { UNSAFE_queryAllByType } = render(
                <ActivitySummaryDialogView
                    {...MOCK_PROPS}
                    showMap={true}
                    showWorkoutSummary={true}
                    workoutGraph={undefined}
                />
            );
            expect(UNSAFE_queryAllByType('WorkoutGraph' as any).length).toBe(0);
            expect(UNSAFE_queryAllByType('FreeMap' as any).length).toBe(1);
        });

        it('does not render WorkoutGraph when showWorkoutSummary is false, even if graph data is present', () => {
            const { UNSAFE_queryAllByType } = render(
                <ActivitySummaryDialogView
                    {...MOCK_PROPS}
                    showMap={false}
                    showWorkoutSummary={false}
                    workoutGraph={MOCK_WORKOUT_GRAPH}
                />
            );
            expect(UNSAFE_queryAllByType('WorkoutGraph' as any).length).toBe(0);
        });
    });
});