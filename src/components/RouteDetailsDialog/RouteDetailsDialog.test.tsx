import React from 'react';
import { render, fireEvent, act, within } from '@testing-library/react-native';
import { RouteDetailsDialog } from './RouteDetailsDialog';
import {
    MOCK_ROUTE_POINTS, MOCK_SMOOTHED_POINTS, MOCK_SMOOTHED_ELEVATION,
} from './RouteDetailsView.mock';

// workout-combo-service-design.md §3.5.1 "one source per state" - the whole point of this test
// file is to prove the defect it warns about can't happen: `cardProps.showWorkoutOption` is
// captured once at mount and never refreshed, while `RouteDetailsProps` (via the page service) is
// re-read on every 'page-update'. Only the latter may drive the button/chip - mixing the two
// would let a `[x]` clear hide the chip while leaving "Add Workout" permanently absent (stale
// showWorkoutOption still false).

const mockPageObserver = { on: jest.fn(), off: jest.fn() };
const mockOnClearWorkoutSelection = jest.fn();

const baseRouteDetailsProps = (overrides = {}) => ({
    routeId: 'r1',
    attachedWorkout: null,
    ...overrides,
});

const mockGetRouteDetailsProps = jest.fn(() => baseRouteDetailsProps());

const mockPageService = {
    getRouteDetailsProps: mockGetRouteDetailsProps,
    getPageObserver: jest.fn(() => mockPageObserver),
    onClearWorkoutSelection: mockOnClearWorkoutSelection,
    deleteLocalCopy: jest.fn().mockResolvedValue(true),
};

const mockCardProps: any = {
    totalDistance: { value: 50, unit: 'km' },
    totalElevation: { value: 800, unit: 'm' },
    showLoopOverwrite: false,
    showNextOverwrite: false,
    // Deliberately stale/false, mirroring the "already attached at mount, never refreshed" defect
    // scenario - if a test ever sees this drive the button/chip, the "one source per state" rule
    // has been broken.
    showWorkoutOption: false,
    canStart: true,
    updateStartPos: jest.fn(),
    settings: { startPos: { value: 0, unit: 'km' }, realityFactor: 100 },
};

const mockRouteData: any = {
    description: {
        id: 'r1',
        title: 'Alblasserwaard (SD)',
        hasVideo: false,
        hasGpx: true,
        isLoop: false,
        videoFormat: undefined,
        previewUrl: undefined,
        segments: [],
        routeHash: 'hash1',
    },
    details: { points: [] },
    points: [],
};

const mockCard: any = {
    openSettings: jest.fn(() => mockCardProps),
    getData: jest.fn(() => mockRouteData),
    getCurrentDownload: jest.fn(() => null),
    changeSettings: jest.fn(),
    getSmoothingPreview: jest.fn(() => ({})),
    // real behaviour mocked here, not re-tested: `services` covers the actual prediction rule for
    // this. Reads openSettings() at call time, not at mock-definition time, so it respects
    // whatever a test has reconfigured it to return.
    getPrevRidesFilter: jest.fn((settings: any) => ({
        routeHash: mockRouteData.description?.routeHash,
        startPos: settings?.startPos,
        endPos: settings?.endPos,
        realityFactor: settings?.realityFactor,
        smoothingLevel: mockCard.openSettings()?.smoothingAvailable ? (settings?.smoothingLevel ?? 0) : 0,
    })),
    start: jest.fn(),
    cancel: jest.fn(),
    addWorkout: jest.fn(),
    download: jest.fn(),
};

const mockRouteListService = {
    getCard: jest.fn(() => mockCard),
    getRouteDetails: jest.fn().mockResolvedValue(undefined),
};

const mockActivityListService = {
    getPastActivitiesWithDetails: jest.fn().mockResolvedValue([]),
};

const mockOnlineStatusMonitor = { onlineStatus: true };

