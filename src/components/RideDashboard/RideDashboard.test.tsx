import React from 'react';
import { act, render } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';
import { RideDashboardView } from './RideDashboardView';
import { RideDashboard } from './RideDashboard';
import { ActivityDashboardItem, WorkoutDashboardLine } from './types';
import { getRideDashboardWidth } from '../../hooks/render/useRideOverlayLayout';
import { TV_INSETS } from '../../utils/tvInsets';

test('renders without crashing', () => {
    render(
        <RideDashboardView
            items={[]}
            layout="icon-top"
            compact={false}
        />
    );
});

const items: ActivityDashboardItem[] = [
    { title: 'Time', data: [{ value: '0:10:01' }, { value: '-0:49:59' }] },
    { title: 'Power', data: [{ value: '152', unit: 'W' }, { value: '170', label: 'avg' }] },
];

const workoutShoutout: WorkoutDashboardLine = {
    text: '260W at 100-120HR for 3min - VO2 max (3/5)',
    mode: 'ERG',
};

describe('RideDashboardView — workout shoutout', () => {
    test('route ride (no workoutShoutout) renders each item\'s secondary row as before', () => {
        const { getByText, queryByText } = render(
            <RideDashboardView items={items} layout="icon-left" compact={false} />
        );

        expect(getByText('170')).toBeTruthy(); // Power's secondary (avg) value
        expect(queryByText(workoutShoutout.text)).toBeNull();
    });

    test('workout ride, normal layout: shoutout replaces every secondary row', () => {
        const { getByText, queryByText } = render(
            <RideDashboardView items={items} layout="icon-left" compact={false} workoutShoutout={workoutShoutout} />
        );

        expect(getByText(workoutShoutout.text)).toBeTruthy();
        // secondary rows (e.g. Power's avg) must not render alongside the shoutout
        expect(queryByText('170')).toBeNull();
    });

    // Reversed 2026-09-02 (was 'shoutout is tablet-only and does not render'): WorkoutStepsList's
    // current-step row only shows remaining time, never the step's planned target/duration — the
    // shoutout is the only place that context exists, so phone riders need it too.
    test('workout ride, compact layout: shoutout renders, at the compact (single-line) sizing', () => {
        const { getByText, queryByText } = render(
            <RideDashboardView items={items} layout="icon-top" compact workoutShoutout={workoutShoutout} />
        );

        const shoutoutText = getByText(workoutShoutout.text);
        expect(shoutoutText).toBeTruthy();
        expect(shoutoutText.props.numberOfLines).toBe(1);
        // secondary rows are never shown in compact mode regardless of the shoutout
        expect(queryByText('170')).toBeNull();
    });

    test('workout ride, compact layout: shoutout width matches the full window width (container stretches in compact)', () => {
        const { getByTestId } = render(
            <RideDashboardView items={items} layout="icon-top" compact workoutShoutout={workoutShoutout} />
        );

        const screenWidth = Dimensions.get('window').width;
        const flattenedStyle = StyleSheet.flatten(getByTestId('workout-shoutout').props.style);
        expect(flattenedStyle.width).toBe(screenWidth);
    });
});

// Regression guard, real-device Wave 6 finding (2026-08-12): at >7 tiles RideDashboard.tsx forces
// icon-top layout, whose fixed colWidthBase (90dp, no icon-width bonus unlike icon-left) is too
// narrow for a remaining-time string like "-1:51:53" at the un-shrunk secondary font size — it
// wrapped onto a second line, growing the whole dashboard row's height.
describe('RideDashboardView — Time column secondary value, icon-top layout', () => {
    const iconTopItems: ActivityDashboardItem[] = [
        { title: 'Time', data: [{ value: '01:23' }, { value: '-1:51:53' }] },
        { title: 'Power', data: [{ value: '154', unit: 'W' }, { value: '145', label: 'avg' }] },
    ];

    test('renders the remaining-time value with numberOfLines=1 (no wrap-driven height growth)', () => {
        const { getByText } = render(<RideDashboardView items={iconTopItems} layout="icon-top" compact={false} />);
        expect(getByText('-1:51:53').props.numberOfLines).toBe(1);
    });

    test('shrinks the Time column\'s secondary font size the same way its primary value already is', () => {
        const { getByText } = render(<RideDashboardView items={iconTopItems} layout="icon-top" compact={false} />);
        const timeSecondaryStyle = getByText('-1:51:53').props.style.find((s: any) => s?.fontSize);
        const powerSecondaryStyle = getByText('145').props.style.find((s: any) => s?.fontSize);
        expect(timeSecondaryStyle.fontSize).toBeLessThan(powerSecondaryStyle.fontSize);
    });
});

// ---------------------------------------------------------------------------
// RideDashboard (the smart wrapper) — onMetrics reporting
// (ride-overlay-layout-design.md §3.2: the only way useRideOverlayLayout() learns the current
// tile count, since it has no useActivityRide() subscription of its own.)
// ---------------------------------------------------------------------------

const mockGetDashboardDisplayProperties = jest.fn();
const mockGetObserver = jest.fn();

jest.mock('incyclist-services', () => ({
    useActivityRide: () => ({
        getDashboardDisplayProperties: mockGetDashboardDisplayProperties,
        getObserver: mockGetObserver,
    }),
}));

jest.mock('../../hooks', () => ({
    useScreenLayout: () => 'normal',
    useUnmountEffect: (effect: () => void) => {
        const ReactActual = require('react');
        ReactActual.useEffect(() => () => effect(), []);
    },
}));

