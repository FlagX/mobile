import { renderHook } from '@testing-library/react-native';
import { useElevationGraphScales } from './useElevationGraphScales';

let mockScales: Record<string, { value: number; unit: string }>;
jest.mock('incyclist-services', () => ({
    useUnitConverter: () => ({
        convert: (value: number, dimension: string) => value * mockScales[dimension].value,
        getUnit: (dimension: string) => mockScales[dimension].unit,
    }),
}));

describe('useElevationGraphScales', () => {
    it.each([
        ['metric', { distance: { value: 1 / 1000, unit: 'km' }, elevation: { value: 1, unit: 'm' } }],
        ['imperial', { distance: { value: 1 / 1609.344, unit: 'mi' }, elevation: { value: 3.280839895, unit: 'ft' } }],
    ])('%s: the scales of the unit converter', (_name, scales) => {
        mockScales = scales;
        const { result } = renderHook(() => useElevationGraphScales());
        expect(result.current).toEqual({ xScale: scales.distance, yScale: scales.elevation });
    });

    it('keeps the same scales while the units stay the same', () => {
        mockScales = { distance: { value: 1 / 1000, unit: 'km' }, elevation: { value: 1, unit: 'm' } };
        const { result, rerender } = renderHook(() => useElevationGraphScales());
        const first = result.current;
        rerender({});
        expect(result.current).toBe(first);
    });
});