const mockRouteCopy = {
    getState: jest.fn((): any => ({ status: 'idle' })),
    on: jest.fn(),
    off: jest.fn(),
    copyToDevice: jest.fn().mockResolvedValue({ status: 'idle' }),
    cancel: jest.fn(),
    clear: jest.fn(),
};
const mockSharingClient = { getRowsForRoute: jest.fn((): any[] => []) };

jest.mock('incyclist-services', () => ({
    useRouteCopy: () => mockRouteCopy,
    useRouteSharingClient: () => mockSharingClient,
    useRouteList: () => mockRouteListService,
    useActivityList: () => mockActivityListService,
    getRoutesPageService: () => mockPageService,
    useUnitConverter: () => ({ convert: (v: number) => v, getUnit: () => 'km' }),
    getPosition: jest.fn(() => undefined),
    useOnlineStatusMonitoring: () => mockOnlineStatusMonitor,
}));

const mockLogEvent = jest.fn();
const mockLogError = jest.fn();
jest.mock('../../hooks', () => ({
    useLogging: () => ({ logEvent: mockLogEvent, logError: mockLogError }),
    useUnmountEffect: jest.fn(),
    useScreenLayout: () => 'normal',
    useIsTablet: () => true,
}));

jest.mock('@maplibre/maplibre-react-native', () => ({
    Map: 'Map',
    Camera: 'Camera',
    GeoJSONSource: 'GeoJSONSource',
    Layer: 'Layer',
    ViewAnnotation: 'ViewAnnotation',
    LogManager: { onLog: jest.fn() },
    NetworkManager: { setConnected: jest.fn() },
}));

jest.mock('../SecureImage', () => ({
    SecureImage: () => null,
}));

jest.mock('../FreeMap', () => {
    const { Text } = require('react-native');
    return { FreeMap: () => <Text>FreeMap</Text> };
});

jest.mock('../ElevationGraph', () => {
    const { Text } = require('react-native');
    return {
        ElevationGraph: () => <Text>ElevationGraph</Text>,
    };
});

jest.mock('../DownloadModal', () => ({
    DownloadModalView: () => null,
}));

const mockNavigate = jest.fn();
jest.mock('../../services', () => ({
    navigate: (page: string) => mockNavigate(page),
}));