describe('RideDashboard — onMetrics', () => {
    const ROUTE_TILES_7: ActivityDashboardItem[] = [
        { title: 'Time', data: [{ value: '0:24:18' }] },
        { title: 'Distance', data: [{ value: '11.4', unit: 'km' }] },
        { title: 'Speed', data: [{ value: '28.6', unit: 'km/h' }] },
        { title: 'Power', data: [{ value: '243', unit: 'W' }] },
        { title: 'Slope', data: [{ value: '4.2', unit: '%' }] },
        { title: 'Heartrate', data: [{ value: '156', unit: 'bpm' }] },
        { title: 'Cadence', data: [{ value: '88', unit: 'rpm' }] },
    ];
    const ROUTE_TILES_8: ActivityDashboardItem[] = [...ROUTE_TILES_7, { title: 'Gear', data: [{ value: '10' }] }];

    beforeEach(() => {
        jest.clearAllMocks();
        mockGetObserver.mockReturnValue({ on: jest.fn(), off: jest.fn() });
    });

    it('reports width/itemCount, matching the layout hook\'s own formula exactly', () => {
        mockGetDashboardDisplayProperties.mockReturnValue(ROUTE_TILES_7);
        const onMetrics = jest.fn();

        render(<RideDashboard layout="icon-left" onMetrics={onMetrics} />);

        expect(onMetrics).toHaveBeenCalledTimes(1);
        const screenWidth = Dimensions.get('window').width;
        const expectedWidth = getRideDashboardWidth({ itemCount: 7, layout: 'icon-left', compact: false, screenWidth });
        expect(onMetrics).toHaveBeenCalledWith({ width: expectedWidth, itemCount: 7 });
    });

    it('re-reports when the Gear tile appears mid-ride (N: 7 -> 8), forcing icon-top per RideDashboard.tsx\'s own >7 rule', () => {
        mockGetDashboardDisplayProperties.mockReturnValue(ROUTE_TILES_7);
        const onMetrics = jest.fn();
        const observer = { on: jest.fn(), off: jest.fn() };
        mockGetObserver.mockReturnValue(observer);

        render(<RideDashboard layout="icon-left" onMetrics={onMetrics} />);
        expect(onMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ itemCount: 7 }));

        const onData = observer.on.mock.calls.find((c: any[]) => c[0] === 'data')?.[1];
        mockGetDashboardDisplayProperties.mockReturnValue(ROUTE_TILES_8);
        act(() => {
            onData();
        });

        const screenWidth = Dimensions.get('window').width;
        const expectedWidth = getRideDashboardWidth({ itemCount: 8, layout: 'icon-top', compact: false, screenWidth });
        expect(onMetrics).toHaveBeenLastCalledWith({ width: expectedWidth, itemCount: 8 });
    });

    it('does not report anything when onMetrics is omitted — additive, existing callers unaffected', () => {
        mockGetDashboardDisplayProperties.mockReturnValue(ROUTE_TILES_7);
        expect(() => render(<RideDashboard layout="icon-left" />)).not.toThrow();
    });
});

describe('RideDashboardView — compact column widths', () => {
    const tiles = [
        { title: 'Time', data: [{ value: '1:02:33' }] },
        { title: 'Distance', data: [{ value: '12.34', unit: 'km' }] },
        { title: 'Power', data: [{ value: '152', unit: 'W' }] },
    ] as ActivityDashboardItem[];

    const columnWidths = () => {
        const { getByText } = render(<RideDashboardView items={tiles} layout="icon-left" compact />);
        return tiles.map((tile) => {
            let node: any = getByText(tile.data[0].value as string);
            while (node && typeof StyleSheet.flatten(node.props.style)?.width !== 'number') node = node.parent;
            return StyleSheet.flatten(node.props.style).width as number;
        });
    };
    const screenWidth = Dimensions.get('screen').width;

    afterEach(() => jest.restoreAllMocks());

    it('shares the width evenly on a phone', () => {
        columnWidths().forEach((width) => expect(width).toBeCloseTo(screenWidth / 3));
    });

    it('gives the distance more room than the power on a TV, within the bar\'s padding', () => {
        jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        const [time, distance, power] = columnWidths();
        expect(distance).toBeGreaterThan(time);
        expect(distance).toBeGreaterThan(power);
        expect(time + distance + power).toBeCloseTo(screenWidth - 2 * (8 + TV_INSETS.left) - 2 * 1);
    });

    it('shrinks the values on a TV when the metrics need more than the bar has, but not on a phone', () => {
        const many = ['Time', 'Distance', 'Speed', 'Power', 'Slope', 'Heartrate', 'Cadence', 'Gear']
            .map((title) => ({ title, data: [{ value: title }] })) as ActivityDashboardItem[];
        jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 800, height: 450, scale: 1, fontScale: 1 });
        const valueSize = () => {
            const { getByText, unmount } = render(<RideDashboardView items={many} layout="icon-left" compact />);
            const { fontSize } = StyleSheet.flatten(getByText('Power').props.style);
            unmount();
            return fontSize as number;
        };

        const phone = valueSize();
        jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        expect(phone).toBeCloseTo(28.8);
        expect(valueSize()).toBeLessThan(phone);
    });

    it('keeps the values clear of the edges of a TV, and changes nothing on a phone', () => {
        const barStyle = () => {
            const { getByTestId, unmount } = render(<RideDashboardView items={[]} layout="icon-left" compact />);
            const style = StyleSheet.flatten(getByTestId('ride-dashboard-bar').props.style);
            unmount();
            return style;
        };

        expect(barStyle()).toMatchObject({ paddingHorizontal: 8, paddingVertical: 4 });
        expect(barStyle().paddingTop).toBeUndefined();

        jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        expect(barStyle()).toMatchObject({ paddingTop: 4 + TV_INSETS.top, paddingLeft: 8 + TV_INSETS.left, paddingRight: 8 + TV_INSETS.right });
    });
});
