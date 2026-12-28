import { renderHook } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import { useRideBackHandler } from './useRideBackHandler';
import * as remoteKeys from '../../../bindings/remoteKeys';

jest.mock('../../../hooks/logging', () => ({
    useLogging: () => ({ logEvent: jest.fn() }),
}));

const service = { onMenuOpen: jest.fn(), onMenuClose: jest.fn(), onUndoStepBurst: jest.fn(), onUndoLoadBurst: jest.fn() };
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

    describe('with a change that can be undone', () => {
        const stepBurst = { label: 'Skipped 1 step', netSteps: 1, canUndo: true };
        const loadBurst = { label: '+5 W', canUndo: true };
        const back = (props: any, isTV = true) => {
            jest.spyOn(remoteKeys, 'hasRemoteKeys').mockReturnValue(isTV);
            renderHook(() => useRideBackHandler(props, refService));
            expect(handler?.()).toBe(true);
        };
        afterEach(() => jest.restoreAllMocks());

        it('undoes the load change on a TV', () => {
            back({ loadBurst });
            expect(service.onUndoLoadBurst).toHaveBeenCalledTimes(1);
            expect(service.onMenuOpen).not.toHaveBeenCalled();
        });

        it('undoes the step change on a TV, in preference to a load change', () => {
            back({ stepBurst, loadBurst });
            expect(service.onUndoStepBurst).toHaveBeenCalledTimes(1);
            expect(service.onUndoLoadBurst).not.toHaveBeenCalled();
        });

        it('opens the menu when the shown step change can not be undone', () => {
            back({ stepBurst: { ...stepBurst, canUndo: false }, loadBurst });
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);
            expect(service.onUndoLoadBurst).not.toHaveBeenCalled();
        });

        it('closes the menu first', () => {
            back({ stepBurst, menuProps: {} });
            expect(service.onMenuClose).toHaveBeenCalledTimes(1);
            expect(service.onUndoStepBurst).not.toHaveBeenCalled();
        });

        it('opens the menu on a phone, where the UNDO button can be tapped', () => {
            back({ loadBurst }, false);
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);
            expect(service.onUndoLoadBurst).not.toHaveBeenCalled();
        });
    });
});