describe('RouteDetailsDialog - workout attachment (workout-combo-service-design.md §3.5.1)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockCard.openSettings.mockReturnValue(mockCardProps);
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
    });

    it('renders "Add Workout" driven only by RouteDetailsProps, ignoring the stale showWorkoutOption=false', () => {
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps({ attachedWorkout: null }));
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Add Workout')).toBeTruthy();
    });

    // Regression guard, session 5.2 PR review (2026-08-12): a prior revision attached the workout
    // (card.addWorkout()) but never navigated to Workouts, leaving the user on the Route dialog
    // with no visible next step - the only one of the three dialogs missing this.
    it('pressing "Add Workout" applies settings, attaches the workout, and navigates to workouts', () => {
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps({ attachedWorkout: null }));
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        fireEvent.press(getByText('Add Workout'));
        expect(mockCard.changeSettings).toHaveBeenCalledTimes(1);
        expect(mockCard.addWorkout).toHaveBeenCalledTimes(1);
        expect(mockNavigate).toHaveBeenCalledWith('workouts');
    });

    it('renders the "Workout: <name>" chip when a workout is attached', () => {
        mockGetRouteDetailsProps.mockReturnValue(
            baseRouteDetailsProps({ attachedWorkout: { id: 'w1', title: 'VO2 Max Intervals' } })
        );
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Workout: VO2 Max Intervals')).toBeTruthy();
        expect(queryByText('Add Workout')).toBeNull();
    });

    it('subscribes to the page service page-update observer on mount and unsubscribes on unmount', () => {
        const { unmount } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(mockPageObserver.on).toHaveBeenCalledWith('page-update', expect.any(Function));
        unmount();
        expect(mockPageObserver.off).toHaveBeenCalledWith('page-update', expect.any(Function));
    });

    it('calls pageService.onClearWorkoutSelection when the chip [x] is pressed', () => {
        mockGetRouteDetailsProps.mockReturnValue(
            baseRouteDetailsProps({ attachedWorkout: { id: 'w1', title: 'VO2 Max Intervals' } })
        );
        const { getByLabelText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        fireEvent.press(getByLabelText('Clear workout'));
        expect(mockOnClearWorkoutSelection).toHaveBeenCalledTimes(1);
    });

    it('reacts to a page-update by re-reading getRouteDetailsProps - "Add Workout" reappears after a clear, not stuck absent by the stale cardProps.showWorkoutOption', () => {
        mockGetRouteDetailsProps.mockReturnValue(
            baseRouteDetailsProps({ attachedWorkout: { id: 'w1', title: 'VO2 Max Intervals' } })
        );
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Workout: VO2 Max Intervals')).toBeTruthy();

        // Simulate the clear: page service now reports no attached workout, and fires 'page-update'
        // - exactly what onClearWorkoutSelection() does in the real service.
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps({ attachedWorkout: null }));
        const refreshHandler = mockPageObserver.on.mock.calls.find(([event]) => event === 'page-update')?.[1];
        act(() => {
            refreshHandler?.();
        });

        expect(queryByText(/^Workout:/)).toBeNull();
        // The stale cardProps.showWorkoutOption (captured once at mount, still false) must NOT
        // suppress "Add Workout" - it comes back because RouteDetailsProps is the only source.
        expect(getByText('Add Workout')).toBeTruthy();
    });
});

// `RouteCard.canStart()` conflates the AVI-unsupported and offline cases into one boolean, so
// `canNotStartReason` needs its own offline read (`useOnlineStatusMonitoring().onlineStatus`)
// alongside the pre-existing AVI check. Covers all four combinations explicitly, including which
// reason wins when both apply.
describe('RouteDetailsDialog - canNotStartReason (AVI vs offline)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockCard.openSettings.mockReturnValue(mockCardProps);
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
    });

    it('online + not-AVI: no reason shown, Start enabled', () => {
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('AVI videos are not supported on mobile')).toBeNull();
        expect(queryByText('You are offline (no network)')).toBeNull();
    });

    it('online + AVI: shows the AVI reason', () => {
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = 'avi';
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('AVI videos are not supported on mobile')).toBeTruthy();
        expect(queryByText('You are offline (no network)')).toBeNull();
    });

    it('offline + not-AVI + not startable: shows the offline reason', () => {
        mockOnlineStatusMonitor.onlineStatus = false;
        mockRouteData.description.videoFormat = undefined;
        // e.g. a GPX route, or a video that has not been downloaded - RouteCard.canStart()
        // returns false while offline for both.
        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: false });
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('You are offline (no network)')).toBeTruthy();
        expect(queryByText('AVI videos are not supported on mobile')).toBeNull();
    });

    it('offline + not-AVI + startable: no reason shown, since a downloaded video plays locally', () => {
        mockOnlineStatusMonitor.onlineStatus = false;
        mockRouteData.description.videoFormat = undefined;
        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: true });
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('You are offline (no network)')).toBeNull();
        expect(queryByText('AVI videos are not supported on mobile')).toBeNull();
    });

    it('offline + AVI: AVI reason wins (checked first), offline reason is not shown', () => {
        mockOnlineStatusMonitor.onlineStatus = false;
        mockRouteData.description.videoFormat = 'avi';
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('AVI videos are not supported on mobile')).toBeTruthy();
        expect(queryByText('You are offline (no network)')).toBeNull();
    });
});

