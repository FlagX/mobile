import { useMemo } from 'react';
import { useUnitConverter } from 'incyclist-services';
import type { ScaleConfig } from '../../components/ElevationGraph/types';

/** The scales of an elevation graph's axes in the user's units (the graph itself works in meters). */
export const useElevationGraphScales = (): { xScale: ScaleConfig; yScale: ScaleConfig } => {
    const converter = useUnitConverter();
    const distance = converter.convert(1, 'distance') ?? 1 / 1000;
    const distanceUnit = converter.getUnit('distance') ?? 'km';
    const elevation = converter.convert(1, 'elevation') ?? 1;
    const elevationUnit = converter.getUnit('elevation') ?? 'm';

    return useMemo(() => ({
        xScale: { value: distance, unit: distanceUnit },
        yScale: { value: elevation, unit: elevationUnit },
    }), [distance, distanceUnit, elevation, elevationUnit]);
};
