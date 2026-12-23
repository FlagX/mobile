import { renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useBlePermissionRequest, resetBlePermissionRequest } from './useBlePermissionRequest';

const mockHas = jest.fn();
const mockRequest = jest.fn();

jest.mock('../../services/PermissionsService', () => ({
    PermissionService: jest.fn().mockImplementation(() => ({
        hasBlePermission: () => mockHas(),
        requestBlePermission: () => mockRequest(),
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
});
