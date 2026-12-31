import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useBlePermissionRequest, resetBlePermissionRequest } from './useBlePermissionRequest';

const mockHas = jest.fn();
const mockRequest = jest.fn();
const mockLocationNeeded = jest.fn();
const mockRefresh = jest.fn().mockResolvedValue(undefined);

jest.mock('../../bindings/ble', () => ({ getBleBinding: () => ({ refreshAccess: () => mockRefresh() }) }));

jest.mock('../../services/PermissionsService', () => ({
    PermissionService: jest.fn().mockImplementation(() => ({
        hasBlePermission: () => mockHas(),
        requestBlePermission: () => mockRequest(),
        isLocationPermissionNeeded: () => mockLocationNeeded(),
    })),
}));

const setOS = (os: 'android' | 'ios') => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};

describe('useBlePermissionRequest', () => {
    const originalOS = Platform.OS;

    beforeEach(() => {
        jest.clearAllMocks();
        resetBlePermissionRequest();
        setOS('android');
        mockLocationNeeded.mockReturnValue(false);
    });

    afterAll(() => {
        setOS(originalOS as 'android' | 'ios');
    });

    it('asks for the permission when it is missing', async () => {
        mockHas.mockResolvedValue(false);
        mockRequest.mockResolvedValue(true);

        renderHook(() => useBlePermissionRequest());

        await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    });

    it('asks at most once per app session, also after a denial', async () => {
        mockHas.mockResolvedValue(false);
        mockRequest.mockResolvedValue(false);

        const first = renderHook(() => useBlePermissionRequest());
        await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
        first.unmount();

        renderHook(() => useBlePermissionRequest());
        await new Promise<void>(resolve => setImmediate(resolve));
        expect(mockRequest).toHaveBeenCalledTimes(1);
    });

    it('does not ask when the page is opened to start a ride', async () => {
        mockHas.mockResolvedValue(false);

        renderHook(() => useBlePermissionRequest(true));
        await new Promise<void>(resolve => setImmediate(resolve));

        expect(mockHas).not.toHaveBeenCalled();
        expect(mockRequest).not.toHaveBeenCalled();
    });

    it('does not ask when the permission is there', async () => {
        mockHas.mockResolvedValue(true);

        renderHook(() => useBlePermissionRequest());

        await waitFor(() => expect(mockHas).toHaveBeenCalledTimes(1));
        expect(mockRequest).not.toHaveBeenCalled();
    });

    it('does nothing on iOS, which asks for Bluetooth itself', () => {
        setOS('ios');

        renderHook(() => useBlePermissionRequest());

        expect(mockHas).not.toHaveBeenCalled();
    });

    it('checks the access again after the answer, as the rider may not be asked again', async () => {
        mockHas.mockResolvedValue(false);
        mockRequest.mockResolvedValue(false);

        renderHook(() => useBlePermissionRequest());

        await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    });

    describe('up to Android 11, where the system asks for the location', () => {
        beforeEach(() => {
            mockLocationNeeded.mockReturnValue(true);
            mockHas.mockResolvedValue(false);
            mockRequest.mockResolvedValue(true);
        });

        it('explains it first', async () => {
            const { result } = renderHook(() => useBlePermissionRequest());
            await waitFor(() => expect(result.current.explaining).toBe(true));
            expect(mockRequest).not.toHaveBeenCalled();

            await act(async () => result.current.onContinue());
            expect(result.current.explaining).toBe(false);
            expect(mockRequest).toHaveBeenCalledTimes(1);
        });

        it('not now: does not ask, but the rider still can', async () => {
            const { result } = renderHook(() => useBlePermissionRequest());
            await waitFor(() => expect(result.current.explaining).toBe(true));

            act(() => result.current.onNotNow());
            expect(result.current.explaining).toBe(false);
            expect(mockRequest).not.toHaveBeenCalled();

            act(() => result.current.request());
            expect(result.current.explaining).toBe(true);
        });
    });
});
