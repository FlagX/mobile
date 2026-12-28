import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, DimensionValue } from 'react-native';
import MapView, { Marker, Polyline, LatLng as RNLatLng, Region } from 'react-native-maps';
import { FreeMapViewProps, LatLng, MapCoord } from './types';
import { colors } from '../../theme/colors';
import { RiderAvatarMarker } from './RiderAvatarMarker';

// Helper to convert GeoJSON [longitude, latitude] to react-native-maps { latitude, longitude }
const toRNLatLng = (coord: MapCoord): RNLatLng => ({
    latitude: coord[1],
    longitude: coord[0],
});

// Helper to convert react-native-maps { latitude, longitude } to internal LatLng
const toInternalLatLng = (coord: RNLatLng): LatLng => ({
    lat: coord.latitude,
    lng: coord.longitude,
});

// A heuristic to convert MapLibre-like zoom level to react-native-maps latitude/longitudeDelta.
// This is an approximation. A higher zoomLevel means a smaller delta (more zoomed in).
// We'll base it on common `react-native-maps` behavior where a delta of ~0.0922 might correspond
// to a moderate zoom (e.g., zoom 10-12 in RN maps' internal scale).
const getDeltaForZoom = (zoomLevel: number): number => {
    // Base delta and zoom for calibration. Adjust these values as needed for visual consistency.
    const baseDelta = 0.0922; // Delta at the baseZoom
    const baseZoom = 12;      // The zoom level in react-native-maps for baseDelta
    return baseDelta * Math.pow(2, baseZoom - zoomLevel);
};

export const FreeMapView = ({
    style,
    width = '100%',
    height = '100%',
    cameraProps,
    polylineData,
    markerCoordinate,
    draggable = false,
    onPositionChanged,
    children,
    followPosition,
    riderMarkerCoordinates,
    markerAvatar,
}: FreeMapViewProps) => {
    const mapRef = useRef<MapView | null>(null);
    const [initialRegionSet, setInitialRegionSet] = useState(false);

    const polylineCoordinates = useMemo(() => {
        if (!polylineData?.features?.length) {
            return [];
        }
        const firstLineString = polylineData.features[0]?.geometry;
        if (firstLineString?.type === 'LineString' && firstLineString.coordinates?.length) {
            return (firstLineString.coordinates as MapCoord[]).map(toRNLatLng);
        }
        return [];
    }, [polylineData]);

    const initialRegion = useMemo<Region>(() => {
        if (cameraProps.center && cameraProps.zoom !== undefined) {
            const { latitude, longitude } = toRNLatLng(cameraProps.center);
            const delta = getDeltaForZoom(cameraProps.zoom);
            return {
                latitude,
                longitude,
                latitudeDelta: delta,
                longitudeDelta: delta,
            };
        }
        // Fallback default region if camera props are insufficient
        return {
            latitude: 37.7749, // San Francisco, CA
            longitude: -122.4194,
            latitudeDelta: 0.0922,
            longitudeDelta: 0.0421,
        };
    }, [cameraProps.center, cameraProps.zoom]);

    // Fits the map to the bounds, once per bounds: initially, and when they change (route extension mid-ride).
    // FreeMap memoizes them, so they keep their identity while the position changes.
    useEffect(() => {
        if (mapRef.current && cameraProps.bounds) {
            // cameraProps.bounds is a flat [west, south, east, north] tuple
            const [west, south, east, north] = cameraProps.bounds;
            const coordinatesToFit = [toRNLatLng([east, north]), toRNLatLng([west, south])];
            mapRef.current.fitToCoordinates(coordinatesToFit, {
                edgePadding: {
                    top: cameraProps.padding?.top || 50,
                    right: cameraProps.padding?.right || 50,
                    bottom: cameraProps.padding?.bottom || 50,
                    left: cameraProps.padding?.left || 50,
                },
                animated: false, // Prevents initial jarring animation
            });
            setInitialRegionSet(true); // from now on, the map may follow the position
        }
    }, [mapRef, cameraProps.bounds, cameraProps.padding]);

    // Effect to re-center the map on marker position if followPosition is true
    useEffect(() => {
        if (!followPosition || !initialRegionSet || !markerCoordinate || !mapRef.current) return;
        mapRef.current.getCamera().then(camera => {
            // Check mapRef.current again in case component unmounted during async operation
            if (!mapRef.current) return;
            mapRef.current.animateCamera({
                center: {
                    latitude: markerCoordinate[1],
                    longitude: markerCoordinate[0],
                },
                zoom: camera.zoom, // Preserve current zoom level
            }, { duration: 300 });
        });
    }, [markerCoordinate, followPosition, initialRegionSet]);

    const dynamicStyle = { width: width as DimensionValue, height: height as DimensionValue };

    const handleMarkerDragEnd = useCallback((e: any) => {
        if (onPositionChanged) {
            onPositionChanged(toInternalLatLng(e.nativeEvent.coordinate));
        }
    }, [onPositionChanged]);

    // If bounds are provided, `initialRegion` should be `undefined` as `fitToCoordinates` will handle the camera.
    const regionProp = cameraProps.bounds ? undefined : initialRegion;

    // If no polyline, marker, rider markers, or center coordinate, return null (matches Android's behavior before style loads)
    if (!polylineCoordinates.length && !markerCoordinate && !cameraProps?.center && !riderMarkerCoordinates?.length) {
        return null;
    }

    return (
        <View style={[styles.container, dynamicStyle, style]}>
            <MapView
                ref={mapRef}
                provider={undefined} // Use Apple Maps
                style={styles.map}
                initialRegion={regionProp}
                // `onRegionChangeComplete` can be added here if dynamic region updates are needed for `onViewportChanged`
            >
                {polylineCoordinates.length > 0 && (
                    <Polyline
                        coordinates={polylineCoordinates}
                        strokeColor={colors.selected} // Matching primary action color for route
                        strokeWidth={5}
                        lineCap="round"
                        lineJoin="round"
                    />
                )}

                {riderMarkerCoordinates?.map((rider) => (
                    <Marker
                        key={`rider-${rider.key}-${rider.coordinate[0].toFixed(5)}-${rider.coordinate[1].toFixed(5)}`}
                        coordinate={toRNLatLng(rider.coordinate)}
                    >
                        <View style={styles.riderTouchTarget}>
                            <RiderAvatarMarker avatar={rider.avatar} />
                        </View>
                    </Marker>
                ))}

                {markerCoordinate && (
                    <Marker
                        key={`marker-${markerCoordinate[0].toFixed(5)}-${markerCoordinate[1].toFixed(5)}`}
                        coordinate={toRNLatLng(markerCoordinate)}
                        draggable={draggable}
                        onDragEnd={handleMarkerDragEnd}
                    >
                        <View style={styles.riderTouchTarget}>
                            <RiderAvatarMarker avatar={markerAvatar} />
                        </View>
                    </Marker>
                )}
                {children}
            </MapView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        overflow: 'hidden',
    },
    map: {
        flex: 1,
    },
    riderTouchTarget: {
        alignItems: 'center',
        justifyContent: 'flex-end',
        backgroundColor: 'transparent',
    },
});