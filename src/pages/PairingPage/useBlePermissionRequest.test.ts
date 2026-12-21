import { renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useBlePermissionRequest } from './useBlePermissionRequest';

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
        setOS('android');
    });

    afterAll(() => {
        setOS(originalOS as 'android' | 'ios');
    });

    it('asks for the permission when it is missing, and reports a grant', async () => {
        mockHas.mockResolvedValue(false);
        mockRequest.mockResolvedValue(true);
        const onGranted = jest.fn();

        renderHook(() => useBlePermissionRequest(onGranted));

        await waitFor(() => expect(onGranted).toHaveBeenCalledTimes(1));
        expect(mockRequest).toHaveBeenCalledTimes(1);
    });

    it('does not report a denied request', async () => {
        mockHas.mockResolvedValue(false);
        mockRequest.mockResolvedValue(false);
        const onGranted = jest.fn();

        renderHook(() => useBlePermissionRequest(onGranted));

        await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
        expect(onGranted).not.toHaveBeenCalled();
    });

    it('does not ask when the permission is there', async () => {
        mockHas.mockResolvedValue(true);

        renderHook(() => useBlePermissionRequest(jest.fn()));

        await waitFor(() => expect(mockHas).toHaveBeenCalledTimes(1));
        expect(mockRequest).not.toHaveBeenCalled();
    });

    it('does nothing on iOS, which asks for Bluetooth itself', () => {
        setOS('ios');

        renderHook(() => useBlePermissionRequest(jest.fn()));

        expect(mockHas).not.toHaveBeenCalled();
    });
});
