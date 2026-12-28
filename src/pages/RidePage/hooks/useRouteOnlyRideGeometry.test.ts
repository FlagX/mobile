import { Platform } from 'react-native';
import { renderHook, act } from '@testing-library/react-native';
import { useRouteOnlyRideGeometry } from './useRouteOnlyRideGeometry';
import { TV_INSETS } from '../../../utils/tvInsets';

const mockDimensions = { width: 1000, height: 800 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
    default: jest.fn(() => mockDimensions),
}));

const setDimensions = (width: number, height: number) => {
    mockDimensions.width = width;
    mockDimensions.height = height;
};

describe('useRouteOnlyRideGeometry', () => {
    beforeEach(() => {
        setDimensions(1920, 800);
    });

    it('places the corner widgets side-by-side when there is room beside the dashboard (isCompact=false)', () => {
        const { result } = renderHook(() => useRouteOnlyRideGeometry({ isCompact: false, mapVisible: true, workoutAttached: false }));

        // Very wide screen, default 7-tile dashboard - side-by-side should fit, so the elevation
        // preview style comes from the analytic sideRects rather than the stacked-below fallback.
        expect(result.current.elevationPreviewDynamicStyle).toHaveProperty('right', 0);
        expect(result.current.mapOverlayDynamicStyle).toHaveProperty('left');
        expect(result.current.dashboardDynamicStyle).toEqual({ height: 800 * 0.10 });
        expect(result.current.bottomBarStyle).toMatchObject({
            position: 'absolute',
            height: 800 * 0.12,
        });
    });

    it('falls back to the stacked-below layout in compact mode', () => {
        setDimensions(400, 700);
        const { result } = renderHook(() => useRouteOnlyRideGeometry({ isCompact: true, mapVisible: false, workoutAttached: false }));

        expect(result.current.elevationPreviewDynamicStyle).toMatchObject({
            width: 400 * 0.20,
        });
    });

    it('tracks dashboard height reported via updateDashboardDimensions', () => {
        const { result } = renderHook(() => useRouteOnlyRideGeometry({ isCompact: false, mapVisible: false, workoutAttached: false }));

        act(() => {
            result.current.updateDashboardDimensions({ nativeEvent: { layout: { height: 123 } } });
        });

        expect(result.current.dashboardHeight).toBe(123);
    });

    it('tracks the dashboard item count reported via onDashboardMetrics', () => {
        const { result } = renderHook(() => useRouteOnlyRideGeometry({ isCompact: false, mapVisible: false, workoutAttached: false }));

        expect(result.current.dashboardItemCount).toBeUndefined();

        act(() => {
            result.current.onDashboardMetrics({ itemCount: 8 });
        });

        expect(result.current.dashboardItemCount).toBe(8);
    });

    it('keeps the bottom bar and the elevation preview clear of the edges of a TV, not of a phone', () => {
        setDimensions(800, 450);
        const geometry = () => renderHook(() => useRouteOnlyRideGeometry({ isCompact: true, mapVisible: false, workoutAttached: false })).result.current;

        expect(geometry().bottomBarStyle).toMatchObject({ paddingLeft: 0, paddingRight: 0, paddingBottom: 0, height: 450 * 0.12 });
        expect(geometry().elevationPreviewDynamicStyle).toMatchObject({ right: 0 });

        const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        expect(geometry().bottomBarStyle).toMatchObject({
            paddingLeft: TV_INSETS.left, paddingRight: TV_INSETS.right, paddingBottom: TV_INSETS.bottom, height: 450 * 0.12,
        });
        expect(geometry().elevationPreviewDynamicStyle).toMatchObject({ right: TV_INSETS.right });
        isTV.mockRestore();
    });
});
