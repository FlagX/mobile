import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import { useLocationOff } from './useLocationOff';

const mockEnabled = jest.fn();

jest.mock('../../services/PermissionsService', () => ({
    PermissionService: jest.fn().mockImplementation(() => ({
        hasLocationServicesEnabled: () => mockEnabled(),
    })),
}));

const setOS = (os: 'android' | 'ios') => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};

describe('useLocationOff', () => {
    const originalOS = Platform.OS;
    let onAppState: (state: string) => void;
    let onFocus: (() => void) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        setOS('android');
        onFocus = undefined;
        jest.spyOn(AppState, 'addEventListener').mockImplementation((type, cb) => {
            if (type === 'focus') onFocus = cb as unknown as () => void;
            else onAppState = cb as (state: string) => void;
            return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
        });
    });

    afterAll(() => {
        setOS(originalOS as 'android' | 'ios');
        jest.restoreAllMocks();
    });

    it('is true while Location is off, and checks again when the app comes back', async () => {
        mockEnabled.mockResolvedValueOnce(false).mockResolvedValue(true);

        const { result } = renderHook(() => useLocationOff());
        expect(result.current).toBeUndefined();
        await waitFor(() => expect(result.current).toBe(true));

        await act(async () => onAppState('background'));
        expect(mockEnabled).toHaveBeenCalledTimes(1);

        await act(async () => onAppState('active'));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('checks again when the quick settings above the app are closed', async () => {
        mockEnabled.mockResolvedValueOnce(false).mockResolvedValue(true);

        const { result } = renderHook(() => useLocationOff());
        await waitFor(() => expect(result.current).toBe(true));

        await act(async () => onFocus?.());
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('checks again when the given value changes', async () => {
        mockEnabled.mockResolvedValueOnce(true).mockResolvedValue(false);

        const { result, rerender } = renderHook(({ id }: { id: string }) => useLocationOff(id), { initialProps: { id: 'S5' } });
        await waitFor(() => expect(result.current).toBe(false));

        rerender({ id: 'S9' });
        await waitFor(() => expect(result.current).toBe(true));
    });

    it('does not blame Location if the check fails', async () => {
        mockEnabled.mockRejectedValue(new Error('no such setting'));

        const { result } = renderHook(() => useLocationOff());
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('is false on iOS, without a check', async () => {
        setOS('ios');

        const { result } = renderHook(() => useLocationOff());
        await waitFor(() => expect(result.current).toBe(false));
        expect(mockEnabled).not.toHaveBeenCalled();
        expect(onFocus).toBeUndefined();
    });
});
