import { renderHook } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import type { PairingDisplayProps } from 'incyclist-services';
import { useCancelRideOnBack } from './useCancelRideOnBack';

const mockNavigate = jest.fn();
jest.mock('../../hooks', () => ({ useLogging: () => ({ logEvent: jest.fn(), logError: jest.fn() }) }));
jest.mock('../../services', () => ({ navigate: (page: string) => mockNavigate(page) }));
jest.mock('incyclist-services', () => ({ useAppState: () => ({ getPersistedState: () => 'workouts' }) }));

describe('useCancelRideOnBack', () => {
    const originalOS = Platform.OS;
    let pressBack: (() => boolean | null | undefined) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        pressBack = undefined;
        Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
            pressBack = handler;
            return { remove: () => { pressBack = undefined; } };
        });
    });

    afterAll(() => {
        Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS });
        jest.restoreAllMocks();
    });

    it('does what Cancel does, with the latest buttons', () => {
        const old = jest.fn().mockResolvedValue(undefined);
        const onClick = jest.fn(); // the service's Cancel returns nothing, although typed as a promise
        const { rerender } = renderHook(
            ({ click }: { click: jest.Mock }) => useCancelRideOnBack(true, [{ label: 'Simulate', primary: true, onClick: jest.fn() }, { label: 'Cancel', primary: false, onClick: click }]),
            { initialProps: { click: old } }
        );
        rerender({ click: onClick });

        expect(pressBack?.()).toBe(true);
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(old).not.toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('returns to the previous page when Start is the only button', () => {
        renderHook(() => useCancelRideOnBack(true, [{ label: 'Start', primary: true, onClick: jest.fn() }]));

        expect(pressBack?.()).toBe(true);
        expect(mockNavigate).toHaveBeenCalledWith('workouts');
    });

    it('closes the open helper panel first, and cancels once it is closed', () => {
        const onClick = jest.fn();
        const onDismiss = jest.fn();
        const helper = (phase: string) => ({ phase, onDismiss }) as unknown as PairingDisplayProps['helper'];
        const { rerender } = renderHook(
            ({ phase }: { phase: string }) => useCancelRideOnBack(true, [{ label: 'Cancel', primary: false, onClick }], helper(phase)),
            { initialProps: { phase: 'open' } }
        );

        expect(pressBack?.()).toBe(true);
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onClick).not.toHaveBeenCalled();

        rerender({ phase: 'hidden' });
        expect(pressBack?.()).toBe(true);
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('leaves Back to the app on the normal Devices page, and stops when the page is closed', () => {
        renderHook(() => useCancelRideOnBack(undefined, []));
        expect(pressBack).toBeUndefined();

        const { unmount } = renderHook(() => useCancelRideOnBack(true, []));
        expect(pressBack).toBeDefined();
        unmount();
        expect(pressBack).toBeUndefined();
    });
});