// A route's details (points, video info) are loaded lazily, so the dialog is routinely mounted
// before they exist. Everything RouteCard.openSettings() derives from them - distance, elevation,
// whether the video is reachable - is provisional until `detailsAvailable` turns true, so the
// dialog has to read the settings again once the load lands instead of keeping the mount-time copy.
describe('RouteDetailsDialog - settings captured before the route details are loaded', () => {

    const provisionalProps = {
        ...mockCardProps,
        detailsAvailable: false,
        canStart: false,
        totalDistance: { value: null, unit: 'km' },
        totalElevation: { value: null, unit: 'm' },
    };

    const loadedProps = { ...mockCardProps, detailsAvailable: true };

    let resolveDetails: (value?: unknown) => void;

    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;

        mockRouteData.details = undefined;
        mockCard.openSettings.mockReturnValue(provisionalProps);
        mockRouteListService.getRouteDetails.mockImplementation(() => new Promise(resolve => {
            resolveDetails = () => {
                mockRouteData.details = { points: [] };
                mockCard.openSettings.mockReturnValue(loadedProps);
                resolve(mockRouteData.details);
            };
        }));
    });

    afterEach(() => {
        mockRouteData.details = { points: [] };
        mockRouteListService.getRouteDetails.mockResolvedValue(undefined);
    });

    it('shows a loading body instead of provisional distance, elevation and settings', () => {
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        expect(getByText('Loading route details…')).toBeTruthy();
        expect(queryByText('50 km')).toBeNull();
    });

    it('does not offer Start while the settings are still provisional', () => {
        const { queryAllByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        expect(queryAllByText('Start')).toHaveLength(0);
    });

    it('re-reads the card settings once the details have loaded', async () => {
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('50 km')).toBeNull();

        await act(async () => { resolveDetails(); });

        expect(queryByText('Loading route details…')).toBeNull();
        expect(getByText('50 km')).toBeTruthy();
        expect(getByText('800 m')).toBeTruthy();
    });

    it('offers Start again once the details have loaded', async () => {
        const { queryAllByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        await act(async () => { resolveDetails(); });

        expect(queryAllByText('Start').length).toBeGreaterThan(0);
    });

    it('does not re-read the settings when the details are already available at mount', () => {
        mockRouteData.details = { points: [] };
        mockCard.openSettings.mockReturnValue(loadedProps);

        render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        expect(mockRouteListService.getRouteDetails).not.toHaveBeenCalled();
    });
});

// The elevation profile is drawn from the card's own route record - no extra service call and no
// new card prop. The points can come from the details or, for an older library entry, from the
// description alone, and both have to reach the graph.
describe('RouteDetailsDialog - elevation profile data', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockCard.openSettings.mockReturnValue(mockCardProps);
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
    });

    afterEach(() => {
        mockRouteData.details = { points: [] };
        mockRouteData.points = [];
        mockRouteData.description.hasGpx = true;
    });

    it('feeds the graph from the route details', () => {
        mockRouteData.details = { points: MOCK_ROUTE_POINTS };
        mockRouteData.points = MOCK_ROUTE_POINTS;
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('ElevationGraph')).toBeTruthy();
    });

    it('feeds the graph from the route description when there are no details', () => {
        mockRouteData.details = undefined;
        mockRouteData.points = MOCK_ROUTE_POINTS;
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('ElevationGraph')).toBeTruthy();
    });

    it('renders no graph for a route without points', () => {
        mockRouteData.details = { points: [] };
        mockRouteData.points = [];
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('ElevationGraph')).toBeNull();
    });
});

