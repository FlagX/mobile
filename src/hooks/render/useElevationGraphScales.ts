import { useMemo } from 'react';
import { useUnitConverter } from 'incyclist-services';
import type { ScaleConfig } from '../../components/ElevationGraph/types';

const KM: ScaleConfig = { value: 1 / 1000, unit: 'km' };
const MILES: ScaleConfig = { value: 1 / 1609.344, unit: 'mi' };
const METERS: ScaleConfig = { value: 1, unit: 'm' };
const FEET: ScaleConfig = { value: 1 / 0.3048, unit: 'ft' };

/** The scales of an elevation graph's axes in the user's units (the graph itself works in meters). */
export const useElevationGraphScales = (): { xScale: ScaleConfig; yScale: ScaleConfig } => {
    const converter = useUnitConverter();
    const miles = converter.getUnit('distance') === 'mi';
    const feet = converter.getUnit('elevation') === 'ft';

    return useMemo(() => ({
        xScale: miles ? MILES : KM,
        yScale: feet ? FEET : METERS,
    }), [miles, feet]);
};
