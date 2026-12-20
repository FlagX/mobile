import { renderHook } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import { useRideBackHandler } from './useRideBackHandler';

jest.mock('../../../hooks/logging', () => ({
    useLogging: () => ({ logEvent: jest.fn() }),
}));

const service = { onMenuOpen: jest.fn(), onMenuClose: jest.fn() };
const refService: any = { current: service };

describe('useRideBackHandler', () => {
    let handler: (() => boolean) | undefined;
    const remove = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
        handler = undefined;
        Platform.OS = 'android';
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e: any, cb: any) => {
            handler = cb;
            return { remove } as any;
        });
    });

    it('opens the ride menu on Back and consumes the event', () => {
        renderHook(() => useRideBackHandler({} as any, refService));

        expect(handler?.()).toBe(true);
        expect(service.onMenuOpen).toHaveBeenCalled();
    });

    it('closes the ride menu on Back while it is open', () => {
        renderHook(() => useRideBackHandler({ menuProps: {} } as any, refService));

        expect(handler?.()).toBe(true);
        expect(service.onMenuClose).toHaveBeenCalled();
    });

    it('does not intercept Back during the start overlay', () => {
        renderHook(() => useRideBackHandler({ startOverlayProps: {} } as any, refService));

        expect(handler).toBeUndefined();
    });

    it('removes the handler on unmount', () => {
        const { unmount } = renderHook(() => useRideBackHandler({} as any, refService));
        unmount();

        expect(remove).toHaveBeenCalled();
    });
});