// The level the user is comparing and the level stored on the route are two different things:
// the chips query a preview, and only Start / Add Workout write the choice. Writing on every tap
// would rewrite the settings file each time the user compared two levels.
describe('RouteDetailsDialog - Terrain Smoothing', () => {
    const smoothableProps = {
        ...mockCardProps,
        smoothingAvailable: true,
        smoothingMaxLevel: 5,
    };

    const selectLevel = async (getByText: any, level: string) => {
        await act(async () => { fireEvent.press(getByText(level)); });
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
        mockRouteData.details = { points: MOCK_ROUTE_POINTS };
        mockRouteData.points = MOCK_ROUTE_POINTS;
        mockCard.openSettings.mockReturnValue(smoothableProps);
        mockCard.getSmoothingPreview.mockReturnValue({
            smoothedPoints: MOCK_SMOOTHED_POINTS,
            smoothedElevation: MOCK_SMOOTHED_ELEVATION,
        });
    });

    afterEach(() => {
        mockRouteData.details = { points: [] };
        mockRouteData.points = [];
        mockCard.getSmoothingPreview.mockReturnValue({});
    });

    it('omits the control when the card reports the route cannot be smoothed', () => {
        mockCard.openSettings.mockReturnValue({ ...mockCardProps, smoothingAvailable: false });
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('Terrain Smoothing')).toBeNull();
    });

    it('renders the control when the card reports the route can be smoothed', () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Terrain Smoothing')).toBeTruthy();
    });

    it('queries the preview for the tapped level and writes nothing', async () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        await selectLevel(getByText, '3');

        expect(mockCard.getSmoothingPreview).toHaveBeenCalledWith(3);
        expect(mockCard.changeSettings).not.toHaveBeenCalled();
    });

    it('writes nothing while the user compares several levels', async () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        await selectLevel(getByText, '1');
        await selectLevel(getByText, '4');
        await selectLevel(getByText, '2');

        expect(mockCard.getSmoothingPreview).toHaveBeenCalledTimes(3);
        expect(mockCard.changeSettings).not.toHaveBeenCalled();
    });

    it('persists the chosen level on Start', async () => {
        const { getByText, getAllByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        await selectLevel(getByText, '3');
        getAllByText('Start').forEach(el => fireEvent.press(el));

        expect(mockCard.changeSettings).toHaveBeenCalledWith(
            expect.objectContaining({ smoothingLevel: 3 })
        );
        expect(mockCard.start).toHaveBeenCalled();
    });

    it('persists the chosen level on Add Workout', async () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        await selectLevel(getByText, '5');
        fireEvent.press(getByText('Add Workout'));

        expect(mockCard.changeSettings).toHaveBeenCalledWith(
            expect.objectContaining({ smoothingLevel: 5 })
        );
        expect(mockCard.addWorkout).toHaveBeenCalled();
    });

    // Showing the original profile while a stored level says otherwise would mean pressing Start
    // and getting terrain the screen never showed.
    it('renders a route with a stored level as smoothed on open, without a preview query', () => {
        mockCard.openSettings.mockReturnValue({
            ...smoothableProps,
            settings: { ...mockCardProps.settings, smoothingLevel: 3 },
            smoothedPoints: MOCK_SMOOTHED_POINTS,
            smoothedElevation: MOCK_SMOOTHED_ELEVATION,
        });

        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Riding a smoothed profile. Your saved route is unchanged.')).toBeTruthy();
        expect(getByText('smoothed 760 m (−40 m)')).toBeTruthy();
        expect(mockCard.getSmoothingPreview).not.toHaveBeenCalled();
    });

    // The past-activity lookup shares the round-trip with the preview, so it has to survive it.
    it('keeps refreshing the past-activity comparison alongside the preview', async () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        mockActivityListService.getPastActivitiesWithDetails.mockClear();

        await selectLevel(getByText, '2');

        expect(mockActivityListService.getPastActivitiesWithDetails).toHaveBeenCalledTimes(1);
    });

    // the pre-ride prev-rides count is a prediction of the level buildRideRoute() would actually
    // apply - the tapped level for an eligible route.
    it('predicts the tapped level when refreshing past activities', async () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        mockActivityListService.getPastActivitiesWithDetails.mockClear();

        await selectLevel(getByText, '2');

        expect(mockActivityListService.getPastActivitiesWithDetails).toHaveBeenCalledWith(
            expect.objectContaining({ smoothingLevel: 2 })
        );
    });

});

