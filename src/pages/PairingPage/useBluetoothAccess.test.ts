import { EventEmitter } from 'events';
import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import type { MobilePairingPageService } from 'incyclist-services';
import { useBluetoothAccess } from './useBluetoothAccess';

const mockBle = Object.assign(new EventEmitter(), { refreshAccess: jest.fn(), turnOn: jest.fn() });
const mockPermissions = { openAppSettings: jest.fn(), openLocationSettings: jest.fn(), openBluetoothSettings: jest.fn() };

jest.mock('../../bindings/ble', () => ({ getBleBinding: () => mockBle }));
jest.mock('../../services/PermissionsService', () => ({ PermissionService: jest.fn().mockImplementation(() => mockPermissions) }));

describe('useBluetoothAccess', () => {
    const originalOS = Platform.OS;
    const service = { refreshInterface: jest.fn(), enableInterface: jest.fn() };
    const requestPermission = jest.fn();
    let onFocus: () => void;

    const setup = () => renderHook(() => useBluetoothAccess(service as unknown as MobilePairingPageService, requestPermission));

    beforeEach(() => {
        jest.clearAllMocks();
        Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
        mockBle.refreshAccess.mockImplementation(async () => { mockBle.emit('access-checked'); });
        jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
            onFocus = cb as unknown as () => void;
            return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
        });
    });

    afterAll(() => {
        Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS });
        jest.restoreAllMocks();
    });

    it('checks the access when the page opens and when the quick settings are closed, and updates the page', () => {
        const { unmount } = setup();
        expect(mockBle.refreshAccess).toHaveBeenCalledTimes(1);

        onFocus();
        expect(mockBle.refreshAccess).toHaveBeenCalledTimes(2);
        expect(service.refreshInterface).toHaveBeenCalledTimes(2);

        unmount();
        expect(mockBle.listenerCount('access-checked')).toBe(0);
    });

    it.each([
        ['enable', service.enableInterface],
        ['request-permission', requestPermission],
        ['open-app-settings', mockPermissions.openAppSettings],
        ['open-location-settings', mockPermissions.openLocationSettings],
        ['turn-on', mockBle.turnOn],
    ] as const)('%s is carried out', async (action, fn) => {
        mockBle.turnOn.mockResolvedValue(true);
        const { result } = setup();

        await act(async () => { await result.current(action); });

        expect(fn).toHaveBeenCalledTimes(1);
        expect(mockPermissions.openBluetoothSettings).not.toHaveBeenCalled();
    });

    it('turn-on: opens the Bluetooth settings if the system could not ask', async () => {
        mockBle.turnOn.mockResolvedValue(false);
        const { result } = setup();

        await act(async () => { await result.current('turn-on'); });

        expect(mockPermissions.openBluetoothSettings).toHaveBeenCalledTimes(1);
    });
});
