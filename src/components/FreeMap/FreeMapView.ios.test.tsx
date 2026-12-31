import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { Marker } from 'react-native-maps';
import { FreeMapView } from './FreeMapView.ios';
import { RiderAvatarMarker } from './RiderAvatarMarker';
import { FreeMapViewProps } from './types';

const mockFitToCoordinates = jest.fn();
const mockAnimateCamera = jest.fn();

// The shared mock (__mocks__/react-native-maps.tsx) has no methods, so the map is mocked here. This is also
// the platform jest resolves by default (haste.defaultPlatform === 'ios'), but we import the
// file explicitly for clarity/symmetry with FreeMapView.android.test.tsx.

jest.mock('react-native-maps', () => {
    const { forwardRef, useImperativeHandle } = jest.requireActual('react');
    const MockMapView = forwardRef(({ children }: { children: React.ReactNode }, ref: React.Ref<unknown>) => {
        useImperativeHandle(ref, () => ({
            fitToCoordinates: (...args: unknown[]) => mockFitToCoordinates(...args),
            animateCamera: (...args: unknown[]) => mockAnimateCamera(...args),
            getCamera: () => Promise.resolve({ zoom: 12 }),
        }), []);
        return children;
    });
    return { __esModule: true, default: MockMapView, Marker: 'Marker', Polyline: 'Polyline' };
});

const baseProps: FreeMapViewProps = {
    cameraProps: { center: [13.405, 52.52], zoom: 14 },
    polylineData: { type: 'FeatureCollection', features: [] },
};

const findMarkers = (root: ReturnType<typeof render>['UNSAFE_root']) =>
    root.findAllByType(Marker);

describe('FreeMapView.ios', () => {
    it('renders the current-rider marker unchanged when no previous riders are given', () => {
        const { UNSAFE_root } = render(
            <FreeMapView {...baseProps} markerCoordinate={[13.405, 52.52]} />
        );

        const markers = findMarkers(UNSAFE_root);
        expect(markers).toHaveLength(1);
        expect(markers[0].props.coordinate).toEqual({ latitude: 52.52, longitude: 13.405 });
    });

    it('renders one marker per previous rider, at the given positions, alongside the unchanged current marker', () => {
        const riderMarkerCoordinates = [
            { key: 'rider-1', coordinate: [13.41, 52.521] as [number, number] },
            { key: 'rider-2', coordinate: [13.42, 52.522] as [number, number], avatar: { shirt: '#ABCDEF' } },
        ];
        const { UNSAFE_root } = render(
            <FreeMapView {...baseProps} markerCoordinate={[13.405, 52.52]} riderMarkerCoordinates={riderMarkerCoordinates} />
        );

        const markers = findMarkers(UNSAFE_root);
        expect(markers).toHaveLength(3);

        const coords = markers.map(m => m.props.coordinate);
        expect(coords).toContainEqual({ latitude: 52.521, longitude: 13.41 });
        expect(coords).toContainEqual({ latitude: 52.522, longitude: 13.42 });
        expect(coords).toContainEqual({ latitude: 52.52, longitude: 13.405 }); // current, unchanged

        // The current-rider marker also renders as an avatar now — one per previous rider, plus one.
        expect(UNSAFE_root.findAllByType(RiderAvatarMarker)).toHaveLength(3);
    });

    it('updates previous-rider marker positions when props change (re-render, not a stale tree)', () => {
        const initial = [{ key: 'rider-1', coordinate: [13.41, 52.521] as [number, number] }];
        const moved = [{ key: 'rider-1', coordinate: [13.50, 52.60] as [number, number] }];

        const { UNSAFE_root, rerender } = render(
            <FreeMapView {...baseProps} riderMarkerCoordinates={initial} />
        );
        expect(findMarkers(UNSAFE_root)[0].props.coordinate).toEqual({ latitude: 52.521, longitude: 13.41 });

        rerender(<FreeMapView {...baseProps} riderMarkerCoordinates={moved} />);
        expect(findMarkers(UNSAFE_root)[0].props.coordinate).toEqual({ latitude: 52.60, longitude: 13.50 });
    });

    it('renders no previous-rider markers when the list is empty/undefined', () => {
        const { UNSAFE_root } = render(
            <FreeMapView {...baseProps} markerCoordinate={[13.405, 52.52]} riderMarkerCoordinates={[]} />
        );
        expect(findMarkers(UNSAFE_root)).toHaveLength(1);
    });

    describe('follows the position', () => {
        const cameraProps: FreeMapViewProps['cameraProps'] = {
            bounds: [13.40, 52.50, 13.50, 52.60],
            padding: { top: 20, right: 20, bottom: 20, left: 20 },
        };

        beforeEach(() => jest.clearAllMocks());

        it('after the map was fitted to the route, once', async () => {
            const props = { ...baseProps, cameraProps, followPosition: true };
            const { rerender } = render(<FreeMapView {...props} markerCoordinate={[13.41, 52.51]} />);
            rerender(<FreeMapView {...props} markerCoordinate={[13.42, 52.52]} />);

            await waitFor(() => expect(mockAnimateCamera).toHaveBeenLastCalledWith(
                expect.objectContaining({ center: { latitude: 52.52, longitude: 13.42 } }), expect.anything()
            ));
            expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
        });

        it('not without followPosition', async () => {
            render(<FreeMapView {...baseProps} cameraProps={cameraProps} markerCoordinate={[13.41, 52.51]} />);
            await Promise.resolve();
            expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
            expect(mockAnimateCamera).not.toHaveBeenCalled();
        });
    });
});