// cardProps (and the canStart it carries) is read from card.openSettings() once at mount and
// otherwise only re-read when the route details finish loading. The download observer's 'done'
// event was missing from that list, so Start stayed hidden after a required video finished
// downloading even though the download row correctly showed "Downloaded".
describe('RouteDetailsDialog - canStart refresh on download completion', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockOnlineStatusMonitor.onlineStatus = true;
        mockRouteData.description.videoFormat = undefined;
        mockRouteData.description.requiresDownload = true;
        mockCard.getCurrentDownload.mockReturnValue(null);
        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: false });
    });

    afterEach(() => {
        delete mockRouteData.description.requiresDownload;
    });

    it('enables Start once the download observer fires done, without remounting the dialog', () => {
        const handlers: Record<string, () => void> = {};
        const downloadObserver = {
            on: jest.fn((event: string, cb: () => void) => { handlers[event] = cb; }),
            off: jest.fn(),
        };
        mockCard.download.mockReturnValue(downloadObserver);

        const { getByText, queryAllByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        // requiresDownload && !isDownloaded, cardCanStart false - the Start BUTTON is not offered
        // yet, though the "Start" position field (a same-named EditNumber label) already is - so
        // this counts occurrences rather than asserting on presence/absence of the text alone.
        const startCountBeforeDownload = queryAllByText('Start').length;
        expect(queryAllByText('Add Workout')).toHaveLength(0);

        fireEvent.press(getByText('Download'));
        expect(mockCard.download).toHaveBeenCalledTimes(1);

        // the video has now landed on disk - the card reports canStart:true from here on
        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: true });

        act(() => {
            handlers.done();
        });

        expect(queryAllByText('Start').length).toBe(startCountBeforeDownload + 1);
        expect(getByText('Add Workout')).toBeTruthy();
        expect(getByText('Downloaded ✓')).toBeTruthy();
    });
});

// After an iOS app update the stored file paths are repaired in the background. A route that may
// get its download back by that repair must not offer Download or show a reason text meanwhile.
describe('RouteDetailsDialog - stored paths being repaired', () => {
    const videoRoute = {
        ...mockRouteData,
        description: { ...mockRouteData.description, hasVideo: true, downloadUrl: 'https://videos.example/r1.mp4', requiresDownload: true },
    };
    const repairingProps = { ...mockCardProps, canStart: false, videoChecking: true, repairing: true };

    beforeEach(() => {
        jest.clearAllMocks();
        mockGetRouteDetailsProps.mockReturnValue(baseRouteDetailsProps());
        mockCard.getData.mockReturnValue(videoRoute);
        mockOnlineStatusMonitor.onlineStatus = false;
    });

    afterEach(() => {
        mockCard.getData.mockReturnValue(mockRouteData);
        mockOnlineStatusMonitor.onlineStatus = true;
    });

    it('offers neither Download nor Start, and shows no reason text', () => {
        mockCard.openSettings.mockReturnValue(repairingProps);
        const { queryByText, getByTestId } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        const footer = within(getByTestId('dialog-footer'));
        expect(footer.queryByText('Download')).toBeNull();
        expect(footer.queryByText('Start')).toBeNull();
        expect(queryByText('You are offline (no network)')).toBeNull();
        expect(footer.getByText('Cancel')).toBeTruthy();
    });

    it('offers Download again once the repair has ended without finding the file', () => {
        mockCard.openSettings.mockReturnValue(repairingProps);
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('Download')).toBeNull();

        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: false });
        const onRouteUpdate = mockPageObserver.on.mock.calls.find(([event]) => event === 'route-details-update')[1];
        act(() => onRouteUpdate('r1'));

        expect(queryByText('Download')).toBeTruthy();
    });

    it('offers Start once the repair has restored the download', () => {
        mockOnlineStatusMonitor.onlineStatus = true;
        mockCard.openSettings.mockReturnValue(repairingProps);
        const { getByTestId } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);

        mockCard.openSettings.mockReturnValue({ ...mockCardProps, canStart: true });
        mockCard.getData.mockReturnValue({ ...videoRoute, description: { ...videoRoute.description, isDownloaded: true } });
        const onRouteUpdate = mockPageObserver.on.mock.calls.find(([event]) => event === 'route-details-update')[1];
        act(() => onRouteUpdate('r1'));

        const footer = within(getByTestId('dialog-footer'));
        expect(footer.getByText('Start')).toBeTruthy();
        expect(footer.getByText('Downloaded ✓')).toBeTruthy();
    });

    it('ignores the repair update of another route', () => {
        mockCard.openSettings.mockReturnValue(repairingProps);
        render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        const calls = mockCard.openSettings.mock.calls.length;

        const onRouteUpdate = mockPageObserver.on.mock.calls.find(([event]) => event === 'route-details-update')[1];
        act(() => onRouteUpdate('other'));

        expect(mockCard.openSettings.mock.calls.length).toBe(calls);
    });
});


