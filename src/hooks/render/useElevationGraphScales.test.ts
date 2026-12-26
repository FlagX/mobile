import { renderHook } from '@testing-library/react-native';
import { useElevationGraphScales } from './useElevationGraphScales';

let mockUnits: Record<string, string>;
jest.mock('incyclist-services', () => ({
    useUnitConverter: () => ({ getUnit: (dimension: string) => mockUnits[dimension] }),
}));

describe('useElevationGraphScales', () => {
    it('metric', () => {
        mockUnits = { distance: 'km', elevation: 'm' };
        const { result } = renderHook(() => useElevationGraphScales());
        expect(result.current.xScale).toEqual({ value: 0.001, unit: 'km' });
        expect(result.current.yScale).toEqual({ value: 1, unit: 'm' });
    });

    it('imperial', () => {
        mockUnits = { distance: 'mi', elevation: 'ft' };
        const { result } = renderHook(() => useElevationGraphScales());
        expect(16093.44 * result.current.xScale.value).toBeCloseTo(10);
        expect(result.current.xScale.unit).toBe('mi');
        expect(304.8 * result.current.yScale.value).toBeCloseTo(1000);
        expect(result.current.yScale.unit).toBe('ft');
    });
});