describe('RouteDetailsDialog - copy to device', () => {
    const fromLink = () => baseRouteDetailsProps({ availability: 'fromLink', sourceLabel: 'Den PC' });
    let onChange: ((ev: any) => void) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        mockRouteData.description.linkShared = true;
        mockCard.openSettings.mockReturnValue(mockCardProps);
        mockGetRouteDetailsProps.mockReturnValue(fromLink());
        mockRouteCopy.getState.mockReturnValue({ status: 'idle' });
        mockSharingClient.getRowsForRoute.mockReturnValue([{ size: 4_200_000_000 }, { size: 4_000_000_000 }]);
        onChange = undefined;
        mockRouteCopy.on.mockImplementation((_ev: string, cb: any) => { onChange = cb; });
    });

    afterEach(() => {
        delete mockRouteData.description.linkShared;
    });

    it('names the size of the video in the hint and offers Download', () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText(/Download it \(4\.2 GB\) to ride anywhere\./)).toBeTruthy();
        expect(getByText('Download')).toBeTruthy();
    });

    it('starts the copy through the copy service, not a server download', () => {
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        fireEvent.press(getByText('Download'));
        expect(mockRouteCopy.copyToDevice).toHaveBeenCalledWith('r1');
        expect(mockCard.download).not.toHaveBeenCalled();
    });

    it('shows progress on the button while copying', () => {
        mockRouteCopy.getState.mockReturnValue({ status: 'copying', progress: 10 });
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Downloading…')).toBeTruthy();
    });

    it('shows the not-enough-space message when the copy was refused', () => {
        mockRouteCopy.getState.mockReturnValue({ status: 'failed', reason: 'no-space', sizeBytes: 4_200_000_000, freeBytes: 1_100_000_000 });
        const { getByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(getByText('Not enough space on this device. This route needs 4.2 GB; 1.1 GB is free.')).toBeTruthy();
        expect(getByText('Retry Download')).toBeTruthy();
    });

    it('follows the state changes of its own route only', () => {
        const { getByText, queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        act(() => { onChange?.({ routeKey: 'other', state: { status: 'copying', progress: 1 } }); });
        expect(queryByText('Downloading…')).toBeNull();
        act(() => { onChange?.({ routeKey: 'r1', state: { status: 'copying', progress: 1 } }); });
        expect(getByText('Downloading…')).toBeTruthy();
    });

    it('does not offer a copy for a route that is not shared by a computer', () => {
        mockRouteData.description.linkShared = false;
        const { queryByText } = render(<RouteDetailsDialog routeId="r1" onStart={jest.fn()} />);
        expect(queryByText('Download')).toBeNull();
    });
});
